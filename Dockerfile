FROM node:24-bookworm-slim AS frontend-build
WORKDIR /app/frontend

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/next.config.ts frontend/postcss.config.mjs frontend/tsconfig.json ./
COPY frontend/public ./public
COPY frontend/src ./src
COPY backend/seed-board.json /app/backend/seed-board.json
RUN npm run build

FROM python:3.15-slim

COPY --from=ghcr.io/astral-sh/uv:0.11.25 /uv /usr/local/bin/uv
WORKDIR /app

COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --locked --no-dev

COPY backend/*.py backend/seed-board.json ./backend/
COPY --from=frontend-build /app/frontend/out ./frontend/out

# A new named volume at /data takes this directory's owner, so the app user can write the database.
RUN useradd --system --uid 10001 app && mkdir /data && chown app /data
USER app

CMD ["/app/.venv/bin/uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000"]
