"""The list of games on the site. To add a game, import its folder and add its GAME to GAMES."""

from . import minesweeper

# The menu shows the games in this order
GAMES = [minesweeper.GAME]

# Boxes at the end of the menu that can't be opened yet: (name, colour, picture in static/)
COMING_SOON = [
    ("Battleship", "#22706a", "coming_soon/battleship.svg"),
    ("Chess", "#6b2e5a", "coming_soon/chess.svg"),
]
