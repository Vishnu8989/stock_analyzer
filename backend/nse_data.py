"""NSE stock list loader and Yahoo Finance market/fundamental data fetcher."""

from __future__ import annotations

import csv
import io
import math
import time
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import requests
import yfinance as yf

DATA_DIR = Path(__file__).resolve().parent / "data"
NSE_CSV_PATH = DATA_DIR / "nse_equities.csv"
NSE_EQUITY_URL = "https://nsearchives.nseindia.com/content/equities/EQUITY_L.csv"
CSV_MAX_AGE_SECONDS = 24 * 60 * 60

FALLBACK_STOCKS: list[dict[str, str]] = [
    {"symbol": "RELIANCE", "name": "Reliance Industries Limited"},
    {"symbol": "TCS", "name": "Tata Consultancy Services Limited"},
    {"symbol": "HDFCBANK", "name": "HDFC Bank Limited"},
    {"symbol": "ICICIBANK", "name": "ICICI Bank Limited"},
    {"symbol": "INFY", "name": "Infosys Limited"},
    {"symbol": "SBIN", "name": "State Bank of India"},
    {"symbol": "BHARTIARTL", "name": "Bharti Airtel Limited"},
    {"symbol": "ITC", "name": "ITC Limited"},
    {"symbol": "LT", "name": "Larsen & Toubro Limited"},
    {"symbol": "HINDUNILVR", "name": "Hindustan Unilever Limited"},
    {"symbol": "TATAMOTORS", "name": "Tata Motors Limited"},
    {"symbol": "AXISBANK", "name": "Axis Bank Limited"},
    {"symbol": "KOTAKBANK", "name": "Kotak Mahindra Bank Limited"},
    {"symbol": "SUNPHARMA", "name": "Sun Pharmaceutical Industries Limited"},
    {"symbol": "MARUTI", "name": "Maruti Suzuki India Limited"},
    {"symbol": "WIPRO", "name": "Wipro Limited"},
    {"symbol": "BAJFINANCE", "name": "Bajaj Finance Limited"},
    {"symbol": "ADANIENT", "name": "Adani Enterprises Limited"},
    {"symbol": "ZOMATO", "name": "Zomato Limited"},
    {"symbol": "HAL", "name": "Hindustan Aeronautics Limited"},
]

_STOCK_CACHE: list[dict[str, str]] | None = None
_QUOTE_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
QUOTE_CACHE_TTL = 120  # seconds


def _safe_float(val: Any) -> float | None:
    """Convert a value to finite float, or return None."""
    if val is None:
        return None
    try:
        num = float(val)
        return num if math.isfinite(num) else None
    except (TypeError, ValueError):
        return None


def _parse_nse_csv(raw_text: str) -> list[dict[str, str]]:
    """Parse NSE EQUITY_L.csv text into sorted symbol/name records."""
    reader = csv.DictReader(io.StringIO(raw_text))
    stocks: list[dict[str, str]] = []
    seen: set[str] = set()
    for row in reader:
        symbol = (row.get("SYMBOL") or "").strip().upper()
        name = (row.get("NAME OF COMPANY") or "").strip()
        series = (row.get(" SERIES") or row.get("SERIES") or "").strip().upper()
        if not symbol or symbol in seen:
            continue
        if series and series not in {"EQ", "BE", "BZ", "SM"}:
            continue
        seen.add(symbol)
        stocks.append({"symbol": symbol, "name": name or symbol})
    stocks.sort(key=lambda item: item["symbol"])
    return stocks


def get_nse_stocks(force_refresh: bool = False) -> list[dict[str, str]]:
    """Return all NSE-listed equities using an in-memory cache (no local disk CSV)."""
    global _STOCK_CACHE
    if _STOCK_CACHE is not None and not force_refresh:
        return _STOCK_CACHE

    try:
        resp = requests.get(
            NSE_EQUITY_URL,
            headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"},
            timeout=12,
        )
        if resp.status_code == 200 and "SYMBOL" in resp.text[:300]:
            parsed = _parse_nse_csv(resp.text)
            if parsed:
                _STOCK_CACHE = parsed
                return _STOCK_CACHE
    except requests.RequestException:
        pass

    _STOCK_CACHE = FALLBACK_STOCKS
    return _STOCK_CACHE


def compute_rsi(close_series: pd.Series, period: int = 14) -> float | None:
    """Compute latest Wilder-smoothed RSI(14) from closing prices."""
    if close_series is None or len(close_series) < period + 1:
        return None
    delta = close_series.diff().dropna()
    gain = delta.clip(lower=0)
    loss = -delta.clip(upper=0)
    avg_gain = gain.ewm(alpha=1 / period, min_periods=period, adjust=False).mean()
    avg_loss = loss.ewm(alpha=1 / period, min_periods=period, adjust=False).mean()
    last_loss = _safe_float(avg_loss.iloc[-1])
    last_gain = _safe_float(avg_gain.iloc[-1])
    if last_gain is None or last_loss is None:
        return None
    if last_loss == 0:
        return 100.0
    rs = last_gain / last_loss
    return round(100.0 - (100.0 / (1.0 + rs)), 2)


