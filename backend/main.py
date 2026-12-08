from contextlib import asynccontextmanager, closing
from os import environ
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from backend import accounts
from backend.accounts import CurrentUser, create_user, hash_password
from backend.ai import AIError
from backend.assistant import ChatReply, ChatRequest, InvalidChange, answer
from backend.board import (
    Board,
    BoardNotFound,
    BoardRename,
    BoardSnapshot,
    BoardSummary,
    NewBoard,
    StaleRevision,
    create_board,
    delete_board,
    list_boards,
    read_board,
    rename_board,
    save_board,
)
from backend.db import Database, connect, migrate

frontend_dir = Path(__file__).resolve().parents[1] / "frontend" / "out"
default_database_path = Path(__file__).resolve().with_name("db.sqlite3")
seed_path = Path(__file__).with_name("seed-board.json")
demo_username = "user"
demo_password = "password"


def initialize_database(path: Path) -> None:
    """Create or upgrade the schema, then make sure the demo account can sign in."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(connect(path)) as connection:
        connection.execute("BEGIN IMMEDIATE")
        migrate(connection)
        demo = connection.execute(
            "SELECT id, password_hash FROM users WHERE username = ?", (demo_username,)
        ).fetchone()
        if demo is None:
            user_id = create_user(connection, demo_username, demo_password)
            seed = Board.model_validate_json(seed_path.read_text(encoding="utf-8"))
            create_board(connection, user_id, "Product launch", seed)
        elif not demo[1]:
            # Version 1 databases stored no passwords.
            connection.execute(
                "UPDATE users SET password_hash = ? WHERE id = ?", (hash_password(demo_password), demo[0])
            )
        connection.execute("COMMIT")


@asynccontextmanager
async def lifespan(app: FastAPI):
    database_path = Path(environ.get("DATABASE_PATH", str(default_database_path)))
    initialize_database(database_path)
    app.state.database_path = database_path
    yield


app = FastAPI(lifespan=lifespan)
app.include_router(accounts.router)


@app.exception_handler(BoardNotFound)
def board_not_found(request: Request, error: BoardNotFound) -> JSONResponse:
    return JSONResponse({"detail": "Board not found."}, status_code=404)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/boards")
def get_boards(response: Response, connection: Database, user: CurrentUser) -> list[BoardSummary]:
    response.headers["Cache-Control"] = "no-store"
    return list_boards(connection, user.id)


@app.post("/api/boards", status_code=201)
def add_board(new_board: NewBoard, connection: Database, user: CurrentUser) -> BoardSummary:
    return create_board(connection, user.id, new_board.name)


@app.patch("/api/boards/{board_id}")
def update_board(board_id: int, change: BoardRename, connection: Database, user: CurrentUser) -> BoardSummary:
    return rename_board(connection, user.id, board_id, change.name)


@app.delete("/api/boards/{board_id}", status_code=204)
def remove_board(board_id: int, connection: Database, user: CurrentUser) -> None:
    delete_board(connection, user.id, board_id)


@app.get("/api/boards/{board_id}/content")
def get_board(board_id: int, response: Response, connection: Database, user: CurrentUser) -> BoardSnapshot:
    response.headers["Cache-Control"] = "no-store"
    return read_board(connection, user.id, board_id)


@app.put("/api/boards/{board_id}/content")
def replace_board(board_id: int, snapshot: BoardSnapshot, connection: Database, user: CurrentUser) -> BoardSnapshot:
    try:
        return save_board(connection, user.id, board_id, snapshot)
    except StaleRevision:
        raise HTTPException(status_code=409, detail="Board changed. Refresh and retry.") from None


@app.post("/api/boards/{board_id}/chat")
def chat_with_assistant(board_id: int, chat_request: ChatRequest, connection: Database, user: CurrentUser) -> ChatReply:
    try:
        return answer(connection, user.id, board_id, chat_request)
    except StaleRevision:
        raise HTTPException(
            status_code=409,
            detail="The board changed while the assistant was working. Its changes were not applied.",
        ) from None
    except (AIError, InvalidChange) as error:
        raise HTTPException(status_code=502, detail=str(error)) from None


app.mount("/", StaticFiles(directory=frontend_dir, html=True, check_dir=False))
