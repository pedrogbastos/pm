"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { BoardWorkspace } from "@/components/BoardWorkspace";
import { BoardIcon, SignOutIcon } from "@/components/Icons";

type SessionStatus = "checking" | "unavailable" | "signedOut" | "signedIn";

const fieldClass =
  "w-full rounded-xl border border-[var(--stroke)] px-3 py-2 focus:outline-2 focus:outline-[var(--primary-blue)]";
const actionClass =
  "w-full rounded-xl bg-[var(--secondary-purple)] px-4 py-2 font-semibold text-white transition hover:brightness-110 disabled:opacity-60";

export function BoardSession() {
  const [status, setStatus] = useState<SessionStatus>("checking");
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  // Signing out unmounts the workspace, so a chat message cut off by an expired session is kept here.
  const [unsentMessage, setUnsentMessage] = useState("");
  const sessionExpired = useCallback((message = "") => {
    setUnsentMessage(message);
    setError("Your session expired. Sign in again.");
    setStatus("signedOut");
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function checkSession() {
      try {
        const response = await fetch("/api/auth/session", { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (response.ok) {
          setStatus("signedIn");
        } else {
          setStatus(response.status === 401 ? "signedOut" : "unavailable");
        }
      } catch {
        if (!controller.signal.aborted) setStatus("unavailable");
      }
    }

    void checkSession();
    return () => controller.abort();
  }, [attempt]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setPending(true);
    setError("");

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: fields.get("username"),
          password: fields.get("password"),
        }),
      });
      if (response.ok) {
        setStatus("signedIn");
      } else {
        setError(
          response.status === 401
            ? "Invalid username or password."
            : "Unable to sign in. Try again."
        );
      }
    } catch {
      setError("Unable to sign in. Try again.");
    } finally {
      setPending(false);
    }
  }

  async function signOut() {
    setPending(true);
    setError("");

    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Sign-out failed");
      setUnsentMessage("");
      setStatus("signedOut");
    } catch {
      setError("Unable to sign out. Try again.");
    } finally {
      setPending(false);
    }
  }

  if (status === "signedIn") {
    return (
      <BoardWorkspace
        onSessionExpired={sessionExpired}
        unsentMessage={unsentMessage}
        renderSessionControls={(saving) => (
          <div className="flex items-center gap-3">
            {error && <p role="alert" className="text-sm text-[var(--accent-yellow)]">{error}</p>}
            <button
              type="button"
              className="flex items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-white/20 disabled:opacity-60"
              onClick={signOut}
              disabled={pending || saving}
            >
              <SignOutIcon />
              {pending ? "Signing out…" : "Sign out"}
            </button>
          </div>
        )}
      />
    );
  }

  return (
    <main className="grid min-h-screen place-items-center px-6 py-12">
      <section className="w-full max-w-sm overflow-hidden rounded-3xl border border-[var(--stroke)] bg-white p-8 shadow-[var(--shadow)] [border-top:6px_solid_transparent] [background:linear-gradient(white,white)_padding-box,linear-gradient(90deg,#ecad0a,#209dd7,#753991)_border-box]">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-[linear-gradient(135deg,#032147,#753991)] text-[var(--accent-yellow)]">
          <BoardIcon width={22} height={22} />
        </span>
        <h1 className="mt-4 font-display text-3xl font-semibold">Kanban Studio</h1>
        <p className="mt-1 text-sm text-[var(--gray-text)]">Sign in to open your board.</p>
        {status === "checking" && <p role="status" className="mt-4">Checking your session…</p>}
        {status === "unavailable" && (
          <div className="mt-4 space-y-4">
            <p role="alert">Unable to check your session.</p>
            <button
              type="button"
              className={actionClass}
              onClick={() => {
                setStatus("checking");
                setAttempt((previous) => previous + 1);
              }}
            >
              Try again
            </button>
          </div>
        )}
        {status === "signedOut" && (
          <form onSubmit={signIn} method="post" className="mt-6 space-y-4">
            <label className="block space-y-1">
              <span className="block text-sm font-medium">Username</span>
              <input name="username" autoComplete="username" className={fieldClass} required />
            </label>
            <label className="block space-y-1">
              <span className="block text-sm font-medium">Password</span>
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                className={fieldClass}
                required
              />
            </label>
            {error && <p role="alert" className="text-sm text-[var(--accent-yellow)]">{error}</p>}
            <button type="submit" className={actionClass} disabled={pending}>
              {pending ? "Signing in…" : "Sign in"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
