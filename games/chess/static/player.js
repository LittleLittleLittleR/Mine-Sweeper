// The computer player: picks one of the best moves that the search finds, and says why.

import {
    BISHOP, EMPTY, KING, KNIGHT, PAWN, QUEEN, ROOK, SQUARES, WHITE,
    column_of, colour_of, from_of, kind_of, other, promotion_of, row_of, square_name, to_of,
} from './rules.js';
import {NAMES, colour_name, move_name} from './notation.js';
import {VALUES} from './evaluate.js';
import {find_best_moves, moves_to_mate} from './search.js';

// How far each level looks ahead, and how much worse than the best a move may be and still get
// picked, in hundredths of a pawn. Each step is one move by one side.
export const LEVELS = {
    easy: {depth: 1, margin: 80},
    medium: {depth: 3, margin: 30},
    hard: {milliseconds: 1000, margin: 15},
};
const ADVICE_MARGIN = 50; // The same for advice, which shows the other good moves but never picks them
const ABOUT_EVEN = 30; // Hundredths of a pawn
const SHOWN = 5; // How many of the moves that it compared to send to the page

/**
 * Chooses a move. Without `vary` it is the best one. With it, one of the moves that are about as good
 * is picked by chance, the better ones more often, so that no two games are the same.
 * Returns null if the game is over.
 */
export function choose_move(position, level, vary, random = Math.random) {
    const margin = vary ? LEVELS[level].margin : ADVICE_MARGIN;
    const {moves, depth} = find_best_moves(position, {...LEVELS[level], margin});
    if (moves.length === 0) {
        return null;
    }
    const chosen = vary ? pick_by_chance(moves, margin, random) : moves[0];
    return {
        move: chosen.move,
        name: move_name(position, chosen.move),
        reason: explain(position, chosen, moves, depth, vary, margin),
        // The chosen move may be further down the list than we show, so put it in
        options: [...moves.slice(0, SHOWN), ...(moves.indexOf(chosen) >= SHOWN ? [chosen] : [])].map(({move, score}) => ({
            move, name: move_name(position, move), score: score_text(score), is_chosen: move === chosen.move,
        })),
        reply: chosen.line[1] ?? 0, // The answer it expects, or 0
    };
}

function pick_by_chance(moves, margin, random) {
    // A forced checkmate has no equal, so there is nothing to choose from
    if (moves_to_mate(moves[0].score) !== 0) {
        return moves[0];
    }
    // The best move gets the most tickets in the draw, and one at the edge of the margin gets almost none
    const tickets = moves.map(({score}) => margin + 1 - (moves[0].score - score));
    let ticket = random() * tickets.reduce((sum, count) => sum + count, 0);
    return moves.find((_, i) => (ticket -= tickets[i]) < 0) ?? moves[0];
}

/** A score in pawns, such as "+0.4", for the player who makes the move. */
function score_text(score) {
    const mate = moves_to_mate(score);
    if (mate) {
        return mate > 0 ? `mate in ${mate}` : `mated in ${-mate}`;
    }
    const pawns = (score / 100).toFixed(1);
    return Number(pawns) > 0 ? `+${pawns}` : pawns.replace('-0.0', '0.0');
}

function explain(position, chosen, moves, depth, vary, margin) {
    const {move, score, line} = chosen;
    const kind = kind_of(position.squares[from_of(move)]);
    const mate = moves_to_mate(score);
    const title = is_castling(kind, move) ? 'Castles' : `${capital(NAMES[kind])} to ${square_name(to_of(move))}`;
    const parts = [`${title}: ${describe(position, move, mate)}`];
    if (mate === 1) {
        return parts[0];
    }

    const expected = name_line(position, line.slice(0, 4)).slice(1).join(', then ');
    if (!mate) {
        const ahead = depth === 1 ? 'It looked at this one move and the captures after it'
            : `It looked ${depth} moves ahead, counting both sides`;
        parts.push(ahead + (expected ? `, and expects ${expected}.` : '.'), describe_score(position, score));
    } else if (expected) {
        parts.push(`It expects ${expected}.`);
    }

    if (position.legal_moves().length === 1) {
        parts.push('This is the only legal move.');
    } else if (moves.length === 1 && !mate) {
        parts.push(`No other move came within ${margin / 100} pawns of it.`);
    } else if (vary && !mate) {
        parts.push(`${moves.length} moves looked about as good, so it picked one of them by chance.`);
    }
    return parts.join(' ');
}

