import random
from itertools import product

import pytest

from app import create_app
from games.battleship import solver
from games.battleship.ai_player import choose_shot
from games.battleship.fleet import SHIPS, SIZE, Fleet, get_tiles
from games.battleship.routes import ai_shot
from games.battleship.solver import Chances, ImpossibleBoard, ship_chances

# One ship in each of the rows A, C, E, G and I, starting at column 1
ROWS = [[row, 0, False] for row in (0, 2, 4, 6, 8)]
ALL = {(row, column) for row in range(SIZE) for column in range(SIZE)}


@pytest.fixture
def client():
    random.seed(1)
    return create_app().test_client()


def post(client, action, **data):
    return client.post(f"/battleship/{action}", json=data)


def saved_game(your_shots=(), enemy_shots=()):
    return {
        "you": {"places": ROWS, "shots": [list(tile) for tile in your_shots]},
        "enemy": {"places": ROWS, "shots": [list(tile) for tile in enemy_shots]},
    }


def count_by_hand(misses, hits, afloat, sunk=()):
    """The slow, obvious way: try every combination of places."""
    def places(length):
        for row, column, down in product(range(SIZE), range(SIZE), (True, False)):
            ship = frozenset(get_tiles(length, row, column, down))
            if ship <= ALL:
                yield ship

    choices = [[ship for ship in places(length) if ship <= hits] for length in sunk]
    choices += [
        [ship for ship in places(length) if not ship & misses and not ship <= hits] for length in afloat
    ]
    total, counts = 0, dict.fromkeys(ALL - misses - hits, 0)
    for ships in product(*choices):
        covered = frozenset().union(*ships)
        if len(covered) == sum(map(len, ships)) and hits <= covered:
            total += 1
            for tile in covered - hits:
                counts[tile] += 1
    return {tile: count / total for tile, count in counts.items()}


# Rules

def test_random_fleets_are_allowed():
    for _ in range(200):
        fleet = Fleet.at_random()
        assert fleet.is_allowed()
        assert [len(ship) for ship in fleet.ships] == [length for _, length in SHIPS]


def test_ships_may_touch_but_not_overlap_or_leave_the_board():
    assert Fleet([(row, 0, False) for row in range(5)]).is_allowed()
    assert not Fleet([(0, 0, False), (0, 4, True), *ROWS[2:]]).is_allowed()
    assert not Fleet([(0, 6, False), *ROWS[1:]]).is_allowed()


def test_firing_reports_miss_hit_and_sunk():
    fleet = Fleet(ROWS)
    assert [fleet.fire(tile) for tile in ((9, 9), (8, 0), (8, 1))] == ["miss", "hit", "Destroyer"]
    fleet.fire((0, 0))
    misses, hits, sunk, afloat = fleet.what_the_shooter_sees()
    assert (misses, hits, sunk, afloat) == ({(9, 9)}, {(0, 0)}, {(8, 0), (8, 1)}, [5, 4, 3, 3])


# Chances

@pytest.mark.parametrize(
    "misses, hits, afloat, sunk",
    [
        ([], [], [3], []),
        ([(5, 5)], [(4, 4)], [3, 2], []),
        ([(0, 2)], [(0, 0), (0, 1)], [4, 2], []),
        ([], [(3, 3), (3, 4), (3, 5), (4, 3)], [4], [2]),  # Which hits are the sunk ship's?
        ([], [(3, 3), (3, 4), (3, 5)], [3], [3]),
    ],
)
def test_chances_match_a_count_by_hand(misses, hits, afloat, sunk):
    chances = ship_chances(misses, hits, afloat, sunk)
    assert chances.exact
    assert chances.by_tile == pytest.approx(count_by_hand(frozenset(misses), frozenset(hits), afloat, sunk))


@pytest.mark.parametrize(
    "misses, hits", [([], []), ([(4, 4), (2, 7)], [(5, 5)]), ([(0, 0)], [(5, 5), (5, 6), (8, 1)])]
)
def test_estimate_is_close_to_the_exact_count(monkeypatch, misses, hits):
    ships = [4, 3, 2]
    monkeypatch.setattr(solver, "MAX_STEPS", 10**9)
    solver._ship_chances.cache_clear()
    exact = ship_chances(misses, hits, ships)
    monkeypatch.setattr(solver, "MAX_STEPS", 0)
    monkeypatch.setattr(solver, "MAX_STEPS_RETRY", 0)
    solver._ship_chances.cache_clear()
    estimate = ship_chances(misses, hits, ships)
    solver._ship_chances.cache_clear()

    assert exact.exact and not estimate.exact
    for tile, chance in exact.by_tile.items():
        assert estimate.by_tile[tile] == pytest.approx(chance, abs=0.05)
        assert (chance == 0) == (estimate.by_tile[tile] == 0)


