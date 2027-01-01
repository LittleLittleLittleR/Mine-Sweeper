// The rules of chess: the board, where each piece may go, and when the game is over.
//
// The board is a list of 120 numbers: the 8 by 8 squares with a wall around them, so that a piece
// sliding off the edge runs into a wall and needs no other check. Square 21 is a8, 28 is h8 and
// 98 is h1, so one step down the board adds 10 and one step to the right adds 1.

export const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
export const WHITE = 0, BLACK = 8; // A piece is its kind plus its colour, so 13 is a black queen
export const EMPTY = 0, WALL = 16;

export const SQUARES = [];
for (let row = 0; row < 8; row++) {
    for (let column = 0; column < 8; column++) {
        SQUARES.push(21 + 10 * row + column);
    }
}

export const kind_of = piece => piece & 7;
export const colour_of = piece => piece & 8;
export const other = colour => 8 - colour;
export const row_of = square => Math.floor(square / 10) - 2; // 0 is the top row, White's row 8
export const column_of = square => square % 10 - 1;
export const square_name = square => 'abcdefgh'[column_of(square)] + (8 - row_of(square));
export const square_at = name => 21 + 10 * (8 - Number(name[1])) + 'abcdefgh'.indexOf(name[0]);

// A move is one number, which is much quicker than an object when the AI tries millions of them
export const make_move = (from, to, promotion = 0) => from | to << 7 | promotion << 14;
export const from_of = move => move & 127;
export const to_of = move => move >> 7 & 127;
export const promotion_of = move => move >> 14; // The kind of piece a pawn turns into, or 0

const STRAIGHT = [-10, 10, -1, 1];
const DIAGONAL = [-11, -9, 9, 11];
const STEPS = {
    [KNIGHT]: [-21, -19, -12, -8, 8, 12, 19, 21],
    [BISHOP]: DIAGONAL,
    [ROOK]: STRAIGHT,
    [QUEEN]: [...STRAIGHT, ...DIAGONAL],
    [KING]: [...STRAIGHT, ...DIAGONAL],
};
const PROMOTIONS = [QUEEN, KNIGHT, ROOK, BISHOP];

// Who may still castle, added together in position.castling
export const WHITE_SHORT = 1, WHITE_LONG = 2, BLACK_SHORT = 4, BLACK_LONG = 8;
const CASTLES = [
    {right: WHITE_SHORT, colour: WHITE, king: 95, rook: 98, direction: 1},
    {right: WHITE_LONG, colour: WHITE, king: 95, rook: 91, direction: -1},
    {right: BLACK_SHORT, colour: BLACK, king: 25, rook: 28, direction: 1},
    {right: BLACK_LONG, colour: BLACK, king: 25, rook: 21, direction: -1},
];
// What is left of those rights once a piece leaves or lands on a square
const KEEPS = new Uint8Array(120).fill(15);
for (const {right, king, rook} of CASTLES) {
    KEEPS[king] &= ~right;
    KEEPS[rook] &= ~right;
}

// Random numbers that add up to a fingerprint of the position, called a Zobrist hash. Equal
// positions have equal fingerprints, which finds repeats without comparing whole boards.
// The numbers come from a fixed formula, so that every run is the same.
let seed = 20270101;
function random_bits() {
    seed = seed + 0x6D2B79F5 | 0;
    let mixed = Math.imul(seed ^ seed >>> 15, 1 | seed);
    mixed = mixed + Math.imul(mixed ^ mixed >>> 7, 61 | mixed) ^ mixed;
    return mixed ^ mixed >>> 14;
}
const fingerprints = count => Int32Array.from({length: count}, random_bits);
const PIECE_LOW = fingerprints(16 * 120), PIECE_HIGH = fingerprints(16 * 120);
const CASTLING_LOW = fingerprints(16), CASTLING_HIGH = fingerprints(16);
const EN_PASSANT_LOW = fingerprints(120), EN_PASSANT_HIGH = fingerprints(120);
const [TURN_LOW, TURN_HIGH] = fingerprints(2);

