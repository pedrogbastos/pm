import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BoardWorkspace } from "@/components/BoardWorkspace";
import seed from "../../../backend/seed-board.json";

type Handler = (init?: RequestInit) => Promise<Response> | Response;

const initial = { revision: 1, board: seed };
const routes = new Map<string, Handler[]>();
const requests: { route: string; body: unknown }[] = [];
const expired = vi.fn();

function respond(route: string, ...handlers: Handler[]) {
  routes.set(route, [...(routes.get(route) ?? []), ...handlers]);
}

function deferred() {
  const { promise, resolve } = Promise.withResolvers<Response>();
  return { handler: () => promise, resolve };
}

function boardWith(change: (board: typeof seed) => void, revision: number) {
  const snapshot = structuredClone(initial);
  change(snapshot.board);
  snapshot.revision = revision;
  return snapshot;
}

function column(id: string) {
  return within(screen.getByTestId(`column-${id}`));
}

function backlogTitle() {
  return column("col-backlog").getByRole("textbox", { name: "Column title" });
}

async function renderWorkspace() {
  render(<BoardWorkspace boardId={1} title="Product launch" onSessionExpired={expired} renderSessionControls={() => null} />);
  await screen.findByTestId("column-col-backlog");
}

async function ask(message: string) {
  await userEvent.type(screen.getByRole("textbox", { name: "Message" }), message);
  await userEvent.click(screen.getByRole("button", { name: "Send" }));
}

function routeCount(route: string) {
  return requests.filter((request) => request.route === route).length;
}

beforeEach(() => {
  sessionStorage.clear();
  routes.clear();
  requests.length = 0;
  expired.mockReset();
  respond("GET /api/boards/1/content", () => Response.json(initial));
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const route = `${init?.method ?? "GET"} ${url}`;
    requests.push({ route, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const handler = routes.get(route)?.shift();
    if (!handler) throw new Error(`Unexpected request: ${route}`);
    return handler(init);
  }));
});

afterEach(() => vi.unstubAllGlobals());

it("shows a pending reply and sends the conversation history", async () => {
  const first = deferred();
  respond(
    "POST /api/boards/1/chat",
    first.handler,
    () => Response.json({ reply: "Two: Ship marketing page and Close onboarding sprint.", board: null }),
  );
  await renderWorkspace();

  await ask("What is in Backlog?");
  expect(screen.getByText("Assistant is thinking…")).toHaveAttribute("role", "status");
  expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  await act(async () => first.resolve(Response.json({ reply: "Two cards.", board: null })));
  await ask("And in Done?");

  const log = within(screen.getByRole("log", { name: "Conversation" }));
  expect(await log.findByText("Two: Ship marketing page and Close onboarding sprint.")).toBeVisible();
  expect(log.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
    "You: What is in Backlog?",
    "Assistant: Two cards.",
    "You: And in Done?",
    "Assistant: Two: Ship marketing page and Close onboarding sprint.",
  ]);
  expect(requests.filter((request) => request.route === "POST /api/boards/1/chat").map((request) => request.body)).toEqual([
    { message: "What is in Backlog?", history: [] },
    {
      message: "And in Done?",
      history: [
        { role: "user", content: "What is in Backlog?" },
        { role: "assistant", content: "Two cards." },
      ],
    },
  ]);
  expect(screen.queryByText("Assistant is thinking…")).not.toBeInTheDocument();
  expect(routeCount("PUT /api/boards/1/content")).toBe(0);
});

it("shows a board saved by the assistant without saving it again", async () => {
  const saved = boardWith((board) => {
    board.columns[0].cardIds = ["card-2"];
    board.columns[4].cardIds.push("card-1");
  }, 2);
  respond("POST /api/boards/1/chat", () => Response.json({ reply: "Moved it.", board: saved }));
  respond("PUT /api/boards/1/content", () => Response.json(boardWith((board) => {
    Object.assign(board, structuredClone(saved.board));
    board.columns[0].title = "Ideas";
  }, 3)));
  await renderWorkspace();

  await ask("Move card 1 to Done");

  await waitFor(() => expect(column("col-done").getByTestId("card-card-1")).toBeVisible());
  expect(column("col-backlog").queryByTestId("card-card-1")).not.toBeInTheDocument();
  expect(routeCount("PUT /api/boards/1/content")).toBe(0);

  fireEvent.change(backlogTitle(), { target: { value: "Ideas" } });
  await waitFor(() => expect(routeCount("PUT /api/boards/1/content")).toBe(1));
  expect(requests.at(-1)?.body).toEqual({
    revision: 2,
    board: { ...saved.board, columns: [{ ...saved.board.columns[0], title: "Ideas" }, ...saved.board.columns.slice(1)] },
  });
});

