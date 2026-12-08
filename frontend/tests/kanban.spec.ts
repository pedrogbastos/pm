import { expect, test, type Locator, type Page } from "@playwright/test";
import seed from "../../backend/seed-board.json";

async function openBoard(page: Page) {
  const login = await page.request.post("/api/auth/login", {
    data: { username: "user", password: "password" },
  });
  expect(login.status()).toBe(204);
  const current = await page.request.get("/api/board");
  expect(current.ok()).toBe(true);
  const { revision } = await current.json();
  const reset = await page.request.put("/api/board", { data: { revision, board: seed } });
  expect(reset.ok()).toBe(true);
  await page.goto("/");
  await expect(page.getByTestId("column-col-backlog")).toBeVisible();
}

function waitForSave(page: Page) {
  return page.waitForResponse((response) =>
    new URL(response.url()).pathname === "/api/board" && response.request().method() === "PUT"
  );
}

async function reloadAfterSave(page: Page, saved: ReturnType<typeof waitForSave>) {
  expect((await saved).ok()).toBe(true);
  await page.reload();
}

async function dragCard(page: Page, card: Locator, target: Locator) {
  const cardBox = await card.boundingBox();
  const targetBox = await target.boundingBox();
  if (!cardBox || !targetBox) {
    throw new Error("Unable to resolve drag coordinates.");
  }

  await page.mouse.move(cardBox.x + cardBox.width / 2, cardBox.y + cardBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    targetBox.x + targetBox.width / 2,
    targetBox.y + targetBox.height / 2,
    { steps: 12 }
  );
  await page.mouse.up();
}

test("loads the kanban board", async ({ page }) => {
  await openBoard(page);
  await expect(page.getByRole("heading", { name: "Kanban Studio" })).toBeVisible();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
});

test("adds a card to a column", async ({ page }) => {
  await openBoard(page);
  const firstColumn = page.locator('[data-testid^="column-"]').first();
  await firstColumn.getByRole("button", { name: /add a card/i }).click();
  await firstColumn.getByPlaceholder("Card title").fill("Playwright card");
  await firstColumn.getByPlaceholder("Details").fill("Added via e2e.");
  const saved = waitForSave(page);
  await firstColumn.getByRole("button", { name: /add card/i }).click();
  await reloadAfterSave(page, saved);
  await expect(firstColumn.getByText("Playwright card")).toBeVisible();
});

test("moves a card between columns", async ({ page }) => {
  await openBoard(page);
  const card = page.getByTestId("card-card-1");
  const targetColumn = page.getByTestId("column-col-review");
  const saved = waitForSave(page);
  await dragCard(page, card, targetColumn.getByTestId("card-card-6"));
  await reloadAfterSave(page, saved);
  await expect(targetColumn.getByTestId("card-card-1")).toBeVisible();
});

for (const [label, id] of [["Discovery", "discovery"], ["Review", "review"]]) {
  test(`moves a card by dropping on the ${label} label`, async ({ page }) => {
    await page.setViewportSize({ width: 1536, height: 900 });
    await openBoard(page);
    const saved = waitForSave(page);
    await dragCard(page, page.getByTestId("card-card-1"), page.getByText(label, { exact: true }));
    await reloadAfterSave(page, saved);
    const targetColumn = page.getByTestId(`column-col-${id}`);
    await expect(targetColumn.getByRole("article").last())
      .toHaveAttribute("data-testid", "card-card-1");
  });
}

test("reorders cards within a column", async ({ page }) => {
  await openBoard(page);
  const column = page.getByTestId("column-col-backlog");
  const saved = waitForSave(page);
  await dragCard(page, column.getByTestId("card-card-1"), column.getByTestId("card-card-2"));
  await reloadAfterSave(page, saved);
  await expect(column.getByRole("article").first()).toHaveAttribute("data-testid", "card-card-2");
});

