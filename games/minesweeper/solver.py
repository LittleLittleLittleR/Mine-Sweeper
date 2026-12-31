"""Works out the exact chance of a mine under every covered tile.

The idea is to count every layout of mines that fits the numbers on the board. The chance
for a tile is then the share of those layouts with a mine on it. Three steps keep that fast:

1. Tiles that touch exactly the same open numbers are interchangeable, so they are counted
   together as one group.
2. Groups with no number in common don't affect each other, so the board splits into parts
   that are counted separately.
3. The parts, and the tiles that touch no number, are joined through the total mine count.
"""

from collections import defaultdict
from fractions import Fraction
from math import comb

# How many steps to spend on one board before giving up, about a second.
# Real games stay far below this. A sparse board typed into helper mode can go over it.
MAX_STEPS = 200_000


class ImpossibleBoard(Exception):
    """No layout of mines fits the numbers."""


class TooManyLayouts(Exception):
    """The numbers leave too many possibilities to count in reasonable time."""


def get_neighbours(row, column, rows, columns):
    return [
        (r, c)
        for r in range(max(row - 1, 0), min(row + 2, rows))
        for c in range(max(column - 1, 0), min(column + 2, columns))
        if (r, c) != (row, column)
    ]


def mine_chances(board, mines):
    """Return {(row, column): chance} for every covered tile, as exact fractions.

    The board is a list of rows, where None is a covered tile and 0 to 8 an open one.
    """
    covered = {(r, c) for r, line in enumerate(board) for c, value in enumerate(line) if value is None}
    clues = _find_clues(board)
    groups = _group_tiles(clues)
    budget = _Budget(MAX_STEPS)
    parts = [_count_layouts(part, clues, budget) for part in _split_into_parts(groups)]
    far_tiles = covered.difference(*(tiles for tiles, _ in groups))  # These touch no number

    # Ways to place whatever mines the parts leave over on the far tiles
    def far_ways(used):
        return comb(len(far_tiles), mines - used) if used <= mines else 0

    everything = _join(counts for _, counts, _ in parts)
    total = sum(ways * far_ways(used) for used, ways in everything.items())
    if total == 0:
        raise ImpossibleBoard

    chances = {}
    if far_tiles:
        far_mines = sum(ways * far_ways(used) * (mines - used) for used, ways in everything.items())
        chances.update(dict.fromkeys(far_tiles, Fraction(far_mines, total * len(far_tiles))))

    for i, (part, counts, group_mines) in enumerate(parts):
        others = _join(other for j, (_, other, _) in enumerate(parts) if j != i)
        # How many whole-board layouts there are for each number of mines in this part
        weights = {
            used: sum(ways * far_ways(used + rest) for rest, ways in others.items())
            for used in counts
        }
        for g, (tiles, _) in enumerate(part):
            mines_here = sum(group_mines[used][g] * weights[used] for used in counts)
            chances.update(dict.fromkeys(tiles, Fraction(mines_here, total * len(tiles))))
    return chances


def _find_clues(board):
    """Return a list of (covered tiles, number of mines among them), one per open number."""
    clues = set()
    for r, line in enumerate(board):
        for c, value in enumerate(line):
            if value is None:
                continue
            around = get_neighbours(r, c, len(board), len(line))
            tiles = frozenset((x, y) for x, y in around if board[x][y] is None)
            if value > len(tiles):
                raise ImpossibleBoard
            if tiles:
                clues.add((tiles, value))
    return sorted(clues, key=lambda clue: (sorted(clue[0]), clue[1]))


def _group_tiles(clues):
    """Return a list of (tiles, indexes of the clues that all of these tiles touch)."""
    clues_of = defaultdict(list)
    for i, (tiles, _) in enumerate(clues):
        for tile in tiles:
            clues_of[tile].append(i)

    groups = defaultdict(list)
    for tile, touching in sorted(clues_of.items()):
        groups[tuple(touching)].append(tile)
    return [(tiles, touching) for touching, tiles in groups.items()]


def _split_into_parts(groups):
    """Split the groups into parts that share no clue.

    Each part is ordered so that the clues in use are finished off before new ones are
    started, which keeps the number of half-finished layouts small.
    """
    groups_of = defaultdict(set)
    for g, (_, touching) in enumerate(groups):
        for clue in touching:
            groups_of[clue].add(g)

    left = set(range(len(groups)))
    parts = []
    while left:
        part, open_clues = [], set()
        while True:
            if open_clues:
                # Take the next group from the clue that is closest to finished
                clue = min(open_clues, key=lambda i: (len(groups_of[i] & left), i))
                choices = groups_of[clue] & left
            else:
                choices = left if not part else set()
            if not choices:
                break
            g = min(choices, key=lambda g: (len(set(groups[g][1]) - open_clues), g))
            left.remove(g)
            part.append(groups[g])
            open_clues.update(groups[g][1])
            open_clues = {i for i in open_clues if groups_of[i] & left}
        parts.append(part)
    return parts


class _Budget:
    """Counts down the steps that all parts of a board share."""

    def __init__(self, steps):
        self.steps = steps

    def spend(self, steps):
        self.steps -= steps
        if self.steps < 0:
            raise TooManyLayouts


def _count_layouts(part, clues, budget):
    """Count the ways to place mines in one part.

    Returns the part, {mines used: number of layouts}, and
    {mines used: [total mines in each group, added up over those layouts]}.
    """
    clue_ids = sorted({i for _, touching in part for i in touching})
    position = {clue: p for p, clue in enumerate(clue_ids)}
    room = [len(clues[i][0]) for i in clue_ids]  # Tiles not yet decided, for each clue

    # A state is how many mines each clue still needs. Layouts that lead to the same state
    # can be finished in the same ways, so they are counted together.
    states = {tuple(clues[i][1] for i in clue_ids): {0: (1, ())}}

    for tiles, touching in part:
        places = [position[clue] for clue in touching]
        for p in places:
            room[p] -= len(tiles)

        next_states = {}
        for needs, tallies in states.items():
            most = min(needs[p] for p in places)
            least = max(0, max(needs[p] - room[p] for p in places))
            for placed in range(least, min(most, len(tiles)) + 1):
                new_needs = list(needs)
                for p in places:
                    new_needs[p] -= placed
                ways = comb(len(tiles), placed)
                budget.spend(len(tallies))
                target = next_states.setdefault(tuple(new_needs), {})
                for used, (count, group_mines) in tallies.items():
                    count, group_mines = count * ways, [m * ways for m in group_mines]
                    group_mines.append(count * placed)
                    if used + placed in target:
                        old_count, old_mines = target[used + placed]
                        count += old_count
                        group_mines = [a + b for a, b in zip(group_mines, old_mines)]
                    target[used + placed] = (count, group_mines)

        states = next_states

    # Every clue has all its mines now, so at most one state is left
    finished = next(iter(states.values()), {})
    counts = {used: count for used, (count, _) in finished.items()}
    group_mines = {used: total for used, (_, total) in finished.items()}
    return part, counts, group_mines


def _join(all_counts):
    """Combine the {mines used: layouts} of separate parts into one for all of them."""
    joined = {0: 1}
    for counts in all_counts:
        bigger = defaultdict(int)
        for used, ways in joined.items():
            for more, more_ways in counts.items():
                bigger[used + more] += ways * more_ways
        joined = bigger
    return joined
