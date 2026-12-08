"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AppShell, headerButtonClass } from "@/components/AppShell";
import { BoardIcon, SignOutIcon } from "@/components/Icons";
import { ApiError, api } from "@/lib/api";

type SessionStatus = "checking" | "unavailable" | "signedOut" | "signedIn";
type Mode = "signIn" | "register";

const fieldClass =
  "w-full rounded-xl border border-[var(--stroke)] px-3 py-2 focus:outline-2 focus:outline-[var(--primary-blue)]";
const actionClass =
  "w-full rounded-xl bg-[var(--secondary-purple)] px-4 py-2 font-semibold text-white transition hover:brightness-110 disabled:opacity-60";

function authError(mode: Mode, error: unknown) {
  if (error instanceof ApiError) {
    if (mode === "signIn" && error.status === 401) return "Invalid username or password.";
    if (mode === "register" && error.status === 409) return error.message;
    if (mode === "register" && error.status === 422) {
      return "Choose a username of 3 to 32 letters, digits, dots, dashes, or underscores, and a password of at least 8 characters.";
    }
  }
  return mode === "signIn" ? "Unable to sign in. Try again." : "Unable to create the account. Try again.";
}

export function BoardSession() {
  const [status, setStatus] = useState<SessionStatus>("checking");
  const [mode, setMode] = useState<Mode>("signIn");
  const [username, setUsername] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  // Signing out unmounts the workspace, so a chat message cut off by an expired session is kept here.
  const [unsentMessage, setUnsentMessage] = useState("");
  const sessionExpired = useCallback((message = "") => {
    setUnsentMessage(message);
    setMode("signIn");
    setError("Your session expired. Sign in again.");
    setStatus("signedOut");
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    api<{ username: string }>("/api/auth/session", { signal: controller.signal }).then(
      (session) => {
        if (controller.signal.aborted) return;
        setUsername(session.username);
        setStatus("signedIn");
      },
      (caught: unknown) => {
        if (controller.signal.aborted) return;
        setStatus(caught instanceof ApiError && caught.status === 401 ? "signedOut" : "unavailable");
      },
    );
    return () => controller.abort();
  }, [attempt]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const credentials = { username: String(fields.get("username")), password: fields.get("password") };
    setPending(true);
    setError("");

    try {
      await api(mode === "signIn" ? "/api/auth/login" : "/api/auth/register", { method: "POST", body: credentials });
      setUsername(credentials.username.trim().toLowerCase());
      setStatus("signedIn");
    } catch (caught) {
      setError(authError(mode, caught));
    } finally {
      setPending(false);
    }
  }

  const signedOut = useCallback(() => {
    // The next account to sign in starts on its board list, not on a board it may not own.
    history.replaceState(null, "", window.location.pathname);
    setUnsentMessage("");
    setError("");
    setMode("signIn");
    setStatus("signedOut");
  }, []);

  async function signOut() {
    setPending(true);
    setError("");

    try {
      await api("/api/auth/logout", { method: "POST" });
      signedOut();
    } catch {
      setError("Unable to sign out. Try again.");
    } finally {
      setPending(false);
    }
  }

  if (status === "signedIn") {
    return (
      <AppShell
        username={username}
        onSessionExpired={sessionExpired}
        onSignedOut={signedOut}
        unsentMessage={unsentMessage}
        renderSessionControls={(saving) => (
          <div className="flex items-center gap-3">
            {error && <p role="alert" className="text-sm text-[var(--accent-yellow)]">{error}</p>}
            <button type="button" className={headerButtonClass} onClick={signOut} disabled={pending || saving}>
              <SignOutIcon />
              {pending ? "Signing out…" : "Sign out"}
            </button>
          </div>
        )}
      />
    );
  }

  const registering = mode === "register";
  return (
    <main className="grid min-h-screen place-items-center px-6 py-12">
      <section className="w-full max-w-sm overflow-hidden rounded-3xl border border-[var(--stroke)] bg-white p-8 shadow-[var(--shadow)] [border-top:6px_solid_transparent] [background:linear-gradient(white,white)_padding-box,linear-gradient(90deg,#ecad0a,#209dd7,#753991)_border-box]">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-[linear-gradient(135deg,#032147,#753991)] text-[var(--accent-yellow)]">
          <BoardIcon width={22} height={22} />
        </span>
        <h1 className="mt-4 font-display text-3xl font-semibold">Kanban Studio</h1>
        <p className="mt-1 text-sm text-[var(--gray-text)]">
          {registering ? "Create an account to start planning." : "Sign in to open your boards."}
        </p>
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
          <>
            <form onSubmit={submit} method="post" className="mt-6 space-y-4">
              <label className="block space-y-1">
                <span className="block text-sm font-medium">Username</span>
                <input name="username" autoComplete="username" className={fieldClass} required
                  {...(registering && { minLength: 3, maxLength: 32, pattern: "[A-Za-z0-9_.\\-]+" })} />
              </label>
              <label className="block space-y-1">
                <span className="block text-sm font-medium">Password</span>
                <input
                  name="password"
                  type="password"
                  autoComplete={registering ? "new-password" : "current-password"}
                  className={fieldClass}
                  required
                  {...(registering && { minLength: 8 })}
                />
              </label>
              {error && <p role="alert" className="text-sm text-[var(--secondary-purple)]">{error}</p>}
              <button type="submit" className={actionClass} disabled={pending}>
                {registering ? (pending ? "Creating account…" : "Create account") : pending ? "Signing in…" : "Sign in"}
              </button>
            </form>
            <p className="mt-4 text-center text-sm text-[var(--gray-text)]">
              {registering ? "Already have an account?" : "New here?"}{" "}
              <button
                type="button"
                className="font-semibold text-[var(--primary-blue)] underline"
                onClick={() => {
                  setError("");
                  setMode(registering ? "signIn" : "register");
                }}
              >
                {registering ? "Sign in" : "Create an account"}
              </button>
            </p>
          </>
        )}
      </section>
    </main>
  );
}