test("reorders and moves cards with the keyboard", async ({ page }) => {
  // Tall enough that each arrow key moves the card instead of first scrolling the target into view.
  await page.setViewportSize({ width: 1280, height: 1600 });
  await openBoard(page);
  const backlog = page.getByTestId("column-col-backlog");
  const handle = page.getByRole("button", { name: "Move Align roadmap themes" });
  // Drop only after the screen reader announcement confirms the new target, as a user would.
  const announcement = page.locator('[id^="DndLiveRegion"]');
  // dnd-kit listens for arrow keys from a timer it sets on pickup, and Chrome handles queued input before
  // timers, so a fast production build can miss an arrow key sent at once. Let a later timer run first.
  const pickUp = async () => {
    await page.keyboard.press("Space");
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)));
  };

  await handle.focus();
  let saved = waitForSave(page);
  await pickUp();
  await page.keyboard.press("ArrowDown");
  await expect(announcement).toHaveText(/moved over droppable area card-2/);
  await page.keyboard.press("Space");
  expect((await saved).ok()).toBe(true);
  await expect(backlog.getByRole("article").first()).toHaveAttribute("data-testid", "card-card-2");

  await handle.focus();
  saved = waitForSave(page);
  await pickUp();
  await page.keyboard.press("ArrowRight");
  await expect(announcement).toHaveText(/moved over droppable area (card-3|col-discovery)/);
  await page.keyboard.press("Space");
  await reloadAfterSave(page, saved);
  await expect(page.getByTestId("column-col-discovery").getByTestId("card-card-1")).toBeVisible();
});

test.describe("touch drag", () => {
  test.use({ viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true });

  test("reorders cards by holding and dragging", async ({ page }) => {
    await openBoard(page);
    const column = page.getByTestId("column-col-backlog");
    const card = column.getByTestId("card-card-1");
    await card.evaluate((element) => element.scrollIntoView({ block: "center" }));
    const source = await card.boundingBox();
    const target = await column.getByTestId("card-card-2").boundingBox();
    if (!source || !target) throw new Error("Unable to resolve touch coordinates.");

    const x = Math.round(source.x + source.width / 2);
    const start = Math.round(source.y + source.height / 2);
    const end = Math.round(target.y + target.height / 2);
    const touch = await page.context().newCDPSession(page);
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: start }] });
    await expect(card).toHaveClass(/opacity-60/);
    for (let step = 1; step <= 12; step++) {
      const y = Math.round(start + (end - start) * step / 12);
      await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] });
    }
    const saved = waitForSave(page);
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await reloadAfterSave(page, saved);

    await expect(column.getByRole("article").first()).toHaveAttribute("data-testid", "card-card-2");
  });
});

test("renames a column", async ({ page }) => {
  await openBoard(page);
  const title = page.getByTestId("column-col-backlog").getByRole("textbox", { name: "Column title" });
  const saved = waitForSave(page);
  await title.fill("Ideas");
  await reloadAfterSave(page, saved);
  await expect(title).toHaveValue("Ideas");
  await expect(page.getByText("Ideas", { exact: true })).toBeVisible();
});

test("deletes a card", async ({ page }) => {
  await openBoard(page);
  const card = page.getByTestId("card-card-1");
  const saved = waitForSave(page);
  await card.getByRole("button", { name: "Delete Align roadmap themes" }).click();
  await reloadAfterSave(page, saved);
  await expect(page.getByTestId("column-col-backlog")).toBeVisible();
  await expect(card).toHaveCount(0);
});

test("cancels a draft and saves later card edits", async ({ page }) => {
  await openBoard(page);
  const card = page.getByTestId("card-card-1");
  const edit = card.getByRole("button", { name: "Edit Align roadmap themes" });
  const title = card.getByRole("textbox", { name: "Card title" });
  const details = card.getByRole("textbox", { name: "Details" });

  await edit.click();
  await title.fill("Discard this title");
  await details.fill("Discard these details");
  await card.getByRole("button", { name: "Cancel" }).click();
  await expect(card.getByRole("heading", { name: "Align roadmap themes" })).toBeVisible();

  await edit.click();
  await expect(details).toHaveValue("Draft quarterly themes with impact statements and metrics.");
  await title.fill("Updated roadmap");
  await details.fill("Review with the team.");
  const saved = waitForSave(page);
  await card.getByRole("button", { name: "Save changes" }).click();
  await reloadAfterSave(page, saved);
  await expect(card.getByRole("heading", { name: "Updated roadmap" })).toBeVisible();
  await expect(card.getByText("Review with the team.")).toBeVisible();
});

