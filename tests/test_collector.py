from app.collector import price_start, reset_price_history
from app.db import connect


def test_refresh_history_removes_cached_prices_and_uses_first_dividend():
    with connect(":memory:") as conn:
        conn.execute(
            "INSERT INTO dividends (secid, registry_date, value, is_forecast) VALUES ('T', '2020-03-26', 10, 0)"
        )
        conn.execute(
            "INSERT INTO prices (secid, date, close) VALUES ('T', '2026-12-09', 319.6)"
        )

        reset_price_history(conn, ["T"])

        assert conn.execute("SELECT COUNT(*) FROM prices WHERE secid = 'T'").fetchone()[0] == 0
        assert price_start(conn, "T") == "2020-02-25"
