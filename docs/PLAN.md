# Project Management MVP plan

The local MVP runs in one Docker container. FastAPI serves the static Next.js app and its same-origin API. The demo account uses `user` and `password`. Each user owns one board, stored as a JSON document in SQLite. The sign-in session gates board and chat APIs. AI calls default to the local Ollama installation with `qwen3:14b`. OpenRouter with `openai/gpt-oss-120b` is an alternative provider you can switch to. Keep the five existing columns and the project palette.

## Part 1. Plan

- [x] Review the root, backend, and scripts guidance and inspect the frontend source and test configuration.
- [x] Document the existing frontend in `frontend/AGENTS.md`.
- [x] Break the work into checklists with verification and success criteria for each part.
- [x] Obtain user approval before starting Part 2.

**Verification.** Compare the frontend guide with the source and package scripts. Check that the plan covers the root requirements, including card editing, production static serving, and both approval points. Review the documentation diff for whitespace errors and scope.

**Done when.** Both documents are ready and the user has approved the detailed plan.

## Part 2. Scaffolding

- [x] Create the FastAPI app under `backend/` with a minimal static page at `/` and a JSON health endpoint at `/api/health`.
- [x] Set up the Python project and dependency lock with `uv`. Build a Docker image that starts FastAPI and publishes the local service on a loopback host port.
- [x] Add PowerShell start and stop scripts for Windows and shell equivalents for macOS and Linux. Configure a persistent mount for the future SQLite file. Pass configuration at runtime and keep the OpenRouter key out of the image and browser bundle.
- [x] Update `backend/AGENTS.md` and document the start and stop commands in the README.

**Tests.** Use FastAPI's test client to check the HTML and health responses. Build and start the container, open the static page, and verify it can call `/api/health`. Stop and restart it. Verify the script pair on each supported OS where a runner is available and record any platform checks still outstanding.

**Results.** Both backend tests passed. Chrome loaded the page from Docker and showed the successful API response. PowerShell and Git Bash on Windows each started and stopped the Linux container, and the named volume survived the restart. Native macOS and Linux host checks remain open.

**Done when.** The Docker image boots locally, serves HTML and JSON on the same origin, and the OS-specific scripts start and stop the app.

## Part 3. Serve the frontend

- [x] Configure Next.js for static export. Add a Node build stage using the frontend lockfile and copy the exported files into the FastAPI runtime image.
- [x] Serve the exported page at `/` and its assets at their generated paths. Keep API routes reachable. Verify that the build can obtain the fonts currently loaded through `next/font/google`.
- [x] Preserve the existing five-column demo, including renaming, card creation and deletion, and drag-and-drop ordering. Add editing for card titles and details, with save and cancel.
- [x] Keep the existing Vitest and Playwright coverage. Add a way to run browser tests against the Docker-served export.

**Tests.** Run lint, Vitest, the static build, and Playwright against the production container. Cover board rendering, column renaming, creating and deleting cards, editing and canceling, and dragging within and between columns. Check that CSS and JavaScript assets load and the health endpoint still responds.

**Results.** Lint and the local and Docker static builds passed. Seven Vitest tests, two FastAPI tests, and all eight Playwright tests against Docker passed. Chrome fetched the CSS, JavaScript, and font files from FastAPI. Seven browser tests also passed against the development server. The static asset and API case runs only against Docker.

**Done when.** FastAPI serves the interactive board at `/` from the Docker image and all local board interactions work in a browser.

## Part 4. Demo sign-in

- [x] Implement login, session lookup, and logout in FastAPI for the agreed demo credentials. Use an HTTP-only session cookie and expose a shared session dependency for board and chat APIs.
- [x] At `/`, check the session before rendering the board. Show the sign-in form for signed-out users, report rejected sign-ins, and clear the board from view on logout.

**Tests.** Cover valid and invalid credentials, absent or invalid sessions, and logout in backend tests. In Playwright, check the signed-out landing screen, failed and successful login, refresh while signed in, and logout followed by refresh.

