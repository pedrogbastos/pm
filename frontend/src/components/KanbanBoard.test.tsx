import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KanbanBoard } from "@/components/KanbanBoard";
import type { BoardData } from "@/lib/kanban";
import seed from "../../../backend/seed-board.json";

function TestBoard() {
  const [board, setBoard] = useState<BoardData>(seed);
  return <KanbanBoard title="Test board" board={board} onChange={setBoard} />;
}

const getFirstColumn = () => screen.getAllByTestId(/column-/i)[0];

describe("KanbanBoard", () => {
  it("renders five columns", () => {
    render(<TestBoard />);
    expect(screen.getAllByTestId(/column-/i)).toHaveLength(5);
  });

  it("renames a column", async () => {
    render(<TestBoard />);
    const column = getFirstColumn();
    const input = within(column).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.type(input, "New Name");
    expect(input).toHaveValue("New Name");
  });

  it("adds and removes a card", async () => {
    render(<TestBoard />);
    const column = getFirstColumn();
    const addButton = within(column).getByRole("button", {
      name: /add a card/i,
    });
    await userEvent.click(addButton);

    const titleInput = within(column).getByPlaceholderText(/card title/i);
    await userEvent.type(titleInput, "New card");
    const detailsInput = within(column).getByPlaceholderText(/details/i);
    await userEvent.type(detailsInput, "Notes");

    await userEvent.click(within(column).getByRole("button", { name: /add card/i }));

    expect(within(column).getByText("New card")).toBeInTheDocument();

    const deleteButton = within(column).getByRole("button", {
      name: /delete new card/i,
    });
    await userEvent.click(deleteButton);

    expect(within(column).queryByText("New card")).not.toBeInTheDocument();
  });

  it("shows a placeholder for a card without details but keeps them empty", async () => {
    render(<TestBoard />);
    const column = getFirstColumn();
    await userEvent.click(within(column).getByRole("button", { name: /add a card/i }));
    await userEvent.type(within(column).getByPlaceholderText(/card title/i), "Bare card");
    await userEvent.click(within(column).getByRole("button", { name: /add card/i }));

    expect(within(column).getByText("No details yet.")).toBeVisible();
    await userEvent.click(within(column).getByRole("button", { name: "Edit Bare card" }));
    expect(within(column).getByRole("textbox", { name: "Details" })).toHaveValue("");
  });

  it("saves changes to a card title and details", async () => {
    render(<TestBoard />);
    const user = userEvent.setup();
    const card = within(screen.getByTestId("card-card-1"));

    await user.click(card.getByRole("button", { name: /edit align roadmap themes/i }));
    const title = card.getByRole("textbox", { name: "Card title" });
    const details = card.getByRole("textbox", { name: "Details" });
    expect(title).toHaveValue("Align roadmap themes");
    expect(details).toHaveValue("Draft quarterly themes with impact statements and metrics.");

    await user.clear(title);
    await user.type(title, "   ");
    await user.click(card.getByRole("button", { name: "Save changes" }));
    expect(title).toBeInTheDocument();

    await user.clear(title);
    await user.type(title, "Updated roadmap");
    await user.clear(details);
    await user.type(details, "Review with the team.");
    await user.click(card.getByRole("button", { name: "Save changes" }));

    expect(card.getByRole("heading", { name: "Updated roadmap" })).toBeVisible();
    expect(card.getByText("Review with the team.")).toBeVisible();
  });
});
