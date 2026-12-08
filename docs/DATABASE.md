# SQLite design

Each user owns any number of boards. SQLite stores each board's columns, cards, and card order as one JSON document. `backend/db.py` holds the schema and its migration.

## Tables

```sql
CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL DEFAULT ''
) STRICT;

CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE boards (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    document TEXT NOT NULL CHECK (json_valid(document)),
    revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
```

Every connection turns on `PRAGMA foreign_keys`, so deleting a user deletes their sessions and boards. SQLite checks JSON syntax. FastAPI checks the document's shape before saving. [Foreign keys](https://www.sqlite.org/foreignkeys.html) · [JSON functions](https://www.sqlite.org/json1.html) · [Strict tables](https://www.sqlite.org/stricttables.html)

## Accounts and sessions

Usernames are stored in lowercase and must be 3 to 32 letters, digits, dots, dashes, or underscores. Passwords need at least 8 characters and are stored as `scrypt$<salt>$<hash>` with a random 16-byte salt (`n=2**14, r=8, p=1`). An empty `password_hash` matches no password.

Signing in stores the SHA-256 hash of a random token and sends the token in an HTTP-only, `SameSite=Strict` cookie scoped to `/api`. A session lasts 30 days from sign-in. Sessions survive restarts. Signing out deletes the row. Changing the password deletes the user's other sessions.

## Board document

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
    "card-1": { "id": "card-1", "title": "Align roadmap themes", "details": "Draft quarterly themes." },
    "card-3": { "id": "card-3", "title": "Prototype analytics view", "details": "Sketch the dashboard layout." }
  }
}
```

- Every board has the five column IDs in the order shown. Column titles can be renamed, including cleared.
- Every card's `id` matches its map key, its title is not blank, and `details` is a string, which may be empty.
- Across all five `cardIds` arrays, each card ID occurs exactly once and the set of IDs equals the keys of `cards`.

A new board starts with the five default column titles and no cards.

## Startup and migration

At startup FastAPI opens the database in one transaction and reads `PRAGMA user_version`.

- A new file gets the schema above and version 2.
- A version 1 database (one board per user and no passwords, identified by its `users` table and version 0) gains `password_hash` and `sessions`. Its boards are copied into the new `boards` table as "My board", keeping document and revision.
- The demo user `user` is created with password `password` and the "Product launch" board from `backend/seed-board.json` if it does not exist. A demo user without a password, as after a version 1 upgrade, gets that password. Later startups change nothing.

Docker sets `DATABASE_PATH` to `/data/db.sqlite3` on the `board-data` volume. Outside Docker the default is `backend/db.sqlite3`.

## Reads and writes

`GET /api/boards` lists the user's boards with `id`, `name`, `revision`, `cardCount`, and `updatedAt`. `POST`, `PATCH`, and `DELETE` create, rename, and delete them. Renaming does not change the revision.

`GET /api/boards/{id}/content` returns `{ "revision": 1, "board": { … } }`. `PUT` accepts the same shape with the revision the client read. A board belonging to another user is reported as missing (404).

```sql
UPDATE boards
SET document = :document, revision = revision + 1, updated_at = CURRENT_TIMESTAMP
WHERE id = :board_id AND user_id = :user_id AND revision = :expected_revision
RETURNING revision;
```

If no row matches because another write advanced the revision, the API returns HTTP 409 and the client reloads. For chat changes, the server reads the board and revision before calling the AI provider and saves with the same statement, so a batch that loses a race with a user edit is discarded. [SQLite RETURNING](https://www.sqlite.org/lang_returning.html)
