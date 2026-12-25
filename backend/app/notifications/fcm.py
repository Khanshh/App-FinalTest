"""Firebase HTTP v1 transport. No credentials or message contents in logs."""

from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal
from uuid import UUID

from google.auth.transport.requests import AuthorizedSession
from google.oauth2.service_account import Credentials

Outcome = Literal["sent", "retry", "unregistered", "failed"]


@dataclass(frozen=True)
class Message:
    session_id: UUID
    notification_id: UUID
    recipient_id: UUID
    token: str = field(repr=False)
    title: str
    body: str = field(repr=False)


class Firebase:
    def __init__(self, path: Path):
        credentials = Credentials.from_service_account_file(
            path, scopes=["https://www.googleapis.com/auth/firebase.messaging"]
        )
        if not credentials.project_id:
            raise ValueError("Missing Firebase project ID")
        self.url = f"https://fcm.googleapis.com/v1/projects/{credentials.project_id}/messages:send"
        self.http = AuthorizedSession(credentials, refresh_timeout=10)

    def send(self, message: Message) -> Outcome:
        key = str(message.notification_id)
        # Both platforms render the notification without a running JS process.
        payload = {
            "token": message.token,
            "notification": {"title": message.title, "body": message.body[:400]},
            "data": {"notificationId": key, "recipientId": str(message.recipient_id)},
            "apns": {
                "headers": {
                    "apns-push-type": "alert",
                    "apns-priority": "10",
                    "apns-collapse-id": key,
                },
                "payload": {"aps": {"sound": "default"}},
            },
            "android": {
                "priority": "HIGH",
                "ttl": "3600s",
                "notification": {
                    "channel_id": "shuttle",
                    "sound": "default",
                    "default_vibrate_timings": True,
                    "tag": key,
                },
            },
        }
        response = self.http.post(
            self.url, json={"message": payload}, timeout=10, max_allowed_time=30
        )
        if response.ok:
            return "sent"
        if response.status_code == 404:
            details = response.json().get("error", {}).get("details", [])
            if any(detail.get("errorCode") == "UNREGISTERED" for detail in details):
                return "unregistered"
        if response.status_code in (408, 429) or response.status_code >= 500:
            return "retry"
        return "failed"
