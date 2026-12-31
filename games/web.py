"""Shared by the web pages of every game: reading what the browser sends, and showing chances."""

from flask import jsonify, request


class BadRequest(Exception):
    """The browser sent something that isn't a game. The message is for the player."""


def explain(error):
    """Each game's blueprint uses this to answer a BadRequest."""
    return jsonify({"error": str(error)}), 400


def read_json():
    try:
        data = request.get_json(silent=True)
    except RecursionError:  # Thousands of lists inside each other
        data = None
    if not isinstance(data, dict):
        raise BadRequest("The server could not read that.")
    return data


def read_tiles(tiles, rows, columns):
    """Turn a list of [row, column] from the browser into tuples, if they are all on the board."""
    if not isinstance(tiles, list):
        raise BadRequest("The list of tiles is missing.")
    for tile in tiles:
        if not (
            isinstance(tile, list)
            and len(tile) == 2
            and all(type(number) is int for number in tile)
            and 0 <= tile[0] < rows
            and 0 <= tile[1] < columns
        ):
            raise BadRequest("That tile is not on the board.")
    return [tuple(tile) for tile in tiles]


def percent(chance):
    """Round for display, but keep 0 and 100 for tiles that are certain."""
    if 0 < chance < 0.01:
        return "<1"
    if 0.99 < chance < 1:
        return ">99"
    return str(round(chance * 100))


def chance_labels(chances):
    """JSON has no tuples as keys, so send a list of [row, column, percentage]."""
    return [[row, column, percent(chance)] for (row, column), chance in chances.items()]
