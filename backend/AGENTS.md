# Backend

`main.py` defines the FastAPI app and mounts the Next.js static export from `frontend/out/` at `/`. Register API routes before the root static mount.

The demo auth routes live under `/api/auth/`. Use `Depends(require_user)` for protected endpoints. The server stores opaque session tokens in memory and sends an HTTP-only cookie scoped to `/api`. Logout revokes the token. Restarting the backend clears all sessions.

`board.py` validates and stores board snapshots for the authenticated username. Use `read_board` and `save_board` for board access. The API reads and replaces snapshots at `/api/board`. A stale revision yields HTTP 409. See [the SQLite design](../docs/DATABASE.md).

`ai.py` sends chat completions to the provider that `AI_PROVIDER` selects. The default `ollama` uses `qwen3:14b` at `OLLAMA_BASE_URL`, with thinking turned off. `openrouter` uses `openai/gpt-oss-120b` with `OPENROUTER_API_KEY`. Failures raise `AIError` with a message that is safe to show. Provider error bodies are cut to 200 characters. Tests pass a `httpx2.MockTransport` to `chat`.

`assistant.py` backs `POST /api/chat`. It sends the saved board, the last 20 history messages, and the message with a JSON schema, applies the returned `create`, `edit`, and `move` operations in memory, and saves them with `save_board` at the revision it read. A concurrent user edit yields HTTP 409. Provider errors and invalid output yield HTTP 502. In both cases the board is unchanged. Chat tests replace `assistant.ai.chat` with a scripted fake.

Use `uv` to manage dependencies in `pyproject.toml` and commit the resulting `uv.lock`. From this directory, run `uv run --locked python -m pytest` for backend tests. Build the frontend with `npm run build` in `frontend/` to include the static serving integration test.

The root Dockerfile installs runtime dependencies with `uv`, and Docker Compose exposes the app at `127.0.0.1:8000` on the host. Compose sets `DATABASE_PATH` to `/data/db.sqlite3` on a named volume. Outside Docker the default is `backend/db.sqlite3`.
