"""Battleship, with a computer player that works out where ships can still be."""

from ..game import Game
from .routes import blueprint

GAME = Game(
    slug="battleship",
    name="Battleship",
    description="Sink the AI's fleet before its odds find yours.",
    colour="#22706a",
    blueprint=blueprint,
)
