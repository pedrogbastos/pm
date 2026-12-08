"use client";

import { useState, type FormEvent } from "react";
import clsx from "clsx";
import { SendIcon, SparkleIcon } from "@/components/Icons";
import type { Snapshot } from "@/lib/kanban";

type ChatMessage = { role: "user" | "assistant"; content: string };

type ChatSidebarProps = {
  boardId: number;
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

export function ChatSidebar({ boardId, canSend, initialDraft, onBoardSaved, onSessionExpired }: ChatSidebarProps) {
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
      const response = await fetch(`/api/boards/${boardId}/chat`, {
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

  const messages = [...history, ...(pending === null ? [] : [{ role: "user" as const, content: pending }])];

  return (
    <aside
      aria-label="AI assistant"
      className="flex flex-col border-t border-[var(--stroke)] bg-white min-[1400px]:sticky min-[1400px]:top-0 min-[1400px]:h-screen min-[1400px]:border-l min-[1400px]:border-t-0"
    >
      <header className="flex items-center gap-3 bg-[linear-gradient(120deg,#753991_0%,#4a3a9a_50%,#209dd7_100%)] px-5 py-4 text-white">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/15 text-[var(--accent-yellow)]">
          <SparkleIcon width={18} height={18} />
        </span>
        <div>
          <h2 className="font-display text-base font-semibold leading-5">Assistant</h2>
          <p className="text-xs text-white/75">Reads and updates your board</p>
        </div>
      </header>

      <div className="flex min-h-40 flex-1 flex-col overflow-y-auto px-5 py-4">
        {messages.length === 0 && (
          <p className="m-auto max-w-60 py-6 text-center text-sm leading-6 text-[var(--gray-text)]">
            Ask about the board, or ask to create, edit, or move cards.
          </p>
        )}
        <ol role="log" aria-label="Conversation" className="space-y-3">
          {messages.map((message, index) => (
            <li
              key={index}
              className={clsx(
                "w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm leading-6 [overflow-wrap:anywhere]",
                message.role === "user"
                  ? "ml-auto rounded-br-md bg-[linear-gradient(135deg,#209dd7,#4a3a9a)] text-white"
                  : "rounded-bl-md bg-[rgba(236,173,10,0.1)] text-[var(--navy-dark)] shadow-[inset_3px_0_0_var(--accent-yellow)]"
              )}
            >
              <span className="sr-only">{message.role === "user" ? "You: " : "Assistant: "}</span>
              {message.content}
            </li>
          ))}
        </ol>
        {pending !== null && (
          <p role="status" className="mt-3 flex w-fit items-center gap-2 rounded-2xl rounded-bl-md bg-[var(--surface)] px-3.5 py-2 text-sm text-[var(--gray-text)]">
            <span aria-hidden="true" className="flex gap-1">
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--secondary-purple)]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--primary-blue)] [animation-delay:150ms]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--accent-yellow)] [animation-delay:300ms]" />
            </span>
            Assistant is thinking…
          </p>
        )}
      </div>

      <form onSubmit={send} className="space-y-2 border-t border-[var(--stroke)] px-5 py-4">
        {error && <p role="alert" className="text-sm text-[var(--secondary-purple)]">{error}</p>}
        <div className="flex items-center gap-2 rounded-xl border border-[var(--stroke)] bg-white p-1 pl-3 transition focus-within:border-[var(--primary-blue)] focus-within:ring-2 focus-within:ring-[rgba(32,157,215,0.2)]">
          <label className="min-w-0 flex-1">
            <span className="sr-only">Message</span>
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Message the assistant"
              className="w-full bg-transparent py-1.5 text-sm outline-none"
            />
          </label>
          <button
            type="submit"
            aria-label="Send"
            title="Send"
            disabled={!canSend || pending !== null || !draft.trim()}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[linear-gradient(135deg,#753991,#209dd7)] text-white transition hover:brightness-110 disabled:opacity-40"
          >
            <SendIcon />
          </button>
        </div>
      </form>
    </aside>
  );
}
