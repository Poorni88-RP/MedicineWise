import json
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from server import create_server


class MedicineServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp_dir = tempfile.TemporaryDirectory()
        database_path = Path(cls.temp_dir.name) / "server-test.db"
        cls.httpd = create_server("127.0.0.1", 0, database_path)
        cls.server_thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.server_thread.start()
        cls.base_url = f"http://127.0.0.1:{cls.httpd.server_port}"

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        cls.server_thread.join()
        cls.temp_dir.cleanup()

    def request(self, path, method="GET", payload=None, raw_body=None):
        body = raw_body
        headers = {}
        if payload is not None:
            body = json.dumps(payload).encode("utf-8")
            headers["Content-Type"] = "application/json"
        request = Request(self.base_url + path, data=body, headers=headers, method=method)
        try:
            with urlopen(request) as response:
                content_type = response.headers.get("Content-Type", "")
                response_body = response.read()
                if content_type.startswith("application/json"):
                    return response.status, json.loads(response_body)
                return response.status, response_body.decode("utf-8")
        except HTTPError as error:
            return error.code, json.loads(error.read())

    def test_frontend_and_health_endpoint_are_served(self):
        status, page = self.request("/")
        self.assertEqual(status, 200)
        self.assertIn("MedicineWise", page)
        self.assertIn("Medicine Safety Coach", page)
        self.assertEqual(self.request("/static/styles.css")[0], 200)
        self.assertEqual(self.request("/static/app.js")[0], 200)
        self.assertEqual(self.request("/api/health")[1]["storage"], "local SQLite")

    def test_create_list_and_delete_medicine(self):
        status, created = self.request(
            "/api/medicines",
            "POST",
            {"name": "Vitamin D", "expiry_month": "2030-06"},
        )
        self.assertEqual(status, 201)
        medicine_id = created["medicine"]["id"]

        status, inventory = self.request("/api/medicines")
        self.assertEqual(status, 200)
        self.assertEqual(inventory["summary"]["in_date"], 1)
        self.assertEqual(inventory["medicines"][0]["name"], "Vitamin D")

        status, deleted = self.request(f"/api/medicines/{medicine_id}", "DELETE")
        self.assertEqual(status, 200)
        self.assertEqual(deleted["status"], "deleted")
        self.assertEqual(self.request("/api/medicines")[1]["medicines"], [])

    def test_update_medicine_and_interactive_coach(self):
        status, created = self.request(
            "/api/medicines",
            "POST",
            {
                "name": "Medicine A",
                "expiry_month": "2030-06",
                "opened_discard_date": "2030-05-10",
            },
        )
        medicine_id = created["medicine"]["id"]
        updated_status, updated = self.request(
            f"/api/medicines/{medicine_id}",
            "PUT",
            {
                "name": "Medicine B",
                "expiry_month": "2030-07",
                "opened_discard_date": None,
            },
        )
        coach_status, answer = self.request(
            "/api/coach",
            "POST",
            {"question": "How do I dispose of unused medicine?"},
        )

        self.assertEqual(status, 201)
        self.assertEqual(updated_status, 200)
        self.assertEqual(updated["status"], "updated")
        self.assertEqual(self.request("/api/medicines")[1]["medicines"][0]["name"], "Medicine B")
        self.assertEqual(coach_status, 200)
        self.assertEqual(answer["topic"], "disposal")
        self.assertIn("local official guidance", answer["answer"])
        for field in ("detected", "why", "decision_basis", "recommendation", "learning"):
            self.assertTrue(answer[field])

    def test_api_rejects_invalid_data_and_unknown_delete(self):
        invalid_month = self.request(
            "/api/medicines",
            "POST",
            {"name": "Medicine", "expiry_month": "2026-15"},
        )
        missing_name = self.request(
            "/api/medicines",
            "POST",
            {"name": "", "expiry_month": "2026-06"},
        )
        bad_json = self.request("/api/medicines", "POST", raw_body=b"{")
        unknown = self.request("/api/medicines/999", "DELETE")
        long_question = self.request(
            "/api/coach",
            "POST",
            {"question": "x" * 501},
        )

        self.assertEqual(invalid_month[0], 400)
        self.assertEqual(missing_name[0], 400)
        self.assertEqual(bad_json[0], 400)
        self.assertEqual(unknown[0], 404)
        self.assertEqual(long_question[0], 400)


if __name__ == "__main__":
    unittest.main()
