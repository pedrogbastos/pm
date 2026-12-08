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

export const headerButtonClass = "btn-ghost px-3 py-1.5 text-sm";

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
      <main className="mx-auto mt-10 max-w-6xl pb-16">
        {loadFailed ? (
          <div className="glass space-y-3 rounded-2xl p-6">
            <p role="alert">Unable to load your boards.</p>
            <button type="button" className="btn-ghost px-4 py-2 text-sm" onClick={refreshBoards}>
              Try again
            </button>
          </div>
        ) : !boards ? (
          <div className="space-y-6">
            <p role="status" className="text-sm text-[var(--ink-3)]">Loading boards…</p>
            <div aria-hidden="true" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((tile) => <div key={tile} className="skeleton h-40 rounded-2xl" />)}
            </div>
          </div>
        ) : route.view === "account" ? (
          <AccountSettings username={username} onSessionExpired={onSessionExpired} onDeleted={onSignedOut} />
        ) : route.view === "board" ? (
          <div className="glass mx-auto max-w-md space-y-3 rounded-3xl p-10 text-center">
            <h1 className="font-display text-3xl font-semibold tracking-tight">Board not found</h1>
            <p className="text-[var(--ink-3)]">It may have been deleted.</p>
            <a href="#/" className="btn-primary mt-2 px-5 py-2.5 text-sm">Back to all boards</a>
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
    <header className="glass relative mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl px-4 py-3">
      <span aria-hidden="true" className="spectrum-line absolute inset-x-6 -bottom-px h-px" />
      <a href="#/" className="group flex items-center gap-3 rounded-xl">
        <span className="brand-mark h-10 w-10 transition duration-300 group-hover:rotate-[-8deg] group-hover:scale-105">
          <BoardIcon width={19} height={19} strokeWidth={2.4} />
        </span>
        <span className="font-display text-xl font-semibold tracking-tight">Kanban Studio</span>
      </a>
      <div className="ml-auto">{children}</div>
    </header>
  );
}