**Results.** Lint and the static build passed. Eight backend tests, seven frontend unit tests, and all nine browser tests against Docker passed. The browser verified that the session cookie is HTTP-only, survives page refresh, and is cleared by logout. Eight browser tests also passed in development. The Docker-specific case was skipped there as expected.

**Done when.** The board appears after a successful sign-in, remains available on refresh during the session, and disappears on logout.

## Part 5. SQLite design

- [x] Write the [schema proposal](DATABASE.md). Propose a users table and a boards table with a unique user foreign key and one JSON document per board.
- [x] Describe the JSON shape using the existing columns, ordered card IDs, and card map. Define how to validate the five fixed column IDs and ensure each card appears exactly once.
- [x] Document first-run initialization, how the demo account gets a board, the database path and Docker mount, and how to identify stale writes when multiple requests edit the same board.
- [x] Obtain user sign-off before implementing the schema in Part 6.

**Verification.** Trace a sample rename, edit, and cross-column move through the proposed document. Check that two sample users can own separate boards and that a second board for the same user violates the proposed uniqueness constraint.

**Results.** Ran the proposed SQL and sample JSON against temporary databases using SQLite on Windows and inside the Docker image. Verified the rename, edit, move, per-user ownership, and repeat initialization. SQLite rejected duplicate ownership, an unknown owner, and malformed JSON. A stale write left the saved document and revision intact.

**Done when.** The schema and storage behavior are documented and the user has approved them.

## Part 6. Board API

- [x] Implement the approved schema and initialize a missing database. Create the demo account and its board on first use, then preserve existing data on subsequent starts.
- [x] Add authenticated routes to read and save the current user's board. Resolve ownership from the session and share board validation and persistence logic with the future chat endpoint.
- [x] Validate the board structure and update it atomically. Implement the stale-write behavior agreed in Part 5.

**Tests.** Use temporary SQLite databases to cover initialization, repeat startup, reading and saving, persistence across connections, stable card ordering, invalid documents, stale updates, unsigned requests, and isolation between two user fixtures.

**Results.** All 28 backend tests and 12 browser tests against Docker passed. Two concurrent writes at the same revision produced one success and one HTTP 409. An API smoke test saved a board in a temporary Docker volume and read back the same board and revision after replacing the container. The frontend connects to this API in Part 7.

**Done when.** A signed-in user can read and save their board through the API. Invalid or stale writes leave the saved board intact.

## Part 7. Persistent frontend

- [x] Load the board from the authenticated API and send mutations for column renames, card creation, edits, deletion, and moves. Keep the existing board components and movement behavior.
- [x] Handle loading, failed saves, stale writes, and expired sessions. Reconcile the UI with the saved board after a write or conflict so the interface reflects the current server state.

**Tests.** Cover load, save, and error states in frontend tests. In Playwright against Docker, exercise every mutation and check the result after refresh. Restart the container and verify that the same board is still available. Exercise a failed save and a stale write.

**Results.** Lint, the Docker build, all 11 frontend unit tests, 28 backend tests, and 15 Docker browser tests passed. Browser tests verified every mutation after refresh and covered failed saves, stale revisions, and expired sessions. A separate browser check verified that a rename survived replacing the container and signing in again with the same test volume.

**Done when.** Board changes survive refresh and container restart, and failed saves produce visible feedback without leaving the UI out of sync.

## Part 8. AI provider connectivity

- [x] Add one server-side client for the OpenAI-compatible chat completions API. `AI_PROVIDER` in the root `.env` selects the provider. The default `ollama` uses the existing local Ollama at `http://host.docker.internal:11434/v1` with `qwen3:14b`. `openrouter` uses OpenRouter with `OPENROUTER_API_KEY` and `openai/gpt-oss-120b`. Only the base URL, model, and key differ.
- [x] Check the current Ollama and OpenRouter documentation to confirm that both accept the same request format and a `json_schema` response format for their configured models.
- [x] Configure `qwen3:14b` for this use. Find out from the Ollama documentation how to turn off Qwen3's thinking output through the OpenAI-compatible API so that replies contain only the answer. Ollama's default context window may be smaller than the board JSON plus chat history. Confirm the default and, if it is too small, raise it on the Ollama host (for example with `OLLAMA_CONTEXT_LENGTH`), because the OpenAI-compatible API cannot set it per request. Choose a timeout that allows for a local 14B model and for the model loading on the first call.
- [x] Let the container reach host Ollama through Compose (`host.docker.internal` mapped to `host-gateway`). Document any host setting Ollama needs on Linux, such as `OLLAMA_HOST`.
- [x] Handle an unreachable Ollama, a missing model, a missing key, timeouts, and provider errors without logging credentials. Keep live checks separate from automated tests.

