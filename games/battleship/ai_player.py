"""The computer player: fires at the tile most likely to hide a ship and says why.

It only sees misses, hits and sunk ships, as a human player does.
"""

from dataclasses import dataclass

from ..web import percent
from .fleet import SIZE


@dataclass(frozen=True)
class Shot:
    tile: tuple  # (row, column), counting from 0
    reason: str


def choose_shot(chances, hits):
    """Pick a tile, given solver.ship_chances and the hits on ships that are still afloat."""
    # Rounding first means that tiles with practically the same chance count as equal.
    # Of those, take the one nearest the middle, so that the choice is always the same.
    middle = (SIZE - 1) / 2
    tile = max(chances.by_tile, key=lambda t: (
        round(chances.by_tile[t], 6), -abs(t[0] - middle) - abs(t[1] - middle), t
    ))
    chance = chances.by_tile[tile]
    if chance == 1:
        return Shot(tile, f"{name(tile)}: a certain hit. Every fleet that fits the shots so far has a ship here.")

    about = "" if chances.exact else "about "
    odds = f"{about}{percent(chance)}% chance of a ship, the best on the board."
    row, column = tile
    beside = [
        t for t in ((row - 1, column), (row + 1, column), (row, column - 1), (row, column + 1))
        if t in hits
    ]
    if beside:
        why = f"It follows up the hit at {name(beside[0])}."
    elif hits:
        why = "A ship that was hit could reach this far."
    else:
        why = "No damaged ship to chase, so it tries where the remaining ships fit in the most ways."
    return Shot(tile, f"{name(tile)}: {odds} {why}")


def name(tile):
    """Rows are letters and columns are numbers, as on the board game."""
    return f"{'ABCDEFGHIJ'[tile[0]]}{tile[1] + 1}"
