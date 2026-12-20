from __future__ import annotations

from session_secret import load_session_secret

from flask import Flask
from flask_cors import CORS

from auth_api import auth_api
from config_api import config_api
from database_api_engine import engine_api
from database_api_overview import overview_api
from remoteit_api import remoteit_api
from tracking_api import tracking_api


app = Flask(__name__)
app.json.sort_keys = False
app.config["SECRET_KEY"] = load_session_secret()
CORS(app, allow_headers=["Content-Type", "Authorization"])

app.register_blueprint(auth_api)
app.register_blueprint(config_api)
app.register_blueprint(overview_api)
app.register_blueprint(engine_api)
app.register_blueprint(tracking_api)
app.register_blueprint(remoteit_api)


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8001, debug=True)
