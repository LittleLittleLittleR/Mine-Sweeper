// Draws a 10 by 10 board. Shared by the game page and helper mode.

const SIZE = 10;

// Letters for rows and numbers for columns, as on the board game
function tile_name(row, column) {
    return 'ABCDEFGHIJ'[row] + (column + 1);
}

// Fills an empty board with labels and tiles. Returns the tiles, looked up by 'row column'.
// The tiles stay in place from then on, so a player using the keyboard keeps their position.
function make_board(board_div, on_press) {
    const tiles = {};
    const add_label = text => {
        const label = document.createElement('span');
        label.className = 'label';
        label.textContent = text;
        label.setAttribute('aria-hidden', 'true'); // Each tile says its own name
        board_div.append(label);
    };

    add_label('');
    for (let column = 0; column < SIZE; column++) {
        add_label(column + 1);
    }
    for (let row = 0; row < SIZE; row++) {
        add_label('ABCDEFGHIJ'[row]);
        for (let column = 0; column < SIZE; column++) {
            const button = document.createElement('button');
            button.onclick = () => on_press(row, column);
            tiles[`${row} ${column}`] = button;
            board_div.append(button);
        }
    }
    return tiles;
}

// Draws every tile. The marks are an object from 'row column' to a list of CSS classes, and
// the chances are the server's list of [row, column, percentage].
function draw_board(tiles, marks, chances) {
    const chance_of = Object.fromEntries(chances.map(([row, column, percent]) => [`${row} ${column}`, percent]));
    // The best chances get the strongest colour. "<1" and ">99" count as 1 and 99.
    const number = percent => Number(percent.replace(/[<>]/, ''));
    const best = Math.max(1, ...chances.map(([, , percent]) => number(percent)));

    for (const [id, button] of Object.entries(tiles)) {
        const classes = marks[id] || [];
        const chance = chance_of[id];
        button.className = ['sea', ...classes, ...(chance ? ['chance'] : [])].join(' ');
        button.textContent = chance ?? '';
        button.style.setProperty('--heat', chance ? `${Math.round(80 * number(chance) / best)}%` : '0%');

        const words = ['miss', 'hit', 'sunk', 'ship', 'advised'].filter(word => classes.includes(word));
        if (chance) {
            words.push(`${chance}% chance of a ship`);
        }
        button.setAttribute('aria-label', [tile_name(...id.split(' ').map(Number)), ...words].join(', '));
    }
}
