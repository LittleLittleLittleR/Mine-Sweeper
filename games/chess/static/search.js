// Looks ahead in the tree of moves: my moves, your answers to each, my answers to those, and so on.
//
// At the end of each branch, evaluate.js gives the position a score. Working back from there, each
// side is assumed to pick its best move ("minimax"). The tree is far too big to visit whole, so the
// search skips branches that can't change the choice ("alpha-beta pruning"): once one answer shows
// that a move is worse than another we already have, its other answers don't matter.
//
// Scores are for the player to move, so they change sign at every step.

import {EMPTY, KING, PAWN, SQUARES, colour_of, from_of, kind_of, promotion_of, to_of} from './rules.js';
import {MIDDLE, VALUES, evaluate} from './evaluate.js';

const INFINITY = 1_000_000;
const MATE = 100_000; // The score for checkmate now. Each step further away costs 1.
const MATE_ZONE = MATE - 1000; // Any score above this means a forced checkmate
const DEEPEST = 64;
const TOO_LATE = Symbol('out of time');

// What a score in the table of known positions says about the real one
const EXACT = 0, AT_LEAST = 1, AT_MOST = 2;

/** How many moves until checkmate, or 0 if the score isn't a forced checkmate. Negative if you lose. */
export function moves_to_mate(score) {
    return Math.abs(score) < MATE_ZONE ? 0 : Math.sign(score) * Math.ceil((MATE - Math.abs(score)) / 2);
}

/**
 * Finds the best moves, looking one step further ahead each time until it runs out of depth or time.
 *
 * Moves within `margin` of the best get an exact score. The rest are only known to be worse.
 * Returns {moves: [{move, score, line}], best first, and depth: how many steps it looked ahead}.
 * The line holds the moves that it expects, starting with this one.
 */
export function find_best_moves(position, {depth: max_depth = DEEPEST, milliseconds = Infinity, margin = 0} = {}) {
    const search = new Search(position, performance.now() + milliseconds);
    let root_moves = position.legal_moves().map(move => ({move, score: 0}));
    let result = {moves: [], depth: 0};
    if (root_moves.length === 0) {
        return result; // The game is over
    }
    const start = performance.now();
    const moves_made = position.past.length;
    for (let depth = 1; depth <= max_depth; depth++) {
        try {
            search.may_stop = depth > 1; // There is always an answer, however slow the device
            root_moves = search.score_root(root_moves, depth, margin);
        } catch (error) {
            if (error !== TOO_LATE) {
                throw error;
            }
            while (position.past.length > moves_made) {
                position.undo();
            }
            break;
        }
        const best = root_moves[0].score;
        const good = root_moves.filter(({score}) => score >= best - margin);
        result = {depth, moves: good.map(({move, score}) => ({move, score, line: search.get_line(move, depth)}))};
        // No need to look further after finding a checkmate, and no time for it past about halfway
        if (Math.abs(best) > MATE_ZONE && depth >= MATE - Math.abs(best)
            || performance.now() - start > milliseconds * 0.55) {
            break;
        }
    }
    return result;
}

class Search {
    constructor(position, stop_at) {
        this.position = position;
        this.stop_at = stop_at;
        this.may_stop = false;
        this.visited = 0;
        this.known = new Map(); // Positions already scored, as different move orders often meet
        this.killers = Array.from({length: DEEPEST + 64}, () => [0, 0]); // Quiet moves that cut a branch short
        this.history = new Int32Array(16 * 120); // The same for each piece and square, over the whole tree
    }

    score_root(root_moves, depth, margin) {
        const {position} = this;
        let best = -INFINITY;
        const scored = [];
        for (const {move} of root_moves) {
            position.play(move);
            // Anything that scores below this is not worth an exact number
            const enough = best - margin - 1;
            const score = 0 - this.score(depth - 1, -INFINITY, -Math.max(enough, -INFINITY), 1);
            position.undo();
            scored.push({move, score});
            best = Math.max(best, score);
        }
        return scored.sort((a, b) => b.score - a.score);
    }

    check_time() {
        if ((++this.visited & 1023) === 0 && this.may_stop && performance.now() > this.stop_at) {
            throw TOO_LATE;
        }
    }

