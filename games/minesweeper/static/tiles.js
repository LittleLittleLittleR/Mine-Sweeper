// Shared by the game page and helper mode.

// Turns the server's list of [row, column, percentage] into an object looked up by 'row column'
function read_chances(list) {
    return Object.fromEntries(list.map(([row, column, percent]) => [`${row} ${column}`, percent]));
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

// Sends data to the server and returns its reply
async function send(action, data) {
    const response = await fetch(action, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(data)
    });
    return response.json();
}
