import { useState, type FormEvent } from "react";
import type { Card } from "@/lib/kanban";

type CardFormProps = {
  card?: Card;
  submitLabel: string;
  onSubmit: (title: string, details: string) => void;
  onCancel: () => void;
};

export const CardForm = ({ card, submitLabel, onSubmit, onCancel }: CardFormProps) => {
  const [title, setTitle] = useState(card?.title ?? "");
  const [details, setDetails] = useState(card?.details ?? "");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (trimmedTitle) {
      onSubmit(trimmedTitle, details.trim());
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        aria-label="Card title"
        placeholder="Card title"
        className="ui-field px-2.5 py-1.5 text-sm font-medium"
        required
      />
      <textarea
        value={details}
        onChange={(event) => setDetails(event.target.value)}
        aria-label="Details"
        placeholder="Details"
        rows={3}
        className="ui-field resize-y px-2.5 py-1.5 text-xs leading-5"
      />
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="submit"
          className="btn-primary px-3 py-1.5 text-xs"
        >
          {submitLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg px-3 py-1.5 text-xs font-semibold text-[var(--ink-3)] transition hover:bg-white/5 hover:text-[var(--ink)]"
        >
          Cancel
        </button>
      </div>
    </form>
  );
};
