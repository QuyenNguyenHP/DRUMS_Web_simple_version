"""Remote.It device status plus shared offline reasons and notes.

Read-only towards Remote.It. Live data needs an access key on this server, in
~/.remoteit/credentials or in R3_ACCESS_KEY_ID / R3_SECRET_ACCESS_KEY. Without
one, the last saved snapshot is served and marked as not live.
"""
from __future__ import annotations

import base64
import configparser
import hashlib
import hmac
import json
import os
import tempfile
import threading
import time
from datetime import datetime, timezone
from email.utils import formatdate
from functools import wraps
from pathlib import Path
from urllib.request import Request, urlopen

from flask import Blueprint, jsonify, request

from auth_api import _build_token, _read_authenticated_user
from auth_store import authenticate_user

remoteit_api = Blueprint("remoteit", __name__)

DATA_DIR = Path(__file__).resolve().parent / "database"
SNAPSHOT_PATH = DATA_DIR / "remoteit_devices.json"
NOTES_PATH = DATA_DIR / "remoteit_notes.json"
CREDENTIALS_PATH = Path.home() / ".remoteit" / "credentials"
API_HOST = "api.remote.it"
API_PATH = "/graphql/v1"
ACCOUNT_ID = os.environ.get(
    "REMOTEIT_ACCOUNT_ID", "838E3073-4CFA-451B-858B-102B2ABED4E0"
)
POLL_SECONDS = 60
PAGE_SIZE = 500
MAX_REASON = 200
MAX_NOTE = 2000
PLATFORMS = {
    5: "Windows", 10: "Windows Server", 256: "Mac", 769: "Linux",
    1072: "Raspberry Pi", 1075: "Raspberry Pi", 1076: "Raspberry Pi",
    1077: "Raspberry Pi", 1120: "Debian Linux", 1200: "Linux ARM",
    1201: "NVIDIA Jetson", 1219: "Docker Container",
}
QUERY = """query ($account: String, $size: Int, $from: Int) {
  login { account(id: $account) {
    devices(size: $size, from: $from, sort: "name") {
      total hasMore
      items { id name online lastReported platform tags { name } }
    }
  } }
}"""
_refresh_lock = threading.Lock()
_notes_lock = threading.Lock()
_last_attempt = 0.0
_last_error = None


def _now():
    return datetime.now(timezone.utc).isoformat()


def _write_json(path, data):
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w", encoding="utf-8", dir=path.parent, delete=False
        ) as stream:
            temporary = stream.name
            json.dump(data, stream, indent=2, ensure_ascii=False)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, path)
    finally:
        if temporary and os.path.exists(temporary):
            os.unlink(temporary)


def _read_json(path, default):
    # A damaged file raises instead of being treated as empty, so that the next
    # save cannot overwrite everybody's notes.
    if not path.exists():
        return default
    return json.loads(path.read_text(encoding="utf-8"))


def load_credentials():
    key_id = os.environ.get("R3_ACCESS_KEY_ID")
    secret = os.environ.get("R3_SECRET_ACCESS_KEY")
    if not (key_id and secret) and CREDENTIALS_PATH.exists():
        parser = configparser.ConfigParser(interpolation=None)
        parser.read(CREDENTIALS_PATH, encoding="utf-8")
        profile = os.environ.get("R3_PROFILE", "default")
        for name in parser.sections():
            if name.lower() == profile.lower():
                key_id = parser[name].get("R3_ACCESS_KEY_ID")
                secret = parser[name].get("R3_SECRET_ACCESS_KEY")
    return (key_id.strip(), secret.strip()) if key_id and secret else None


def signed_headers(key_id, secret, body, date):
    content_type = "application/json"
    message = "\n".join([
        f"(request-target): post {API_PATH}",
        f"host: {API_HOST}",
        f"date: {date}",
        f"content-type: {content_type}",
        f"content-length: {len(body)}",
    ])
    signature = base64.b64encode(
        hmac.new(base64.b64decode(secret), message.encode(), hashlib.sha256).digest()
    ).decode()
    return {
        "Host": API_HOST,
        "Date": date,
        "Content-Type": content_type,
        "Content-Length": str(len(body)),
        "Authorization": (
            f'Signature keyId="{key_id}",algorithm="hmac-sha256",'
            'headers="(request-target) host date content-type content-length",'
            f'signature="{signature}"'
        ),
    }


