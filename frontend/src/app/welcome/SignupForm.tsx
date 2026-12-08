"use client";

// "/" loads with a full navigation so the new session cookie is read and this page's stylesheet is left behind.
/* eslint-disable @next/next/no-html-link-for-pages, @next/next/no-location-assign-relative-destination */

import { type FormEvent, useState } from "react";
import { api, ApiError } from "@/lib/api";

function registerError(error: unknown) {
  if (error instanceof ApiError && error.status === 409) return error.message;
  if (error instanceof ApiError && error.status === 422) {
    return "Use 3 to 32 letters, digits, dots, dashes or underscores, and a password of at least 8 characters.";
  }
  return "The account was not created. Try again in a minute.";
}

export function SignupForm() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      await api("/api/auth/register", {
        method: "POST",
        body: { username: form.get("username"), password: form.get("password") },
      });
      window.location.assign("/");
    } catch (caught) {
      setError(registerError(caught));
      setPending(false);
    }
  }

  return (
    <form id="signup" className="signup" onSubmit={submit} aria-labelledby="signup-title">
      <div className="signup__top">
        <h2 id="signup-title" className="signup__title">
          Create an account
        </h2>
        <p className="signup__sub">A username and a password. No email needed.</p>
      </div>
      <div className="field">
        <label htmlFor="signup-username">Username</label>
        <input id="signup-username" name="username" autoComplete="username" required minLength={3} maxLength={32}
          pattern="[A-Za-z0-9_.\-]+" aria-describedby="signup-username-help" />
        <p className="field__help" id="signup-username-help">
          3 to 32 letters, digits, dots, dashes or underscores
        </p>
      </div>
      <div className="field">
        <label htmlFor="signup-password">Password</label>
        <input id="signup-password" name="password" type="password" autoComplete="new-password" required minLength={8}
          aria-describedby="signup-password-help" />
        <p className="field__help" id="signup-password-help">
          At least 8 characters
        </p>
      </div>
      <button className="btn btn--action" type="submit" disabled={pending} aria-busy={pending}>
        {pending ? "Creating account…" : "Create account"}
      </button>
      <p className="signup__error" role="alert">
        {error}
      </p>
      <p className="signup__note">
        Your first board is ready when it opens. Have an account? <a href="/">Sign in</a>
      </p>
    </form>
  );
}
