from flask import Flask

try:
    from flask_cors import CORS
except Exception:  # pragma: no cover
    CORS = None

from database.db import init_db
from routes.api import api


def create_app() -> Flask:
    app = Flask(__name__)
    if CORS:
        CORS(app)
    init_db()
    app.register_blueprint(api, url_prefix="/api")
    return app


app = create_app()


if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=5001,
        debug=False,
        use_reloader=False,
    )