// The pictures of the ships, and arranging your own ships before the first shot: drag a ship
// to move it, or press it to turn it. With the keyboard, use the arrow keys and Enter.

const DRAG_AFTER = 5; // Pixels. A smaller movement counts as a press.

// The tiles of a ship at a place, which is [row, column, down] as on the server
function tiles_at([row, column, down], length) {
    return Array.from({length: length}, (_, i) => down ? [row + i, column] : [row, column + i]);
}

// Slides a ship that sticks out over the edge back onto the board
function keep_on_board([row, column, down], length) {
    const limit = end => Math.max(0, Math.min(end, SIZE - 1));
    const limit_along = end => Math.max(0, Math.min(end, SIZE - length));
    return down ? [limit_along(row), limit(column), true] : [limit(row), limit_along(column), false];
}

// Ships may touch, but not overlap
function is_free(ships, number, place) {
    const taken = new Set(ships.filter((_, i) => i !== number).flatMap(ship => ship.tiles).map(String));
    return !tiles_at(place, ships[number].tiles.length).some(tile => taken.has(String(tile)));
}

// Turns a ship around one of its tiles, or around the next one if there is no room.
// Returns the new place, or null if it can't turn at all.
function turn(ships, number, [row, column, down], around) {
    const length = ships[number].tiles.length;
    const pivots = [...Array(length).keys()].sort((a, b) => Math.abs(a - around) - Math.abs(b - around));
    for (const i of pivots) {
        const start = down ? [row + i, column - i, false] : [row - i, column + i, true];
        const place = keep_on_board(start, length);
        if (is_free(ships, number, place)) {
            return place;
        }
    }
    return null;
}

// Draws the ships whose tiles are known. The places are only needed for your own ships.
function draw_ships(board, ships, can_arrange = false) {
    ships.forEach((ship, number) => {
        let element = board.ships[number];
        if (!ship.tiles) {
            element?.remove();
            delete board.ships[number];
            return;
        }
        if (!element) {
            element = document.createElement('button');
            const picture = document.createElement('img');
            picture.src = ship.picture;
            picture.alt = '';
            picture.draggable = false; // Or the browser drags the picture itself
            element.append(picture);
            element.style.setProperty('--length', ship.tiles.length);
            board.element.append(element);
            board.ships[number] = element;
        }
        const down = ship.tiles[0][1] === ship.tiles[1][1];
        put_ship(element, [...ship.tiles[0], down], ship.tiles.length);
        element.classList.toggle('sunk', ship.sunk);
        element.disabled = !can_arrange;
        element.setAttribute('aria-hidden', !can_arrange); // During the game, the tiles say it all
        element.setAttribute('aria-label',
            `${ship.name}, ${tile_name(...ship.tiles[0])} to ${tile_name(...ship.tiles.at(-1))}. Arrow keys move it, Enter turns it.`);
    });
}

function put_ship(element, [row, column, down], length) {
    put_on_grid(element, row, column, down ? length : 1, down ? 1 : length);
    element.className = `ship_picture ${down ? 'down' : 'across'}`;
}