/** One moment in a game, and the way back to the start of it. */
export class Position {
    constructor(squares, turn, castling = 0, en_passant = 0, quiet_moves = 0) {
        this.squares = squares;
        this.turn = turn;
        this.quiet_moves = quiet_moves; // Since the last capture or pawn move, for the fifty-move rule
        this.kings = {[WHITE]: squares.indexOf(KING | WHITE), [BLACK]: squares.indexOf(KING | BLACK)};
        this.castling = 0;
        for (const {right, colour, king, rook} of CASTLES) {
            if (castling & right && squares[king] === (KING | colour) && squares[rook] === (ROOK | colour)) {
                this.castling |= right;
            }
        }
        this.en_passant = this.can_take_en_passant(en_passant) ? en_passant : 0;
        this.past = []; // What undo() needs for each move so far

        this.low = this.high = 0; // The two halves of the fingerprint
        for (const square of SQUARES) {
            if (squares[square]) {
                this.low ^= PIECE_LOW[squares[square] * 120 + square];
                this.high ^= PIECE_HIGH[squares[square] * 120 + square];
            }
        }
        if (turn === BLACK) {
            this.low ^= TURN_LOW;
            this.high ^= TURN_HIGH;
        }
        this.low ^= CASTLING_LOW[this.castling] ^ EN_PASSANT_LOW[this.en_passant];
        this.high ^= CASTLING_HIGH[this.castling] ^ EN_PASSANT_HIGH[this.en_passant];
    }

    /** The fingerprint as one number. 53 bits is the most that JavaScript keeps exactly. */
    get key() {
        return (this.high & 0x1FFFFF) * 4294967296 + (this.low >>> 0);
    }

    // Whether the player to move has a pawn beside the one that just passed this square
    can_take_en_passant(square) {
        const forward = this.turn === WHITE ? -10 : 10;
        const pawn = PAWN | this.turn;
        return square > 0 && this.squares[square] === EMPTY
            && this.squares[square - forward] === (PAWN | other(this.turn))
            && (this.squares[square - forward - 1] === pawn || this.squares[square - forward + 1] === pawn);
    }

    put(square, piece) {
        const before = this.squares[square];
        if (before) {
            this.low ^= PIECE_LOW[before * 120 + square];
            this.high ^= PIECE_HIGH[before * 120 + square];
        }
        if (piece) {
            this.low ^= PIECE_LOW[piece * 120 + square];
            this.high ^= PIECE_HIGH[piece * 120 + square];
        }
        this.squares[square] = piece;
    }

    /** Whether any piece of this colour could capture on the square. */
    is_attacked(square, colour) {
        const squares = this.squares;
        const towards_pawn = colour === WHITE ? 10 : -10;
        if (squares[square + towards_pawn - 1] === (PAWN | colour)
            || squares[square + towards_pawn + 1] === (PAWN | colour)) {
            return true;
        }
        for (const step of STEPS[KNIGHT]) {
            if (squares[square + step] === (KNIGHT | colour)) {
                return true;
            }
        }
        for (let i = 0; i < 8; i++) { // The first four directions are straight, the rest diagonal
            const step = STEPS[QUEEN][i];
            let target = square + step;
            if (squares[target] === (KING | colour)) {
                return true;
            }
            while (squares[target] === EMPTY) {
                target += step;
            }
            const piece = squares[target];
            if (piece === (QUEEN | colour) || piece === ((i < 4 ? ROOK : BISHOP) | colour)) {
                return true;
            }
        }
        return false;
    }

    in_check(colour = this.turn) {
        return this.is_attacked(this.kings[colour], other(colour));
    }

