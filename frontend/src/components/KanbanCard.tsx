import { useState } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import clsx from "clsx";
import { CardForm } from "@/components/CardForm";
import type { Card } from "@/lib/kanban";

export type CardChanges = Partial<Pick<Card, "title" | "details">>;

type KanbanCardProps = {
  card: Card;
  onEdit: (cardId: string, changes: CardChanges) => void;
  onDelete: (cardId: string) => void;
};

export const KanbanCard = ({ card, onEdit, onDelete }: KanbanCardProps) => {
  // The card as it was when the form opened, so saving sends only what the user changed.
  const [editing, setEditing] = useState<Card | null>(null);
  const isEditing = editing !== null;
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: card.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <article
      ref={setNodeRef}
      style={style}
      className={clsx(
        "rounded-2xl border border-transparent bg-white px-4 py-4 shadow-[0_12px_24px_rgba(3,33,71,0.08)]",
        "transition-all duration-150",
        isDragging && "opacity-60 shadow-[0_18px_32px_rgba(3,33,71,0.16)]"
      )}
      {...(isEditing ? undefined : listeners)}
      data-testid={`card-${card.id}`}
    >
      {editing ? (
        <CardForm
          card={editing}
          submitLabel="Save changes"
          onSubmit={(title, details) => {
            onEdit(card.id, {
              ...(title !== editing.title && { title }),
              ...(details !== editing.details && { details }),
            });
            setEditing(null);
          }}
          onCancel={() => setEditing(null)}
        />
      ) : (
        <>
          <h4 className="font-display text-base font-semibold text-[var(--navy-dark)]">
            {card.title}
          </h4>
          <p className="mt-2 text-sm leading-6 text-[var(--gray-text)]">
            {card.details || "No details yet."}
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-end gap-1">
            {/* Keyboard drag handle: Space picks the card up, arrow keys move it, Space drops it. */}
            <button
              type="button"
              ref={setActivatorNodeRef}
              {...attributes}
              className="mr-auto rounded-full border border-transparent px-2 py-1 text-xs font-semibold text-[var(--gray-text)] transition hover:border-[var(--stroke)] hover:text-[var(--navy-dark)]"
              aria-label={`Move ${card.title}`}
            >
              Move
            </button>
            <button
              type="button"
              onClick={() => setEditing(card)}
              className="rounded-full border border-transparent px-2 py-1 text-xs font-semibold text-[var(--primary-blue)] transition hover:border-[var(--stroke)]"
              aria-label={`Edit ${card.title}`}
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => onDelete(card.id)}
              className="rounded-full border border-transparent px-2 py-1 text-xs font-semibold text-[var(--gray-text)] transition hover:border-[var(--stroke)] hover:text-[var(--navy-dark)]"
              aria-label={`Delete ${card.title}`}
            >
              Remove
            </button>
          </div>
        </>
      )}
    </article>
  );
};
