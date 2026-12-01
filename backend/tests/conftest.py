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
