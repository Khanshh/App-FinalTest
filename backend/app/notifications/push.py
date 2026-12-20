"""Transactional push outbox. Only the worker contacts Firebase."""

import asyncio
import logging
from collections.abc import Callable
from contextlib import asynccontextmanager
from datetime import timedelta
from functools import lru_cache
from uuid import UUID

from google.auth.exceptions import GoogleAuthError
from requests.exceptions import RequestException
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_engine
from app.identity.sessions import active_session_ids, utc_now
from app.notifications.fcm import Firebase, Message, Outcome
from app.notifications.models import Notification, PushDelivery, PushDevice

logger = logging.getLogger(__name__)
MAX_ATTEMPTS = 5


@lru_cache
def _firebase() -> Firebase | None:
    settings = get_settings()
    if settings.app_env == "test" or not settings.fcm_credentials_file:
        return None
    try:
        return Firebase(settings.fcm_credentials_file)
    except (ValueError, OSError, GoogleAuthError, TypeError):
        logger.error("Cannot load FCM credentials. Push disabled.")
        return None


def configured() -> bool:
    return _firebase() is not None


def register(db: Session, session_id: UUID, token: str) -> None:
    # Serialize transfers of a shared handset. Cascading removes the old login's pending jobs.
    db.execute(select(func.pg_advisory_xact_lock(func.hashtext(token))))
    db.execute(
        delete(PushDevice).where(PushDevice.token == token, PushDevice.session_id != session_id)
    )
    db.execute(
        insert(PushDevice)
        .values(session_id=session_id, token=token)
        .on_conflict_do_update(index_elements=[PushDevice.session_id], set_={"token": token})
    )


def unregister(db: Session, session_id: UUID) -> None:
    db.execute(delete(PushDevice).where(PushDevice.session_id == session_id))


def enqueue(db: Session, item: Notification) -> None:
    if not configured():
        return
    devices = db.scalars(
        select(PushDevice.session_id)
        .where(PushDevice.session_id.in_(active_session_ids(db, item.recipient_id)))
        .with_for_update(read=True, key_share=True)
    )
    db.add_all(PushDelivery(session_id=sid, notification_id=item.id) for sid in devices)


def _claim(db: Session) -> Message | None:
    job = db.scalar(
        select(PushDelivery)
        .where(PushDelivery.due_at <= func.now())
        .order_by(PushDelivery.due_at)
        .limit(1)
        .with_for_update(skip_locked=True)
    )
    if not job:
        return None
    item = db.get(Notification, job.notification_id)
    if (
        item.deleted_at
        or item.read_at
        or job.attempts >= MAX_ATTEMPTS
        or job.session_id not in active_session_ids(db, item.recipient_id)
    ):
        db.delete(job)
        return None
    device = db.get(PushDevice, job.session_id)
    job.attempts += 1
    # Commit the lease before doing network I/O. A crashed worker leaves a retriable job.
    job.due_at = utc_now() + timedelta(minutes=2 ** (job.attempts - 1))
    return Message(job.session_id, item.id, item.recipient_id, device.token, item.title, item.body)


def deliver_one(db: Session, send: Callable[[Message], Outcome]) -> bool:
    with db.begin():
        message = _claim(db)
    if message is None:
        return False
    result = send(message)
    with db.begin():
        if result == "unregistered":
            db.execute(
                delete(PushDevice).where(
                    PushDevice.session_id == message.session_id, PushDevice.token == message.token
                )
            )
        elif result != "retry":
            db.execute(
                delete(PushDelivery).where(
                    PushDelivery.session_id == message.session_id,
                    PushDelivery.notification_id == message.notification_id,
                )
            )
    if result in ("failed", "retry"):
        logger.warning("FCM delivery status: %s", result)
    return True


def _dispatch(firebase: Firebase) -> bool:
    with Session(get_engine()) as db:
        return deliver_one(db, firebase.send)


async def _run(firebase: Firebase, stop: asyncio.Event) -> None:
    while not stop.is_set():
        try:
            if await asyncio.to_thread(_dispatch, firebase):
                continue
        except (GoogleAuthError, RequestException, SQLAlchemyError, ValueError) as exc:
            logger.warning("Push worker failed (%s)", type(exc).__name__)
        try:
            await asyncio.wait_for(stop.wait(), timeout=2)
        except TimeoutError:
            pass


@asynccontextmanager
async def push_worker():
    firebase = _firebase()
    if firebase is None:
        yield
        return
    stop = asyncio.Event()
    task = asyncio.create_task(_run(firebase, stop))
    try:
        yield
    finally:
        stop.set()
        await task
        firebase.http.close()
        _firebase.cache_clear()