    /** Every move by the way pieces go, including those that leave the king in check. */
    get_moves(captures_only = false) {
        const moves = [];
        const {squares, turn} = this;
        const enemy = other(turn);
        const is_enemy = piece => piece !== EMPTY && (piece & 24) === enemy; // Not true for a wall

        for (let i = 0; i < 64; i++) {
            const from = SQUARES[i];
            const piece = squares[from];
            if (piece === EMPTY || (piece & 8) !== turn) {
                continue;
            }
            const kind = piece & 7;
            if (kind === PAWN) {
                this.add_pawn_moves(moves, from, captures_only, is_enemy);
                continue;
            }
            const slides = kind !== KNIGHT && kind !== KING;
            for (const step of STEPS[kind]) {
                let to = from + step;
                while (squares[to] === EMPTY) {
                    if (!captures_only) {
                        moves.push(make_move(from, to));
                    }
                    if (!slides) {
                        break;
                    }
                    to += step;
                }
                if (is_enemy(squares[to])) {
                    moves.push(make_move(from, to));
                }
            }
        }
        if (this.castling && !captures_only) {
            this.add_castling(moves);
        }
        return moves;
    }

    add_pawn_moves(moves, from, captures_only, is_enemy) {
        const {squares, turn} = this;
        const forward = turn === WHITE ? -10 : 10;
        const row = row_of(from);
        const promotes = row === (turn === WHITE ? 1 : 6);
        const add = to => {
            if (promotes) {
                PROMOTIONS.forEach(promotion => moves.push(make_move(from, to, promotion)));
            } else {
                moves.push(make_move(from, to));
            }
        };
        if (squares[from + forward] === EMPTY && (!captures_only || promotes)) {
            add(from + forward);
            if (row === (turn === WHITE ? 6 : 1) && squares[from + 2 * forward] === EMPTY && !captures_only) {
                add(from + 2 * forward);
            }
        }
        for (const to of [from + forward - 1, from + forward + 1]) {
            if (is_enemy(squares[to]) || (to === this.en_passant && to)) {
                add(to);
            }
        }
    }

    // The king goes two squares towards the rook. It can't do so out of check or through it.
    add_castling(moves) {
        for (const {right, colour, king, rook, direction} of CASTLES) {
            if (colour !== this.turn || !(this.castling & right)) {
                continue;
            }
            let is_free = true;
            for (let square = king + direction; square !== rook; square += direction) {
                is_free &&= this.squares[square] === EMPTY;
            }
            if (is_free && !this.is_attacked(king, other(colour)) && !this.is_attacked(king + direction, other(colour))) {
                moves.push(make_move(king, king + 2 * direction));
            }
        }
    }

    /** Makes a move from get_moves(). Returns false, and changes nothing, if it leaves the king in check. */
    play(move) {
        const {squares, turn} = this;
        const from = from_of(move), to = to_of(move);
        const piece = squares[from];
        const kind = piece & 7;
        const forward = turn === WHITE ? -10 : 10;
        const takes_en_passant = kind === PAWN && to === this.en_passant && to !== 0;
        const captured_on = takes_en_passant ? to - forward : to;
        const captured = squares[captured_on];
        this.past.push({
            move, piece, captured, captured_on, castling: this.castling, en_passant: this.en_passant,
            quiet_moves: this.quiet_moves, low: this.low, high: this.high,
        });

        if (takes_en_passant) {
            this.put(captured_on, EMPTY);
        }
        this.put(from, EMPTY);
        this.put(to, move >> 14 ? move >> 14 | turn : piece);
        if (kind === KING) {
            this.kings[turn] = to;
            if (Math.abs(to - from) === 2) { // Castling also moves the rook
                const direction = Math.sign(to - from);
                this.put(direction === 1 ? to + 1 : to - 2, EMPTY);
                this.put(to - direction, ROOK | turn);
            }
        }
        this.quiet_moves = kind === PAWN || captured ? 0 : this.quiet_moves + 1;
        this.change_turn(
            this.castling & KEEPS[from] & KEEPS[to],
            kind === PAWN && Math.abs(to - from) === 20 ? from + forward : 0,
        );
        if (this.is_attacked(this.kings[turn], this.turn)) {
            this.undo();
            return false;
        }
        return true;
    }

