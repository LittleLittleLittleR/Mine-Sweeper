// Addresses such as 'dig' are relative, so they stay under this game's own /minesweeper/ path.

const STORAGE_KEY = 'minesweeper-1'; // Change the number when the saved game changes shape

let state = null; // The game: the server's last reply and the player's flags
let last_move = Promise.resolve(); // Settles when the move before is finished
let game_number = 0; // Goes up with each new board, so "AI plays on" stops when one is started
let digging_all = null; // The number of the game that "AI plays on" is playing

function show_message(text) {
    document.getElementById('result').textContent = text;
}

function draw() {
    if (!state) {
        return;
    }

    const chances = read_chances(state.chances);
    const flagged = new Set(state.flagged.map(coords => coords.join(' ')));
    const ai_flagged = new Set(state.ai_flagged.map(coords => coords.join(' ')));
    const show_chances = document.getElementById('show_chances').checked;
    const board_div = clear_board(state.board[0].length);
    let found = 0; // Covered tiles with either kind of flag

    state.board.forEach((row, i) => {
        row.forEach((value, j) => {
            const button = document.createElement('button');
            button.id = `${i} ${j}`;
            button.className = 'board_button';

            if (value === null) {
                // Covered. A flagged tile cannot be dug by a click.
                const toggle_flag = () => flag(button.id, !flagged.has(button.id));
                button.oncontextmenu = toggle_flag;
                button.onclick = () => {
                    if (document.getElementById('place_flags').checked) {
                        toggle_flag();
                    } else if (!flagged.has(button.id)) {
                        dig(button.id);
                    }
                };

                // The two kinds of flag can be on the same tile, and then both show
                if (ai_flagged.has(button.id)) {
                    button.classList.add('ai_flagged');
                    button.setAttribute('aria-label', 'mine, says the AI');
                }
                if (flagged.has(button.id)) {
                    button.classList.add('button_flagged');
                    button.setAttribute('aria-label', 'your flag');
                }
                if (ai_flagged.has(button.id) || flagged.has(button.id)) {
                    found++;
                }
                if (show_chances && button.id in chances && !ai_flagged.has(button.id)) {
                    show_chance(button, chances[button.id]);
                }
            } else if (value === -1) {
                button.classList.add('exploded');
                button.setAttribute('aria-label', 'mine');
            } else {
                show_number(button, value);
            }
            board_div.append(button);
        });
    });

    document.getElementById('mines_left').textContent = state.mines - found;
    for (const button of document.querySelectorAll('.size')) {
        button.setAttribute('aria-pressed', button.dataset.size === state.saved.size);
    }
    show_message({'1': 'Board cleared!', '-1': 'Boom! That was a mine.', '0': ''}[state.result]);
    document.getElementById('reason').textContent = state.reason || 'Press AI move to see how it thinks.';
}

// The game is kept in this browser, so it is still here after a visit to another page
function save() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
        // Some private windows don't allow it. The game still works until the page is closed.
    }
}

// Returns whether there was a game to go on with
function load() {
    try {
        state = JSON.parse(localStorage.getItem(STORAGE_KEY));
        draw();
        return state !== null;
    } catch {
        return false; // Not a game this version of the page can read
    }
}

// Makes a move and redraws the board. If the server refuses, the board on screen stays as it is.
// Moves wait for each other, because each one needs the saved game from the one before.
function play(action, data) {
    const this_game = game_number;
    const move = last_move.then(async () => {
        if (this_game !== game_number) {
            return false; // A new board was started in the meantime
        }
        if (action === 'dig' && is_flagged(data.tile)) {
            return false; // The player flagged the tile while this dig was waiting
        }
        const reply = await send(action, {...data, saved: state?.saved});
        if (this_game !== game_number) {
            return false;
        }
        if (reply.error) {
            show_message(reply.error);
            return false;
        }
        state = {...state, ...reply}; // Keeps what a reply leaves out, such as the flags
        save();
        draw();
        return state.result === 0;
    }).catch(() => {
        show_message("Can't reach the server. Try again.");
        return false;
    });
    last_move = move;
    return move;
}

async function initialise(size) {
    game_number++;
    const this_game = game_number;
    last_move = Promise.resolve(); // Moves on the old board don't matter any more
    const board_div = document.getElementById('board_div');
    board_div.inert = true; // Clicks on the old board shouldn't dig on the new one
    await play('new', {size: size});
    if (this_game === game_number) {
        board_div.inert = false;
    }
}

function dig(id) {
    return play('dig', {tile: id.split(' ').map(Number)});
}

function is_flagged(tile) {
    return state.flagged.some(flag => flag.join(' ') === tile.join(' '));
}

// Flags are only for the player, so the server doesn't need to know about them
function flag(id, flagged) {
    state.flagged = state.flagged.filter(tile => tile.join(' ') !== id);
    if (flagged) {
        state.flagged.push(id.split(' ').map(Number));
    }
    save();
    draw();
}

function dig_one() {
    if (digging_all !== game_number) {
        play('dig_ai', {});
    }
}

async function dig_all() {
    if (digging_all === game_number) {
        return;
    }
    const this_game = game_number;
    digging_all = this_game;
    while (await play('dig_ai', {}));
    if (digging_all === this_game) {
        digging_all = null;
    }
}

// Go on with the board that was left, or start one that fits the screen
document.addEventListener('DOMContentLoaded', () => {
    if (!load()) {
        initialise(window.innerWidth < 870 ? 'small' : 'medium');
    }
});

document.addEventListener('contextmenu', event => {
    event.preventDefault(); // A right-click places a flag, so the browser's own menu stays away
});
