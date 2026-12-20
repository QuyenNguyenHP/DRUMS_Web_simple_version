import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from flask import Flask

import remoteit_api as api
from auth_api import _build_token

DEVICE = {"id": "90:00:01", "name": "Pi-01", "online": False,
          "lastReported": "2026-01-01T00:00:00Z", "platform": "Raspberry Pi", "tags": []}
URL = "/api/remoteit/devices/90:00:01/annotation"


class RemoteItApiTests(unittest.TestCase):
    def setUp(self):
        app = Flask(__name__)
        app.config["SECRET_KEY"] = "test"
        app.register_blueprint(api.remoteit_api)
        self.client = app.test_client()
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        (root / "devices.json").write_text(
            json.dumps({"capturedAt": "2026-01-02T00:00:00Z", "devices": [DEVICE]}))
        self.notes = root / "notes.json"
        for name, value in {
            "SNAPSHOT_PATH": root / "devices.json", "NOTES_PATH": self.notes,
            "_last_attempt": 0.0, "_last_error": None,
            "load_credentials": lambda: None,
        }.items():
            patcher = patch.object(api, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)
        with app.app_context():
            token = _build_token({"username": "alice", "role": "user"})
        self.auth = {"Authorization": f"Bearer {token}"}

    def save(self, **body):
        return self.client.put(URL, json=body, headers=self.auth)

    def read(self):
        return self.client.get("/api/remoteit/devices", headers=self.auth).get_json()

    def test_login_is_required_and_demo_tokens_are_refused(self):
        demo = {"Authorization": "Bearer demo:admin:admin"}
        self.assertEqual(self.client.get("/api/remoteit/devices").status_code, 401)
        self.assertEqual(
            self.client.get("/api/remoteit/devices", headers=demo).status_code, 401)
        self.assertEqual(self.client.put(URL, json={}, headers=demo).status_code, 401)

    def test_save_and_read_back(self):
        response = self.save(reason=" Mất điện ", note="Gọi tàu", baseUpdatedAt=None)
        self.assertEqual(response.status_code, 200)
        data = self.read()
        self.assertFalse(data["live"])
        saved = data["devices"][0]["annotation"]
        self.assertEqual((saved["reason"], saved["note"], saved["updatedBy"]),
                         ("Mất điện", "Gọi tàu", "alice"))

    def test_stale_save_is_refused(self):
        self.save(reason="first", baseUpdatedAt=None)
        response = self.save(reason="second", baseUpdatedAt=None)
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.get_json()["annotation"]["reason"], "first")

    def test_bad_input(self):
        self.assertEqual(self.save(reason="x" * 201).status_code, 400)
        self.assertEqual(self.save(reason=5).status_code, 400)
        self.assertEqual(self.client.put(
            "/api/remoteit/devices/nope/annotation", json={}, headers=self.auth).status_code, 404)

    def test_damaged_notes_are_not_overwritten(self):
        self.notes.write_text("{broken")
        self.assertEqual(self.save(reason="x").status_code, 500)
        self.assertEqual(self.notes.read_text(), "{broken")

    def test_live_refresh_and_fallback(self):
        online = [{**DEVICE, "online": True}]
        with patch.object(api, "load_credentials", lambda: ("id", "c2VjcmV0")):
            with patch.object(api, "fetch_devices", return_value=online) as fetch:
                self.read()
                data = self.read()
                self.assertTrue(data["live"] and data["devices"][0]["online"])
                self.assertEqual(fetch.call_count, 1)
            api._last_attempt = 0.0
            with patch.object(api, "fetch_devices", side_effect=OSError):
                data = self.read()
            self.assertFalse(data["live"])
            self.assertEqual(len(data["devices"]), 1)


if __name__ == "__main__":
    unittest.main()
