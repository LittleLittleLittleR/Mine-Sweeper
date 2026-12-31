// Draws a 10 by 10 board. Shared by the game page and helper mode.
// Each tile has two layers with the ships between them: the sea, and the peg or chance on top.

const SIZE = 10;

// Letters for rows and numbers for columns, as on the board game
function tile_name(row, column) {
    return 'ABCDEFGHIJ'[row] + (column + 1);
}

// Puts an element on the board's grid, whose first row and column hold the labels
function put_on_grid(element, row, column, rows = 1, columns = 1) {
    element.style.gridArea = `${row + 2} / ${column + 2} / span ${rows} / span ${columns}`;
}

// Fills an empty board with labels and tiles. Without on_press, the tiles can't be pressed.
// The tiles stay in place from then on, so a player using the keyboard keeps their position.
function make_board(element, on_press) {
    const board = {element: element, tiles: {}, marks: {}, ships: []};
    const add = (tag, class_name, row, column) => {
        const child = document.createElement(tag);
        child.className = class_name;
        put_on_grid(child, row, column);
        element.append(child);
        return child;
    };

    for (let i = 0; i < SIZE; i++) {
        for (const [text, row, column] of [[i + 1, -1, i], ['ABCDEFGHIJ'[i], i, -1]]) {
            const label = add('span', 'label', row, column);
            label.textContent = text;
            label.setAttribute('aria-hidden', 'true'); // Each tile says its own name
        }
    }
    for (let row = 0; row < SIZE; row++) {
        for (let column = 0; column < SIZE; column++) {
            const id = `${row} ${column}`;
            const tile = add(on_press ? 'button' : 'span', 'sea', row, column);
            if (on_press) {
                tile.onclick = () => on_press(row, column);
            } else {
                tile.setAttribute('role', 'img');
            }
            board.tiles[id] = tile;
            board.marks[id] = add('span', 'mark', row, column);
            board.marks[id].setAttribute('aria-hidden', 'true');
        }
    }
    return board;
}

// Draws every tile. The marks are an object from 'row column' to a list of CSS classes, and
// the chances are the server's list of [row, column, percentage].
function draw_board(board, marks, chances) {
    const chance_of = Object.fromEntries(chances.map(([row, column, percent]) => [`${row} ${column}`, percent]));
    // The best chances get the strongest colour. "<1" and ">99" count as 1 and 99.
    const number = percent => Number(percent.replace(/[<>]/, ''));
    const best = Math.max(1, ...chances.map(([, , percent]) => number(percent)));

    for (const [id, tile] of Object.entries(board.tiles)) {
        const classes = marks[id] || [];
        const chance = chance_of[id];
        tile.className = ['sea', ...classes, ...(chance ? ['chance'] : [])].join(' ');
        tile.style.setProperty('--heat', chance ? `${Math.round(80 * number(chance) / best)}%` : '0%');
        board.marks[id].className = ['mark', ...classes].join(' ');
        board.marks[id].textContent = chance ?? '';

        const words = ['miss', 'hit', 'sunk', 'ship', 'advised'].filter(word => classes.includes(word));
        if (chance) {
            words.push(`${chance}% chance of a ship`);
        }
        tile.setAttribute('aria-label', [tile_name(...id.split(' ').map(Number)), ...words].join(', '));
    }
}
