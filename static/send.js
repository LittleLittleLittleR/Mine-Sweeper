// Shared by every game.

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
