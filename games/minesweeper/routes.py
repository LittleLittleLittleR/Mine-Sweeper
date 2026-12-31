"""The web pages of minesweeper.

The rules are in board.py, the AI player is in ai_player.py and the maths is in solver.py.
"""

from threading import Lock

from flask import Blueprint, jsonify, render_template, request

from .ai_player import Move, choose_move, first_move, name, percent
from .board import SIZE_DICT, Minesweeper
from .solver import ImpossibleBoard, TooManyLayouts, mine_chances

blueprint = Blueprint(
    "minesweeper", __name__, template_folder="templates", static_folder="static"
)

# The largest board helper mode accepts
MAX_SIDE = 30


class Match:
    """A board together with the player's flags, the AI's flags and the result so far."""

    def __init__(self, size):
        self.size = size
        self.board = Minesweeper(size)
        self.flagged = set()
        self.ai_flagged = set()  # Tiles the AI has worked out to be mines
        self.reason = ""  # Why the AI made its last move
        self.result = 0  # 1 is a win, -1 a loss, 0 still playing
        self.chances = {}  # Empty before the first dig, after the end, or if too hard to count

    def dig(self, row, column):
        # A finished game stays as it is
        if self.result != 0:
            return
        self.reason = ""
        self.result = self.board.turn(row, column)
        self.chances = {}
        if self.result == 0:
            try:
                self.chances = mine_chances(self.board.get_board(), self.board.bombs)
            except TooManyLayouts:
                pass

    def dig_ai(self):
        if self.result != 0:
            return
        board = self.board.get_board()
        if not self.board.started:
            move = first_move(board)
        elif self.chances:
            move = choose_move(board, self.chances)
            self.ai_flagged = {tile for tile, chance in self.chances.items() if chance == 1}
        else:
            tile = next(
                (r, c) for r, row in enumerate(board) for c, value in enumerate(row) if value is None
            )
            move = Move(tile, f"{name(tile)}: a guess, as there are too many possibilities to count.")
        self.dig(*move.tile)
        self.reason = move.reason

    def state(self):
        """The reply that the page draws the board from."""
        return jsonify({
            "board": self.board.get_board(),
            "size": self.size,
            "mines": self.board.bombs,
            "flagged": list(self.flagged),
            "ai_flagged": list(self.ai_flagged),
            "chances": chance_labels(self.chances),
            "reason": self.reason,
            "result": self.result,
        })


def chance_labels(chances):
    """JSON has no tuples as keys, so send a list of [row, column, percentage]."""
    return [[row, column, percent(chance)] for (row, column), chance in chances.items()]


# The server holds one match, shared by every open tab
match = None

# Flask answers requests at the same time, so moves take turns with this
lock = Lock()


def read_coords(data):
    row, column = data["coords"].split(" ")
    return int(row), int(column)


@blueprint.before_request
def need_a_board():
    """Answer with a message when a move arrives before a board size was chosen."""
    moves = ("minesweeper.resume", "minesweeper.dig", "minesweeper.flag", "minesweeper.dig_ai")
    if match is None and request.endpoint in moves:
        return jsonify({"error": "Choose a board size first."}), 409


@blueprint.route("/")
def page():
    return render_template("minesweeper/page.html", sizes=SIZE_DICT)


@blueprint.route("/initialise", methods=["POST"])
def initialise():
    global match
    size = request.get_json()["size"]
    if size not in SIZE_DICT:
        return jsonify({"error": "Unknown board size."}), 400

    with lock:
        match = Match(size)
        return match.state()


@blueprint.route("/resume", methods=["POST"])
def resume():
    """The board as it was left, for when the player comes back to the page."""
    with lock:
        return match.state()


@blueprint.route("/dig", methods=["POST"])
def dig():
    with lock:
        match.dig(*read_coords(request.get_json()))
        return match.state()


@blueprint.route("/flag", methods=["POST"])
def flag():
    data = request.get_json()
    coords = read_coords(data)

    # The page sends whether the cell is now flagged, so removing a flag is saved too
    with lock:
        if data["flagged"]:
            match.flagged.add(coords)
        else:
            match.flagged.discard(coords)
        return match.state()


@blueprint.route("/dig_ai", methods=["POST"])
def dig_ai():
    with lock:
        match.dig_ai()
        return match.state()


@blueprint.route("/helper")
def helper():
    return render_template("minesweeper/helper.html", sizes=SIZE_DICT, max_side=MAX_SIDE)


@blueprint.route("/advise", methods=["POST"])
def advise():
    """Advise on a board that the player copied from a game somewhere else."""
    data = request.get_json()
    board, mines = data.get("board"), data.get("mines")
    if not is_board(board) or type(mines) is not int or mines < 0:
        return jsonify({"error": "Check the board size and the number of mines."}), 400

    if not any(value is None for row in board for value in row):
        return jsonify({"error": "Every tile is open, so there is nothing left to dig."}), 400

    try:
        chances = mine_chances(board, mines)
    except ImpossibleBoard:
        return jsonify({"error": "No layout of mines fits this board. Check the numbers and the mine count."}), 400
    except TooManyLayouts:
        return jsonify({"error": "This board has too many possibilities to count. Enter more open tiles."}), 400

    move = choose_move(board, chances)
    return jsonify({"tile": move.tile, "reason": move.reason, "chances": chance_labels(chances)})


def is_board(board):
    """Check for equal rows of open numbers (0 to 8) and covered tiles (None)."""
    return (
        isinstance(board, list)
        and 1 <= len(board) <= MAX_SIDE
        and all(isinstance(row, list) and len(row) == len(board[0]) for row in board)
        and 1 <= len(board[0]) <= MAX_SIDE
        and all(v is None or (type(v) is int and 0 <= v <= 8) for row in board for v in row)
    )
