# Mine-Sweeper

A website for strategy games in Python, each with a computer player built on logic and mathematics. Minesweeper is the first game, and more are [planned](#planned).

The minesweeper AI uses no machine learning and no language model. It sees only what a human player sees, turns each visible number into a small fact about the tiles around it, and combines those facts to work out which tiles are safe. When nothing is certain, it guesses.

![A 16 by 16 minesweeper board partly solved by the AI: green opened tiles showing numbers, red tiles flagged as mines, and grey tiles still covered](docs/images/ai-medium-board.png)

*A medium board part-way through an AI game. The menu leads to this page. Green tiles are open, red tiles are flagged as mines, and grey tiles are still covered.*

It is for people who want to play, watch a logic-based player work, or read a small example of rule-based reasoning in code.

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

Open <http://127.0.0.1:5000> and pick a game from the menu. In minesweeper, choose a board size first; the other controls need a board. Press Ctrl+C in the terminal to stop the server.

| Control | What it does |
| --- | --- |
| **small**, **medium**, **large** | Starts a new board: 8x8, 16x16, or 16 rows by 30 columns |
| Left-click a covered tile | Digs it. A tile with no mines around it also opens its neighbours |
| Right-click a covered tile | Adds or removes a flag. A tile shown in red cannot be dug by clicking |
| **Dig 1** | The AI makes one move on the current board |
| **Dig All** | The AI keeps moving until it wins or loses. |

The first dig on a board, whether yours or the AI's, is never a mine, and neither are the tiles next to it. You win when every numbered tile is open. If a mine is dug, it shows as `X` and the page says LOSE.

You can take turns with the AI on the same board. It reads the open numbers but keeps its own flags and ignores yours. If you dig first, the AI's own first move is still a random guess and can hit a mine.

## Play minesweeper in the terminal

Two older versions, without an AI player, are in `games/minesweeper/terminal/`:

```bash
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

Each open number is a **constraint**: a group of covered tiles and how many mines are among them. On every move the AI rebuilds its constraints from the board, leaving out tiles it already knows about, and applies these rules:

1. **No mines left.** If a group contains 0 mines, all its tiles are safe.
2. **All mines.** If a group contains as many mines as tiles, all its tiles are mines, so the AI flags them.
3. **Subset rule.** If one group sits entirely inside another, subtract it. For example, if A and B hold 1 mine, and A, B and C also hold 1 mine, then C holds 0 and is safe.

Newly found safe tiles and mines simplify the other groups, so rules 1 and 2 repeat until nothing changes. The subset rule runs once per move.

```mermaid
flowchart TD
    A[Read the visible board] --> B[Turn numbers into constraints]
    B --> C[Apply the subset rule]
    C --> D[Mark safe tiles and flag mines until nothing changes]
    D --> E{Known safe tile?}
    E -- Yes --> F[Dig a safe tile]
    E -- No --> G[Dig a random tile that is covered and not flagged]
```

The first move is always random. Later guesses are random too: the AI does not work out which tile is least likely to be a mine, so it can lose.

## How the code is organised

```text
app.py                   Starts the site: the menu, plus every game in the list
games/
  __init__.py            GAMES, the list of games on the site
  game.py                What each game must provide
  minesweeper/           Everything about minesweeper
    board.py             Rules: placing mines, digging, win and loss checks
    ai_player.py         Knowledge_AI, the logic player
    routes.py            Web pages and moves; holds the current match
    templates/, static/  The page, its JavaScript and its styles
    terminal/            The two older terminal games
templates/, static/      The menu, and the layout and styles every game shares
tests/                   Automated tests
```

Each game keeps its rules, AI player and pages in its own folder, so one game can change without touching another.

### Add a game

1. Create `games/<name>/`, with the rules and the AI player in their own files.
2. Add `routes.py` with a Flask blueprint: a group of pages that share one address. Name the blueprint after the game, using letters, digits and underscores, and give it a function called `page` at `/`.
3. Put its template in `templates/<name>/` inside that folder, starting with `{% extends "base.html" %}` for the shared header.
4. In the folder's `__init__.py`, create `GAME` as `games/minesweeper/__init__.py` does. The `slug` must match the blueprint's name.
5. Add it to `GAMES` in `games/__init__.py`. The menu shows it, and the tests in `tests/test_site.py` cover it.

### Minesweeper's moves

The browser holds no game logic. It sends each action to the server as a JSON POST request under `/minesweeper/` and redraws the board from the reply:

| Route | Request body | Purpose |
| --- | --- | --- |
| `initialise` | `{"size": "medium"}` | Start a new board |
| `dig` | `{"coords": "3 4"}` | Dig row 3, column 4, counting from 0 |
| `flag` | `{"coords": "3 4", "flagged": true}` | Add or remove your flag |
| `dig_ai` | `{}` | Make one AI move |

Both dig routes return the board, the open tiles, the flags and a `result`: `1` for a win, `-1` for a loss, `0` while the game continues. In the board, `null` is a covered tile and `-1` is a mine.

## Develop and check

Install the test tools once, then run the tests from the top folder. GitHub runs the same tests on every pull request.

```bash
python -m pip install -r requirements-dev.txt
python -m pytest
```

While you work on the code, start the site with `flask run --debug` instead. It restarts when you save a Python file, which also clears the current game. Use it only on your own machine.

To watch the AI without a browser, start `python` in the top folder and paste this in, then press Enter until it runs. It plays one full game and prints `1` for a win or `-1` for a loss:

```python
from games.minesweeper.ai_player import Knowledge_AI
from games.minesweeper.board import Minesweeper

game, ai, result = Minesweeper("medium"), Knowledge_AI("medium"), 0
while result == 0:
    (row, column), flags = ai.play(game.get_board())
    result = game.turn(row, column)

print(result)
```

## Known limitations

**Minesweeper in the browser**

- Boards have slightly fewer mines than intended, because random picks that repeat, or that land next to the first dig, are skipped: on average about 8 of 10 (small), 36 of 40 (medium) and 77 of 85 (large).
- **Dig 1** sometimes appears to do nothing, because the AI picked a tile that was already open. Press it again.
- After an AI move, your own flags disappear until your next dig. While hidden, those tiles can be dug by clicking. The AI's flags disappear in the same way after your dig.
- The server holds one board, shared by every open tab.
- Flags need a right-click, so some phones cannot place them.

**Minesweeper in the terminal**

- `minesweeper_v2.py` never announces a win; press Ctrl+C when you have opened every safe tile. It also places slightly fewer mines than it states.
- In `minesweeper_v2.py`, digging a flagged tile opens it, even if it is a mine.
- `minesweeper.py` ends the game when no blank tiles remain, without checking that your flags are correct.

## Planned

None of this exists yet. The aim is for traditional AI and mathematics to play more strategy games, such as battleship, chess, Codenames, Secret Hitler and Avalon. Each game would have two modes:

- **AI plays:** the computer plays by itself and shows its reasoning.
- **Helper:** you enter the state of a real-life game and get advice on the next move.
