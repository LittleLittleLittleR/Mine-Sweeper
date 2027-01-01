// How good a position looks without trying any moves: each piece has a value, plus a bonus for the
// square it stands on. All numbers are in hundredths of a pawn.
//
// The values and most of the tables are the "Simplified Evaluation Function" by Tomasz Michniewski,
// from the Chess Programming Wiki. The endgame pawn table and the extra rules below are our own.

import {BISHOP, BLACK, KING, KNIGHT, PAWN, QUEEN, ROOK, SQUARES, WHITE, column_of, kind_of, colour_of, other, row_of} from './rules.js';

export const VALUES = {0: 0, [PAWN]: 100, [KNIGHT]: 320, [BISHOP]: 330, [ROOK]: 500, [QUEEN]: 900, [KING]: 0};

// Seen from White's side, with row 8 at the top. Black uses them upside down.
const TABLES = {
    [PAWN]: [
         0,  0,  0,  0,  0,  0,  0,  0,
        50, 50, 50, 50, 50, 50, 50, 50,
        10, 10, 20, 30, 30, 20, 10, 10,
         5,  5, 10, 25, 25, 10,  5,  5,
         0,  0,  0, 20, 20,  0,  0,  0,
         5, -5,-10,  0,  0,-10, -5,  5,
         5, 10, 10,-20,-20, 10, 10,  5,
         0,  0,  0,  0,  0,  0,  0,  0],
    [KNIGHT]: [
        -50,-40,-30,-30,-30,-30,-40,-50,
        -40,-20,  0,  0,  0,  0,-20,-40,
        -30,  0, 10, 15, 15, 10,  0,-30,
        -30,  5, 15, 20, 20, 15,  5,-30,
        -30,  0, 15, 20, 20, 15,  0,-30,
        -30,  5, 10, 15, 15, 10,  5,-30,
        -40,-20,  0,  5,  5,  0,-20,-40,
        -50,-40,-30,-30,-30,-30,-40,-50],
    [BISHOP]: [
        -20,-10,-10,-10,-10,-10,-10,-20,
        -10,  0,  0,  0,  0,  0,  0,-10,
        -10,  0,  5, 10, 10,  5,  0,-10,
        -10,  5,  5, 10, 10,  5,  5,-10,
        -10,  0, 10, 10, 10, 10,  0,-10,
        -10, 10, 10, 10, 10, 10, 10,-10,
        -10,  5,  0,  0,  0,  0,  5,-10,
        -20,-10,-10,-10,-10,-10,-10,-20],
    [ROOK]: [
         0,  0,  0,  0,  0,  0,  0,  0,
         5, 10, 10, 10, 10, 10, 10,  5,
        -5,  0,  0,  0,  0,  0,  0, -5,
        -5,  0,  0,  0,  0,  0,  0, -5,
        -5,  0,  0,  0,  0,  0,  0, -5,
        -5,  0,  0,  0,  0,  0,  0, -5,
        -5,  0,  0,  0,  0,  0,  0, -5,
         0,  0,  0,  5,  5,  0,  0,  0],
    [QUEEN]: [
        -20,-10,-10, -5, -5,-10,-10,-20,
        -10,  0,  0,  0,  0,  0,  0,-10,
        -10,  0,  5,  5,  5,  5,  0,-10,
         -5,  0,  5,  5,  5,  5,  0, -5,
          0,  0,  5,  5,  5,  5,  0, -5,
        -10,  5,  5,  5,  5,  5,  0,-10,
        -10,  0,  5,  0,  0,  0,  0,-10,
        -20,-10,-10, -5, -5,-10,-10,-20],
    [KING]: [
        -30,-40,-40,-50,-50,-40,-40,-30,
        -30,-40,-40,-50,-50,-40,-40,-30,
        -30,-40,-40,-50,-50,-40,-40,-30,
        -30,-40,-40,-50,-50,-40,-40,-30,
        -20,-30,-30,-40,-40,-30,-30,-20,
        -10,-20,-20,-20,-20,-20,-20,-10,
         20, 20,  0,  0,  0,  0, 20, 20,
         20, 30, 10,  0,  0, 10, 30, 20],
};
// Late in the game, pawns want to promote and the king has to help instead of hide
const ENDGAME_TABLES = {
    ...TABLES,
    [PAWN]: [
         0,  0,  0,  0,  0,  0,  0,  0,
        90, 90, 90, 90, 90, 90, 90, 90,
        55, 55, 55, 55, 55, 55, 55, 55,
        30, 30, 30, 30, 30, 30, 30, 30,
        15, 15, 15, 15, 15, 15, 15, 15,
         5,  5,  5,  5,  5,  5,  5,  5,
         0,  0,  0,  0,  0,  0,  0,  0,
         0,  0,  0,  0,  0,  0,  0,  0],
    [KING]: [
        -50,-40,-30,-20,-20,-30,-40,-50,
        -30,-20,-10,  0,  0,-10,-20,-30,
        -30,-10, 20, 30, 30, 20,-10,-30,
        -30,-10, 30, 40, 40, 30,-10,-30,
        -30,-10, 30, 40, 40, 30,-10,-30,
        -30,-10, 20, 30, 30, 20,-10,-30,
        -30,-30,  0,  0,  0,  0,-30,-30,
        -50,-30,-30,-30,-30,-30,-30,-50],
};
const PASSED_PAWN = [0, 60, 40, 25, 12, 6, 6, 0]; // By rows left to go, upside down for Black
const BISHOP_PAIR = 30;
const DOUBLED_PAWN = 12;