it("blocks sending while a board save is in flight", async () => {
  const save = deferred();
  respond("PUT /api/boards/1/content", save.handler);
  await renderWorkspace();
  await userEvent.type(screen.getByRole("textbox", { name: "Message" }), "Hello");

  fireEvent.change(backlogTitle(), { target: { value: "Ideas" } });

  expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  await act(async () => save.resolve(Response.json(boardWith((board) => {
    board.columns[0].title = "Ideas";
  }, 2))));
  expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
});

it("ignores a returned board while a user save is in flight and reloads after the conflict", async () => {
  const chat = deferred();
  const save = deferred();
  const assistantBoard = boardWith((board) => {
    board.columns[0].cardIds = ["card-2"];
    board.columns[4].cardIds.push("card-1");
  }, 2);
  respond("POST /api/boards/1/chat", chat.handler);
  respond("PUT /api/boards/1/content", save.handler);
  respond("GET /api/boards/1/content", () => Response.json(assistantBoard));
  await renderWorkspace();

  await ask("Move card 1 to Done");
  fireEvent.change(backlogTitle(), { target: { value: "Ideas" } });
  await act(async () => chat.resolve(Response.json({ reply: "Moved it.", board: assistantBoard })));

  expect(backlogTitle()).toHaveValue("Ideas");
  expect(column("col-backlog").getByTestId("card-card-1")).toBeVisible();

  await act(async () => save.resolve(new Response(null, { status: 409 })));

  expect(await screen.findByText(/The board changed before your last edit was saved/)).toBeVisible();
  expect(column("col-done").getByTestId("card-card-1")).toBeVisible();
  expect(backlogTitle()).toHaveValue("Backlog");
});

it("keeps the conflict message when the assistant's reply arrives after the reload", async () => {
  const chat = deferred();
  const save = deferred();
  const assistantBoard = boardWith((board) => {
    board.columns[4].cardIds.push(...board.columns[0].cardIds);
    board.columns[0].cardIds = [];
  }, 2);
  respond("POST /api/boards/1/chat", chat.handler);
  respond("PUT /api/boards/1/content", save.handler);
  respond("GET /api/boards/1/content", () => Response.json(assistantBoard));
  await renderWorkspace();

  await ask("Finish the Backlog");
  fireEvent.change(backlogTitle(), { target: { value: "Ideas" } });
  await act(async () => save.resolve(new Response(null, { status: 409 })));
  await screen.findByText(/The board changed before your last edit was saved/);
  await act(async () => chat.resolve(Response.json({ reply: "Done.", board: assistantBoard })));

  expect(screen.getByText(/The board changed before your last edit was saved/)).toBeVisible();
  expect(column("col-done").getByTestId("card-card-1")).toBeVisible();
  expect(routeCount("PUT /api/boards/1/content")).toBe(1);
});

it("saves only the fields the user changed when the assistant edited the card meanwhile", async () => {
  const assistantBoard = boardWith((board) => {
    board.cards["card-3"].details = "Details from the assistant.";
  }, 2);
  respond("POST /api/boards/1/chat", () => Response.json({ reply: "Updated.", board: assistantBoard }));
  respond("PUT /api/boards/1/content", () => Response.json(boardWith((board) => {
    board.cards["card-3"] = { id: "card-3", title: "Renamed by the user", details: "Details from the assistant." };
  }, 3)));
  await renderWorkspace();
  const card = within(screen.getByTestId("card-card-3"));

  await userEvent.click(card.getByRole("button", { name: /^Edit / }));
  await ask("Update the analytics card details");
  await waitFor(() => expect(screen.getByRole("log")).toHaveTextContent("Updated."));
  await userEvent.clear(card.getByLabelText("Card title"));
  await userEvent.type(card.getByLabelText("Card title"), "Renamed by the user");
  await userEvent.click(card.getByRole("button", { name: "Save changes" }));

  await waitFor(() => expect(routeCount("PUT /api/boards/1/content")).toBe(1));
  const { board } = requests.at(-1)?.body as { board: typeof seed };
  expect(board.cards["card-3"]).toEqual({
    id: "card-3",
    title: "Renamed by the user",
    details: "Details from the assistant.",
  });
});

