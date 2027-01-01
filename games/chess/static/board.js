// Draws a chess board and lets the player move pieces. Shared by the game page and helper mode.
// It knows how the board looks, not the rules: the page tells it which squares a piece may go to.
//
// To move a piece, drag it, or press it and then the square it should go to. With the keyboard, the
// arrow keys go from square to square and Enter presses one.

import {EMPTY, SQUARES, WHITE, column_of, colour_of, kind_of, row_of, square_name} from './rules.js';
import {NAMES, colour_name} from './notation.js';

const DRAG_AFTER = 5; // Pixels. A smaller movement counts as a press.
const PIECES = new URL('pieces.svg', import.meta.url); // Beside this file
const SVG = 'http://www.w3.org/2000/svg';
const less_motion = matchMedia('(prefers-reduced-motion: reduce)');

/** A picture of a piece. Its colours come from main.css. */
export function make_piece(piece) {
    const picture = document.createElementNS(SVG, 'svg');
    picture.setAttribute('viewBox', '0 0 40 40');
    picture.setAttribute('class', `piece ${colour_name(colour_of(piece)).toLowerCase()}`);
    picture.setAttribute('aria-hidden', 'true');
    const shape = document.createElementNS(SVG, 'use');
    shape.setAttribute('href', `${PIECES}#${NAMES[kind_of(piece)]}`);
    picture.append(shape);
    return picture;
}

export class Board {
    /**
     * get_targets(square) gives the squares that the piece there may go to, or null if it can't be moved.
     * on_move(from, to, was_dragged) is called when the player moves a piece. In helper mode,
     * on_drag_off(from) is called for a piece dropped beside the board, and on_press(square) for a
     * press that doesn't move a piece.
     */
    constructor(element, {get_targets, on_move, on_drag_off = null, on_press = () => {}}) {
        Object.assign(this, {element, get_targets, on_move, on_drag_off, on_press});
        this.tiles = {}; // By square
        this.pieces = {};
        this.selected = 0; // The square of the piece that was pressed, or 0
        this.drag = null; // The piece being dragged, from pressing it to letting go
        this.skip_click = false;
        this.flipped = false; // Whether Black is at the bottom
        this.hides_targets = false; // Helper mode turns this on when a piece may go anywhere
        this.state = null;

        element.classList.add('board');
        this.grid = this.add(element, 'div', 'squares');
        for (const square of SQUARES) {
            const tile = this.add(this.grid, 'button', '');
            tile.type = 'button';
            tile.tabIndex = square === SQUARES[0] ? 0 : -1; // Tab goes to the board once, not 64 times
            tile.dataset.square = square;
            this.tiles[square] = tile;
        }
        this.layer = this.add(this.grid, 'div', 'pieces');
        this.arrows = document.createElementNS(SVG, 'svg');
        this.arrows.setAttribute('viewBox', '0 0 8 8');
        this.arrows.setAttribute('class', 'arrows');
        this.grid.append(this.arrows);
        this.labels = Array.from({length: 16}, () => this.add(element, 'span', 'label'));
        this.labels.forEach(label => label.setAttribute('aria-hidden', 'true')); // Each square says its name

        this.grid.addEventListener('click', event => this.click(event));
        this.grid.addEventListener('keydown', event => this.key(event));
        this.grid.addEventListener('pointerdown', event => {
            this.skip_click = false;
            const square = this.square_of(event.target);
            if (square && event.button === 0 && this.get_targets(square)) {
                this.start_drag(event, this.pieces[square], square);
            }
        });
    }

    add(parent, tag, class_name) {
        const child = document.createElement(tag);
        child.className = class_name;
        parent.append(child);
        return child;
    }

    square_of(target) {
        return Number(target.closest?.('[data-square]')?.dataset.square ?? 0);
    }

    // Where a square is on the screen, as [row, column]
    place(square) {
        return this.flipped ? [7 - row_of(square), 7 - column_of(square)] : [row_of(square), column_of(square)];
    }

