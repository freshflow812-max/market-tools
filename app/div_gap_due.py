"""Подготовка карточки «Дивидендный гэп» накануне последнего дня с правом.

Запуск: python -m app.div_gap_due <out_dir> [тикер]
Без тикера — только бумаги с cum_date_est = завтра; прошедшие даты не выбираются.
Пишет /tmp/div_gap_due.json и <out_dir>/ticker/<SECID>.json для static/div_chart.js.
"""
import json
import os
import sys
from datetime import date, timedelta
from pathlib import Path

from . import service
from .db import connect


def due_tomorrow(data, today):
    target = (today + timedelta(days=1)).isoformat()
    return {item["secid"]: item for item in data["upcoming"] if item.get("cum_date_est") == target}


def main():
    out = Path(sys.argv[1])
    manual = sys.argv[2].upper() if len(sys.argv) > 2 else None
    with connect() as conn:
        data = service.build_all(conn)
        today = date.fromisoformat(os.environ["DIV_GAP_TODAY"]) if os.environ.get("DIV_GAP_TODAY") else date.today()
        tomorrow = (today + timedelta(days=1)).isoformat()
        upcoming = due_tomorrow(data, today)
        due = sorted(upcoming)
        if manual:
            due = [manual] if any(ticker["secid"] == manual for ticker in data["tickers"]) else []
            upcoming = {item["secid"]: item for item in data["upcoming"] if item["secid"] == manual}
        cards = []
        for secid in due:
            report = service.ticker_report(conn, secid)
            if not report:
                continue
            (out / "ticker").mkdir(parents=True, exist_ok=True)
            (out / "ticker" / f"{secid}.json").write_text(json.dumps(report, ensure_ascii=False), encoding="utf-8")
            item = upcoming.get(secid) or {}
            cards.append({"secid": secid, "company": report["security"]["name"],
                          "recordDate": item.get("registry_date"), "lastDay": item.get("cum_date_est"),
                          "perShare": item.get("value"), "yieldPct": item.get("yield_pct"),
                          "period": item.get("period"), "gap": report["summary"]})
    Path("/tmp/div_gap_due.json").write_text(json.dumps({"date": tomorrow, "issueDate": today.isoformat(),
        "tickers": [card["secid"] for card in cards], "cards": cards}, ensure_ascii=False), encoding="utf-8")
    if os.environ.get("GITHUB_ENV"):
        with open(os.environ["GITHUB_ENV"], "a", encoding="utf-8") as f:
            f.write(f"HAS_CARDS={int(bool(cards))}\n")
    if not cards:
        print("Карточек на завтра нет")
        return
    print(f"Карточек: {len(cards)}, тикеры: {', '.join(card['secid'] for card in cards)}")


if __name__ == "__main__":
    main()
