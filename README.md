# Kanban Studio

Start Docker with Docker Compose 2.24 or newer. From the project root, run `.\scripts\start.ps1` on Windows PowerShell or `sh scripts/start.sh` on macOS and Linux. Open [Kanban Studio](http://127.0.0.1:8000).

Sign in with the demo account (username `user`, password `password`) or choose **Create an account**. Each account has its own boards: create, rename, and delete them from **All boards**, and change your password or delete your account from the page under your username. Sessions last 30 days and survive restarts.

Board changes save automatically. Use the Assistant panel to ask about the open board or to create, edit, and move its cards.

Stop with `.\scripts\stop.ps1` on Windows or `sh scripts/stop.sh` on macOS and Linux. The Docker volume remains available for SQLite. Compose reads the root `.env` at runtime when the file exists.

The app runs as a non-root user (UID 10001). A data volume created by an older image is owned by root, and the app then fails to start with `attempt to write a readonly database`. Fix it once with `docker compose run --rm --user root --entrypoint chown app -R 10001 /data`.

AI calls use the host's Ollama with `qwen3:14b` (`ollama pull qwen3:14b`). On Linux, start Ollama with `OLLAMA_HOST=0.0.0.0` so the container can reach it. To use OpenRouter instead, set `AI_PROVIDER=openrouter` and `OPENROUTER_API_KEY` in the root `.env`. Check the connection with `docker compose exec app /app/.venv/bin/python -m backend.ai "What is 2+2?"`.

Run backend tests from `backend/` with `uv run --locked python -m pytest` (add `--cov=backend` for coverage). Build the frontend first to include the static serving integration test. See the [frontend README](frontend/README.md) for browser tests.
