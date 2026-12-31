"""The rules of battleship: placing a fleet, firing at it, and checking whether it is sunk."""

import random

SIZE = 10  # Rows and columns

# (name, length), in the order that every list of ships in this folder uses
SHIPS = (("Carrier", 5), ("Battleship", 4), ("Cruiser", 3), ("Submarine", 3), ("Destroyer", 2))


def get_tiles(length, row, column, down):
    """The tiles of a ship whose top or left end is at this row and column."""
    return [(row + i, column) if down else (row, column + i) for i in range(length)]


def keep_on_board(length, row, column, down):
    """Slide a ship that sticks out over the edge back onto the board."""
    if down:
        return min(row, SIZE - length), column
    return row, min(column, SIZE - length)


class Fleet:
    """One player's five ships, and the shots fired at them.

    A place is (row, column, down): the ship's top or left end, and whether it lies downwards.
    """

    def __init__(self, places, shots=()):
        self.places = list(places)
        self.ships = [
            get_tiles(length, *place) for (_, length), place in zip(SHIPS, self.places)
        ]
        self.shots = set(shots)

    @classmethod
    def at_random(cls):
        """Every allowed layout is equally likely, because one that overlaps is thrown away whole."""
        while True:
            places = []
            for _, length in SHIPS:
                down = random.random() < 0.5
                along, across = random.randint(0, SIZE - length), random.randrange(SIZE)
                places.append((along, across, True) if down else (across, along, False))
            fleet = cls(places)
            if fleet.is_allowed():
                return fleet

    def is_allowed(self):
        """Ships may touch, but not overlap or leave the board."""
        tiles = [tile for ship in self.ships for tile in ship]
        on_board = all(0 <= row < SIZE and 0 <= column < SIZE for row, column in tiles)
        return on_board and len(set(tiles)) == len(tiles)

    def fire(self, tile):
        """Returns "miss", "hit", or the name of the ship if this shot sank it."""
        self.shots.add(tile)
        for (name, _), ship in zip(SHIPS, self.ships):
            if tile in ship:
                return name if self.shots.issuperset(ship) else "hit"
        return "miss"

    def is_sunk(self, number):
        return self.shots.issuperset(self.ships[number])

    def all_sunk(self):
        return all(self.is_sunk(number) for number in range(len(SHIPS)))

    def what_the_shooter_sees(self):
        """Returns the misses, the hits on ships still afloat, the tiles of sunk ships,
        and the lengths of the ships still afloat."""
        hits, sunk, afloat = set(), set(), []
        for number, ship in enumerate(self.ships):
            if self.is_sunk(number):
                sunk.update(ship)
            else:
                hits.update(self.shots.intersection(ship))
                afloat.append(len(ship))
        return self.shots - hits - sunk, hits, sunk, afloat