def test_many_hits_close_together():
    """Hardly any random fleet fits these hits, so they have to be counted."""
    hits = [(3, 4), (3, 5), (4, 5), (5, 5), (5, 7), (6, 4), (6, 7), (7, 5), (7, 6), (7, 7), (8, 4), (8, 7)]
    chances = ship_chances([], hits, [5, 4, 3, 3, 2])
    assert chances.exact
    assert chances.by_tile[(6, 5)] == 1


def test_chances_add_up_to_the_tiles_still_hidden():
    for afloat, hits in (([5, 4, 3, 3, 2], []), ([5, 3], [(1, 1)])):
        chances = ship_chances([(9, 9)], hits, afloat)
        assert sum(chances.by_tile.values()) == pytest.approx(sum(afloat) - len(hits), abs=0.2)


def test_impossible_boards():
    with pytest.raises(ImpossibleBoard):
        ship_chances([], [(0, 0), (9, 9)], [5])
    with pytest.raises(ImpossibleBoard):
        ship_chances([], [(0, 0), (0, 1)], [2])  # It would have been sunk


# The AI player

def test_ai_explains_its_choice():
    follow_up = choose_shot(ship_chances([(0, 0)], [(4, 4)], [5, 3]), {(4, 4)})
    assert "follows up the hit at E5" in follow_up.reason
    hunting = choose_shot(ship_chances([], [], [5, 3]), set())
    assert "No damaged ship" in hunting.reason
    assert "certain hit" in choose_shot(Chances({(0, 0): 1, (0, 1): 0.5}, True), set()).reason


def test_ai_does_not_look_at_the_hidden_ships():
    """Two different fleets that look the same so far must get the same shot."""
    other = [(row + 1, 5, False) for row in (0, 2, 4, 6, 8)]
    assert ai_shot(Fleet(ROWS, [(0, 9)])) == ai_shot(Fleet(other, [(0, 9)]))


def test_ai_sinks_fleets_quickly():
    """Random fire needs about 95 shots. The AI takes about 42 on average."""
    random.seed(5)
    for _ in range(2):
        fleet = Fleet.at_random()
        while not fleet.all_sunk():
            fleet.fire(ai_shot(fleet).tile)
        assert len(fleet.shots) < 75


# The game page

def test_new_game_hides_the_enemy_fleet(client):
    reply = post(client, "new").get_json()
    assert all(ship["tiles"] is None for ship in reply["enemy"]["ships"])
    assert all(ship["tiles"] for ship in reply["you"]["ships"])
    assert reply["result"] == 0 and not reply["started"]


def test_a_round_is_one_shot_each(client):
    reply = post(client, "fire", saved=saved_game(), tile=[0, 0]).get_json()
    assert reply["events"][0] == "You fired at A1: a hit!"
    assert reply["events"][1].startswith("The enemy fired at ")
    assert reply["enemy"]["hits"] == [[0, 0]]
    assert len(reply["saved"]["you"]["shots"]) == 1
    assert reply["enemy_reason"] and not reply["your_reason"]


def test_firing_twice_at_a_tile_costs_nothing(client):
    game = saved_game([(9, 9)], [(0, 0)])
    assert post(client, "fire", saved=game, tile=[0, 0]).get_json()["saved"] == game


def test_sinking_names_and_shows_the_ship(client):
    reply = post(client, "fire", saved=saved_game([(9, 9)], [(8, 0)]), tile=[8, 1]).get_json()
    assert reply["events"][0] == "You fired at I2 and sank their destroyer!"
    assert reply["enemy"]["ships"][4] == {"sunk": True, "tiles": [[8, 0], [8, 1]]}


@pytest.mark.parametrize("win", [True, False], ids=["win", "loss"])
def test_finished_game_stays_finished(client, win):
    ships = [tile for ship in Fleet(ROWS).ships for tile in ship]
    if win:
        reply = post(client, "fire", saved=saved_game([(9, 9)], ships[1:]), tile=[0, 0]).get_json()
        assert len(reply["events"]) == 1  # The AI doesn't fire back once its fleet is gone
    else:
        # Every tile but one ship tile has been fired at, so the AI must find it
        shots = sorted(ALL - {(0, 0)})
        reply = post(client, "fire", saved=saved_game(shots, []), tile=[9, 9]).get_json()
        assert "certain hit" in reply["enemy_reason"]
        assert all(ship["tiles"] for ship in reply["enemy"]["ships"])  # Shown at the end
    assert reply["result"] == (1 if win else -1)

    for action in ("fire", "fire_ai"):
        after = post(client, action, saved=reply["saved"], tile=[5, 5]).get_json()
        assert (after["saved"], after["result"]) == (reply["saved"], reply["result"])


def test_ai_plays_a_whole_game_and_explains_each_shot(client):
    reply = post(client, "new").get_json()
    while reply["result"] == 0:
        before = len(reply["saved"]["enemy"]["shots"])
        reply = post(client, "fire_ai", saved=reply["saved"]).get_json()
        assert len(reply["saved"]["enemy"]["shots"]) == before + 1
        assert reply["your_reason"]


