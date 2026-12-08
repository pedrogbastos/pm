"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  closestCorners,
  pointerWithin,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import clsx from "clsx";
import { BoardIcon } from "@/components/Icons";
import { KanbanColumn } from "@/components/KanbanColumn";
import type { CardChanges } from "@/components/KanbanCard";
import { KanbanCardPreview } from "@/components/KanbanCardPreview";
import { createId, moveCard, type BoardData, type Column } from "@/lib/kanban";

// One palette color per column, in board order. Columns and cards read it from the --column variable.
const columnAccents = ["#888888", "#209dd7", "#ecad0a", "#753991", "#032147"];
const accentStyle = (index: number) => ({ "--column": columnAccents[index % columnAccents.length] }) as CSSProperties;

function ColumnDropLabel({ column, index, disabled }: { column: Column; index: number; disabled: boolean }) {
  const { setNodeRef, isOver } = useDroppable({
    id: `label-${column.id}`,
    data: { dropColumnId: column.id },
    disabled,
  });

  return (
    <div
      ref={setNodeRef}
      title={`Drop a card here to move it to ${column.title}`}
      style={accentStyle(index)}
      className={clsx(
        "flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-white transition hover:bg-white/15",
        isOver && "bg-white/25 ring-2 ring-[var(--accent-yellow)]"
      )}
    >
      <span className="h-2 w-2 rounded-full bg-[var(--column)] shadow-[0_0_0_2px_rgba(255,255,255,0.85)]" />
      {column.title}
    </div>
  );
}

// Keyboard drags have no pointer coordinates, so pointerWithin never finds a target for them.
const detectCollisions: CollisionDetection = (args) =>
  args.pointerCoordinates ? pointerWithin(args) : closestCorners(args);

type KanbanBoardProps = {
  board: BoardData;
  onChange: (update: (board: BoardData) => BoardData) => void;
  sessionControls?: ReactNode;
  notice?: ReactNode;
};

export const KanbanBoard = ({ board, onChange, sessionControls, notice }: KanbanBoardProps) => {
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  // Arrow keys jump to the nearest drop target in their direction. The header labels sit just above the
  // columns, so keyboard drags leave them out and move between the columns' cards.
  const [keyboardDrag, setKeyboardDrag] = useState(false);

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragStart = (event: DragStartEvent) => {
    setActiveCardId(event.active.id as string);
    setKeyboardDrag(event.activatorEvent instanceof KeyboardEvent);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveCardId(null);

    if (!over || active.id === over.id) {
      return;
    }

    const destinationId = over.data.current?.dropColumnId ?? over.id;
    onChange((prev) => {
      const columns = moveCard(prev.columns, String(active.id), String(destinationId));
      return columns === prev.columns ? prev : { ...prev, columns };
    });
  };

  const handleRenameColumn = (columnId: string, title: string) => {
    onChange((prev) => ({
      ...prev,
      columns: prev.columns.map((column) =>
        column.id === columnId ? { ...column, title } : column
      ),
    }));
  };

  const handleAddCard = (columnId: string, title: string, details: string) => {
    const id = createId("card");
    onChange((prev) => ({
      ...prev,
      cards: {
        ...prev.cards,
        [id]: { id, title, details },
      },
      columns: prev.columns.map((column) =>
        column.id === columnId
          ? { ...column, cardIds: [...column.cardIds, id] }
          : column
      ),
    }));
  };

  const handleEditCard = (cardId: string, changes: CardChanges) => {
    onChange((prev) => {
      // The card may have changed or been removed since the form opened, for example by the assistant.
      const card = prev.cards[cardId];
      if (!card || Object.keys(changes).length === 0) return prev;
      return { ...prev, cards: { ...prev.cards, [cardId]: { ...card, ...changes } } };
    });
  };

  const handleDeleteCard = (columnId: string, cardId: string) => {
    onChange((prev) => {
      return {
        ...prev,
        cards: Object.fromEntries(
          Object.entries(prev.cards).filter(([id]) => id !== cardId)
        ),
        columns: prev.columns.map((column) =>
          column.id === columnId
            ? {
                ...column,
                cardIds: column.cardIds.filter((id) => id !== cardId),
              }
            : column
        ),
      };
    });
  };

  const activeCard = activeCardId ? board.cards[activeCardId] : null;
  const activeColumn = board.columns.findIndex((column) => activeCardId && column.cardIds.includes(activeCardId));

  const cardCount = board.columns.reduce((total, column) => total + column.cardIds.length, 0);

  return (
    <main className="flex min-w-0 flex-col gap-4 p-4 sm:px-6 min-[1400px]:min-h-screen">
      <DndContext
        sensors={sensors}
        collisionDetection={detectCollisions}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveCardId(null)}
      >
        <header className="relative flex flex-wrap items-center gap-x-6 gap-y-3 overflow-hidden rounded-2xl bg-[linear-gradient(110deg,#032147_0%,#0b3a6e_55%,#3b2a6b_100%)] px-4 py-3 text-white shadow-[0_10px_30px_rgba(3,33,71,0.25)]">
          <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[3px] bg-[linear-gradient(90deg,#ecad0a,#209dd7,#753991)]" />
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--accent-yellow)] text-[var(--navy-dark)] shadow-[0_4px_12px_rgba(236,173,10,0.4)]">
              <BoardIcon width={18} height={18} />
            </span>
            <div>
              <h1 className="font-display text-xl font-semibold leading-6 text-white">
                Kanban Studio
              </h1>
              <p className="text-xs text-white/70">
                {cardCount} {cardCount === 1 ? "card" : "cards"} across {board.columns.length} columns
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {board.columns.map((column, index) => (
              <ColumnDropLabel key={column.id} column={column} index={index} disabled={keyboardDrag} />
            ))}
          </div>
          <div className="ml-auto">{sessionControls}</div>
        </header>
        {notice}

        <section className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {board.columns.map((column, index) => (
            <KanbanColumn
              key={column.id}
              style={accentStyle(index)}
              column={column}
              cards={column.cardIds.map((cardId) => board.cards[cardId])}
              onRename={handleRenameColumn}
              onAddCard={handleAddCard}
              onEditCard={handleEditCard}
              onDeleteCard={handleDeleteCard}
            />
          ))}
        </section>
        <DragOverlay>
          {activeCard ? (
            <div className="h-full" style={accentStyle(Math.max(activeColumn, 0))}>
              <KanbanCardPreview card={activeCard} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </main>
  );
};