**Tests.** Mock both providers to check the outgoing request and error handling. From the local Docker runtime, run a live `2+2` smoke check against Ollama with `qwen3:14b` and verify the response is exactly `4`, with no thinking text. Record the response time with the model loaded and unloaded. Repeat it against OpenRouter when a key is available.

**Results.** All 37 backend tests passed, including 9 mocked provider tests. Ollama 0.40.17 accepts `response_format` with a `json_schema` and `strict`, and `reasoning_effort: "none"` turns off Qwen3 thinking. With thinking on, a cold `2+2` took 50 seconds and returned 216 reasoning tokens. With it off, the container returned exactly `4` in 4.4 seconds from cold and 0.5 seconds warm. The model loaded with a 16,384-token context on a 12 GB GPU, enough for the board and history, so the host setting is unchanged. Unreachable hosts and missing models produce clear errors. The OpenRouter path is covered only by mocks because the project has no `.env` or key, so its live check remains open. OpenRouter's documentation gives `provider.require_parameters` for routing but does not say whether `gpt-oss-120b` providers enforce `json_schema`. The Linux `OLLAMA_HOST` setting is documented but not tested on a Linux host.

**Done when.** The container makes a successful live call to local Ollama by default, setting `AI_PROVIDER=openrouter` switches to OpenRouter, and no key reaches the browser or the logs.

## Part 9. Board-aware chat API

- [x] Add an authenticated chat endpoint. Send the latest persisted board JSON, the user's question, and conversation history to the configured provider on each request.
- [x] Define a Structured Outputs schema for a user-facing reply and optional card changes. Support creating, editing, and moving one or more cards, with stable IDs for existing cards and columns.
- [x] Validate the proposed changes against the board, apply a valid batch in one transaction through the shared persistence layer, and detect edits made while the AI request was running. Return the reply and the saved board when it changes.

**Tests.** Mock a reply with no changes, each supported operation, and a batch that updates several cards. Check prompt inputs, malformed output, unknown IDs, an invalid operation within a batch, concurrent edits, provider failures, and unsigned requests. Verify with live calls that `qwen3:14b` through Ollama, and `openai/gpt-oss-120b` through OpenRouter when a key is available, return data conforming to the schema. With `qwen3:14b`, repeat the multi-card batch several times and record how often it produces valid operations. If it is unreliable, simplify the schema or prompt before moving on.

**Results.** `POST /api/chat` takes `{message, history}` and returns `{reply, board}`. `board` holds the saved snapshot, or `null` when nothing changed. The schema is a flat operation list (`create`, `edit`, `move`), with every field present and unused fields null, and a 0-based `position` where null means the end of the column. The server creates new card IDs. A user edit made during the request returns HTTP 409 and the batch is discarded. Provider failures, unreadable output, and invalid changes return HTTP 502. All 55 backend tests passed, including 17 mocked chat tests. With `qwen3:14b`, 10 of 10 runs of a three-operation batch (create, move, edit) produced exactly the requested board, at about 8.4 seconds each. Against Docker, an unsigned request returned 401, a question returned no board, and a request to move both Done cards to Review and add a card to Done was saved at revision 2. One answer about which column had the most cards ignored a tie, a reasoning limit of the model with thinking turned off. The OpenRouter live check remains open without a key.

**Done when.** Chat can answer from the current board and persist supported card changes. Failed batches leave the board intact.

## Part 10. AI sidebar

