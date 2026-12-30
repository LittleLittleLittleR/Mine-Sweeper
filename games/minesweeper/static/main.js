// Addresses such as 'dig' are relative, so they stay under this game's own /minesweeper/ path.

let state = null; // The server's last reply, kept so the chances can be shown or hidden at once
let game_number = 0; // Goes up with each new board, so Dig All stops when one is started
let digging_all = null; // The number of the game that Dig All is playing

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
    const board_div = document.getElementById('board_div');
    board_div.replaceChildren();

    state.board.forEach((row, i) => {
        row.forEach((value, j) => {
            const button = document.createElement('button');
            button.id = `${i} ${j}`;
            button.className = 'board_button';

            if (value === null) {
                // Covered. A flagged tile cannot be dug by a click.
                button.oncontextmenu = () => flag(button.id, !flagged.has(button.id));
                if (!flagged.has(button.id)) {
                    button.onclick = () => dig(button.id);
                }

                if (show_chances && button.id in chances) {
                    show_chance(button, chances[button.id]);
                }
                if (ai_flagged.has(button.id)) {
                    button.classList.add('ai_flagged');
                }
                if (flagged.has(button.id)) {
                    button.classList.add('button_flagged');
                }
            } else if (value === -1) {
                button.textContent = 'X';
            } else {
                button.classList.add('button_uncovered');
                button.textContent = value || '';
            }
            board_div.append(button);
        });
        board_div.append(document.createElement('br'));
    });

    show_message({'1': 'WIN', '-1': 'LOSE', '0': ''}[state.result]);
    document.getElementById('reason').textContent = state.reason;
}

// Makes a move and redraws the board. If the server refuses, the board on screen stays as it is.
async function play(action, data) {
    const this_game = game_number;
    const reply = await send(action, data);
    if (this_game !== game_number) {
        return false; // A new board was started in the meantime
    }
    if (reply.error) {
        show_message(reply.error);
        return false;
    }
    state = reply;
    draw();
    return state.result === 0;
}

function initialise(size) {
    game_number++;
    return play('initialise', {size: size});
}

function dig(coords) {
    return play('dig', {coords: coords});
}

function flag(coords, flagged) {
    return play('flag', {coords: coords, flagged: flagged});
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

document.addEventListener('contextmenu', event => {
    event.preventDefault(); // A right-click places a flag, so the browser's own menu stays away
});
