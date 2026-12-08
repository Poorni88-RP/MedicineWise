import argparse
import json
import re
import sqlite3
from functools import partial
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Dict
from urllib.parse import urlparse

from medicine_store import MedicineStore
from safety_guide import answer_safety_question


ROOT = Path(__file__).resolve().parent
DATABASE_PATH = ROOT / "medicine_tracker.db"
STATIC_DIR = ROOT / "static"
MAX_REQUEST_BYTES = 16_384
MEDICINE_ID_PATH = re.compile(r"^/api/medicines/([1-9]\d*)$")
STATIC_FILES = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/static/styles.css": ("styles.css", "text/css; charset=utf-8"),
    "/static/app.js": ("app.js", "text/javascript; charset=utf-8"),
}


class RequestTooLarge(ValueError):
    pass


def send_json(handler: BaseHTTPRequestHandler, status: int, payload: Dict) -> None:
    body = json.dumps(payload).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Content-Length", str(len(body)))
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("X-Content-Type-Options", "nosniff")
    handler.end_headers()
    handler.wfile.write(body)


def read_json(handler: BaseHTTPRequestHandler) -> Dict:
    try:
        content_length = int(handler.headers.get("Content-Length", "0"))
        if content_length < 0:
            raise ValueError
        if content_length > MAX_REQUEST_BYTES:
            raise RequestTooLarge
        if content_length == 0:
            return {}
        payload = json.loads(handler.rfile.read(content_length).decode("utf-8"))
    except RequestTooLarge:
        raise
    except (UnicodeDecodeError, json.JSONDecodeError, ValueError):
        raise ValueError("Request body must be valid JSON") from None

    if not isinstance(payload, dict):
        raise ValueError("Request body must be a JSON object")
    return payload


class MedicineHandler(BaseHTTPRequestHandler):
    def __init__(self, request, client_address, server, store: MedicineStore):
        self.store = store
        super().__init__(request, client_address, server)

    def do_GET(self) -> None:
        path = urlparse(self.path).path
        if path == "/api/health":
            send_json(self, 200, {"status": "ok", "storage": "local SQLite"})
            return

        if path == "/api/medicines":
            try:
                send_json(self, 200, self.store.list_medicines())
            except sqlite3.Error as error:
                self.log_error("Could not read the medicine database: %s", error)
                send_json(self, 500, {"error": "Could not read local medicine data"})
            return

        static_file = STATIC_FILES.get(path)
        if static_file:
            file_name, content_type = static_file
            try:
                body = (STATIC_DIR / file_name).read_bytes()
            except OSError as error:
                self.log_error("Could not load frontend asset %s: %s", file_name, error)
                send_json(self, 500, {"error": "A frontend file could not be loaded"})
                return

            self.send_response(200)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(body)
            return

        send_json(self, 404, {"error": "Not found"})

    def do_POST(self) -> None:
        path = urlparse(self.path).path
        if path not in ("/api/medicines", "/api/coach"):
            send_json(self, 404, {"error": "Not found"})
            return

        try:
            payload = read_json(self)
        except RequestTooLarge:
            send_json(self, 413, {"error": "Request body is too large"})
            return
        except ValueError as error:
            send_json(self, 400, {"error": str(error)})
            return

        if path == "/api/coach":
            try:
                answer = answer_safety_question(payload.get("question"))
            except ValueError as error:
                send_json(self, 400, {"error": str(error)})
                return
            send_json(self, 200, answer)
            return

        name = payload.get("name")
        expiry_month = payload.get("expiry_month")
        if name is None or expiry_month is None:
            send_json(self, 400, {"error": "Medicine name and expiry month are required"})
            return

        try:
            medicine = self.store.add_medicine(
                name,
                expiry_month,
                payload.get("opened_discard_date"),
            )
        except ValueError as error:
            send_json(self, 400, {"error": str(error)})
            return
        except sqlite3.Error as error:
            self.log_error("Could not save medicine: %s", error)
            send_json(self, 500, {"error": "Could not save medicine to local storage"})
            return

        send_json(self, 201, {"medicine": medicine})

    def do_PUT(self) -> None:
        match = MEDICINE_ID_PATH.fullmatch(urlparse(self.path).path)
        if not match:
            send_json(self, 404, {"error": "Medicine not found"})
            return

        try:
            payload = read_json(self)
        except RequestTooLarge:
            send_json(self, 413, {"error": "Request body is too large"})
            return
        except ValueError as error:
            send_json(self, 400, {"error": str(error)})
            return

        name = payload.get("name")
        expiry_month = payload.get("expiry_month")
        if name is None or expiry_month is None:
            send_json(self, 400, {"error": "Medicine name and expiry month are required"})
            return

        try:
            updated = self.store.update_medicine(
                int(match.group(1)),
                name,
                expiry_month,
                payload.get("opened_discard_date"),
            )
        except ValueError as error:
            send_json(self, 400, {"error": str(error)})
            return
        except sqlite3.Error as error:
            self.log_error("Could not update medicine: %s", error)
            send_json(self, 500, {"error": "Could not update local medicine data"})
            return

        if not updated:
            send_json(self, 404, {"error": "Medicine not found"})
            return
        send_json(self, 200, {"status": "updated"})

    def do_DELETE(self) -> None:
        match = MEDICINE_ID_PATH.fullmatch(urlparse(self.path).path)
        if not match:
            send_json(self, 404, {"error": "Medicine not found"})
            return

        medicine_id = int(match.group(1))
        try:
            deleted = self.store.delete_medicine(medicine_id)
        except sqlite3.Error as error:
            self.log_error("Could not delete medicine: %s", error)
            send_json(self, 500, {"error": "Could not update local medicine data"})
            return

        if not deleted:
            send_json(self, 404, {"error": "Medicine not found"})
            return
        send_json(self, 200, {"status": "deleted", "id": medicine_id})


def create_server(host: str = "127.0.0.1", port: int = 8000, database_path: Path = DATABASE_PATH):
    store = MedicineStore(database_path)
    handler = partial(MedicineHandler, store=store)
    server = ThreadingHTTPServer((host, port), handler)
    server.daemon_threads = True
    return server


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Run the local Medicine Expiry and Safety Awareness app"
    )
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()

    server = create_server(args.host, args.port)
    print(f"Medicine Expiry & Safety Tracker running at http://{args.host}:{args.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping the medicine tracker.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
