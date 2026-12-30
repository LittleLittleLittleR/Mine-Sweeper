"""The web pages of minesweeper. The rules are in board.py and the AI is in ai_player.py."""

from flask import Blueprint, jsonify, render_template, request

from .ai_player import Knowledge_AI
from .board import SIZE_DICT, Minesweeper

blueprint = Blueprint(
    "minesweeper", __name__, template_folder="templates", static_folder="static"
)


class Match:
    """A board together with the player's flags, the AI player and the result so far."""

    def __init__(self, size):
        self.board = Minesweeper(size)
        self.ai = Knowledge_AI(size)
        self.flagged = set()  # The player's flags; the AI keeps its own
        self.result = 0  # 1 is a win, -1 a loss, 0 still playing

    def dig(self, row, column):
        # A finished game stays as it is
        if self.result == 0:
            self.result = self.board.turn(row, column)

    def state(self, flagged):
        """The reply that the page draws the board from."""
        return jsonify({
            "board": self.board.get_board(),
            "uncovered": self.board.get_uncovered(),
            "flagged": list(flagged),
            "result": self.result,
        })


# The server holds one match, shared by every open tab
match = None


def read_coords(data):
    row, column = data["coords"].split(" ")
    return int(row), int(column)


@blueprint.before_request
def need_a_board():
    """Answer with a message when a move arrives before a board size was chosen."""
    moves = ("minesweeper.dig", "minesweeper.flag", "minesweeper.dig_ai")
    if match is None and request.endpoint in moves:
        return jsonify({"error": "Choose a board size first."}), 409


@blueprint.route("/")
def page():
    return render_template("minesweeper/page.html")


@blueprint.route("/initialise", methods=["POST"])
def initialise():
    global match
    size = request.get_json()["size"]
    if size not in SIZE_DICT:
        return jsonify({"error": "Unknown board size."}), 400

    match = Match(size)
    return jsonify({"board": match.board.get_board()})


@blueprint.route("/dig", methods=["POST"])
def dig():
    match.dig(*read_coords(request.get_json()))
    return match.state(match.flagged)


@blueprint.route("/flag", methods=["POST"])
def flag():
    data = request.get_json()
    coords = read_coords(data)

    # The page sends whether the cell is now flagged, so removing a flag is saved too
    if data["flagged"]:
        match.flagged.add(coords)
    else:
        match.flagged.discard(coords)
    return jsonify({"flagged": list(match.flagged)})


@blueprint.route("/dig_ai", methods=["POST"])
def dig_ai():
    # Once the game is over the AI has no tile left to pick and would search forever
    if match.result != 0:
        return match.state(match.ai.flagged)

    coords, ai_flags = match.ai.play(match.board.get_board())
    match.dig(*coords)
    return match.state(ai_flags)
