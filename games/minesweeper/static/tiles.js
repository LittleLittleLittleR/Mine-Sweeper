// Shared by the game page and helper mode.

// Turns the server's list of [row, column, percentage] into an object looked up by 'row column'
function read_chances(list) {
    return Object.fromEntries(list.map(([row, column, percent]) => [`${row} ${column}`, percent]));
}

// Empties the board and makes room for this many columns. Returns the element to add tiles to.
function clear_board(columns) {
    const board_div = document.getElementById('board_div');
    board_div.replaceChildren();
    board_div.parentElement.style.setProperty('--columns', columns);
    return board_div;
}

// Shows an open number. Each number has its own colour, and 0 stays blank.
function show_number(button, value) {
    button.classList.add('button_uncovered', `number_${value}`);
    button.textContent = value || '';
}

// Writes the chance of a mine on a covered tile. Only certain tiles read exactly 0 or 100.
function show_chance(button, percent) {
    button.textContent = percent;
    button.classList.add('chance');
    if (percent === '0') {
        button.classList.add('chance_safe');
    } else if (percent === '100') {
        button.classList.add('chance_mine');
    }
}

// Sends data to the server and returns its reply. Fails if the server can't be reached.
async function send(action, data) {
    const response = await fetch(action, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(15000) // Milliseconds, so a lost connection doesn't block the game
    });
    return response.json();
}
