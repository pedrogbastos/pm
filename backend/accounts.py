import hashlib
import hmac
import re
import sqlite3
from dataclasses import dataclass
from secrets import token_bytes, token_urlsafe
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response
from pydantic import BaseModel, Field, field_validator

from backend.board import create_board
from backend.db import Database

SESSION_COOKIE = "kanban_session"
SESSION_DAYS = 30
USERNAME_PATTERN = re.compile(r"[a-z0-9_.-]{3,32}")
PASSWORD_LENGTH = Field(min_length=8, max_length=256)

SessionCookie = Annotated[str, Cookie(alias=SESSION_COOKIE)]
router = APIRouter(prefix="/api")


@dataclass(frozen=True)
class User:
    id: int
    username: str


class Credentials(BaseModel):
    username: str
    password: str


class Registration(BaseModel):
    username: str
    password: Annotated[str, PASSWORD_LENGTH]

    @field_validator("username")
    @classmethod
    def normalize_username(cls, value: str) -> str:
        value = value.strip().lower()
        if not USERNAME_PATTERN.fullmatch(value):
            raise ValueError("Use 3 to 32 letters, digits, dots, dashes, or underscores.")
        return value


class PasswordChange(BaseModel):
    currentPassword: str
    newPassword: Annotated[str, PASSWORD_LENGTH]


class PasswordConfirmation(BaseModel):
    password: str


class UsernameTaken(Exception):
    pass


def hash_password(password: str) -> str:
    salt = token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)
    return f"scrypt${salt.hex()}${digest.hex()}"


def password_matches(password: str, stored: str) -> bool:
    try:
        scheme, salt, digest = stored.split("$")
    except ValueError:
        return False
    if scheme != "scrypt":
        return False
    candidate = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=2**14, r=8, p=1)
    return hmac.compare_digest(candidate.hex(), digest)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_user(connection: sqlite3.Connection, username: str, password: str) -> int:
    try:
        return connection.execute(
            "INSERT INTO users (username, password_hash) VALUES (?, ?) RETURNING id",
            (username, hash_password(password)),
        ).fetchone()[0]
    except sqlite3.IntegrityError:
        raise UsernameTaken from None


def authenticate(connection: sqlite3.Connection, username: str, password: str) -> User | None:
    row = connection.execute(
        "SELECT id, username, password_hash FROM users WHERE username = ?",
        (username.strip().lower(),),
    ).fetchone()
    if row is None or not password_matches(password, row[2]):
        return None
    return User(row[0], row[1])


def start_session(connection: sqlite3.Connection, user_id: int) -> str:
    token = token_urlsafe()
    connection.execute(
        "INSERT INTO sessions (token_hash, user_id) VALUES (?, ?)", (hash_token(token), user_id)
    )
    return token


def session_user(connection: sqlite3.Connection, token: str) -> User | None:
    row = connection.execute(
        """
        SELECT users.id, users.username FROM sessions JOIN users ON users.id = sessions.user_id
        WHERE sessions.token_hash = ? AND sessions.created_at > datetime('now', ?)
        """,
        (hash_token(token), f"-{SESSION_DAYS} days"),
    ).fetchone()
    return User(*row) if row else None


def end_session(connection: sqlite3.Connection, token: str) -> None:
    connection.execute("DELETE FROM sessions WHERE token_hash = ?", (hash_token(token),))


def require_user(connection: Database, token: SessionCookie = "") -> User:
    user = session_user(connection, token) if token else None
    if user is None:
        raise HTTPException(
            status_code=401, detail="Sign in to continue.", headers={"Cache-Control": "no-store"}
        )
    return user


CurrentUser = Annotated[User, Depends(require_user)]


def signed_in_response(status_code: int, token: str) -> Response:
    response = Response(status_code=status_code)
    response.set_cookie(
        SESSION_COOKIE, token, max_age=SESSION_DAYS * 86400, path="/api", httponly=True, samesite="strict"
    )
    return response


def signed_out_response() -> Response:
    response = Response(status_code=204)
    response.delete_cookie(SESSION_COOKIE, path="/api", httponly=True, samesite="strict")
    return response


@router.post("/auth/login", status_code=204)
def login(credentials: Credentials, connection: Database, token: SessionCookie = "") -> Response:
    user = authenticate(connection, credentials.username, credentials.password)
    if user is None:
        raise HTTPException(status_code=401, detail="Invalid username or password.")
    end_session(connection, token)
    return signed_in_response(204, start_session(connection, user.id))


@router.post("/auth/register", status_code=201)
def register(registration: Registration, connection: Database) -> Response:
    connection.execute("BEGIN IMMEDIATE")
    try:
        user_id = create_user(connection, registration.username, registration.password)
    except UsernameTaken:
        connection.execute("ROLLBACK")
        raise HTTPException(status_code=409, detail="That username is taken.") from None
    create_board(connection, user_id, "My board")
    token = start_session(connection, user_id)
    connection.execute("COMMIT")
    return signed_in_response(201, token)


@router.get("/auth/session")
def session(response: Response, user: CurrentUser) -> dict[str, str]:
    response.headers["Cache-Control"] = "no-store"
    return {"username": user.username}


@router.post("/auth/logout", status_code=204)
def logout(connection: Database, token: SessionCookie = "") -> Response:
    end_session(connection, token)
    return signed_out_response()


@router.put("/account/password", status_code=204)
def change_password(change: PasswordChange, connection: Database, user: CurrentUser, token: SessionCookie) -> None:
    if authenticate(connection, user.username, change.currentPassword) is None:
        raise HTTPException(status_code=403, detail="The current password is incorrect.")
    connection.execute("BEGIN IMMEDIATE")
    connection.execute(
        "UPDATE users SET password_hash = ? WHERE id = ?", (hash_password(change.newPassword), user.id)
    )
    # Signing out other browsers stops anyone who knew the old password.
    connection.execute(
        "DELETE FROM sessions WHERE user_id = ? AND token_hash != ?", (user.id, hash_token(token))
    )
    connection.execute("COMMIT")


@router.post("/account/delete", status_code=204)
def delete_account(confirmation: PasswordConfirmation, connection: Database, user: CurrentUser) -> Response:
    if authenticate(connection, user.username, confirmation.password) is None:
        raise HTTPException(status_code=403, detail="The password is incorrect.")
    # Boards and sessions go with the user through ON DELETE CASCADE.
    connection.execute("DELETE FROM users WHERE id = ?", (user.id,))
    return signed_out_response()
