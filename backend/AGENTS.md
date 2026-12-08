# Backend

`main.py` defines the FastAPI app, initializes the database at startup, holds the board and chat routes, and mounts the Next.js static export from `frontend/out/` at `/`. Register API routes before the root static mount.

`db.py` holds the schema, the version 1 to 2 migration, `connect`, and the `Database` dependency, which gives each request one connection. See [the SQLite design](../docs/DATABASE.md).

`accounts.py` holds password hashing, users, stored sessions, and the routes under `/api/auth/` (login, register, session, logout) and `/api/account/` (password, delete). Use the `CurrentUser` dependency for protected endpoints. It returns a `User` with `id` and `username`. Sessions live in SQLite as token hashes, so they survive restarts.

`board.py` validates board documents and stores them per user. Every function takes the connection and the owner's user ID, so one user cannot reach another's board. A missing or foreign board raises `BoardNotFound`, which `main.py` turns into HTTP 404. A stale revision raises `StaleRevision`, which becomes HTTP 409.

`ai.py` sends chat completions to the provider that `AI_PROVIDER` selects. The default `ollama` uses `qwen3:14b` at `OLLAMA_BASE_URL`, with thinking turned off. `openrouter` uses `openai/gpt-oss-120b` with `OPENROUTER_API_KEY`. Failures raise `AIError` with a message that is safe to show. Provider error bodies are cut to 200 characters. Tests pass a `httpx2.MockTransport` to `chat`.

`assistant.py` backs `POST /api/boards/{id}/chat`. It sends the saved board, the last 20 history messages, and the message with a JSON schema, applies the returned `create`, `edit`, and `move` operations in memory, and saves them at the revision it read. A concurrent user edit yields HTTP 409. Provider errors and invalid output yield HTTP 502. In both cases the board is unchanged. Chat tests replace `assistant.ai.chat` with a scripted fake.

Use `uv` to manage dependencies in `pyproject.toml` and commit the resulting `uv.lock`. From this directory, run `uv run --locked python -m pytest` for backend tests, adding `--cov=backend --cov-report=term-missing` for coverage. `tests/conftest.py` provides `client`, `signed_in` (the demo user), `board_url` (the demo board's content URL), and `new_user`, which registers another user on its own client. Build the frontend with `npm run build` in `frontend/` to include the static serving integration test.

The root Dockerfile installs runtime dependencies with `uv`, and Docker Compose exposes the app at `127.0.0.1:8000` on the host. Compose sets `DATABASE_PATH` to `/data/db.sqlite3` on a named volume. Outside Docker the default is `backend/db.sqlite3`.