// How much each piece counts towards it still being the middle of the game. All of them make 24.
const PRESENCE = [0, 0, 1, 1, 2, 4, 0];
const ALL_PRESENT = 24;

// One list for each piece, by square, with the piece's value included and minus signs for Black
const fill = tables => Array.from({length: 16}, (_, piece) => {
    const list = new Int16Array(120);
    const table = tables[kind_of(piece)];
    if (table) {
        SQUARES.forEach((square, i) => {
            const bonus = colour_of(piece) === WHITE ? table[i] : table[i ^ 56]; // ^ 56 turns the row upside down
            list[square] = (VALUES[kind_of(piece)] + bonus) * (colour_of(piece) === WHITE ? 1 : -1);
        });
    }
    return list;
});
export const MIDDLE = fill(TABLES);
const END = fill(ENDGAME_TABLES);

const pawns = {[WHITE]: new Uint8Array(10), [BLACK]: new Uint8Array(10)}; // Used again for every position

/** The score of a position for the player to move. 100 is as good as being one pawn up. */
export function evaluate(position) {
    const {squares} = position;
    let middle = 0, end = 0, presence = 0, white_bishops = 0, black_bishops = 0, extra = 0;
    let white_material = 0, black_material = 0;
    pawns[WHITE].fill(0);
    pawns[BLACK].fill(0);
    for (let i = 0; i < 64; i++) {
        const square = SQUARES[i];
        const piece = squares[square];
        if (piece === 0) {
            continue;
        }
        middle += MIDDLE[piece][square];
        end += END[piece][square];
        presence += PRESENCE[piece & 7];
        if (piece & 8) {
            black_material += VALUES[piece & 7];
        } else {
            white_material += VALUES[piece & 7];
        }
        if (piece === BISHOP) {
            white_bishops++;
        } else if (piece === (BISHOP | BLACK)) {
            black_bishops++;
        } else if ((piece & 7) === PAWN) {
            const count = ++pawns[piece & 8][(i & 7) + 1];
            extra -= count > 1 ? (piece & 8 ? -DOUBLED_PAWN : DOUBLED_PAWN) : 0;
            if (is_passed(squares, square, piece & 8)) {
                extra += piece & 8 ? -PASSED_PAWN[7 - (i >> 3)] : PASSED_PAWN[i >> 3];
            }
        }
    }
    extra += (white_bishops > 1 ? BISHOP_PAIR : 0) - (black_bishops > 1 ? BISHOP_PAIR : 0);

    // Checkmating a lone king means driving it to the edge with your own king close by
    if (black_material === 0 && white_material >= 500) {
        extra += drive_to_edge(position.kings[BLACK], position.kings[WHITE]);
    } else if (white_material === 0 && black_material >= 500) {
        extra -= drive_to_edge(position.kings[WHITE], position.kings[BLACK]);
    }

    presence = Math.min(presence, ALL_PRESENT);
    const score = Math.round((middle * presence + end * (ALL_PRESENT - presence)) / ALL_PRESENT) + extra;
    return position.turn === WHITE ? score : -score;
}

// A passed pawn has no enemy pawn in front of it, in its own column or the ones beside it
function is_passed(squares, square, colour) {
    const forward = colour === WHITE ? -10 : 10;
    const enemy_pawn = PAWN | other(colour);
    for (let ahead = square + forward; squares[ahead] !== 16; ahead += forward) {
        if (squares[ahead - 1] === enemy_pawn || squares[ahead] === enemy_pawn || squares[ahead + 1] === enemy_pawn) {
            return false;
        }
    }
    return true;
}

function drive_to_edge(lone_king, king) {
    const rows = Math.abs(row_of(lone_king) - row_of(king)), columns = Math.abs(column_of(lone_king) - column_of(king));
    const from_middle = Math.abs(row_of(lone_king) - 3.5) + Math.abs(column_of(lone_king) - 3.5);
    return 10 * from_middle + 5 * (14 - rows - columns);
}
