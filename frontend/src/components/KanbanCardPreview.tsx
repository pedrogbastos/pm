import type { Card } from "@/lib/kanban";

type KanbanCardPreviewProps = {
  card: Card;
};

// dnd-kit measures this overlay, so it stays the card's exact size: no rotation or scaling.
export const KanbanCardPreview = ({ card }: KanbanCardPreviewProps) => (
  <article className="kanban-card kanban-card--lifted h-full cursor-grabbing p-3 pl-4">
    <h4 className="font-display text-sm font-semibold leading-5 tracking-tight text-[var(--ink)] [overflow-wrap:anywhere]">
      {card.title}
    </h4>
    <p className="mt-1 text-xs leading-5 text-[var(--ink-3)] [overflow-wrap:anywhere]">
      {card.details || "No details yet."}
    </p>
  </article>
);
