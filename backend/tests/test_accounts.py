import sqlite3
from contextlib import closing

import pytest
from fastapi.testclient import TestClient

from backend.accounts import SESSION_COOKIE, hash_password, password_matches
from backend.main import app


def login(client, username="user", password="password"):
    return client.post("/api/auth/login", json={"username": username, "password": password})


def test_password_hashes_are_salted_and_verified():
    first, second = hash_password("correct-horse"), hash_password("correct-horse")

    assert first != second
    assert first.startswith("scrypt$")
    assert password_matches("correct-horse", first)
    assert not password_matches("wrong-horse", first)
    assert not password_matches("correct-horse", "")
    assert not password_matches("correct-horse", "md5$00$00")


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
        client.cookies.set(SESSION_COOKIE, cookie)

    response = client.get("/api/auth/session")

    assert response.status_code == 401
    assert response.headers["cache-control"] == "no-store"


def test_login_sets_cookie_and_creates_session(client):
    response = login(client)

    assert response.status_code == 204
    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie
    assert "samesite=strict" in cookie
    assert "path=/api" in cookie
    assert "max-age=2592000" in cookie

    session = client.get("/api/auth/session")
    assert session.status_code == 200
    assert session.json() == {"username": "user"}
    assert session.headers["cache-control"] == "no-store"


def test_sessions_store_only_a_token_hash(client, database_path):
    login(client)
    token = client.cookies.get(SESSION_COOKIE)

    with closing(sqlite3.connect(database_path)) as connection:
        stored = connection.execute("SELECT token_hash FROM sessions").fetchall()
        password_hash = connection.execute("SELECT password_hash FROM users").fetchone()[0]

    assert len(stored) == 1
    assert token not in stored[0][0]
    assert "password" not in password_hash


def test_logout_clears_cookie_and_revokes_session(client):
    assert login(client).status_code == 204
    token = client.cookies.get(SESSION_COOKIE)

    logout = client.post("/api/auth/logout")

    assert logout.status_code == 204
    assert "max-age=0" in logout.headers["set-cookie"].lower()
    assert client.cookies.get(SESSION_COOKIE) is None
    assert client.get("/api/auth/session").status_code == 401
    assert client.get("/api/auth/session", headers={"Cookie": f"{SESSION_COOKIE}={token}"}).status_code == 401
    assert client.post("/api/auth/logout").status_code == 204


def test_signing_in_again_replaces_the_previous_session(client):
    login(client)
    first = client.cookies.get(SESSION_COOKIE)

    login(client)

    assert client.cookies.get(SESSION_COOKIE) != first
    assert client.get("/api/auth/session", headers={"Cookie": f"{SESSION_COOKIE}={first}"}).status_code == 401


def test_expired_sessions_are_rejected(client, database_path):
    login(client)
    with closing(sqlite3.connect(database_path)) as connection:
        connection.execute("UPDATE sessions SET created_at = datetime('now', '-31 days')")
        connection.commit()

    assert client.get("/api/auth/session").status_code == 401


def test_register_creates_an_account_with_an_empty_board(client):
    response = client.post("/api/auth/register", json={"username": "  Alice.Smith ", "password": "correct-horse"})

    assert response.status_code == 201
    assert "httponly" in response.headers["set-cookie"].lower()
    assert client.get("/api/auth/session").json() == {"username": "alice.smith"}
    [board] = client.get("/api/boards").json()
    assert board["name"] == "My board"
    assert board["cardCount"] == 0

    client.post("/api/auth/logout")
    assert login(client, "ALICE.SMITH", "correct-horse").status_code == 204


@pytest.mark.parametrize(
    "registration",
    [
        {"username": "ab", "password": "correct-horse"},
        {"username": "a" * 33, "password": "correct-horse"},
        {"username": "has space", "password": "correct-horse"},
        {"username": "emoji☃", "password": "correct-horse"},
        {"username": "valid", "password": "short"},
        {"username": "valid"},
    ],
)
def test_register_rejects_invalid_input(client, registration):
    response = client.post("/api/auth/register", json=registration)

    assert response.status_code == 422
    assert "set-cookie" not in response.headers


def test_register_rejects_a_taken_username(client, new_user):
    new_user("taken")

    response = client.post("/api/auth/register", json={"username": "TAKEN", "password": "another-pass"})

    assert response.status_code == 409
    assert response.json() == {"detail": "That username is taken."}
    assert client.get("/api/auth/session").status_code == 401


def test_change_password_signs_out_other_sessions(client, new_user):
    first = new_user("carol", "first-password")
    second = TestClient(app)
    assert login(second, "carol", "first-password").status_code == 204

    wrong = first.put("/api/account/password", json={"currentPassword": "nope", "newPassword": "second-password"})
    assert wrong.status_code == 403
    too_short = first.put("/api/account/password", json={"currentPassword": "first-password", "newPassword": "x"})
    assert too_short.status_code == 422

    changed = first.put(
        "/api/account/password", json={"currentPassword": "first-password", "newPassword": "second-password"}
    )

    assert changed.status_code == 204
    assert first.get("/api/auth/session").status_code == 200
    assert second.get("/api/auth/session").status_code == 401
    assert login(client, "carol", "first-password").status_code == 401
    assert login(client, "carol", "second-password").status_code == 204


def test_delete_account_removes_boards_and_sessions(client, new_user, database_path):
    doomed = new_user("dave")
    doomed.post("/api/boards", json={"name": "Second board"})

    assert doomed.post("/api/account/delete", json={"password": "wrong"}).status_code == 403
    response = doomed.post("/api/account/delete", json={"password": "correct-horse"})

    assert response.status_code == 204
    assert "max-age=0" in response.headers["set-cookie"].lower()
    assert login(client, "dave", "correct-horse").status_code == 401
    with closing(sqlite3.connect(database_path)) as connection:
        assert connection.execute("SELECT count(*) FROM boards").fetchone() == (1,)
        assert connection.execute("SELECT count(*) FROM sessions").fetchone() == (0,)
    # The username can be registered again.
    new_user("dave")


def test_account_routes_require_a_session(client):
    assert client.put("/api/account/password", json={"currentPassword": "a", "newPassword": "abcdefgh"}).status_code == 401
    assert client.post("/api/account/delete", json={"password": "password"}).status_code == 401
