# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

The project rules and per-area guides live in the AGENTS.md files. Follow them; they are imported here.

@AGENTS.md
@backend/AGENTS.md
@frontend/AGENTS.md
@scripts/AGENTS.md

## Commands

Backend (run from `backend/`; pytest puts the repo root on `pythonpath`, so modules import as `backend.*`):

```sh
uv run --locked python -m pytest                                  # all tests
uv run --locked python -m pytest tests/test_board.py::test_name   # one test
uv run --locked python -m pytest --cov=backend --cov-report=term-missing   # coverage
```

The static serving test in `test_main.py` needs `frontend/out/`, so run `npm run build` in `frontend/` first.

Run the API locally for frontend development (from the repo root, port 8000 is what `next dev` proxies `/api/` to; override with `KANBAN_DEV_API_URL`):

```sh
uv run --locked --project backend python -m uvicorn backend.main:app --port 8000
```

Frontend (run from `frontend/`):

```sh
npm run lint
npx tsc --noEmit                                      # type check without a full build
npm run test:unit                                     # Vitest
npm run test:coverage                                 # Vitest with coverage
npx vitest run src/components/ChatSidebar.test.tsx    # one file
npm run test:e2e                                      # Playwright, starts Next.js :3100 and FastAPI :8100
npx playwright test tests/chat.spec.ts -g "name"      # one browser test
```

Docker: `.\scripts\start.ps1` / `sh scripts/start.sh` serve the app at http://127.0.0.1:8000. Live AI smoke check: `docker compose exec app /app/.venv/bin/python -m backend.ai "What is 2+2?"`.

## Cross-cutting notes

- Each user owns many boards. A board is one JSON document with an integer `revision`. Optimistic concurrency ties together `PUT /api/boards/{id}/content` (`backend/board.py`), the chat endpoint (`backend/assistant.py`, which saves at the revision it read before calling the model), and the frontend save queue in `BoardWorkspace.tsx`. A stale revision is always HTTP 409; the client reloads rather than merging. Keep these three in step when changing board writes. Board functions always filter by the owner's user ID, and a foreign board is a 404. The full design, including the schema migration, is in `docs/DATABASE.md`. Bump `SCHEMA_VERSION` in `backend/db.py` and add a migration step when the schema changes.
- `backend/seed-board.json` is both the demo user's first board ("Product launch") and the frontend test fixture. The Dockerfile copies it into the frontend build stage for that reason.
- The Dockerfile and `.dockerignore` take every `backend/*.py` module, so a new module needs no change there. Anything else the backend needs at runtime, such as a data file or a subpackage, must be added to both.
- Production is a Next.js static export (`output: "export"`) served by FastAPI's root static mount, so the frontend cannot use server-side Next.js features. API routes must be registered before that mount in `main.py`.
- `docs/PLAN.md` tracks work as numbered parts with checklists, tests, and a **Results** paragraph recording what was verified. Update it when completing planned work.


## DETAILED PLAN

@docs/PLAN.md

