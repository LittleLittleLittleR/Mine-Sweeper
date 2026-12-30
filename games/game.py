"""What every game must provide to appear on the site."""

from dataclasses import dataclass

from flask import Blueprint


@dataclass(frozen=True)
class Game:
    """One entry in the menu.

    The blueprint is Flask's name for a group of pages. It must have a page
    called "page" at "/", which the menu links to.
    """

    slug: str  # Used in the address, and the same as the blueprint's name
    name: str
    description: str
    blueprint: Blueprint
