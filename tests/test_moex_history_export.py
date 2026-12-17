import csv
import tempfile
import unittest
from pathlib import Path

from app import moex_history_export


class MoexHistoryExportTests(unittest.TestCase):
    def test_csv_preserves_blanks_and_decimal_places(self):
        series = {
            "RGBITR": {"2026-12-04": 773.79, "2026-12-10": 772.17},
            "RUCBTRNS": {"2026-12-04": 215.42, "2026-12-10": 214.82},
            "RUCEU": {"2026-12-04": 60.76, "2026-12-10": 60.42},
            "MCFTR": {"2026-12-04": 6550.11, "2026-12-10": 6576.17},
            "LQDT": {"2026-12-04": 2.1507, "2026-12-10": 2.1539},
        }
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "history.csv"
            moex_history_export.write_csv(path, series, "2026-12-17")
            with path.open(encoding="utf-8", newline="") as handle:
                rows = list(csv.reader(handle))
        self.assertEqual(rows[0], ["date", "RGBITR", "RUCBTRNS", "RUCEU", "MCFTR", "LQDT"])
        self.assertEqual(rows[1], ["2026-12-04", "773.79", "215.42", "60.76", "6550.11", "2.150700"])
        self.assertEqual(rows[-1], ["2026-12-17", "", "", "", "", ""])


if __name__ == "__main__":
    unittest.main()
