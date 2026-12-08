import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BoardSession } from "@/components/BoardSession";
import { empty, json, mockApi } from "@/test/mockApi";
import seed from "../../../backend/seed-board.json";

const launch = { id: 1, name: "Product launch", revision: 1, cardCount: 8, updatedAt: "2026-12-08 10:00:00" };
const website = { id: 2, name: "Website", revision: 1, cardCount: 0, updatedAt: "2026-12-08 11:00:00" };

let api: ReturnType<typeof mockApi>;
// The board list the server returns. Tests change it to model what the server holds after an action.
let boardList: (typeof launch)[];

function signedInAs(username: string, boards = [launch, website]) {
  boardList = boards;
  api.respond("GET /api/auth/session", json({ username }));
  api.respond("GET /api/boards", () => Response.json(boardList));
}

async function go(hash: string) {
  await act(async () => {
    window.location.hash = hash;
  });
}

beforeEach(() => {
  history.replaceState(null, "", "/");
  api = mockApi();
});

afterEach(() => vi.unstubAllGlobals());

describe("signing in", () => {
  it("signs in and lists the user's boards", async () => {
    api.respond("GET /api/auth/session", json({ detail: "Sign in to continue." }, 401));
    api.respond("POST /api/auth/login", empty());
    api.respond("GET /api/boards", json([launch, website]));
    render(<BoardSession />);

    await userEvent.type(await screen.findByLabelText("Username"), "User");
    await userEvent.type(screen.getByLabelText("Password"), "password");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("heading", { name: "Your boards" })).toBeVisible();
    expect(api.sent("POST /api/auth/login")[0].body).toEqual({ username: "User", password: "password" });
    expect(screen.getByRole("link", { name: "user" })).toHaveAttribute("href", "#/account");
    expect(screen.getByRole("heading", { name: "Product launch" })).toBeVisible();
    expect(screen.getByText(/8 cards/)).toBeVisible();
    expect(screen.getByText(/0 cards/)).toBeVisible();
  });

  it("reports a rejected sign-in", async () => {
    api.respond("GET /api/auth/session", empty(401));
    api.respond("POST /api/auth/login", json({ detail: "Invalid username or password." }, 401));
    render(<BoardSession />);

    await userEvent.type(await screen.findByLabelText("Username"), "user");
    await userEvent.type(screen.getByLabelText("Password"), "wrong");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid username or password.");
  });

  it("offers a retry when the session check fails", async () => {
    api.respond("GET /api/auth/session", empty(500), json({ username: "user" }));
    api.respond("GET /api/boards", json([launch]));
    render(<BoardSession />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to check your session.");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("heading", { name: "Your boards" })).toBeVisible();
  });

  it("creates an account", async () => {
    api.respond("GET /api/auth/session", empty(401));
    api.respond("POST /api/auth/register", empty(201));
    api.respond("GET /api/boards", json([{ ...website, id: 9, name: "My board" }]));
    render(<BoardSession />);

    await userEvent.click(await screen.findByRole("button", { name: "Create an account" }));
    await userEvent.type(screen.getByLabelText("Username"), "New.Person");
    await userEvent.type(screen.getByLabelText("Password"), "correct-horse");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("heading", { name: "My board" })).toBeVisible();
    expect(api.sent("POST /api/auth/register")[0].body).toEqual({ username: "New.Person", password: "correct-horse" });
    expect(screen.getByRole("link", { name: "new.person" })).toBeVisible();
  });

  it.each([
    [409, { detail: "That username is taken." }, "That username is taken."],
    [422, { detail: [{ msg: "invalid" }] }, "Choose a username of 3 to 32"],
    [500, {}, "Unable to create the account."],
  ])("reports a rejected registration with HTTP %i", async (status, body, message) => {
    api.respond("GET /api/auth/session", empty(401));
    api.respond("POST /api/auth/register", json(body, status));
    render(<BoardSession />);

    await userEvent.click(await screen.findByRole("button", { name: "Create an account" }));
    await userEvent.type(screen.getByLabelText("Username"), "taken");
    await userEvent.type(screen.getByLabelText("Password"), "correct-horse");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
  });

  it("signs out and forgets the open board", async () => {
    signedInAs("user");
    api.respond("GET /api/boards/1/content", json({ revision: 1, board: seed }));
    api.respond("POST /api/auth/logout", empty());
    window.location.hash = "#/boards/1";
    render(<BoardSession />);

    await screen.findByTestId("column-col-backlog");
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));

    expect(await screen.findByRole("button", { name: "Sign in" })).toBeVisible();
    expect(window.location.hash).toBe("");
  });

  it("returns to the sign-in form after an account created here signs out", async () => {
    api.respond("GET /api/auth/session", empty(401));
    api.respond("POST /api/auth/register", empty(201));
    api.respond("POST /api/auth/logout", empty());
    api.respond("GET /api/boards", json([]));
    render(<BoardSession />);

    await userEvent.click(await screen.findByRole("button", { name: "Create an account" }));
    await userEvent.type(screen.getByLabelText("Username"), "newcomer");
    await userEvent.type(screen.getByLabelText("Password"), "correct-horse");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    await userEvent.click(await screen.findByRole("button", { name: "Sign out" }));

    expect(await screen.findByRole("button", { name: "Sign in" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Create an account" })).toBeVisible();
  });
});

describe("navigating boards", () => {
  it("opens a board from the list and returns to the refreshed list", async () => {
    signedInAs("user");
    api.respond("GET /api/boards/1/content", json({ revision: 1, board: seed }));
    render(<BoardSession />);

    await userEvent.click(await screen.findByRole("link", { name: /Product launch/ }));

    expect(await screen.findByTestId("column-col-backlog")).toBeVisible();
    expect(screen.getByRole("heading", { name: "Product launch", level: 1 })).toBeVisible();
    expect(screen.getByRole("complementary", { name: "AI assistant" })).toBeVisible();
    const listLoads = api.sent("GET /api/boards").length;

    await userEvent.click(screen.getByRole("link", { name: "All boards" }));

    expect(await screen.findByRole("heading", { name: "Your boards" })).toBeVisible();
    expect(api.sent("GET /api/boards").length).toBeGreaterThan(listLoads);
  });

  it("reports a board that does not exist", async () => {
    signedInAs("user");
    window.location.hash = "#/boards/99";
    render(<BoardSession />);

    expect(await screen.findByRole("heading", { name: "Board not found" })).toBeVisible();
    await userEvent.click(screen.getByRole("link", { name: "Back to all boards" }));
    expect(await screen.findByRole("heading", { name: "Your boards" })).toBeVisible();
  });

  it("retries a failed board list", async () => {
    api.respond("GET /api/auth/session", json({ username: "user" }));
    api.respond("GET /api/boards", empty(500), json([launch]));
    render(<BoardSession />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load your boards.");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("heading", { name: "Product launch" })).toBeVisible();
  });

  it("returns to sign-in when the board list reports an expired session", async () => {
    api.respond("GET /api/auth/session", json({ username: "user" }));
    api.respond("GET /api/boards", empty(401));
    render(<BoardSession />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Your session expired. Sign in again.");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeVisible();
  });
});

describe("managing boards", () => {
  it("shows an empty state", async () => {
    signedInAs("user", []);
    render(<BoardSession />);

    expect(await screen.findByText("No boards yet. Create one to get started.")).toBeVisible();
    expect(screen.getByText("0 boards")).toBeVisible();
  });

  it("creates a board and opens it", async () => {
    signedInAs("user");
    api.respond("POST /api/boards", json({ ...website, id: 3, name: "Roadmap" }, 201));
    api.respond("GET /api/boards/3/content", json({ revision: 1, board: seed }));
    render(<BoardSession />);
    await screen.findByRole("heading", { name: "Your boards" });
    boardList = [launch, website, { ...website, id: 3, name: "Roadmap" }];

    await userEvent.type(screen.getByRole("textbox", { name: "New board name" }), "Roadmap");
    await userEvent.click(screen.getByRole("button", { name: "Create board" }));

    await screen.findByTestId("column-col-backlog");
    expect(screen.getByRole("heading", { name: "Roadmap", level: 1 })).toBeVisible();
    expect(api.sent("POST /api/boards")[0].body).toEqual({ name: "Roadmap" });
    expect(window.location.hash).toBe("#/boards/3");
  });

  it("renames a board", async () => {
    signedInAs("user");
    api.respond("PATCH /api/boards/2", json({ ...website, name: "Marketing site" }));
    render(<BoardSession />);

    await userEvent.click(await screen.findByRole("button", { name: "Rename Website" }));
    const field = screen.getByRole("textbox", { name: "Board name" });
    await userEvent.clear(field);
    await userEvent.type(field, "Marketing site");
    boardList = [launch, { ...website, name: "Marketing site" }];
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("heading", { name: "Marketing site" })).toBeVisible();
    expect(api.sent("PATCH /api/boards/2")[0].body).toEqual({ name: "Marketing site" });
  });

  it("cancels a rename without a request", async () => {
    signedInAs("user");
    render(<BoardSession />);

    await userEvent.click(await screen.findByRole("button", { name: "Rename Website" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.getByRole("heading", { name: "Website" })).toBeVisible();
    expect(api.requests.some((request) => request.route.startsWith("PATCH"))).toBe(false);
  });

  it("deletes a board only after confirmation", async () => {
    signedInAs("user");
    api.respond("DELETE /api/boards/1", empty());
    render(<BoardSession />);

    await userEvent.click(await screen.findByRole("button", { name: "Delete Product launch" }));
    const confirmation = screen.getByRole("group", { name: "Confirm deleting Product launch" });
    expect(confirmation).toHaveTextContent("Delete this board and its 8 cards?");
    await userEvent.click(within(confirmation).getByRole("button", { name: "Cancel" }));
    expect(api.sent("DELETE /api/boards/1")).toHaveLength(0);

    await userEvent.click(screen.getByRole("button", { name: "Delete Product launch" }));
    boardList = [website];
    await userEvent.click(screen.getByRole("button", { name: "Delete board" }));

    await waitFor(() => expect(screen.queryByRole("heading", { name: "Product launch" })).not.toBeInTheDocument());
    expect(api.sent("DELETE /api/boards/1")).toHaveLength(1);
  });

  it("reports a failed delete and keeps the board", async () => {
    signedInAs("user");
    api.respond("DELETE /api/boards/1", empty(500));
    render(<BoardSession />);

    await userEvent.click(await screen.findByRole("button", { name: "Delete Product launch" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete board" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to delete the board. Try again.");
    expect(screen.getByRole("heading", { name: "Product launch" })).toBeVisible();
  });

  it("returns to sign-in when creating a board reports an expired session", async () => {
    signedInAs("user");
    api.respond("POST /api/boards", empty(401));
    render(<BoardSession />);

    await userEvent.type(await screen.findByRole("textbox", { name: "New board name" }), "Late");
    await userEvent.click(screen.getByRole("button", { name: "Create board" }));

    expect(await screen.findByText("Your session expired. Sign in again.")).toBeVisible();
  });
});

describe("account settings", () => {
  async function openAccount() {
    signedInAs("user");
    render(<BoardSession />);
    await screen.findByRole("heading", { name: "Your boards" });
    await go("#/account");
    await screen.findByRole("heading", { name: "Account" });
  }

  async function fillPasswords(current: string, next: string, confirm: string) {
    await userEvent.type(screen.getByLabelText("Current password"), current);
    await userEvent.type(screen.getByLabelText("New password"), next);
    await userEvent.type(screen.getByLabelText("Confirm new password"), confirm);
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));
  }

  it("marks the account link as the current page", async () => {
    await openAccount();

    expect(screen.getByRole("link", { name: "user" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByText("Signed in as user")).toBeVisible();
  });

  it("checks that the new passwords match before sending", async () => {
    await openAccount();

    await fillPasswords("password", "new-password", "different");

    expect(screen.getByRole("alert")).toHaveTextContent("The new passwords do not match.");
    expect(api.sent("PUT /api/account/password")).toHaveLength(0);
  });

  it("changes the password", async () => {
    await openAccount();
    api.respond("PUT /api/account/password", empty());

    await fillPasswords("password", "new-password", "new-password");

    expect(await screen.findByRole("status")).toHaveTextContent("Password changed.");
    expect(api.sent("PUT /api/account/password")[0].body).toEqual({
      currentPassword: "password",
      newPassword: "new-password",
    });
    expect(screen.getByLabelText("Current password")).toHaveValue("");
  });

  it("shows a rejected current password", async () => {
    await openAccount();
    api.respond("PUT /api/account/password", json({ detail: "The current password is incorrect." }, 403));

    await fillPasswords("wrong", "new-password", "new-password");

    expect(await screen.findByRole("alert")).toHaveTextContent("The current password is incorrect.");
  });

  it("deletes the account and returns to sign-in", async () => {
    await openAccount();
    api.respond("POST /api/account/delete", json({ detail: "The password is incorrect." }, 403), empty());
    const deleteSection = screen.getByRole("region", { name: "Delete account" });

    await userEvent.type(within(deleteSection).getByLabelText("Password"), "wrong");
    await userEvent.click(within(deleteSection).getByRole("button", { name: "Delete account" }));
    expect(await within(deleteSection).findByRole("alert")).toHaveTextContent("The password is incorrect.");

    await userEvent.click(within(deleteSection).getByRole("button", { name: "Delete account" }));

    expect(await screen.findByRole("button", { name: "Sign in" })).toBeVisible();
    expect(window.location.hash).toBe("");
  });
});
