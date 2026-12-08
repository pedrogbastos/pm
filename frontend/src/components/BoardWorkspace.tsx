"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChatSidebar } from "@/components/ChatSidebar";
import { KanbanBoard } from "@/components/KanbanBoard";
import { ApiError, api, isUnauthorized } from "@/lib/api";
import type { BoardData, Snapshot } from "@/lib/kanban";

type BoardUpdate = (board: BoardData) => BoardData;
type SaveQueue = {
  confirmed: Snapshot;
  draft: BoardData;
  running: boolean;
};

type BoardWorkspaceProps = {
  boardId: number;
  title: string;
  onSessionExpired: (unsentMessage?: string) => void;
  renderSessionControls: (saving: boolean) => ReactNode;
  unsentMessage?: string;
};

export function BoardWorkspace({
  boardId,
  title,
  onSessionExpired,
  renderSessionControls,
  unsentMessage = "",
}: BoardWorkspaceProps) {
  const [board, setBoard] = useState<BoardData | null>(null);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const queue = useRef<SaveQueue | null>(null);
  const lifetime = useRef<AbortController | null>(null);
  const contentUrl = `/api/boards/${boardId}/content`;
  const requestBoard = useCallback(
    (signal: AbortSignal, snapshot?: Snapshot) =>
      api<Snapshot>(contentUrl, { signal, ...(snapshot && { method: "PUT", body: snapshot }) }),
    [contentUrl],
  );

  // State is set only in the request's callbacks, so starting a load from an effect renders nothing synchronously.
  const loadBoard = useCallback((signal: AbortSignal, recoveryMessage = "") =>
    requestBoard(signal).then(
      (snapshot) => {
        if (signal.aborted) return;
        queue.current = { confirmed: snapshot, draft: snapshot.board, running: false };
        setBoard(snapshot.board);
        setMessage(recoveryMessage);
      },
      (error: unknown) => {
        if (signal.aborted) return;
        if (isUnauthorized(error)) {
          onSessionExpired();
          return;
        }
        setLoadFailed(true);
        setMessage(recoveryMessage
          ? "Unable to confirm the save. Reload the board before making more changes."
          : error instanceof ApiError && error.status === 404
            ? "This board no longer exists."
            : "Unable to load the board.");
      },
    ), [onSessionExpired, requestBoard]);

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    void loadBoard(controller.signal);
    return () => controller.abort();
  }, [attempt, loadBoard]);

  async function savePending(state: SaveQueue, signal: AbortSignal) {
    try {
      while (state.draft !== state.confirmed.board) {
        const draft = state.draft;
        const saved = await requestBoard(signal, { revision: state.confirmed.revision, board: draft });
        if (signal.aborted) return;
        state.confirmed = saved;

        // Keep newer local changes visible and send them with the revision just returned.
        if (state.draft === draft) {
          state.draft = saved.board;
          setBoard(saved.board);
        }
      }
    } catch (error) {
      if (signal.aborted) return;
      if (isUnauthorized(error)) {
        onSessionExpired();
        return;
      }

      // Keep the board on screen while it reloads, so the chat sidebar stays mounted. Edits wait for the reload.
      queue.current = null;
      const conflict = error instanceof ApiError && error.status === 409;
      await loadBoard(signal, conflict
        ? "The board changed before your last edit was saved, for example by the assistant. Your edit was not kept, and the latest board was loaded."
        : "Could not confirm the save. The board was reloaded from the server.");
    } finally {
      state.running = false;
      if (!signal.aborted) setSaving(false);
    }
  }

  function changeBoard(update: BoardUpdate) {
    const state = queue.current;
    const signal = lifetime.current?.signal;
    if (!state || !signal || signal.aborted) return;

    const draft = update(state.draft);
    if (draft === state.draft) return;
    state.draft = draft;
    setBoard(draft);
    if (state.running) return;

    state.running = true;
    setSaving(true);
    setMessage("");
    void savePending(state, signal);
  }

  function applySavedBoard(snapshot: Snapshot) {
    const state = queue.current;
    // A pending user save is based on an older revision. Its 409 reloads the board, chat changes included.
    if (!state || state.running || state.draft !== state.confirmed.board) return;
    // A reply that arrives after that reload is not newer than the loaded board.
    if (snapshot.revision <= state.confirmed.revision) return;
    state.confirmed = snapshot;
    state.draft = snapshot.board;
    setBoard(snapshot.board);
  }

  const sessionControls = renderSessionControls(saving);
  const reloadButton = loadFailed && (
    <button type="button" className="font-semibold text-[var(--yellow-soft)] underline underline-offset-4 transition hover:text-white"
      onClick={() => {
        setMessage("");
        setLoadFailed(false);
        setAttempt((previous) => previous + 1);
      }}
    >
      Reload board
    </button>
  );
  if (!board) {
    return (
      <main className="p-4 sm:px-6">
        <div className="glass flex flex-wrap items-center justify-between gap-4 rounded-2xl px-4 py-3">
          <h1 className="font-display text-xl font-semibold tracking-tight">{title}</h1>
          {sessionControls}
        </div>
        {loadFailed ? (
          <div className="glass mt-4 space-y-3 rounded-2xl p-5">
            <p role="alert">{message}</p>
            {reloadButton}
          </div>
        ) : (
          <>
            <p role="status" className="mt-4 px-1 text-sm text-[var(--ink-3)]">Loading board…</p>
            <div aria-hidden="true" className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {[0, 1, 2, 3, 4].map((column) => (
                <div key={column} className="skeleton h-80 rounded-[1.25rem]" style={{ animationDelay: `${column * 120}ms` }} />
              ))}
            </div>
          </>
        )}
      </main>
    );
  }

  return (
    <div className="min-[1400px]:grid min-[1400px]:grid-cols-[minmax(0,1fr)_340px] min-[1800px]:grid-cols-[minmax(0,1fr)_400px]">
      <KanbanBoard
        title={title}
        board={board}
        onChange={changeBoard}
        sessionControls={
          <div className="flex items-center gap-3">
            {saving && (
              <p role="status" className="flex items-center gap-2 rounded-full border border-[rgba(236,173,10,0.35)] bg-[rgba(236,173,10,0.1)] px-3 py-1 text-xs font-medium text-[var(--yellow-soft)]">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--accent-yellow)] shadow-[0_0_8px_var(--accent-yellow)]" />
                Saving changes…
              </p>
            )}
            {sessionControls}
          </div>
        }
        notice={(message || reloadButton) && (
          <div className="glass flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border-[rgba(236,173,10,0.4)] px-4 py-2.5 text-sm text-[var(--ink)] shadow-[inset_3px_0_0_var(--accent-yellow),0_0_30px_-12px_var(--accent-yellow)] [animation:rise_300ms_var(--ease-out)_both]">
            {message && <p role="alert">{message}</p>}
            {reloadButton}
          </div>
        )}
      />
      <ChatSidebar
        boardId={boardId}
        canSend={!saving}
        initialDraft={unsentMessage}
        onBoardSaved={applySavedBoard}
        onSessionExpired={onSessionExpired}
      />
    </div>
  );
}
