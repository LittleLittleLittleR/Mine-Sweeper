// Addresses such as 'fire' are relative, so they stay under this game's own /battleship/ path.

const STORAGE_KEY = 'battleship-1'; // Change the number when the saved game changes shape
const PAUSE = 300; // Milliseconds between rounds when the AI plays on, so you can follow it
const ENEMY_WAITS = 550; // Milliseconds between your shot and the enemy's

let state = null; // The game: what the server said last
let view = null; // What the page shows. The same as state, except between your shot and the enemy's.
let busy = false; // Whether a round is going on. Other moves are ignored until it is over.
let last_move = Promise.resolve(); // Settles when the round is over
let game_number = 0; // Goes up with each new game, so that a round of the old one is dropped
let playing_on = false; // Whether "AI plays on" is running
let run = 0; // Goes up when "AI plays on" starts or stops, so an old run can tell that it is over
let cancel_drag = () => {}; // Puts back a ship that is being dragged
const boards = {}; // The boards on the page: you and enemy
let ship_types = []; // The name and picture of each ship, read from the page

const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

function show_message(text) {
    document.getElementById('result').textContent = text;
}

// Which CSS classes each tile of one board gets
function get_marks(side, last) {
    const marks = {};
    const add = ([row, column], ...classes) => (marks[`${row} ${column}`] ??= []).push(...classes);

    side.misses.forEach(tile => add(tile, 'miss'));
    side.hits.forEach(tile => add(tile, 'hit'));
    for (const ship of side.ships) {
        ship.tiles?.forEach(tile => add(tile, 'ship', ...(ship.sunk ? ['sunk'] : [])));
    }
    if (last) {
        add(last, 'last');
    }
    return marks;
}

// The ships of one side, with their names and pictures
function get_ships(side) {
    return view[side].ships.map((ship, number) => ({...ship, ...ship_types[number]}));
}

function draw_side(side) {
    const show_chances = document.getElementById('show_chances').checked;
    const ships = get_ships(side);
    draw_board(boards[side], get_marks(view[side], view.last[side]), show_chances ? view[side].chances : []);
    draw_ships(boards[side], ships, side === 'you' && !view.started);
    document.querySelectorAll(`#${side}_ships li`).forEach((item, number) => {
        item.classList.toggle('ship_sunk', ships[number].sunk);
        item.querySelector('.state').textContent = ships[number].sunk ? ', sunk' : '';
    });
}

function draw_panel() {
    document.getElementById('new_game').textContent = view.started ? 'New game' : 'Shuffle my ships';
    document.getElementById('play_on').textContent = playing_on ? 'Pause the AI' : 'AI plays on';
    document.getElementById('hint').hidden = view.started;
    show_message({'1': 'You win!', '-1': 'The AI wins this one.', '0': ''}[view.result]);
    document.getElementById('events').textContent = view.events.join(' ') || 'Fire at a tile in enemy waters to begin.';
    document.getElementById('your_reason').textContent = view.your_reason;
    document.getElementById('enemy_reason').textContent = view.enemy_reason;
    document.getElementById('your_note').hidden = !view.your_reason;
    document.getElementById('enemy_note').hidden = !view.enemy_reason;
    document.getElementById('no_note').hidden = Boolean(view.your_reason || view.enemy_reason);
}

function draw() {
    if (view) {
        draw_side('you');
        draw_side('enemy');
        draw_panel();
    }
}

// Shows the effect of the newest shot at one side
function show_last_shot(side) {
    const tile = view.last[side];
    if (!tile) {
        return;
    }
    const same = other => String(other) === String(tile);
    const sunk_ship = get_ships(side).find(ship => ship.sunk && ship.tiles.some(same));
    show_shot(boards[side], tile, view[side].hits.some(same), sunk_ship);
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
        state = view = JSON.parse(localStorage.getItem(STORAGE_KEY));
        draw();
        return state !== null;
    } catch {
        state = view = null;
        return false; // Not a game this version of the page can read
    }
}

