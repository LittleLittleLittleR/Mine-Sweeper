// Addresses such as 'fire' are relative, so they stay under this game's own /battleship/ path.

const STORAGE_KEY = 'battleship-1'; // Change the number when the saved game changes shape
const PAUSE = 500; // Milliseconds between moves when the AI plays on, so you can follow it

let state = null; // The game: what the server said last
let last_move = Promise.resolve(); // Settles when the move before is finished
let game_number = 0; // Goes up with each new game, so moves for the old one are dropped
let playing_on = false; // Whether "AI plays on" is running
let run = 0; // Goes up when "AI plays on" starts or stops, so an old run can tell that it is over
let starting = false; // Whether a new game is on its way from the server
let selected = null; // The number of the ship being moved, before the first shot
let your_tiles, enemy_tiles;

function show_message(text) {
    document.getElementById('result').textContent = text;
}

// Which CSS classes each tile of one board gets
function get_marks(side, last) {
    const marks = {};
    const add = ([row, column], ...classes) => (marks[`${row} ${column}`] ??= []).push(...classes);

    side.misses.forEach(tile => add(tile, 'miss'));
    side.hits.forEach(tile => add(tile, 'hit'));
    side.ships.forEach((ship, number) => {
        const tiles = ship.tiles || [];
        const down = tiles.length > 0 && tiles[0][1] === tiles[1][1];
        tiles.forEach((tile, i) => {
            add(tile, 'ship', down ? 'down' : 'across');
            if (i === 0) {
                add(tile, 'bow');
            }
            if (i === tiles.length - 1) {
                add(tile, 'stern');
            }
            if (ship.sunk) {
                add(tile, 'sunk');
            }
            if (side === state.you && number === selected) {
                add(tile, 'selected');
            }
        });
    });
    if (last) {
        add(last, 'last');
    }
    return marks;
}

function draw() {
    if (!state) {
        return;
    }
    const show_chances = document.getElementById('show_chances').checked;
    for (const [side, tiles] of [['you', your_tiles], ['enemy', enemy_tiles]]) {
        const board = state[side];
        draw_board(tiles, get_marks(board, state.last[side]), show_chances ? board.chances : []);
        document.querySelectorAll(`#${side}_ships li`).forEach((item, number) => {
            item.classList.toggle('ship_sunk', board.ships[number].sunk);
            item.querySelector('.state').textContent = board.ships[number].sunk ? ' (sunk)' : '';
        });
    }

    document.getElementById('new_game').textContent = state.started ? 'New game' : 'Shuffle my ships';
    document.getElementById('play_on').textContent = playing_on ? 'Pause the AI' : 'AI plays on';
    document.getElementById('hint').hidden = state.started;
    document.getElementById('your_board').classList.toggle('arranging', !state.started);
    show_message({'1': 'You win!', '-1': 'The AI wins this one.', '0': ''}[state.result]);
    document.getElementById('events').textContent = state.events.join(' ') || 'Fire at a tile in enemy waters to begin.';
    document.getElementById('your_reason').textContent = state.your_reason;
    document.getElementById('enemy_reason').textContent = state.enemy_reason;
    document.getElementById('your_note').hidden = !state.your_reason;
    document.getElementById('enemy_note').hidden = !state.enemy_reason;
    document.getElementById('no_note').hidden = Boolean(state.your_reason || state.enemy_reason);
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
        state = null;
        return false; // Not a game this version of the page can read
    }
}

// Makes a move and redraws both boards. If the server refuses, they stay as they are.
// Moves wait for each other, because each one needs the saved game from the one before.
// Returns whether the game goes on.
function play(action, data) {
    const this_game = game_number;
    const move = last_move.then(async () => {
        if (this_game !== game_number) {
            return false; // A new game was started in the meantime
        }
        const reply = await send(action, {...data, saved: state?.saved});
        if (this_game !== game_number) {
            return false;
        }
        if (reply.error) {
            show_message(reply.error);
            return false;
        }
        state = {...state, ...reply}; // Keeps what a reply leaves out, such as the last reasons
        if (state.started) {
            selected = null;
        }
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

async function new_game() {
    game_number++;
    const this_game = game_number;
    stop_playing_on();
    selected = null;
    last_move = Promise.resolve(); // Moves in the old game don't matter any more
    starting = true; // Shots at the old boards shouldn't count in the new game
    draw();
    await play('new', {});
    if (this_game === game_number) {
        starting = false;
    }
}

function fire(row, column) {
    if (!playing_on && !starting) {
        play('fire', {tile: [row, column]});
    }
}

function ai_move() {
    if (!playing_on && !starting) {
        play('fire_ai', {});
    }
}

function stop_playing_on() {
    run++;
    playing_on = false;
}

// Starts or pauses the AI playing for you
async function play_on() {
    if (playing_on || starting || state?.result !== 0) {
        stop_playing_on();
        draw();
        return;
    }
    const this_run = ++run;
    playing_on = true;
    draw();
    while (this_run === run && await play('fire_ai', {})) {
        await new Promise(resolve => setTimeout(resolve, PAUSE));
    }
    if (this_run === run) {
        stop_playing_on();
        document.getElementById('play_on').textContent = 'AI plays on'; // Keeps an error message on screen
    }
}

// Before the first shot: pick a ship, then press where it should start. Pressing it again turns it.
function arrange(row, column) {
    if (!state || state.started || starting) {
        return;
    }
    const pressed = state.you.ships.findIndex(
        ship => ship.tiles.some(tile => tile[0] === row && tile[1] === column)
    );
    if (selected === null || (pressed !== -1 && pressed !== selected)) {
        selected = pressed === -1 ? null : pressed;
        draw();
        return;
    }
    const [start_row, start_column, down] = state.saved.you.places[selected];
    if (pressed === selected) {
        play('place', {ship: selected, tile: [start_row, start_column], down: !down});
    } else {
        play('place', {ship: selected, tile: [row, column], down: down});
    }
}

// Go on with the game that was left, or start one
document.addEventListener('DOMContentLoaded', () => {
    enemy_tiles = make_board(document.getElementById('enemy_board'), fire);
    your_tiles = make_board(document.getElementById('your_board'), arrange);
    if (!load()) {
        new_game();
    }
});
