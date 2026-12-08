import json
from contextlib import closing

import pytest

from backend import assistant
from backend.ai import AIError
from backend.assistant import RESPONSE_FORMAT
from backend.board import BoardSnapshot, read_board, save_board
from backend.db import connect


def operation(action, card_id=None, column_id=None, title=None, details=None, position=None):
    return {
        "action": action, "card_id": card_id, "column_id": column_id,
        "title": title, "details": details, "position": position,
    }


def output(*operations, reply="Done."):
    return json.dumps({"reply": reply, "operations": list(operations)})


@pytest.fixture
def model(monkeypatch):
    """Replace the provider with a scripted reply and record each call."""

    class Model:
        def __init__(self):
            self.reply = output(reply="Nothing to change.")
            self.calls = []
            self.during_call = None

        def __call__(self, messages, response_format=None):
            self.calls.append((messages, response_format))
            if self.during_call:
                self.during_call()
            if isinstance(self.reply, Exception):
                raise self.reply
            return self.reply

    fake = Model()
    monkeypatch.setattr(assistant.ai, "chat", fake)
    return fake


@pytest.fixture
def board_id(board_url):
    return int(board_url.split("/")[3])


@pytest.fixture
def chat_url(board_id):
    return f"/api/boards/{board_id}/chat"


def column_cards(snapshot, column_id):
    return next(column["cardIds"] for column in snapshot["board"]["columns"] if column["id"] == column_id)


def test_requires_a_session(client, model):
    assert client.post("/api/boards/1/chat", json={"message": "Hi"}).status_code == 401
    assert model.calls == []


def test_rejects_an_empty_message(signed_in, board_url, chat_url, model):
    assert signed_in.post(chat_url, json={"message": ""}).status_code == 422


def test_reply_without_changes_leaves_the_board_alone(signed_in, board_url, chat_url, model):
    before = signed_in.get(board_url).json()
    history = [
        {"role": "user", "content": "What is in Backlog?"},
        {"role": "assistant", "content": "Two cards."},
    ]

    response = signed_in.post(chat_url, json={"message": "And in Done?", "history": history})

    assert response.status_code == 200
    assert response.json() == {"reply": "Nothing to change.", "board": None}
    assert signed_in.get(board_url).json() == before

    [(messages, response_format)] = model.calls
    assert response_format == RESPONSE_FORMAT
    assert messages[0]["role"] == "system"
    assert json.loads(messages[0]["content"].split("Board:\n", 1)[1]) == before["board"]
    assert messages[1:] == [*history, {"role": "user", "content": "And in Done?"}]


def test_sends_only_the_most_recent_history(signed_in, board_url, chat_url, model):
    history = [
        {"role": "user" if index % 2 == 0 else "assistant", "content": f"Message {index}"}
        for index in range(30)
    ]

    assert signed_in.post(chat_url, json={"message": "Next", "history": history}).status_code == 200

    [(messages, _)] = model.calls
    assert messages[1:] == [*history[-assistant.HISTORY_LIMIT:], {"role": "user", "content": "Next"}]
    assert messages[1]["role"] == "user"


def test_creates_a_card(signed_in, board_url, chat_url, model):
    model.reply = output(operation("create", column_id="col-review", title="Write tests", details="Cover chat.", position=0))

    saved = signed_in.post(chat_url, json={"message": "Add a card"}).json()["board"]

    assert saved["revision"] == 2
    new_id, *rest = column_cards(saved, "col-review")
    assert rest == ["card-6"]
    assert new_id.startswith("card-")
    assert saved["board"]["cards"][new_id] == {"id": new_id, "title": "Write tests", "details": "Cover chat."}
    assert signed_in.get(board_url).json() == saved


def test_edits_only_the_given_fields(signed_in, board_url, chat_url, model):
    model.reply = output(operation("edit", card_id="card-1", title="New title"))

    saved = signed_in.post(chat_url, json={"message": "Rename it"}).json()["board"]

    assert saved["board"]["cards"]["card-1"] == {
        "id": "card-1",
        "title": "New title",
        "details": "Draft quarterly themes with impact statements and metrics.",
    }


def test_moves_a_card_to_a_position(signed_in, board_url, chat_url, model):
    model.reply = output(operation("move", card_id="card-8", column_id="col-backlog", position=1))

    saved = signed_in.post(chat_url, json={"message": "Move it"}).json()["board"]

    assert column_cards(saved, "col-backlog") == ["card-1", "card-8", "card-2"]
    assert column_cards(saved, "col-done") == ["card-7"]


