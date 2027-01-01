// Helper mode: the player copies a position from a real game and asks for the best move.
// "Follow a game" plays moves by the rules. "Set up" puts pieces anywhere.

import {
    BLACK, BLACK_LONG, BLACK_SHORT, EMPTY, Position, SQUARES, WHITE, WHITE_LONG, WHITE_SHORT, colour_of, from_of, to_of,
} from './rules.js';
import {NAMES, START, colour_name, find_problem, read_fen, write_fen} from './notation.js';
import {Board, make_piece} from './board.js';
import {by_id, find_move, play_on_board, show_choice, think, view_of} from './page.js';

const STORAGE_KEY = 'chess-helper-1';
const EMPTY_BOARD = '8/8/8/8/8/8/8/8 w - - 0 1';
const RIGHTS = {[WHITE]: WHITE_SHORT | WHITE_LONG, [BLACK]: BLACK_SHORT | BLACK_LONG};

let position = read_fen(START);
let earlier = []; // For Undo: the position before each change by hand, or null for a move by the rules
let setting_up = false;
let brush = null; // In set-up, what a press puts on a square: a piece, EMPTY to clear it, or null
let choice = null; // The AI's advice, until the position changes
let message = '';
let bad_text = null; // What the player typed as a position, if it isn't one
let version = 0; // Goes up with each change, so that advice for an old position is dropped
let thinking = false;

const board = new Board(by_id('board'), {
    get_targets: square => {
        if (setting_up) {
            return position.squares[square] !== EMPTY && brush === null 
                ? SQUARES.filter(other => other !== square) : null;
        }
        if (find_problem(position) || position.squares[square] === EMPTY || colour_of(position.squares[square]) !== position.turn) {
            return null;
        }
        return position.legal_moves().filter(move => from_of(move) === square).map(to_of);
    },
    on_move: move_piece,
    on_drag_off: from => setting_up ? edit(squares => squares[from] = EMPTY) : draw(),
    on_press: square => {
        if (setting_up && brush !== null) {
            edit(squares => squares[square] = brush);
        }
    },
});

function forget_advice() {
    version++;
    choice = null;
    message = '';
    bad_text = null;
    thinking = false;
}

function draw() {
    board.hides_targets = setting_up;
    board.draw(view_of(position, choice?.move));
    draw_panel();
}

function draw_panel() {
    const press = (id, is_pressed) => by_id(id).setAttribute('aria-pressed', is_pressed);
    press('follow', !setting_up);
    press('set_up', setting_up);
    press('white_to_move', position.turn === WHITE);
    press('black_to_move', position.turn === BLACK);
    by_id('set_up_tools').hidden = !setting_up;
    by_id('follow_tip').hidden = setting_up;
    by_id('white_castling').checked = Boolean(position.castling & RIGHTS[WHITE]);
    by_id('black_castling').checked = Boolean(position.castling & RIGHTS[BLACK]);
    by_id('undo').disabled = earlier.length === 0;
    by_id('fen').value = bad_text ?? write_fen(position);
    for (const button of document.querySelectorAll('.tray button')) {
        button.setAttribute('aria-pressed', brush !== null && Number(button.dataset.piece) === brush);
    }

    show_choice(choice);
    if (!choice) {
        by_id('reason').textContent = message || (!setting_up && find_problem(position))
            || (thinking ? 'Thinking…' : 'Copy your game onto the board, then press Get advice.');
    }
    by_id('play_advice').hidden = !choice;
    try {
        localStorage.setItem(STORAGE_KEY, write_fen(position));
    } catch {
        // Some private windows don't allow it. The page still works until it is closed.
    }
}

// Changes the position by hand. Making it again from the start keeps everything in it right.
function edit(change, {turn = position.turn, castling = position.castling, en_passant = 0} = {}) {
    const squares = position.squares.slice();
    change(squares);
    replace(new Position(squares, turn, castling, en_passant));
}

function replace(new_position) {
    earlier.push(position);
    forget_advice();
    position = new_position;
    draw();
}

function set_turn(turn) {
    if (turn !== position.turn) {
        edit(() => {}, {turn});
    }
}

async function move_piece(from, to, was_dragged) {
    if (setting_up) {
        edit(squares => {
            squares[to] = squares[from];
            squares[from] = EMPTY;
        });
        return;
    }
    const this_version = version;
    const move = await find_move(position.legal_moves(), from, to, position.turn);
    if (this_version !== version) {
        return;
    }
    if (move) {
        play(move, was_dragged);
    } else {
        draw();
    }
}

