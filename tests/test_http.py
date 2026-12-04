import pytest
import requests

from app import http


class FakeResponse:
    status_code = 200

    def raise_for_status(self):
        return None


def test_moex_ssl_proxy_uses_insecure_fallback(monkeypatch):
    calls = []

    def fake_get(url, params=None, **kwargs):
        calls.append(kwargs)
        if "verify" not in kwargs:
            raise requests.exceptions.SSLError("self-signed certificate")
        return FakeResponse()

    monkeypatch.setattr(http._session, "get", fake_get)
    response = http.get("https://iss.moex.com/iss/engines.json")
    assert isinstance(response, FakeResponse)
    assert calls[1]["verify"] is False


def test_other_hosts_do_not_disable_tls_verification(monkeypatch):
    def fake_get(*args, **kwargs):
        raise requests.exceptions.SSLError("self-signed certificate")

    monkeypatch.setattr(http._session, "get", fake_get)
    with pytest.raises(requests.exceptions.SSLError):
        http.get("https://example.com/data")
