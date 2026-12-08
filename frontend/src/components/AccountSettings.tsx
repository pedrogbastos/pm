"use client";

import { useState, type FormEvent } from "react";
import { ApiError, api, isUnauthorized } from "@/lib/api";

const fieldClass = "ui-field px-3.5 py-2.5";
const sectionClass = "glass relative space-y-5 overflow-hidden rounded-3xl p-6 sm:p-8 [animation:rise_480ms_var(--ease-out)_both]";

type Status = { kind: "error" | "success"; text: string } | null;

function Field({ label, name, autoComplete }: { label: string; name: string; autoComplete: string }) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-sm font-semibold text-[var(--ink-2)]">{label}</span>
      <input name={name} type="password" autoComplete={autoComplete} required className={fieldClass} />
    </label>
  );
}

function StatusMessage({ status }: { status: Status }) {
  if (!status) return null;
  return status.kind === "error" ? (
    <p role="alert" className="rounded-xl border border-[rgba(201,154,226,0.35)] bg-[rgba(117,57,145,0.18)] px-3 py-2 text-sm text-[var(--purple-soft)]">{status.text}</p>
  ) : (
    <p role="status" className="rounded-xl border border-[rgba(108,198,240,0.35)] bg-[rgba(32,157,215,0.14)] px-3 py-2 text-sm text-[var(--blue-soft)]">{status.text}</p>
  );
}

type AccountSettingsProps = {
  username: string;
  onSessionExpired: () => void;
  onDeleted: () => void;
};

export function AccountSettings({ username, onSessionExpired, onDeleted }: AccountSettingsProps) {
  const [passwordStatus, setPasswordStatus] = useState<Status>(null);
  const [deleteStatus, setDeleteStatus] = useState<Status>(null);
  const [pending, setPending] = useState(false);

  async function submit(request: () => Promise<void>, setStatus: (status: Status) => void, failure: string) {
    setPending(true);
    setStatus(null);
    try {
      await request();
    } catch (error) {
      if (isUnauthorized(error)) onSessionExpired();
      // 403 carries a message about the password, which is safe and useful to show.
      else setStatus({ kind: "error", text: error instanceof ApiError && error.status === 403 ? error.message : failure });
    } finally {
      setPending(false);
    }
  }

  function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const newPassword = String(fields.get("newPassword"));
    if (newPassword !== fields.get("confirmPassword")) {
      setPasswordStatus({ kind: "error", text: "The new passwords do not match." });
      return;
    }
    return submit(async () => {
      await api("/api/account/password", {
        method: "PUT",
        body: { currentPassword: fields.get("currentPassword"), newPassword },
      });
      form.reset();
      setPasswordStatus({ kind: "success", text: "Password changed. Other browsers were signed out." });
    }, setPasswordStatus, "Unable to change the password. Try again.");
  }

  function deleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    return submit(async () => {
      await api("/api/account/delete", { method: "POST", body: { password: fields.get("password") } });
      onDeleted();
    }, setDeleteStatus, "Unable to delete the account. Try again.");
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="flex items-center gap-5">
        <span aria-hidden="true" className="orb grid h-16 w-16 shrink-0 place-items-center rounded-full p-[2px]">
          <span className="grid h-full w-full place-items-center rounded-full bg-[var(--bg)] font-display text-2xl font-semibold uppercase text-[var(--ink)]">
            {username.slice(0, 1)}
          </span>
        </span>
        <div>
          <h1 className="font-display text-5xl font-semibold tracking-tight">
            <span className="text-gradient">Account</span>
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-3)]">Signed in as {username}</p>
        </div>
      </div>

      <section aria-labelledby="password-heading" className={sectionClass}>
        <h2 id="password-heading" className="font-display text-xl font-semibold tracking-tight">Change password</h2>
        <form onSubmit={changePassword} className="space-y-4">
          <Field label="Current password" name="currentPassword" autoComplete="current-password" />
          <label className="block space-y-1">
            <span className="block text-sm font-medium">New password</span>
            <input name="newPassword" type="password" autoComplete="new-password" minLength={8} required
              aria-describedby="new-password-hint" className={fieldClass} />
          </label>
          <p id="new-password-hint" className="-mt-3 text-xs text-[var(--ink-3)]">At least 8 characters.</p>
          <Field label="Confirm new password" name="confirmPassword" autoComplete="new-password" />
          <StatusMessage status={passwordStatus} />
          <button type="submit" className="btn-primary px-5 py-2.5 text-sm" disabled={pending}>
            Change password
          </button>
        </form>
      </section>

      <section aria-labelledby="delete-heading" className={`${sectionClass} border-[rgba(201,154,226,0.28)] [animation-delay:80ms]`}>
        <span aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-[var(--secondary-purple)] opacity-30 blur-3xl" />
        <h2 id="delete-heading" className="font-display text-xl font-semibold tracking-tight">Delete account</h2>
        <p className="text-sm text-[var(--ink-3)]">This deletes your account and all of your boards. It cannot be undone.</p>
        <form onSubmit={deleteAccount} className="space-y-4">
          <Field label="Password" name="password" autoComplete="current-password" />
          <StatusMessage status={deleteStatus} />
          <button type="submit" className="btn-ghost border-[rgba(201,154,226,0.45)] px-5 py-2.5 text-sm text-[var(--purple-soft)] hover:bg-[rgba(117,57,145,0.3)]" disabled={pending}>
            Delete account
          </button>
        </form>
      </section>
    </div>
  );
}
