"""Checks the solver against the slow but simple way: listing every layout of mines."""

import random
from fractions import Fraction
from itertools import combinations

import pytest

from games.minesweeper.ai_player import percent
from games.minesweeper.solver import ImpossibleBoard, get_neighbours, mine_chances


def count_by_hand(board, mines):
    rows, columns = len(board), len(board[0])
    tiles = [(r, c) for r in range(rows) for c in range(columns)]
    covered = [(r, c) for r, c in tiles if board[r][c] is None]
    fitting = [
        layout
        for layout in combinations(covered, mines)
        if all(
            board[r][c] is None
            or board[r][c] == sum(t in layout for t in get_neighbours(r, c, rows, columns))
            for r, c in tiles
        )
    ]
    if not fitting:
        return None
    return {t: Fraction(sum(t in layout for layout in fitting), len(fitting)) for t in covered}


def random_board(rng):
    rows, columns = rng.randint(1, 4), rng.randint(1, 4)
    tiles = [(r, c) for r in range(rows) for c in range(columns)]
    mines = rng.sample(tiles, rng.randint(0, len(tiles)))
    board = [[None] * columns for _ in range(rows)]
    for r, c in tiles:
        if (r, c) not in mines and rng.random() < 0.5:
            board[r][c] = sum(t in mines for t in get_neighbours(r, c, rows, columns))
            if rng.random() < 0.03:
                board[r][c] = rng.randint(0, 8)  # A typing mistake, often impossible
    return board, len(mines)


def test_same_chances_as_listing_every_layout():
    rng = random.Random(1)
    impossible = 0
    for _ in range(300):
        board, mines = random_board(rng)
        expected = count_by_hand(board, mines)
        if expected is None:
            impossible += 1
            with pytest.raises(ImpossibleBoard):
                mine_chances(board, mines)
        else:
            assert mine_chances(board, mines) == expected
    assert 0 < impossible < 300


def test_mine_count_matters():
    # The 1 needs one mine. With one mine in total, the far tile must be safe.
    board = [[None, 1, None, None]]
    assert mine_chances(board, 1)[(0, 3)] == 0
    assert mine_chances(board, 2)[(0, 3)] == 1


def test_only_certain_tiles_show_0_or_100():
    assert [percent(Fraction(n, 1000)) for n in (0, 1, 123, 999, 1000)] == ["0", "<1", "12", ">99", "100"]
