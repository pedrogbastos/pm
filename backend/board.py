import sqlite3
from contextlib import closing
from pathlib import Path
from typing import Annotated, Self

from pydantic import BaseModel, Field, model_validator

COLUMN_IDS = ("col-backlog", "col-discovery", "col-progress", "col-review", "col-done")
SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE
) STRICT;

CREATE TABLE IF NOT EXISTS boards (
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
    document TEXT NOT NULL CHECK (json_valid(document)),
    revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1)
) STRICT;
"""

OWNER_BOARD = """
FROM boards JOIN users ON boards.user_id = users.id
WHERE users.username = ?
"""


class Card(BaseModel):
    id: Annotated[str, Field(min_length=1)]
    title: str
    details: str


class Column(BaseModel):
    id: str
    title: str
    cardIds: list[str]


class Board(BaseModel):
    columns: list[Column]
    cards: dict[str, Card]

    @model_validator(mode="after")
    def validate_layout(self) -> Self:
        if tuple(column.id for column in self.columns) != COLUMN_IDS:
            raise ValueError("The board must have the five fixed columns in order.")

        for card_id, card in self.cards.items():
            if card_id != card.id or not card.title.strip():
                raise ValueError("Each card needs a nonblank title and an ID matching its key.")

        references = [card_id for column in self.columns for card_id in column.cardIds]
        if len(references) != len(self.cards) or set(references) != self.cards.keys():
            raise ValueError("Each card must appear in exactly one column.")
        return self


class BoardSnapshot(BaseModel):
    revision: Annotated[int, Field(strict=True, ge=1, le=2**63 - 1)]
    board: Board


class BoardNotFound(Exception):
    pass


class StaleRevision(Exception):
    pass


def connect(path: Path) -> sqlite3.Connection:
    connection = sqlite3.connect(path, autocommit=True)
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def initialize_database(path: Path, demo_username: str) -> None:
    seed = Path(__file__).with_name("seed-board.json").read_text(encoding="utf-8")
    document = Board.model_validate_json(seed).model_dump_json()
    path.parent.mkdir(parents=True, exist_ok=True)

    with closing(connect(path)) as connection:
        connection.executescript("BEGIN IMMEDIATE;\n" + SCHEMA)
        connection.execute(
            "INSERT INTO users (username) VALUES (?) ON CONFLICT(username) DO NOTHING",
            (demo_username,),
        )
        connection.execute(
            """
            INSERT INTO boards (user_id, document)
            SELECT id, ? FROM users WHERE username = ?
            ON CONFLICT(user_id) DO NOTHING
            """,
            (document, demo_username),
        )
        connection.execute("COMMIT")


def read_board(path: Path, username: str) -> BoardSnapshot:
    with closing(connect(path)) as connection:
        row = connection.execute(
            "SELECT revision, document " + OWNER_BOARD, (username,)
        ).fetchone()
    if row is None:
        raise BoardNotFound
    revision, document = row
    return BoardSnapshot(revision=revision, board=Board.model_validate_json(document))


def save_board(path: Path, username: str, snapshot: BoardSnapshot) -> BoardSnapshot:
    document = snapshot.board.model_dump_json()
    with closing(connect(path)) as connection:
        owner = connection.execute(
            "SELECT user_id " + OWNER_BOARD, (username,)
        ).fetchone()
        if owner is None:
            raise BoardNotFound
        # Exhaust RETURNING so the single-statement transaction commits before responding.
        updated = connection.execute(
            """
            UPDATE boards
            SET document = :document, revision = revision + 1
            WHERE user_id = :user_id AND revision = :expected_revision
            RETURNING revision
            """,
            {
                "document": document,
                "user_id": owner[0],
                "expected_revision": snapshot.revision,
            },
        ).fetchall()
    if not updated:
        raise StaleRevision
    return BoardSnapshot(revision=updated[0][0], board=snapshot.board)
