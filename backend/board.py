import sqlite3
from typing import Annotated, Self

from pydantic import BaseModel, Field, StringConstraints, model_validator

COLUMN_IDS = ("col-backlog", "col-discovery", "col-progress", "col-review", "col-done")
COLUMN_TITLES = ("Backlog", "Discovery", "In Progress", "Review", "Done")

BoardName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]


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


EMPTY_BOARD = Board(
    columns=[Column(id=id, title=title, cardIds=[]) for id, title in zip(COLUMN_IDS, COLUMN_TITLES)],
    cards={},
)


class BoardSnapshot(BaseModel):
    revision: Annotated[int, Field(strict=True, ge=1, le=2**63 - 1)]
    board: Board


class BoardSummary(BaseModel):
    id: int
    name: str
    revision: int
    cardCount: int
    updatedAt: str


class NewBoard(BaseModel):
    name: BoardName


class BoardRename(BaseModel):
    name: BoardName


class BoardNotFound(Exception):
    pass


class StaleRevision(Exception):
    pass


SUMMARY = """
SELECT id, name, revision, (SELECT count(*) FROM json_each(document, '$.cards')), updated_at
FROM boards
"""


def summary(row: tuple) -> BoardSummary:
    id, name, revision, card_count, updated_at = row
    return BoardSummary(id=id, name=name, revision=revision, cardCount=card_count, updatedAt=updated_at)


def create_board(connection: sqlite3.Connection, user_id: int, name: str, board: Board = EMPTY_BOARD) -> BoardSummary:
    row = connection.execute(
        "INSERT INTO boards (user_id, name, document) VALUES (?, ?, ?) RETURNING id",
        (user_id, name, board.model_dump_json()),
    ).fetchone()
    return summary(connection.execute(SUMMARY + "WHERE id = ?", row).fetchone())


def list_boards(connection: sqlite3.Connection, user_id: int) -> list[BoardSummary]:
    rows = connection.execute(SUMMARY + "WHERE user_id = ? ORDER BY id", (user_id,)).fetchall()
    return [summary(row) for row in rows]


def rename_board(connection: sqlite3.Connection, user_id: int, board_id: int, name: str) -> BoardSummary:
    updated = connection.execute(
        "UPDATE boards SET name = ? WHERE id = ? AND user_id = ? RETURNING id", (name, board_id, user_id)
    ).fetchall()
    if not updated:
        raise BoardNotFound
    return summary(connection.execute(SUMMARY + "WHERE id = ?", (board_id,)).fetchone())


def delete_board(connection: sqlite3.Connection, user_id: int, board_id: int) -> None:
    deleted = connection.execute(
        "DELETE FROM boards WHERE id = ? AND user_id = ? RETURNING id", (board_id, user_id)
    ).fetchall()
    if not deleted:
        raise BoardNotFound


def read_board(connection: sqlite3.Connection, user_id: int, board_id: int) -> BoardSnapshot:
    row = connection.execute(
        "SELECT revision, document FROM boards WHERE id = ? AND user_id = ?", (board_id, user_id)
    ).fetchone()
    if row is None:
        raise BoardNotFound
    revision, document = row
    return BoardSnapshot(revision=revision, board=Board.model_validate_json(document))


def save_board(connection: sqlite3.Connection, user_id: int, board_id: int, snapshot: BoardSnapshot) -> BoardSnapshot:
    # Exhaust RETURNING so the single-statement transaction commits before responding.
    updated = connection.execute(
        """
        UPDATE boards
        SET document = :document, revision = revision + 1, updated_at = CURRENT_TIMESTAMP
        WHERE id = :board_id AND user_id = :user_id AND revision = :expected_revision
        RETURNING revision
        """,
        {
            "document": snapshot.board.model_dump_json(),
            "board_id": board_id,
            "user_id": user_id,
            "expected_revision": snapshot.revision,
        },
    ).fetchall()
    if not updated:
        if connection.execute(
            "SELECT 1 FROM boards WHERE id = ? AND user_id = ?", (board_id, user_id)
        ).fetchone() is None:
            raise BoardNotFound
        raise StaleRevision
    return BoardSnapshot(revision=updated[0][0], board=snapshot.board)