it("does not save a card edit that changes nothing", async () => {
  await renderWorkspace();
  const card = within(screen.getByTestId("card-card-3"));

  await userEvent.click(card.getByRole("button", { name: /^Edit / }));
  await userEvent.click(card.getByRole("button", { name: "Save changes" }));

  expect(card.getByRole("heading")).toHaveTextContent("Prototype analytics view");
  expect(routeCount("PUT /api/boards/1/content")).toBe(0);
});

it("keeps the user's edit when the assistant's changes conflict", async () => {
  const chat = deferred();
  const conflict = "The board changed while the assistant was working. Its changes were not applied.";
  respond("POST /api/boards/1/chat", chat.handler);
  respond("PUT /api/boards/1/content", () => Response.json(boardWith((board) => {
    board.columns[0].title = "Ideas";
  }, 2)));
  await renderWorkspace();

  await ask("Move card 1 to Done");
  fireEvent.change(backlogTitle(), { target: { value: "Ideas" } });
  await waitFor(() => expect(routeCount("PUT /api/boards/1/content")).toBe(1));
  await act(async () => chat.resolve(Response.json({ detail: conflict }, { status: 409 })));

  expect(screen.getByRole("alert")).toHaveTextContent(conflict);
  expect(backlogTitle()).toHaveValue("Ideas");
  expect(column("col-backlog").getByTestId("card-card-1")).toBeVisible();
  expect(screen.getByRole("textbox", { name: "Message" })).toHaveValue("Move card 1 to Done");
});

it("shows assistant errors and keeps the message for another try", async () => {
  respond("POST /api/boards/1/chat", () => Response.json({ detail: "Could not reach Ollama." }, { status: 502 }));
  await renderWorkspace();

  await ask("Hello");

  expect(await screen.findByRole("alert")).toHaveTextContent("Could not reach Ollama.");
  expect(screen.getByRole("textbox", { name: "Message" })).toHaveValue("Hello");
  expect(within(screen.getByRole("log")).queryAllByRole("listitem")).toHaveLength(0);
});

it("hands the unsent message back when the session expires during a chat", async () => {
  respond("POST /api/boards/1/chat", () => new Response(null, { status: 401 }));
  await renderWorkspace();

  await ask("Hello");

  await waitFor(() => expect(expired).toHaveBeenCalledExactlyOnceWith("Hello"));
});

it("starts with a message handed back from an expired session", async () => {
  render(<BoardWorkspace boardId={1} title="Product launch" onSessionExpired={expired} renderSessionControls={() => null} unsentMessage="Hello" />);
  await screen.findByTestId("column-col-backlog");

  expect(screen.getByRole("textbox", { name: "Message" })).toHaveValue("Hello");
});

it("keeps the conversation and a pending reply while a conflict reloads the board", async () => {
  const chat = deferred();
  const save = deferred();
  const reload = deferred();
  respond(
    "POST /api/boards/1/chat",
    () => Response.json({ reply: "Two cards.", board: null }),
    chat.handler,
  );
  respond("PUT /api/boards/1/content", save.handler);
  respond("GET /api/boards/1/content", reload.handler);
  await renderWorkspace();

  await ask("What is in Backlog?");
  const log = within(screen.getByRole("log", { name: "Conversation" }));
  await log.findByText("Two cards.");
  await ask("And in Done?");
  fireEvent.change(backlogTitle(), { target: { value: "Ideas" } });
  await act(async () => save.resolve(new Response(null, { status: 409 })));

  expect(screen.getByRole("complementary", { name: "AI assistant" })).toBeVisible();
  await act(async () => reload.resolve(Response.json(boardWith(() => {}, 2))));
  await screen.findByText(/The board changed before your last edit was saved/);
  await act(async () => chat.resolve(Response.json({ reply: "Two more.", board: null })));

  expect(log.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
    "You: What is in Backlog?",
    "Assistant: Two cards.",
    "You: And in Done?",
    "Assistant: Two more.",
  ]);
});
