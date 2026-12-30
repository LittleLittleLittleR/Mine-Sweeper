// Helper mode: the player copies a board from a real game and asks for advice.

let board = []; // null is a covered tile, 0 to 8 an open one
let brush = null; // What a click puts on a tile
let advice = null; // The server's last advice, until the board changes
let version = 0; // Goes up with every change to the board or mine count

function new_board() {
    const rows = Number(document.getElementById('rows').value);
    const columns = Number(document.getElementById('columns').value);
    const max = Number(document.getElementById('rows').max);
    if (![rows, columns].every(side => Number.isInteger(side) && side >= 1 && side <= max)) {
        show_advice(`Rows and columns must be from 1 to ${max}.`);
        return;
    }
    board = Array.from({length: rows}, () => Array(columns).fill(null));
    clear_advice();
}

function use_size(rows, columns, mines) {
    document.getElementById('rows').value = rows;
    document.getElementById('columns').value = columns;
    document.getElementById('mines').value = mines;
    new_board();
}

function set_brush(value) {
    brush = value;
    for (const button of document.querySelectorAll('.brush')) {
        button.setAttribute('aria-pressed', button.dataset.value === String(value));
    }
}

function show_advice(text) {
    document.getElementById('advice').textContent = text;
}

// Old advice no longer fits once the board or the mine count changes
function clear_advice() {
    version++;
    advice = null;
    show_advice('');
    draw();
}

function draw() {
    const chances = read_chances(advice ? advice.chances : []);
    const board_div = document.getElementById('board_div');
    board_div.replaceChildren();

    board.forEach((row, i) => {
        row.forEach((value, j) => {
            const button = document.createElement('button');
            button.id = `${i} ${j}`;
            button.className = 'board_button';
            if (value !== null) {
                button.classList.add('button_uncovered');
                button.textContent = value || '';
            } else if (button.id in chances) {
                show_chance(button, chances[button.id]);
            }
            if (advice && advice.tile.join(' ') === button.id) {
                button.classList.add('advised');
            }
            board_div.append(button);
        });
        board_div.append(document.createElement('br'));
    });
}

function set_tile(id, value) {
    const [row, column] = id.split(' ').map(Number);
    if (board[row][column] !== value) {
        board[row][column] = value;
        clear_advice();
    }
}

async function advise() {
    const this_version = version;
    const reply = await send('advise', {board: board, mines: document.getElementById('mines').valueAsNumber});
    if (this_version !== version) {
        return; // The board or mine count changed while the server was thinking
    }
    advice = reply.error ? null : reply;
    draw();
    show_advice(reply.error || reply.reason);
}

document.addEventListener('DOMContentLoaded', () => {
    const board_div = document.getElementById('board_div');

    // Click a tile, or hold the mouse button and drag over several
    const paint = event => {
        if (event.target.id && event.target.classList.contains('board_button')) {
            event.preventDefault();
            document.activeElement.blur(); // So the number keys leave the Mines box alone
            set_tile(event.target.id, brush);
        }
    };
    board_div.addEventListener('mousedown', event => event.button === 0 && paint(event));
    board_div.addEventListener('mouseover', event => event.buttons === 1 && paint(event));

    // The keys 0 to 8 choose a number, and Backspace chooses covered
    document.addEventListener('keydown', event => {
        if (event.target.tagName === 'INPUT') {
            return;
        }
        if (/^[0-8]$/.test(event.key)) {
            set_brush(Number(event.key));
        } else if (event.key === 'Backspace') {
            set_brush(null);
        }
    });

    document.getElementById('mines').addEventListener('input', clear_advice);
    set_brush(1);
    new_board();
});
