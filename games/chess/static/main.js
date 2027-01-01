// The game page: you against the AI, or the AI against itself.

import {BLACK, EMPTY, KING, SQUARES, WHITE, colour_of, from_of, kind_of, other, to_of} from './rules.js';
import {START, colour_name, move_name, read_fen} from './notation.js';
import {VALUES} from './evaluate.js';
import {LEVELS} from './player.js';
import {Board, make_piece} from './board.js';
import {by_id, find_move, play_on_board, show_choice, think, view_of} from './page.js';

const STORAGE_KEY = 'chess-1'; // Change the number when the saved game changes shape
const SHORTEST_THINK = 600; // Milliseconds, so that you can follow the moves of a quick AI

let game = read_fen(START);
let moves = []; // Every move so far
let names = []; // The same moves, as in the list beside the board
let legal = []; // What the player to move can do now
let result = null; // How the game ended, or null
let you = WHITE; // Your colour
let level = 'medium';
let watching = false; // Whether the AI plays both sides
let was_watching = false; // Whether it did so at the end of the game, when there is no "you" to win or lose
let thinking = false;
let choosing = false; // Whether you are choosing what a pawn becomes
let turn_number = 0; // Goes up when the game changes, so that an answer that comes too late is dropped
let choice = null; // The AI's last choice, or the hint
let hint = 0; // The move to point out, or 0
let problem = '';

const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const capital = text => text[0].toUpperCase() + text.slice(1);
const is_your_turn = () => !watching && !thinking && !choosing && !result && game.turn === you;

const board = new Board(by_id('board'), {
    get_targets: square => {
        if (!is_your_turn()) {
            return null;
        }
        const targets = legal.filter(move => from_of(move) === square).map(to_of);
        return targets.length || colour_of(game.squares[square]) === you && game.squares[square] !== EMPTY ? targets : null;
    },
    on_move: your_move,
});

// The game is kept in this browser, so it is still here after a visit to another page
function save() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({moves, you, level, was_watching}));
    } catch {
        // Some private windows don't allow it. The game still works until the page is closed.
    }
}

// Goes on with the game that was left, if there is one and every move in it is allowed
function load() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
        if (saved) {
            set_game(saved.moves);
            you = saved.you === BLACK ? BLACK : WHITE;
            was_watching = Boolean(result && saved.was_watching);
            level = Object.hasOwn(LEVELS, saved.level) ? saved.level : level;
        }
    } catch {
        set_game([]);
    }
}

function set_game(new_moves) {
    const position = read_fen(START);
    const new_names = new_moves.map(move => {
        if (!position.get_moves().includes(move)) {
            throw new Error('Not a game');
        }
        const name = move_name(position, move);
        if (!position.play(move)) {
            throw new Error('Not a game');
        }
        return name;
    });
    turn_number++;
    thinking = false;
    game = position;
    moves = new_moves;
    names = new_names;
    after_change();
}

function after_change() {
    legal = game.legal_moves();
    result = game.get_result();
    hint = 0;
    problem = '';
    was_watching = Boolean(result) && watching;
    if (result) {
        watching = false;
    }
}

function draw() {
    board.flipped = you === BLACK;
    board.draw(view_of(game, hint));
    draw_panel();
}

function play(move, was_dragged = false) {
    turn_number++;
    names.push(move_name(game, move));
    moves.push(move);
    play_on_board(board, game, move, was_dragged);
    after_change();
    board.draw_tiles(); // Now that it is known whose turn it is
    if (result?.how === 'checkmate') {
        board.topple(game.kings[game.turn]);
    }
    save();
    draw_panel();
}

// The AI moves for whoever's turn it is, and goes on if it is the other side's turn or you are watching
async function ai_turn() {
    if (thinking || choosing || result) {
        return;
    }
    thinking = true;
    hint = 0;
    problem = '';
    draw();
    const this_turn = turn_number;
    try {
        const [answer] = await Promise.all([think(START, moves, level, true), wait(SHORTEST_THINK)]);
        if (this_turn !== turn_number) {
            return;
        }
        thinking = false;
        choice = answer;
        play(answer.move);
    } catch {
        if (this_turn === turn_number) {
            thinking = watching = false;
            problem = 'The AI stopped working. Press AI move to try again.';
            draw();
        }
        return;
    }
    if (watching || game.turn !== you) {
        ai_turn();
    }
}

async function your_move(from, to, was_dragged) {
    const this_turn = turn_number;
    choosing = true;
    const move = await find_move(legal, from, to, you);
    choosing = false;
    if (this_turn !== turn_number) {
        return;
    }
    if (!move) { // Changed your mind about a promotion
        draw();
        return;
    }
    if (hint) {
        choice = null; // It was about your move, not the AI's
    }
    play(move, was_dragged);
    ai_turn();
}

async function show_hint() {
    if (!is_your_turn()) {
        return;
    }
    thinking = true;
    draw();
    const this_turn = turn_number;
    const answer = await think(START, moves, 'hard', false).catch(() => null);
    if (this_turn !== turn_number) {
        return;
    }
    thinking = false;
    problem = answer ? '' : 'The AI stopped working. Try again.';
    if (answer) {
        choice = answer;
        hint = answer.move;
    }
    draw();
}

