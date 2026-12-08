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
        "kanban-card p-3 pl-4",
        !isEditing && "cursor-grab",
        // The overlay carries the card while it moves, so the original stays behind as a faint placeholder.
        isDragging && "opacity-60 border-dashed border-[var(--column)]! bg-none! bg-transparent! [&>*]:opacity-0"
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
          <h4 className="font-display text-sm font-semibold leading-5 tracking-tight text-[var(--ink)] [overflow-wrap:anywhere]">
            {card.title}
          </h4>
          <p className="mt-1 text-xs leading-5 text-[var(--ink-3)] [overflow-wrap:anywhere]">
            {card.details || "No details yet."}
          </p>
          <div className="-mb-1.5 -mx-1.5 mt-2 flex items-center gap-0.5">
            {/* Keyboard drag handle: Space picks the card up, arrow keys move it, Space drops it. */}
            <button
              type="button"
              ref={setActivatorNodeRef}
              {...attributes}
              className="icon-btn mr-auto cursor-grab"
              aria-label={`Move ${card.title}`}
              title="Move"
            >
              <GripIcon />
            </button>
            <button
              type="button"
              onClick={() => setEditing(card)}
              className="icon-btn hover:!text-[var(--blue-soft)]"
              aria-label={`Edit ${card.title}`}
              title="Edit"
            >
              <PencilIcon />
            </button>
            <button
              type="button"
              onClick={() => onDelete(card.id)}
              className="icon-btn hover:!text-[var(--purple-soft)]"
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