    /**
     * Draws everything. `squares` is the list from a Position, `last` the squares of the newest move,
     * `check` the square of a king in check, and `arrow` the [from, to] of a move to point out.
     */
    draw({squares, last = [], check = 0, arrow = null}) {
        this.cancel_drag();
        this.state = {squares, last, check};
        this.selected = 0;
        this.layer.replaceChildren();
        this.pieces = {};
        for (const square of SQUARES) {
            const [row, column] = this.place(square);
            this.tiles[square].style.gridArea = `${row + 1} / ${column + 1}`;
            const piece = squares[square];
            if (piece !== EMPTY) {
                const picture = make_piece(piece);
                this.put(picture, square);
                this.layer.append(picture);
                this.pieces[square] = picture;
            }
        }
        for (let i = 0; i < 8; i++) {
            this.labels[i].textContent = 'abcdefgh'[this.flipped ? 7 - i : i];
            this.labels[i].style.gridArea = `2 / ${i + 2}`;
            this.labels[i + 8].textContent = this.flipped ? i + 1 : 8 - i;
            this.labels[i + 8].style.gridArea = `1 / 1`;
            this.labels[i + 8].style.top = `${(i - 3.5) * 12.5}%`;
        }
        this.draw_arrow(arrow);
        this.draw_tiles();
    }

    put(picture, square) {
        const [row, column] = this.place(square);
        picture.style.top = `${row * 12.5}%`;
        picture.style.left = `${column * 12.5}%`;
    }

    // Marks the squares and says what is on each, for screen readers
    draw_tiles() {
        const {squares, last, check} = this.state;
        const targets = (this.selected && this.get_targets(this.selected)) || [];
        for (const square of SQUARES) {
            const tile = this.tiles[square];
            const piece = squares[square];
            const is_target = targets.includes(square) && !this.hides_targets;
            tile.className = [
                'tile', (row_of(square) + column_of(square)) % 2 ? 'dark' : 'light',
                last.includes(square) && 'last', square === check && 'attacked', square === this.selected && 'selected',
                is_target && (piece === EMPTY ? 'target' : 'target taken'),
                piece !== EMPTY && this.get_targets(square) && 'movable',
            ].filter(Boolean).join(' ');
            tile.setAttribute('aria-label', [
                square_name(square),
                piece !== EMPTY && `${colour_name(colour_of(piece)).toLowerCase()} ${NAMES[kind_of(piece)]}`,
                square === check && 'in check', square === this.selected && 'picked up', is_target && 'can move here',
            ].filter(Boolean).join(', '));
        }
    }

    draw_arrow(arrow) {
        this.arrows.replaceChildren();
        if (!arrow) {
            return;
        }
        const [y1, x1] = this.place(arrow[0]).map(i => i + 0.5), [y2, x2] = this.place(arrow[1]).map(i => i + 0.5);
        const length = Math.hypot(x2 - x1, y2 - y1);
        const shape = document.createElementNS(SVG, 'path'); // Drawn pointing right, then turned
        shape.setAttribute('d', `M0.2 -0.09H${length - 0.42}V-0.27L${length - 0.02} 0 ${length - 0.42} 0.27V0.09H0.2Z`);
        shape.setAttribute('transform', `translate(${x1} ${y1}) rotate(${Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI})`);
        this.arrows.append(shape);
    }

    select(square) {
        this.selected = square;
        this.draw_tiles();
    }

    click(event) {
        const square = this.square_of(event.target);
        if (this.skip_click || !square) { // The browser also sends a click after a drag
            this.skip_click = false;
            return;
        }
        this.focus(square, false);
        const from = this.selected;
        if (from && from !== square && this.get_targets(from)?.includes(square)) {
            this.select(0);
            this.on_move(from, square, false);
        } else if (from !== square && this.get_targets(square)) {
            this.select(square);
            this.on_press(square);
        } else {
            this.select(0);
            this.on_press(square);
        }
    }

    key(event) {
        const step = {ArrowUp: -10, ArrowDown: 10, ArrowLeft: -1, ArrowRight: 1}[event.key];
        if (event.key === 'Escape') {
            this.cancel_drag();
            this.select(0);
        } else if (step) {
            event.preventDefault(); // The arrow keys would scroll the page
            const next = this.square_of(event.target) + (this.flipped ? -step : step);
            if (this.tiles[next]) {
                this.focus(next, true);
            }
        }
    }

    focus(square, move_there) {
        for (const tile of Object.values(this.tiles)) {
            tile.tabIndex = -1;
        }
        this.tiles[square].tabIndex = 0;
        if (move_there) {
            this.tiles[square].focus();
        }
    }

