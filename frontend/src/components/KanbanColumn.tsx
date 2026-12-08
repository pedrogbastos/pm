import type { CSSProperties } from "react";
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
      className="column flex min-w-0 flex-col p-2.5 sm:min-h-64"
      data-over={isOver}
      data-testid={`column-${column.id}`}
    >
      <div className="flex items-center gap-2 px-1 pb-3 pt-1.5">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--column)] shadow-[0_0_12px_2px_var(--column)]" />
        <input
          value={column.title}
          onChange={(event) => onRename(column.id, event.target.value)}
          className="min-w-0 flex-1 rounded-md bg-transparent px-1 py-0.5 font-display text-sm font-semibold tracking-tight text-[var(--ink)] outline-none transition hover:bg-white/5 focus:bg-black/30 focus:outline-2 focus:outline-[var(--column)]"
          aria-label="Column title"
        />
        <span
          className="shrink-0 rounded-full border border-[color-mix(in_srgb,var(--column)_45%,transparent)] bg-[color-mix(in_srgb,var(--column)_18%,transparent)] px-2 py-0.5 text-xs font-bold tabular-nums text-[var(--ink)]"
          aria-label={`${cards.length} ${cards.length === 1 ? "card" : "cards"}`}
        >
          {cards.length}
        </span>
      </div>
      <div className="flex flex-col gap-2.5">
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
          <div className="flex items-center justify-center rounded-xl border border-dashed border-[color-mix(in_srgb,var(--column)_45%,transparent)] bg-[color-mix(in_srgb,var(--column)_5%,transparent)] px-3 py-8 text-center text-xs font-medium text-[var(--ink-3)]">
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
