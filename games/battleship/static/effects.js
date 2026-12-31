// Splashes, explosions and sinking ships. They are only for show: the game never waits for one
// to end, and there are none for players who ask their device for less motion.

const less_motion = matchMedia('(prefers-reduced-motion: reduce)');

// Adds an element for one effect on a tile, plays it once and removes it
function play_effect(board, [row, column], class_name, frames, options) {
    const effect = document.createElement('span');
    effect.className = `effect ${class_name}`;
    effect.setAttribute('aria-hidden', 'true');
    put_on_grid(effect, row, column);
    board.element.append(effect);
    effect.animate(frames, {easing: 'ease-out', fill: 'both', ...options}).onfinish = () => effect.remove();
}

// Throws small pieces outwards from a tile: drops of water, or bits of ship
function throw_pieces(board, tile, class_name, count, distance, delay = 0) {
    for (let i = 0; i < count; i++) {
        const angle = 2 * Math.PI * (i + Math.random()) / count;
        const x = Math.cos(angle) * distance;
        const y = Math.sin(angle) * distance;
        play_effect(board, tile, class_name, [
            {transform: 'translate(0, 0) scale(1)', opacity: 1},
            {transform: `translate(${x}px, ${y - 8}px) scale(0.9)`, opacity: 1, offset: 0.6},
            {transform: `translate(${x * 1.2}px, ${y + 4}px) scale(0.2)`, opacity: 0},
        ], {duration: 500 + 250 * Math.random(), delay: delay});
    }
}

function splash(board, tile) {
    for (const delay of [0, 160]) {
        play_effect(board, tile, 'ring', [
            {transform: 'scale(0.2)', opacity: 1},
            {transform: 'scale(1.7)', opacity: 0},
        ], {duration: 650, delay: delay});
    }
    throw_pieces(board, tile, 'drop', 7, 24);
}

function explode(board, tile, delay = 0) {
    play_effect(board, tile, 'boom', [
        {transform: 'scale(0.2) rotate(-25deg)', opacity: 1},
        {transform: 'scale(2) rotate(5deg)', opacity: 1, offset: 0.35},
        {transform: 'scale(1.6) rotate(12deg)', opacity: 0},
    ], {duration: 650, delay: delay});
    throw_pieces(board, tile, 'piece', 8, 38, delay);
}

function shake(element, distance = 4) {
    if (less_motion.matches) {
        return;
    }
    const steps = [0, -1, 1, -0.7, 0.7, -0.3, 0];
    element.animate(steps.map(step => ({translate: `${step * distance}px`})), {duration: 320});
}

// Words over a board, such as "Cruiser sunk!"
function show_banner(board, text, delay = 0) {
    if (less_motion.matches) {
        return;
    }
    const banner = document.createElement('span');
    banner.className = 'banner';
    banner.textContent = text;
    banner.setAttribute('aria-hidden', 'true'); // The same news is in the panel
    board.element.append(banner);
    banner.animate([
        {transform: 'rotate(-4deg) scale(0.4)', opacity: 0},
        {transform: 'rotate(-4deg) scale(1.1)', opacity: 1, offset: 0.12},
        {transform: 'rotate(-4deg) scale(1)', opacity: 1, offset: 0.18},
        {transform: 'rotate(-4deg) scale(1)', opacity: 1, offset: 0.85},
        {transform: 'rotate(-4deg) scale(1)', opacity: 0},
    ], {duration: 1700, delay: delay, fill: 'both'}).onfinish = () => banner.remove();
}

function clear_effects() {
    document.querySelectorAll('.effect, .banner').forEach(element => element.remove());
}

// Shows what the newest shot did, once the board is drawn. The ship is given if the shot sank it.
function show_shot(board, tile, was_hit, sunk_ship) {
    if (less_motion.matches) {
        return;
    }
    if (!was_hit) {
        splash(board, tile);
        return;
    }
    shake(board.element, sunk_ship ? 7 : 4);
    explode(board, tile);
    if (sunk_ship) {
        sunk_ship.tiles.forEach((ship_tile, i) => explode(board, ship_tile, 120 + 90 * i));
        show_banner(board, `${sunk_ship.name} sunk!`, 250);
    }
}
