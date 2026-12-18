import ctypes
import os
import signal
import subprocess
from collections.abc import Sequence
from ctypes import wintypes
from pathlib import Path


class _JobBasicLimits(ctypes.Structure):
    _fields_ = [
        ("process_time_limit", ctypes.c_longlong),
        ("job_time_limit", ctypes.c_longlong),
        ("flags", wintypes.DWORD),
        ("min_working_set", ctypes.c_size_t),
        ("max_working_set", ctypes.c_size_t),
        ("active_process_limit", wintypes.DWORD),
        ("affinity", ctypes.c_size_t),
        ("priority_class", wintypes.DWORD),
        ("scheduling_class", wintypes.DWORD),
    ]


class _JobExtendedLimits(ctypes.Structure):
    _fields_ = [
        ("basic", _JobBasicLimits),
        ("io_counters", ctypes.c_ulonglong * 6),
        ("process_memory_limit", ctypes.c_size_t),
        ("job_memory_limit", ctypes.c_size_t),
        ("peak_process_memory", ctypes.c_size_t),
        ("peak_job_memory", ctypes.c_size_t),
    ]


class _WindowsJob:
    def __init__(self) -> None:
        kernel = ctypes.WinDLL("kernel32", use_last_error=True)
        self.close_handle = kernel.CloseHandle
        self.close_handle.argtypes = [wintypes.HANDLE]
        self.close_handle.restype = wintypes.BOOL
        self.assign = kernel.AssignProcessToJobObject
        self.assign.argtypes = [wintypes.HANDLE, wintypes.HANDLE]
        self.assign.restype = wintypes.BOOL
        create_job = kernel.CreateJobObjectW
        create_job.argtypes = [ctypes.c_void_p, wintypes.LPCWSTR]
        create_job.restype = wintypes.HANDLE
        set_job_info = kernel.SetInformationJobObject
        set_job_info.argtypes = [
            wintypes.HANDLE,
            ctypes.c_int,
            ctypes.c_void_p,
            wintypes.DWORD,
        ]
        set_job_info.restype = wintypes.BOOL

        self.handle = create_job(None, None)
        if not self.handle:
            raise ctypes.WinError(ctypes.get_last_error())
        limits = _JobExtendedLimits()
        limits.basic.flags = 0x2000  # JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        if not set_job_info(self.handle, 9, ctypes.byref(limits), ctypes.sizeof(limits)):
            error = ctypes.WinError(ctypes.get_last_error())
            self.close()
            raise error

    def attach(self, process: subprocess.Popen[str]) -> None:
        # Use the handle already owned by Popen to avoid reopening a potentially recycled PID.
        if not self.assign(self.handle, int(process._handle)):
            raise ctypes.WinError(ctypes.get_last_error())

    def close(self) -> None:
        if self.handle:
            self.close_handle(self.handle)
            self.handle = None


class DevProcess(subprocess.Popen[str]):
    def __init__(self, command: Sequence[str], cwd: Path) -> None:
        self.job = _WindowsJob() if os.name == "nt" else None
        try:
            super().__init__(
                command,
                cwd=cwd,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                encoding="utf-8",
                errors="replace",
                creationflags=subprocess.CREATE_NEW_PROCESS_GROUP if self.job is not None else 0,
                start_new_session=self.job is None,
            )
            if self.job is not None:
                try:
                    self.job.attach(self)
                except OSError:
                    self.kill()
                    self.wait()
                    raise
        except BaseException:
            if self.job is not None:
                self.job.close()
            raise


def start_process(command: Sequence[str], cwd: Path) -> DevProcess:
    return DevProcess(command, cwd)


def _signal_group(pid: int, signum: int) -> None:
    try:
        os.killpg(pid, signum)
    except ProcessLookupError:
        pass


def stop_process(process: DevProcess) -> None:
    if process.job is not None:
        process.job.close()
        process.wait(timeout=5)
        return
    _signal_group(process.pid, signal.SIGTERM)
    if process.poll() is None:
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            pass
    _signal_group(process.pid, signal.SIGKILL)
    process.wait(timeout=5)