- [x] Add a responsive chat sidebar with the existing palette. Show the conversation, message input, pending replies, and errors. Keep the draft and history in the current signed-in view and clear them on logout.
- [x] Send messages and history to the chat API. Update the displayed board from the saved API response as soon as the assistant changes it.
- [x] Coordinate chat with the `BoardWorkspace` save queue. The server's revision order decides every conflict:
  - Disable sending while a board save is in flight, so the assistant reads a board that includes the user's edits.
  - Keep the board editable while a reply is pending. If a user edit saves first, the chat API returns HTTP 409. Show its message in the sidebar and keep the board as it is.
  - When a reply includes a saved board and the queue is idle (nothing in flight and no unsaved edits), make that snapshot the confirmed revision and the displayed board without sending another save.
  - If the queue is not idle, ignore the returned board. The pending user save was based on the older revision, so it fails with HTTP 409, and the existing stale-write path reloads the latest board, including the assistant's changes.
  - On HTTP 401, return to sign-in as board saves do. Show other errors in the sidebar.

**Tests.** Cover sending, pending and error states, and applying a returned board in frontend tests. Also cover a send blocked during a save, a returned board applied without a save request, a returned board ignored while a save is in flight, and a 409 that keeps the user's edit. In Playwright, verify a read-only reply, an immediate board refresh after a multi-card change, persistence after browser refresh, logout, and keyboard use of the sidebar. Edit a card while a reply is pending and check that the user's edit wins and the sidebar reports the conflict. Check the layout at desktop and narrow widths. Run a live smoke test against Ollama with `qwen3:14b` for one board question and one multi-card change. Check that the pending state stays clear while the local model responds.

**Results.** `ChatSidebar` sits beside the board from 1400 px and below it on narrower screens. At 1280 px beside the board, cards shrank to 121 px wide and a drag test failed because the card's center fell below the viewport, so the breakpoint moved up. Sign-out unmounts the workspace, which clears the conversation. Lint, all 55 backend tests, all 18 frontend unit tests (7 for chat), and all 23 Docker browser tests passed. The 8 chat browser tests intercept `/api/chat`. The multi-card case saves through the real board API before replying. A live browser run against Docker with `qwen3:14b` answered a board question in 6 seconds and applied a three-card change in 5 seconds, which survived a reload. The system prompt now tells the model to refer to cards by title, because replies had included raw card IDs.

**Done when.** A signed-in user can chat alongside the board, see the requested card changes immediately, and find them after refresh.

## Part 11. Layout and icon refresh

- [x] Replace the tall marketing header with a compact bar holding the title, the column drop labels, the saving status, and sign-out. Show save and conflict messages in a notice row below it.
- [x] Let the board fill the width beside the sidebar instead of stopping at 1500 px. Stretch the columns to the screen height when the sidebar sits beside the board. Place the card count beside each column name and "Add a card" directly under the last card.
- [x] Give each column one palette color (gray, blue, yellow, purple, navy) for its top edge, tint, count, and card edges. Use palette gradients for the header, the assistant header, and the sign-in card.
- [x] Replace the Move, Edit, and Remove text buttons with icon buttons that keep their accessible names. Restyle the chat sidebar with an empty-state hint, a typing indicator, and an icon send button inside the input.

**Tests.** Run lint, the type check, Vitest, the backend tests, and Playwright against both the development server and Docker. Compare screenshots at 1920, 1440, 1280, and 390 px.

**Results.** Lint, the type check, all 25 frontend unit tests, and all 60 backend tests passed. All 24 browser tests passed in development, with the Docker-only case skipped, and all 25 passed against Docker. A tilted drag preview made dnd-kit measure a wider rectangle, so ArrowRight picked a card in the same column. The preview is no longer rotated. With the compact header, a second ArrowRight reached a column label, so keyboard drags now ignore the labels. The keyboard browser test already failed against a local production build before this change: dnd-kit attaches its arrow-key listener from a timer, and Chrome handles the test's queued key press first. The test now lets one page timer run after each pickup, and it passed eight times in a row against that build. After the color pass, lint, the type check, all 25 unit tests, all 60 backend tests, 24 development browser tests, and all 25 Docker browser tests passed again.

