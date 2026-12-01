# SQLite board design

Proposed for the MVP. Each user has one board. SQLite stores its columns, cards, and card order as a single JSON document.

## Tables

```sql
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE
) STRICT;

CREATE TABLE IF NOT EXISTS boards (
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
    document TEXT NOT NULL CHECK (json_valid(document)),
    revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1)
) STRICT;
```

`users.id` identifies the owner. `boards.user_id` must reference an existing user and can occur only once. Enable `PRAGMA foreign_keys = ON` on each connection before starting any transaction. SQLite checks JSON syntax. FastAPI checks the shape and relationships before saving. [Foreign keys](https://www.sqlite.org/foreignkeys.html) · [JSON functions](https://www.sqlite.org/json1.html) · [Strict tables](https://www.sqlite.org/stricttables.html)

Part 4's demo login stays in place. FastAPI resolves the username returned by `require_user` to `users.id` for each board read or write. The database stores usernames and ownership. Demo credentials and session tokens stay in the authentication code and server memory, respectively.

## Board document

This example shows the existing frontend shape with two cards.

```json
{
  "columns": [
    { "id": "col-backlog", "title": "Backlog", "cardIds": ["card-1"] },
    { "id": "col-discovery", "title": "Discovery", "cardIds": ["card-3"] },
    { "id": "col-progress", "title": "In Progress", "cardIds": [] },
    { "id": "col-review", "title": "Review", "cardIds": [] },
    { "id": "col-done", "title": "Done", "cardIds": [] }
  ],
  "cards": {
    "card-1": {
      "id": "card-1",
      "title": "Align roadmap themes",
      "details": "Draft quarterly themes."
    },
    "card-3": {
      "id": "card-3",
      "title": "Prototype analytics view",
      "details": "Sketch the dashboard layout."
    }
  }
}
```

- Require the five column IDs in the order shown. Column titles are strings and can be renamed, including cleared, as in the current UI.
- Require a card map keyed by nonempty string IDs. Every card's `id` must match its map key. Each card needs a nonblank string title and a string `details` value, which may be empty.
- Each `cardIds` is an ordered array of string IDs. Across all five arrays, each ID occurs exactly once and the set of IDs equals the keys of `cards`. An empty board has five empty arrays and an empty card map.

For example, rename Backlog to Ideas by changing only its title. Edit the roadmap card by changing its entry in `cards`. Move it to the end of Discovery by removing `card-1` from the Backlog array and appending it to Discovery, whose order becomes `["card-3", "card-1"]`.

## First run and restart

At FastAPI startup, open the configured database and initialize the tables and demo user `user` in one transaction. If that user has no board, insert a copy of the full five-column, eight-card demo board at revision 1. Use conflict handling on username and board owner so subsequent startups preserve the stored document and revision. Part 6 will add the initial seed to the backend.

Docker sets `DATABASE_PATH` to `/data/db.sqlite3`. The existing `board-data` volume mounts at `/data` and survives the project's stop and start scripts. Outside Docker, default to `backend/db.sqlite3`, resolved from the backend directory.

## Reads and writes

`GET /api/board` returns the signed-in user's `{ "revision": 1, "board": { … } }`. `PUT /api/board` accepts the same shape with the revision the client read and a replacement board. Derive ownership from the session, validate the entire replacement, and save it with one conditional update.

```sql
UPDATE boards
SET document = :document, revision = revision + 1
WHERE user_id = :user_id AND revision = :expected_revision
RETURNING revision;
```

Commit before returning the new revision and saved board. If no row matches because another write advanced the revision, return HTTP 409. The client can fetch the latest board. For example, if two tabs both read revision 1, the first save succeeds at revision 2 and a save from the other tab with revision 1 leaves the board at revision 2. [SQLite RETURNING](https://www.sqlite.org/lang_returning.html)

For AI changes, read the board and revision before calling OpenRouter. Apply the proposed batch in memory, validate the resulting board, and use the same conditional update. A batch that loses a race with a user edit is discarded and the API reports the conflict. The database connection and transaction can be closed while waiting for OpenRouter.
