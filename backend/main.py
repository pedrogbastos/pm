from pathlib import Path
from secrets import token_urlsafe
from typing import Annotated

from fastapi import Cookie, Depends, FastAPI, HTTPException, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

app = FastAPI()
frontend_dir = Path(__file__).resolve().parents[1] / "frontend" / "out"
session_cookie_name = "kanban_session"
SessionCookie = Annotated[str, Cookie(alias=session_cookie_name)]
sessions: dict[str, str] = {}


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
    if credentials.username != "user" or credentials.password != "password":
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


app.mount("/", StaticFiles(directory=frontend_dir, html=True, check_dir=False))
