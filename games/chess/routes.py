"""The web pages of chess. Everything else happens in the browser, in static/."""

from flask import Blueprint, render_template

blueprint = Blueprint("chess", __name__, template_folder="templates", static_folder="static")


@blueprint.route("/")
def page():
    return render_template("chess/page.html")


@blueprint.route("/helper")
def helper():
    return render_template("chess/helper.html")
