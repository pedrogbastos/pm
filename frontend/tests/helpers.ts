import { randomUUID } from "node:crypto";
import { expect, type Page, type Response } from "@playwright/test";
import seed from "../../backend/seed-board.json";

export const demoBoardName = "Product launch";

export async function signIn(page: Page, username = "user", password = "password") {
  const login = await page.request.post("/api/auth/login", { data: { username, password } });
  expect(login.status()).toBe(204);
}

/** Registers a new account through the API, which also signs the page in. Returns the username. */
export async function registerUser(page: Page, password = "correct-horse") {
  const username = `e2e-${randomUUID().slice(0, 8)}`;
  const response = await page.request.post("/api/auth/register", { data: { username, password } });
  expect(response.status()).toBe(201);
  return username;
}

/** Signs in as the demo user, resets the demo board to the seed, and opens it. Returns its content URL. */
export async function openBoard(page: Page) {
  await signIn(page);
  const boards: { id: number; name: string }[] = await (await page.request.get("/api/boards")).json();
  const board = boards.find((candidate) => candidate.name === demoBoardName);
  if (!board) throw new Error("The demo board is missing.");
  const contentUrl = `/api/boards/${board.id}/content`;
  const { revision } = await (await page.request.get(contentUrl)).json();
  expect((await page.request.put(contentUrl, { data: { revision, board: seed } })).ok()).toBe(true);
  await page.goto(`/#/boards/${board.id}`);
  await expect(page.getByTestId("column-col-backlog")).toBeVisible();
  return contentUrl;
}

const isBoardSave = (response: Response) =>
  /^\/api\/boards\/\d+\/content$/.test(new URL(response.url()).pathname) && response.request().method() === "PUT";

export function waitForSave(page: Page) {
  return page.waitForResponse(isBoardSave);
}
