import type { Card } from "@/lib/kanban";

type KanbanCardPreviewProps = {
  card: Card;
};

export const KanbanCardPreview = ({ card }: KanbanCardPreviewProps) => (
  <article className="h-full cursor-grabbing rounded-xl border border-[var(--stroke)] border-l-4 border-l-[var(--column,var(--primary-blue))] bg-white p-3 shadow-[0_18px_32px_rgba(3,33,71,0.16)]">
    <h4 className="font-display text-sm font-semibold leading-5 text-[var(--navy-dark)] [overflow-wrap:anywhere]">
      {card.title}
    </h4>
    <p className="mt-1 text-xs leading-5 text-[var(--gray-text)] [overflow-wrap:anywhere]">
      {card.details || "No details yet."}
    </p>
  </article>
);
