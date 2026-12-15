"""FastAPI backend for NSE Stock Triage & KPI Dashboard."""

from __future__ import annotations

from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query, Request

load_dotenv()
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from backend.ai_summary import ask_stock_assistant
from backend.chat_store import append_chat_turn, get_chat_history
from backend.nse_data import fetch_stock_bundle, get_nse_stocks
from backend.rate_limit import get_ip_usage, increment_ip_usage, is_ip_allowed
from backend.triage import evaluate_stock_triage

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"

app = FastAPI(title="NSE Stock Triage & KPI Analyzer", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/stocks")
def list_stocks(
    q: str = Query(default="", description="Filter by symbol or company name"),
    limit: int = Query(default=50, ge=1, le=5000),
) -> dict[str, object]:
    """Search/list NSE equities for the searchable dropdown."""
    stocks = get_nse_stocks()
    query = q.strip().lower()
    if query:
        prefix_matches = [
            s for s in stocks
            if s["symbol"].lower().startswith(query)
        ]
        contains_matches = [
            s for s in stocks
            if not s["symbol"].lower().startswith(query)
            and (query in s["symbol"].lower() or query in s["name"].lower())
        ]
        filtered = prefix_matches + contains_matches
    else:
        filtered = stocks

    return {
        "total": len(filtered),
        "totalUniverse": len(stocks),
        "items": filtered[:limit],
    }


@app.get("/api/triage/{symbol}")
def get_stock_triage(
    symbol: str,
    period: Literal["1m", "3m", "6m", "1y", "2y", "5y"] = "1y",
) -> dict[str, object]:
    """Fetch live NSE data, KPIs, technicals, chart history, and triage verdict."""
    try:
        bundle = fetch_stock_bundle(symbol, period=period)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to fetch NSE data: {exc}") from exc

    triage = evaluate_stock_triage(bundle)
    return {
        **bundle,
        "triage": triage,
    }


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    text: str


class StockChatRequest(BaseModel):
    symbol: str = Field(..., min_length=1, max_length=30)
    question: str = Field(..., min_length=1, max_length=1000)
    history: list[ChatMessage] = Field(default_factory=list)


def _extract_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


@app.get("/api/chat/quota")
def get_chat_quota(request: Request) -> dict[str, object]:
    """Return remaining AI chat message quota for the caller's IP."""
    ip = _extract_client_ip(request)
    return {"ip": ip, **get_ip_usage(ip)}


@app.get("/api/chat/history")
def read_chat_history(
    request: Request,
    symbol: str = Query(..., min_length=1, max_length=30),
) -> dict[str, object]:
    """Return persisted chat history for the caller's IP and stock symbol."""
    ip = _extract_client_ip(request)
    clean_sym = symbol.strip().upper().removesuffix(".NS")
    return {
        "symbol": clean_sym,
        "messages": get_chat_history(ip, clean_sym),
    }


@app.post("/api/chat")
def chat_about_stock(payload: StockChatRequest, request: Request) -> dict[str, object]:
    """Answer a question about the selected NSE stock using Gemini grounded in live data."""
    ip = _extract_client_ip(request)
    if not is_ip_allowed(ip):
        raise HTTPException(
            status_code=429,
            detail="Free limit reached (5/5). Pay Premium for more requests!",
        )

    try:
        bundle = fetch_stock_bundle(payload.symbol, period="1y")
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to fetch NSE data: {exc}") from exc

    triage = evaluate_stock_triage(bundle)
    answer, model_used = ask_stock_assistant(
        bundle=bundle,
        triage=triage,
        question=payload.question,
        history=[m.model_dump() for m in payload.history],
    )
    if model_used == "error":
        raise HTTPException(status_code=502, detail=answer)

    usage = increment_ip_usage(ip)
    append_chat_turn(ip, bundle["symbol"], payload.question, answer)
    return {
        "symbol": bundle["symbol"],
        "answer": answer,
        "model": model_used,
        "usage": usage,
    }


if FRONTEND_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")


@app.get("/")
def serve_index() -> FileResponse:
    index_path = FRONTEND_DIR / "index.html"
    if not index_path.exists():
        raise HTTPException(status_code=404, detail="Frontend not found")
    return FileResponse(str(index_path))
