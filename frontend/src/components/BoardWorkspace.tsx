"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChatSidebar } from "@/components/ChatSidebar";
import { KanbanBoard } from "@/components/KanbanBoard";
import type { BoardData } from "@/lib/kanban";

type Snapshot = { revision: number; board: BoardData };
type BoardUpdate = (board: BoardData) => BoardData;
type SaveQueue = {
  confirmed: Snapshot;
  draft: BoardData;
  running: boolean;
};

class BoardRequestError extends Error {
  constructor(readonly status: number) {
    super(`Board request failed with HTTP ${status}`);
  }
}

async function requestBoard(signal: AbortSignal, snapshot?: Snapshot): Promise<Snapshot> {
  const response = await fetch("/api/board", {
    signal,
    ...(snapshot && {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(snapshot),
    }),
  });
  if (!response.ok) throw new BoardRequestError(response.status);
  return response.json();
}

function isExpiredSession(error: unknown) {
  return error instanceof BoardRequestError && error.status === 401;
}

type BoardWorkspaceProps = {
  onSessionExpired: (unsentMessage?: string) => void;
  renderSessionControls: (saving: boolean) => ReactNode;
  unsentMessage?: string;
};

export function BoardWorkspace({ onSessionExpired, renderSessionControls, unsentMessage = "" }: BoardWorkspaceProps) {
  const [board, setBoard] = useState<BoardData | null>(null);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const queue = useRef<SaveQueue | null>(null);
  const lifetime = useRef<AbortController | null>(null);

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
        if (isExpiredSession(error)) {
          onSessionExpired();
          return;
        }
        setLoadFailed(true);
        setMessage(recoveryMessage
          ? "Unable to confirm the save. Reload the board before making more changes."
          : "Unable to load the board.");
      },
    ), [onSessionExpired]);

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
      if (isExpiredSession(error)) {
        onSessionExpired();
        return;
      }

      // Keep the board on screen while it reloads, so the chat sidebar stays mounted. Edits wait for the reload.
      queue.current = null;
      const conflict = error instanceof BoardRequestError && error.status === 409;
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
    <button type="button" className="font-semibold text-[var(--navy-dark)] underline"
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
      <main className="mx-auto max-w-[1500px] px-6 py-12">
        <div className="flex items-start justify-between gap-4">
          <h1 className="font-display text-4xl font-semibold">Kanban Studio</h1>
          {sessionControls}
        </div>
        {loadFailed ? (
          <div className="mt-4 space-y-3">
            <p role="alert">{message}</p>
            {reloadButton}
          </div>
        ) : <p role="status" className="mt-4">Loading board…</p>}
      </main>
    );
  }

  return (
    <div className="min-[1400px]:grid min-[1400px]:grid-cols-[minmax(0,1fr)_360px]">
      <KanbanBoard
        board={board}
        onChange={changeBoard}
        sessionControls={
          <div className="flex items-center justify-between gap-4">
            <div>
              {saving && <p role="status" className="text-sm">Saving changes…</p>}
              {message && <p role="alert" className="text-sm">{message}</p>}
              {reloadButton}
            </div>
            {sessionControls}
          </div>
        }
      />
      <ChatSidebar
        canSend={!saving}
        initialDraft={unsentMessage}
        onBoardSaved={applySavedBoard}
        onSessionExpired={onSessionExpired}
      />
    </div>
  );
}
