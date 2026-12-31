"""The web pages of minesweeper.

The rules are in board.py, the AI player is in ai_player.py and the maths is in solver.py.
"""

from flask import Blueprint, jsonify, render_template

from ..web import BadRequest, chance_labels, explain, read_json, read_tiles
from .ai_player import Move, choose_move, first_move, name
from .board import SIZE_DICT, Minesweeper
from .solver import ImpossibleBoard, TooManyLayouts, mine_chances

blueprint = Blueprint(
    "minesweeper", __name__, template_folder="templates", static_folder="static"
)
blueprint.register_error_handler(BadRequest, explain)

# The largest board helper mode accepts
MAX_SIDE = 30


class Match:
    """One player's game.

    The server keeps nothing between moves. Every reply includes the saved game, the browser
    holds on to it, and sends it back with the next move. So any number of people can play at
    once, without a database. The saved game shows where the mines are to anyone who looks for
    it, which is fine here: players can only spoil their own game.
    """

    def __init__(self, size):
        self.size = size
        self.board = Minesweeper(size)
        self.result = 0  # 1 is a win, -1 a loss, 0 still playing

    @classmethod
    def load(cls, saved):
        """Rebuild the game that save() returned. It came from a browser, so check all of it."""
        if not isinstance(saved, dict) or saved.get("size") not in list(SIZE_DICT):
            raise BadRequest("Choose a board size first.")

        match = cls(saved["size"])
        board = match.board
        mines = read_tiles(saved.get("mines"), board.rows, board.columns)
        opened = read_tiles(saved.get("opened"), board.rows, board.columns)
        if mines or opened:
            if len(set(mines)) != board.bombs:
                raise BadRequest("This saved game can't be read. Start a new one.")
            board.restore(mines, opened)
            match.result = board.get_result()
        return match

    def save(self):
        return {"size": self.size, "mines": self.board.bomb_lst, "opened": self.board.get_uncovered()}

    def dig(self, row, column):
        # A finished game stays as it is
        if self.result == 0:
            self.result = self.board.turn(row, column)

    def get_chances(self):
        """Empty before the first dig, after the end, or if there is too much to count."""
        if not self.board.started or self.result != 0:
            return {}
        try:
            return mine_chances(self.board.get_board(), self.board.bombs)
        except TooManyLayouts:
            return {}

    def dig_ai(self):
        """Make the AI's move. Returns the reason and the tiles it knows to be mines."""
        board = self.board.get_board()
        chances = self.get_chances()
        if not self.board.started:
            move = first_move(board)
        elif chances:
            move = choose_move(board, chances)
        else:
            tile = next(
                (r, c) for r, row in enumerate(board) for c, value in enumerate(row) if value is None
            )
            move = Move(tile, f"{name(tile)}: a guess, as there are too many possibilities to count.")
        self.dig(*move.tile)
        return move.reason, [tile for tile, chance in chances.items() if chance == 1]

    def reply(self, **more):
        """What the page needs to draw the board."""
        return jsonify({
            "saved": self.save(),
            "board": self.board.get_board(),
            "mines": self.board.bombs,
            "chances": chance_labels(self.get_chances()),
            "result": self.result,
            **more,
        })


@blueprint.route("/")
def page():
    return render_template("minesweeper/page.html", sizes=SIZE_DICT)


@blueprint.route("/new", methods=["POST"])
def new():
    size = read_json().get("size")
    if size not in list(SIZE_DICT):
        raise BadRequest("Unknown board size.")
    return Match(size).reply(reason="", ai_flagged=[], flagged=[])


@blueprint.route("/dig", methods=["POST"])
def dig():
    data = read_json()
    match = Match.load(data.get("saved"))
    [tile] = read_tiles([data.get("tile")], match.board.rows, match.board.columns)
    match.dig(*tile)
    return match.reply(reason="")


@blueprint.route("/dig_ai", methods=["POST"])
def dig_ai():
    match = Match.load(read_json().get("saved"))
    if match.result != 0:
        return match.reply()
    reason, ai_flagged = match.dig_ai()
    return match.reply(reason=reason, ai_flagged=ai_flagged)


@blueprint.route("/helper")
def helper():
    return render_template("minesweeper/helper.html", sizes=SIZE_DICT, max_side=MAX_SIDE)


@blueprint.route("/advise", methods=["POST"])
def advise():
    """Advise on a board that the player copied from a game somewhere else."""
    data = read_json()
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
