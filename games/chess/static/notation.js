// Writes positions and moves as text, in the two forms that chess players and programs use:
// FEN for a position, and short names such as "Nf3" for a move.

import {
    BISHOP, BLACK, BLACK_LONG, BLACK_SHORT, EMPTY, KING, KNIGHT, PAWN, Position, QUEEN, ROOK, SQUARES, WALL,
    WHITE, WHITE_LONG, WHITE_SHORT, colour_of, from_of, kind_of, other, promotion_of, square_at, square_name, to_of,
} from './rules.js';

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const NAMES = {
    [PAWN]: 'pawn', [KNIGHT]: 'knight', [BISHOP]: 'bishop', [ROOK]: 'rook', [QUEEN]: 'queen', [KING]: 'king',
};
export const colour_name = colour => colour === WHITE ? 'White' : 'Black';

const LETTERS = ' PNBRQK  pnbrqk'; // Where each letter stands is the number of its piece
const RIGHTS = {K: WHITE_SHORT, Q: WHITE_LONG, k: BLACK_SHORT, q: BLACK_LONG};

/** Reads a FEN. Throws an Error, with a message for the player, if the text isn't one. */
export function read_fen(text) {
    const [board, turn = 'w', castling = '-', en_passant = '-', quiet_moves = '0'] = text.trim().split(/\s+/);
    const cells = board.replace(/[1-8]/g, digit => ' '.repeat(digit)).split('/');
    if (cells.length !== 8 || cells.some(row => !/^[ pnbrqk]{8}$/i.test(row)) || !/^[wb]$/.test(turn)) {
        throw new Error("That isn't a chess position. A FEN looks like this: " + START);
    }
    const squares = new Uint8Array(120).fill(WALL);
    SQUARES.forEach((square, i) => {
        squares[square] = LETTERS.indexOf(cells[Math.floor(i / 8)][i % 8]);
    });
    return new Position(
        squares,
        turn === 'w' ? WHITE : BLACK,
        [...castling].reduce((rights, letter) => rights | (RIGHTS[letter] ?? 0), 0),
        /^[a-h][36]$/.test(en_passant) ? square_at(en_passant) : 0,
        /^\d{1,3}$/.test(quiet_moves) ? Number(quiet_moves) : 0,
    );
}

export function write_fen(position) {
    const letters = SQUARES.map(square => LETTERS[position.squares[square]]).join('');
    const rows = letters.match(/.{8}/g).map(row => row.replace(/ +/g, gap => gap.length));
    const castling = Object.keys(RIGHTS).filter(letter => position.castling & RIGHTS[letter]).join('');
    return [
        rows.join('/'), position.turn === WHITE ? 'w' : 'b', castling || '-',
        position.en_passant ? square_name(position.en_passant) : '-', position.quiet_moves, 1,
    ].join(' ');
}

/** Why a position that was set up by hand can't be played, or null if it can. */
export function find_problem(position) {
    for (const colour of [WHITE, BLACK]) {
        const pieces = SQUARES.map(square => position.squares[square]).filter(p => p !== EMPTY && colour_of(p) === colour);
        const count = kind => pieces.filter(piece => kind_of(piece) === kind).length;
        const name = colour_name(colour);
        if (count(KING) !== 1) {
            return `${name} needs exactly one king.`;
        }
        if (pieces.length > 16 || count(PAWN) > 8) {
            return `${name} has too many ${count(PAWN) > 8 ? 'pawns' : 'pieces'}.`;
        }
    }
    if (SQUARES.some((square, i) => (i < 8 || i >= 56) && kind_of(position.squares[square]) === PAWN)) {
        return "A pawn can't stand on the first or last row.";
    }
    if (position.in_check(other(position.turn))) {
        return `${colour_name(other(position.turn))} is in check, so it has to be ${colour_name(other(position.turn))}'s turn.`;
    }
    return null;
}

/** The short name of a move, such as "Nf3", "exd5", "O-O" or "Qh7#". Give it the position before the move. */
export function move_name(position, move) {
    const from = from_of(move), to = to_of(move);
    const piece = position.squares[from];
    const kind = kind_of(piece);
    const is_capture = position.squares[to] !== EMPTY || (kind === PAWN && (to - from) % 10 !== 0);
    let name;
    if (kind === KING && Math.abs(to - from) === 2) {
        name = to > from ? 'O-O' : 'O-O-O';
    } else if (kind === PAWN) {
        name = is_capture ? square_name(from)[0] + 'x' : '';
    } else {
        // If another piece of this kind can go there too, say which one moves: by column if that is enough
        const rivals = position.legal_moves()
            .filter(m => to_of(m) === to && from_of(m) !== from && position.squares[from_of(m)] === piece)
            .map(m => square_name(from_of(m)));
        const [column, row] = square_name(from);
        let which = '';
        if (rivals.length) {
            if (rivals.every(rival => rival[0] !== column)) {
                which = column;
            } else {
                which = rivals.every(rival => rival[1] !== row) ? row : column + row;
            }
        }
        name = LETTERS[kind] + which + (is_capture ? 'x' : '');
    }
    if (!name.startsWith('O')) {
        name += square_name(to);
    }
    if (promotion_of(move)) {
        name += '=' + LETTERS[promotion_of(move)];
    }
    position.play(move);
    if (position.in_check()) {
        name += position.legal_moves().length ? '+' : '#';
    }
    position.undo();
    return name;
}
