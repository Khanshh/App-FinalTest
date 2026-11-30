import json
import os
import re
import subprocess
import sys
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen


class LoginTest(unittest.TestCase):
    def test_swagger_and_login(self):
        # Uvicorn selects an available port for this isolated demo process.
        with subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "main:app", "--port", "0", "--no-access-log"],
            cwd=Path(__file__).parent,
            env={**os.environ, "OTP_DELIVERY": "console"},
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
        ) as server:
            try:
                for line in server.stderr:
                    match = re.search(r"http://127\.0\.0\.1:\d+", line)
                    if match:
                        break
                else:
                    self.fail("Uvicorn failed to start")
                base = match.group()
                with urlopen(base + "/docs", timeout=5) as response:
                    self.assertIn(b"SwaggerUIBundle", response.read())
                with urlopen(base + "/openapi.json", timeout=5) as response:
                    self.assertEqual(len(json.load(response)["paths"]), 2)

                def post(action, data, status):
                    req = Request(base + "/api/v1/auth/otp/" + action,
                                  data=json.dumps(data).encode(),
                                  headers={"Content-Type": "application/json"})
                    try:
                        response = urlopen(req, timeout=5)
                    except HTTPError as error:
                        response = error
                    with response:
                        self.assertEqual(response.status, status)
                        return json.load(response)

                post("request", {"email": "demo@example.com"}, 422)
                for email in ("first@gmail.com", "second@gmail.com"):
                    user = {"email": email}
                    post("request", user, 200)
                    code = re.search(r"OTP=(\d{6})", server.stdout.readline()).group(1)
                    wrong = f"{(int(code) + 1) % 1_000_000:06d}"
                    post("request", user, 429)
                    post("verify", dict(user, otp=wrong), 401)
                    if email == "first@gmail.com":
                        login = post("verify", dict(user, otp=code), 200)
                        self.assertTrue(login["authenticated"])
                        post("verify", dict(user, otp=code), 401)
                    else:
                        for status in [401, 401, 401, 429]:
                            post("verify", dict(user, otp=wrong), status)
                        post("verify", dict(user, otp=code), 429)
                        post("request", user, 429)
            finally:
                server.terminate()
