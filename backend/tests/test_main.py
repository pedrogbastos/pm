import pytest
from fastapi.testclient import TestClient

from main import app, frontend_dir, session_cookie_name

@pytest.fixture
def client():
    with TestClient(app) as client:
        yield client


@pytest.mark.skipif(
    not (frontend_dir / "index.html").is_file(),
    reason="Build the frontend static export to run this integration test.",
)
def test_root_serves_static_html(client):
    response = client.get("/")

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/html")
    assert "Kanban Studio</h1>" in response.text
    assert "Checking your session" in response.text
    assert "Align roadmap themes" not in response.text


def test_health_returns_json(client):
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


@pytest.mark.parametrize(
    "credentials",
    [
        {"username": "user", "password": "incorrect"},
        {"username": "other", "password": "password"},
    ],
)
def test_rejects_invalid_login(client, credentials):
    response = client.post("/api/auth/login", json=credentials)

    assert response.status_code == 401
    assert response.json() == {"detail": "Invalid username or password."}
    assert "set-cookie" not in response.headers


@pytest.mark.parametrize("cookie", [None, "forged-token"])
def test_session_rejects_absent_or_invalid_cookie(client, cookie):
    if cookie:
        client.cookies.set(session_cookie_name, cookie)

    response = client.get("/api/auth/session")

    assert response.status_code == 401
    assert response.headers["cache-control"] == "no-store"


def test_login_sets_cookie_and_creates_session(client):
    response = client.post("/api/auth/login", json={"username": "user", "password": "password"})

    assert response.status_code == 204
    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie
    assert "samesite=strict" in cookie
    assert "path=/api" in cookie

    session = client.get("/api/auth/session")
    assert session.status_code == 200
    assert session.json() == {"username": "user"}
    assert session.headers["cache-control"] == "no-store"
    client.post("/api/auth/logout")


def test_logout_clears_cookie_and_revokes_session(client):
    login = client.post("/api/auth/login", json={"username": "user", "password": "password"})
    assert login.status_code == 204
    token = client.cookies.get(session_cookie_name)
    assert token

    logout = client.post("/api/auth/logout")

    assert logout.status_code == 204
    assert "max-age=0" in logout.headers["set-cookie"].lower()
    assert client.cookies.get(session_cookie_name) is None
    assert client.get("/api/auth/session").status_code == 401
    assert client.get(
        "/api/auth/session", headers={"Cookie": f"{session_cookie_name}={token}"}
    ).status_code == 401
    assert client.post("/api/auth/logout").status_code == 204
