import pytest
from fastapi.testclient import TestClient

from backend.main import app


@pytest.fixture
def database_path(tmp_path, monkeypatch):
    path = tmp_path / "data" / "db.sqlite3"
    monkeypatch.setenv("DATABASE_PATH", str(path))
    return path


@pytest.fixture
def client(database_path):
    with TestClient(app) as client:
        yield client


@pytest.fixture
def signed_in(client):
    response = client.post("/api/auth/login", json={"username": "user", "password": "password"})
    assert response.status_code == 204
    return client


@pytest.fixture
def board_url(signed_in):
    """Content URL of the demo user's seeded board."""
    [board] = signed_in.get("/api/boards").json()
    return f"/api/boards/{board['id']}/content"


@pytest.fixture
def new_user(client):
    """Register another user and return a client holding that user's session."""

    def register(username, password="correct-horse"):
        # The app is already started by `client`, so a second client shares its database.
        other = TestClient(app)
        response = other.post("/api/auth/register", json={"username": username, "password": password})
        assert response.status_code == 201, response.text
        return other

    return register
