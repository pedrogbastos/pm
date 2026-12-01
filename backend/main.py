from contextlib import asynccontextmanager
from os import environ
from pathlib import Path
from secrets import token_urlsafe
from typing import Annotated

from fastapi import Cookie, Depends, FastAPI, HTTPException, Request, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from backend.ai import AIError
from backend.assistant import ChatReply, ChatRequest, InvalidChange, answer
from backend.board import (
    BoardNotFound,
    BoardSnapshot,
    StaleRevision,
    initialize_database,
    read_board,
    save_board,
)

frontend_dir = Path(__file__).resolve().parents[1] / "frontend" / "out"
default_database_path = Path(__file__).resolve().with_name("db.sqlite3")
demo_username = "user"
session_cookie_name = "kanban_session"
SessionCookie = Annotated[str, Cookie(alias=session_cookie_name)]
sessions: dict[str, str] = {}


@asynccontextmanager
async def lifespan(app: FastAPI):
    database_path = Path(environ.get("DATABASE_PATH", str(default_database_path)))
    initialize_database(database_path, demo_username)
    app.state.database_path = database_path
    yield


app = FastAPI(lifespan=lifespan)


class Credentials(BaseModel):
    username: str
    password: str


async def require_user(token: SessionCookie = "") -> str:
    username = sessions.get(token)
    if username is None:
        raise HTTPException(
            status_code=401,
            detail="Sign in to continue.",
            headers={"Cache-Control": "no-store"},
        )
    return username


@app.post("/api/auth/login", status_code=204)
async def login(credentials: Credentials, token: SessionCookie = "") -> Response:
    if credentials.username != demo_username or credentials.password != "password":
        raise HTTPException(status_code=401, detail="Invalid username or password.")

    sessions.pop(token, None)
    token = token_urlsafe()
    sessions[token] = credentials.username
    response = Response(status_code=204)
    response.set_cookie(session_cookie_name, token, path="/api", httponly=True, samesite="strict")
    return response


@app.get("/api/auth/session")
async def session(response: Response, username: Annotated[str, Depends(require_user)]) -> dict[str, str]:
    response.headers["Cache-Control"] = "no-store"
    return {"username": username}


@app.post("/api/auth/logout", status_code=204)
async def logout(token: SessionCookie = "") -> Response:
    sessions.pop(token, None)
    response = Response(status_code=204)
    response.delete_cookie(session_cookie_name, path="/api", httponly=True, samesite="strict")
    return response


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/board")
def get_current_board(
    request: Request,
    response: Response,
    username: Annotated[str, Depends(require_user)],
) -> BoardSnapshot:
    try:
        board = read_board(request.app.state.database_path, username)
    except BoardNotFound:
        raise HTTPException(status_code=404, detail="Board not found.") from None
    response.headers["Cache-Control"] = "no-store"
    return board


@app.put("/api/board")
def replace_current_board(
    request: Request,
    snapshot: BoardSnapshot,
    username: Annotated[str, Depends(require_user)],
) -> BoardSnapshot:
    try:
        return save_board(request.app.state.database_path, username, snapshot)
    except BoardNotFound:
        raise HTTPException(status_code=404, detail="Board not found.") from None
    except StaleRevision:
        raise HTTPException(status_code=409, detail="Board changed. Refresh and retry.") from None


@app.post("/api/chat")
def chat_with_assistant(
    request: Request,
    chat_request: ChatRequest,
    username: Annotated[str, Depends(require_user)],
) -> ChatReply:
    try:
        return answer(request.app.state.database_path, username, chat_request)
    except BoardNotFound:
        raise HTTPException(status_code=404, detail="Board not found.") from None
    except StaleRevision:
        raise HTTPException(
            status_code=409,
            detail="The board changed while the assistant was working. Its changes were not applied.",
        ) from None
    except (AIError, InvalidChange) as error:
        raise HTTPException(status_code=502, detail=str(error)) from None


app.mount("/", StaticFiles(directory=frontend_dir, html=True, check_dir=False))
