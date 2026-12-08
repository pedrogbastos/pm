import json
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from copy import deepcopy
from pathlib import Path
from threading import Barrier

import pytest
from fastapi.testclient import TestClient

from backend.board import COLUMN_IDS, COLUMN_TITLES
from backend.main import app

SEED = json.loads(Path(__file__).parents[1].joinpath("seed-board.json").read_text(encoding="utf-8"))


def test_first_start_creates_demo_board(signed_in, board_url, database_path):
    assert database_path.is_file()
    [summary] = signed_in.get("/api/boards").json()
    assert summary["name"] == "Product launch"
    assert summary["revision"] == 1
    assert summary["cardCount"] == 8

    response = signed_in.get(board_url)

    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    initial = response.json()
    assert initial["revision"] == 1
    assert tuple(column["id"] for column in initial["board"]["columns"]) == COLUMN_IDS
    assert initial["board"] == SEED


def test_requires_a_session(client):
    for method, url in [
        ("GET", "/api/boards"),
        ("POST", "/api/boards"),
        ("PATCH", "/api/boards/1"),
        ("DELETE", "/api/boards/1"),
        ("GET", "/api/boards/1/content"),
        ("PUT", "/api/boards/1/content"),
    ]:
        assert client.request(method, url, json={}).status_code == 401, (method, url)


def test_saves_card_mutations_and_order(signed_in, board_url):
    replacement = signed_in.get(board_url).json()
    board = replacement["board"]
    backlog, discovery, *_ = board["columns"]
    backlog["title"] = ""
    backlog["cardIds"] = ["new"]
    discovery["cardIds"] = ["card-1", "card-3"]
    board["cards"]["card-1"].update(title="Updated roadmap", details="")
    del board["cards"]["card-2"]
    board["cards"]["new"] = {"id": "new", "title": "New card", "details": "Notes"}

    response = signed_in.put(board_url, json=replacement)

    assert response.status_code == 200
    expected = {"revision": 2, "board": board}
    assert response.json() == expected
    assert signed_in.get(board_url).json() == expected


def test_accepts_an_empty_board(signed_in, board_url):
    replacement = signed_in.get(board_url).json()
    replacement["board"]["cards"] = {}
    for column in replacement["board"]["columns"]:
        column["cardIds"] = []

    response = signed_in.put(board_url, json=replacement)

    assert response.status_code == 200
    assert signed_in.get(board_url).json() == {"revision": 2, "board": replacement["board"]}


@pytest.mark.parametrize(
    ("path", "value"),
    [
        (("revision",), 0),
        (("revision",), 2**63),
        (("revision",), "1"),
        (("board", "columns"), []),
        (("board", "columns", 0, "id"), "col-added"),
        (("board", "columns", 0, "cardIds"), ["card-1", "card-1"]),
        (("board", "columns", 0, "cardIds"), ["card-1"]),
        (("board", "columns", 1, "cardIds"), ["card-1", "card-3"]),
        (("board", "columns", 1, "cardIds"), ["missing"]),
        (("board", "cards", "card-1", "id"), "mismatch"),
        (("board", "cards", "card-1", "title"), "   "),
        (("board", "cards", "card-1", "details"), 123),
    ],
)
def test_rejects_invalid_document_without_saving(signed_in, board_url, path, value):
    saved = signed_in.get(board_url).json()
    replacement = deepcopy(saved)
    field = replacement
    for key in path[:-1]:
        field = field[key]
    field[path[-1]] = value

    response = signed_in.put(board_url, json=replacement)

    assert response.status_code == 422
    assert signed_in.get(board_url).json() == saved


def test_older_revision_does_not_overwrite_newer_board(signed_in, board_url):
    old = signed_in.get(board_url).json()
    latest = deepcopy(old)
    latest["board"]["columns"][0]["title"] = "Ideas"
    saved = signed_in.put(board_url, json=latest)
    assert saved.status_code == 200

    stale = signed_in.put(board_url, json=old)

    assert stale.status_code == 409
    assert signed_in.get(board_url).json() == saved.json()


def test_only_one_concurrent_write_can_use_the_same_revision(signed_in, board_url):
    original = signed_in.get(board_url).json()
    ready = Barrier(2, timeout=5)

    def update(title):
        body = deepcopy(original)
        body["board"]["columns"][0]["title"] = title
        ready.wait()
        return signed_in.put(board_url, json=body)

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(update, ["First", "Second"]))

    assert sorted(result.status_code for result in results) == [200, 409]
    saved = next(result.json() for result in results if result.status_code == 200)
    assert saved["revision"] == 2
    assert signed_in.get(board_url).json() == saved


