"""Create repeatable local demo accounts and support conversations."""

import argparse
from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.chat.models import Conversation, ConversationMember, Message
from app.core.config import get_settings
from app.identity.models import User, UserRole

DEMO_USERS = {
    "customer": (
        UUID("10000000-0000-4000-8000-000000000001"),
        "chat-customer@example.invalid",
        "Demo Customer",
    ),
    "owner": (
        UUID("10000000-0000-4000-8000-000000000002"),
        "chat-owner@example.invalid",
        "Demo Venue Owner",
    ),
    "admin": (
        UUID("10000000-0000-4000-8000-000000000003"),
        "chat-admin@example.invalid",
        "Demo Support Admin",
    ),
}

DEMO_CONVERSATIONS = {
    "unassigned": UUID("20000000-0000-4000-8000-000000000001"),
    "assigned": UUID("20000000-0000-4000-8000-000000000002"),
}

DEMO_MESSAGES = (
    (
        "unassigned",
        UUID("30000000-0000-4000-8000-000000000001"),
        "customer",
        "Chào admin, tôi cần hỗ trợ về tài khoản đặt sân.",
    ),
    (
        "unassigned",
        UUID("30000000-0000-4000-8000-000000000002"),
        "customer",
        "Tôi chưa nhận được email xác nhận.",
    ),
    (
        "assigned",
        UUID("30000000-0000-4000-8000-000000000003"),
        "owner",
        "Tôi là chủ sân, cần cập nhật thông tin cơ sở.",
    ),
    (
        "assigned",
        UUID("30000000-0000-4000-8000-000000000004"),
        "admin",
        "Chào bạn, tôi đã nhận yêu cầu. Bạn cho tôi biết tên cơ sở nhé.",
    ),
)


def ensure_demo_user(db: Session, key: str, role: str) -> User:
    user_id, email, full_name = DEMO_USERS[key]
    by_id = db.get(User, user_id)
    by_email = db.scalar(select(User).where(User.email == email))
    if by_id is not None and by_id.email != email:
        raise RuntimeError(f"Demo user id {user_id} belongs to a different account.")
    if by_email is not None and by_email.id != user_id:
        raise RuntimeError(f"Demo email {email} belongs to a different account.")

    user = by_id or by_email
    if user is None:
        user = User(id=user_id, email=email, full_name=full_name)
        db.add(user)
        db.flush()

    if db.get(UserRole, (user.id, role)) is None:
        db.add(UserRole(user_id=user.id, role_code=role))
    return user


def ensure_member(db: Session, conversation_id: UUID, user: User, kind: str) -> None:
    member = db.get(ConversationMember, (conversation_id, user.id))
    if member is None:
        db.add(
            ConversationMember(
                conversation_id=conversation_id,
                user_id=user.id,
                member_kind=kind,
            )
        )
    elif member.member_kind != kind:
        raise RuntimeError(f"Demo membership for {user.email} has an unexpected kind.")


def ensure_support_conversation(
    db: Session,
    key: str,
    requester: User,
    admin: User,
    *,
    assigned: bool,
) -> Conversation:
    conversation = db.get(Conversation, DEMO_CONVERSATIONS[key])
    existing_for_requester = db.scalar(
        select(Conversation).where(
            Conversation.kind == "SUPPORT",
            Conversation.support_requester_id == requester.id,
        )
    )
    if conversation is not None and conversation.support_requester_id != requester.id:
        raise RuntimeError(f"Demo conversation id {conversation.id} belongs to another requester.")
    if existing_for_requester is not None:
        if existing_for_requester.id != DEMO_CONVERSATIONS[key]:
            raise RuntimeError(
                f"Demo requester {requester.email} already has a different support conversation."
            )
        conversation = existing_for_requester

    if conversation is None:
        conversation = Conversation(
            id=DEMO_CONVERSATIONS[key],
            kind="SUPPORT",
            support_requester_id=requester.id,
            created_by=requester.id,
        )
        db.add(conversation)
        db.flush()

    ensure_member(db, conversation.id, requester, "SUPPORT_REQUESTER")
    if assigned:
        if conversation.assigned_admin_id not in (None, admin.id):
            raise RuntimeError("Demo support conversation has been claimed by another admin.")
        conversation.assigned_admin_id = admin.id
        conversation.assigned_at = conversation.assigned_at or datetime.now(timezone.utc)
        ensure_member(db, conversation.id, admin, "ADMIN")
    elif conversation.assigned_admin_id is not None:
        raise RuntimeError("Expected the demo support conversation to remain unassigned.")
    return conversation


def ensure_demo_message(
    db: Session,
    conversation: Conversation,
    message_id: UUID,
    sender: User,
    body: str,
) -> None:
    existing = db.scalar(
        select(Message).where(
            Message.conversation_id == conversation.id,
            Message.sender_id == sender.id,
            Message.client_message_id == message_id,
        )
    )
    if existing is not None:
        if existing.message_type != "TEXT" or existing.body != body:
            raise RuntimeError(f"Demo message {message_id} differs from the seed data.")
        return

    conversation.last_message_seq += 1
    message = Message(
        id=message_id,
        conversation_id=conversation.id,
        sequence=conversation.last_message_seq,
        sender_id=sender.id,
        message_type="TEXT",
        body=body,
        client_message_id=message_id,
    )
    db.add(message)
    db.flush()
    conversation.last_message_at = message.created_at


def seed_demo_data() -> None:
    settings = get_settings()
    if settings.app_env != "local":
        raise RuntimeError("Demo seed is allowed only when APP_ENV=local.")

    engine = create_engine(settings.database_url, pool_pre_ping=True)
    try:
        with Session(engine, expire_on_commit=False) as db, db.begin():
            customer = ensure_demo_user(db, "customer", "CUSTOMER")
            owner = ensure_demo_user(db, "owner", "OWNER")
            admin = ensure_demo_user(db, "admin", "ADMIN")

            conversations = {
                "unassigned": ensure_support_conversation(
                    db, "unassigned", customer, admin, assigned=False
                ),
                "assigned": ensure_support_conversation(
                    db, "assigned", owner, admin, assigned=True
                ),
            }
            users = {"customer": customer, "owner": owner, "admin": admin}
            for conversation_key, message_id, sender_key, body in DEMO_MESSAGES:
                ensure_demo_message(
                    db,
                    conversations[conversation_key],
                    message_id,
                    users[sender_key],
                    body,
                )
        print("Local chat demo data is ready (2 support threads, 4 messages).")
    finally:
        engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--apply",
        action="store_true",
        help="insert demo rows into the configured local database",
    )
    args = parser.parse_args()
    if not args.apply:
        parser.error("pass --apply to insert data into the configured local database")
    seed_demo_data()


if __name__ == "__main__":
    main()
