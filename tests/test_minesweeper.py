import random

import pytest

from app import create_app
from games.minesweeper.board import SIZE_DICT, Minesweeper


@pytest.fixture
def client():
    random.seed(1)
    return create_app().test_client()


def post(client, action, **data):
    return client.post(f"/minesweeper/{action}", json=data)


class Player:
    """Plays like the page does: keeps the saved game and sends it with every move."""

    def __init__(self, client, size):
        self.client = client
        self.reply = post(client, "new", size=size).get_json()

    def dig(self, row, column):
        self.reply = post(self.client, "dig", saved=self.reply["saved"], tile=[row, column]).get_json()
        return self.reply

    def dig_ai(self):
        self.reply = post(self.client, "dig_ai", saved=self.reply["saved"]).get_json()
        return self.reply


@pytest.mark.parametrize("action", ["dig", "dig_ai"])
def test_move_without_a_game_gives_a_message(client, action):
    reply = post(client, action, tile=[0, 0])
    assert reply.status_code == 400
    assert "size" in reply.get_json()["error"]


@pytest.mark.parametrize("size", ["huge", None, ["small"], {}])
def test_unknown_size_is_refused(client, size):
    assert post(client, "new", size=size).status_code == 400


@pytest.mark.parametrize("size", SIZE_DICT)
def test_new_board_is_covered_and_first_dig_is_safe(client, size):
    rows, columns, _ = SIZE_DICT[size]
    player = Player(client, size)
    assert player.reply["board"] == [[None] * columns for _ in range(rows)]

    reply = player.dig(0, 0)
    assert reply["result"] != -1
    assert reply["board"][0][0] == 0


@pytest.mark.parametrize("win", [True, False], ids=["win", "loss"])
@pytest.mark.parametrize("size", SIZE_DICT)
def test_finished_game_stays_finished(client, size, win):
    """Asking for a move after the end used to leave the server in an endless loop."""
    player = Player(client, size)
    mines = player.dig(0, 0)["saved"]["mines"]
    if win:
        rows, columns, _ = SIZE_DICT[size]
        for tile in ([r, c] for r in range(rows) for c in range(columns)):
            if tile not in mines and player.reply["result"] == 0:
                player.dig(*tile)
    else:
        player.dig(*mines[0])

    end = player.reply
    assert end["result"] == (1 if win else -1)
    for reply in (player.dig_ai(), player.dig(0, 0)):
        assert (reply["board"], reply["result"]) == (end["board"], end["result"])


@pytest.mark.parametrize("size", SIZE_DICT)
def test_ai_plays_a_whole_game_and_explains_each_move(client, size):
    player = Player(client, size)
    while player.reply["result"] == 0:
        before = player.reply["board"]
        reply = player.dig_ai()
        assert reply["board"] != before  # It always opens a covered tile
        assert reply["reason"].startswith("Row ")
        assert all(tile in reply["saved"]["mines"] for tile in reply["ai_flagged"])


def test_players_do_not_share_a_board(client):
    one, two = Player(client, "small"), Player(client, "large")
    one.dig(0, 0)
    assert two.dig(5, 5)["saved"]["size"] == "large"
    assert one.dig_ai()["saved"]["size"] == "small"
    assert one.reply["saved"]["mines"] != two.reply["saved"]["mines"]


@pytest.mark.parametrize(
    "change",
    [
        {"size": "huge"},
        {"size": []},
        {"mines": []},  # Tiles are open, so there must be mines
        {"mines": [[0, 0]] * 10},  # The same mine ten times
        {"mines": [[-1, 0]]},
        {"mines": None},
        {"opened": [[8, 0]]},
        {"opened": [["0", 0]]},
        {"opened": [[0]]},
        {"opened": 5},
    ],
)
def test_changed_saved_game_is_refused(client, change):
    player = Player(client, "small")
    saved = {**player.dig(0, 0)["saved"], **change}
    for action in ("dig", "dig_ai"):
        reply = post(client, action, saved=saved, tile=[0, 0])
        assert reply.status_code == 400
        assert reply.get_json()["error"]


@pytest.mark.parametrize("tile", [None, [], [0], [0, 8], [-1, 0], [0.5, 0], [True, 0], "0 0"])
def test_dig_outside_the_board_is_refused(client, tile):
    saved = Player(client, "small").reply["saved"]
    assert post(client, "dig", saved=saved, tile=tile).status_code == 400


@pytest.mark.parametrize("action", ["new", "dig", "dig_ai", "advise"])
@pytest.mark.parametrize("body", ["", "[]", "5", "{", "[" * 60_000], ids=["empty", "list", "number", "broken", "deep"])
def test_request_that_is_not_a_game_is_refused(client, action, body):
    reply = client.post(f"/minesweeper/{action}", data=body, content_type="application/json")
    assert reply.status_code == 400
    assert reply.get_json()["error"]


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

    player = Player(client, "large")
    player.dig_ai()
    assert "a guess" in player.dig_ai()["reason"]
