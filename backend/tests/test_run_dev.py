import signal
import socket
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from queue import Empty, Queue
from threading import Event
from unittest.mock import Mock

import pytest

import run_dev
from dev_process import start_process, stop_process


@pytest.fixture
def launcher(monkeypatch, capsys):
    monkeypatch.setenv("APP_ENV", "local")
    monkeypatch.setenv("NGROK_ENABLED", "true")
    monkeypatch.setenv("NGROK_DOMAIN", "member.example.test")
    monkeypatch.setenv("NGROK_PORT", "8093")
    monkeypatch.setattr(run_dev, "port_available", lambda _: True)
    monkeypatch.setattr(run_dev.shutil, "which", lambda _: "ngrok")
    monkeypatch.setattr(run_dev, "STARTUP_TIMEOUT", 0.05)
    handlers = {}
    monkeypatch.setattr(run_dev.signal, "signal", lambda signum, fn: handlers.update({signum: fn}))

    def run(
        *,
        backend_line="Uvicorn running on http://127.0.0.1:8093",
        backend_code=None,
        tunnel_line='{"msg":"started tunnel","url":"https://member.example.test"}',
        tunnel_code=None,
        public_ready=True,
        executable_error=False,
    ):
        backend = Mock(**{"poll.return_value": backend_code})
        tunnel = Mock(**{"poll.return_value": tunnel_code})
        cleanups = Mock()
        commands = []
        checks = []

        def start(command, cwd):
            commands.append(command)
            if command[0] == "ngrok" and executable_error:
                raise PermissionError("private native diagnostics")
            return backend if command[0] == sys.executable else tunnel

        def watch(process, receive):
            receive(backend_line if process is backend else tunnel_line)
            return Mock()

        def ready(url):
            checks.append(url)
            return public_ready if url.startswith("https://") else True

        def print_and_stop(message):
            print(message)
            if (
                message.startswith("Trạng thái tunnel:")
                and message != "Trạng thái tunnel: chưa mở."
            ):
                # Drive the same handler as Ctrl+C after the startup result.
                handlers[signal.SIGINT](signal.SIGINT, None)

        monkeypatch.setattr(run_dev, "start_process", start)
        monkeypatch.setattr(run_dev, "stop_process", cleanups)
        monkeypatch.setattr(run_dev, "watch_output", watch)
        monkeypatch.setattr(run_dev, "service_ready", ready)
        monkeypatch.setattr(run_dev, "print", print_and_stop, raising=False)
        status = run_dev.main()
        return status, commands, checks, cleanups.call_count, capsys.readouterr().out

    return run


def test_disabled_tunnel_starts_only_fastapi(launcher, monkeypatch):
    monkeypatch.setenv("NGROK_ENABLED", "false")
    status, commands, checks, stopped, output = launcher()
    assert status == 0
    assert len(commands) == stopped == 1
    assert "--reload" in commands[0]
    assert checks == ["http://127.0.0.1:8093"]
    assert "http://127.0.0.1:8093/docs" in output
    assert "Trạng thái tunnel: tắt." in output


def test_enabled_tunnel_checks_public_readiness_before_printing_urls(launcher):
    status, commands, checks, stopped, output = launcher()
    assert status == 0
    assert len(commands) == stopped == 2
    assert commands[1][:5] == [
        "ngrok",
        "http",
        "127.0.0.1:8093",
        "--url",
        "https://member.example.test",
    ]
    assert checks == ["http://127.0.0.1:8093", "https://member.example.test"]
    assert "Trạng thái tunnel: online" in output
    assert "https://member.example.test/api/v1/payments/webhooks/sepay" in output


def test_missing_cli_leaves_backend_local(launcher, monkeypatch):
    monkeypatch.setattr(run_dev.shutil, "which", lambda _: None)
    status, commands, _, stopped, output = launcher()
    assert status == 0
    assert len(commands) == stopped == 1
    assert "Không tìm thấy ngrok CLI" in output


def test_cli_execution_failure_keeps_backend_local(launcher):
    status, commands, _, stopped, output = launcher(executable_error=True)
    assert status == 0
    assert len(commands) == 2 and stopped == 1
    assert "Không thể chạy ngrok CLI" in output
    assert "private native diagnostics" not in output


def test_backend_startup_failure_never_starts_tunnel(launcher):
    status, commands, checks, stopped, output = launcher(backend_code=1, backend_line="")
    assert status == 1
    assert len(commands) == stopped == 1
    assert checks == []
    assert "FastAPI chưa sẵn sàng" in output


@pytest.mark.parametrize("error", ["ERR_NGROK_4018", "ERR_NGROK_334"])
def test_ngrok_failure_leaves_local_backend_and_reports_safe_error(launcher, error):
    status, commands, checks, stopped, output = launcher(
        tunnel_code=1, tunnel_line=f"{error}: secret-in-child-output"
    )
    assert status == 0
    assert len(commands) == stopped == 2
    assert checks == ["http://127.0.0.1:8093"]
    assert error in output
    assert "secret-in-child-output" not in output
    assert "Ngrok Public URL:" not in output


