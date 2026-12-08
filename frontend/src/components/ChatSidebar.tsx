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
      className="relative flex flex-col overflow-hidden border-t border-[var(--line)] bg-[linear-gradient(180deg,rgba(10,20,44,0.78),rgba(4,12,30,0.9))] backdrop-blur-2xl min-[1400px]:sticky min-[1400px]:top-0 min-[1400px]:h-screen min-[1400px]:border-l min-[1400px]:border-t-0"
    >
      {/* Light spilling down from the header. */}
      <span aria-hidden="true" className="pointer-events-none absolute -top-32 left-1/2 h-64 w-[130%] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(117,57,145,0.55),rgba(32,157,215,0.2),transparent)] blur-2xl" />
      <header className="relative flex items-center gap-3 border-b border-[var(--line)] px-5 py-4">
        <span className="orb grid h-10 w-10 shrink-0 place-items-center rounded-xl p-px">
          <span className="grid h-full w-full place-items-center rounded-[11px] bg-[rgba(4,12,30,0.75)] text-[var(--yellow-soft)]">
            <SparkleIcon width={18} height={18} />
          </span>
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-base font-semibold leading-5 tracking-tight">Assistant</h2>
          <p className="text-xs text-[var(--ink-3)]">Reads and updates your board</p>
        </div>
      </header>

      <div className="relative flex min-h-40 flex-1 flex-col overflow-y-auto px-5 py-5">
        {messages.length === 0 && (
          <div className="m-auto flex max-w-64 flex-col items-center gap-5 py-8 text-center">
            <span aria-hidden="true" className="relative grid h-20 w-20 place-items-center">
              <span className="orb absolute inset-0 rounded-full opacity-60 blur-xl" />
              <span className="orb absolute inset-2 rounded-full" />
              <span className="absolute inset-[11px] grid place-items-center rounded-full bg-[var(--bg)] text-[var(--yellow-soft)]">
                <SparkleIcon width={24} height={24} />
              </span>
            </span>
            <p className="text-sm leading-6 text-[var(--ink-2)]">
              Ask about the board, or ask to create, edit, or move cards.
            </p>
          </div>
        )}
        <ol role="log" aria-label="Conversation" className="space-y-3">
          {messages.map((message, index) => (
            <li
              key={index}
              className={clsx(
                "w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-6 [animation:rise_280ms_var(--ease-out)_both] [overflow-wrap:anywhere]",
                message.role === "user"
                  ? "ml-auto rounded-br-md bg-[linear-gradient(135deg,#8a44ab,#753991_45%,#245fa6)] text-white shadow-[0_10px_28px_-12px_rgba(140,70,190,0.9)]"
                  : "rounded-bl-md border border-[rgba(236,173,10,0.22)] bg-[rgba(236,173,10,0.07)] text-[var(--ink)] shadow-[inset_3px_0_0_var(--accent-yellow)]"
              )}
            >
              <span className="sr-only">{message.role === "user" ? "You: " : "Assistant: "}</span>
              {message.content}
            </li>
          ))}
        </ol>
        {pending !== null && (
          <p role="status" className="mt-3 flex w-fit items-center gap-2.5 rounded-2xl rounded-bl-md border border-[var(--line)] bg-white/[0.04] px-3.5 py-2.5 text-sm text-[var(--ink-2)] [animation:rise_280ms_var(--ease-out)_both]">
            <span aria-hidden="true" className="flex gap-1">
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--purple-soft)] shadow-[0_0_8px_var(--purple-soft)]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--primary-blue)] shadow-[0_0_8px_var(--primary-blue)] [animation-delay:150ms]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--accent-yellow)] shadow-[0_0_8px_var(--accent-yellow)] [animation-delay:300ms]" />
            </span>
            Assistant is thinking…
          </p>
        )}
      </div>

      <form onSubmit={send} className="relative space-y-2 border-t border-[var(--line)] px-5 py-4">
        {error && (
          <p role="alert" className="rounded-xl border border-[rgba(201,154,226,0.35)] bg-[rgba(117,57,145,0.18)] px-3 py-2 text-sm text-[var(--purple-soft)]">
            {error}
          </p>
        )}
        <div className="flex items-center gap-2 rounded-2xl border border-[var(--line-strong)] bg-[rgba(2,10,26,0.6)] p-1.5 pl-4 transition focus-within:border-[var(--blue-soft)] focus-within:shadow-[0_0_0_4px_rgba(32,157,215,0.2),0_0_30px_-6px_rgba(32,157,215,0.6)]">
          <label className="min-w-0 flex-1">
            <span className="sr-only">Message</span>
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Message the assistant"
              className="w-full bg-transparent py-1.5 text-sm text-[var(--ink)] outline-none placeholder:text-[var(--ink-3)]"
            />
          </label>
          <button
            type="submit"
            aria-label="Send"
            title="Send"
            disabled={!canSend || pending !== null || !draft.trim()}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[linear-gradient(135deg,#8a44ab,#753991_50%,#209dd7)] text-white shadow-[0_6px_20px_-6px_rgba(140,70,190,0.9)] transition hover:scale-105 hover:brightness-110 active:scale-95 disabled:scale-100 disabled:opacity-35 disabled:shadow-none"
          >
            <SendIcon />
          </button>
        </div>
      </form>
    </aside>
  );
}
