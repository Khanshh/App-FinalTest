import json
import re
import shutil
import signal
import socket
import subprocess
import sys
import time
from collections.abc import Callable
from pathlib import Path
from threading import Event, Thread
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

from pydantic import ValidationError

from app.core.dev_config import DevSettings
from dev_process import start_process, stop_process

BACKEND_DIR = Path(__file__).resolve().parent
HOST = "127.0.0.1"
READY_PATH = "/api/v1/health/ready"
SEPAY_PATH = "/api/v1/payments/webhooks/sepay"
STARTUP_TIMEOUT = 30
DOMAIN_LABEL = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", re.ASCII)
NGROK_CODE = re.compile(r"\bERR_NGROK_[0-9]+\b")
NGROK_ERRORS = {
    "ERR_NGROK_105": "Authtoken của ngrok không hợp lệ.",
    "ERR_NGROK_106": "Authtoken không tương thích với phiên bản ngrok đang dùng.",
    "ERR_NGROK_107": "Authtoken của ngrok không hợp lệ hoặc đã bị thu hồi.",
    "ERR_NGROK_108": "Tài khoản ngrok đã đạt giới hạn số phiên đang chạy.",
    "ERR_NGROK_334": "Tên miền đang được một tunnel khác sử dụng.",
    "ERR_NGROK_4018": "CLI ngrok chưa được xác thực.",
}


def public_url_for(domain: str) -> str | None:
    hostname = domain.strip().lower().removeprefix("https://").removesuffix("/")
    labels = hostname.split(".")
    if len(hostname) > 253 or len(labels) < 2 or not all(map(DOMAIN_LABEL.fullmatch, labels)):
        return None
    return f"https://{hostname}"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def service_ready(base: str) -> bool:
    opener = build_opener(ProxyHandler({}), NoRedirect())
    request = Request(
        f"{base}{READY_PATH}",
        headers={"Accept": "application/json", "User-Agent": "shuttle-dev-readiness/1"},
    )
    try:
        with opener.open(request, timeout=2) as response:
            return response.status == 200 and json.loads(response.read(4096)) == {"status": "ok"}
    except (OSError, ValueError):
        return False


