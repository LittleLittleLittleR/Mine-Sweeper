import random
from concurrent.futures import ThreadPoolExecutor

import pytest

from app import create_app
from games.minesweeper import routes
from games.minesweeper.board import SIZE_DICT, Minesweeper


@pytest.fixture
def client(monkeypatch):
    random.seed(1)
    monkeypatch.setattr(routes, "match", None)
    return create_app().test_client()


def post(client, action, **data):
    return client.post(f"/minesweeper/{action}", json=data)


@pytest.mark.parametrize("action", ["resume", "dig", "flag", "dig_ai"])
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


@pytest.mark.parametrize("size", SIZE_DICT)
def test_board_has_exactly_the_stated_mines(size):
    for _ in range(50):
        board = Minesweeper(size)
        board.turn(0, 0)
        assert len(set(board.bomb_lst)) == board.bombs


def test_no_win_while_a_zero_is_covered():
    board = Minesweeper("small")
    board.initialise(0, 0)
    for row in board.board:
        for cell in row:
            cell.uncover = cell.value > 0
    assert not board.check_win()


def test_ai_always_opens_a_covered_tile_and_explains(client):
    post(client, "initialise", size="medium")
    before, result = [[None] * 16] * 16, 0
    while result == 0:
        reply = post(client, "dig_ai").get_json()
        assert reply["board"] != before
        assert reply["reason"].startswith("Row ")
        before, result = reply["board"], reply["result"]


def test_both_kinds_of_flag_survive_every_move(client):
    post(client, "initialise", size="large")
    post(client, "dig", coords="0 0")
    row, column = routes.match.board.bomb_lst[0]
    post(client, "flag", coords=f"{row} {column}", flagged=True)
    ai_flags = []
    while not ai_flags:
        reply = post(client, "dig_ai").get_json()
        assert reply["result"] == 0
        ai_flags = reply["ai_flagged"]
    assert reply["flagged"] == [[row, column]]

    safe = next([r, c] for r, c, chance in reply["chances"] if chance == "0")
    reply = post(client, "dig", coords=f"{safe[0]} {safe[1]}").get_json()
    assert reply["flagged"] == [[row, column]]
    assert sorted(reply["ai_flagged"]) == sorted(ai_flags)


def test_helper_page_opens(client):
    assert client.get("/minesweeper/helper").status_code == 200


def test_helper_gives_the_safe_tile_and_the_reason(client):
    # The 1 touches a single covered tile, so that is the mine and the last tile is safe
    reply = post(client, "advise", board=[[None, 1, 0, None]], mines=1).get_json()
    assert reply["tile"] == [0, 3]
    assert "0 at row 1, column 3 touches no mines" in reply["reason"]
    assert [0, 0, "100"] in reply["chances"]


@pytest.mark.parametrize(
    "board, mines",
    [
        ([[None, 5]], 1),  # No layout fits
        ([[0, 0]], 0),  # Nothing left to dig
        ([[None], [None, None]], 1),  # Uneven rows
        ([[None, 9]], 1),
        ([], 1),
        ([[None]], None),
        ([[None] * 31], 1),
    ],
)
def test_helper_explains_a_board_it_cannot_use(client, board, mines):
    reply = post(client, "advise", board=board, mines=mines)
    assert reply.status_code == 400
    assert reply.get_json()["error"]


def test_too_many_layouts_to_count(client, monkeypatch):
    monkeypatch.setattr("games.minesweeper.solver.MAX_STEPS", 0)
    reply = post(client, "advise", board=[[None, 1, None]], mines=1)
    assert "too many possibilities" in reply.get_json()["error"]

    post(client, "initialise", size="large")
    post(client, "dig_ai")
    assert "a guess" in post(client, "dig_ai").get_json()["reason"]


def test_moves_at_the_same_time_take_turns(client):
    """An AI move used to dig blindly if another move was still being worked out."""
    def one_move(_):
        return post(client.application.test_client(), "dig_ai").get_json()["reason"]

    with ThreadPoolExecutor(8) as pool:
        for _ in range(5):
            post(client, "initialise", size="large")
            assert not any("a guess" in reason for reason in pool.map(one_move, range(100)))


def test_board_is_still_there_after_leaving_the_page(client):
    post(client, "initialise", size="small")
    left = post(client, "dig_ai").get_json()
    assert post(client, "resume").get_json() == left
