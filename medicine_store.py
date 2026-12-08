import calendar
import re
import sqlite3
import threading
from datetime import date
from pathlib import Path
from typing import Dict, List, Optional


_EXPIRY_MONTH = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")
_ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
EXPIRING_SOON_DAYS = 30


def expiry_date_for_month(expiry_month: str) -> date:
    if not isinstance(expiry_month, str) or not _EXPIRY_MONTH.fullmatch(expiry_month):
        raise ValueError("Expiry must be a month in YYYY-MM format")

    year, month = (int(part) for part in expiry_month.split("-"))
    return date(year, month, calendar.monthrange(year, month)[1])


def parse_discard_date(value: Optional[str]) -> Optional[date]:
    if value in (None, ""):
        return None
    if not isinstance(value, str) or not _ISO_DATE.fullmatch(value):
        raise ValueError("After-opening discard date must use YYYY-MM-DD format")
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise ValueError("After-opening discard date is not a valid date") from None


class MedicineStore:
    def __init__(self, database_path: Path):
        self.database_path = Path(database_path)
        self.database_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._initialize()

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(str(self.database_path), timeout=5)
        connection.row_factory = sqlite3.Row
        return connection

    def _initialize(self) -> None:
        with self._lock:
            connection = self._connect()
            try:
                with connection:
                    connection.execute(
                        """
                        CREATE TABLE IF NOT EXISTS medicines (
                            id INTEGER PRIMARY KEY AUTOINCREMENT,
                            name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 120),
                            expiry_month TEXT NOT NULL,
                            opened_discard_date TEXT,
                            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
                        )
                        """
                    )
                    columns = {
                        row["name"]
                        for row in connection.execute("PRAGMA table_info(medicines)")
                    }
                    if "opened_discard_date" not in columns:
                        connection.execute(
                            "ALTER TABLE medicines ADD COLUMN opened_discard_date TEXT"
                        )
            finally:
                connection.close()

    @staticmethod
    def _validate_medicine(name: str, expiry_month: str, opened_discard_date: Optional[str]):
        if not isinstance(name, str):
            raise ValueError("Medicine name must be text")
        name = name.strip()
        if not name or len(name) > 120 or any(ord(char) < 32 for char in name):
            raise ValueError("Medicine name must be 1 to 120 printable characters")
        expiry_date = expiry_date_for_month(expiry_month)
        discard_date = parse_discard_date(opened_discard_date)
        return name, expiry_month, expiry_date, discard_date

    def add_medicine(
        self,
        name: str,
        expiry_month: str,
        opened_discard_date: Optional[str] = None,
    ) -> Dict:
        name, expiry_month, expiry_date, discard_date = self._validate_medicine(
            name, expiry_month, opened_discard_date
        )

        with self._lock:
            connection = self._connect()
            try:
                with connection:
                    cursor = connection.execute(
                        """
                        INSERT INTO medicines (name, expiry_month, opened_discard_date)
                        VALUES (?, ?, ?)
                        """,
                        (
                            name,
                            expiry_month,
                            discard_date.isoformat() if discard_date else None,
                        ),
                    )
                    medicine_id = cursor.lastrowid
            finally:
                connection.close()

        return {
            "id": medicine_id,
            "name": name,
            "expiry_month": expiry_month,
            "expiry_date": expiry_date.isoformat(),
            "opened_discard_date": discard_date.isoformat() if discard_date else None,
        }

    def update_medicine(
        self,
        medicine_id: int,
        name: str,
        expiry_month: str,
        opened_discard_date: Optional[str] = None,
    ) -> bool:
        name, expiry_month, _, discard_date = self._validate_medicine(
            name, expiry_month, opened_discard_date
        )
        with self._lock:
            connection = self._connect()
            try:
                with connection:
                    cursor = connection.execute(
                        """
                        UPDATE medicines
                        SET name = ?, expiry_month = ?, opened_discard_date = ?
                        WHERE id = ?
                        """,
                        (
                            name,
                            expiry_month,
                            discard_date.isoformat() if discard_date else None,
                            medicine_id,
                        ),
                    )
                    return cursor.rowcount > 0
            finally:
                connection.close()

    def delete_medicine(self, medicine_id: int) -> bool:
        with self._lock:
            connection = self._connect()
            try:
                with connection:
                    cursor = connection.execute(
                        "DELETE FROM medicines WHERE id = ?",
                        (medicine_id,),
                    )
                    return cursor.rowcount > 0
            finally:
                connection.close()

    def list_medicines(self, today: Optional[date] = None) -> Dict:
        current_date = today or date.today()
        with self._lock:
            connection = self._connect()
            try:
                rows = connection.execute(
                    """
                    SELECT id, name, expiry_month, opened_discard_date
                    FROM medicines
                    ORDER BY expiry_month ASC, name COLLATE NOCASE ASC, id ASC
                    """
                ).fetchall()
            finally:
                connection.close()

        medicines: List[Dict] = []
        summary = {"in_date": 0, "expiring_soon": 0, "expired": 0}
        status_order = {"expired": 0, "expiring_soon": 1, "in_date": 2}

        for row in rows:
            expiry_date = expiry_date_for_month(row["expiry_month"])
            opened_discard_date = parse_discard_date(row["opened_discard_date"])
            effective_expiry_date = min(
                expiry_date,
                opened_discard_date or expiry_date,
            )
            days_remaining = (effective_expiry_date - current_date).days
            if days_remaining < 0:
                status = "expired"
                status_label = "Expired"
                recommendation = (
                    "Check the physical package and ask a pharmacist or healthcare "
                    "professional before making any decision about this medicine."
                )
                learning = (
                    "The date is printed by the manufacturer. This tracker cannot check "
                    "the product or decide whether to take, stop, replace, or change it. "
                    "This reminder is not a recommendation to take or change medicine."
                )
            elif days_remaining <= EXPIRING_SOON_DAYS:
                status = "expiring_soon"
                status_label = "Expires today" if days_remaining == 0 else "Expiring soon"
                recommendation = (
                    "Check the package and any after-opening instructions. If you have a "
                    "question about this medicine, ask a pharmacist."
                )
                learning = (
                    "The app gives a reminder based on the date entered; it does not tell "
                    "you to take, stop, replace, or change any medicine."
                )
            else:
                status = "in_date"
                status_label = "In date"
                recommendation = (
                    "Keep following the package and prescription directions, including "
                    "storage instructions."
                )
                learning = (
                    "An in-date status only means the dates entered are more than 30 days "
                    "away. It is not a recommendation to use the medicine."
                )

            if opened_discard_date and opened_discard_date < expiry_date:
                detected = (
                    f"Package expiry is {expiry_date.isoformat()}; the entered "
                    f"after-opening discard date is {opened_discard_date.isoformat()}."
                )
                decision_basis = (
                    "The after-opening date is earlier, so the tracker uses it for this "
                    "reminder. Verify that date against the product leaflet."
                )
            else:
                detected = f"Package expiry month {row['expiry_month']} ends on {expiry_date.isoformat()}."
                decision_basis = (
                    "The tracker compares the last day of the entered expiry month with "
                    "today's date."
                )

            summary[status] += 1
            medicines.append(
                {
                    "id": row["id"],
                    "name": row["name"],
                    "expiry_month": row["expiry_month"],
                    "expiry_date": expiry_date.isoformat(),
                    "opened_discard_date": (
                        opened_discard_date.isoformat() if opened_discard_date else None
                    ),
                    "effective_expiry_date": effective_expiry_date.isoformat(),
                    "days_remaining": days_remaining,
                    "status": status,
                    "status_label": status_label,
                    "detected": detected,
                    "why": (
                        f"The calculated date is {abs(days_remaining)} day(s) "
                        f"{'past' if days_remaining < 0 else 'away'}."
                    ),
                    "decision_basis": decision_basis,
                    "recommendation": recommendation,
                    "learning": learning,
                }
            )

        medicines.sort(
            key=lambda item: (
                status_order[item["status"]],
                item["expiry_date"],
                item["name"].casefold(),
            )
        )
        return {"summary": summary, "medicines": medicines}