def _pct_return(close_series: pd.Series, trading_days: int) -> float | None:
    """Calculate percentage return over the given number of trading days."""
    if close_series is None or len(close_series) <= trading_days:
        return None
    start_val = _safe_float(close_series.iloc[-trading_days - 1])
    end_val = _safe_float(close_series.iloc[-1])
    if not start_val or start_val == 0 or end_val is None:
        return None
    return round(((end_val - start_val) / start_val) * 100.0, 2)


def fetch_stock_bundle(symbol: str, period: str = "1y") -> dict[str, Any]:
    """Fetch quote, fundamentals, technical indicators, and chart series for an NSE ticker."""
    clean_symbol = symbol.strip().upper().removesuffix(".NS")
    yf_symbol = f"{clean_symbol}.NS"
    cache_key = f"{yf_symbol}:{period}"
    now = time.time()

    cached = _QUOTE_CACHE.get(cache_key)
    if cached and (now - cached[0]) < QUOTE_CACHE_TTL:
        return cached[1]

    ticker = yf.Ticker(yf_symbol)
    info = ticker.info or {}

    hist_period = "2y" if period in {"1m", "3m", "6m", "1y"} else period
    hist = ticker.history(period=hist_period, interval="1d", auto_adjust=True)
    if hist is None or hist.empty:
        raise ValueError(f"No market data found on NSE for '{clean_symbol}'.")

    close = hist["Close"].dropna()
    volume = hist["Volume"].dropna() if "Volume" in hist else pd.Series(dtype=float)

    current_price = _safe_float(info.get("currentPrice")) or _safe_float(info.get("regularMarketPrice")) or _safe_float(close.iloc[-1])
    prev_close = _safe_float(info.get("previousClose")) or (_safe_float(close.iloc[-2]) if len(close) >= 2 else current_price)
    day_change = (current_price - prev_close) if (current_price is not None and prev_close is not None) else None
    day_change_pct = ((day_change / prev_close) * 100.0) if (day_change is not None and prev_close) else None

    sma_50 = _safe_float(close.rolling(50).mean().iloc[-1]) if len(close) >= 50 else None
    sma_200 = _safe_float(close.rolling(200).mean().iloc[-1]) if len(close) >= 200 else None
    rsi_14 = compute_rsi(close, 14)

    avg_vol_20 = _safe_float(volume.tail(20).mean()) if len(volume) >= 1 else None
    latest_vol = _safe_float(volume.iloc[-1]) if len(volume) >= 1 else _safe_float(info.get("volume"))
    vol_ratio = round(latest_vol / avg_vol_20, 2) if (latest_vol and avg_vol_20) else None

    high_52w = _safe_float(info.get("fiftyTwoWeekHigh")) or _safe_float(close.tail(252).max())
    low_52w = _safe_float(info.get("fiftyTwoWeekLow")) or _safe_float(close.tail(252).min())

    # Slice chart window according to requested period
    window_map = {"1m": 22, "3m": 65, "6m": 126, "1y": 252, "2y": 504, "5y": 1260}
    slice_len = window_map.get(period, 252)
    chart_df = hist.tail(slice_len).copy()
    chart_df["SMA50"] = hist["Close"].rolling(50).mean().reindex(chart_df.index)
    chart_df["SMA200"] = hist["Close"].rolling(200).mean().reindex(chart_df.index)

    chart_points = []
    for idx, row in chart_df.iterrows():
        chart_points.append({
            "date": idx.strftime("%Y-%m-%d"),
            "close": round(float(row["Close"]), 2) if pd.notna(row["Close"]) else None,
            "open": round(float(row["Open"]), 2) if pd.notna(row["Open"]) else None,
            "high": round(float(row["High"]), 2) if pd.notna(row["High"]) else None,
            "low": round(float(row["Low"]), 2) if pd.notna(row["Low"]) else None,
            "volume": int(row["Volume"]) if pd.notna(row["Volume"]) else 0,
            "sma50": round(float(row["SMA50"]), 2) if pd.notna(row["SMA50"]) else None,
            "sma200": round(float(row["SMA200"]), 2) if pd.notna(row["SMA200"]) else None,
        })

    # Convert Yahoo Finance ratios cleanly
    div_yield_raw = _safe_float(info.get("dividendYield"))
    # yfinance sometimes returns dividendYield already as percentage (e.g. 1.25) or decimal (0.0125)
    div_yield = None
    if div_yield_raw is not None:
        div_yield = round(div_yield_raw * 100, 2) if div_yield_raw < 0.25 else round(div_yield_raw, 2)

    roe_raw = _safe_float(info.get("returnOnEquity"))
    roa_raw = _safe_float(info.get("returnOnAssets"))
    op_margin_raw = _safe_float(info.get("operatingMargins"))
    profit_margin_raw = _safe_float(info.get("profitMargins"))
    rev_growth_raw = _safe_float(info.get("revenueGrowth"))
    earn_growth_raw = _safe_float(info.get("earningsGrowth"))
    dte_raw = _safe_float(info.get("debtToEquity"))

    bundle = {
        "symbol": clean_symbol,
        "yfSymbol": yf_symbol,
        "name": info.get("longName") or info.get("shortName") or clean_symbol,
        "sector": info.get("sector") or "N/A",
        "industry": info.get("industry") or "N/A",
        "currency": info.get("currency") or "INR",
        "exchange": "NSE",
        "summary": info.get("longBusinessSummary") or "",
        "price": {
            "current": round(current_price, 2) if current_price is not None else None,
            "previousClose": round(prev_close, 2) if prev_close is not None else None,
            "change": round(day_change, 2) if day_change is not None else None,
            "changePct": round(day_change_pct, 2) if day_change_pct is not None else None,
            "high52w": round(high_52w, 2) if high_52w is not None else None,
            "low52w": round(low_52w, 2) if low_52w is not None else None,
            "dayHigh": _safe_float(info.get("dayHigh")),
            "dayLow": _safe_float(info.get("dayLow")),
        },
        "kpis": {
            "marketCapCr": round(_safe_float(info.get("marketCap")) / 1e7, 2) if _safe_float(info.get("marketCap")) else None,
            "trailingPE": round(_safe_float(info.get("trailingPE")), 2) if _safe_float(info.get("trailingPE")) else None,
            "forwardPE": round(_safe_float(info.get("forwardPE")), 2) if _safe_float(info.get("forwardPE")) else None,
            "priceToBook": round(_safe_float(info.get("priceToBook")), 2) if _safe_float(info.get("priceToBook")) else None,
            "evToEbitda": round(_safe_float(info.get("enterpriseToEbitda")), 2) if _safe_float(info.get("enterpriseToEbitda")) else None,
            "pegRatio": round(_safe_float(info.get("pegRatio")), 2) if _safe_float(info.get("pegRatio")) else None,
            "epsTTM": round(_safe_float(info.get("trailingEps")), 2) if _safe_float(info.get("trailingEps")) else None,
            "dividendYieldPct": div_yield,
            "roePct": round(roe_raw * 100, 2) if roe_raw is not None else None,
            "roaPct": round(roa_raw * 100, 2) if roa_raw is not None else None,
            "operatingMarginPct": round(op_margin_raw * 100, 2) if op_margin_raw is not None else None,
            "profitMarginPct": round(profit_margin_raw * 100, 2) if profit_margin_raw is not None else None,
            "revenueGrowthPct": round(rev_growth_raw * 100, 2) if rev_growth_raw is not None else None,
            "earningsGrowthPct": round(earn_growth_raw * 100, 2) if earn_growth_raw is not None else None,
            "debtToEquity": round(dte_raw, 2) if dte_raw is not None else None,
            "currentRatio": round(_safe_float(info.get("currentRatio")), 2) if _safe_float(info.get("currentRatio")) else None,
            "freeCashFlowCr": round(_safe_float(info.get("freeCashflow")) / 1e7, 2) if _safe_float(info.get("freeCashflow")) else None,
            "totalDebtCr": round(_safe_float(info.get("totalDebt")) / 1e7, 2) if _safe_float(info.get("totalDebt")) else None,
            "totalCashCr": round(_safe_float(info.get("totalCash")) / 1e7, 2) if _safe_float(info.get("totalCash")) else None,
            "beta": round(_safe_float(info.get("beta")), 2) if _safe_float(info.get("beta")) is not None else None,
        },
        "technicals": {
            "rsi14": rsi_14,
            "sma50": round(sma_50, 2) if sma_50 is not None else None,
            "sma200": round(sma_200, 2) if sma_200 is not None else None,
            "latestVolume": int(latest_vol) if latest_vol is not None else None,
            "avgVolume20d": int(avg_vol_20) if avg_vol_20 is not None else None,
            "volumeRatio": vol_ratio,
            "return1M": _pct_return(close, 21),
            "return3M": _pct_return(close, 63),
            "return6M": _pct_return(close, 126),
            "return1Y": _pct_return(close, 252),
        },
        "chart": chart_points,
    }

    _QUOTE_CACHE[cache_key] = (now, bundle)
    return bundle
