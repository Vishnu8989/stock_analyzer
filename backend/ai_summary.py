"""AI stock assistant powered by Google Gemini REST API, grounded in live NSE stock data."""

from __future__ import annotations

import json
import os
from typing import Any

import requests

GEMINI_MODELS = [
    "gemini-flash-lite-latest",
    "gemini-flash-latest",
]


def ask_stock_assistant(
    bundle: dict[str, Any],
    triage: dict[str, Any],
    question: str,
    history: list[dict[str, str]] | None = None,
) -> tuple[str, str]:
    """Answer a user question about the currently selected NSE stock using Gemini."""
    api_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if not api_key:
        return "GEMINI_API_KEY is not configured on the server.", "error"

    stock_context = {
        "symbol": bundle.get("symbol"),
        "name": bundle.get("name"),
        "sector": bundle.get("sector"),
        "industry": bundle.get("industry"),
        "price": bundle.get("price"),
        "kpis": bundle.get("kpis"),
        "technicals": bundle.get("technicals"),
        "triage": {
            "overallScore": triage.get("overallScore"),
            "verdict": triage.get("verdict"),
            "verdictNote": triage.get("verdictNote"),
            "pillars": triage.get("pillars"),
            "signals": triage.get("signals"),
        },
        "businessSummary": (bundle.get("summary") or "")[:600],
    }

    system_prompt = (
        "You are NSE Pulse AI, an Indian equity research assistant embedded in a stock triage dashboard. "
        "Answer the user's question concisely and accurately using ONLY the live NSE stock data provided below. "
        "Cite exact numbers (₹ prices, ratios, percentages, RSI, moving averages, triage scores) when relevant. "
        "If a metric is null/N/A or not in the data, state that clearly instead of guessing. "
        "Keep answers focused, practical, and easy to read.\n\n"
        f"CURRENT_STOCK_DATA:\n{json.dumps(stock_context, default=str)}"
    )

    contents: list[dict[str, Any]] = []
    for msg in (history or [])[-8:]:
        role = "user" if msg.get("role") == "user" else "model"
        text = (msg.get("text") or "").strip()
        if text:
            contents.append({"role": role, "parts": [{"text": text}]})

    contents.append({"role": "user", "parts": [{"text": question.strip()}]})

    last_error = "Gemini API request failed."
    for model_name in GEMINI_MODELS:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
        try:
            resp = requests.post(
                url,
                json={
                    "systemInstruction": {"parts": [{"text": system_prompt}]},
                    "contents": contents,
                    "generationConfig": {
                        "temperature": 0.3,
                        "maxOutputTokens": 500,
                    },
                },
                timeout=20,
            )
            if resp.status_code != 200:
                last_error = f"Gemini API returned HTTP {resp.status_code}"
                continue
            body = resp.json()
            candidates = body.get("candidates") or []
            if not candidates:
                continue
            parts = candidates[0].get("content", {}).get("parts") or []
            answer = " ".join(p.get("text", "").strip() for p in parts if p.get("text")).strip()
            if answer:
                return answer, model_name
        except requests.RequestException as exc:
            last_error = str(exc)
            continue

    return f"Unable to reach Gemini right now ({last_error}).", "error"
