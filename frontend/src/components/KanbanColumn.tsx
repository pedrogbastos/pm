import type { CSSProperties } from "react";
import clsx from "clsx";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { Card, Column } from "@/lib/kanban";
import { KanbanCard, type CardChanges } from "@/components/KanbanCard";
import { NewCardForm } from "@/components/NewCardForm";

type KanbanColumnProps = {
  column: Column;
  cards: Card[];
  onRename: (columnId: string, title: string) => void;
  onAddCard: (columnId: string, title: string, details: string) => void;
  onEditCard: (cardId: string, changes: CardChanges) => void;
  onDeleteCard: (columnId: string, cardId: string) => void;
  style?: CSSProperties;
};

export const KanbanColumn = ({
  column,
  cards,
  onRename,
  onAddCard,
  onEditCard,
  onDeleteCard,
  style,
}: KanbanColumnProps) => {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });

  return (
    <section
      ref={setNodeRef}
      style={style}
      className={clsx(
        "flex min-w-0 flex-col rounded-2xl border border-[color-mix(in_srgb,var(--column)_18%,transparent)] border-t-4 border-t-[var(--column)] bg-[color-mix(in_srgb,var(--column)_9%,#f7f8fb)] p-2.5 transition sm:min-h-64",
        isOver && "bg-[color-mix(in_srgb,var(--column)_18%,#f7f8fb)] ring-2 ring-[var(--column)]"
      )}
      data-testid={`column-${column.id}`}
    >
      <div className="flex items-center gap-2 px-1 pb-2.5 pt-0.5">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--column)]" />
        <input
          value={column.title}
          onChange={(event) => onRename(column.id, event.target.value)}
          className="min-w-0 flex-1 rounded-md bg-transparent px-1 py-0.5 font-display text-sm font-semibold text-[var(--navy-dark)] outline-none transition hover:bg-white/70 focus:bg-white focus:outline-2 focus:outline-[var(--primary-blue)]"
          aria-label="Column title"
        />
        <span
          className="shrink-0 rounded-full bg-[var(--column)] px-2 py-0.5 text-xs font-bold tabular-nums text-white"
          aria-label={`${cards.length} ${cards.length === 1 ? "card" : "cards"}`}
        >
          {cards.length}
        </span>
      </div>
      <div className="flex flex-col gap-2">
        <SortableContext items={column.cardIds} strategy={verticalListSortingStrategy}>
          {cards.map((card) => (
            <KanbanCard
              key={card.id}
              card={card}
              onEdit={onEditCard}
              onDelete={(cardId) => onDeleteCard(column.id, cardId)}
            />
          ))}
        </SortableContext>
        {cards.length === 0 && (
          <div className="flex items-center justify-center rounded-xl border border-dashed border-[color-mix(in_srgb,var(--column)_40%,transparent)] px-3 py-6 text-center text-xs font-medium text-[var(--gray-text)]">
            Drop a card here
          </div>
        )}
      </div>
      <NewCardForm
        onAdd={(title, details) => onAddCard(column.id, title, details)}
      />
    </section>
  );
};
