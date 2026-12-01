import { expect, test, type Page } from "@playwright/test";
import seed from "../../backend/seed-board.json";

async function openBoard(page: Page) {
  const login = await page.request.post("/api/auth/login", {
    data: { username: "user", password: "password" },
  });
  expect(login.status()).toBe(204);
  const { revision } = await (await page.request.get("/api/board")).json();
  expect((await page.request.put("/api/board", { data: { revision, board: seed } })).ok()).toBe(true);
  await page.goto("/");
  await expect(page.getByTestId("column-col-backlog")).toBeVisible();
}

function sidebar(page: Page) {
  return page.getByRole("complementary", { name: "AI assistant" });
}

async function ask(page: Page, message: string) {
  await sidebar(page).getByRole("textbox", { name: "Message" }).fill(message);
  await sidebar(page).getByRole("button", { name: "Send" }).click();
}

test("answers a question without changing the board", async ({ page }) => {
  await openBoard(page);
  await page.route("**/api/chat", (route) => route.fulfill({ json: { reply: "Backlog has two cards.", board: null } }));

  await ask(page, "How many cards are in Backlog?");

  await expect(sidebar(page).getByRole("log")).toContainText("Backlog has two cards.");
  const { revision } = await (await page.request.get("/api/board")).json();
  expect(revision).toBe(2);
});

test("shows a multi-card change at once and keeps it after refresh", async ({ page }) => {
  await openBoard(page);
  await page.route("**/api/chat", async (route) => {
    // Save the change through the real API, as the chat endpoint does.
    const current = await (await page.request.get("/api/board")).json();
    const board = structuredClone(current.board);
    board.columns[0].cardIds = [];
    board.columns[4].cardIds.push("card-1", "card-2");
    board.cards["card-3"].title = "Analytics view approved";
    const saved = await (await page.request.put("/api/board", { data: { revision: current.revision, board } })).json();
    await route.fulfill({ json: { reply: "Moved both Backlog cards to Done and renamed card 3.", board: saved } });
  });

  await ask(page, "Finish the Backlog and rename the analytics card");

  const done = page.getByTestId("column-col-done");
  await expect(done.getByTestId("card-card-1")).toBeVisible();
  await expect(done.getByTestId("card-card-2")).toBeVisible();
  await expect(page.getByTestId("card-card-3").getByRole("heading")).toHaveText("Analytics view approved");
  await page.reload();
  await expect(done.getByTestId("card-card-1")).toBeVisible();
  await expect(done.getByTestId("card-card-2")).toBeVisible();
  await expect(page.getByTestId("card-card-3").getByRole("heading")).toHaveText("Analytics view approved");
});

test("keeps the user's edit when it saves before the assistant's change", async ({ page }) => {
  await openBoard(page);
  const conflict = "The board changed while the assistant was working. Its changes were not applied.";
  const release = Promise.withResolvers<void>();
  await page.route("**/api/chat", async (route) => {
    await release.promise;
    await route.fulfill({ status: 409, json: { detail: conflict } });
  });

  await ask(page, "Move card 1 to Done");
  await expect(sidebar(page).getByText("Assistant is thinking…")).toBeVisible();
  const title = page.getByTestId("column-col-backlog").getByRole("textbox", { name: "Column title" });
  const saved = page.waitForResponse((response) => response.request().method() === "PUT");
  await title.fill("Ideas");
  expect((await saved).ok()).toBe(true);
  release.resolve();

  await expect(sidebar(page).getByRole("alert")).toHaveText(conflict);
  await expect(title).toHaveValue("Ideas");
  await page.reload();
  await expect(title).toHaveValue("Ideas");
});

test("clears the conversation on sign-out", async ({ page }) => {
  await openBoard(page);
  await page.route("**/api/chat", (route) => route.fulfill({ json: { reply: "Hello there.", board: null } }));
  await ask(page, "Hello");
  await expect(sidebar(page).getByRole("log")).toContainText("Hello there.");

  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByLabel("Username").fill("user");
  await page.getByLabel("Password").fill("password");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(sidebar(page).getByRole("log")).toBeEmpty();
});

test("keeps an unsent message through an expired session", async ({ page }) => {
  await openBoard(page);
  await page.route("**/api/chat", (route) => route.fulfill({ status: 401, json: { detail: "Sign in to continue." } }));

  await ask(page, "Move card 1 to Done");
  await expect(page.getByText("Your session expired. Sign in again.")).toBeVisible();
  await page.getByLabel("Username").fill("user");
  await page.getByLabel("Password").fill("password");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(sidebar(page).getByRole("textbox", { name: "Message" })).toHaveValue("Move card 1 to Done");
});

test("can be used with the keyboard", async ({ page }) => {
  await openBoard(page);
  await page.route("**/api/chat", (route) => route.fulfill({ json: { reply: "Sent from the keyboard.", board: null } }));
  const input = sidebar(page).getByRole("textbox", { name: "Message" });

  await input.focus();
  await page.keyboard.type("Hello");
  await page.keyboard.press("Enter");

  await expect(sidebar(page).getByRole("log")).toContainText("Sent from the keyboard.");
  await expect(input).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(input).toBeFocused();
});

// Beside the board from 1400 px, where columns keep usable widths. Below that it follows the board.
for (const [name, width, height] of [["desktop", 1440, 900], ["laptop", 1280, 720], ["narrow", 390, 844]] as const) {
  test(`lays out the sidebar on ${name} screens`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openBoard(page);
    const box = (await sidebar(page).boundingBox())!;
    const board = (await page.getByTestId("column-col-done").boundingBox())!;

    if (width >= 1400) {
      expect(box.x).toBeGreaterThanOrEqual(board.x + board.width);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.height).toBeCloseTo(height, -1);
    } else {
      expect(box.y).toBeGreaterThanOrEqual(board.y + board.height);
      expect(box.width).toBeLessThanOrEqual(width);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: `test-results/chat-${name}.png`, fullPage: width < 1400 });
  });
}
