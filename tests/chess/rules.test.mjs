// Run with: node --test "tests/chess/*.test.mjs"

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {BLACK, WHITE, make_move, square_at} from '../../games/chess/static/rules.js';
import {START, find_problem, move_name, read_fen, write_fen} from '../../games/chess/static/notation.js';

// How many games of this many moves there are. The right numbers are well known among people who
// write chess programs (chessprogramming.org/Perft_Results), and any mistake in the rules changes them.
function count_games(position, length) {
    let count = 0;
    for (const move of position.get_moves()) {
        if (position.play(move)) {
            count += length > 1 ? count_games(position, length - 1) : 1;
            position.undo();
        }
    }
    return count;
}

const KNOWN_COUNTS = [
    [START, 4, 197281],
    ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862],
    ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 4, 43238],
    ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3, 9467],
    ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62379],
];
for (const [fen, length, count] of KNOWN_COUNTS) {
    test(`counts ${count} games of ${length} moves from ${fen}`, () => {
        const position = read_fen(fen);
        const key = position.key;
        assert.equal(count_games(position, length), count);
        assert.equal(position.key, key); // Everything was undone
        assert.equal(write_fen(position).split(' ', 4).join(' '), fen.split(' ', 4).join(' '));
    });
}

const play = (position, ...names) => names.forEach(name => {
    const move = position.legal_moves().find(legal => move_name(position, legal) === name);
    assert.ok(move, `${name} is not a legal move`);
    position.play(move);
});

test('the fingerprint after a move is the same as that of the position set up by hand', () => {
    const position = read_fen(START);
    play(position, 'e4', 'a6', 'e5', 'd5', 'exd6', 'Nc6', 'Nf3', 'Bg4', 'Be2', 'Qxd6', 'O-O', 'O-O-O');
    assert.equal(read_fen(write_fen(position)).key, position.key);
});

test('names say which piece moves only when needed', () => {
    const name = (fen, from, to, promotion) => move_name(read_fen(fen), make_move(square_at(from), square_at(to), promotion));
    assert.equal(name('k7/8/8/8/8/8/K7/R6R w - -', 'a1', 'd1'), 'Rad1');
    assert.equal(name('k7/8/8/R7/8/8/7K/R7 w - -', 'a1', 'a3'), 'R1a3+');
    assert.equal(name('7k/8/8/8/Q6Q/8/8/K6Q w - -', 'h4', 'e1'), 'Q4e1+');
    assert.equal(name('k7/4P3/8/8/8/8/8/K7 w - -', 'e7', 'e8', 5), 'e8=Q+');
    assert.equal(name('7k/5Q2/6K1/8/8/8/8/8 w - -', 'f7', 'g7'), 'Qg7#');
});

test('games end as the rules say', () => {
    const result = (fen, ...moves) => {
        const position = read_fen(fen);
        play(position, ...moves);
        return position.get_result();
    };
    assert.equal(result(START), null);
    assert.equal(result(START, 'f3', 'e5', 'g4', 'Qh4#').winner, BLACK);
    assert.match(result('7k/5Q2/8/6K1/8/8/8/8 w - -', 'Kg6').how, /stalemate/);
    assert.match(result('8/8/8/4k3/8/8/4p3/4K1N1 w - -', 'Nxe2').how, /too few/);
    assert.match(result('7k/8/8/8/8/8/8/K6R w - - 99 80', 'Rh2+').how, /fifty/);
    assert.equal(result('6k1/5ppp/8/8/8/8/8/K3R3 w - - 99 80', 'Re8#').winner, WHITE); // Checkmate comes first
    const shuffle = ['Nf3', 'Nf6', 'Ng1', 'Ng8'];
    assert.equal(result(START, ...shuffle), null);
    assert.match(result(START, ...shuffle, ...shuffle).how, /three times/);
});

test('text that is not a position is refused', () => {
    for (const text of ['', 'hello', '8/8/8/8 w - -', '9/8/8/8/8/8/8/8 w - -', START.replace(' w ', ' x ')]) {
        assert.throws(() => read_fen(text), /isn't a chess position/);
    }
});

test('positions that cannot happen are explained', () => {
    assert.equal(find_problem(read_fen(START)), null);
    assert.match(find_problem(read_fen('8/8/8/8/8/8/8/K7 w - -')), /Black needs exactly one king/);
    assert.match(find_problem(read_fen('k7/8/8/8/8/8/8/K6P w - -')), /first or last row/);
    assert.match(find_problem(read_fen('k7/8/8/8/8/8/8/R6K w - -')), /Black is in check/);
    assert.match(find_problem(read_fen('kq6/pppppppp/p7/8/8/8/8/7K w - -')), /too many pawns/);
});

test('castling and en passant are dropped when the pieces do not fit', () => {
    assert.equal(write_fen(read_fen('4k3/8/8/8/8/8/8/4K2R w KQkq e6 0 1')), '4k3/8/8/8/8/8/8/4K2R w K - 0 1');
});