def port_available(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
        if sys.platform == "win32":
            listener.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        else:
            listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            listener.bind((HOST, port))
        except OSError:
            return False
    return True


def watch_output(process: subprocess.Popen[str], receive: Callable[[str], None]) -> Thread:
    def read() -> None:
        assert process.stdout is not None
        with process.stdout:
            for line in process.stdout:
                receive(line)

    reader = Thread(target=read, daemon=True)
    reader.start()
    return reader


class TunnelStatus:
    def __init__(self, url: str):
        self.url = url
        self.started = Event()
        self.code: str | None = None
        self.reason: str | None = None

    def receive(self, line: str) -> None:
        if code := NGROK_CODE.search(line):
            self.code = code[0]
        if "authentication failed" in line.lower():
            self.reason = "CLI ngrok chưa được xác thực hoặc thông tin xác thực không hợp lệ."
        elif "already online" in line.lower():
            self.reason = "Tên miền đang được một tunnel khác sử dụng."
        try:
            entry = json.loads(line)
        except ValueError:
            return
        if (
            isinstance(entry, dict)
            and entry.get("msg") in ("started tunnel", "started endpoint")
            and entry.get("url") == self.url
        ):
            self.started.set()

    def failure(self, default: str) -> str:
        if self.code:
            return f"{NGROK_ERRORS.get(self.code, self.reason or default)} ({self.code})"
        return self.reason or default


def wait_until_ready(
    process: subprocess.Popen[str],
    ready: Callable[[], bool],
    stopping: Event,
    upstream: subprocess.Popen[str] | None = None,
) -> bool:
    deadline = time.monotonic() + STARTUP_TIMEOUT
    while not stopping.is_set() and process.poll() is None and time.monotonic() < deadline:
        if upstream is not None and upstream.poll() is not None:
            return False
        if ready():
            return process.poll() is None and not stopping.is_set()
        stopping.wait(0.25)
    return False


def main() -> int:
    try:
        settings = DevSettings()
    except ValidationError:
        print("Cấu hình dev không hợp lệ. Kiểm tra APP_ENV, NGROK_ENABLED và NGROK_PORT.")
        return 1
    if settings.app_env == "prod":
        print("run_dev.py chỉ dành cho development. Dùng lệnh Uvicorn hiện có cho production.")
        return 1
    port = settings.ngrok_port
    if not port_available(port):
        print(f"Cổng {port} đang được sử dụng hoặc không thể mở. Hãy chọn NGROK_PORT khác.")
        return 1

    stopping = Event()
    for signum in (signal.SIGINT, signal.SIGTERM, getattr(signal, "SIGBREAK", None)):
        if signum is not None:
            signal.signal(signum, lambda *_: stopping.set())

    local_url = f"http://{HOST}:{port}"
    backend = tunnel = None
    tunnel_status = None
    tunnel_reader = None
    try:
        uvicorn_command = (
            [str(Path(__file__).with_name("dev_uvicorn.py"))]
            if sys.platform == "win32"
            else ["-m", "uvicorn"]
        )
        try:
            backend = start_process(
                [
                    sys.executable,
                    *uvicorn_command,
                    "app.main:app",
                    "--reload",
                    "--host",
                    HOST,
                    "--port",
                    str(port),
                    "--log-level",
                    "info",
                ],
                BACKEND_DIR,
            )
        except OSError:
            print("Không thể khởi chạy Uvicorn. Kiểm tra môi trường Python của backend.")
            return 1

        started = Event()

        def observe_backend(line: str) -> None:
            if "Uvicorn running on " in line:
                started.set()

        watch_output(backend, observe_backend)
        if not wait_until_ready(
            backend, lambda: started.is_set() and service_ready(local_url), stopping
        ):
            if stopping.is_set():
                return 0
            print(
                f"FastAPI chưa sẵn sàng tại {local_url}{READY_PATH}. "
                "Kiểm tra cấu hình backend, cổng HTTP và kết nối PostgreSQL."
            )
            print("Trạng thái tunnel: chưa mở.")
            return 1

        print(f"FastAPI Local URL: {local_url}")
        print(f"Swagger URL: {local_url}/docs")
        print(f"SePay Webhook URL (local): {local_url}{SEPAY_PATH}")
        if not settings.ngrok_enabled or settings.app_env != "local":
            print("Trạng thái tunnel: tắt.")
        elif (public_url := public_url_for(settings.ngrok_domain)) is None:
            print("Trạng thái tunnel: lỗi. NGROK_DOMAIN cần là tên miền HTTPS hợp lệ.")
        elif (ngrok := shutil.which("ngrok")) is None:
            print("Trạng thái tunnel: lỗi. Không tìm thấy ngrok CLI trong PATH.")
        else:
            print("Cảnh báo: ngrok sẽ công khai backend development qua Internet.")
            try:
                tunnel = start_process(
                    [
                        ngrok,
                        "http",
                        f"{HOST}:{port}",
                        "--url",
                        public_url,
                        "--log",
                        "stdout",
                        "--log-format",
                        "json",
                        "--log-level",
                        "info",
                    ],
                    BACKEND_DIR,
                )
            except OSError:
                print("Trạng thái tunnel: lỗi. Không thể chạy ngrok CLI từ PATH.")
            else:
                tunnel_status = TunnelStatus(public_url)
                tunnel_reader = watch_output(tunnel, tunnel_status.receive)
                if wait_until_ready(
                    tunnel,
                    lambda: (
                        tunnel_status.started.is_set()
                        and backend.poll() is None
                        and service_ready(public_url)
                    ),
                    stopping,
                    upstream=backend,
                ):
                    print(f"Ngrok Public URL: {public_url}")
                    print(f"SePay Webhook URL: {public_url}{SEPAY_PATH}")
                    print("Trạng thái tunnel: online, đã kiểm tra readiness qua URL công khai.")
                else:
                    if not stopping.is_set():
                        if tunnel.poll() is not None:
                            tunnel_reader.join(timeout=0.5)
                        reason = tunnel_status.failure(
                            "Ngrok thoát khi khởi động."
                            if tunnel.poll() is not None
                            else "Hết thời gian xác minh URL công khai."
                        )
                        print(f"Trạng thái tunnel: lỗi. {reason} Backend local vẫn chạy.")
                    stop_process(tunnel)
                    tunnel = None
        while not stopping.is_set() and backend.poll() is None:
            if tunnel is not None and tunnel.poll() is not None:
                assert tunnel_status is not None and tunnel_reader is not None
                tunnel_reader.join(timeout=0.5)
                reason = tunnel_status.failure("Tiến trình ngrok đã dừng.")
                print(f"Trạng thái tunnel: offline. {reason} Backend local vẫn chạy.")
                stop_process(tunnel)
                tunnel = None
            stopping.wait(0.25)
        if not stopping.is_set():
            print(f"FastAPI đã dừng (mã thoát {backend.returncode}).")
            return 1
        return 0
    finally:
        try:
            if tunnel is not None:
                stop_process(tunnel)
        finally:
            if backend is not None:
                stop_process(backend)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)
    sys.exit(main())