def test_tunnel_start_log_alone_is_not_public_readiness(launcher):
    status, commands, checks, stopped, output = launcher(public_ready=False)
    assert status == 0
    assert len(commands) == stopped == 2
    assert "https://member.example.test" in checks
    assert "Hết thời gian xác minh URL công khai" in output
    assert "Ngrok Public URL:" not in output


def test_production_refuses_to_start_the_development_launcher(launcher, monkeypatch):
    monkeypatch.setenv("APP_ENV", "prod")
    status, commands, _, stopped, output = launcher()
    assert status == 1
    assert not commands and not stopped
    assert "production" in output


def test_detects_an_existing_listener():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
        listener.bind(("127.0.0.1", 0))
        listener.listen()
        assert not run_dev.port_available(listener.getsockname()[1])


def test_real_uvicorn_reload_keeps_one_tunnel_and_ctrl_c_cleans_up(tmp_path, monkeypatch, capsys):
    probe_app = (
        "from fastapi import FastAPI\n"
        "app = FastAPI()\n"
        "@app.get('/api/v1/health/ready')\n"
        "def ready(): return {'status': 'ok'}\n"
    )
    source = tmp_path / "probe_app.py"
    source.write_text(probe_app, encoding="utf-8")
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    local_url = f"http://127.0.0.1:{port}"
    public_url = "https://member.example.test"
    monkeypatch.setenv("APP_ENV", "local")
    monkeypatch.setenv("NGROK_ENABLED", "true")
    monkeypatch.setenv("NGROK_DOMAIN", "member.example.test")
    monkeypatch.setenv("NGROK_PORT", str(port))
    monkeypatch.setenv("WATCHFILES_FORCE_POLLING", "true")
    monkeypatch.setattr(run_dev.shutil, "which", lambda _: "ngrok")
    monkeypatch.setattr(run_dev, "BACKEND_DIR", tmp_path)
    monkeypatch.setattr(run_dev, "STARTUP_TIMEOUT", 12)
    handlers = {}
    monkeypatch.setattr(run_dev.signal, "signal", lambda signum, fn: handlers.update({signum: fn}))
    probes = run_dev.service_ready
    observer = run_dev.watch_output
    workers = Queue()
    online = Event()
    tunnels = []
    reload_log = []

    def start(command, cwd):
        if command[0] == "ngrok":
            record = '{"msg":"started tunnel","url":"https://member.example.test"}'
            process = start_process(
                [sys.executable, "-u", "-c", f"import time;print({record!r});time.sleep(60)"], cwd
            )
            tunnels.append(process)
            return process
        return start_process(
            ["probe_app:app" if arg == "app.main:app" else arg for arg in command], cwd
        )

    def watch(process, receive):
        def receive_with_pid(line):
            reload_log.append(line.rstrip())
            if "Started server process [" in line:
                workers.put(line.split("[")[-1].rstrip("]\n"))
            receive(line)

        return observer(process, receive_with_pid)

    def print_online(message):
        print(message)
        if message.startswith("Trạng thái tunnel: online"):
            online.set()

    monkeypatch.setattr(run_dev, "start_process", start)
    monkeypatch.setattr(run_dev, "watch_output", watch)
    monkeypatch.setattr(
        run_dev, "service_ready", lambda url: probes(local_url if url == public_url else url)
    )
    monkeypatch.setattr(run_dev, "print", print_online, raising=False)

    def trigger_reload():
        try:
            assert online.wait(12)
            previous = workers.get(timeout=5)
            # Wait for the file watcher to observe another Python revision.
            source.write_text(probe_app + "\n# Reload probe\n", encoding="utf-8")
            try:
                restarted = workers.get(timeout=12)
            except Empty:
                pytest.fail("\n".join(reload_log))
            assert restarted != previous
            assert len(tunnels) == 1 and tunnels[0].poll() is None
        finally:
            handlers[signal.SIGINT](signal.SIGINT, None)

    with ThreadPoolExecutor(max_workers=1) as executor:
        reloaded = executor.submit(trigger_reload)
        assert run_dev.main() == 0
        reloaded.result()
    assert len(tunnels) == 1 and tunnels[0].poll() is not None
    assert not probes(local_url)
    assert capsys.readouterr().out.count("Ngrok Public URL:") == 1


def test_cleanup_closes_child_listener_even_if_parent_already_exited():
    child = (
        "import socket,time;"
        "s=socket.socket();s.bind(('127.0.0.1',0));s.listen();"
        "print(s.getsockname()[1],flush=True);time.sleep(60)"
    )
    parent = f"import subprocess,sys;subprocess.Popen([sys.executable, '-c', {child!r}])"
    process = start_process([sys.executable, "-c", parent], Path(__file__).resolve().parents[1])
    try:
        listening = Event()
        port = []

        def receive(line):
            if line.strip().isdigit():
                port.append(int(line))
                listening.set()

        run_dev.watch_output(process, receive)
        assert listening.wait(5)
        assert process.wait(timeout=5) == 0
        with socket.create_connection(("127.0.0.1", port[0]), timeout=1):
            pass
    finally:
        stop_process(process)
    deadline = time.monotonic() + 5
    while time.monotonic() < deadline:
        try:
            with socket.create_connection(("127.0.0.1", port[0]), timeout=1):
                time.sleep(0.05)
        except OSError:
            break
    else:
        pytest.fail("The child listener still accepts connections after cleanup")