def fetch_devices(credentials):
    devices = []
    while True:
        body = json.dumps({
            "query": QUERY,
            "variables": {
                "account": ACCOUNT_ID, "size": PAGE_SIZE, "from": len(devices)
            },
        }).encode()
        headers = signed_headers(*credentials, body, formatdate(usegmt=True))
        with urlopen(
            Request(f"https://{API_HOST}{API_PATH}", data=body, headers=headers),
            timeout=15,
        ) as response:
            payload = json.load(response)
        if payload.get("errors"):
            raise ValueError("Remote.It rejected the query")
        page = payload["data"]["login"]["account"]["devices"]
        devices.extend(page["items"])
        if not page["hasMore"] or not page["items"]:
            break
    if len(devices) != page["total"]:
        raise ValueError("Remote.It returned an incomplete device list")
    return [
        {
            "id": item["id"],
            "name": item["name"],
            "online": bool(item["online"]),
            "lastReported": item.get("lastReported"),
            "platform": PLATFORMS.get(item.get("platform"), "Unknown"),
            "tags": [tag["name"] for tag in item.get("tags") or []],
        }
        for item in devices
    ]


def current_snapshot():
    """Return (snapshot, live, message), asking Remote.It at most once a minute."""
    global _last_attempt, _last_error
    credentials = load_credentials()
    if credentials is None:
        return (
            _read_json(SNAPSHOT_PATH, {"capturedAt": None, "devices": []}),
            False,
            "Live updates are off: no Remote.It access key on the server.",
        )
    with _refresh_lock:
        if not _last_attempt or time.monotonic() - _last_attempt >= POLL_SECONDS:
            _last_attempt = time.monotonic()
            try:
                _write_json(SNAPSHOT_PATH, {
                    "capturedAt": _now(), "devices": fetch_devices(credentials)
                })
                _last_error = None
            except (OSError, ValueError, KeyError, TypeError) as error:
                # The class name only: never echo request or key details.
                _last_error = (
                    "Could not refresh from Remote.It "
                    f"({type(error).__name__}). Showing the last saved status."
                )
        return (
            _read_json(SNAPSHOT_PATH, {"capturedAt": None, "devices": []}),
            _last_error is None,
            _last_error,
        )


def require_login(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        user = _read_authenticated_user()
        if not user:
            return jsonify(error="Authentication is required."), 401
        request.authenticated_user = user
        return view(*args, **kwargs)

    return wrapped


@remoteit_api.post("/api/remoteit/login")
def remoteit_login():
    """Real sign-in for this page; demo builds answer /api/login in the browser."""
    payload = request.get_json(silent=True)
    payload = payload if isinstance(payload, dict) else {}
    user = authenticate_user(
        str(payload.get("username", "")).strip(), str(payload.get("password", ""))
    )
    if not user:
        return jsonify(error="Invalid username or password."), 401
    return jsonify(token=_build_token(user), user=user)


@remoteit_api.get("/api/remoteit/devices")
@require_login
def remoteit_devices():
    try:
        snapshot, live, message = current_snapshot()
        notes = _read_json(NOTES_PATH, {})
    except (OSError, ValueError):
        return jsonify(error="Saved Remote.It data could not be read."), 500
    return jsonify(
        capturedAt=snapshot["capturedAt"],
        live=live,
        message=message,
        devices=[
            {**device, "annotation": notes.get(device["id"])}
            for device in snapshot["devices"]
        ],
    )


@remoteit_api.put("/api/remoteit/devices/<string:device_id>/annotation")
@require_login
def remoteit_annotate(device_id):
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify(error="A JSON object is required."), 400
    reason, note = payload.get("reason", ""), payload.get("note", "")
    if not isinstance(reason, str) or not isinstance(note, str):
        return jsonify(error="Reason and note must be text."), 400
    reason, note = reason.strip(), note.strip()
    if len(reason) > MAX_REASON or len(note) > MAX_NOTE:
        return jsonify(
            error=f"Reason is limited to {MAX_REASON} and note to {MAX_NOTE} characters."
        ), 400
    try:
        with _notes_lock:
            known = _read_json(SNAPSHOT_PATH, {"devices": []})["devices"]
            if all(device["id"] != device_id for device in known):
                return jsonify(error="Device not found."), 404
            notes = _read_json(NOTES_PATH, {})
            current = notes.get(device_id)
            if payload.get("baseUpdatedAt") != (current or {}).get("updatedAt"):
                return jsonify(
                    error="Someone else changed this note. Compare, then save again.",
                    annotation=current,
                ), 409
            # Cleared notes keep their author and time, so the change is traceable.
            notes[device_id] = {
                "reason": reason,
                "note": note,
                "updatedBy": request.authenticated_user["username"],
                "updatedAt": _now(),
            }
            _write_json(NOTES_PATH, notes)
    except (OSError, ValueError):
        return jsonify(error="The note could not be saved."), 500
    return jsonify(annotation=notes[device_id])
