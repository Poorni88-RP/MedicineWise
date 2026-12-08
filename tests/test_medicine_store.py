import tempfile
import sqlite3
import unittest
from datetime import date
from pathlib import Path

from medicine_store import MedicineStore, expiry_date_for_month


class MedicineStoreTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.database_path = Path(self.temp_dir.name) / "medicines.db"
        self.store = MedicineStore(self.database_path)

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_expiry_month_uses_its_last_calendar_day(self):
        self.assertEqual(expiry_date_for_month("2028-02"), date(2028, 2, 29))
        self.assertEqual(expiry_date_for_month("2027-02"), date(2027, 2, 28))

    def test_classifies_expiring_today_and_expired_medicines(self):
        self.store.add_medicine("Medicine A", "2026-02")

        due_today = self.store.list_medicines(today=date(2026, 2, 28))
        past_expiry = self.store.list_medicines(today=date(2026, 3, 1))

        self.assertEqual(due_today["medicines"][0]["status"], "expiring_soon")
        self.assertEqual(due_today["medicines"][0]["days_remaining"], 0)
        self.assertEqual(past_expiry["medicines"][0]["status"], "expired")
        self.assertEqual(past_expiry["summary"]["expired"], 1)

    def test_expiring_soon_window_includes_day_thirty(self):
        self.store.add_medicine("Medicine A", "2026-03")

        result = self.store.list_medicines(today=date(2026, 3, 1))

        self.assertEqual(result["medicines"][0]["days_remaining"], 30)
        self.assertEqual(result["medicines"][0]["status"], "expiring_soon")

    def test_earlier_after_opening_date_drives_status_explanation(self):
        self.store.add_medicine("Medicine B", "2026-03", "2026-03-10")

        result = self.store.list_medicines(today=date(2026, 3, 11))
        item = result["medicines"][0]

        self.assertEqual(item["status"], "expired")
        self.assertEqual(item["effective_expiry_date"], "2026-03-10")
        self.assertIn("after-opening discard date", item["detected"])
        self.assertIn("earlier", item["decision_basis"])
        self.assertIn("not a recommendation", item["learning"])
        self.assertIn("cannot check the product", item["learning"])

    def test_data_persists_and_can_be_removed(self):
        medicine = self.store.add_medicine("Vitamin D", "2030-06")
        reopened_store = MedicineStore(self.database_path)

        listed = reopened_store.list_medicines(today=date(2029, 1, 1))
        self.assertEqual(listed["medicines"][0]["name"], "Vitamin D")
        self.assertTrue(reopened_store.delete_medicine(medicine["id"]))
        self.assertFalse(reopened_store.delete_medicine(medicine["id"]))
        self.assertEqual(reopened_store.list_medicines()["medicines"], [])

    def test_update_changes_record_and_can_clear_after_opening_date(self):
        medicine = self.store.add_medicine("Old name", "2030-06", "2030-05-01")

        updated = self.store.update_medicine(
            medicine["id"],
            "New name",
            "2031-02",
            None,
        )
        item = self.store.list_medicines(today=date(2030, 1, 1))["medicines"][0]

        self.assertTrue(updated)
        self.assertEqual(item["name"], "New name")
        self.assertEqual(item["expiry_month"], "2031-02")
        self.assertIsNone(item["opened_discard_date"])

    def test_rejects_invalid_name_and_expiry_month(self):
        with self.assertRaises(ValueError):
            self.store.add_medicine(" ", "2026-02")
        with self.assertRaises(ValueError):
            self.store.add_medicine("Medicine", "2026-13")
        with self.assertRaises(ValueError):
            self.store.add_medicine("x" * 121, "2026-02")
        with self.assertRaises(ValueError):
            self.store.add_medicine("Medicine", "2026-02", "2026-02-30")

    def test_migrates_existing_database_without_opened_date_column(self):
        legacy_path = Path(self.temp_dir.name) / "legacy.db"
        connection = sqlite3.connect(str(legacy_path))
        with connection:
            connection.execute(
                """
                CREATE TABLE medicines (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    expiry_month TEXT NOT NULL,
                    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
                )
                """
            )
            connection.execute(
                "INSERT INTO medicines (name, expiry_month) VALUES (?, ?)",
                ("Existing item", "2030-08"),
            )
        connection.close()

        migrated_store = MedicineStore(legacy_path)
        result = migrated_store.list_medicines(today=date(2030, 1, 1))

        self.assertEqual(result["medicines"][0]["name"], "Existing item")
        self.assertIsNone(result["medicines"][0]["opened_discard_date"])


if __name__ == "__main__":
    unittest.main()
