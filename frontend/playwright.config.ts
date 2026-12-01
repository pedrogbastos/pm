import { defineConfig, devices } from "@playwright/test";

const devPort = 3100;
const devUrl = `http://127.0.0.1:${devPort}`;
const apiPort = 8100;
const apiUrl = `http://127.0.0.1:${apiPort}`;
const deployedUrl = process.env.KANBAN_BASE_URL;

export default defineConfig({
  testDir: "./tests",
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
