import { useState } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import clsx from "clsx";
import { CardForm } from "@/components/CardForm";
import { GripIcon, PencilIcon, TrashIcon } from "@/components/Icons";
import type { Card } from "@/lib/kanban";

export type CardChanges = Partial<Pick<Card, "title" | "details">>;

type KanbanCardProps = {
  card: Card;
  onEdit: (cardId: string, changes: CardChanges) => void;
  onDelete: (cardId: string) => void;
};

const iconButtonClass =
  "grid h-7 w-7 place-items-center rounded-lg text-[var(--gray-text)] transition hover:bg-[var(--surface)] focus-visible:outline-2 focus-visible:outline-[var(--primary-blue)]";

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
        "rounded-xl border border-[var(--stroke)] border-l-4 border-l-[var(--column,var(--primary-blue))] bg-white p-3 shadow-[0_1px_3px_rgba(3,33,71,0.08)]",
        "transition-shadow duration-150",
        !isEditing && "cursor-grab hover:shadow-[0_8px_20px_color-mix(in_srgb,var(--column,#209dd7)_25%,transparent)]",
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
          <h4 className="font-display text-sm font-semibold leading-5 text-[var(--navy-dark)] [overflow-wrap:anywhere]">
            {card.title}
          </h4>
          <p className="mt-1 text-xs leading-5 text-[var(--gray-text)] [overflow-wrap:anywhere]">
            {card.details || "No details yet."}
          </p>
          <div className="-mb-1 -mx-1 mt-2 flex items-center gap-0.5">
            {/* Keyboard drag handle: Space picks the card up, arrow keys move it, Space drops it. */}
            <button
              type="button"
              ref={setActivatorNodeRef}
              {...attributes}
              className={clsx(iconButtonClass, "mr-auto cursor-grab hover:text-[var(--navy-dark)]")}
              aria-label={`Move ${card.title}`}
              title="Move"
            >
              <GripIcon />
            </button>
            <button
              type="button"
              onClick={() => setEditing(card)}
              className={clsx(iconButtonClass, "hover:text-[var(--primary-blue)]")}
              aria-label={`Edit ${card.title}`}
              title="Edit"
            >
              <PencilIcon />
            </button>
            <button
              type="button"
              onClick={() => onDelete(card.id)}
              className={clsx(iconButtonClass, "hover:text-[var(--secondary-purple)]")}
              aria-label={`Delete ${card.title}`}
              title="Delete"
            >
              <TrashIcon />
            </button>
          </div>
        </>
      )}
    </article>
  );
};
