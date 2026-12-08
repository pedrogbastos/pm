import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BoardWorkspace } from "@/components/BoardWorkspace";
import seed from "../../../backend/seed-board.json";

const initial = { revision: 1, board: seed };
const fetchBoard = vi.fn<typeof fetch>();
const expired = vi.fn();

function renderWorkspace() {
  render(<BoardWorkspace boardId={1} title="Product launch" onSessionExpired={expired} renderSessionControls={() => null} />);
}

function backlogTitle() {
  return within(screen.getByTestId("column-col-backlog"))
    .getByRole("textbox", { name: "Column title" });
}

beforeEach(() => {
  fetchBoard.mockReset();
  expired.mockReset();
  vi.stubGlobal("fetch", fetchBoard);
});

afterEach(() => vi.unstubAllGlobals());

it("loads and retries the board from the server", async () => {
  fetchBoard
    .mockResolvedValueOnce(new Response(null, { status: 500 }))
    .mockResolvedValueOnce(Response.json(initial));
  renderWorkspace();

  expect(screen.getByText("Loading board…")).toBeVisible();
  expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load the board.");
  await userEvent.click(screen.getByRole("button", { name: "Reload board" }));
  await screen.findByTestId("column-col-backlog");
  expect(backlogTitle()).toHaveValue("Backlog");
});

it("keeps edits made during a save and sends them with the returned revision", async () => {
  const firstSave = Promise.withResolvers<Response>();
  const firstUpdate = structuredClone(initial);
  firstUpdate.revision = 2;
  firstUpdate.board.columns[0].title = "First";
  const secondUpdate = structuredClone(firstUpdate);
  secondUpdate.revision = 3;
  secondUpdate.board.columns[0].title = "Final";
  fetchBoard
    .mockResolvedValueOnce(Response.json(initial))
    .mockReturnValueOnce(firstSave.promise)
    .mockResolvedValueOnce(Response.json(secondUpdate));
  renderWorkspace();
  await screen.findByTestId("column-col-backlog");

  fireEvent.change(backlogTitle(), { target: { value: "First" } });
  fireEvent.change(backlogTitle(), { target: { value: "Final" } });
  expect(backlogTitle()).toHaveValue("Final");
  expect(fetchBoard).toHaveBeenCalledTimes(2);
  expect(screen.getByText("Saving changes…")).toHaveAttribute("role", "status");

  await act(async () => firstSave.resolve(Response.json(firstUpdate)));

  expect(fetchBoard).toHaveBeenCalledTimes(3);
  const request = fetchBoard.mock.calls[2][1];
  expect(request?.method).toBe("PUT");
  expect(JSON.parse(String(request?.body))).toEqual({ revision: 2, board: secondUpdate.board });
  expect(backlogTitle()).toHaveValue("Final");
  expect(screen.queryByText("Saving changes…")).not.toBeInTheDocument();
});

it("reloads the server board if a save fails", async () => {
  fetchBoard
    .mockResolvedValueOnce(Response.json(initial))
    .mockRejectedValueOnce(new Error("Connection interrupted"))
    .mockResolvedValueOnce(Response.json(initial));
  renderWorkspace();
  await screen.findByTestId("column-col-backlog");

  fireEvent.change(backlogTitle(), { target: { value: "Unsaved" } });

  expect(await screen.findByRole("alert")).toHaveTextContent("Could not confirm the save.");
  expect(backlogTitle()).toHaveValue("Backlog");
});

it("returns to the session gate if a save is rejected with 401", async () => {
  fetchBoard
    .mockResolvedValueOnce(Response.json(initial))
    .mockResolvedValueOnce(new Response(null, { status: 401 }));
  renderWorkspace();
  await screen.findByTestId("column-col-backlog");

  fireEvent.change(backlogTitle(), { target: { value: "Expired" } });

  await waitFor(() => expect(expired).toHaveBeenCalledOnce());
});

it("keeps the board on screen and offers a reload if the recovery reload fails", async () => {
  fetchBoard
    .mockResolvedValueOnce(Response.json(initial))
    .mockRejectedValueOnce(new Error("Connection interrupted"))
    .mockResolvedValueOnce(new Response(null, { status: 500 }))
    .mockResolvedValueOnce(Response.json(initial));
  renderWorkspace();
  await screen.findByTestId("column-col-backlog");

  fireEvent.change(backlogTitle(), { target: { value: "Unsaved" } });

  expect(await screen.findByRole("alert")).toHaveTextContent("Unable to confirm the save.");
  expect(backlogTitle()).toHaveValue("Unsaved");
  await userEvent.click(screen.getByRole("button", { name: "Reload board" }));
  await waitFor(() => expect(backlogTitle()).toHaveValue("Backlog"));
  expect(screen.queryByRole("button", { name: "Reload board" })).not.toBeInTheDocument();
});
