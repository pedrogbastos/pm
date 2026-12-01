# Kanban Studio

Start Docker with Docker Compose 2.24 or newer. From the project root, run `.\scripts\start.ps1` on Windows PowerShell or `sh scripts/start.sh` on macOS and Linux. Open [Kanban Studio](http://127.0.0.1:8000).

Sign in with username `user` and password `password`. Use **Sign out** in the board header. Restarting the backend ends the session.

Board changes save automatically and survive a restart.

Stop with `.\scripts\stop.ps1` on Windows or `sh scripts/stop.sh` on macOS and Linux. The Docker volume remains available for SQLite. Compose reads the root `.env` at runtime when the file exists.

Run backend tests from `backend/` with `uv run --locked python -m pytest`. Build the frontend first to include the static serving integration test. See the [frontend README](frontend/README.md) for browser tests.
