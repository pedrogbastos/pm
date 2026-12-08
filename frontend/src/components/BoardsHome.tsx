"use client";

import { useState, type CSSProperties, type FormEvent } from "react";
import { BoardIcon, PencilIcon, PlusIcon, TrashIcon } from "@/components/Icons";
import { api, isUnauthorized } from "@/lib/api";
import type { BoardSummary } from "@/lib/kanban";

// The same lifted palette steps as the board columns, so each tile glows on the dark ground.
const tileAccents = ["#209dd7", "#a35cc6", "#ecad0a", "#4f86d8", "#9a9a9a"];
const fieldClass = "ui-field min-w-0 flex-1 px-3.5 py-2.5 text-sm";
const primaryClass = "btn-primary px-4 py-2.5 text-sm";
const quietClass = "rounded-lg px-3 py-2 text-sm font-semibold text-[var(--ink-2)] transition hover:bg-white/5 hover:text-[var(--ink)]";
const iconClass = "icon-btn relative z-10";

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
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-[rgba(236,173,10,0.35)] bg-[rgba(236,173,10,0.1)] px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--yellow-soft)]">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[var(--accent-yellow)] shadow-[0_0_8px_var(--accent-yellow)]" />
            Workspace
          </p>
          <h1 className="font-display text-5xl font-semibold tracking-tight sm:text-6xl">
            <span className="text-gradient">Your boards</span>
          </h1>
          <p className="mt-2 text-sm text-[var(--ink-3)]">
            {boards.length} {boards.length === 1 ? "board" : "boards"}
          </p>
        </div>
        <form onSubmit={create} className="glass flex w-full max-w-md gap-2 rounded-2xl p-2">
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

      {error && <p role="alert" className="text-sm text-[var(--purple-soft)]">{error}</p>}

      {boards.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-[var(--line-strong)] bg-white/[0.02] p-14 text-center text-[var(--ink-3)]">
          No boards yet. Create one to get started.
        </p>
      ) : (
        <ul className="grid items-start gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {boards.map((board, index) => (
            <li
              key={board.id}
              style={{ "--tile": tileAccents[index % tileAccents.length], animationDelay: `${index * 60}ms` } as CSSProperties}
              className="glass group relative flex flex-col gap-3 overflow-hidden rounded-3xl p-5 [animation:rise_480ms_var(--ease-out)_both] transition duration-300 hover:-translate-y-1 hover:border-[color-mix(in_srgb,var(--tile)_55%,transparent)] hover:shadow-[0_30px_60px_-24px_color-mix(in_srgb,var(--tile)_80%,transparent)]"
            >
              {/* A pool of the tile's color behind the content, and a lit top edge. */}
              <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-[var(--tile)] opacity-20 blur-3xl transition duration-500 group-hover:opacity-40" />
              <span aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-0 h-px bg-[linear-gradient(90deg,transparent,var(--tile),transparent)] shadow-[0_0_14px_1px_var(--tile)]" />
              {renaming === board.id ? (
                <form onSubmit={(event) => rename(event, board)} className="relative flex flex-col gap-2">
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
                <div className="flex items-start gap-1">
                  {/* The link covers the whole tile; the icon buttons sit above it. */}
                  <a href={`#/boards/${board.id}`} className="min-w-0 flex-1 rounded-lg after:absolute after:inset-0 after:rounded-3xl after:content-['']">
                    <span aria-hidden="true" className="mb-5 grid h-11 w-11 place-items-center rounded-2xl border border-[color-mix(in_srgb,var(--tile)_45%,transparent)] bg-[color-mix(in_srgb,var(--tile)_16%,transparent)] text-[var(--ink)] shadow-[0_0_24px_-6px_var(--tile)]">
                      <BoardIcon width={20} height={20} />
                    </span>
                    <h2 className="font-display text-xl font-semibold tracking-tight [overflow-wrap:anywhere]">
                      {board.name}
                    </h2>
                    <p className="mt-1 text-sm text-[var(--ink-3)]">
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
                <div role="group" aria-label={`Confirm deleting ${board.name}`} className="relative z-10 space-y-3 rounded-2xl border border-[rgba(201,154,226,0.3)] bg-[rgba(117,57,145,0.18)] p-3.5 text-sm text-[var(--ink-2)] [animation:rise_240ms_var(--ease-out)_both]">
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
