import argparse
import getpass
import os

import uvicorn


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Start the local Gmail OTP API")
    parser.add_argument("--console", action="store_true", help="Print OTP locally for testing")
    args = parser.parse_args()
    os.environ["OTP_DELIVERY"] = "console" if args.console else "smtp"
    if not args.console:
        os.environ["OTP_SMTP_USER"] = input("Sender Gmail: ").strip()
        os.environ["OTP_SMTP_PASSWORD"] = getpass.getpass("Sender App Password: ").replace(" ", "")
    uvicorn.run("main:app", host="127.0.0.1", port=8081)
