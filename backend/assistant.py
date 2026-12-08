import sqlite3
from typing import Annotated, Literal
from uuid import uuid4

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from backend import ai
from backend.board import Board, BoardSnapshot, read_board, save_board

SYSTEM_PROMPT = """You are the assistant for a Kanban board. Answer questions about the board and change cards when the user asks.

The board JSON lists the columns in order. Each column has an ordered list of card IDs, and the cards map holds each card's title and details.

To change the board, add operations. Every operation has all fields; set the ones it does not use to null.
- create: column_id, title, and optionally details and position.
- edit: card_id, plus the new title and/or details. A null title or details keeps the current value.
- move: card_id, column_id, and optionally position.
position is the 0-based index in the target column. A null position puts the card at the end.

Use only IDs that appear in the board. You cannot delete cards or rename columns. Leave operations empty when the user does not ask for a change. Describe in the reply only the changes you include. In the reply, refer to cards and columns by title, never by ID.

Board:
"""

# The most recent messages sent with each request. qwen3:14b runs with a 16,384-token context.
HISTORY_LIMIT = 20


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    message: Annotated[str, Field(min_length=1)]
    history: list[ChatMessage] = []


class ChatReply(BaseModel):
    reply: str
    board: BoardSnapshot | None


class Operation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    action: Literal["create", "edit", "move"]
    card_id: str | None
    column_id: str | None
    title: str | None
    details: str | None
    position: Annotated[int, Field(ge=0)] | None


class AssistantOutput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reply: str
    operations: list[Operation]


RESPONSE_FORMAT = {
    "type": "json_schema",
    "json_schema": {"name": "board_reply", "strict": True, "schema": AssistantOutput.model_json_schema()},
}


class InvalidChange(Exception):
    """The assistant's output cannot be applied to the board."""


def apply_operations(board: Board, operations: list[Operation]) -> Board:
    columns = {column.id: list(column.cardIds) for column in board.columns}
    cards = {card_id: card.model_dump() for card_id, card in board.cards.items()}

    def require(collection: dict, key: str | None, kind: str):
        if key not in collection:
            raise InvalidChange(f"The assistant referred to an unknown {kind}: {key}.")
        return collection[key]

    for operation in operations:
        match operation.action:
            case "create":
                target = require(columns, operation.column_id, "column")
                card_id = f"card-{uuid4().hex[:12]}"
                cards[card_id] = {"id": card_id, "title": operation.title or "", "details": operation.details or ""}
            case "edit":
                card = require(cards, operation.card_id, "card")
                if operation.title is not None:
                    card["title"] = operation.title
                if operation.details is not None:
                    card["details"] = operation.details
                continue
            case "move":
                require(cards, operation.card_id, "card")
                target = require(columns, operation.column_id, "column")
                card_id = operation.card_id
                for card_ids in columns.values():
                    if card_id in card_ids:
                        card_ids.remove(card_id)
        position = len(target) if operation.position is None else operation.position
        target.insert(position, card_id)

    try:
        return Board.model_validate({
            "columns": [{**column.model_dump(), "cardIds": columns[column.id]} for column in board.columns],
            "cards": cards,
        })
    except ValidationError:
        raise InvalidChange("The assistant proposed changes that would leave the board invalid.") from None


def answer(connection: sqlite3.Connection, user_id: int, board_id: int, request: ChatRequest) -> ChatReply:
    snapshot = read_board(connection, user_id, board_id)
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT + snapshot.board.model_dump_json()},
        *(message.model_dump() for message in request.history[-HISTORY_LIMIT:]),
        {"role": "user", "content": request.message},
    ]
    content = ai.chat(messages, RESPONSE_FORMAT)
    try:
        output = AssistantOutput.model_validate_json(content)
    except ValidationError:
        raise InvalidChange("The assistant returned a reply that could not be read.") from None

    if not output.operations:
        return ChatReply(reply=output.reply, board=None)
    board = apply_operations(snapshot.board, output.operations)
    # Saving at the revision read above discards the batch if the user edited the board meanwhile.
    saved = save_board(connection, user_id, board_id, BoardSnapshot(revision=snapshot.revision, board=board))
    return ChatReply(reply=output.reply, board=saved)
