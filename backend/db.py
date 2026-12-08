import sqlite3
from collections.abc import Iterator
from contextlib import closing
from pathlib import Path
from typing import Annotated

from fastapi import Depends, Request

SCHEMA_VERSION = 2

SESSIONS_AND_BOARDS = """
CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
CREATE INDEX sessions_by_user ON sessions(user_id);

CREATE TABLE boards (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    document TEXT NOT NULL CHECK (json_valid(document)),
    revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
CREATE INDEX boards_by_user ON boards(user_id, id);
"""

SCHEMA = """
CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL DEFAULT ''
) STRICT;
""" + SESSIONS_AND_BOARDS

# Version 1 had one board per user, keyed by user_id, and no passwords or stored sessions.
MIGRATE_FROM_V1 = """
ALTER TABLE users ADD COLUMN password_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE boards RENAME TO boards_v1;
""" + SESSIONS_AND_BOARDS + """
INSERT INTO boards (user_id, name, document, revision)
    SELECT user_id, 'My board', document, revision FROM boards_v1;
DROP TABLE boards_v1;
"""


def connect(path: Path) -> sqlite3.Connection:
    # FastAPI may run a request's dependencies and endpoint on different worker threads.
    connection = sqlite3.connect(path, autocommit=True, check_same_thread=False)
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def database(request: Request) -> Iterator[sqlite3.Connection]:
    """One connection per request, shared by its dependencies and closed after the response."""
    with closing(connect(request.app.state.database_path)) as connection:
        yield connection


Database = Annotated[sqlite3.Connection, Depends(database)]


def migrate(connection: sqlite3.Connection) -> None:
    """Create the schema in a new database or upgrade a version 1 database. Call inside a transaction."""
    version = connection.execute("PRAGMA user_version").fetchone()[0]
    # Version 1 never set user_version, so an existing users table identifies it.
    if version == 0 and connection.execute(
        "SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'users'"
    ).fetchone():
        version = 1
    if version == SCHEMA_VERSION:
        return
    # executescript would commit the open transaction, so run each statement on its own.
    script = SCHEMA if version == 0 else MIGRATE_FROM_V1
    for statement in script.split(";"):
        if statement.strip():
            connection.execute(statement)
    connection.execute(f"PRAGMA user_version = {SCHEMA_VERSION}")
