# Mine-Sweeper

A website for strategy games in Python, each with a computer player built on logic and mathematics. Minesweeper is the first game, and more are [planned](#planned).

The minesweeper AI uses no machine learning and no language model. It sees only what a human player sees, and counts the layouts of mines that fit the numbers to find each tile's exact chance of being a mine. It digs the safest tile and says why.

![The menu: the title Little R's Games in bold rounded letters, 1970s orange stripes, and game boxes for Minesweeper, Battleship and Chess](docs/images/menu.png)

![A 16 by 16 minesweeper board partly solved by the AI: cream open tiles, amber covered tiles showing their chance of a mine, brown tiles with a mine symbol, and the reason for the last move beside the board](docs/images/ai-medium-board.png)

*A medium board part-way through an AI game, with the odds switched on. Cream tiles are open, and the AI is certain that the brown tiles are mines.*

It is for people who want to play, watch an AI explain its moves, or read a small example of probability at work in code.

## Install

You need Python 3.10 or newer, and Git. If `python` is not found, use `python3`:

```bash
git clone https://github.com/LittleLittleLittleR/Mine-Sweeper.git
cd Mine-Sweeper
python -m venv .venv
source .venv/bin/activate    # Windows: .venv\Scripts\activate
python -m pip install -r requirements.txt
```

## Play in the browser

```bash
python app.py
```

Open <http://127.0.0.1:5000> and pick a game from the menu. Minesweeper starts with a board that fits your screen, or goes on with the one you left. Press Ctrl+C in the terminal to stop the server.

| Control | What it does |
| --- | --- |
| **Small**, **Medium**, **Large** | Starts a new board: 8x8, 16x16, or 16 rows by 30 columns |
| Left-click a covered tile | Digs it. A tile with no mines around it also opens its neighbours |
| Right-click a covered tile | Adds or removes your flag, shown on a red tile. A flagged tile cannot be dug by clicking |
| **AI move** | The AI makes one move and gives its reason. Tiles it knows are mines turn brown, with a mine symbol |
| **AI plays on** | The AI keeps moving until it wins or loses |
| **Place flags** | Makes a click or tap place a flag instead of digging, for phones without a right-click |
| **Show the odds** | Writes the chance of a mine, in percent, on every covered tile without a flag or mine symbol |

The first dig on a board, whether yours or the AI's, is never a mine, and neither are the tiles next to it. You win when every tile without a mine is open. Digging a mine ends the game.

You can take turns with the AI on the same board. It works from the open numbers and ignores your flags.

### Get advice on your own board

Helper mode advises on a game you are playing somewhere else. Open it from the link on the minesweeper page, or at <http://127.0.0.1:5000/minesweeper/helper>.

1. Choose a size, or type the rows, columns and mines and press **New board**. Each side can be up to 30 tiles.
2. Pick a number, then click or drag over the tiles that show it. Use 0 for open tiles without a number, and leave flagged tiles covered.
3. Press **Get advice**. The tile to dig is outlined in blue, and every covered tile shows its chance of being a mine.

If no layout of mines fits what you entered, the page says so.

## Play minesweeper in the terminal

Two older versions, without an AI player, are in `games/minesweeper/terminal/`. The first one needs NumPy:

```bash
python -m pip install numpy
python games/minesweeper/terminal/minesweeper_v2.py
python games/minesweeper/terminal/minesweeper.py
```

Both ask for a difficulty, then for an action, a row and a column each turn. In `minesweeper_v2.py` the first turn is always a dig, so it skips the action. Press Ctrl+C to quit.

| | `minesweeper_v2.py` | `minesweeper.py` |
| --- | --- | --- |
| Difficulty | `E` 8x8, `M` 16x16, `H` 16 rows by 30 columns | `e` 9x9, `m` 16x16, `h` 25x25 |
| Actions | `D` dig, `F` flag or unflag (capitals) | `d` dig, `f` flag or unflag (lower case) |
| Rows and columns | Start at 1 | Start at 0 |
| Covered tile | `?` | Blank |
| Open tile with no mines around it | Blank | `0` |
| First dig | Always safe | Can be a mine |
| Digging an open number | Opens its unflagged neighbours, but only if at least that many are flagged | Opens its unflagged neighbours without counting flags, so it can hit a mine |
| Winning | Not announced | Open every safe tile and flag every mine |

## How the minesweeper AI decides

On every move, the AI works out the exact chance of a mine under each covered tile, then digs the lowest. The chance is the share of all possible mine layouts that have a mine on that tile. Listing every layout would take far too long, so it counts them in groups:

1. **Group.** Tiles that touch exactly the same open numbers are interchangeable, so they are counted together.
2. **Split.** Areas of the board with no number in common are counted separately.
3. **Join.** The areas, and the tiles that touch no number, are combined through the total number of mines. This is how the AI can tell that a far-off tile is safe because every mine is already accounted for.

```mermaid
flowchart TD
    A[Read the open numbers] --> B[Group tiles that touch the same numbers]
    B --> C[Split into separate areas]
    C --> D[Count the mine layouts in each area]
    D --> E[Join them using the total number of mines]
    E --> F[Dig the tile with the lowest chance]
```

A tile at 0% is certain to be safe, and one at 100% is certain to be a mine. When no tile is certain to be safe, the AI has to take a risk, so it can still lose. Digging the safest tile now is also not always the best choice for the moves after it. It won about this share of its games, measured over 1,000 games on small and medium and 500 on large:

| Board | Mines | Games won |
| --- | --- | --- |
| Small | 10 | 90% |
| Medium | 40 | 85% |
| Large | 85 | 70% |

## How the code is organised

```text
app.py                   Starts the site: the menu, plus every game in the list
games/
  __init__.py            GAMES, the list of games on the site
  game.py                What each game must provide
  minesweeper/           Everything about minesweeper
    board.py             Rules: placing mines, digging, win and loss checks
    solver.py            The exact chance of a mine under each tile
    ai_player.py         Picks the safest tile and explains why
    routes.py            Web pages and moves; rebuilds each player's match
    templates/, static/  The two pages, their JavaScript and styles
    terminal/            The two older terminal games
templates/, static/      The menu, and the layout and styles every game shares
tests/                   Automated tests
```

Each game keeps its rules, AI player and pages in its own folder, so one game can change without touching another.

### Add a game

1. Create `games/<name>/`, with the rules and the AI player in their own files.
2. Add `routes.py` with a Flask blueprint: a group of pages that share one address. Name the blueprint after the game, using letters, digits and underscores, set its `static_folder` and `template_folder` as minesweeper does, and give it a function called `page` at `/`.
3. Put its template in `templates/<name>/` inside that folder, starting with `{% extends "base.html" %}` for the shared header.
4. Draw the picture for its box in the menu, 236 by 170, and save it as `static/box.svg` inside that folder.
5. In the folder's `__init__.py`, create `GAME` as `games/minesweeper/__init__.py` does. The `slug` must match the blueprint's name, and `colour` is the colour of the box.
6. Add it to `GAMES` in `games/__init__.py`, and take it out of `COMING_SOON` if it is there. The menu shows it, and the tests in `tests/test_site.py` cover it.

### Minesweeper's moves

The browser holds no game logic. It sends each action to the server as a JSON POST request under `/minesweeper/` and redraws the board from the reply:

| Route | Request body | Purpose |
| --- | --- | --- |
| `new` | `{"size": "medium"}` | Start a new board |
| `dig` | `{"saved": {...}, "tile": [3, 4]}` | Dig row 3, column 4, counting from 0 |
| `dig_ai` | `{"saved": {...}}` | Make one AI move |
| `advise` | `{"board": [[null, 1, 0]], "mines": 1}` | Helper mode: advise on this board |

The first three return the board, its number of mines, the chance for each covered tile and a `result`: `1` for a win, `-1` for a loss, `0` while the game continues. In the board, `null` is a covered tile and `-1` is a mine. AI moves add the reason and the tiles it knows are mines.

The server remembers nothing between moves. Each reply has a `saved` game, which the browser keeps and sends back with the next move. This lets any number of people play at once without a database, and a game is still there when its player returns. It also means that players can look up where their own mines are.

## Develop and check

Install the test tools once, then run the tests from the top folder. GitHub runs the same tests on every pull request.

```bash
python -m pip install -r requirements-dev.txt
python -m pytest
```

While you work on the code, start the site with `flask run --debug` instead. It restarts when you save a Python file, and your game carries on. Use it only on your own machine.

To watch the AI without a browser, start `python` in the top folder and paste this in, then press Enter until it runs. It plays one full game and prints the reason for each move, then `1` for a win or `-1` for a loss:

```python
from games.minesweeper.ai_player import choose_move, first_move
from games.minesweeper.board import Minesweeper
from games.minesweeper.solver import mine_chances

game = Minesweeper("medium")
result = game.turn(*first_move(game.get_board()).tile)
while result == 0:
    board = game.get_board()
    move = choose_move(board, mine_chances(board, game.bombs))
    print(move.reason)
    result = game.turn(*move.tile)

print(result)
```

The look of the site is in `static/site.css`: the colours, the lettering, the stripes, the buttons and the layout of a game page. Styles that only one game needs go in that game's folder. The fonts, Shrikhand and DM Sans, are free to use under the Open Font License, included in `static/fonts/`.

## Put it online

The site is ready for [Vercel](https://vercel.com/docs/frameworks/backend/flask). Import the repository there and keep the suggested settings; it needs no database and no secret keys. `vercel.json` places it in Singapore and leaves out the files the site doesn't need. After that, every merge into `main` goes live.

## Known limitations

**Minesweeper in the browser**

- Two tabs in the same browser save to the same place, so the last one to move is the one that is kept.

**Minesweeper in the terminal**

- `minesweeper_v2.py` never announces a win; press Ctrl+C when you have opened every safe tile. It also places slightly fewer mines than it states.
- In `minesweeper_v2.py`, digging a flagged tile opens it, even if it is a mine.
- `minesweeper.py` ends the game when no blank tiles remain, without checking that your flags are correct.

## Planned

Battleship is next, then chess, Codenames, Secret Hitler and Avalon, all played by traditional AI and mathematics. Like minesweeper, each game will have two modes:

- **AI plays:** the computer plays by itself and shows its reasoning.
- **Helper:** you enter the state of a real-life game and get advice on the next move.
