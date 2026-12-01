# Frontend

The frontend is a Kanban demo built with the Next.js App Router, React, TypeScript, Tailwind CSS, and dnd-kit. Docker builds the static export and FastAPI serves it.

- `src/app/page.tsx` renders `BoardSession` at `/`. It checks the FastAPI session before mounting the board and handles sign-in and sign-out. The root layout loads Space Grotesk and Manrope. `src/app/globals.css` defines the project colors.
- `src/components/KanbanBoard.tsx` owns the board in React state and handles renaming columns, creating, editing and deleting cards, and drag-and-drop. Reloading resets the demo data.
- `KanbanColumn.tsx` renders an editable column name, its ordered cards, and `NewCardForm.tsx`. `KanbanCard.tsx` renders a sortable card with edit and delete actions. Both card forms share `CardForm.tsx`. `KanbanCardPreview.tsx` renders the drag overlay.
- `src/lib/kanban.ts` defines `BoardData`, the five-column demo seed, ID generation, and `moveCard`. Each column holds an ordered list of card IDs. The board keeps card details in a map keyed by ID.

Run commands from `frontend/`. Install the locked dependencies with `npm ci`, start the development server with `npm run dev`, and check lint with `npm run lint`. In development, Next.js proxies `/api/` to FastAPI on port 8000 by default. Run `npm run build` to generate the static site in `out/`.

Run `npm run test:unit` for Vitest and Testing Library. For browser tests, install Chromium with `npx playwright install chromium` and run `npm run test:e2e`. Playwright starts Next.js on port 3100 and FastAPI through `uv` on port 8100. Set `KANBAN_BASE_URL=http://127.0.0.1:8000` in the shell after starting Docker to run the suite against that container, including the static asset and health API checks.
