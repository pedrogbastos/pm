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

- [ ] Add one server-side client for the OpenAI-compatible chat completions API. `AI_PROVIDER` in the root `.env` selects the provider. The default `ollama` uses the existing local Ollama at `http://host.docker.internal:11434/v1` with `qwen3:14b`. `openrouter` uses OpenRouter with `OPENROUTER_API_KEY` and `openai/gpt-oss-120b`. Only the base URL, model, and key differ.
- [ ] Check the current Ollama and OpenRouter documentation to confirm that both accept the same request format and a `json_schema` response format for their configured models.
- [ ] Configure `qwen3:14b` for this use. Find out from the Ollama documentation how to turn off Qwen3's thinking output through the OpenAI-compatible API so that replies contain only the answer. Ollama's default context window may be smaller than the board JSON plus chat history. Confirm the default and, if it is too small, raise it on the Ollama host (for example with `OLLAMA_CONTEXT_LENGTH`), because the OpenAI-compatible API cannot set it per request. Choose a timeout that allows for a local 14B model and for the model loading on the first call.
- [ ] Let the container reach host Ollama through Compose (`host.docker.internal` mapped to `host-gateway`). Document any host setting Ollama needs on Linux, such as `OLLAMA_HOST`.
- [ ] Handle an unreachable Ollama, a missing model, a missing key, timeouts, and provider errors without logging credentials. Keep live checks separate from automated tests.

**Tests.** Mock both providers to check the outgoing request and error handling. From the local Docker runtime, run a live `2+2` smoke check against Ollama with `qwen3:14b` and verify the response is exactly `4`, with no thinking text. Record the response time with the model loaded and unloaded. Repeat it against OpenRouter when a key is available.

**Done when.** The container makes a successful live call to local Ollama by default, setting `AI_PROVIDER=openrouter` switches to OpenRouter, and no key reaches the browser or the logs.

## Part 9. Board-aware chat API

- [ ] Add an authenticated chat endpoint. Send the latest persisted board JSON, the user's question, and conversation history to the configured provider on each request.
- [ ] Define a Structured Outputs schema for a user-facing reply and optional card changes. Support creating, editing, and moving one or more cards, with stable IDs for existing cards and columns.
- [ ] Validate the proposed changes against the board, apply a valid batch in one transaction through the shared persistence layer, and detect edits made while the AI request was running. Return the reply and the saved board when it changes.

**Tests.** Mock a reply with no changes, each supported operation, and a batch that updates several cards. Check prompt inputs, malformed output, unknown IDs, an invalid operation within a batch, concurrent edits, provider failures, and unsigned requests. Verify with live calls that `qwen3:14b` through Ollama, and `openai/gpt-oss-120b` through OpenRouter when a key is available, return data conforming to the schema. With `qwen3:14b`, repeat the multi-card batch several times and record how often it produces valid operations. If it is unreliable, simplify the schema or prompt before moving on.

**Done when.** Chat can answer from the current board and persist supported card changes. Failed batches leave the board intact.

## Part 10. AI sidebar

- [ ] Add a responsive chat sidebar with the existing palette. Show the conversation, message input, pending replies, and errors. Keep the draft and history in the current signed-in view and clear them on logout.
- [ ] Send messages and history to the chat API. Update the displayed board from the saved API response as soon as the assistant changes it.

**Tests.** Cover sending, pending and error states, and applying a returned board in frontend tests. In Playwright, verify a read-only reply, an immediate board refresh after a multi-card change, persistence after browser refresh, logout, and keyboard use of the sidebar. Check the layout at desktop and narrow widths. Run a live smoke test against Ollama with `qwen3:14b` for one board question and one multi-card change. Check that the pending state stays clear while the local model responds.

**Done when.** A signed-in user can chat alongside the board, see the requested card changes immediately, and find them after refresh.
