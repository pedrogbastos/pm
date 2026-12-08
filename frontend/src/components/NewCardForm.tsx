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
        <div className="rounded-xl border border-[var(--stroke)] bg-white p-3">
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
          className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-[var(--gray-text)] transition hover:bg-white hover:text-[var(--primary-blue)] focus-visible:outline-2 focus-visible:outline-[var(--primary-blue)]"
        >
          <PlusIcon />
          Add a card
        </button>
      )}
    </div>
  );
};
