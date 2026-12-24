# encoding:utf-8
"""A page opened with ``?token=`` keeps its session for the requests after it.

The app opens the bundled console with the token in the URL: the document load
carries it, but the API calls and assets that follow carry only the cookie.
"""

import pytest

PASSWORD = "correct horse"


@pytest.fixture
def core(tmp_path, monkeypatch):
    from channel.web.core import _common

    monkeypatch.setattr(_common, "get_device_dir", lambda: str(tmp_path))
    monkeypatch.setattr(_common, "_SECRETS", {})
    monkeypatch.setattr(_common, "_get_web_password", lambda: PASSWORD)
    monkeypatch.setattr(_common, "_session_expire_seconds", lambda: 86400)
    monkeypatch.setattr(_common, "_is_password_enabled", lambda: True)
    from channel.web.core import devices

    monkeypatch.setattr(devices, "_path", lambda: str(tmp_path / "devices.json"))
    handed_out = []
    monkeypatch.setattr(_common, "_set_auth_cookie", handed_out.append)
    monkeypatch.setattr(_common, "_refresh_auth_cookie", lambda token: None)
    _common.devices = devices
    _common.handed_out = handed_out
    return _common


def _as_request(monkeypatch, core, cookie="", query="", bearer=""):
    monkeypatch.setattr(core, "_get_cookie_token", lambda: cookie)
    monkeypatch.setattr(core, "_get_query_token", lambda: query)
    monkeypatch.setattr(core, "_get_bearer_token", lambda: bearer)


def test_query_token_is_handed_out_as_cookie(core, monkeypatch):
    token = core.devices.add("phone", "android")[1]
    _as_request(monkeypatch, core, query=token)

    assert core._check_auth() is True
    assert core.handed_out == [token]


def test_cookie_token_is_not_handed_out_again(core, monkeypatch):
    token = core.devices.add("phone", "android")[1]
    _as_request(monkeypatch, core, cookie=token)

    assert core._check_auth() is True
    assert core.handed_out == []


def test_wrong_query_token_hands_out_nothing(core, monkeypatch):
    _as_request(monkeypatch, core, query="cow_nope.nope")

    assert core._check_auth() is False
    assert core.handed_out == []
