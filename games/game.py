"""What every game must provide to appear on the site."""

from dataclasses import dataclass

from flask import Blueprint


@dataclass(frozen=True)
class Game:
    """One entry in the menu.

    The blueprint is Flask's name for a group of pages. It must have a page
    called "page" at "/", which the menu links to, and a picture called box.svg
    in its static folder, which the menu shows on the game's box.
    """

    slug: str  # Used in the address, and the same as the blueprint's name
    name: str
    description: str
    colour: str  # Of the game's box in the menu. The text on it is cream, so keep it dark.
    blueprint: Blueprint
