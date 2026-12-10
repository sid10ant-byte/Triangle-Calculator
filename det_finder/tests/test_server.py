import json
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from server import TriangleHTTPServer, TriangleStore, calculate_area


class TriangleAreaTests(unittest.TestCase):
    def test_area_matches_the_document_example(self):
        coordinates = {
            "a": {"x": 2, "y": 3},
            "b": {"x": 8, "y": 3},
            "c": {"x": 5, "y": 7},
        }
        self.assertEqual(calculate_area(coordinates), 12)

    def test_area_is_independent_of_point_order(self):
        coordinates = {
            "a": {"x": 2, "y": 3},
            "b": {"x": 8, "y": 3},
            "c": {"x": 5, "y": 7},
        }
        reversed_coordinates = {"a": coordinates["c"], "b": coordinates["b"], "c": coordinates["a"]}
        self.assertEqual(calculate_area(coordinates), calculate_area(reversed_coordinates))

    def test_collinear_points_have_zero_area(self):
        coordinates = {
            "a": {"x": 0, "y": 0},
            "b": {"x": 1, "y": 1},
            "c": {"x": 2, "y": 2},
        }
        self.assertEqual(calculate_area(coordinates), 0)


class TriangleApiTests(unittest.TestCase):
    def setUp(self):
        self.temp_directory = tempfile.TemporaryDirectory()
        self.store = TriangleStore(Path(self.temp_directory.name) / "test.sqlite")
        self.server = TriangleHTTPServer(("127.0.0.1", 0), self.store)
        self.thread = threading.Thread(target=self.server.serve_forever)
        self.thread.start()
        self.base_url = "http://127.0.0.1:%s" % self.server.server_port

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()
        self.temp_directory.cleanup()

    def request(self, path, method="GET", body=None):
        data = None if body is None else json.dumps(body).encode("utf-8")
        request = Request(
            self.base_url + path,
            data=data,
            method=method,
            headers={"Content-Type": "application/json"},
        )
        try:
            response = urlopen(request)
        except HTTPError as error:
            response = error
        with response:
            return response.status, json.loads(response.read())

    def test_calculates_persists_lists_and_clears(self):
        coordinates = {
            "a": {"x": 2, "y": 3},
            "b": {"x": 8, "y": 3},
            "c": {"x": 5, "y": 7},
        }
        status, created = self.request("/api/calculations", "POST", coordinates)
        self.assertEqual(status, 201)
        self.assertEqual(created["calculation"]["area"], 12)

        status, history = self.request("/api/calculations")
        self.assertEqual(status, 200)
        self.assertEqual(len(history["calculations"]), 1)

        status, cleared = self.request("/api/calculations", "DELETE")
        self.assertEqual(status, 200)
        self.assertEqual(cleared["message"], "Calculation history cleared.")

        _, history = self.request("/api/calculations")
        self.assertEqual(history["calculations"], [])

    def test_invalid_coordinates_return_a_clear_client_error(self):
        status, response = self.request(
            "/api/calculations",
            "POST",
            {"a": {"x": "not a number", "y": 3}},
        )
        self.assertEqual(status, 400)
        self.assertIn("number", response["error"])

    def test_serves_frontend_and_assets(self):
        with urlopen(self.base_url + "/") as response:
            page = response.read().decode("utf-8")
            self.assertEqual(response.status, 200)
            self.assertIn("Measure the land", page)
            self.assertIn("/app.js", page)

        with urlopen(self.base_url + "/app.js") as response:
            self.assertEqual(response.status, 200)
            self.assertIn("drawTriangle", response.read().decode("utf-8"))


if __name__ == "__main__":
    unittest.main()
