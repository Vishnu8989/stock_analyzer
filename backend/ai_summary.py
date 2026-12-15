"""Multi-provider AI stock assistant grounded in live NSE stock data.

Supports Google Gemini, OpenAI, Anthropic Claude, Groq, and any OpenAI-compatible
endpoint (e.g. OpenRouter, Together, DeepSeek, local Ollama) via environment variables.
"""

from __future__ import annotations

import json
import os
from typing import Any

import requests

GEMINI_MODELS = [
    "gemini-flash-lite-latest",
    "gemini-flash-latest",
    "gemma-4-26b-a4b-it",
]
DEFAULT_OPENAI_MODEL = "gpt-4o-mini"
DEFAULT_ANTHROPIC_MODEL = "claude-3-5-haiku-latest"
DEFAULT_GROQ_MODEL = "llama-3.3-70b-versatile"


def _build_system_prompt(bundle: dict[str, Any], triage: dict[str, Any]) -> str:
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
    return (
        "You are NSE Pulse AI, an Indian equity research assistant embedded in a stock triage dashboard. "
        "Answer the user's question concisely and accurately using ONLY the live NSE stock data provided below. "
        "Cite exact numbers (₹ prices, ratios, percentages, RSI, moving averages, triage scores) when relevant. "
        "If a metric is null/N/A or not in the data, state that clearly instead of guessing. "
        "Keep answers focused, practical, and easy to read.\n\n"
        f"CURRENT_STOCK_DATA:\n{json.dumps(stock_context, default=str)}"
    )


def _call_gemini(
    api_key: str,
    system_prompt: str,
    question: str,
    history: list[dict[str, str]],
) -> tuple[str, str] | None:
    contents: list[dict[str, Any]] = []
    for msg in history[-8:]:
        role = "user" if msg.get("role") == "user" else "model"
        text = (msg.get("text") or "").strip()
        if text:
            contents.append({"role": role, "parts": [{"text": text}]})
    contents.append({"role": "user", "parts": [{"text": question}]})

    override_model = os.getenv("AI_MODEL")
    models = [override_model] if override_model else GEMINI_MODELS
    last_err = ""
    for model_name in models:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
        try:
            resp = requests.post(
                url,
                json={
                    "systemInstruction": {"parts": [{"text": system_prompt}]},
                    "contents": contents,
                    "generationConfig": {"temperature": 0.3, "maxOutputTokens": 500},
                },
                timeout=35,
            )
            if resp.status_code != 200:
                last_err = f"gemini/{model_name} HTTP {resp.status_code}"
                continue
            candidates = resp.json().get("candidates") or []
            if not candidates:
                last_err = f"gemini/{model_name} empty candidates"
                continue
            parts = candidates[0].get("content", {}).get("parts") or []
            answer = " ".join(p.get("text", "").strip() for p in parts if p.get("text")).strip()
            if answer:
                return answer, f"gemini/{model_name}"
        except requests.RequestException as exc:
            last_err = f"gemini/{model_name} {type(exc).__name__}"
            continue
    raise requests.RequestException(last_err or "gemini failed")


def _call_openai_compatible(
    api_key: str,
    base_url: str,
    model: str,
    provider_label: str,
    system_prompt: str,
    question: str,
    history: list[dict[str, str]],
) -> tuple[str, str] | None:
    messages: list[dict[str, str]] = [{"role": "system", "content": system_prompt}]
    for msg in history[-8:]:
        role = "user" if msg.get("role") == "user" else "assistant"
        text = (msg.get("text") or "").strip()
        if text:
            messages.append({"role": role, "content": text})
    messages.append({"role": "user", "content": question})

    resp = requests.post(
        f"{base_url.rstrip('/')}/chat/completions",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        json={
            "model": model,
            "messages": messages,
            "temperature": 0.3,
            "max_tokens": 500,
        },
        timeout=20,
    )
    if resp.status_code != 200:
        return None
    choices = resp.json().get("choices") or []
    if not choices:
        return None
    answer = (choices[0].get("message", {}).get("content") or "").strip()
    return (answer, f"{provider_label}/{model}") if answer else None


