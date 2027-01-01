// What the game page and helper mode have in common: asking the AI, showing a move and its reason.

import {BISHOP, EMPTY, KING, KNIGHT, QUEEN, ROOK, from_of, kind_of, promotion_of, to_of} from './rules.js';
import {NAMES} from './notation.js';
import {make_piece} from './board.js';

export const by_id = id => document.getElementById(id);

let worker = null;
let question = 0;
const waiting = new Map(); // What to do with the answer to each question

/** Asks the AI for a move, after these moves from the start position. See choose_move in player.js. */
export function think(start, moves, level, vary) {
    if (!worker) {
        const failed = error => {
            waiting.forEach(({reject}) => reject(error));
            waiting.clear();
            worker.terminate();
            worker = null; // The next question starts a new one
        };
        worker = new Worker(new URL('worker.js', import.meta.url), {type: 'module'});
        worker.onerror = failed;
        worker.onmessage = ({data: {id, choice, error}}) => {
            const {resolve, reject} = waiting.get(id);
            waiting.delete(id);
            error ? reject(error) : resolve(choice);
        };
    }
    const id = ++question;
    return new Promise((resolve, reject) => {
        waiting.set(id, {resolve, reject});
        worker.postMessage({id, start, moves, level, vary});
    });
}

/** What Board.draw needs to show a position. */
export function view_of(position, arrow = null) {
    const last = position.past.at(-1)?.move;
    const king = position.kings[position.turn];
    return {
        squares: position.squares.slice(), // A copy, because the position changes with the next move
        last: last ? [from_of(last), to_of(last)] : [],
        check: king > 0 && position.in_check() ? king : 0,
        arrow: arrow ? [from_of(arrow), to_of(arrow)] : null,
    };
}

/** Plays a move and shows it on the board. */
export function play_on_board(board, position, move, was_dragged) {
    position.play(move);
    const {captured, captured_on, piece} = position.past.at(-1);
    const from = from_of(move), to = to_of(move);
    const direction = Math.sign(to - from);
    const castles = kind_of(piece) === KING && Math.abs(to - from) === 2;
    board.show_move(view_of(position), from, to, {
        was_dragged,
        captured_on: captured === EMPTY ? 0 : captured_on,
        rook: castles ? [direction === 1 ? to + 1 : to - 2, to - direction] : null,
    });
}

/** Of the legal moves, the one from one square to another. Asks the player what a pawn should become. */
export async function find_move(moves, from, to, colour) {
    const found = moves.filter(move => from_of(move) === from && to_of(move) === to);
    if (found.length < 2) {
        return found[0];
    }
    const kind = await ask_promotion(colour);
    return found.find(move => promotion_of(move) === kind);
}

function ask_promotion(colour) {
    const dialog = by_id('promotion');
    const choices = dialog.querySelector('.choices');
    choices.replaceChildren(...[QUEEN, ROOK, BISHOP, KNIGHT].map(kind => {
        const button = document.createElement('button');
        button.setAttribute('aria-label', NAMES[kind]);
        button.append(make_piece(kind | colour));
        button.onclick = () => dialog.close(String(kind));
        return button;
    }));
    dialog.returnValue = '';
    dialog.showModal();
    return new Promise(resolve => { // Closing it with the Escape key chooses nothing
        dialog.addEventListener('close', () => resolve(Number(dialog.returnValue)), {once: true});
    });
}

/** Shows why the AI chose a move, and the scores of the moves it compared. */
export function show_choice(choice) {
    by_id('reason').textContent = choice?.reason ?? '';
    by_id('options').hidden = !choice;
    by_id('options').tBodies[0].replaceChildren(...(choice?.options ?? []).map(({name, score, is_chosen}) => {
        const row = document.createElement('tr');
        row.className = is_chosen ? 'chosen' : '';
        row.insertCell().textContent = name;
        row.insertCell().textContent = score;
        return row;
    }));
}
