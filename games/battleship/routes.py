"""The web pages of battleship.

The rules are in fleet.py, the AI player is in ai_player.py and the maths is in solver.py.
"""

from flask import Blueprint, jsonify, render_template

from ..web import BadRequest, chance_labels, explain, read_json, read_tiles
from .ai_player import Shot, choose_shot, name
from .fleet import SHIPS, SIZE, Fleet, keep_on_board
from .solver import ImpossibleBoard, TooManyFleets, ship_chances

blueprint = Blueprint(
    "battleship", __name__, template_folder="templates", static_folder="static"
)
blueprint.register_error_handler(BadRequest, explain)


class Match:
    """One player's game against the AI.

    As in minesweeper, the server keeps nothing between moves: the browser holds the saved game
    and sends it back with the next move. Players could look up the AI's fleet in it, which only
    spoils their own game. The AI never looks at the player's fleet.
    """

    def __init__(self, you, enemy):
        self.you = you
        self.enemy = enemy

    @classmethod
    def load(cls, saved):
        """Rebuild the game that save() returned. It came from a browser, so check all of it."""
        if not isinstance(saved, dict):
            raise BadRequest("Start a new game first.")
        return cls(load_fleet(saved.get("you")), load_fleet(saved.get("enemy")))

    def save(self):
        return {
            side: {"places": fleet.places, "shots": sorted(fleet.shots)}
            for side, fleet in (("you", self.you), ("enemy", self.enemy))
        }

    @property
    def result(self):
        # 1 is a win, -1 a loss, 0 still playing
        if self.enemy.all_sunk():
            return 1
        return -1 if self.you.all_sunk() else 0

    def play_round(self, tile):
        """Fire the player's shot, then the AI's. Returns what happened and why the AI fired."""
        events = [describe("You", tile, self.enemy.fire(tile), "their")]
        last = {"enemy": tile, "you": None}
        reason = ""
        if self.result == 0:
            shot = ai_shot(self.you)
            events.append(describe("The enemy", shot.tile, self.you.fire(shot.tile), "your"))
            last["you"] = shot.tile
            reason = shot.reason
        return {"events": events, "last": last, "enemy_reason": reason}

    def reply(self, **more):
        """What the page needs to draw both boards."""
        result = self.result
        return jsonify({
            "saved": self.save(),
            "you": show(self.you, reveal=True, playing=result == 0),
            "enemy": show(self.enemy, reveal=result != 0, playing=result == 0),
            "started": bool(self.enemy.shots or self.you.shots),
            "result": result,
            **more,
        })


def load_fleet(saved):
    broken = BadRequest("This saved game can't be read. Start a new one.")
    if not isinstance(saved, dict):
        raise broken
    places = saved.get("places")
    if not isinstance(places, list) or len(places) != len(SHIPS):
        raise broken
    for place in places:
        if not isinstance(place, list) or len(place) != 3 or type(place[2]) is not bool:
            raise broken
    corners = read_tiles([place[:2] for place in places], SIZE, SIZE)
    fleet = Fleet(
        [(row, column, place[2]) for (row, column), place in zip(corners, places)],
        read_tiles(saved.get("shots"), SIZE, SIZE),
    )
    if not fleet.is_allowed():
        raise broken
    return fleet


def get_chances(fleet):
    """Where the player shooting at this fleet should expect ships. None if it can't be counted."""
    misses, hits, sunk, afloat = fleet.what_the_shooter_sees()
    try:
        return ship_chances(misses | sunk, hits, afloat)
    except TooManyFleets:
        return None


def ai_shot(fleet):
    """The AI's next shot at a fleet that is still afloat, using only what a player can see."""
    chances = get_chances(fleet)
    if chances:
        return choose_shot(chances, fleet.what_the_shooter_sees()[1])
    tile = next(
        (row, column) for row in range(SIZE) for column in range(SIZE)
        if (row, column) not in fleet.shots
    )
    return Shot(tile, f"{name(tile)}: a guess, as there are too many possibilities to count.")


def describe(who, tile, outcome, whose):
    if outcome == "miss":
        return f"{who} fired at {name(tile)}: a miss."
    if outcome == "hit":
        return f"{who} fired at {name(tile)}: a hit!"
    return f"{who} fired at {name(tile)} and sank {whose} {outcome.lower()}!"


