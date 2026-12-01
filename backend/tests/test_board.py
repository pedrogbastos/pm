from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from threading import Barrier

import pytest
from fastapi.testclient import TestClient

from backend.board import COLUMN_IDS, initialize_database
from backend.main import app, session_cookie_name, sessions

BOARD_URL = "/api/board"


def sign_in(client):
    response = client.post("/api/auth/login", json={"username": "user", "password": "password"})
    assert response.status_code == 204


@pytest.fixture
def signed_in(client):
    sign_in(client)
    yield client
    client.post("/api/auth/logout")


def test_first_start_creates_demo_board(signed_in, database_path):
    assert database_path.is_file()
    response = signed_in.get(BOARD_URL)

    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    initial = response.json()
    assert initial["revision"] == 1
    assert tuple(column["id"] for column in initial["board"]["columns"]) == COLUMN_IDS
    assert initial["board"]["columns"][0]["cardIds"] == ["card-1", "card-2"]
    assert len(initial["board"]["cards"]) == 8


def test_requires_a_session_to_read_or_write(client):
    assert client.get(BOARD_URL).status_code == 401
    assert client.put(BOARD_URL, json={}).status_code == 401
    client.cookies.set(session_cookie_name, "forged-token")
    assert client.get(BOARD_URL).status_code == 401


def test_saves_card_mutations_and_order(signed_in):
    replacement = signed_in.get(BOARD_URL).json()
    board = replacement["board"]
    backlog, discovery, *_ = board["columns"]
    backlog["title"] = ""
    backlog["cardIds"] = ["new"]
    discovery["cardIds"] = ["card-1", "card-3"]
    board["cards"]["card-1"].update(title="Updated roadmap", details="")
    del board["cards"]["card-2"]
    board["cards"]["new"] = {"id": "new", "title": "New card", "details": "Notes"}

    response = signed_in.put(BOARD_URL, json=replacement)

    assert response.status_code == 200
    expected = {"revision": 2, "board": board}
    assert response.json() == expected
    assert signed_in.get(BOARD_URL).json() == expected


def test_accepts_an_empty_board(signed_in):
    replacement = signed_in.get(BOARD_URL).json()
    replacement["board"]["cards"] = {}
    for column in replacement["board"]["columns"]:
        column["cardIds"] = []

    response = signed_in.put(BOARD_URL, json=replacement)

    assert response.status_code == 200
    assert signed_in.get(BOARD_URL).json() == {"revision": 2, "board": replacement["board"]}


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
def test_rejects_invalid_document_without_saving(signed_in, path, value):
    saved = signed_in.get(BOARD_URL).json()
    replacement = deepcopy(saved)
    field = replacement
    for key in path[:-1]:
        field = field[key]
    field[path[-1]] = value

    response = signed_in.put(BOARD_URL, json=replacement)

    assert response.status_code == 422
    assert signed_in.get(BOARD_URL).json() == saved


def test_older_revision_does_not_overwrite_newer_board(signed_in):
    old = signed_in.get(BOARD_URL).json()
    latest = deepcopy(old)
    latest["board"]["columns"][0]["title"] = "Ideas"
    saved = signed_in.put(BOARD_URL, json=latest)
    assert saved.status_code == 200

    stale = signed_in.put(BOARD_URL, json=old)

    assert stale.status_code == 409
    assert signed_in.get(BOARD_URL).json() == saved.json()


def test_only_one_concurrent_write_can_use_the_same_revision(signed_in):
    original = signed_in.get(BOARD_URL).json()
    ready = Barrier(2, timeout=5)

    def update(title):
        body = deepcopy(original)
        body["board"]["columns"][0]["title"] = title
        ready.wait()
        return signed_in.put(BOARD_URL, json=body)

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(update, ["First", "Second"]))

    assert sorted(result.status_code for result in results) == [200, 409]
    saved = next(result.json() for result in results if result.status_code == 200)
    assert saved["revision"] == 2
    assert signed_in.get(BOARD_URL).json() == saved


def test_restart_preserves_board_and_revision(database_path):
    with TestClient(app) as first:
        sign_in(first)
        replacement = first.get(BOARD_URL).json()
        replacement["board"]["columns"][0]["title"] = "Ideas"
        saved = first.put(BOARD_URL, json=replacement)
        assert saved.status_code == 200
        first.post("/api/auth/logout")

    with TestClient(app) as restarted:
        sign_in(restarted)
        assert restarted.get(BOARD_URL).json() == saved.json()
        restarted.post("/api/auth/logout")


def test_boards_are_isolated_by_session_user(signed_in, database_path, monkeypatch):
    initialize_database(database_path, "second-user")
    monkeypatch.setitem(sessions, "second-session", "second-user")
    second_session = {"Cookie": f"{session_cookie_name}=second-session"}
    demo_board = signed_in.get(BOARD_URL).json()
    other_board = signed_in.get(BOARD_URL, headers=second_session).json()
    other_board["board"]["columns"][0]["title"] = "Second user's board"
    other_saved = signed_in.put(BOARD_URL, json=other_board, headers=second_session)
    assert other_saved.status_code == 200
    assert signed_in.get(BOARD_URL, params={"username": "second-user"}).json() == demo_board

    demo_board["board"]["columns"][0]["title"] = "Demo user's board"
    demo_saved = signed_in.put(BOARD_URL, params={"username": "second-user"}, json=demo_board)

    assert demo_saved.status_code == 200
    assert signed_in.get(BOARD_URL).json() == demo_saved.json()
    assert signed_in.get(BOARD_URL, headers=second_session).json() == other_saved.json()
