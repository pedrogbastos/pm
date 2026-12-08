# Frontend

The frontend is a Kanban demo built with the Next.js App Router, React, TypeScript, Tailwind CSS, and dnd-kit. Docker builds the static export and FastAPI serves it.

- `src/app/page.tsx` renders `BoardSession` at `/`. It checks the FastAPI session and handles sign-in, account creation, and sign-out. Signing out clears the URL hash and returns the form to sign-in.
- `src/app/globals.css` holds the dark "midnight aurora" theme shared by the app and the landing page: palette tokens, the drifting aurora drawn on `body::before` (the body stays transparent so it shows), and component classes (`glass`, `btn-primary`, `btn-ghost`, `ui-field`, `column`, `kanban-card`, `icon-btn`, `skeleton`, `halo`, `orb`). The focus ring sits in `@layer base` so utilities such as `outline-none` can replace it. Under `prefers-reduced-motion` every animation stops.
- `src/app/welcome/` is a standalone landing page at `/welcome/` with its own stylesheet (`tokens.css`, `base.css`, `welcome.css`), a looping CSS illustration of one assistant request (`LiveBoard.tsx`, decorative, which shows its final frame under reduced motion), the real board screenshots in `public/welcome/` (1440 x 900 at 2x, captured with Playwright and a live `qwen3:14b` reply), and an account form that posts to `/api/auth/register` and then loads `/`. Its links to `/` are plain anchors so its global CSS never reaches the app. The export uses `trailingSlash` because FastAPI serves a folder's `index.html`.
- `AppShell.tsx` holds the signed-in views. The static export has no server routes, so the view lives in the URL hash: `#/` lists boards (`BoardsHome.tsx`), `#/boards/<id>` opens one (`BoardWorkspace.tsx`), and `#/account` shows `AccountSettings.tsx` (change password, delete account). It reloads the board list on every navigation so names and card counts stay current, and passes its navigation links to each view's header.
- `BoardsHome.tsx` creates, renames, and deletes boards. Creating a board opens it. Deleting asks for confirmation inline.
- `BoardWorkspace.tsx` loads one board from `/api/boards/<id>/content`, sends changes in order using the latest confirmed revision, and reloads the board after a failed or stale write. `AppShell` keys it by board ID, so switching boards starts a fresh save queue and conversation.
- `src/lib/api.ts` wraps `fetch` for JSON requests and throws `ApiError` with the status and FastAPI's `detail` message.
- `ChatSidebar.tsx` sends messages and history to `/api/boards/<id>/chat` and keeps the conversation until sign-out. Sending waits for board saves. A returned board replaces the workspace's confirmed revision only while the save queue is idle. Otherwise the pending save's 409 reloads it. It sits beside the board from 1400 px and below it on narrower screens. If the session expires during a send, `BoardSession` keeps the message and puts it back in the sidebar after sign-in.
- `src/components/KanbanBoard.tsx` renders the board supplied by the workspace and updates it when a user renames a column, creates, edits or deletes a card, or moves one.
- `KanbanBoard` fills the width beside the sidebar. A compact header holds the title, a column label per column that accepts dropped cards, and the session controls. `KanbanBoard` gives each column, in order, one palette color through the `--column` CSS variable (purple and navy lifted a step so they glow on the dark ground), which the column, its cards, its header label, and the drag preview use. `KanbanColumn.tsx` renders an editable column name, a card count, its ordered cards, and `NewCardForm.tsx`. `KanbanCard.tsx` renders a sortable card with icon buttons to move, edit, and delete it, labelled `Move <title>`, `Edit <title>`, and `Delete <title>`. The icons are inline SVGs in `Icons.tsx`. The Move button carries the dnd-kit accessibility attributes and is the keyboard drag handle. Keyboard drags have no pointer, so `KanbanBoard` falls back from `pointerWithin` to `closestCorners` and turns off the header labels, which would otherwise catch arrow keys. Both card forms share `CardForm.tsx`. `KanbanCardPreview.tsx` renders the drag overlay. dnd-kit measures the overlay, so do not rotate or scale it: a larger rectangle changes which target an arrow key reaches.
- `src/lib/kanban.ts` defines `BoardData`, ID generation, and `moveCard`. Each column holds an ordered list of card IDs. The board keeps card details in a map keyed by ID. The backend seed doubles as the frontend test fixture.

Run commands from `frontend/`. Install the locked dependencies with `npm ci`, start the development server with `npm run dev`, and check lint with `npm run lint`. In development, Next.js proxies `/api/` to FastAPI on port 8000 by default. Run `npm run build` to generate the static site in `out/`.

Run `npm run test:unit` for Vitest and Testing Library, or `npm run test:coverage` for coverage. `src/test/mockApi.ts` stubs `fetch` with handlers keyed by method and path. `App.test.tsx` renders the whole signed-in app from `BoardSession`. For browser tests, install Chromium with `npx playwright install chromium` and run `npm run test:e2e`. Playwright starts Next.js on port 3100 and FastAPI through `uv` on port 8100 with a temporary database. `tests/helpers.ts` resets and opens the demo board and registers throwaway users, so account and board-management tests do not touch the demo account. See the [frontend README](README.md) for running the same suite against a disposable Docker instance.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
