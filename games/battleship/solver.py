"""Works out the chance that each tile hides a ship.

The chance is the share of all possible fleets, among those that fit the shots so far, that have
a ship on that tile. Late in a game there are few such fleets and all of them are counted. Early
on there are billions, so the chance is estimated from a few thousand random ones.

A set of tiles is stored as one whole number, with one bit per tile. Two sets overlap when
a & b is not 0, which is much faster than comparing lists of tiles.
"""

import random
from collections import Counter
from dataclasses import dataclass
from functools import lru_cache

from .fleet import SIZE, get_tiles

MAX_STEPS = 3000  # Tries to count every fleet up to this many steps, then estimates
SAMPLES = 1500
# With many hits close together, most random fleets reach a dead end. If fewer than this many
# fit, the estimate is poor, so it is worth counting for longer.
ENOUGH_SAMPLES = 200
MAX_STEPS_RETRY = 40_000


class ImpossibleBoard(Exception):
    """No fleet fits the shots."""


class TooManyFleets(Exception):
    """Too many fleets to count, and none of the random ones fits."""


class _OutOfSteps(Exception):
    pass


@dataclass(frozen=True)
class Chances:
    by_tile: dict  # (row, column) to a number from 0 to 1, for every tile not fired at
    exact: bool  # False if estimated from random fleets


def ship_chances(misses, hits, afloat, sunk=()):
    """The chance of a ship on each tile that has not been fired at.

    misses and hits are tiles. afloat and sunk are the lengths of the ships. A sunk ship lies
    somewhere on the hits; if you know where, leave it out and give its tiles as misses.
    """
    chances = _ship_chances(_to_bits(misses), _to_bits(hits), tuple(afloat), tuple(sunk))
    if chances is None:
        raise TooManyFleets
    return chances


@lru_cache(maxsize=512)
def _ship_chances(misses, hits, afloat, sunk):
    """Returns None for too many fleets, because the cache doesn't remember exceptions."""
    # A ship that is afloat has at least one tile without a hit
    if hits.bit_count() > sum(sunk) + sum(length - 1 for length in afloat):
        raise ImpossibleBoard

    # Where each ship can be on its own
    ships = []
    for length in sunk:
        ships.append([place for place in _all_places(length) if place & hits == place])
    for length in afloat:
        # A ship with a hit on every tile would have been sunk
        ships.append([
            place for place in _all_places(length) if not place & misses and place & hits != place
        ])

    count = _count_every_fleet(ships, hits, MAX_STEPS)
    exact = count is not None
    if not exact:
        count = _Count(ships, hits)
        if count.random_fleets() < ENOUGH_SAMPLES:
            longer = _count_every_fleet(ships, hits, MAX_STEPS_RETRY)
            if longer:
                count, exact = longer, True
            elif not count.total:
                return None
    if not count.total:
        raise ImpossibleBoard

    weights = [0] * (SIZE * SIZE)
    for place, weight in count.places.items():
        for i in _to_numbers(place):
            weights[i] += weight

    possible = 0  # Tiles that some ship could reach
    for places in ships:
        for place in places:
            possible |= place

    by_tile = {}
    for i, weight in enumerate(weights):
        if (misses | hits) >> i & 1:
            continue
        chance = weight / count.total
        if not exact and possible >> i & 1:
            # An estimate can't prove that a tile is empty or that it holds a ship
            chance = min(max(chance, 0.001), 0.999)
        by_tile[divmod(i, SIZE)] = chance
    return Chances(by_tile, exact)


def _count_every_fleet(ships, hits, max_steps):
    """Returns None if it takes too many steps."""
    count = _Count(ships, hits, max_steps)
    try:
        count.every_fleet()
    except _OutOfSteps:
        return None
    return count


class _Count:
    """Adds up fleets. Ships are placed one at a time: first those that explain the hits,
    then the rest. Each fleet can be reached in only one way, so none is counted twice."""

    def __init__(self, ships, hits, max_steps=0):
        self.ships = ships
        self.hits = hits
        self.total = 0
        self.places = Counter()  # How many fleets have a ship in this place
        self.steps = 0
        self.max_steps = max_steps

    def every_fleet(self):
        self._add_all(tuple(range(len(self.ships))), 0, self.hits)

    def _add_all(self, left, taken, unexplained):
        """Add every way to place the ships that are left. Returns how many there are."""
        self.steps += 1
        if self.steps > self.max_steps:
            raise _OutOfSteps
        if len(left) == 1:
            return self._add_last(left[0], taken, unexplained, 1)

        found = 0
        for ship, place in self._next_places(left, taken, unexplained):
            others = tuple(other for other in left if other != ship)
            fleets = self._add_all(others, taken | place, unexplained & ~place)
            self.places[place] += fleets
            found += fleets
        return found

    def random_fleets(self):
        """Place the ships at random. A fleet reached by picking 1 of 100 places and then 1 of 80
        stands for 100 x 80 fleets, so it gets that weight, which keeps the estimate fair.
        Returns how many of them fit."""
        fitting = 0
        rng = random.Random(1)  # The same board always gets the same odds
        for _ in range(SAMPLES):
            left, taken, unexplained, weight = tuple(range(len(self.ships))), 0, self.hits, 1
            placed = []
            while len(left) > 1:
                choices = self._next_places(left, taken, unexplained)
                if not choices:
                    break  # A dead end, which counts as a fleet with weight 0
                ship, place = rng.choice(choices)
                weight *= len(choices)
                left = tuple(other for other in left if other != ship)
                taken |= place
                unexplained &= ~place
                placed.append(place)
            else:
                fleets = self._add_last(left[0], taken, unexplained, weight)
                for place in placed:
                    self.places[place] += fleets
                fitting += fleets > 0
        return fitting

    def _next_places(self, left, taken, unexplained):
        """The places to try next, as (ship, place): all those over the hit with the fewest, or
        those of the next ship if every hit is explained."""
        if not unexplained:
            return [(left[0], place) for place in self.ships[left[0]] if not place & taken]

        by_hit = {1 << i: [] for i in _to_numbers(unexplained)}
        for ship in left:
            for place in self.ships[ship]:
                if place & unexplained and not place & taken:
                    for hit, choices in by_hit.items():
                        if place & hit:
                            choices.append((ship, place))
        return min(by_hit.values(), key=len)

    def _add_last(self, ship, taken, unexplained, weight):
        """Add a fleet for each place of the last ship, which must explain all remaining hits."""
        places = [
            place for place in self.ships[ship]
            if not place & taken and place & unexplained == unexplained
        ]
        for place in places:
            self.places[place] += weight
        self.total += weight * len(places)
        return weight * len(places)


@lru_cache(maxsize=None)
def _all_places(length):
    """Every place on an empty board for a ship of this length."""
    return [
        _to_bits(get_tiles(length, *((along, across) if down else (across, along)), down))
        for down in (False, True)
        for across in range(SIZE)
        for along in range(SIZE - length + 1)
    ]


def _to_bits(tiles):
    return sum(1 << (row * SIZE + column) for row, column in set(tiles))


def _to_numbers(bits):
    """The positions of the bits that are set."""
    while bits:
        lowest = bits & -bits
        yield lowest.bit_length() - 1
        bits ^= lowest
