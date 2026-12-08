"use client";

import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { AccountSettings } from "@/components/AccountSettings";
import { BoardWorkspace } from "@/components/BoardWorkspace";
import { BoardsHome } from "@/components/BoardsHome";
import { BoardIcon, GridIcon, UserIcon } from "@/components/Icons";
import { api, isUnauthorized } from "@/lib/api";
import type { BoardSummary } from "@/lib/kanban";

// The static export has no server routes, so the view lives in the URL hash: #/boards/3 or #/account.
type Route = { view: "boards" } | { view: "board"; id: number } | { view: "account" };

function parseRoute(hash: string): Route {
  const board = /^#\/boards\/(\d+)$/.exec(hash);
  if (board) return { view: "board", id: Number(board[1]) };
  return hash === "#/account" ? { view: "account" } : { view: "boards" };
}

function subscribe(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

const useHash = () => useSyncExternalStore(subscribe, () => window.location.hash, () => "");

export const headerButtonClass =
  "flex items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-white/20 disabled:opacity-60 aria-[current=page]:bg-white/25";

type AppShellProps = {
  username: string;
  onSessionExpired: (unsentMessage?: string) => void;
  onSignedOut: () => void;
  renderSessionControls: (saving: boolean) => ReactNode;
  unsentMessage?: string;
};

export function AppShell({ username, onSessionExpired, onSignedOut, renderSessionControls, unsentMessage }: AppShellProps) {
  const hash = useHash();
  const route = parseRoute(hash);
  const [boards, setBoards] = useState<BoardSummary[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  // State is set only in the request's callbacks, so starting a load from an effect renders nothing synchronously.
  const refreshBoards = useCallback(() =>
    api<BoardSummary[]>("/api/boards").then(
      (list) => {
        setBoards(list);
        setLoadFailed(false);
      },
      (error: unknown) => {
        if (isUnauthorized(error)) onSessionExpired();
        else setLoadFailed(true);
      },
    ), [onSessionExpired]);

  // Reload on every navigation so names and card counts reflect changes made on a board.
  useEffect(() => {
    void refreshBoards();
  }, [hash, refreshBoards]);

  const navigation = (saving: boolean) => (
    <div className="flex flex-wrap items-center gap-2">
      <nav aria-label="Main" className="flex items-center gap-2">
        <a href="#/" className={headerButtonClass} aria-current={route.view === "boards" ? "page" : undefined}>
          <GridIcon />
          All boards
        </a>
        <a href="#/account" className={headerButtonClass} aria-current={route.view === "account" ? "page" : undefined}>
          <UserIcon />
          {username}
        </a>
      </nav>
      {renderSessionControls(saving)}
    </div>
  );

  if (route.view === "board" && boards) {
    const board = boards.find((candidate) => candidate.id === route.id);
    if (board) {
      return (
        <BoardWorkspace
          key={board.id}
          boardId={board.id}
          title={board.name}
          onSessionExpired={onSessionExpired}
          renderSessionControls={navigation}
          unsentMessage={unsentMessage}
        />
      );
    }
  }

  return (
    <div className="min-h-screen p-4 sm:px-6">
      <AppHeader>{navigation(false)}</AppHeader>
      <main className="mx-auto mt-6 max-w-5xl">
        {loadFailed ? (
          <div className="space-y-3">
            <p role="alert">Unable to load your boards.</p>
            <button type="button" className="font-semibold text-[var(--navy-dark)] underline" onClick={refreshBoards}>
              Try again
            </button>
          </div>
        ) : !boards ? (
          <p role="status" className="text-sm text-[var(--gray-text)]">Loading boards…</p>
        ) : route.view === "account" ? (
          <AccountSettings username={username} onSessionExpired={onSessionExpired} onDeleted={onSignedOut} />
        ) : route.view === "board" ? (
          <div className="space-y-3">
            <h1 className="font-display text-2xl font-semibold">Board not found</h1>
            <p className="text-[var(--gray-text)]">It may have been deleted.</p>
            <a href="#/" className="font-semibold text-[var(--primary-blue)] underline">Back to all boards</a>
          </div>
        ) : (
          <BoardsHome boards={boards} onChanged={refreshBoards} onSessionExpired={onSessionExpired} />
        )}
      </main>
    </div>
  );
}

export function AppHeader({ children }: { children: ReactNode }) {
  return (
    <header className="relative flex flex-wrap items-center gap-x-6 gap-y-3 overflow-hidden rounded-2xl bg-[linear-gradient(110deg,#032147_0%,#0b3a6e_55%,#3b2a6b_100%)] px-4 py-3 text-white shadow-[0_10px_30px_rgba(3,33,71,0.25)]">
      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[3px] bg-[linear-gradient(90deg,#ecad0a,#209dd7,#753991)]" />
      <a href="#/" className="flex items-center gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--accent-yellow)] text-[var(--navy-dark)] shadow-[0_4px_12px_rgba(236,173,10,0.4)]">
          <BoardIcon width={18} height={18} />
        </span>
        <span className="font-display text-xl font-semibold">Kanban Studio</span>
      </a>
      <div className="ml-auto">{children}</div>
    </header>
  );
}