## Part 12. User accounts

- [x] Store users with scrypt password hashes and sessions as token hashes in SQLite, so sessions survive restarts and expire after 30 days. Replace the hardcoded credential check.
- [x] Add registration (lowercase usernames of 3 to 32 safe characters, passwords of at least 8), password change that signs out the user's other sessions, and account deletion confirmed by password, which removes the user's boards and sessions.
- [x] Version the schema with `PRAGMA user_version` and upgrade version 1 databases in place, keeping each user's board, revision, and the demo login.
- [x] Add account creation to the sign-in screen and an account page for changing the password and deleting the account.

**Tests.** Cover hashing, login, rejected and expired sessions, token-only storage, registration validation and conflicts, password change across two clients, account deletion, and the version 1 upgrade in backend tests. Cover the sign-in, registration, and account flows in frontend unit tests, and in Playwright through the real backend.

## Part 13. Multiple boards

- [x] Let each user own many named boards. Add routes to list, create, rename, and delete boards, and move content and chat to `/api/boards/{id}/content` and `/api/boards/{id}/chat`. A board owned by someone else is a 404.
- [x] Add a board list with card counts and update times, inline rename, and delete with confirmation. Route views through the URL hash so refresh keeps the open board.

**Tests.** Cover board CRUD, name validation, summaries after saves, isolation between two users for every route including chat, and chat against a second board in backend tests. In Playwright, create, fill, rename, and delete a board, and check that one user cannot open another's board.

**Results (Parts 12 and 13).** All 83 backend tests passed with 99% statement coverage. The one uncovered line is the `ai.py` command-line entry. All 50 frontend unit tests passed. All 28 browser tests passed against the development server, with the Docker-only case skipped, and all 29 passed against a disposable Docker container. A read-only copy of the existing `board-data` volume upgraded to version 2 inside the new image: the demo user signed in with the demo password and found the existing board ("My board", 19 cards, revision 44). The new unit tests found that the API helper failed on the empty 201 body from registration. A browser test found that signing out after registering left the form in create-account mode, and a unit test now covers it. Screenshots at 1440 and 390 px showed tiles stretching to the tallest tile in a row, so tiles now align to the top.

## Part 14. Visual redesign

- [x] Move the app and the landing page to one dark theme built on the palette: a slowly drifting aurora, glass panels, columns and cards lit in their column color, and a turning gradient border on the sign-in card.
- [x] Restyle every view (sign-in, board list, board, assistant, account) without changing text, labels, or behavior. Add loading skeletons for the board list and the board.
- [x] Rebuild the landing page with a looping illustration of one assistant request, the screenshots in browser frames that straighten on scroll, a bento of facts, and terminal panels. Recapture the two screenshots in the new design.

**Tests.** Run lint, the type check, Vitest, the backend tests, and Playwright against the development server and the production export. Compare screenshots at 1440 and 390 px, and check the landing illustration with reduced motion.

**Results.** Lint, the type check, all 50 unit tests, and all 83 backend tests passed. All 28 browser tests passed in development, with the Docker-only case skipped, and all 29 passed against the production export served by FastAPI on a fresh database. Against a database already used for screenshots, the read-only chat test failed only because it expects a fresh board at revision 2. The new screenshots came from a live `qwen3:14b` run of the request in the caption: it made all three changes in 9 seconds, and a script confirmed that the board matched the caption before saving the images. The redesign found two bugs, both fixed. An unlayered global focus ring overrode Tailwind's `outline-none` on styled inputs, and the app's `.field` class also matched the landing form's field wrappers. The static serving test reads `Kanban Studio</h1>` from the export, so the sign-in gradient sits on the heading itself.

## Next parts

Each later part follows the same pattern: backend and frontend tests, Playwright against development and Docker, and a Results paragraph.

- Part 15. Card details: priority, due date, and labels on cards, shown on the card and editable in the card form and by the assistant.
- Part 16. Search and filters: filter the open board by text, label, priority, and due date, and highlight overdue cards.
- Part 17. Board activity: record who changed what on each board and show recent activity.
