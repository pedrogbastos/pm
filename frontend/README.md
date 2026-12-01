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

By default, Playwright starts Next.js and a local FastAPI instance with a temporary database. The local backend needs `uv`.

The browser suite resets the demo board between tests. To test the Docker-served export, start a disposable container from the project root.

```sh
docker build -t kanban-test .
docker run --rm -p 127.0.0.1:8001:8000 -e DATABASE_PATH=/tmp/kanban-test.sqlite3 kanban-test
```

In the shell where you run `npm run test:e2e`, set `KANBAN_BASE_URL` to `http://127.0.0.1:8001` and `KANBAN_TEST_ALLOW_RESET` to `1`. Stop the test container when finished.

To use an existing Chrome installation, set `PLAYWRIGHT_CHROMIUM_CHANNEL` to `chrome` before running the browser tests.