    /** Lets the other side move twice. Not a real move, but the AI uses it to find good positions quickly. */
    skip_turn() {
        this.past.push({
            move: 0, castling: this.castling, en_passant: this.en_passant,
            quiet_moves: this.quiet_moves, low: this.low, high: this.high,
        });
        this.quiet_moves = 0; // Repeats from before the skipped turn don't count
        this.change_turn(this.castling, 0);
    }

    change_turn(castling, en_passant) {
        this.turn = other(this.turn);
        this.low ^= TURN_LOW ^ CASTLING_LOW[this.castling] ^ EN_PASSANT_LOW[this.en_passant];
        this.high ^= TURN_HIGH ^ CASTLING_HIGH[this.castling] ^ EN_PASSANT_HIGH[this.en_passant];
        this.castling = castling;
        this.en_passant = this.can_take_en_passant(en_passant) ? en_passant : 0;
        this.low ^= CASTLING_LOW[this.castling] ^ EN_PASSANT_LOW[this.en_passant];
        this.high ^= CASTLING_HIGH[this.castling] ^ EN_PASSANT_HIGH[this.en_passant];
    }

    undo() {
        const before = this.past.pop();
        this.turn = other(this.turn);
        if (before.move) {
            const {squares} = this;
            const from = from_of(before.move), to = to_of(before.move);
            squares[to] = EMPTY;
            squares[from] = before.piece;
            squares[before.captured_on] = before.captured;
            if (kind_of(before.piece) === KING) {
                this.kings[this.turn] = from;
                if (Math.abs(to - from) === 2) {
                    const direction = Math.sign(to - from);
                    squares[to - direction] = EMPTY;
                    squares[direction === 1 ? to + 1 : to - 2] = ROOK | this.turn;
                }
            }
        }
        this.castling = before.castling;
        this.en_passant = before.en_passant;
        this.quiet_moves = before.quiet_moves;
        this.low = before.low;
        this.high = before.high;
    }

    legal_moves() {
        return this.get_moves().filter(move => {
            const is_legal = this.play(move);
            if (is_legal) {
                this.undo();
            }
            return is_legal;
        });
    }

    /** How often this position came up before. Only quiet moves can be undone, so look no further back. */
    count_repeats() {
        let repeats = 0;
        for (let i = this.past.length - 4; i >= this.past.length - this.quiet_moves && i >= 0; i -= 2) {
            if (this.past[i].low === this.low && this.past[i].high === this.high) {
                repeats++;
            }
        }
        return repeats;
    }

    /** Whether neither side has enough pieces left to give checkmate: kings and at most one bishop or knight. */
    is_bare() {
        let pieces = 0;
        for (let i = 0; i < 64; i++) {
            const kind = this.squares[SQUARES[i]] & 7;
            if (kind === PAWN || kind === ROOK || kind === QUEEN) {
                return false;
            }
            if (kind) {
                pieces++;
            }
        }
        return pieces <= 3;
    }

    /** How the game ended: {winner: WHITE, BLACK or null for a draw, how}. Returns null while it goes on. */
    get_result() {
        if (this.legal_moves().length === 0) {
            return this.in_check()
                ? {winner: other(this.turn), how: 'checkmate'}
                : {winner: null, how: 'stalemate: no legal move, but no check either'};
        }
        if (this.is_bare()) {
            return {winner: null, how: 'too few pieces left for a checkmate'};
        }
        if (this.count_repeats() >= 2) {
            return {winner: null, how: 'the same position came up three times'};
        }
        if (this.quiet_moves >= 100) {
            return {winner: null, how: 'fifty moves each without a capture or a pawn move'};
        }
        return null;
    }
}
