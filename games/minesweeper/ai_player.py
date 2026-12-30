"""The computer player: picks the tile least likely to be a mine and says why.

It only sees the open numbers and the total number of mines, as a human player does.
"""

from dataclasses import dataclass

from .solver import get_neighbours


@dataclass(frozen=True)
class Move:
    tile: tuple  # (row, column), counting from 0
    reason: str


def first_move(board):
    """The first dig is never a mine, so start in the middle, where most tiles can open."""
    tile = (len(board) // 2, len(board[0]) // 2)
    return Move(tile, f"{name(tile)}: the first dig is always safe.")


def choose_move(board, chances):
    """Pick the best covered tile, given the chances from solver.mine_chances."""
    tile = min(chances, key=lambda t: (chances[t], t))
    chance = chances[tile]

    if chance == 0:
        reason = _why_safe(board, chances, tile)
    elif chance == 1:
        reason = "every covered tile is a mine."
    else:
        reason = f"no tile is certain to be safe, and its {percent(chance)}% chance of a mine is the lowest on the board."
    return Move(tile, f"{name(tile)}: {reason}")


def _why_safe(board, chances, tile):
    """Point at one number that proves the tile safe, if a single number is enough."""
    rows, columns = len(board), len(board[0])
    for r, c in get_neighbours(*tile, rows, columns):
        if board[r][c] is None:
            continue
        mines = sum(chances.get(t) == 1 for t in get_neighbours(r, c, rows, columns))
        if board[r][c] == mines:
            found = "touches no mines" if mines == 0 else f"already has {mines} certain mine{'s' * (mines > 1)}"
            return f"safe, because the {board[r][c]} at {name((r, c)).lower()} {found}."
    return "safe, because every layout of mines that fits the board leaves it empty."


def name(tile):
    """Rows and columns are counted from 1 in anything a person reads."""
    return f"Row {tile[0] + 1}, column {tile[1] + 1}"


def percent(chance):
    """Round for display, but keep 0 and 100 for tiles that are certain."""
    if 0 < chance < 0.01:
        return "<1"
    if 0.99 < chance < 1:
        return ">99"
    return str(round(chance * 100))
