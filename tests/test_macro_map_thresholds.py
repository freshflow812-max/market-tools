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
            assert triple[2] == (-1 if indicator_id == "brent" else 1)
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


def test_annual_inflation_uses_previous_week_and_matches_top_indicator():
    snapshot = json.loads((ROOT / "data/macro-map/weeks/2026-12-18.json").read_text(encoding="utf-8"))
    top = next(item for item in snapshot["indicators"] if item["id"] == "inflation")
    card = next(item for item in snapshot["card"]["variables"] if item["id"] == "inflation")
    assert top["name"] == card["name"] == "Инфляция годовая"
    assert top["previous"] == "7,54%"
    assert top["previousDate"] == "7.12.2026"
    assert top["value"] == card["displayValue"] == "7,78%"
    assert top["change"] == card["change"] == "+0,24 п. п."
    assert card["displayPrevious"] == "7,54% · 7.12.2026"
    assert snapshot["card"]["thr"]["inflation"] == [0.24, 0.165424, 1]
    assert abs(snapshot["card"]["thr"]["inflation"][0]) <= 2 * snapshot["card"]["thr"]["inflation"][1]
    for field in (top["previous"], top["value"], top["change"], card["displayValue"], card["displayPrevious"], card["change"]):
        assert "0,25%" not in field
        assert "0,31%" not in field
        assert "7,29%" not in field
    assert "7,29%" in card["description"]
    assert any("7,29%" in event["title"] for event in snapshot["card"]["factors"] if event["id"] == "rosstat-inflation")
