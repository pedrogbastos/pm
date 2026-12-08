"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AppShell, headerButtonClass } from "@/components/AppShell";
import { BoardIcon, SignOutIcon } from "@/components/Icons";
import { ApiError, api } from "@/lib/api";

type SessionStatus = "checking" | "unavailable" | "signedOut" | "signedIn";
type Mode = "signIn" | "register";

const fieldClass = "ui-field px-3.5 py-2.5";
const actionClass = "btn-primary w-full px-4 py-3";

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
            {error && <p role="alert" className="text-sm text-[var(--yellow-soft)]">{error}</p>}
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
    <main className="relative grid min-h-screen place-items-center overflow-hidden px-6 py-12">
      {/* Two large blurred lights sit behind the card. */}
      <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 h-[34rem] w-[34rem] -translate-x-[70%] -translate-y-[60%] rounded-full bg-[var(--secondary-purple)] opacity-40 blur-[120px]" />
      <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 h-[26rem] w-[26rem] -translate-x-[10%] -translate-y-[20%] rounded-full bg-[var(--primary-blue)] opacity-25 blur-[120px]" />
      <section className="glass halo w-full max-w-sm rounded-3xl p-8 [animation:rise_600ms_var(--ease-out)_both] sm:p-10">
        <span className="brand-mark h-14 w-14 rounded-2xl">
          <BoardIcon width={26} height={26} strokeWidth={2.2} />
        </span>
        <h1 className="text-gradient mt-6 w-fit font-display text-4xl font-semibold tracking-tight">Kanban Studio</h1>
        <p className="mt-2 text-sm text-[var(--ink-2)]">
          {registering ? "Create an account to start planning." : "Sign in to open your boards."}
        </p>
        {status === "checking" && (
          <p role="status" className="mt-6 flex items-center gap-3 text-sm text-[var(--ink-2)]">
            <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/15 border-t-[var(--yellow-soft)]" />
            Checking your session…
          </p>
        )}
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
            <form onSubmit={submit} method="post" className="mt-8 space-y-5">
              <label className="block space-y-1.5">
                <span className="block text-sm font-semibold text-[var(--ink-2)]">Username</span>
                <input name="username" autoComplete="username" className={fieldClass} required
                  {...(registering && { minLength: 3, maxLength: 32, pattern: "[A-Za-z0-9_.\\-]+" })} />
              </label>
              <label className="block space-y-1.5">
                <span className="block text-sm font-semibold text-[var(--ink-2)]">Password</span>
                <input
                  name="password"
                  type="password"
                  autoComplete={registering ? "new-password" : "current-password"}
                  className={fieldClass}
                  required
                  {...(registering && { minLength: 8 })}
                />
              </label>
              {error && (
                <p role="alert" className="rounded-xl border border-[rgba(201,154,226,0.35)] bg-[rgba(117,57,145,0.18)] px-3 py-2 text-sm text-[var(--purple-soft)]">
                  {error}
                </p>
              )}
              <button type="submit" className={actionClass} disabled={pending}>
                {registering ? (pending ? "Creating account…" : "Create account") : pending ? "Signing in…" : "Sign in"}
              </button>
            </form>
            <p className="mt-6 text-center text-sm text-[var(--ink-3)]">
              {registering ? "Already have an account?" : "New here?"}{" "}
              <button
                type="button"
                className="font-semibold text-[var(--blue-soft)] underline decoration-[rgba(108,198,240,0.4)] underline-offset-4 transition hover:text-white hover:decoration-white"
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
