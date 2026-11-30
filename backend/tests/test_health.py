from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app.core.database import get_db
from app.main import create_app


def test_liveness_does_not_require_database():
    with TestClient(create_app()) as client:
        response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_readiness_hides_database_error():
    class FailingSession:
        def execute(self, _statement):
            raise OperationalError("secret SQL", {}, Exception("secret credentials"))

    app = create_app()
    app.dependency_overrides[get_db] = lambda: FailingSession()
    with TestClient(app) as client:
        response = client.get("/api/v1/health/ready")
    assert response.status_code == 503
    assert response.json() == {"status": "unavailable"}
    assert "secret" not in response.text


def test_readiness_success():
    class HealthySession:
        def execute(self, _statement):
            return None

    app = create_app()
    app.dependency_overrides[get_db] = lambda: HealthySession()
    with TestClient(app) as client:
        assert client.get("/api/v1/health/ready").json() == {"status": "ok"}
