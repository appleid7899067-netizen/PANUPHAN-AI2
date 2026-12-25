"""Credentials of the built-in ``sandbase`` provider.

Sandbase is an OpenAI-compatible gateway (chat completions) that fronts the
external vendors, so it reuses the generic OpenAI-compatible code paths with
this one key and base.
"""

import os

from common import const
from config import conf


def _text(value) -> str:
    return value.strip() if isinstance(value, str) else ""


def resolve_sandbase_credentials():
    """Return ``(api_key, api_base)``: config first, then environment, then
    the Sandbase endpoint."""
    api_key = _text(conf().get("sandbase_api_key")) or _text(os.environ.get("SANDBASE_API_KEY"))
    api_base = (
        _text(conf().get("sandbase_api_base"))
        or _text(os.environ.get("SANDBASE_API_BASE"))
        or const.SANDBASE_API_BASE
    )
    return api_key, api_base.rstrip("/")
