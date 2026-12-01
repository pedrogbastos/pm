"use client";

import { useState, type FormEvent } from "react";
import clsx from "clsx";
import type { BoardData } from "@/lib/kanban";

type ChatMessage = { role: "user" | "assistant"; content: string };
type Snapshot = { revision: number; board: BoardData };

type ChatSidebarProps = {
  canSend: boolean;
  initialDraft: string;
  onBoardSaved: (snapshot: Snapshot) => void;
  onSessionExpired: (unsentMessage: string) => void;
};

async function errorMessage(response: Response) {
  try {
    const { detail } = await response.json();
    if (typeof detail === "string") return detail;
  } catch {
    // Fall through to the generic message when the body is not JSON.
  }
  return "The assistant could not answer. Try again.";
}

export function ChatSidebar({ canSend, initialDraft, onBoardSaved, onSessionExpired }: ChatSidebarProps) {
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState(initialDraft);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = draft.trim();
    if (!message || pending !== null || !canSend) return;

    setPending(message);
    setDraft("");
    setError("");
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, history }),
      });
      if (response.status === 401) {
        onSessionExpired(message);
        return;
      }
      if (!response.ok) {
        setError(await errorMessage(response));
        setDraft(message);
        return;
      }
      const { reply, board } = await response.json();
      setHistory((previous) => [
        ...previous,
        { role: "user", content: message },
        { role: "assistant", content: reply },
      ]);
      if (board) onBoardSaved(board);
    } catch {
      setError("Unable to reach the assistant. Try again.");
      setDraft(message);
    } finally {
      setPending(null);
    }
  }

  return (
    <aside
      aria-label="AI assistant"
      className="flex flex-col border-t border-[var(--stroke)] bg-white/90 min-[1400px]:sticky min-[1400px]:top-0 min-[1400px]:h-screen min-[1400px]:border-l min-[1400px]:border-t-0"
    >
      <header className="border-b border-[var(--stroke)] px-6 py-5">
        <h2 className="font-display text-xl font-semibold text-[var(--navy-dark)]">Assistant</h2>
        <p className="mt-1 text-sm text-[var(--gray-text)]">
          Ask about the board, or ask to create, edit, or move cards.
        </p>
      </header>

      <ol role="log" aria-label="Conversation" className="flex-1 space-y-3 overflow-y-auto px-6 py-4">
        {[...history, ...(pending === null ? [] : [{ role: "user" as const, content: pending }])].map(
          (message, index) => (
            <li
              key={index}
              className={clsx(
                "max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-sm",
                message.role === "user"
                  ? "ml-auto bg-[var(--primary-blue)] text-white"
                  : "border-l-4 border-[var(--accent-yellow)] bg-[var(--surface)] text-[var(--navy-dark)]"
              )}
            >
              <span className="sr-only">{message.role === "user" ? "You: " : "Assistant: "}</span>
              {message.content}
            </li>
          )
        )}
      </ol>

      <form onSubmit={send} className="space-y-2 border-t border-[var(--stroke)] px-6 py-4">
        {pending !== null && <p role="status" className="text-sm text-[var(--gray-text)]">Assistant is thinking…</p>}
        {error && <p role="alert" className="text-sm text-[var(--secondary-purple)]">{error}</p>}
        <label className="block">
          <span className="sr-only">Message</span>
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Message the assistant"
            className="w-full rounded-xl border border-[var(--stroke)] px-3 py-2 text-sm focus:outline-2 focus:outline-[var(--primary-blue)]"
          />
        </label>
        <button
          type="submit"
          disabled={!canSend || pending !== null || !draft.trim()}
          className="w-full rounded-xl bg-[var(--secondary-purple)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          Send
        </button>
      </form>
    </aside>
  );
}
