# Code review

Reviewed on 2026-12-06 at commit `b71b4ba` on branch `pm-mvp`. The review read every tracked source, test, configuration, script and document in the repository.

## Summary

The codebase is small, consistent and well tested. The optimistic concurrency design holds together across `board.py`, `assistant.py` and `BoardWorkspace.tsx`. Board validation is strict, and the error paths covered by the plan all have tests. The review found one confirmed user-facing bug, a dependency upgrade that is due, and a set of small hygiene items. None of them blocks the MVP.

| Check | Result |
| --- | --- |
| Backend tests (`uv run --locked python -m pytest`) | 58 passed |
| Frontend lint (`npm run lint`) | Clean |
| Frontend unit tests (`npx vitest run`) | 22 passed |
| Type check (`npx tsc --noEmit`) | 102 errors, all in test files (see item 4) |
| `npm audit --omit=dev` | 1 critical (`next`), 1 high (`nanoid`), 1 moderate |
| Playwright | Not run in this review |

## Actions

Ordered by priority.

### 1. A save conflict wipes the chat conversation (bug, high)

**Where.** `frontend/src/components/BoardWorkspace.tsx:100-105` and `:141-163`.

**What happens.** When a board save fails or returns 409, `savePending` calls `setBoard(null)` and then reloads the board. While `board` is null, the workspace renders the loading screen and leaves `ChatSidebar` out, so the sidebar unmounts and loses its `history`, `draft` and pending state. The sidebar that mounts after the reload starts with an empty conversation. If an assistant reply was still pending, it resolves into the unmounted component and is never shown. A 409 is the expected outcome when the user edits the board while the assistant is working, so users hit this in the normal flow. `frontend/AGENTS.md` says the sidebar "keeps the conversation until sign-out", which no longer holds.

**Evidence.** A temporary Vitest probe (since deleted) made a chat exchange, triggered a 409 and held the reload `GET /api/board` pending. The sidebar was absent during the reload, and the conversation log was `[]` afterwards. The existing tests miss this because their mocked reload resolves in the same tick as `setBoard(null)`, so React never renders the null state.

**Secondary effect.** `BoardSession` keeps `unsentMessage` until sign-out. Every remount of the sidebar puts that old message back into the input as `initialDraft`.

**Fix.**
- Keep the current board on screen during a recovery reload instead of setting it to null. Show the "Saving" or reload message while it loads. This keeps `ChatSidebar` mounted.
- Alternatively, lift the chat `history` into `BoardWorkspace` or `BoardSession`. The first option is simpler.
- Clear `unsentMessage` once the restored draft has been used, for example from `ChatSidebar` after a successful send.
- Add a regression test that holds the reload request pending, like the probe above, and asserts the log survives.

**Status: done.** A failed or stale save now reloads the board without clearing it, so `ChatSidebar` stays mounted. If the recovery reload also fails, the board stays visible with the error and a "Reload board" button, and edits wait until the board reloads. The sidebar no longer remounts within a session, so the stale restored draft cannot reappear and needed no separate change. Two new tests cover a pending reload and a failed reload. Both fail on the old code. Lint, 24 unit tests and 24 Playwright tests passed, with 1 Docker-only test skipped.

### 2. Upgrade Next.js and run `npm audit fix` (dependencies, high)

**Where.** `frontend/package.json` pins `next` and `eslint-config-next` to `16.1.6`.

`npm audit` reports a critical advisory range covering `next` up to 16.4.4, plus `nanoid` (high) and `baseline-browser-mapping` (moderate). Production is a static export served by FastAPI, so most of the server-side Next.js advisories do not apply at runtime. The development server and its `/api` rewrite are affected, and that rewrite is the subject of the request smuggling advisory. 16.5.0 is the current release.

**Fix.** Bump `next` and `eslint-config-next` to `16.5.0`, run `npm audit fix` for the transitive packages, then rerun lint, unit tests, the static build and Playwright. The same pass can take the in-range minor updates: React 19.3, Tailwind 4.3, Playwright 1.65, FastAPI 0.165.2 and httpx2 2.18. Leave major bumps (Vitest 5, ESLint 10, TypeScript 7, jsdom 31) for a separate change.

**Status: done.** Next.js and `eslint-config-next` are at 16.5.0 and React is at 19.3.1. `npm update` applied the in-range updates, including Tailwind 4.3.5, Playwright 1.65.2 and Vitest 3.2.7. FastAPI 0.165.2 and httpx2 2.18.0 are in `uv.lock`. `npm audit --omit=dev` now reports 0 vulnerabilities. Seven dev-only findings remain in the Vitest 3 dependency chain. Only Vitest 5, a major upgrade, fixes them.

The upgrade caused two breakages, both fixed:
- `eslint-plugin-react-hooks` 7.1.1 flags `loadBoard` under `set-state-in-effect`. The rule follows calls through `useCallback` and ignores `await`. `loadBoard` now sets state in the request's `.then` callbacks, which is the pattern the rule accepts.
- Next.js 16.5's build type-checks test files, so item 4 had to be fixed in the same change.

Lint, the type check, the static build, the Docker image build, 58 backend tests (the static serving test included), 24 unit tests and 24 Playwright tests passed, with 1 Docker-only test skipped.

### 3. Chat history and provider errors are unbounded (robustness, medium)

**Where.** `frontend/src/components/ChatSidebar.tsx:45`, `backend/assistant.py:112-116` and `backend/ai.py:66`.