test("reconciles an unsuccessful save with the server", async ({ page }) => {
  await openBoard(page);
  await page.route("**/api/board", async (route) => {
    if (route.request().method() === "PUT") {
      await route.fulfill({ status: 500 });
    } else {
      await route.continue();
    }
  });
  const title = page.getByTestId("column-col-backlog").getByRole("textbox", { name: "Column title" });
  await title.fill("Unsaved");

  await expect(page.getByRole("main").getByRole("alert")).toHaveText(/Could not confirm the save/);
  await expect(title).toHaveValue("Backlog");
});

test("loads the newer server version after a stale save", async ({ page }) => {
  await openBoard(page);
  const latest = await (await page.request.get("/api/board")).json();
  latest.board.columns[0].title = "Saved in another tab";
  expect((await page.request.put("/api/board", { data: latest })).ok()).toBe(true);

  const title = page.getByTestId("column-col-backlog").getByRole("textbox", { name: "Column title" });
  const saved = waitForSave(page);
  await title.fill("Stale change");

  expect((await saved).status()).toBe(409);
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(/The board changed before your last edit was saved/);
  await expect(title).toHaveValue("Saved in another tab");
});

test("returns to sign-in when the session expires during a save", async ({ page }) => {
  await openBoard(page);
  expect((await page.request.post("/api/auth/logout")).ok()).toBe(true);
  await page.getByTestId("column-col-backlog").getByRole("textbox", { name: "Column title" })
    .fill("Expired session");

  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Your session expired. Sign in again.");
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await expect(page.getByTestId("column-col-backlog")).toHaveCount(0);
});

test("requires sign-in and keeps the session until sign-out", async ({ page }) => {
  await page.goto("/");
  const username = page.getByLabel("Username");
  const password = page.getByLabel("Password");
  const signIn = page.getByRole("button", { name: "Sign in", exact: true });
  const signOut = page.getByRole("button", { name: "Sign out", exact: true });
  const backlog = page.getByTestId("column-col-backlog");

  await expect(signIn).toBeVisible();
  await expect(backlog).toHaveCount(0);
  await username.fill("user");
  await password.fill("incorrect");
  await signIn.click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Invalid username or password.");
  await expect(backlog).toHaveCount(0);

  await password.fill("password");
  await signIn.click();
  await expect(backlog).toBeVisible();
  await expect(signIn).toHaveCount(0);
  const sessionCookie = (await page.context().cookies())
    .find((cookie) => cookie.name === "kanban_session");
  expect(sessionCookie?.httpOnly).toBe(true);

  await page.reload();
  await expect(backlog).toBeVisible();
  await expect(signIn).toHaveCount(0);
  await signOut.click();
  await expect(signIn).toBeVisible();
  await expect(backlog).toHaveCount(0);
  expect((await page.context().cookies()).some((cookie) => cookie.name === "kanban_session"))
    .toBe(false);

  await page.reload();
  await expect(signIn).toBeVisible();
  await expect(backlog).toHaveCount(0);
});

test("serves the static assets and health API from the same origin", async ({ page }) => {
  test.skip(!process.env.KANBAN_BASE_URL, "Requires the Docker-served export.");
  const assets = new Map<string, number>();
  page.on("response", (response) => {
    const { pathname } = new URL(response.url());
    if (pathname.startsWith("/_next/static/")) {
      assets.set(pathname, response.status());
    }
  });

  await page.goto("/");
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const paths = [...assets.keys()];
  expect(paths.some((path) => path.endsWith(".css"))).toBe(true);
  expect(paths.some((path) => path.endsWith(".js"))).toBe(true);
  expect(paths.some((path) => path.endsWith(".woff2"))).toBe(true);
  expect([...assets.values()].every((status) => status === 200)).toBe(true);

  const health = await page.request.get("/api/health");
  expect(health.ok()).toBe(true);
  expect(await health.json()).toEqual({ status: "ok" });
});