// The game halfway through a round, so that nothing gives away the enemy's shot before it lands
function after_your_shot(before, after) {
    const ships = after.enemy.ships.map(ship => ship.sunk ? ship : {...ship, tiles: null});
    return {
        ...after,
        you: before.you,
        enemy: {...after.enemy, ships: ships},
        last: {enemy: after.last.enemy, you: before.last.you},
        events: after.events.slice(0, 1),
        enemy_reason: before.enemy_reason, // Stays until the next one, so that the panel doesn't jump
        result: 0,
    };
}

// Makes a move and shows it, your shot first and then the enemy's. If the server refuses, the
// boards stay as they are. Returns whether the game goes on.
function play(action, data) {
    if (busy) {
        return Promise.resolve(false);
    }
    busy = true;
    cancel_drag();
    last_move = play_round(action, data, game_number);
    return last_move;
}

async function play_round(action, data, this_game) {
    const is_old = () => this_game !== game_number; // A new game was started in the meantime
    try {
        const reply = await send(action, {...data, saved: state?.saved});
        if (is_old()) {
            return false;
        }
        if (reply.error) {
            show_message(reply.error);
            return false;
        }
        const is_shot = Boolean(reply.last?.enemy);
        const before = state;
        state = {...state, ...reply}; // Keeps what a reply leaves out, such as the last reasons
        save();
        if (is_shot) {
            view = after_your_shot(before, state);
            draw();
            show_last_shot('enemy');
            if (state.last.you) {
                await wait(ENEMY_WAITS);
                if (is_old()) {
                    return false;
                }
            }
        }
        view = state;
        draw();
        if (is_shot) {
            show_last_shot('you');
            if (state.result !== 0) {
                const loser = state.result === 1 ? 'enemy' : 'you';
                show_banner(boards[loser], state.result === 1 ? 'You win!' : 'The AI wins!', 1800);
            }
        }
        return state.result === 0;
    } catch {
        if (!is_old()) {
            show_message("Can't reach the server. Try again.");
        }
        return false;
    } finally {
        if (!is_old()) {
            busy = false;
            document.querySelector('.incoming')?.classList.remove('incoming');
        }
    }
}

function new_game() {
    game_number++;
    stop_playing_on();
    busy = false; // The round in the old game doesn't matter any more
    clear_effects();
    view = state;
    draw();
    return play('new', {});
}

function fire(row, column) {
    const id = `${row} ${column}`;
    const fired = [...state?.enemy.misses ?? [], ...state?.enemy.hits ?? []].some(tile => tile.join(' ') === id);
    if (playing_on || busy || fired || state?.result !== 0) {
        return;
    }
    boards.enemy.tiles[id].classList.add('incoming'); // Aims at the tile until the server answers
    play('fire', {tile: [row, column]});
}

function ai_move() {
    if (!playing_on) {
        play('fire_ai', {});
    }
}

function stop_playing_on() {
    run++;
    playing_on = false;
}

// Starts or pauses the AI playing for you
async function play_on() {
    if (playing_on || state?.result !== 0) {
        stop_playing_on();
        draw_panel();
        return;
    }
    const this_run = ++run;
    playing_on = true;
    draw_panel();
    await last_move; // There may be a round going on
    while (this_run === run && await play('fire_ai', {})) {
        await wait(PAUSE);
    }
    if (this_run === run) {
        stop_playing_on();
        document.getElementById('play_on').textContent = 'AI plays on'; // Keeps an error message on screen
    }
}

// Puts one of your ships in its new place, or back where it was if there is none.
// The server checks the fleet when it gets the first shot.
function arrange(number, place) {
    if (place) {
        state.you.ships[number].tiles = tiles_at(place, state.you.ships[number].tiles.length);
        state.saved.you.places[number] = place;
        save();
    }
    draw_side('you');
}

// Go on with the game that was left, or start one
document.addEventListener('DOMContentLoaded', () => {
    ship_types = [...document.querySelectorAll('#you_ships li')].map(item => ({
        name: item.dataset.name, picture: item.querySelector('img').src,
    }));
    boards.enemy = make_board(document.getElementById('enemy_board'), fire);
    boards.you = make_board(document.getElementById('your_board'), null);
    cancel_drag = let_arrange(boards.you, () => state && !state.started && !busy ? get_ships('you') : null, arrange);
    if (!load()) {
        new_game();
    }
});