// Lets the player arrange the ships on a board. get_ships returns the list of ships, or null when
// they can't be moved. on_change gets the ship's number and its new place.
// Returns a function that puts back a ship that is being dragged.
function let_arrange(board, get_ships, on_change) {
    let drag = null; // The ship being dragged, from pressing it to letting go
    const shadow = document.createElement('span'); // Shows where the ship will land
    shadow.className = 'shadow';
    shadow.hidden = true;
    board.element.append(shadow);

    const place_of = ship => [...ship.tiles[0], ship.tiles[0][1] === ship.tiles[1][1]];

    const turn_ship = (number, around) => {
        const ships = get_ships();
        const place = ships && turn(ships, number, place_of(ships[number]), around);
        if (place) {
            on_change(number, place);
        } else {
            shake(board.ships[number]);
        }
    };

    // The corner of the board and the distance between tiles, in pixels
    const measure = () => {
        const first = board.tiles['0 0'].getBoundingClientRect();
        return {left: first.left, top: first.top, step: board.tiles['0 1'].getBoundingClientRect().left - first.left};
    };

    // Moves the picture along with the pointer, and the shadow to the nearest tiles
    const follow = () => {
        const {left, top, step} = measure();
        const ships = get_ships();
        const length = ships[drag.number].tiles.length;
        const [row, column] = drag.start;
        const along = [drag.down ? drag.grabbed : 0, drag.down ? 0 : drag.grabbed]; // [rows, columns]
        // Where the ship's first tile would be, in tiles but not rounded yet
        const exact_row = (drag.y - top) / step - 0.5 - along[0];
        const exact_column = (drag.x - left) / step - 0.5 - along[1];

        put_ship(drag.element, [row, column, drag.down], length);
        drag.element.classList.add('dragging');
        // A ship near the edge can reach past the grid when it turns, so keep it on real rows
        const base = keep_on_board([row, column, drag.down], length);
        put_on_grid(drag.element, base[0], base[1], drag.down ? length : 1, drag.down ? 1 : length);
        drag.element.style.translate = `${(exact_column - base[1]) * step}px ${(exact_row - base[0]) * step}px`;

        const near = exact_row + along[0] > -2 && exact_row + along[0] < SIZE + 1
            && exact_column + along[1] > -2 && exact_column + along[1] < SIZE + 1;
        drag.place = near ? keep_on_board([Math.round(exact_row), Math.round(exact_column), drag.down], length) : null;
        shadow.hidden = !drag.place;
        if (drag.place) {
            put_on_grid(shadow, drag.place[0], drag.place[1], drag.down ? length : 1, drag.down ? 1 : length);
            shadow.classList.toggle('blocked', !is_free(ships, drag.number, drag.place));
        }
    };

    // Lets go of the ship, or turns it if it was only pressed. A dragged ship goes back to where
    // it was if there is no room, or if keep is false.
    const drop = keep => {
        const {element, number, place, moving, grabbed} = drag;
        const ships = get_ships();
        drag = null;
        shadow.hidden = true;
        if (!moving) {
            if (keep && ships) {
                turn_ship(number, grabbed);
            }
            return;
        }
        const before = element.getBoundingClientRect();
        element.style.translate = '';
        if (keep && ships && place && is_free(ships, number, place)) {
            on_change(number, place);
        } else {
            on_change(number, null);
        }
        if (!less_motion.matches) {
            const after = element.getBoundingClientRect();
            element.animate([
                {translate: `${before.left - after.left}px ${before.top - after.top}px`}, {translate: '0 0'},
            ], {duration: 160, easing: 'ease-out'});
        }
    };

    const number_of = target => board.ships.indexOf(target.closest?.('.ship_picture'));

    board.element.addEventListener('pointerdown', event => {
        const number = number_of(event.target);
        const ships = get_ships();
        if (drag || number < 0 || !ships || event.button !== 0) {
            return;
        }
        const {left, top, step} = measure();
        const [row, column, down] = place_of(ships[number]);
        const grabbed = Math.floor(down ? (event.clientY - top) / step - row : (event.clientX - left) / step - column);
        drag = {
            element: board.ships[number], number: number, pointer: event.pointerId, moving: false,
            start: [row, column], down: down, place: null, x: event.clientX, y: event.clientY,
            from: [event.clientX, event.clientY],
            grabbed: Math.max(0, Math.min(grabbed, ships[number].tiles.length - 1)),
        };
        drag.element.setPointerCapture(event.pointerId);
    });
    board.element.addEventListener('pointermove', event => {
        if (event.pointerId !== drag?.pointer) {
            return;
        }
        if (!get_ships()) {
            drop(false);
            return;
        }
        [drag.x, drag.y] = [event.clientX, event.clientY];
        if (Math.hypot(drag.x - drag.from[0], drag.y - drag.from[1]) > DRAG_AFTER) {
            drag.moving = true;
        }
        if (drag.moving) {
            follow();
        }
    });
    board.element.addEventListener('pointerup', event => event.pointerId === drag?.pointer && drop(true));
    board.element.addEventListener('pointercancel', event => event.pointerId === drag?.pointer && drop(false));

    // Enter, Space and screen readers send a click without a pointer, which has a detail of 0
    board.element.addEventListener('click', event => {
        const number = number_of(event.target);
        if (number >= 0 && event.detail === 0 && get_ships()) {
            turn_ship(number, 0);
        }
    });

    document.addEventListener('keydown', event => {
        if (drag?.moving) {
            if (event.key.toLowerCase() === 'r' && !event.repeat && get_ships()) {
                drag.down = !drag.down;
                follow();
            } else if (event.key === 'Escape') {
                drop(false);
            }
            return;
        }
        const arrow = {ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1]}[event.key];
        const number = number_of(event.target);
        const ships = get_ships();
        if (!arrow || number < 0 || !ships) {
            return;
        }
        event.preventDefault(); // The arrow keys would scroll the page
        // Moves past ships that are in the way
        const [row, column, down] = place_of(ships[number]);
        for (let i = 1; i < SIZE; i++) {
            const place = [row + i * arrow[0], column + i * arrow[1], down];
            if (String(keep_on_board(place, ships[number].tiles.length)) !== String(place)) {
                break; // Off the board
            }
            if (is_free(ships, number, place)) {
                on_change(number, place);
                return;
            }
        }
        shake(board.ships[number]);
    });

    return () => drag && drop(false);
}