    /**
     * The score of the position, looking `depth` steps ahead. `alpha` is what the player to move can
     * already get elsewhere, and `beta` is where the other side would rather avoid this position.
     * `ply` counts the steps from the real position.
     */
    score(depth, alpha, beta, ply, after_skip = false) {
        const {position} = this;
        this.check_time();
        // Going round in circles is a draw. One repeat is enough here, as nobody has to try it twice.
        if (position.count_repeats() > 0 || position.is_bare()) {
            return 0;
        }
        const in_check = position.in_check();
        if (position.quiet_moves >= 100) { // A draw, unless this is checkmate
            return in_check && position.legal_moves().length === 0 ? ply - MATE : 0;
        }
        if (in_check && ply < DEEPEST) {
            depth++; // A check can hide a checkmate just beyond, so look one step further
        }
        if (depth <= 0) {
            return this.score_captures(alpha, beta);
        }

        const key = position.key;
        const known = this.known.get(key);
        if (known && known.depth >= depth) {
            // Checkmates are stored by their distance from that position, not from the real one
            const score = Math.abs(known.score) > MATE_ZONE ? known.score - Math.sign(known.score) * ply : known.score;
            if (known.type === EXACT
                || (known.type === AT_LEAST && score >= beta)
                || (known.type === AT_MOST && score <= alpha)) {
                return score;
            }
        }

        // If the other side can move twice and this is still too good for them, they will avoid it.
        // Not in endgames with only pawns, where having to move can be a disadvantage.
        const is_narrow = beta - alpha === 1;
        if (is_narrow && depth >= 3 && !in_check && !after_skip && this.has_pieces() && evaluate(position) >= beta) {
            position.skip_turn();
            const score = -this.score(depth - 3, -beta, -beta + 1, ply + 1, true);
            position.undo();
            if (score >= beta) {
                return score > MATE_ZONE ? beta : score;
            }
        }

        const moves = position.get_moves();
        const order = this.rate(moves, known?.move, ply);
        let best = -INFINITY, best_move = 0, tried = 0;
        const start_alpha = alpha;
        for (let i = 0; i < moves.length; i++) {
            const move = pick(moves, order, i);
            const is_quiet = position.squares[to_of(move)] === EMPTY && !promotion_of(move);
            const piece = position.squares[from_of(move)];
            if (!position.play(move)) {
                continue;
            }
            tried++;
            let score;
            if (tried === 1) {
                score = -this.score(depth - 1, -beta, -alpha, ply + 1);
            } else {
                // The first move is usually best, so only ask whether this one beats it. Late quiet
                // moves rarely do, so look less far at those. If it does beat it, look again properly.
                const less = depth >= 3 && tried > 4 && is_quiet && !in_check ? (tried > 12 ? 2 : 1) : 0;
                score = -this.score(depth - 1 - less, -alpha - 1, -alpha, ply + 1);
                if (score > alpha && less) {
                    score = -this.score(depth - 1, -alpha - 1, -alpha, ply + 1);
                }
                if (score > alpha && score < beta) {
                    score = -this.score(depth - 1, -beta, -alpha, ply + 1);
                }
            }
            position.undo();
            if (score > best) {
                best = score;
                best_move = move;
            }
            alpha = Math.max(alpha, score);
            if (alpha >= beta) { // The other side won't let it come to this
                if (is_quiet) {
                    const killers = this.killers[ply];
                    if (killers[0] !== move) {
                        killers[1] = killers[0];
                        killers[0] = move;
                    }
                    this.history[piece * 120 + to_of(move)] += depth * depth;
                }
                break;
            }
        }
        if (tried === 0) {
            return in_check ? ply - MATE : 0; // Checkmate or stalemate
        }
        this.known.set(key, {
            depth,
            move: best_move,
            score: Math.abs(best) > MATE_ZONE ? best + Math.sign(best) * ply : best,
            type: best >= beta ? AT_LEAST : best > start_alpha ? EXACT : AT_MOST,
        });
        return best;
    }

    /** Goes on with captures only, so that a branch doesn't end halfway through a trade of pieces. */
    score_captures(alpha, beta) {
        const {position} = this;
        this.check_time();
        const now = evaluate(position); // Nobody has to capture, so this is the least it is worth
        if (now >= beta) {
            return now;
        }
        alpha = Math.max(alpha, now);
        let best = now;
        const moves = position.get_moves(true);
        const order = this.rate(moves, 0, 0);
        for (let i = 0; i < moves.length; i++) {
            const move = pick(moves, order, i);
            const captured = VALUES[kind_of(position.squares[to_of(move)])] || VALUES[PAWN];
            const most = now + captured + VALUES[promotion_of(move)] + 200;
            if (most < alpha) { // Even winning this piece isn't enough
                best = Math.max(best, most);
                continue;
            }
            if (!position.play(move)) {
                continue;
            }
            const score = -this.score_captures(-beta, -alpha);
            position.undo();
            best = Math.max(best, score);
            alpha = Math.max(alpha, score);
            if (alpha >= beta) {
                break;
            }
        }
        return best;
    }

    has_pieces() {
        const {squares, turn} = this.position;
        return SQUARES.some(square => {
            const piece = squares[square];
            return piece !== EMPTY && colour_of(piece) === turn && kind_of(piece) !== PAWN && kind_of(piece) !== KING;
        });
    }

    // Guesses how good each move is. The sooner the search meets a good one, the more it can skip.
    rate(moves, known_move, ply) {
        const {squares} = this.position;
        const killers = this.killers[ply];
        return moves.map(move => {
            const from = from_of(move), to = to_of(move);
            const piece = squares[from], captured = squares[to];
            if (move === known_move) {
                return 1e9;
            }
            if (captured || promotion_of(move)) { // Best of all: a cheap piece takes a dear one
                return 1e8 + 10 * (VALUES[kind_of(captured)] + VALUES[promotion_of(move)]) - VALUES[kind_of(piece)];
            }
            if (move === killers[0] || move === killers[1]) {
                return 1e7;
            }
            const gain = MIDDLE[piece][to] - MIDDLE[piece][from];
            return this.history[piece * 120 + to] + (colour_of(piece) ? -gain : gain);
        });
    }

    // Follows the best moves on both sides, as far as the table of known positions goes
    get_line(move, length) {
        const {position} = this;
        const line = [];
        while (move && line.length < length && position.get_moves().includes(move) && position.play(move)) {
            line.push(move);
            move = position.count_repeats() ? 0 : this.known.get(position.key)?.move;
        }
        line.forEach(() => position.undo());
        return line;
    }
}

// Brings the highest rated move that is left to place i, and returns it. Most branches stop after a
// few moves, so this is quicker than sorting all of them.
function pick(moves, order, i) {
    let best = i;
    for (let j = i + 1; j < moves.length; j++) {
        if (order[j] > order[best]) {
            best = j;
        }
    }
    [moves[i], moves[best]] = [moves[best], moves[i]];
    [order[i], order[best]] = [order[best], order[i]];
    return moves[i];
}
