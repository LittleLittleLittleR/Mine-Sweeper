"""The list of games on the site. To add a game, import its GAME and add it to GAMES."""

from .minesweeper import GAME as minesweeper

# The menu shows the games in this order
GAMES = [minesweeper]
