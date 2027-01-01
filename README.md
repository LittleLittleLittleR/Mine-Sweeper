# Mine-Sweeper

A website for strategy games in Python, each with a computer player built on logic and mathematics. Minesweeper, battleship and chess are ready, and more games are [planned](#planned).

The AI players use no machine learning and no language model. They see only what a human player sees and say why they make each move. In minesweeper and battleship they work out the chance of a mine or a ship on every tile. In chess they look several moves ahead.

![The menu: the title Little R's Games in bold rounded letters, 1970s orange stripes, and game boxes for Minesweeper, Battleship and Chess](docs/images/menu.png)

![A 16 by 16 minesweeper board partly solved by the AI: cream open tiles, amber covered tiles showing their chance of a mine, brown tiles with a mine symbol, and the reason for the last move beside the board](docs/images/ai-medium-board.png)

*A medium board part-way through an AI game, with the odds switched on. Cream tiles are open, and the AI is certain that the brown tiles are mines.*

![Two battleship boards side by side, enemy waters and your fleet: drawings of ships, bursts for hits, white pegs for misses, and on every other tile the chance of a ship, more orange where it is higher](docs/images/battleship-odds.png)

*Battleship with the odds switched on. The most orange tiles are the likeliest to hide a ship.*

![A chess board in amber and rust with flat cream and dark brown pieces. A blue arrow points out the hint, and beside the board are the reason, the scores of the best moves and the list of moves](docs/images/chess-hint.png)

*Chess after pressing Hint. The arrow is the move it advises, with the reason and the other good moves beside the board.*

It is for people who want to play, watch an AI explain its moves, or read small examples of probability and search at work in code.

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

Open <http://127.0.0.1:5000> and pick a game from the menu. Each game goes on where you left it. Press Ctrl+C in the terminal to stop the server.

### Minesweeper

The first board is small or medium, to fit your screen.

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

#### Get advice on your own board

Helper mode advises on a game you are playing somewhere else. Open it from the link on the minesweeper page, or at <http://127.0.0.1:5000/minesweeper/helper>.

1. Choose a size, or type the rows, columns and mines and press **New board**. Each side can be up to 30 tiles.
2. Pick a number, then click or drag over the tiles that show it. Use 0 for open tiles without a number, and leave flagged tiles covered.
3. Press **Get advice**. The tile to dig is outlined in blue, and every covered tile shows its chance of being a mine.

If no layout of mines fits what you entered, the page says so.

### Battleship

You and an enemy AI each hide five ships on a 10 by 10 board, then take turns to fire one shot. You go first. Sink all five enemy ships to win. Ships may touch each other, but not overlap.

| Control | What it does |
| --- | --- |
| **Shuffle my ships** | Hides both fleets again. After the first shot the button reads **New game** |
| Drag one of your ships | Moves it, before the first shot. Its shadow shows where it will land, in red if another ship is in the way |
| Press one of your ships | Turns it, before the first shot. The R key turns a ship while you drag it |
| Arrow keys, Enter | Moves or turns the ship you reached with the Tab key, before the first shot |
| Press a tile in enemy waters | Fires at it, and the enemy fires back |
| **AI move** | The AI fires one shot for you and gives its reason |
| **AI plays on** | The AI keeps firing for you until the game ends. Press again to pause |
| **Show the odds** | Writes the chance of a ship, in percent, on every tile not fired at. On your own board, these are the odds the enemy goes by |

A white peg is a miss and a burst is a hit. A sunk ship turns dark, with a burnt hole in each tile, and its name is crossed out below. If your device is set to show less motion, the splashes and explosions are left out. The page always shows why the enemy AI chose its shot.

#### Get advice on your own game

Open helper mode from the link on the battleship page, or at <http://127.0.0.1:5000/battleship/helper>. It works for the usual fleet of 5, 4, 3, 3 and 2 tiles.

1. Pick **Miss** or **Hit**, then press the tiles you have fired at.
2. Tick the ships you have sunk, and keep their tiles marked as hits. You don't need to say which hits belong to which ship.
3. Press **Get advice**. The tile to fire at is outlined in blue, and every other tile shows its chance of hiding a ship.

### Chess

Drag a piece to move it, or press it and then press the square it should go to. Dots show where it may go. With the keyboard, use the arrow keys and Enter.

| Control | What it does |
| --- | --- |
| **Play White**, **Play Black** | Starts a new game with you on that side. White moves first |
| **Easy**, **Medium**, **Hard** | Sets how far the AI looks ahead, from its next move on |
| **Hint** | Points out the best move for you with an arrow and says why, at full strength |
| **AI move** | The AI makes this move for you |
| **AI against AI** | The AI plays both sides until the game ends. Press **Pause** to take over your side |
| **Take back** | Goes back to before your last move |

All the rules are there, including castling, en passant and promotion. The game is a draw by stalemate, when a position comes up three times, after fifty moves each without a capture or a pawn move, or when only the kings and at most one bishop or knight are left.

The list beside the board uses the usual short names: N is a knight, B a bishop, R a rook, Q a queen and K a king. A name without a letter is a pawn move, x is a capture, + is check, # is checkmate and O-O is castling.

#### Get advice on your own game

Open helper mode from the link on the chess page, or at <http://127.0.0.1:5000/chess/helper>.

1. Copy your game in one of three ways:
   - **Follow a game:** play each move on the board, for both sides.
   - **Set up:** drag pieces onto the board, then choose whose turn it is and who may still castle.
   - Paste the position as text. Most chess sites can copy it for you, under the name FEN.
2. Press **Get advice**. An arrow shows the best move, with the reason and the other good moves beside the board.
3. Press **Play this move** if you played it, and go on with your opponent's answer.

Most chess sites and clubs count advice during a game against another person as cheating, so ask for it in practice games or afterwards.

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

## How the battleship AI decides

The AI fires at the tile with the highest chance of hiding a ship. The chance is the share of all possible fleets that have a ship there, among the fleets that fit every hit, miss and sunk ship so far.

```mermaid
flowchart TD
    A[Read the hits, misses and sunk ships] --> B[List where each ship can still be]
    B --> C{Few enough fleets to count?}
    C -->|Yes| D[Count every fleet]
    C -->|No| E[Build 1,500 random fleets that fit]
    D --> F[Fire at the tile with the highest chance]
    E --> F
```

At the start there are billions of possible fleets, so the AI estimates from random ones, and its reason says "about". Such an estimate can be a few percentage points off. Later on, usually once two or three ships are left, it counts every fleet and the chances are exact.

The enemy AI plays by the same method and never looks at where your ships are. Over 540 random fleets, the AI needed 45 shots on average to sink all five ships, out of 100 tiles.

## How the chess AI decides

The AI builds a tree: each of its moves, each answer to those, its answers to those, and so on. At the end of every branch it scores the position, then works back to the move that is best even if the other side always answers well. This is called minimax.

```mermaid
flowchart TD
    A[List my legal moves] --> B[For each one, look at every answer, and the answers to those]
    B --> C[At the end of a branch, finish any captures and score the position]
    C --> D[Work back: each side picks what is best for itself]
    D --> E{Time left?}
    E -->|Yes| F[Look one step further, best moves first] --> B
    E -->|No| G[Pick by chance among the moves that are about as good]
```

- **The score** adds up the pieces, counted in pawns: a knight is worth about 3, a rook 5 and a queen 9. Pieces on useful squares, pawns with a free way forward and a pair of bishops earn a little extra.
- **Skipping branches** is what makes it quick. Once one answer shows that a move is worse than another, the rest of that branch can't matter (alpha-beta pruning). It also remembers positions that it reached before in a different order.
- **Chance** makes every game different. The AI picks at random among the moves whose score is close to the best, and the better ones get picked more often. It never does so when it can force checkmate. Hints and helper mode always give the best move.

| Level | Looks ahead | Picks among moves within |
| --- | --- | --- |
| Easy | 1 move, then captures | 0.8 pawns of the best |
| Medium | 3 moves, then captures | 0.3 pawns |
| Hard | As far as it gets in about a second, often 6 to 9 moves | 0.15 pawns |

Moves are counted for both sides, so 3 moves are mine, yours and mine. In test games against each other, Medium won all 30 against Easy, and Hard, with a twentieth of its usual time, won all 10 against Medium.

Unlike the other games, chess runs in the browser, in JavaScript. Looking ahead is a second of hard work for every move. The player's own device does it for free and keeps the site within the free hosting plan.

## How the code is organised

```text
app.py                   Starts the site: the menu, plus every game in the list
games/
  __init__.py            GAMES, the list of games on the site
  game.py                What each game must provide
  web.py                 Reading requests and showing chances, for every game
  minesweeper/           Everything about minesweeper
    board.py             Rules: placing mines, digging, win and loss checks
    solver.py            The exact chance of a mine under each tile
    ai_player.py         Picks the safest tile and explains why
    routes.py            Web pages and moves; rebuilds each player's match
    templates/, static/  The two pages, their JavaScript and styles
    terminal/            The two older terminal games
  battleship/            Everything about battleship
    fleet.py             Rules: placing ships, firing, sinking
    solver.py            The chance of a ship on each tile
    ai_player.py         Picks the likeliest tile and explains why
    routes.py            Web pages and moves; rebuilds each player's match
    templates/, static/  The two pages, their JavaScript and styles
  chess/                 Everything about chess
    routes.py            The two web pages. The rest runs in the browser, in static/:
    static/rules.js      Rules: how pieces move, check, and how a game ends
    static/notation.js   Positions and moves as text, such as "Nf3"
    static/evaluate.js   The score of a position
    static/search.js     Looks ahead in the tree of moves
    static/player.js     The three levels, the pick by chance and the reason
    static/worker.js     Runs the AI beside the page, so that the board doesn't freeze
    static/board.js      Draws the board and moves pieces by mouse, touch or keyboard
    static/page.js       What the game page and helper mode share
    static/main.js       The game page
    static/helper.js     Helper mode
templates/, static/      The menu, and the layout and styles every game shares
tests/                   Automated tests
```

Each game keeps its rules, AI player and pages in its own folder, so one game can change without touching another.

### Add a game

1. Create `games/<name>/`, with the rules and the AI player in their own files.
2. Add `routes.py` with a Flask blueprint: a group of pages that share one address. Name the blueprint after the game, using letters, digits and underscores, set its `static_folder` and `template_folder` as minesweeper does, and give it a function called `page` at `/`. `games/web.py` and `static/send.js` help the page and the server talk to each other.
3. Put its template in `templates/<name>/` inside that folder, starting with `{% extends "base.html" %}` for the shared header.
4. Draw the picture for its box in the menu, 236 by 170, and save it as `static/box.svg` inside that folder.
5. In the folder's `__init__.py`, create `GAME` as `games/minesweeper/__init__.py` does. The `slug` must match the blueprint's name, and `colour` is the colour of the box.
6. Add it to `GAMES` in `games/__init__.py`, and take it out of `COMING_SOON` if it is there. The menu shows it, and the tests in `tests/test_site.py` cover it.

### How moves work

This is about minesweeper and battleship. In chess, the browser plays by itself and asks the server only for the pages.

The browser leaves the rules to the server. It sends each action as a JSON POST request and redraws the board from the reply. The server remembers nothing between moves. Each reply has a `saved` game, which the browser keeps and sends back with the next move. This lets any number of people play at once without a database, and a game is still there when its player returns. It also means that players can look up their own hidden mines or the enemy's ships.

Rows and columns count from 0. In both games `result` is `1` for a win, `-1` for a loss and `0` while the game continues.

Minesweeper, under `/minesweeper/`:

| Route | Request body | Purpose |
| --- | --- | --- |
| `new` | `{"size": "medium"}` | Start a new board |
| `dig` | `{"saved": {...}, "tile": [3, 4]}` | Dig row 3, column 4, counting from 0 |
| `dig_ai` | `{"saved": {...}}` | Make one AI move |
| `advise` | `{"board": [[null, 1, 0]], "mines": 1}` | Helper mode: advise on this board |

The first three return the board, its number of mines, the chance for each covered tile and the `result`. In the board, `null` is a covered tile and `-1` is a mine. AI moves add the reason and the tiles it knows are mines.

Battleship, under `/battleship/`. In `advise`, ships are numbered from 0, the carrier, to 4, the destroyer:

| Route | Request body | Purpose |
| --- | --- | --- |
| `new` | `{}` | Start a new game with two random fleets |
| `fire` | `{"saved": {...}, "tile": [3, 4]}` | Fire, then let the enemy fire back |
| `fire_ai` | `{"saved": {...}}` | Let the AI choose your shot |
| `advise` | `{"misses": [[0, 0]], "hits": [[4, 4]], "sunk": []}` | Helper mode: advise on these shots |

The first three return `you` and `enemy`, each with its misses, hits, ships and chances, and the `result`. Shots add what happened and the AI's reasons. Arranging your ships happens in the browser, which changes their places in the `saved` game. The server checks the whole fleet with every shot.

## Develop and check

Install the test tools once, then run the tests from the top folder. GitHub runs the same tests on every pull request.

```bash
python -m pip install -r requirements-dev.txt
python -m pytest
```

The rules and the AI of chess have their own tests, which need [Node.js](https://nodejs.org) 22.7 or newer and nothing else:

```bash
node --test "tests/chess/*.test.mjs"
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

**In the browser**

- Two tabs in the same browser save to the same place, so the last one to move is the one that is kept.
- The chess AI knows no openings by heart and judges long endgames poorly.
- Battleship has one board size, one fleet and one level of AI.

**Minesweeper in the terminal**

- `minesweeper_v2.py` never announces a win; press Ctrl+C when you have opened every safe tile. It also places slightly fewer mines than it states.
- In `minesweeper_v2.py`, digging a flagged tile opens it, even if it is a mine.
- `minesweeper.py` ends the game when no blank tiles remain, without checking that your flags are correct.

## Planned

Codenames is next, then Secret Hitler and Avalon, all played by traditional AI and mathematics. Like the first three, each game will have two modes:

- **AI plays:** the computer plays by itself and shows its reasoning.
- **Helper:** you enter the state of a real-life game and get advice on the next move.