def test_ships_can_be_moved_and_turned_before_the_start(client):
    reply = post(client, "place", saved=saved_game(), ship=4, tile=[9, 9], down=False).get_json()
    assert reply["you"]["ships"][4]["tiles"] == [[9, 8], [9, 9]]  # Slides back onto the board
    reply = post(client, "place", saved=saved_game(), ship=0, tile=[9, 9], down=True).get_json()
    assert reply["you"]["ships"][0]["tiles"][0] == [5, 9]

    overlap = post(client, "place", saved=saved_game(), ship=4, tile=[0, 0], down=True)
    assert overlap.status_code == 400
    assert "destroyer would overlap" in overlap.get_json()["error"]
    started = post(client, "place", saved=saved_game([(9, 9)]), ship=4, tile=[9, 9], down=True)
    assert started.status_code == 400


@pytest.mark.parametrize(
    "change",
    [
        {"ship": 5}, {"ship": -1}, {"ship": True}, {"ship": None}, {"down": 1}, {"tile": [10, 0]}, {"tile": None}
    ],
)
def test_bad_place_is_refused(client, change):
    data = {"saved": saved_game(), "ship": 4, "tile": [9, 9], "down": True, **change}
    assert post(client, "place", **data).status_code == 400


@pytest.mark.parametrize(
    "fleet",
    [
        None,
        [],
        {"places": ROWS},
        {"places": ROWS[:4], "shots": []},
        {"places": [[0, 0, False]] * 5, "shots": []},
        {"places": [[0, 9, False], *ROWS[1:]], "shots": []},
        {"places": [[0, 0, 0], *ROWS[1:]], "shots": []},
        {"places": [[-1, 0, False], *ROWS[1:]], "shots": []},
        {"places": [5] * 5, "shots": []},
        {"places": ROWS, "shots": [[0, 10]]},
        {"places": ROWS, "shots": [[0.5, 0]]},
        {"places": ROWS, "shots": 5},
    ],
)
@pytest.mark.parametrize("side", ["you", "enemy"])
@pytest.mark.parametrize("action", ["fire", "fire_ai", "place"])
def test_changed_saved_game_is_refused(client, action, side, fleet):
    reply = post(client, action, saved={**saved_game(), side: fleet}, tile=[0, 0], ship=0, down=True)
    assert reply.status_code == 400
    assert reply.get_json()["error"]


@pytest.mark.parametrize("action", ["new", "place", "fire", "fire_ai", "advise"])
@pytest.mark.parametrize("body", ["", "[]", "5", "{", "[" * 60_000], ids=["empty", "list", "number", "broken", "deep"])
def test_request_that_is_not_a_game_is_refused(client, action, body):
    reply = client.post(f"/battleship/{action}", data=body, content_type="application/json")
    assert reply.status_code == 400


def test_too_many_fleets_to_count(client, monkeypatch):
    def give_up(*args):
        raise solver.TooManyFleets

    monkeypatch.setattr("games.battleship.routes.ship_chances", give_up)
    reply = post(client, "fire_ai", saved=saved_game()).get_json()
    assert "a guess" in reply["your_reason"]
    advice = post(client, "advise", misses=[], hits=[], sunk=[])
    assert "too many possibilities" in advice.get_json()["error"]


# Helper mode

def test_helper_page_opens(client):
    assert client.get("/battleship/helper").status_code == 200


def test_helper_chases_a_hit(client):
    reply = post(client, "advise", misses=[[4, 3]], hits=[[4, 4], [4, 5]], sunk=[]).get_json()
    assert reply["tile"] == [4, 6]
    assert "hit at E6" in reply["reason"]


def test_helper_does_not_chase_a_sunk_ship(client):
    reply = post(client, "advise", misses=[], hits=[[0, 0], [0, 1]], sunk=[4]).get_json()
    assert "No damaged ship" in reply["reason"]


@pytest.mark.parametrize(
    "change, message",
    [
        ({"sunk": [0]}, "sunk ships cover 5 tiles, but the board has 1 hit."),
        ({"sunk": [0, 1, 2, 3, 4]}, "Every ship is sunk"),
        ({"hits": [[row, column] for row in range(0, 9, 2) for column in range(0, 9, 2)]}, "No fleet fits"),
        ({"hits": [[r, c] for r in range(SIZE) for c in range(SIZE)]}, "No fleet fits"),
        ({"misses": [[0, 0]]}, "could not read"),  # Also a hit
        ({"sunk": [5]}, "could not read"),
        ({"sunk": None}, "could not read"),
        ({"hits": [[10, 0]]}, "not on the board"),
        ({"misses": None}, "missing"),
    ],
)
def test_helper_explains_a_board_it_cannot_use(client, change, message):
    reply = post(client, "advise", **{"misses": [], "hits": [[0, 0]], "sunk": [], **change})
    assert reply.status_code == 400
    assert message in reply.get_json()["error"]
