import { expect, test, type Page } from "@playwright/test";
import { registerUser, waitForSave } from "./helpers";

async function signInWithForm(page: Page, username: string, password: string) {
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

const boardTile = (page: Page, name: string) => page.getByRole("listitem").filter({ hasText: name });

test("creates an account from the sign-in screen and lands on a starter board list", async ({ page }) => {
  const username = `e2e-ui-${Date.now()}`;
  await page.goto("/");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill("correct-horse");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByRole("heading", { name: "Your boards" })).toBeVisible();
  await expect(page.getByRole("link", { name: username })).toBeVisible();
  await expect(boardTile(page, "My board")).toContainText("0 cards");

  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill("correct-horse");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("That username is taken.");
});

test("creates, fills, renames, and deletes a board", async ({ page }) => {
  await registerUser(page);
  await page.goto("/");

  await page.getByRole("textbox", { name: "New board name" }).fill("Roadmap");
  await page.getByRole("button", { name: "Create board" }).click();
  await expect(page.getByRole("heading", { name: "Roadmap", level: 1 })).toBeVisible();
  await expect(page.locator('[data-testid^="card-"]')).toHaveCount(0);

  const backlog = page.getByTestId("column-col-backlog");
  await backlog.getByRole("button", { name: /add a card/i }).click();
  await backlog.getByPlaceholder("Card title").fill("Draft the roadmap");
  const saved = waitForSave(page);
  await backlog.getByRole("button", { name: /add card/i }).click();
  expect((await saved).ok()).toBe(true);

  await page.reload();
  await expect(backlog.getByText("Draft the roadmap")).toBeVisible();
  await page.getByRole("link", { name: "All boards" }).click();
  await expect(boardTile(page, "Roadmap")).toContainText("1 card ·");
  await expect(boardTile(page, "My board")).toContainText("0 cards");

  await page.getByRole("button", { name: "Rename Roadmap" }).click();
  await page.getByRole("textbox", { name: "Board name", exact: true }).fill("2027 roadmap");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "2027 roadmap" })).toBeVisible();

  await page.getByRole("button", { name: "Delete 2027 roadmap" }).click();
  await expect(page.getByRole("group", { name: "Confirm deleting 2027 roadmap" })).toContainText("its 1 card?");
  await page.getByRole("button", { name: "Delete board" }).click();
  await expect(page.getByRole("heading", { name: "2027 roadmap" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "My board" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "2027 roadmap" })).toHaveCount(0);
});

test("keeps each user's boards private", async ({ page }) => {
  await registerUser(page);
  const created = await page.request.post("/api/boards", { data: { name: "Secret plans" } });
  const { id } = await created.json();
  expect((await page.request.post("/api/auth/logout")).ok()).toBe(true);

  await registerUser(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "My board" })).toBeVisible();
  await expect(page.getByText("Secret plans")).toHaveCount(0);

  await page.goto(`/#/boards/${id}`);
  await expect(page.getByRole("heading", { name: "Board not found" })).toBeVisible();
  expect((await page.request.get(`/api/boards/${id}/content`)).status()).toBe(404);
});

test("changes the password and deletes the account", async ({ page }) => {
  const username = await registerUser(page, "first-password");
  await page.goto("/#/account");
  await expect(page.getByRole("heading", { name: "Account", exact: true })).toBeVisible();

  await page.getByLabel("Current password").fill("first-password");
  await page.getByLabel("New password", { exact: true }).fill("second-password");
  await page.getByLabel("Confirm new password").fill("second-password");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByRole("status")).toHaveText("Password changed. Other browsers were signed out.");

  await page.getByRole("button", { name: "Sign out" }).click();
  await signInWithForm(page, username, "first-password");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Invalid username or password.");
  await signInWithForm(page, username, "second-password");
  await expect(page.getByRole("heading", { name: "Your boards" })).toBeVisible();

  await page.getByRole("link", { name: username }).click();
  const deleteSection = page.getByRole("region", { name: "Delete account" });
  await deleteSection.getByLabel("Password").fill("second-password");
  await deleteSection.getByRole("button", { name: "Delete account" }).click();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();

  await signInWithForm(page, username, "second-password");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Invalid username or password.");
});
