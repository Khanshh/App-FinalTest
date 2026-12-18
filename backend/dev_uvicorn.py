import argparse
import sys
from pathlib import Path

from uvicorn import Config, Server
from uvicorn._subprocess import get_subprocess
from uvicorn.supervisors import ChangeReload


class WindowsReload(ChangeReload):
    def restart(self) -> None:
        # The stock Windows reloader uses a console event that may not reach a
        # worker when Uvicorn is started by a launcher with redirected streams.
        self.process.terminate()
        self.process.join()
        self.process = get_subprocess(self.config, self.target, self.sockets)
        self.process.start()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("app")
    parser.add_argument("--host", required=True)
    parser.add_argument("--port", required=True, type=int)
    parser.add_argument("--reload", action="store_true", required=True)
    parser.add_argument("--log-level", default="info")
    args = parser.parse_args()
    sys.path.insert(0, str(Path.cwd()))
    config = Config(
        args.app, host=args.host, port=args.port, reload=args.reload, log_level=args.log_level
    )
    server = Server(config)
    with config.bind_socket() as listener:
        WindowsReload(config, target=server.run, sockets=[listener]).run()


if __name__ == "__main__":
    main()
