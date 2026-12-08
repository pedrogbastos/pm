"use client";

import { useState, type FormEvent } from "react";
import { ApiError, api, isUnauthorized } from "@/lib/api";

const fieldClass =
  "w-full rounded-xl border border-[var(--stroke)] bg-white px-3 py-2 focus:outline-2 focus:outline-[var(--primary-blue)]";
const buttonClass =
  "rounded-xl px-4 py-2 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60";
const sectionClass = "space-y-4 rounded-2xl border border-[var(--stroke)] bg-white p-6 shadow-[0_1px_2px_rgba(3,33,71,0.06)]";

type Status = { kind: "error" | "success"; text: string } | null;

function Field({ label, name, autoComplete }: { label: string; name: string; autoComplete: string }) {
  return (
    <label className="block space-y-1">
      <span className="block text-sm font-medium">{label}</span>
      <input name={name} type="password" autoComplete={autoComplete} required className={fieldClass} />
    </label>
  );
}

function StatusMessage({ status }: { status: Status }) {
  if (!status) return null;
  return status.kind === "error" ? (
    <p role="alert" className="text-sm text-[var(--secondary-purple)]">{status.text}</p>
  ) : (
    <p role="status" className="text-sm text-[var(--primary-blue)]">{status.text}</p>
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
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold">Account</h1>
        <p className="mt-1 text-sm text-[var(--gray-text)]">Signed in as {username}</p>
      </div>

      <section aria-labelledby="password-heading" className={sectionClass}>
        <h2 id="password-heading" className="font-display text-lg font-semibold">Change password</h2>
        <form onSubmit={changePassword} className="space-y-4">
          <Field label="Current password" name="currentPassword" autoComplete="current-password" />
          <label className="block space-y-1">
            <span className="block text-sm font-medium">New password</span>
            <input name="newPassword" type="password" autoComplete="new-password" minLength={8} required
              aria-describedby="new-password-hint" className={fieldClass} />
          </label>
          <p id="new-password-hint" className="-mt-3 text-xs text-[var(--gray-text)]">At least 8 characters.</p>
          <Field label="Confirm new password" name="confirmPassword" autoComplete="new-password" />
          <StatusMessage status={passwordStatus} />
          <button type="submit" className={`${buttonClass} bg-[var(--secondary-purple)]`} disabled={pending}>
            Change password
          </button>
        </form>
      </section>

      <section aria-labelledby="delete-heading" className={`${sectionClass} border-[rgba(117,57,145,0.3)]`}>
        <h2 id="delete-heading" className="font-display text-lg font-semibold">Delete account</h2>
        <p className="text-sm text-[var(--gray-text)]">This deletes your account and all of your boards. It cannot be undone.</p>
        <form onSubmit={deleteAccount} className="space-y-4">
          <Field label="Password" name="password" autoComplete="current-password" />
          <StatusMessage status={deleteStatus} />
          <button type="submit" className={`${buttonClass} bg-[var(--navy-dark)]`} disabled={pending}>
            Delete account
          </button>
        </form>
      </section>
    </div>
  );
}
