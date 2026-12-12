from unittest.mock import Mock, patch
from uuid import uuid4

import pytest
from fastapi import Depends
from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError

from app.api.admin_auth import require_admin
from app.core.database import get_db
from app.identity.models import User
from app.identity.sessions import InvalidSession
from app.main import create_app

ADMIN_ME = "/api/v1/admin/me"
BEARER = {"Authorization": "Bearer test-token"}


@pytest.fixture
def client():
    app = create_app()
    app.dependency_overrides[get_db] = lambda: Mock()
    with TestClient(app) as client:
        yield client


def assert_problem(response, status, code):
    assert response.status_code == status
    assert response.headers["content-type"] == "application/problem+json"
    assert response.headers["cache-control"] == "no-store"
    body = response.json()
    assert body["status"] == status
    assert body["code"] == code
    assert body["type"] and body["title"] and body["detail"]


def test_missing_token(client):
    assert_problem(client.get(ADMIN_ME), 401, "SESSION_INVALID")


@pytest.mark.parametrize("roles", [["ADMIN"], ["CUSTOMER", "ADMIN"]])
def test_admin_identity(client, roles):
    user = User(id=uuid4(), email="admin@example.test")
    with (
        patch("app.api.admin_auth.current_user", return_value=user) as identity,
        patch("app.api.admin_auth.get_user_roles", return_value=roles) as permissions,
    ):
        response = client.get(ADMIN_ME, headers=BEARER)
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    assert response.json() == {"userId": str(user.id), "email": user.email, "roles": roles}
    identity.assert_called_once()
    permissions.assert_called_once()


@pytest.mark.parametrize("role", ["CUSTOMER", "OWNER"])
def test_non_admin_is_forbidden(client, role):
    with (
        patch("app.api.admin_auth.current_user", return_value=User(id=uuid4())),
        patch("app.api.admin_auth.get_user_roles", return_value=[role]),
    ):
        assert_problem(client.get(ADMIN_ME, headers=BEARER), 403, "FORBIDDEN")


def test_invalid_token(client):
    with patch("app.api.admin_auth.current_user", side_effect=InvalidSession):
        assert_problem(client.get(ADMIN_ME, headers=BEARER), 401, "SESSION_INVALID")


@pytest.mark.parametrize("failed_lookup", ["current_user", "get_user_roles"])
def test_database_unavailable(client, failed_lookup):
    with (
        patch("app.api.admin_auth.current_user", return_value=User(id=uuid4())),
        patch(f"app.api.admin_auth.{failed_lookup}", side_effect=SQLAlchemyError),
    ):
        assert_problem(client.get(ADMIN_ME, headers=BEARER), 503, "SESSION_UNAVAILABLE")


def test_denial_stops_endpoint(client):
    action = Mock()

    @client.app.get("/probe", dependencies=[Depends(require_admin)])
    def protected_action():
        action()

    assert_problem(client.get("/probe"), 401, "SESSION_INVALID")
    with (
        patch("app.api.admin_auth.current_user", return_value=User(id=uuid4())),
        patch("app.api.admin_auth.get_user_roles", return_value=["OWNER"]),
    ):
        assert_problem(client.get("/probe", headers=BEARER), 403, "FORBIDDEN")
    action.assert_not_called()
