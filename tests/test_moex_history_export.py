import csv
import tempfile
import unittest
from pathlib import Path
from unittest import mock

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

    @mock.patch.object(moex_history_export, "history_path")
    @mock.patch.object(moex_history_export, "history")
    def test_lqdt_fallback_fills_only_missing_dates(self, history, history_path):
        history.return_value = [("2026-06-22", 2.0197)]
        history_path.return_value = [("2026-01-05", 1.889), ("2026-06-22", 2.0)]
        series = moex_history_export.collect("2026-01-01", "2026-12-18")
        self.assertEqual(series["LQDT"]["2026-01-05"], 1.889)
        self.assertEqual(series["LQDT"]["2026-06-22"], 2.0197)

    def test_sources_include_export_time_and_both_lqdt_boards(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "history.sources.txt"
            moex_history_export.write_sources(path, "2026-01-01", "2026-12-18", "2026-12-18T11:00:00+03:00")
            text = path.read_text(encoding="utf-8")
        self.assertIn("Время выгрузки: 2026-12-18T11:00:00+03:00", text)
        self.assertIn("boards/TQBR/", text)
        self.assertIn("boards/TQTF/", text)
        self.assertIn("пропуски не интерполируются", text)


if __name__ == "__main__":
    unittest.main()