- Every request sends the whole conversation plus the full board JSON. `docs/PLAN.md` records a 16,384-token context for `qwen3:14b`. A long session will exceed it, and the model's answers will degrade or the request will fail. Cap the history the backend forwards, for example the last 20 messages, in `answer()`. One cap in one place is enough.
- `AIError` for an HTTP error includes the provider's full response body. The message is shown in the sidebar, so an HTML error page or a long JSON body ends up in the UI. Truncate the body, for example to 200 characters, when building the message.

**Status: done.** `assistant.answer()` forwards only the last 20 history messages (`HISTORY_LIMIT`). The sidebar still shows and sends the whole conversation, so the cap lives in one place. `ai.chat()` keeps the first 200 characters of a provider error body (`error_body_limit`). `backend/AGENTS.md` notes both limits. Two new backend tests cover them, and both fail on the old code. All 60 backend tests passed.

### 4. Test files do not type-check (tooling, medium)

**Where.** `frontend/src/test/vitest.d.ts`.

`npx tsc --noEmit` reports 102 errors, all of the form "Cannot find name 'it' / 'expect' / 'vi'". Vitest runs with `globals: true`, but the type declaration references `vitest` instead of `vitest/globals`. Lint and the build do not type-check tests, so type errors in tests go unnoticed and editors show red squiggles.

**Fix.** Change the first line of `src/test/vitest.d.ts` to `/// <reference types="vitest/globals" />`, confirm `npx tsc --noEmit` is clean, and consider adding a `typecheck` script.

**Status: done, as part of item 2.** The reference now points to `vitest/globals`. That exposed one real type error, in `KanbanBoard.test.tsx`, where the board state was typed from the seed JSON instead of `BoardData`. It is fixed, and `npx tsc --noEmit` is clean. No `typecheck` script was added, because `npm run build` now type-checks the tests.

### 5. A tracked file is in an ignored folder (hygiene, low)

`frontend/test-results/.last-run.json` is committed although the root `.gitignore` ignores `frontend/test-results/`. It changes on every Playwright run.

**Fix.** `git rm --cached frontend/test-results/.last-run.json`.

**Status: done.** The file is no longer tracked. It stays on disk, and `git check-ignore` confirms the existing rule now covers it.

### 6. New backend modules must be listed in two places (documentation, low)

`CLAUDE.md` says a new backend module must be added to the Dockerfile `COPY` line. `.dockerignore` also allowlists each module by name (`!backend/main.py` and so on). Missing either one breaks the image.

**Fix.** Mention `.dockerignore` in the `CLAUDE.md` note and in `backend/AGENTS.md`. Alternatively, allowlist `backend/*.py` in `.dockerignore` and copy `backend/*.py` in the Dockerfile so new modules need no change.

**Status: done, with the glob option.** `.dockerignore` allowlists `backend/*.py` and the Dockerfile copies `backend/*.py`. The glob does not match `backend/tests/`. The `CLAUDE.md` note now says only non-module runtime files need listing. A fresh image held exactly the four modules and the seed, and a container from it answered `/api/health` and served `/`.

### 7. Small cleanups (nit)

- `Snapshot` is defined in both `BoardWorkspace.tsx:8` and `ChatSidebar.tsx:8`. Export it once from `src/lib/kanban.ts`.
- `package.json` has `test` and `test:unit` running the same command. Keep `test:unit`, which the docs use.
- `createId` in `src/lib/kanban.ts` builds IDs from `Math.random()` and the time. `crypto.randomUUID()` is simpler and collision-safe.
- `handleAddCard` stores the placeholder "No details yet." as real card data. An empty `details` is valid per `docs/DATABASE.md`, so the placeholder could be shown in the UI instead of saved.
- The container runs as root. Adding a non-root `USER` to the Dockerfile is cheap hardening, but the `/data` volume then needs matching ownership.

**Status: done.** `Snapshot` is exported from `src/lib/kanban.ts`. The duplicate `test` script is gone. `createId` uses `crypto.randomUUID()`, which works because the app is served from loopback, a secure context. New cards keep empty details, and the card and drag preview show "No details yet." instead. A new unit test covers this. The container runs as `app` (UID 10001), and the image creates `/data` owned by that user, so a new volume works unchanged. Throwaway volumes confirmed this: a fresh volume signed in and saved, a root-owned volume failed at startup with `attempt to write a readonly database`, and the one-time `chown` in the README fixed it. The existing `pm_board-data` volume is root-owned and needs that command once. Lint, the type check and 25 unit tests passed.

## Accepted for the MVP

These items were reviewed and are consistent with the stated MVP limits. No action is proposed.

- Hardcoded credentials, an in-memory session store with no expiry, and a non-constant-time password comparison. `AGENTS.md` specifies demo sign-in only.
- The session cookie has no `Secure` flag. The app is served over plain HTTP on loopback. `SameSite=Strict` and JSON request bodies cover CSRF.
- There are no request size limits on board or chat bodies. The service is bound to `127.0.0.1`.
- Column titles may be cleared. `docs/DATABASE.md` allows this explicitly.

## What looked good

- `save_board` uses one conditional `UPDATE ... RETURNING`, so a stale write can never overwrite a newer board. A test covers this with concurrent writes.
- The assistant applies operations in memory and validates the whole result through the same `Board` model before saving. A bad batch never reaches the database.
- The structured output schema is generated from the Pydantic model, so the schema and the parser cannot drift apart.
- Provider errors never include the API key, and a test checks this.
- The frontend save queue coalesces rapid edits into sequential saves, and its interaction with chat replies is covered by focused tests.