    /**
     * Starts dragging a picture of a piece. `from` is its square, or 0 for a new piece from beside the
     * board, which then needs its own on_drop(square).
     */
    start_drag(event, picture, from, on_drop = null) {
        if (this.drag) {
            return;
        }
        const drag = this.drag = {picture, from, over: 0, moving: false};
        const [start_x, start_y] = [event.clientX, event.clientY];
        const is_ours = other => other.pointerId === event.pointerId;
        const can_drop = square => square && (on_drop || this.get_targets(from)?.includes(square));
        const controller = new AbortController();
        const listen = (name, action) => window.addEventListener(
            name, other => is_ours(other) && action(other), {signal: controller.signal});

        drag.stop = () => {
            controller.abort();
            this.drag = null;
            picture.classList.remove('dragging');
            this.tiles[drag.over]?.classList.remove('over');
        };
        listen('pointermove', ({clientX, clientY}) => {
            if (!drag.moving) {
                if (Math.hypot(clientX - start_x, clientY - start_y) <= DRAG_AFTER) {
                    return;
                }
                drag.moving = true;
                picture.classList.add('dragging');
                if (from) {
                    this.select(from);
                }
            }
            // Holds the piece by its middle, so that it is clear which square it is over
            const box = this.grid.getBoundingClientRect();
            picture.style.left = `${(clientX - box.left) / box.width * 100 - 6.25}%`;
            picture.style.top = `${(clientY - box.top) / box.height * 100 - 6.25}%`;
            this.tiles[drag.over]?.classList.remove('over');
            drag.over = this.square_at(clientX, clientY);
            if (can_drop(drag.over)) {
                this.tiles[drag.over].classList.add('over');
            }
        });
        listen('pointerup', ({clientX, clientY}) => {
            drag.stop();
            if (!drag.moving) {
                return; // It was a press, so the click that follows deals with it
            }
            this.skip_click = true;
            setTimeout(() => this.skip_click = false); // There is no click if the piece was let go elsewhere
            const square = this.square_at(clientX, clientY);
            if (on_drop) {
                on_drop(square);
            } else if (can_drop(square)) {
                this.select(0);
                this.on_move(from, square, true);
            } else if (!square && this.on_drag_off) {
                this.on_drag_off(from);
            } else {
                this.put_back(drag);
            }
        });
        listen('pointercancel', () => this.cancel_drag());
    }

    square_at(x, y) {
        const box = this.grid.getBoundingClientRect();
        const row = Math.floor((y - box.top) / box.height * 8), column = Math.floor((x - box.left) / box.width * 8);
        if (row < 0 || row > 7 || column < 0 || column > 7) {
            return 0;
        }
        return SQUARES[this.flipped ? 63 - row * 8 - column : row * 8 + column];
    }

    put_back({picture, from}) {
        if (!from) {
            picture.remove();
            return;
        }
        const before = picture.getBoundingClientRect();
        this.put(picture, from);
        this.slide(picture, before);
    }

    cancel_drag() {
        const {drag} = this;
        if (drag) {
            drag.stop();
            this.put_back(drag);
        }
    }

    // Moves a picture to where it is now from where it was before
    slide(picture, before, duration = 160) {
        if (less_motion.matches) {
            return;
        }
        const after = picture.getBoundingClientRect();
        picture.animate([
            {translate: `${before.left - after.left}px ${before.top - after.top}px`}, {translate: '0 0'},
        ], {duration, easing: 'ease-in-out'});
    }

    /** Draws the board after a move, with the piece sliding to its square and a burst if it captured. */
    show_move(state, from, to, {was_dragged = false, captured_on = 0, rook = null} = {}) {
        const box_of = square => this.tiles[square].getBoundingClientRect();
        this.draw(state);
        if (!was_dragged) {
            this.slide(this.pieces[to], box_of(from), 260);
        }
        if (rook) {
            this.slide(this.pieces[rook[1]], box_of(rook[0]), 320);
        }
        if (captured_on) {
            this.burst(captured_on, was_dragged ? 0 : 190);
        }
    }

    burst(square, delay) {
        if (less_motion.matches) {
            return;
        }
        for (let i = 0; i < 9; i++) {
            const angle = 2 * Math.PI * (i + Math.random()) / 9;
            const distance = this.grid.clientWidth / 8 * (0.55 + 0.35 * Math.random());
            const crumb = this.add(this.layer, 'span', 'crumb');
            this.put(crumb, square);
            crumb.animate([
                {transform: 'scale(1)', opacity: 1},
                {transform: `translate(${Math.cos(angle) * distance}px, ${Math.sin(angle) * distance}px) rotate(200deg) scale(0.2)`, opacity: 0},
            ], {duration: 450 + 200 * Math.random(), delay, easing: 'ease-out', fill: 'both'}).onfinish = () => crumb.remove();
        }
        this.element.animate([0, -3, 3, -2, 0].map(x => ({translate: `${x}px`})), {duration: 220, delay});
    }

    /** The losing king falls over. */
    topple(square) {
        this.pieces[square]?.classList.add('fallen');
    }
}
