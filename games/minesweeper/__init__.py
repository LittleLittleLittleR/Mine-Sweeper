"""Minesweeper, with a computer player that solves the board by logic."""

from ..game import Game
from .routes import blueprint

GAME = Game(
    slug="minesweeper",
    name="Minesweeper",
    description="Clear the board without digging a mine, or let the AI work out which tiles are safe.",
    blueprint=blueprint,
)
