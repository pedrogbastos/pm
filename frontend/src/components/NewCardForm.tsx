import { useState } from "react";
import { CardForm } from "@/components/CardForm";
import { PlusIcon } from "@/components/Icons";

type NewCardFormProps = {
  onAdd: (title: string, details: string) => void;
};

export const NewCardForm = ({ onAdd }: NewCardFormProps) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="mt-2">
      {isOpen ? (
        <div className="kanban-card p-3">
          <CardForm
            submitLabel="Add card"
            onSubmit={(title, details) => {
              onAdd(title, details);
              setIsOpen(false);
            }}
            onCancel={() => setIsOpen(false)}
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="group flex w-full items-center gap-2 rounded-xl border border-transparent px-2 py-2 text-sm font-medium text-[var(--ink-3)] transition hover:border-[color-mix(in_srgb,var(--column)_40%,transparent)] hover:bg-[color-mix(in_srgb,var(--column)_10%,transparent)] hover:text-[var(--ink)]"
        >
          <span className="grid h-5 w-5 place-items-center rounded-md bg-white/5 transition group-hover:bg-[var(--column)] group-hover:text-[var(--bg)] group-hover:shadow-[0_0_12px_var(--column)]">
            <PlusIcon width={14} height={14} />
          </span>
          Add a card
        </button>
      )}
    </div>
  );
};
