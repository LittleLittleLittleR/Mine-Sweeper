import assert from 'node:assert/strict';
import {test} from 'node:test';
import {START, move_name, read_fen, write_fen} from '../../games/chess/static/notation.js';
import {evaluate} from '../../games/chess/static/evaluate.js';
import {LEVELS, choose_move} from '../../games/chess/static/player.js';
import {find_best_moves, moves_to_mate} from '../../games/chess/static/search.js';

const best = (fen, depth) => {
    const position = read_fen(fen);
    const [{move, score}] = find_best_moves(position, {depth}).moves;
    return {name: move_name(position, move), score};
};

// The slow, obvious way: try every move to the same depth, without skipping any
function mates_within(position, moves_left) {
    return position.legal_moves().some(move => {
        position.play(move);
        const answers = position.legal_moves();
        const is_mate = answers.length === 0 ? position.in_check() : moves_left > 1 && answers.every(answer => {
            position.play(answer);
            const found = mates_within(position, moves_left - 1);
            position.undo();
            return found;
        });
        position.undo();
        return is_mate;
    });
}

test('finds checkmates in up to three moves', () => {
    for (const [fen, moves] of [
        ['6k1/5ppp/8/8/8/8/8/K3R3 w - - 0 1', 1],
        ['2rr3k/pp3pp1/1nnqbN1p/3pN3/2pP4/2P3Q1/PPB4P/R4RK1 w - - 0 1', 2],
        ['7k/8/8/8/8/8/R7/1R5K w - - 0 1', 2],
        ['7k/8/4K3/8/8/8/8/1Q6 w - - 0 1', 3],
    ]) {
        assert.equal(moves_to_mate(best(fen, 7).score), moves);
        assert.ok(mates_within(read_fen(fen), moves));
        assert.ok(moves === 1 || !mates_within(read_fen(fen), moves - 1));
    }
});

test('sees a checkmate that comes just as fifty quiet moves run out', () => {
    assert.equal(best('6k1/5ppp/8/8/8/8/8/K3R3 w - - 99 80', 3).name, 'Re8#');
});

// Alpha-beta pruning and nothing else, to check all the other ways in which the real search skips work
function plain_score(position, depth, alpha = -Infinity, beta = Infinity, is_root = true) {
    if (!is_root && depth >= 0 && position.in_check()) {
        depth++; // Looking further after a check is part of the tree, not a way to skip work
    }
    let best = depth <= 0 ? evaluate(position) : -Infinity;
    for (const move of position.get_moves(depth <= 0)) {
        if (best >= beta) {
            break;
        }
        if (position.play(move)) {
            best = Math.max(best, -plain_score(position, depth - 1, -beta, -Math.max(alpha, best), false));
            position.undo();
        }
    }
    return best;
}

test('the ways to skip work do not change the score', () => {
    for (const fen of [
        'rn1q1bnr/4pk2/1ppp2pp/p4N2/2bPPP2/P5P1/1PPKQ2P/RNB2B1R w - - 0 1',
        'r3k2r/pp3ppp/2p2n2/3p4/3P4/2N2P2/PPP3PP/R3K2R w KQkq - 0 1',
    ]) {
        assert.equal(best(fen, 2).score, plain_score(read_fen(fen), 2));
    }
});

test('wins pieces and does not take protected ones', () => {
    assert.equal(best('k7/8/8/3q4/8/8/8/K2R4 w - - 0 1', 3).name, 'Rxd5');
    assert.equal(best('4k3/8/2n5/8/3N4/8/8/4K3 w - - 0 1', 3).name, 'Nxc6');
    assert.notEqual(best('4k3/2p5/3p4/8/8/8/3Q4/3K4 w - - 0 1', 3).name, 'Qxd6');
});

test('takes a draw when it is losing', () => {
    // Without the queen, neither side can win
    assert.deepEqual(best('7k/8/8/8/3N4/8/4q3/K7 w - - 0 1', 4), {name: 'Nxe2', score: 0});
});

test('does not go round in circles when it is winning', () => {
    const position = read_fen('4k3/8/8/8/8/8/8/Q3K3 w - - 0 1');
    for (const name of ['Qb1', 'Kd7', 'Qa1', 'Ke8']) { // Back where it started
        position.play(position.legal_moves().find(move => move_name(position, move) === name));
    }
    const {move, score} = find_best_moves(position, {depth: 4}).moves[0];
    assert.ok(score > 500);
    assert.notEqual(move_name(position, move), 'Qb1');
});

test('can finish off a lone king', () => {
    for (const fen of ['8/8/8/4k3/8/8/8/Q3K3 w - - 0 1', '8/8/8/4k3/8/8/8/R3K3 w - - 0 1']) {
        const position = read_fen(fen);
        while (!position.get_result()) {
            position.play(find_best_moves(position, {depth: 6}).moves[0].move);
        }
        assert.equal(position.get_result().how, 'checkmate', write_fen(position));
    }
});

test('running out of time leaves the position as it was, with a legal move', () => {
    const position = read_fen(START);
    const {moves} = find_best_moves(position, {milliseconds: 30});
    assert.ok(position.legal_moves().includes(moves[0].move));
    assert.equal(write_fen(position), START);
    assert.equal(position.past.length, 0);
});

test('varies its moves, but only between good ones', () => {
    const names = new Set();
    for (let i = 0; i < 10; i++) {
        const choice = choose_move(read_fen(START), 'medium', true, () => i / 10);
        names.add(choice.name);
        assert.ok(choice.options.some(option => option.is_chosen && option.name === choice.name));
    }
    assert.ok(names.size >= 3, [...names].join());

    const {moves} = find_best_moves(read_fen(START), {depth: 3, margin: LEVELS.medium.margin});
    assert.ok(moves.every(({score}) => moves[0].score - score <= LEVELS.medium.margin));
    // Here only one move is any good, whatever the dice say
    for (const dice of [0, 0.5, 0.999]) {
        assert.equal(choose_move(read_fen('k7/8/8/3q4/8/8/8/K2R4 w - - 0 1'), 'medium', true, () => dice).name, 'Rxd5');
    }
});

test('always gives the best move as advice', () => {
    const first = choose_move(read_fen(START), 'medium', false).name;
    assert.equal(choose_move(read_fen(START), 'medium', false).name, first);
});

test('says why', () => {
    const reason = (fen, level = 'medium') => choose_move(read_fen(fen), level, false).reason;
    assert.match(reason('k7/8/8/3q4/8/8/8/K2R4 w - - 0 1'), /^Rook to d5: takes an undefended queen and gives check|^Rook to d5: takes an undefended queen/);
    assert.match(reason('6k1/5ppp/8/8/8/8/8/K3R3 w - - 0 1'), /^Rook to e8: checkmate!$/);
    assert.match(reason('7k/8/8/8/8/8/8/K5r1 w - - 0 1'), /gets out of check/);
    assert.match(reason('8/8/8/8/8/5k2/6p1/6K1 w - - 0 1'), /only legal move/);
});

test('there is no move when the game is over', () => {
    assert.equal(choose_move(read_fen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), 'easy', true), null);
});
