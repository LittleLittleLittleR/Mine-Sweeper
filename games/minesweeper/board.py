"""The rules of minesweeper: placing mines, digging, and checking for a win or loss."""

import random

## None: Have not assign a value to the cell
## -1: Bomb
## 0-8: Safe tile with the number indicating the number of bombs around it

SIZE_DICT = {
            "small": [8, 8, 10],
            "medium": [16, 16, 40],
            "large": [16, 30, 85]
        }

SURROUNDINGS = ((-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 0), (0, 1), (1, -1), (1, 0), (1, 1))

class Cell():
    def __init__(self):
        self.value = None
        self.uncover = False

class Minesweeper():
    def __init__(self, size):
        self.rows, self.columns, self.bombs = SIZE_DICT[size]
        self.board = [[Cell() for y in range(self.columns)] for x in range(self.rows)]
        self.bomb_lst = []
        self.started = False

    def get_board(self):
        board = []
        for row in self.board:
            temp_row = []
            for cell in row:
                if cell.uncover:
                    temp_row.append(cell.value)
                else:
                    temp_row.append(None)
            board.append(temp_row)
        return board

    def get_surroundings(self, row, column):
        surrounding_lst = []
        for x, y in SURROUNDINGS:
            new_row, new_column = row+x, column+y
            if 0 <= new_row < self.rows and 0 <= new_column < self.columns:
                surrounding_lst.append((new_row, new_column))
        return surrounding_lst

    def make_bombs(self, row, column):
        # out-of-bound where bombs cannot be made on these coords
        oob = set(self.get_surroundings(row, column))

        allowed = [
            (x, y) for x in range(self.rows) for y in range(self.columns) if (x, y) not in oob
        ]
        self.bomb_lst = random.sample(allowed, self.bombs)

    def count_bombs(self, row, column):
        count = 0
        s_coords = self.get_surroundings(row, column)
        for coords in s_coords:
            if coords in self.bomb_lst:
                count += 1
        return count

    def set_values(self):
        for x, y in self.bomb_lst:
            self.board[x][y].value = -1

        for x in range(self.rows):
            for y in range(self.columns):
                if not self.board[x][y].value:
                    self.board[x][y].value = self.count_bombs(x, y)


    def initialise(self, row, column):
        # row and column are where the user/AI first clicked to ensure it is not a bomb
        self.make_bombs(row, column)
        self.set_values()

    def restore(self, bombs, uncovered):
        """Put back a game that was started earlier."""
        self.bomb_lst = bombs
        self.set_values()
        for x, y in uncovered:
            self.board[x][y].uncover = True
        self.started = True

    def get_uncovered(self):
        return [
            (x, y) for x in range(self.rows) for y in range(self.columns) if self.board[x][y].uncover
        ]

    def get_result(self):
        # 1 is a win, -1 a loss, 0 still playing
        if self.check_lose():
            return -1
        elif self.check_win():
            return 1
        else:
            return 0

    def dig(self, dig_lst):
        while dig_lst:
            x, y = dig_lst.pop()

            self.board[x][y].uncover = True

            if self.board[x][y].value == 0:
                s_coords = self.get_surroundings(x, y)
                for a, b in s_coords:
                    if not self.board[a][b].uncover and (a, b) not in dig_lst:
                        dig_lst.add((a, b))

    def check_lose(self):
        for row in self.board:
            for cell in row:
                if cell.value == -1 and cell.uncover:
                    return True
        return False

    def check_win(self):
        for row in self.board:
            for cell in row:
                if cell.value != -1 and not cell.uncover:
                    return False
        return True

    def turn(self, row, column):
        if not self.started:
            self.initialise(row, column)
            self.started = True
        self.dig({(row, column)})
        return self.get_result()
