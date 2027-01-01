"""Starts the website: a menu page, plus one section for each game."""

import mimetypes

from flask import Flask, render_template

from games import COMING_SOON, GAMES


def create_app():
    """Build the site. Each game is served under its own address, such as /minesweeper/."""
    # On some Windows computers, Python sends .js files as plain text, which browsers refuse to run
    mimetypes.add_type("text/javascript", ".js")

    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = 64 * 1024  # Bytes. The largest saved board is far smaller.

    for game in GAMES:
        app.register_blueprint(game.blueprint, url_prefix=f"/{game.slug}")

    @app.route("/")
    def menu():
        return render_template("menu.html", games=GAMES, coming_soon=COMING_SOON)

    return app


# Vercel, which hosts the site, looks for a variable with this name
app = create_app()

if __name__ == "__main__":
    app.run()