/** What the move does on the board, in one sentence. The most important thing comes first. */
function describe(position, move, mate) {
    const from = from_of(move), to = to_of(move);
    const me = position.turn, enemy = other(me);
    const kind = kind_of(position.squares[from]);
    if (mate === 1) {
        return 'checkmate!';
    }
    if (mate > 1) {
        return `forces checkmate in ${mate} moves.`;
    }
    if (promotion_of(move)) {
        return `turns the pawn into a ${NAMES[promotion_of(move)]}.`;
    }
    if (mate < 0) {
        return `puts off checkmate, which can come in ${-mate} ${mate === -1 ? 'move' : 'moves'} at the latest.`;
    }
    const was_in_check = position.in_check();
    const was_in_danger = is_in_danger(position, from);
    const takes_en_passant = kind === PAWN && column_of(from) !== column_of(to) && position.squares[to] === EMPTY;
    const captured = takes_en_passant ? PAWN : kind_of(position.squares[to]);

    position.play(move);
    const gives_check = position.in_check();
    const can_be_taken = position.is_attacked(to, enemy);
    const is_safe = !is_in_danger(position, to);
    const target = is_safe ? find_target(position, to) : 0;
    position.undo();

    const and_check = gives_check ? ' and gives check' : '';
    if (captured) {
        return `takes ${can_be_taken ? 'the' : 'an undefended'} ${NAMES[captured]}${and_check}.`;
    }
    if (was_in_check) {
        return `gets out of check${and_check}.`;
    }
    if (is_castling(kind, move)) {
        return 'brings the king to safety and the rook into play.';
    }
    if (gives_check) {
        return 'gives check.';
    }
    if (was_in_danger && is_safe) {
        return `moves the ${NAMES[kind]} out of danger.`;
    }
    if (target) {
        return `attacks the ${NAMES[target]}.`;
    }
    const home = me === WHITE ? 7 : 0;
    if ((kind === KNIGHT || kind === BISHOP) && row_of(from) === home) {
        return `brings out the ${NAMES[kind]}.`;
    }
    if (kind === PAWN && [3, 4].includes(column_of(to)) && [3, 4].includes(row_of(to))) {
        return 'takes space in the middle of the board.';
    }
    if (kind === PAWN && Math.abs(row_of(to) - home) >= 5) {
        return 'brings the pawn closer to promotion.';
    }
    return 'a quiet move.';
}

const is_castling = (kind, move) => kind === KING && Math.abs(to_of(move) - from_of(move)) === 2;
const capital = text => text[0].toUpperCase() + text.slice(1);

// Whether a piece would be lost for nothing, or to something cheaper
function is_in_danger(position, square) {
    const colour = colour_of(position.squares[square]);
    const kind = kind_of(position.squares[square]);
    if (kind === KING || !position.is_attacked(square, other(colour))) {
        return false;
    }
    return !position.is_attacked(square, colour) || cheapest_attack(position, square, other(colour)) < VALUES[kind];
}

// The value of the cheapest piece that attacks a square. A king counts as dearer than anything.
function cheapest_attack(position, square, colour) {
    return Math.min(Infinity, ...SQUARES
        .filter(from => position.squares[from] !== EMPTY && colour_of(position.squares[from]) === colour
            && get_attacks(position, from).includes(square))
        .map(from => VALUES[kind_of(position.squares[from])] || Infinity));
}

// The kind of the dearest enemy piece that the piece on this square now puts in danger, or 0
function find_target(position, square) {
    const mine = kind_of(position.squares[square]);
    return Math.max(0, ...get_attacks(position, square)
        .map(to => ({to, piece: position.squares[to]}))
        .filter(({to, piece}) => piece !== EMPTY && colour_of(piece) !== colour_of(position.squares[square])
            && [KNIGHT, BISHOP, ROOK, QUEEN].includes(kind_of(piece))
            && (VALUES[kind_of(piece)] > VALUES[mine] || !position.is_attacked(to, colour_of(piece))))
        .map(({piece}) => kind_of(piece)));
}

// The squares that one piece attacks, whoever's turn it is
function get_attacks(position, from) {
    const {squares} = position;
    const piece = squares[from];
    const kind = kind_of(piece);
    if (kind === PAWN) {
        const forward = colour_of(piece) === WHITE ? -10 : 10;
        return [from + forward - 1, from + forward + 1].filter(to => squares[to] !== 16);
    }
    return SQUARES.filter(to => to !== from && reaches(squares, kind, from, to));
}

function reaches(squares, kind, from, to) {
    const rows = row_of(to) - row_of(from), columns = column_of(to) - column_of(from);
    const far = Math.max(Math.abs(rows), Math.abs(columns)), near = Math.min(Math.abs(rows), Math.abs(columns));
    if (kind === KNIGHT) {
        return far === 2 && near === 1;
    }
    const is_allowed = near === 0 ? kind !== BISHOP : near === far && kind !== ROOK;
    if (!is_allowed || (kind === KING && far > 1)) {
        return false;
    }
    const step = 10 * Math.sign(rows) + Math.sign(columns);
    for (let square = from + step; square !== to; square += step) {
        if (squares[square] !== EMPTY) {
            return false;
        }
    }
    return true;
}

function describe_score(position, score) {
    if (Math.abs(score) < ABOUT_EVEN) {
        return 'After that, the game would be about even.';
    }
    const ahead = score > 0 ? position.turn : other(position.turn);
    return `After that, ${colour_name(ahead)} would be ahead by about ${(Math.abs(score) / 100).toFixed(1)} pawns.`;
}

/** The short names of moves that follow each other. */
function name_line(position, line) {
    const names = line.map(move => {
        const name = move_name(position, move);
        position.play(move);
        return name;
    });
    line.forEach(() => position.undo());
    return names;
}