def show(fleet, reveal, playing):
    """One board as the player sees it. Ships afloat have no tiles unless reveal is True."""
    misses, hits, sunk, _ = fleet.what_the_shooter_sees()
    chances = get_chances(fleet) if playing else None
    return {
        "misses": sorted(misses),
        "hits": sorted(hits | sunk),
        "ships": [
            {"sunk": fleet.is_sunk(i), "tiles": ship if reveal or fleet.is_sunk(i) else None}
            for i, ship in enumerate(fleet.ships)
        ],
        "chances": chance_labels(chances.by_tile) if chances else [],
    }


@blueprint.route("/")
def page():
    return render_template("battleship/page.html", ships=SHIPS, size=SIZE)


@blueprint.route("/new", methods=["POST"])
def new():
    read_json()
    return Match(Fleet.at_random(), Fleet.at_random()).reply(
        events=[], last={"you": None, "enemy": None}, your_reason="", enemy_reason=""
    )


@blueprint.route("/place", methods=["POST"])
def place():
    """Move or turn one of the player's own ships before the first shot."""
    data = read_json()
    match = Match.load(data.get("saved"))
    if match.you.shots or match.enemy.shots:
        raise BadRequest("Ships can't move once the game has started.")
    ship, down = data.get("ship"), data.get("down")
    if type(ship) is not int or not 0 <= ship < len(SHIPS) or type(down) is not bool:
        raise BadRequest("Choose one of your ships first.")
    [(row, column)] = read_tiles([data.get("tile")], SIZE, SIZE)

    ship_name, length = SHIPS[ship]
    places = match.you.places[:]
    places[ship] = (*keep_on_board(length, row, column, down), down)
    match.you = Fleet(places)
    if not match.you.is_allowed():
        raise BadRequest(f"The {ship_name.lower()} would overlap another ship there.")
    return match.reply()


@blueprint.route("/fire", methods=["POST"])
def fire():
    data = read_json()
    match = Match.load(data.get("saved"))
    [tile] = read_tiles([data.get("tile")], SIZE, SIZE)
    # A finished game stays as it is, and firing twice at a tile doesn't cost a turn
    if match.result != 0 or tile in match.enemy.shots:
        return match.reply()
    return match.reply(your_reason="", **match.play_round(tile))


@blueprint.route("/fire_ai", methods=["POST"])
def fire_ai():
    """The AI chooses the player's shot too."""
    match = Match.load(read_json().get("saved"))
    if match.result != 0:
        return match.reply()
    shot = ai_shot(match.enemy)
    return match.reply(your_reason=shot.reason, **match.play_round(shot.tile))


@blueprint.route("/helper")
def helper():
    return render_template("battleship/helper.html", ships=SHIPS, size=SIZE)


@blueprint.route("/advise", methods=["POST"])
def advise():
    """Advise on a game that the player is playing somewhere else."""
    data = read_json()
    misses = set(read_tiles(data.get("misses"), SIZE, SIZE))
    hits = set(read_tiles(data.get("hits"), SIZE, SIZE))
    sunk = data.get("sunk")
    if (
        not isinstance(sunk, list)
        or not all(type(ship) is int and 0 <= ship < len(SHIPS) for ship in sunk)
        or misses & hits
    ):
        raise BadRequest("The server could not read that.")

    sunk_lengths = [length for i, (_, length) in enumerate(SHIPS) if i in sunk]
    afloat = [length for i, (_, length) in enumerate(SHIPS) if i not in sunk]
    if not afloat:
        raise BadRequest("Every ship is sunk, so there is nothing left to fire at.")
    if len(hits) < sum(sunk_lengths):
        raise BadRequest(
            f"The sunk ships cover {sum(sunk_lengths)} tiles, but the board has {len(hits)} "
            f"hit{'s' * (len(hits) != 1)}. Mark every tile of a sunk ship as a hit."
        )

    try:
        chances = ship_chances(misses, hits, afloat, sunk_lengths)
    except ImpossibleBoard:
        raise BadRequest(
            "No fleet fits this board. Check the hits, the misses and which ships are sunk."
        ) from None
    except TooManyFleets:
        raise BadRequest("This board has too many possibilities to count. Check the hits.") from None

    # Hits are only worth chasing if they can belong to a ship that is still afloat
    chasing = hits if len(hits) > sum(sunk_lengths) else set()
    shot = choose_shot(chances, chasing)
    return jsonify({
        "tile": shot.tile, "reason": shot.reason, "chances": chance_labels(chances.by_tile)
    })
