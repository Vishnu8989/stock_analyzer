"""Local JSON-backed per-IP, per-symbol chat history store."""

from __future__ import annotations

import json
import threading
from pathlib import Path

CHAT_HISTORY_FILE = Path(__file__).resolve().parent / "data" / "chat_history.json"
MAX_MESSAGES_PER_STOCK = 40
_LOCK = threading.Lock()


def _read_store() -> dict[str, dict[str, list[dict[str, str]]]]:
    if not CHAT_HISTORY_FILE.exists():
        return {}
    try:
        data = json.loads(CHAT_HISTORY_FILE.read_text(encoding="utf-8"))
        if isinstance(data, dict):
            return data
    except (OSError, ValueError, TypeError):
        pass
    return {}


def _write_store(store: dict[str, dict[str, list[dict[str, str]]]]) -> None:
    CHAT_HISTORY_FILE.parent.mkdir(parents=True, exist_ok=True)
    CHAT_HISTORY_FILE.write_text(json.dumps(store, indent=2), encoding="utf-8")


def get_chat_history(ip: str, symbol: str) -> list[dict[str, str]]:
    """Return saved chat messages for an IP and stock symbol."""
    clean_sym = symbol.strip().upper().removesuffix(".NS")
    with _LOCK:
        store = _read_store()
        return list(store.get(ip, {}).get(clean_sym, []))


def append_chat_turn(ip: str, symbol: str, question: str, answer: str) -> list[dict[str, str]]:
    """Append a user/assistant exchange for an IP and stock symbol."""
    clean_sym = symbol.strip().upper().removesuffix(".NS")
    with _LOCK:
        store = _read_store()
        ip_bucket = store.setdefault(ip, {})
        msgs = ip_bucket.setdefault(clean_sym, [])
        msgs.append({"role": "user", "text": question})
        msgs.append({"role": "assistant", "text": answer})
        if len(msgs) > MAX_MESSAGES_PER_STOCK:
            ip_bucket[clean_sym] = msgs[-MAX_MESSAGES_PER_STOCK:]
        _write_store(store)
        return list(ip_bucket[clean_sym])