def test_applies_a_batch_in_one_save(signed_in, board_url, chat_url, model):
    model.reply = output(
        operation("move", card_id="card-1", column_id="col-done"),
        operation("move", card_id="card-2", column_id="col-done"),
        operation("edit", card_id="card-3", details="Ready for review."),
        operation("create", column_id="col-backlog", title="Plan next sprint"),
    )

    response = signed_in.post(chat_url, json={"message": "Tidy up", "history": []})

    saved = response.json()["board"]
    assert saved["revision"] == 2
    assert column_cards(saved, "col-done") == ["card-7", "card-8", "card-1", "card-2"]
    [new_id] = column_cards(saved, "col-backlog")
    assert saved["board"]["cards"][new_id]["title"] == "Plan next sprint"
    assert saved["board"]["cards"]["card-3"]["details"] == "Ready for review."
    assert signed_in.get(board_url).json() == saved


@pytest.mark.parametrize(
    ("reply", "detail"),
    [
        ("not json", "could not be read"),
        (json.dumps({"reply": "Done."}), "could not be read"),
        (output(operation("delete", card_id="card-1")), "could not be read"),
        (output(operation("move", card_id="card-1", column_id="col-backlog", position=-1)), "could not be read"),
        (output(operation("edit", card_id="card-99", title="X")), "unknown card: card-99"),
        (output(operation("move", card_id="card-1", column_id="col-later")), "unknown column: col-later"),
        (output(operation("create", column_id="col-backlog", title=" ")), "leave the board invalid"),
        (
            output(
                operation("move", card_id="card-1", column_id="col-done"),
                operation("edit", card_id="card-99", title="X"),
            ),
            "unknown card: card-99",
        ),
    ],
)
def test_invalid_output_leaves_the_board_intact(signed_in, board_url, chat_url, model, reply, detail):
    before = signed_in.get(board_url).json()
    model.reply = reply

    response = signed_in.post(chat_url, json={"message": "Change things"})

    assert response.status_code == 502
    assert detail in response.json()["detail"]
    assert signed_in.get(board_url).json() == before


def test_provider_failure_is_reported(signed_in, board_url, chat_url, model):
    model.reply = AIError("Could not reach Ollama at http://localhost:11434/v1.")

    response = signed_in.post(chat_url, json={"message": "Hi"})

    assert response.status_code == 502
    assert response.json()["detail"] == "Could not reach Ollama at http://localhost:11434/v1."


def test_user_edit_during_the_request_wins(signed_in, board_url, chat_url, model, database_path, board_id):
    model.reply = output(operation("move", card_id="card-1", column_id="col-done"))

    def user_renames_backlog():
        with closing(connect(database_path)) as connection:
            current = read_board(connection, 1, board_id)
            current.board.columns[0].title = "Ideas"
            save_board(connection, 1, board_id, BoardSnapshot(revision=current.revision, board=current.board))

    model.during_call = user_renames_backlog

    response = signed_in.post(chat_url, json={"message": "Finish card 1"})

    assert response.status_code == 409
    saved = signed_in.get(board_url).json()
    assert saved["revision"] == 2
    assert saved["board"]["columns"][0]["title"] == "Ideas"
    assert column_cards(saved, "col-backlog") == ["card-1", "card-2"]


def test_chat_uses_the_requested_board(signed_in, model):
    created = signed_in.post("/api/boards", json={"name": "Empty"}).json()
    model.reply = output(operation("create", column_id="col-done", title="Only card"))

    response = signed_in.post(f"/api/boards/{created['id']}/chat", json={"message": "Add one"})

    [(messages, _)] = model.calls
    assert json.loads(messages[0]["content"].split("Board:\n", 1)[1])["cards"] == {}
    saved = response.json()["board"]
    assert [card["title"] for card in saved["board"]["cards"].values()] == ["Only card"]
    assert [board["cardCount"] for board in signed_in.get("/api/boards").json()] == [8, 1]


def test_chat_cannot_reach_another_users_board(signed_in, board_url, new_user, model):
    other = new_user("eve")
    demo_id = board_url.split("/")[3]

    response = other.post(f"/api/boards/{demo_id}/chat", json={"message": "Show me"})

    assert response.status_code == 404
    assert model.calls == []