// Back to your last turn, which also takes back the AI's answer
function take_back() {
    const count = game.turn === you ? 2 : 1;
    watching = false;
    choice = null;
    set_game(moves.slice(0, Math.max(0, moves.length - count)));
    save();
    draw();
    if (game.turn !== you) {
        ai_turn(); // You are Black and there is nothing left to take back
    }
}

function new_game(colour) {
    you = colour;
    watching = false;
    choice = null;
    set_game([]);
    save();
    draw();
    if (you === BLACK) {
        ai_turn();
    }
}

function watch() {
    watching = !watching;
    if (thinking && game.turn === you) { // About a hint, or about the move that you now want to make
        turn_number++;
        thinking = false;
    }
    draw();
    if (watching || game.turn !== you) {
        ai_turn(); // Does nothing if the AI is already thinking about its own move
    }
}

// The pieces that one side has lost
function get_lost(colour) {
    const left = SQUARES.map(square => game.squares[square]);
    const at_start = read_fen(START).squares;
    const lost = [];
    for (let kind = 5; kind > 0; kind--) {
        const count = list => list.filter(piece => piece === (kind | colour)).length;
        for (let i = count(left); i < count(SQUARES.map(square => at_start[square])); i++) {
            lost.push(kind | colour);
        }
    }
    return lost;
}

function get_worth(colour) {
    return SQUARES.map(square => game.squares[square])
        .filter(piece => piece !== EMPTY && colour_of(piece) === colour && kind_of(piece) !== KING)
        .reduce((sum, piece) => sum + Math.round(VALUES[kind_of(piece)] / 100), 0);
}

function draw_player(element, colour) {
    const name = watching || was_watching ? 'AI' : colour === you ? 'You' : 'AI';
    element.className = ['player', !result && game.turn === colour && 'to_move', thinking && game.turn === colour && 'thinking']
        .filter(Boolean).join(' ');
    element.querySelector('.name').textContent = `${name} (${colour_name(colour)})`;
    const taken = element.querySelector('.taken_pieces');
    taken.replaceChildren(...get_lost(other(colour)).map(make_piece));
    const ahead = get_worth(colour) - get_worth(other(colour));
    if (ahead > 0) {
        const number = document.createElement('span');
        number.textContent = `+${ahead}`;
        number.title = 'How much more the pieces are worth, in pawns';
        taken.append(number);
    }
}

function get_status() {
    if (problem) {
        return problem;
    }
    if (result?.winner === null) {
        return 'A draw';
    }
    if (was_watching) {
        return `Checkmate. ${colour_name(result.winner)} wins.`;
    }
    if (result) {
        return result.winner === you ? 'Checkmate. You win!' : 'Checkmate. The AI wins.';
    }
    if (watching) {
        return 'AI against AI';
    }
    if (thinking) {
        return 'The AI is thinking…';
    }
    return game.in_check() ? 'You are in check' : 'Your turn';
}

function draw_panel() {
    by_id('status').textContent = get_status();
    by_id('ending').textContent = result?.winner === null ? capital(result.how) + '.' : '';
    draw_player(by_id('top_player'), other(you));
    draw_player(by_id('bottom_player'), you);

    by_id('watch').textContent = watching ? 'Pause' : 'AI against AI';
    by_id('hint').disabled = !is_your_turn();
    by_id('ai_move').disabled = !is_your_turn() && !problem; // After a problem, it lets the AI try again
    by_id('watch').disabled = Boolean(result);
    by_id('take_back').disabled = moves.length === 0 || watching;
    for (const button of document.querySelectorAll('[data-level]')) {
        button.setAttribute('aria-pressed', button.dataset.level === level);
    }

    show_choice(choice);
    by_id('reason_title').textContent = hint ? 'Hint' : 'Why the AI made its last move';
    if (!choice) {
        by_id('reason').textContent = 'Make a move, and the AI will say why it answers as it does.';
    }
    draw_names();
}

function draw_names() {
    const list = by_id('move_list');
    list.replaceChildren();
    const add = (text, class_name) => {
        const cell = document.createElement('span');
        cell.textContent = text;
        cell.className = class_name;
        list.append(cell);
    };
    names.forEach((name, i) => {
        if (i % 2 === 0) {
            add(`${i / 2 + 1}.`, 'number');
        }
        add(name, i === names.length - 1 ? 'newest' : '');
    });
    list.scrollTop = list.scrollHeight;
}

by_id('play_white').onclick = () => new_game(WHITE);
by_id('play_black').onclick = () => new_game(BLACK);
by_id('ai_move').onclick = ai_turn;
by_id('hint').onclick = show_hint;
by_id('watch').onclick = watch;
by_id('take_back').onclick = take_back;
for (const button of document.querySelectorAll('[data-level]')) {
    button.onclick = () => {
        level = button.dataset.level; // Counts from the AI's next move
        save();
        draw_panel();
    };
}

after_change();
load();
draw();
if (!result && game.turn !== you) {
    ai_turn();
}
