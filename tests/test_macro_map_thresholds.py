import datetime as dt
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


def test_snapshot_thresholds_match_volatility_reference_without_changing_weights():
    thresholds = json.loads((ROOT / "data/macro-map/thresholds.json").read_text(encoding="utf-8"))
    expected_weights = {
        "2026-12-11": [20, 20, 20, 20, 20],
        "2026-12-18": [22, 19, 20, 20, 19],
    }
    for date_to, weights in expected_weights.items():
        snapshot = json.loads((ROOT / f"data/macro-map/weeks/{date_to}.json").read_text(encoding="utf-8"))
        reference = thresholds["snapshots"][date_to]["indicators"]
        assert set(snapshot["card"]["thr"]) == set(reference)
        for indicator_id, triple in snapshot["card"]["thr"].items():
            assert triple[1] > 0
            assert triple[1] == reference[indicator_id]["unit"]
            assert reference[indicator_id]["windowEnd"] == date_to
            assert dt.date.fromisoformat(reference[indicator_id]["windowStart"]) <= dt.date.fromisoformat(date_to)
            assert reference[indicator_id]["source"]
            assert reference[indicator_id]["sourceUrl"]
        assert [asset["modelWeight"] for asset in snapshot["assets"]] == weights
        assert [asset["modelWeight"] for asset in snapshot["card"]["assets"]] == weights


def test_threshold_descriptions_do_not_contain_old_manual_scales():
    thresholds = json.loads((ROOT / "data/macro-map/thresholds.json").read_text(encoding="utf-8"))
    for date_to in ("2026-12-11", "2026-12-18"):
        snapshot = json.loads((ROOT / f"data/macro-map/weeks/{date_to}.json").read_text(encoding="utf-8"))
        for variable in snapshot["card"]["variables"]:
            unit = thresholds["snapshots"][date_to]["indicators"][variable["id"]]["unit"]
            formatted = f"{unit:.2f}".rstrip("0").rstrip(".").replace(".", ",")
            assert f"порог ±{formatted}" in variable["description"]
            assert "Период:" in variable["description"]
            assert "Изменение:" in variable["description"]
