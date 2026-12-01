import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

const devPort = 3100;
const devUrl = `http://127.0.0.1:${devPort}`;
const apiPort = 8100;
const apiUrl = `http://127.0.0.1:${apiPort}`;
const deployedUrl = process.env.KANBAN_BASE_URL;
const testDatabase = join(tmpdir(), `kanban-test-${randomUUID()}.sqlite3`);

if (deployedUrl && process.env.KANBAN_TEST_ALLOW_RESET !== "1") {
  throw new Error("Point KANBAN_BASE_URL at a disposable app and set KANBAN_TEST_ALLOW_RESET=1.");
}
if (!deployedUrl) {
  process.once("exit", () => rmSync(testDatabase, { force: true }));
}

export default defineConfig({
  testDir: "./tests",
  workers: 1,
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  use: {
    baseURL: deployedUrl ?? devUrl,
    trace: "retain-on-failure",
  },
  webServer: deployedUrl
    ? undefined
    : [
        {
          command: `uv run --locked --project backend python -m uvicorn backend.main:app --host 127.0.0.1 --port ${apiPort}`,
          cwd: "..",
          env: { DATABASE_PATH: testDatabase },
          url: `${apiUrl}/api/health`,
        },
        {
          command: `npm run dev -- --hostname 127.0.0.1 --port ${devPort}`,
          env: { KANBAN_DEV_API_URL: apiUrl },
          url: devUrl,
          timeout: 120_000,
        },
      ],
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL,
      },
    },
  ],
});
