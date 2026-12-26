"""Выгрузить дневные закрытия индексов Мосбиржи и LQDT в один CSV."""
import argparse
import csv
import datetime as dt
import json
import pathlib
import urllib.parse

from .config import ISS_URL
from .http import get

INSTRUMENTS = {
    "RGBITR": {"path": "history/engines/stock/markets/index/securities/RGBITR.json", "decimals": 2},
    "RUCBTRNS": {"path": "history/engines/stock/markets/index/securities/RUCBTRNS.json", "decimals": 2},
    "RUCEU": {"path": "history/engines/stock/markets/index/securities/RUCEU.json", "decimals": 2},
    "MCFTR": {"path": "history/engines/stock/markets/index/securities/MCFTR.json", "decimals": 2},
    "LQDT": {
        "path": "history/engines/stock/markets/shares/boards/TQBR/securities/LQDT.json",
        "fallbackPath": "history/engines/stock/markets/shares/boards/TQTF/securities/LQDT.json",
        "decimals": 6,
    },
}


def history_path(path, date_from, date_to):
    rows = []
    start = 0
    while True:
        params = {"iss.meta": "off", "from": date_from, "till": date_to, "start": start, "history.columns": "TRADEDATE,CLOSE"}
        response = get(f"{ISS_URL}/{path}", params)
        block = response.json()["history"]
        part = [dict(zip(block["columns"], row)) for row in block["data"]]
        rows.extend((row["TRADEDATE"], row["CLOSE"]) for row in part if row["CLOSE"] is not None)
        if len(part) < 100:
            break
        start += len(part)
    return rows


def history(secid, date_from, date_to):
    return history_path(INSTRUMENTS[secid]["path"], date_from, date_to)


def collect(date_from, date_to):
    series = {}
    for secid, config in INSTRUMENTS.items():
        values = dict(history(secid, date_from, date_to))
        if config.get("fallbackPath"):
            fallback = dict(history_path(config["fallbackPath"], date_from, date_to))
            values = {**fallback, **values}
        series[secid] = values
    return series


def write_csv(path, series, last_day):
    dates = sorted({date for secid in series if secid != "LQDT" for date in series[secid]} | {last_day})
    with path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle, lineterminator="\n")
        writer.writerow(["date", *INSTRUMENTS])
        for day in dates:
            row = [day]
            for secid, config in INSTRUMENTS.items():
                value = series[secid].get(day)
                row.append("" if value is None else f"{value:.{config['decimals']}f}")
            writer.writerow(row)
    return dates


def source_url(path, date_from, date_to):
    params = urllib.parse.urlencode({"iss.meta": "off", "from": date_from, "till": date_to, "history.columns": "TRADEDATE,CLOSE"})
    return f"{ISS_URL}/{path}?{params}"


def write_sources(path, date_from, date_to, retrieved_at=None):
    if retrieved_at is None:
        retrieved_at = dt.datetime.now(dt.timezone.utc).astimezone(dt.timezone(dt.timedelta(hours=3))).isoformat(timespec="seconds")
    lines = [f"Время выгрузки: {retrieved_at} (Europe/Moscow)"]
    for secid, config in INSTRUMENTS.items():
        lines.append(f"{secid}: {source_url(config['path'], date_from, date_to)} ; сессия: основная")
        if config.get("fallbackPath"):
            lines.append(f"{secid} (TQTF, только даты без CLOSE на TQBR): {source_url(config['fallbackPath'], date_from, date_to)} ; сессия: основная")
    lines.append("LQDT: значения TQBR имеют приоритет; TQTF дополняет ранние даты; пропуски не интерполируются.")
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("date_from")
    parser.add_argument("date_to")
    parser.add_argument("out_dir")
    args = parser.parse_args()
    dt.date.fromisoformat(args.date_from)
    dt.date.fromisoformat(args.date_to)
    out = pathlib.Path(args.out_dir)
    out.mkdir(parents=True, exist_ok=True)
    series = collect(args.date_from, args.date_to)
    base = f"moex-index-closes-{args.date_from}_{args.date_to}"
    csv_path = out / f"{base}.csv"
    dates = write_csv(csv_path, series, args.date_to)
    latest_csv_path = out / "moex-index-closes-latest.csv"
    write_csv(latest_csv_path, series, args.date_to)
    write_sources(out / f"{base}.sources.txt", args.date_from, args.date_to)
    print(f"CSV: {csv_path}; дат: {len(dates)}; актуальный файл: {latest_csv_path}")
    for day in ("2026-12-04", "2026-12-10"):
        print(day, json.dumps({secid: series[secid].get(day) for secid in INSTRUMENTS}, ensure_ascii=False))


if __name__ == "__main__":
    main()
