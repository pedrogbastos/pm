"use client";

import { useState, type CSSProperties, type FormEvent } from "react";
import { PencilIcon, PlusIcon, TrashIcon } from "@/components/Icons";
import { api, isUnauthorized } from "@/lib/api";
import type { BoardSummary } from "@/lib/kanban";

const tileAccents = ["#209dd7", "#753991", "#ecad0a", "#032147", "#888888"];
const fieldClass =
  "min-w-0 flex-1 rounded-xl border border-[var(--stroke)] bg-white px-3 py-2 text-sm focus:outline-2 focus:outline-[var(--primary-blue)]";
const primaryClass =
  "flex items-center gap-2 rounded-xl bg-[var(--secondary-purple)] px-4 py-2 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60";
const quietClass =
  "rounded-lg px-3 py-1.5 text-sm font-semibold text-[var(--navy-dark)] transition hover:bg-[var(--surface)]";
const iconClass =
  "grid h-8 w-8 place-items-center rounded-lg text-[var(--gray-text)] transition hover:bg-[var(--surface)] hover:text-[var(--navy-dark)]";

// SQLite stores UTC timestamps as "YYYY-MM-DD HH:MM:SS".
const formatUpdated = (updatedAt: string) =>
  new Date(`${updatedAt.replace(" ", "T")}Z`).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

type BoardsHomeProps = {
  boards: BoardSummary[];
  onChanged: () => Promise<void>;
  onSessionExpired: () => void;
};

export function BoardsHome({ boards, onChanged, onSessionExpired }: BoardsHomeProps) {
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [renaming, setRenaming] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);

  async function run(action: () => Promise<void>, failure: string) {
    setPending(true);
    setError("");
    try {
      await action();
    } catch (caught) {
      if (isUnauthorized(caught)) onSessionExpired();
      else setError(failure);
    } finally {
      setPending(false);
    }
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    return run(async () => {
      const board = await api<BoardSummary>("/api/boards", { method: "POST", body: { name } });
      setName("");
      window.location.hash = `#/boards/${board.id}`;
    }, "Unable to create the board. Try again.");
  }

  function rename(event: FormEvent<HTMLFormElement>, board: BoardSummary) {
    event.preventDefault();
    const newName = String(new FormData(event.currentTarget).get("name"));
    return run(async () => {
      await api(`/api/boards/${board.id}`, { method: "PATCH", body: { name: newName } });
      setRenaming(null);
      await onChanged();
    }, "Unable to rename the board. Try again.");
  }

  function remove(board: BoardSummary) {
    return run(async () => {
      await api(`/api/boards/${board.id}`, { method: "DELETE" });
      setDeleting(null);
      await onChanged();
    }, "Unable to delete the board. Try again.");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold">Your boards</h1>
          <p className="mt-1 text-sm text-[var(--gray-text)]">
            {boards.length} {boards.length === 1 ? "board" : "boards"}
          </p>
        </div>
        <form onSubmit={create} className="flex w-full max-w-md gap-2">
          <label className="flex min-w-0 flex-1">
            <span className="sr-only">New board name</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="New board name"
              maxLength={80}
              required
              className={fieldClass}
            />
          </label>
          <button type="submit" className={primaryClass} disabled={pending || !name.trim()}>
            <PlusIcon />
            Create board
          </button>
        </form>
      </div>

      {error && <p role="alert" className="text-sm text-[var(--secondary-purple)]">{error}</p>}

      {boards.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[var(--stroke)] bg-white/60 p-10 text-center text-[var(--gray-text)]">
          No boards yet. Create one to get started.
        </p>
      ) : (
        <ul className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {boards.map((board, index) => (
            <li
              key={board.id}
              style={{ "--tile": tileAccents[index % tileAccents.length] } as CSSProperties}
              className="flex flex-col gap-3 rounded-2xl border border-[var(--stroke)] border-t-4 border-t-[var(--tile)] bg-white p-4 shadow-[0_1px_2px_rgba(3,33,71,0.06)]"
            >
              {renaming === board.id ? (
                <form onSubmit={(event) => rename(event, board)} className="flex flex-col gap-2">
                  <label>
                    <span className="sr-only">Board name</span>
                    <input name="name" defaultValue={board.name} maxLength={80} required autoFocus className={`${fieldClass} w-full`} />
                  </label>
                  <div className="flex gap-2">
                    <button type="submit" className={primaryClass} disabled={pending}>Save</button>
                    <button type="button" className={quietClass} onClick={() => setRenaming(null)}>Cancel</button>
                  </div>
                </form>
              ) : (
                <div className="flex items-start gap-2">
                  <a href={`#/boards/${board.id}`} className="min-w-0 flex-1 group">
                    <h2 className="font-display text-lg font-semibold [overflow-wrap:anywhere] group-hover:text-[var(--primary-blue)]">
                      {board.name}
                    </h2>
                    <p className="text-sm text-[var(--gray-text)]">
                      {board.cardCount} {board.cardCount === 1 ? "card" : "cards"} · Updated {formatUpdated(board.updatedAt)}
                    </p>
                  </a>
                  <button type="button" aria-label={`Rename ${board.name}`} title="Rename" className={iconClass}
                    onClick={() => { setDeleting(null); setRenaming(board.id); }}>
                    <PencilIcon />
                  </button>
                  <button type="button" aria-label={`Delete ${board.name}`} title="Delete" className={iconClass}
                    onClick={() => { setRenaming(null); setDeleting(board.id); }}>
                    <TrashIcon />
                  </button>
                </div>
              )}
              {deleting === board.id && (
                <div role="group" aria-label={`Confirm deleting ${board.name}`} className="space-y-2 rounded-xl bg-[rgba(117,57,145,0.06)] p-3 text-sm">
                  <p>Delete this board and its {board.cardCount} {board.cardCount === 1 ? "card" : "cards"}? This cannot be undone.</p>
                  <div className="flex gap-2">
                    <button type="button" className={primaryClass} disabled={pending} onClick={() => remove(board)}>
                      Delete board
                    </button>
                    <button type="button" className={quietClass} onClick={() => setDeleting(null)}>Cancel</button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