def test_restart_preserves_board_revision_and_session(database_path):
    with TestClient(app) as first:
        assert first.post("/api/auth/login", json={"username": "user", "password": "password"}).status_code == 204
        [summary] = first.get("/api/boards").json()
        url = f"/api/boards/{summary['id']}/content"
        replacement = first.get(url).json()
        replacement["board"]["columns"][0]["title"] = "Ideas"
        saved = first.put(url, json=replacement)
        assert saved.status_code == 200
        cookies = dict(first.cookies)

    with TestClient(app, cookies=cookies) as restarted:
        assert restarted.get(url).json() == saved.json()
        assert len(restarted.get("/api/boards").json()) == 1


def test_creates_lists_renames_and_deletes_boards(signed_in):
    created = signed_in.post("/api/boards", json={"name": "  Website redesign  "})

    assert created.status_code == 201
    board = created.json()
    assert board["name"] == "Website redesign"
    assert board["revision"] == 1
    assert board["cardCount"] == 0
    content = signed_in.get(f"/api/boards/{board['id']}/content").json()
    assert content["board"]["cards"] == {}
    assert [column["title"] for column in content["board"]["columns"]] == list(COLUMN_TITLES)
    assert [item["name"] for item in signed_in.get("/api/boards").json()] == ["Product launch", "Website redesign"]

    renamed = signed_in.patch(f"/api/boards/{board['id']}", json={"name": "Site refresh"})
    assert renamed.status_code == 200
    assert renamed.json()["name"] == "Site refresh"
    assert renamed.json()["revision"] == 1

    assert signed_in.delete(f"/api/boards/{board['id']}").status_code == 204
    assert [item["name"] for item in signed_in.get("/api/boards").json()] == ["Product launch"]
    assert signed_in.get(f"/api/boards/{board['id']}/content").status_code == 404
    assert signed_in.delete(f"/api/boards/{board['id']}").status_code == 404


def test_saving_updates_the_summary(signed_in, board_url):
    snapshot = signed_in.get(board_url).json()
    snapshot["board"]["columns"][0]["cardIds"] = ["card-1"]
    del snapshot["board"]["cards"]["card-2"]
    assert signed_in.put(board_url, json=snapshot).status_code == 200

    [summary] = signed_in.get("/api/boards").json()
    assert summary["revision"] == 2
    assert summary["cardCount"] == 7


@pytest.mark.parametrize("name", ["", "   ", "x" * 81])
def test_rejects_invalid_board_names(signed_in, name):
    assert signed_in.post("/api/boards", json={"name": name}).status_code == 422
    [board] = signed_in.get("/api/boards").json()
    assert signed_in.patch(f"/api/boards/{board['id']}", json={"name": name}).status_code == 422


def test_users_cannot_reach_each_others_boards(signed_in, board_url, new_user):
    other = new_user("second")
    [other_board] = other.get("/api/boards").json()
    other_url = f"/api/boards/{other_board['id']}/content"
    demo_id = board_url.split("/")[3]
    demo_before = signed_in.get(board_url).json()
    other_before = other.get(other_url).json()

    assert other.get(board_url).status_code == 404
    assert other.put(board_url, json=demo_before).status_code == 404
    assert other.patch(f"/api/boards/{demo_id}", json={"name": "Taken"}).status_code == 404
    assert other.delete(f"/api/boards/{demo_id}").status_code == 404
    assert signed_in.get(other_url).status_code == 404
    assert signed_in.put(other_url, json=other_before).status_code == 404

    assert signed_in.get(board_url).json() == demo_before
    assert other.get(other_url).json() == other_before
    assert [board["name"] for board in signed_in.get("/api/boards").json()] == ["Product launch"]


def test_upgrades_a_version_1_database(database_path):
    board = deepcopy(SEED)
    board["columns"][0]["title"] = "Ideas from version 1"
    database_path.parent.mkdir(parents=True)
    with closing(sqlite3.connect(database_path)) as connection:
        connection.executescript(
            """
            CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE) STRICT;
            CREATE TABLE boards (
                user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
                document TEXT NOT NULL CHECK (json_valid(document)),
                revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1)
            ) STRICT;
            """
        )
        connection.execute("INSERT INTO users (username) VALUES ('user')")
        connection.execute("INSERT INTO boards (user_id, document, revision) VALUES (1, ?, 7)", (json.dumps(board),))
        connection.commit()

    for _ in range(2):
        with TestClient(app) as client:
            assert client.post("/api/auth/login", json={"username": "user", "password": "password"}).status_code == 204
            [summary] = client.get("/api/boards").json()
            assert summary["name"] == "My board"
            assert client.get(f"/api/boards/{summary['id']}/content").json() == {"revision": 7, "board": board}

    with closing(sqlite3.connect(database_path)) as connection:
        assert connection.execute("PRAGMA user_version").fetchone() == (2,)
