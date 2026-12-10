import json
import math
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import urlparse


ROOT = Path(__file__).resolve().parent
WEB_ROOT = ROOT / "static"
DATABASE_PATH = ROOT / "data" / "triangles.db"
MAX_COORDINATE = 1_000_000_000_000
MAX_REQUEST_SIZE = 4096


class TriangleStore:
    def __init__(self, path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as connection:
            connection.execute(
                """
                CREATE TABLE IF NOT EXISTS calculations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    ax REAL NOT NULL,
                    ay REAL NOT NULL,
                    bx REAL NOT NULL,
                    by REAL NOT NULL,
                    cx REAL NOT NULL,
                    cy REAL NOT NULL,
                    area REAL NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )

    @contextmanager
    def connect(self):
        connection = sqlite3.connect(self.path)
        connection.row_factory = sqlite3.Row
        try:
            yield connection
            connection.commit()
        except Exception:
            connection.rollback()
            raise
        finally:
            connection.close()

    def list_calculations(self):
        with self.connect() as connection:
            rows = connection.execute(
                """
                SELECT id, ax, ay, bx, by, cx, cy, area, created_at
                FROM calculations
                ORDER BY id DESC
                """
            ).fetchall()
        return [dict(row) for row in rows]

    def save_calculation(self, coordinates, area):
        values = (
            coordinates["a"]["x"],
            coordinates["a"]["y"],
            coordinates["b"]["x"],
            coordinates["b"]["y"],
            coordinates["c"]["x"],
            coordinates["c"]["y"],
            area,
            datetime.now(timezone.utc).isoformat(),
        )
        with self.connect() as connection:
            cursor = connection.execute(
                """
                INSERT INTO calculations
                    (ax, ay, bx, by, cx, cy, area, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                values,
            )
            calculation = connection.execute(
                """
                SELECT id, ax, ay, bx, by, cx, cy, area, created_at
                FROM calculations
                WHERE id = ?
                """,
                (cursor.lastrowid,),
            ).fetchone()
        return dict(calculation)

    def clear_calculations(self):
        with self.connect() as connection:
            connection.execute("DELETE FROM calculations")


def validate_coordinates(payload):
    if not isinstance(payload, dict):
        raise ValueError("Enter coordinates for all three points.")

    coordinates = {}
    for point in ("a", "b", "c"):
        value = payload.get(point)
        if not isinstance(value, dict):
            raise ValueError("Enter coordinates for all three points.")

        coordinates[point] = {}
        for axis in ("x", "y"):
            number = value.get(axis)
            if isinstance(number, bool) or not isinstance(number, (int, float)):
                raise ValueError("Enter a number for every coordinate.")
            number = float(number)
            if not math.isfinite(number):
                raise ValueError("Coordinates must be finite numbers.")
            if abs(number) > MAX_COORDINATE:
                raise ValueError("Coordinates must be between -1,000,000,000,000 and 1,000,000,000,000.")
            coordinates[point][axis] = number

    return coordinates


def calculate_area(coordinates):
    ax, ay = coordinates["a"]["x"], coordinates["a"]["y"]
    bx, by = coordinates["b"]["x"], coordinates["b"]["y"]
    cx, cy = coordinates["c"]["x"], coordinates["c"]["y"]
    area = abs(ax * (by - cy) + bx * (cy - ay) + cx * (ay - by)) / 2
    if not math.isfinite(area):
        raise ValueError("These coordinates are too large to calculate safely.")
    return area


class TriangleRequestHandler(BaseHTTPRequestHandler):
    def send_json(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json(self):
        try:
            content_length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            raise ValueError("Invalid request size.")
        if content_length <= 0 or content_length > MAX_REQUEST_SIZE:
            raise ValueError("The request must contain a small JSON body.")
        try:
            return json.loads(self.rfile.read(content_length))
        except (json.JSONDecodeError, UnicodeDecodeError):
            raise ValueError("The request body must be valid JSON.")

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/calculations":
            self.send_json(200, {"calculations": self.server.store.list_calculations()})
            return
        self.serve_static(path)

    def do_POST(self):
        if urlparse(self.path).path != "/api/calculations":
            self.send_json(404, {"error": "Not found."})
            return
        try:
            coordinates = validate_coordinates(self.read_json())
            area = calculate_area(coordinates)
            calculation = self.server.store.save_calculation(coordinates, area)
        except ValueError as error:
            self.send_json(400, {"error": str(error)})
            return
        self.send_json(201, {"calculation": calculation})

    def do_DELETE(self):
        if urlparse(self.path).path != "/api/calculations":
            self.send_json(404, {"error": "Not found."})
            return
        self.server.store.clear_calculations()
        self.send_json(200, {"message": "Calculation history cleared."})

    def serve_static(self, path):
        relative_path = "index.html" if path == "/" else path.lstrip("/")
        requested_path = (WEB_ROOT / relative_path).resolve()
        if not requested_path.is_relative_to(WEB_ROOT.resolve()) or not requested_path.is_file():
            self.send_error(404)
            return

        content_type = {
            ".css": "text/css; charset=utf-8",
            ".html": "text/html; charset=utf-8",
            ".js": "text/javascript; charset=utf-8",
            ".svg": "image/svg+xml",
        }.get(requested_path.suffix, "application/octet-stream")
        body = requested_path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format_string, *args):
        print("%s - %s" % (self.address_string(), format_string % args))


class TriangleHTTPServer(HTTPServer):
    def __init__(self, server_address, store):
        super().__init__(server_address, TriangleRequestHandler)
        self.store = store


def main():
    store = TriangleStore(DATABASE_PATH)
    server = TriangleHTTPServer(("127.0.0.1", 8000), store)
    print("Triangle area calculator is running at http://127.0.0.1:8000")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
