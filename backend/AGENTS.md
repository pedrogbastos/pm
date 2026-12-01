# Backend

`main.py` defines the FastAPI app and mounts the Next.js static export from `frontend/out/` at `/`. Register API routes before the root static mount.

The demo auth routes live under `/api/auth/`. Use `Depends(require_user)` for protected endpoints. The server stores opaque session tokens in memory and sends an HTTP-only cookie scoped to `/api`. Logout revokes the token. Restarting the backend clears all sessions.

`board.py` validates and stores board snapshots for the authenticated username. Use `read_board` and `save_board` for board access. The API reads and replaces snapshots at `/api/board`. A stale revision yields HTTP 409. See [the SQLite design](../docs/DATABASE.md).

Use `uv` to manage dependencies in `pyproject.toml` and commit the resulting `uv.lock`. From this directory, run `uv run --locked python -m pytest` for backend tests. Build the frontend with `npm run build` in `frontend/` to include the static serving integration test.

The root Dockerfile installs runtime dependencies with `uv`, and Docker Compose exposes the app at `127.0.0.1:8000` on the host. Compose sets `DATABASE_PATH` to `/data/db.sqlite3` on a named volume. Outside Docker the default is `backend/db.sqlite3`.
