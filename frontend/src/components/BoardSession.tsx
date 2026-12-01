"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { BoardWorkspace } from "@/components/BoardWorkspace";

type SessionStatus = "checking" | "unavailable" | "signedOut" | "signedIn";

const fieldClass =
  "w-full rounded-xl border border-[var(--stroke)] px-3 py-2 focus:outline-2 focus:outline-[var(--primary-blue)]";
const actionClass =
  "rounded-xl bg-[var(--secondary-purple)] px-4 py-2 font-semibold text-white disabled:opacity-60";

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
          <div className="self-end text-right">
            <button type="button" className={actionClass} onClick={signOut} disabled={pending || saving}>
              {pending ? "Signing out…" : "Sign out"}
            </button>
            {error && <p role="alert" className="mt-2 text-sm">{error}</p>}
          </div>
        )}
      />
    );
  }

  return (
    <main className="grid min-h-screen place-items-center px-6 py-12">
      <section className="w-full max-w-sm rounded-3xl border border-[var(--stroke)] bg-white p-8 shadow-[var(--shadow)]">
        <h1 className="font-display text-3xl font-semibold">Kanban Studio</h1>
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
            {error && <p role="alert" className="text-sm">{error}</p>}
            <button type="submit" className={actionClass} disabled={pending}>
              {pending ? "Signing in…" : "Sign in"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
