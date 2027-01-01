"""Chess, with a computer player that looks ahead in the tree of moves.

Unlike the other games, the rules and the AI run in the browser, in static/. Looking ahead takes
about a second of hard work for every move, which the player's own device does for free.
"""

from ..game import Game
from .routes import blueprint

GAME = Game(
    slug="chess",
    name="Chess",
    description="Outthink an AI that looks several moves ahead.",
    colour="#6b2e5a",
    blueprint=blueprint,
)
