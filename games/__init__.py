"""The list of games on the site. To add a game, import its folder and add its GAME to GAMES."""

from . import battleship, minesweeper

# The menu shows the games in this order
GAMES = [minesweeper.GAME, battleship.GAME]

# Boxes at the end of the menu that can't be opened yet: (name, colour, picture in static/)
COMING_SOON = [
    ("Chess", "#6b2e5a", "coming_soon/chess.svg"),
]
