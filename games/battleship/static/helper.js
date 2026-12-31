// Helper mode: the player copies their shots from a real game and asks for advice.

let marks = {}; // 'row column' to 'miss' or 'hit'. Tiles not fired at are left out.
let brush = 'miss'; // What a press puts on a tile
let advice = null; // The server's last advice, until the board changes
let version = 0; // Goes up with every change to the board or the sunk ships
let ocean;

function set_brush(value) {
    brush = value;
    for (const button of document.querySelectorAll('.brush')) {
        button.setAttribute('aria-pressed', button.dataset.value === value);
    }
}

function show_advice(text) {
    document.getElementById('advice').textContent = text;
}

// Old advice no longer fits once the board changes
function clear_advice() {
    version++;
    advice = null;
    show_advice('Mark your shots, then press Get advice.');
    draw();
}

function clear_all() {
    marks = {};
    for (const box of document.querySelectorAll('.sunk_box')) {
        box.checked = false;
    }
    clear_advice();
}

function draw() {
    const classes = Object.fromEntries(Object.entries(marks).map(([id, mark]) => [id, [mark]]));
    if (advice) {
        classes[advice.tile.join(' ')] = ['advised'];
    }
    draw_board(ocean, classes, advice ? advice.chances : []);
}

// Pressing a tile again with the same mark takes the mark away
function mark(row, column) {
    const id = `${row} ${column}`;
    if (brush === 'clear' || marks[id] === brush) {
        delete marks[id];
    } else {
        marks[id] = brush;
    }
    clear_advice();
}

function get_marked(kind) {
    return Object.keys(marks).filter(id => marks[id] === kind).map(id => id.split(' ').map(Number));
}

async function advise() {
    const this_version = version;
    const sunk = [...document.querySelectorAll('.sunk_box:checked')].map(box => Number(box.value));
    const reply = await send('advise', {misses: get_marked('miss'), hits: get_marked('hit'), sunk: sunk})
        .catch(() => ({error: "Can't reach the server. Try again."}));
    if (this_version !== version) {
        return; // The board changed while the server was thinking
    }
    advice = reply.error ? null : reply;
    draw();
    show_advice(reply.error || reply.reason);
}

document.addEventListener('DOMContentLoaded', () => {
    ocean = make_board(document.getElementById('board_div'), mark);
    set_brush('miss');
    clear_all(); // Some browsers keep ticked boxes after a refresh
});