function play(move, was_dragged = false) {
    earlier.push(null);
    forget_advice();
    play_on_board(board, position, move, was_dragged);
    const result = position.get_result();
    if (result) {
        message = `The game is over: ${result.how}.`;
    }
    draw_panel();
}

function load_fen(text) {
    try {
        replace(read_fen(text));
    } catch (error) {
        forget_advice();
        message = error.message;
        bad_text = text;
        draw();
    }
}

async function advise() {
    if (thinking || bad_text !== null) {
        return;
    }
    forget_advice();
    const result = !find_problem(position) && position.get_result();
    message = find_problem(position) || (result ? `The game is over: ${result.how}.` : '');
    if (message) {
        draw();
        return;
    }
    thinking = true;
    draw();
    const this_version = version;
    const moves = position.past.map(({move}) => move);
    const answer = await think(get_start(), moves, 'hard', false).catch(() => null);
    if (this_version !== version) {
        return; // The position changed while the AI was thinking
    }
    thinking = false;
    choice = answer;
    message = answer ? '' : 'The AI stopped working. Try again.';
    board.draw_arrow(view_of(position, choice?.move).arrow); // Not the whole board: the player may be dragging a piece
    draw_panel();
}

// The position that the moves so far started from
function get_start() {
    const moves = position.past.map(({move}) => move);
    moves.forEach(() => position.undo());
    const start = write_fen(position);
    moves.forEach(move => position.play(move));
    return start;
}

function make_tray() {
    for (const piece of [6, 5, 4, 3, 2, 1, 14, 13, 12, 11, 10, 9]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.piece = piece;
        button.setAttribute('aria-label', `${colour_name(colour_of(piece))} ${NAMES[piece & 7]}`);
        button.append(make_piece(piece));
        // Drag it onto the board, or press it and then press squares
        button.onpointerdown = event => {
            if (event.button !== 0) {
                return;
            }
            const picture = make_piece(piece);
            picture.style.left = '-100%'; // Out of sight until the pointer moves
            picture.style.visibility = 'hidden';
            window.addEventListener('pointermove', () => picture.style.visibility = '', {once: true});
            board.layer.append(picture);
            window.addEventListener('pointerup', () => picture.remove(), {once: true});
            board.start_drag(event, picture, 0, square => {
                if (square) {
                    edit(squares => squares[square] = piece);
                }
            });
        };
        button.onclick = () => {
            brush = brush === piece ? null : piece;
            draw();
        };
        by_id('tray').append(button);
    }
}

by_id('follow').onclick = () => {
    setting_up = false;
    brush = null;
    forget_advice();
    draw();
};
by_id('set_up').onclick = () => {
    setting_up = true;
    draw();
};
by_id('eraser').onclick = () => {
    brush = brush === EMPTY ? null : EMPTY;
    draw();
};
by_id('white_to_move').onclick = () => set_turn(WHITE);
by_id('black_to_move').onclick = () => set_turn(BLACK);
for (const [id, colour] of [['white_castling', WHITE], ['black_castling', BLACK]]) {
    by_id(id).onchange = ({target}) => {
        edit(() => {}, { // Position drops the right again if the king and rooks aren't in place
            castling: target.checked ? position.castling | RIGHTS[colour] : position.castling & ~RIGHTS[colour],
            en_passant: position.en_passant,
        });
    };
}
by_id('undo').onclick = () => {
    forget_advice();
    const before = earlier.pop();
    if (before) {
        position = before;
    } else {
        position.undo();
    }
    draw();
};
by_id('start_position').onclick = () => load_fen(START);
by_id('clear_board').onclick = () => {
    load_fen(EMPTY_BOARD);
    setting_up = true;
    draw();
};
by_id('flip').onclick = () => {
    board.flipped = !board.flipped;
    draw();
};
by_id('fen').onchange = ({target}) => load_fen(target.value);
by_id('advise').onclick = advise;
by_id('play_advice').onclick = () => play(choice.move);

try {
    position = read_fen(localStorage.getItem(STORAGE_KEY) ?? START);
} catch {
    // Not a position this version of the page can read, so keep the start position
}
make_tray();
draw();
