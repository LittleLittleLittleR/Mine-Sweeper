"""Checks that hold for every game. A new game in GAMES is covered without new tests here."""

import re

import pytest

from app import create_app
from games import GAMES


@pytest.fixture
def client():
    return create_app().test_client()


def test_addresses_are_unique():
    slugs = [game.slug for game in GAMES]
    assert len(slugs) == len(set(slugs))


@pytest.mark.parametrize("game", GAMES, ids=lambda game: game.slug)
def test_menu_links_to_a_working_page(client, game):
    menu = client.get("/").get_data(as_text=True)
    assert f'href="/{game.slug}/"' in menu
    assert game.name in menu

    page = client.get(f"/{game.slug}/")
    assert page.status_code == 200
    assert 'href="/"' in page.get_data(as_text=True)  # The way back to the menu


@pytest.mark.parametrize("game", GAMES, ids=lambda game: game.slug)
def test_every_picture_and_style_on_the_pages_exists(client, game):
    for address in ("/", f"/{game.slug}/"):
        page = client.get(address).get_data(as_text=True)
        files = re.findall(r'(?:src|href)="(/[^"]*static/[^"]+)"', page)
        assert files
        for file in files:
            assert client.get(file).status_code == 200, file
