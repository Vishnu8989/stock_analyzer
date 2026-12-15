"""Local JSON-backed per-IP rate limiter for AI chat messages."""

from __future__ import annotations

import json
import threading
from pathlib import Path

RATE_LIMIT_FILE = Path(__file__).resolve().parent / "data" / "ip_rate_limits.json"
MAX_MESSAGES_PER_IP = 5
_LOCK = threading.Lock()


def _read_counts() -> dict[str, int]:
    if not RATE_LIMIT_FILE.exists():
        return {}
    try:
        data = json.loads(RATE_LIMIT_FILE.read_text(encoding="utf-8"))
        if isinstance(data, dict):
            return {str(k): int(v) for k, v in data.items()}
    except (OSError, ValueError, TypeError):
        pass
    return {}


def _write_counts(counts: dict[str, int]) -> None:
    RATE_LIMIT_FILE.parent.mkdir(parents=True, exist_ok=True)
    RATE_LIMIT_FILE.write_text(json.dumps(counts, indent=2), encoding="utf-8")


def get_ip_usage(ip: str) -> dict[str, int]:
    """Return used, limit, and remaining message counts for an IP."""
    with _LOCK:
        counts = _read_counts()
        used = counts.get(ip, 0)
        return {
            "used": used,
            "limit": MAX_MESSAGES_PER_IP,
            "remaining": max(0, MAX_MESSAGES_PER_IP - used),
        }


def is_ip_allowed(ip: str) -> bool:
    """Return True if the IP has not exceeded MAX_MESSAGES_PER_IP."""
    return get_ip_usage(ip)["remaining"] > 0


def increment_ip_usage(ip: str) -> dict[str, int]:
    """Increment and persist the message count for an IP, returning updated usage."""
    with _LOCK:
        counts = _read_counts()
        used = counts.get(ip, 0) + 1
        counts[ip] = used
        _write_counts(counts)
        return {
            "used": used,
            "limit": MAX_MESSAGES_PER_IP,
            "remaining": max(0, MAX_MESSAGES_PER_IP - used),
        }
