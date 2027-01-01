// Runs the computer player beside the page, so that the board doesn't freeze while it thinks.

import {choose_move} from './player.js';
import {read_fen} from './notation.js';

onmessage = ({data: {id, start, moves, level, vary}}) => {
    try {
        // Repeating the whole game lets the AI see which positions came up before
        const position = read_fen(start);
        moves.forEach(move => position.play(move));
        postMessage({id, choice: choose_move(position, level, vary)});
    } catch (error) {
        postMessage({id, error: String(error)});
    }
};
