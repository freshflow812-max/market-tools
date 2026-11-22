"""Подготовка карточки «Дивидендный гэп» для бумаг с реестром завтра.

Запуск: python -m app.div_gap_due <out.html> [тикер]
Без тикера — только бумаги с registry_date = завтра; если их нет, HTML не создаётся.
"""
import json
import os
import sys
from datetime import date, timedelta
from pathlib import Path

from . import service
from .db import connect
from .export_static import export_single


def main():
    target = Path(sys.argv[1])
    manual = sys.argv[2].upper() if len(sys.argv) > 2 else None
    with connect() as conn:
        data = service.build_all(conn)
    today = date.fromisoformat(os.environ["DIV_GAP_TODAY"]) if os.environ.get("DIV_GAP_TODAY") else date.today()
    tomorrow = (today + timedelta(days=1)).isoformat()
    due = [u["secid"] for u in data["upcoming"] if u["registry_date"] == tomorrow]
    if manual:
        due = [manual] if any(ticker["secid"] == manual for ticker in data["tickers"]) else []
    Path("/tmp/div_gap_due.json").write_text(json.dumps({"date": tomorrow, "tickers": due}, ensure_ascii=False), encoding="utf-8")
    if os.environ.get("GITHUB_ENV"):
        with open(os.environ["GITHUB_ENV"], "a", encoding="utf-8") as f:
            f.write(f"HAS_CARDS={int(bool(due))}\n")
    if not due:
        print("Карточек на завтра нет")
        return
    target.parent.mkdir(parents=True, exist_ok=True)
    n = export_single(target)
    print(f"Карточек: {n}, тикеры: {', '.join(due)}")


if __name__ == "__main__":
    main()
