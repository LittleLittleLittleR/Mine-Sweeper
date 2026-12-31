"""Minesweeper, with a computer player that solves the board by logic."""

from ..game import Game
from .routes import blueprint

GAME = Game(
    slug="minesweeper",
    name="Minesweeper",
    description="Dig up every safe tile, or let the AI work out the odds.",
    colour="#b93a1b",
    blueprint=blueprint,
)
