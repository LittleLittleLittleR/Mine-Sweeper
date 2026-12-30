import random

import pytest

from app import create_app
from games.minesweeper import routes
from games.minesweeper.board import SIZE_DICT


@pytest.fixture
def client(monkeypatch):
    random.seed(1)
    monkeypatch.setattr(routes, "match", None)
    return create_app().test_client()


def post(client, action, **data):
    return client.post(f"/minesweeper/{action}", json=data)


@pytest.mark.parametrize("action", ["dig", "flag", "dig_ai"])
def test_move_before_choosing_a_size_gives_a_message(client, action):
    reply = post(client, action, coords="0 0", flagged=True)
    assert reply.status_code == 409
    assert "size" in reply.get_json()["error"]


def test_unknown_size_is_refused(client):
    assert post(client, "initialise", size="huge").status_code == 400


@pytest.mark.parametrize("size", SIZE_DICT)
def test_new_board_is_covered_and_first_dig_is_safe(client, size):
    rows, columns, _ = SIZE_DICT[size]
    board = post(client, "initialise", size=size).get_json()["board"]
    assert board == [[None] * columns for _ in range(rows)]

    reply = post(client, "dig", coords="0 0").get_json()
    assert reply["result"] != -1
    assert reply["board"][0][0] == 0
    assert [0, 0] in reply["uncovered"]


def test_flag_and_unflag(client):
    post(client, "initialise", size="small")
    assert post(client, "flag", coords="3 4", flagged=True).get_json()["flagged"] == [[3, 4]]
    assert post(client, "flag", coords="3 4", flagged=False).get_json()["flagged"] == []


def finish(client, size, win):
    """Play to a chosen ending by looking at where the mines are."""
    post(client, "initialise", size=size)
    reply = post(client, "dig", coords="0 0").get_json()
    mines = routes.match.board.bomb_lst
    if not win:
        row, column = mines[0]
        return post(client, "dig", coords=f"{row} {column}").get_json()

    rows, columns, _ = SIZE_DICT[size]
    for row in range(rows):
        for column in range(columns):
            if (row, column) not in mines and reply["result"] == 0:
                reply = post(client, "dig", coords=f"{row} {column}").get_json()
    return reply


@pytest.mark.parametrize("win", [True, False], ids=["win", "loss"])
@pytest.mark.parametrize("size", SIZE_DICT)
def test_finished_game_stays_finished(client, size, win):
    """Asking for a move after the end used to leave the server in an endless loop."""
    end = finish(client, size, win)
    assert end["result"] == (1 if win else -1)

    for action in ("dig_ai", "dig"):
        reply = post(client, action, coords="0 0").get_json()
        assert (reply["board"], reply["result"]) == (end["board"], end["result"])


@pytest.mark.parametrize("size", SIZE_DICT)
def test_ai_plays_a_whole_game(client, size):
    post(client, "initialise", size=size)
    for _ in range(2000):
        if post(client, "dig_ai").get_json()["result"] != 0:
            return
    pytest.fail("The AI did not finish the game")
