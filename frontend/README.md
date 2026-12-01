# Kanban Studio

## Run

Start FastAPI on port 8000 using the project root scripts.

```bash
npm ci
npm run dev
```

## Tests

```bash
npm run test:unit
npx playwright install chromium
npm run test:e2e
```

By default, Playwright starts Next.js and a local FastAPI instance. The local backend needs `uv`. To test the static export served by FastAPI, start Docker using the project root scripts, set the shell environment variable `KANBAN_BASE_URL` to `http://127.0.0.1:8000`, and rerun `npm run test:e2e`.

To use an existing Chrome installation, set `PLAYWRIGHT_CHROMIUM_CHANNEL` to `chrome` before running the browser tests.