def _call_anthropic(
    api_key: str,
    system_prompt: str,
    question: str,
    history: list[dict[str, str]],
) -> tuple[str, str] | None:
    messages: list[dict[str, str]] = []
    for msg in history[-8:]:
        role = "user" if msg.get("role") == "user" else "assistant"
        text = (msg.get("text") or "").strip()
        if text:
            messages.append({"role": role, "content": text})
    messages.append({"role": "user", "content": question})

    model = os.getenv("AI_MODEL") or DEFAULT_ANTHROPIC_MODEL
    resp = requests.post(
        "https://api.anthropic.com/v1/messages",
        headers={
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json",
        },
        json={
            "model": model,
            "system": system_prompt,
            "messages": messages,
            "max_tokens": 500,
            "temperature": 0.3,
        },
        timeout=20,
    )
    if resp.status_code != 200:
        return None
    blocks = resp.json().get("content") or []
    answer = " ".join(b.get("text", "").strip() for b in blocks if b.get("type") == "text").strip()
    return (answer, f"anthropic/{model}") if answer else None


def ask_stock_assistant(
    bundle: dict[str, Any],
    triage: dict[str, Any],
    question: str,
    history: list[dict[str, str]] | None = None,
) -> tuple[str, str]:
    """Answer a user question about the selected NSE stock using any configured AI provider."""
    clean_history = history or []
    clean_question = question.strip()
    system_prompt = _build_system_prompt(bundle, triage)
    preferred = (os.getenv("AI_PROVIDER") or "auto").strip().lower()

    providers: list[tuple[str, Any]] = []

    gemini_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    openai_key = os.getenv("OPENAI_API_KEY")
    anthropic_key = os.getenv("ANTHROPIC_API_KEY")
    groq_key = os.getenv("GROQ_API_KEY")
    custom_key = os.getenv("LLM_API_KEY")

    if gemini_key:
        providers.append(("gemini", lambda: _call_gemini(gemini_key, system_prompt, clean_question, clean_history)))
    if openai_key:
        providers.append((
            "openai",
            lambda: _call_openai_compatible(
                openai_key,
                os.getenv("OPENAI_BASE_URL") or "https://api.openai.com/v1",
                os.getenv("AI_MODEL") or DEFAULT_OPENAI_MODEL,
                "openai",
                system_prompt,
                clean_question,
                clean_history,
            ),
        ))
    if anthropic_key:
        providers.append(("anthropic", lambda: _call_anthropic(anthropic_key, system_prompt, clean_question, clean_history)))
    if groq_key:
        providers.append((
            "groq",
            lambda: _call_openai_compatible(
                groq_key,
                "https://api.groq.com/openai/v1",
                os.getenv("AI_MODEL") or DEFAULT_GROQ_MODEL,
                "groq",
                system_prompt,
                clean_question,
                clean_history,
            ),
        ))
    if custom_key:
        providers.append((
            "openai_compatible",
            lambda: _call_openai_compatible(
                custom_key,
                os.getenv("LLM_BASE_URL") or "https://openrouter.ai/api/v1",
                os.getenv("LLM_MODEL") or os.getenv("AI_MODEL") or DEFAULT_OPENAI_MODEL,
                "custom",
                system_prompt,
                clean_question,
                clean_history,
            ),
        ))

    if not providers:
        return (
            "No AI provider API key configured. Set GEMINI_API_KEY, OPENAI_API_KEY, "
            "ANTHROPIC_API_KEY, GROQ_API_KEY, or LLM_API_KEY.",
            "error",
        )

    if preferred != "auto":
        providers.sort(key=lambda item: 0 if item[0] == preferred else 1)

    last_error = "unknown error"
    for _, invoke in providers:
        try:
            result = invoke()
            if result:
                return result
        except requests.RequestException as exc:
            last_error = str(exc)
            continue

    return f"All configured AI providers failed ({last_error}). Please retry or check your API key/quota.", "error"
