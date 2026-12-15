"""Stock triage engine: scores Valuation, Profitability, Financial Health, and Momentum."""

from __future__ import annotations

from typing import Any


def _normalize_pillar(earned: float, possible: float, max_points: float = 25.0) -> float:
    """Scale earned points to 0..max_points, defaulting to 50% if no metrics were available."""
    if possible <= 0:
        return round(max_points * 0.5, 1)
    return round(min(max_points, max(0.0, (earned / possible) * max_points)), 1)


def _pillar_status(score: float, max_points: float = 25.0) -> tuple[str, str]:
    pct = (score / max_points) * 100.0
    if pct >= 72:
        return "Strong", "bullish"
    if pct >= 52:
        return "Fair", "neutral"
    if pct >= 34:
        return "Stretched", "caution"
    return "Weak", "bearish"


def _build_executive_summary(
    bundle: dict[str, Any],
    overall_score: float,
    verdict: str,
    pillars: list[tuple[str, float]],
) -> str:
    """Synthesize a concise executive summary paragraph from all stock metrics and triage pillars."""
    name = bundle.get("name") or bundle.get("symbol", "This stock")
    symbol = bundle.get("symbol", "")
    sector = bundle.get("sector") or "N/A"
    price_info = bundle.get("price", {})
    kpis = bundle.get("kpis", {})
    tech = bundle.get("technicals", {})

    cur_px = price_info.get("current")
    chg_pct = price_info.get("changePct")
    mcap = kpis.get("marketCapCr")
    high_52w = price_info.get("high52w")
    low_52w = price_info.get("low52w")

    px_part = f"trading at ₹{cur_px:,.2f}" if cur_px is not None else "currently tracked"
    if chg_pct is not None:
        sign = "+" if chg_pct >= 0 else ""
        px_part += f" ({sign}{chg_pct:.2f}% today)"
    mcap_part = f" with a market cap of ₹{mcap:,.0f} Cr" if mcap is not None else ""
    sector_part = f" in the {sector} sector" if sector and sector != "N/A" else ""

    sentence_1 = f"{name} (NSE: {symbol}){sector_part} is {px_part}{mcap_part}, earning an overall triage score of {overall_score}/100 ({verdict})."

    # Fundamentals sentence
    fund_bits: list[str] = []
    if kpis.get("trailingPE") is not None:
        fund_bits.append(f"Trailing P/E of {kpis['trailingPE']}x")
    if kpis.get("roePct") is not None:
        fund_bits.append(f"ROE of {kpis['roePct']}%")
    if kpis.get("operatingMarginPct") is not None:
        fund_bits.append(f"operating margin of {kpis['operatingMarginPct']}%")
    if kpis.get("debtToEquity") is not None:
        fund_bits.append(f"Debt/Equity of {kpis['debtToEquity']}%")
    if kpis.get("freeCashFlowCr") is not None:
        fund_bits.append(f"Free Cash Flow of ₹{kpis['freeCashFlowCr']:,.0f} Cr")

    sentence_2 = (
        f"On fundamentals, it carries a {', '.join(fund_bits[:4])}."
        if fund_bits
        else "Fundamental ratio coverage is currently partial for this equity."
    )

    # Technicals & 52W range sentence
    tech_bits: list[str] = []
    if cur_px and low_52w and high_52w and high_52w > low_52w:
        pos_pct = ((cur_px - low_52w) / (high_52w - low_52w)) * 100.0
        tech_bits.append(f"sits at {pos_pct:.0f}% of its 52-week range (₹{low_52w:,.2f}–₹{high_52w:,.2f})")
    if tech.get("sma50") and tech.get("sma200") and cur_px:
        if cur_px > tech["sma50"] > tech["sma200"]:
            tech_bits.append("remains in a bullish uptrend above both 50-DMA and 200-DMA")
        elif cur_px < tech["sma50"] and cur_px < tech["sma200"]:
            tech_bits.append("is trading below both its 50-DMA and 200-DMA")
        else:
            tech_bits.append("is consolidating between its 50-DMA and 200-DMA")
    if tech.get("rsi14") is not None:
        tech_bits.append(f"shows an RSI(14) of {tech['rsi14']}")
    if tech.get("return1Y") is not None:
        sign = "+" if tech["return1Y"] >= 0 else ""
        tech_bits.append(f"has delivered a 1-year return of {sign}{tech['return1Y']}%")

    selected_tech = tech_bits[:3]
    if len(selected_tech) > 1:
        tech_phrase = ", ".join(selected_tech[:-1]) + f", and {selected_tech[-1]}"
    elif selected_tech:
        tech_phrase = selected_tech[0]
    else:
        tech_phrase = ""

    strongest = max(pillars, key=lambda p: p[1])
    weakest = min(pillars, key=lambda p: p[1])
    sentence_3 = f"Technically, the stock {tech_phrase}." if tech_phrase else ""
    sentence_4 = f"Across the four triage pillars, {strongest[0]} leads ({strongest[1]}/25) while {weakest[0]} is the relative laggard ({weakest[1]}/25)."

    return " ".join(s for s in [sentence_1, sentence_2, sentence_3, sentence_4] if s)


def evaluate_stock_triage(bundle: dict[str, Any]) -> dict[str, Any]:
    """Compute 4-pillar triage score, verdict, and actionable signals from a stock bundle."""
    price_info = bundle.get("price", {})
    kpis = bundle.get("kpis", {})
    tech = bundle.get("technicals", {})
    sector = (bundle.get("sector") or "").lower()
    is_financial = "financial" in sector or "bank" in (bundle.get("industry") or "").lower()

    bullish: list[str] = []
    watchouts: list[str] = []
    risks: list[str] = []

    # 1. VALUATION PILLAR
    val_earned = 0.0
    val_possible = 0.0

    pe = kpis.get("trailingPE")
    fpe = kpis.get("forwardPE")
    pb = kpis.get("priceToBook")
    ev_ebitda = kpis.get("evToEbitda")
    div_yield = kpis.get("dividendYieldPct")

    if pe is not None:
        val_possible += 10
        if pe <= 0:
            risks.append(f"Negative or zero Trailing P/E ({pe}) indicates current losses.")
        elif pe < 18:
            val_earned += 10
            bullish.append(f"Attractive Trailing P/E of {pe}x (below 18x value threshold).")
        elif pe <= 30:
            val_earned += 6.5
            watchouts.append(f"Moderate Trailing P/E of {pe}x — fairly valued for quality growth.")
        elif pe <= 45:
            val_earned += 3
            watchouts.append(f"Elevated Trailing P/E of {pe}x leaves limited margin of safety.")
        else:
            risks.append(f"Expensive Trailing P/E of {pe}x (>45x) prices in aggressive growth.")

    if fpe is not None and pe is not None and pe > 0:
        val_possible += 5
        if fpe < pe * 0.9:
            val_earned += 5
            bullish.append(f"Forward P/E ({fpe}x) is lower than Trailing P/E ({pe}x), implying earnings expansion.")
        elif fpe <= pe * 1.05:
            val_earned += 3
        else:
            val_earned += 1
            watchouts.append(f"Forward P/E ({fpe}x) exceeds Trailing P/E ({pe}x), hinting at near-term earnings pressure.")

    if pb is not None:
        val_possible += 5
        pb_good = 2.5 if is_financial else 3.5
        pb_high = 4.5 if is_financial else 8.0
        if pb <= pb_good:
            val_earned += 5
        elif pb <= pb_high:
            val_earned += 2.8
        else:
            val_earned += 0.5
            watchouts.append(f"High Price-to-Book ratio ({pb}x).")

    if ev_ebitda is not None and not is_financial:
        val_possible += 5
        if ev_ebitda <= 12:
            val_earned += 5
        elif ev_ebitda <= 22:
            val_earned += 3
        else:
            val_earned += 1

    if div_yield is not None and div_yield >= 1.5:
        bullish.append(f"Healthy dividend yield of {div_yield}% provides downside cushion.")

    val_score = _normalize_pillar(val_earned, val_possible)
    val_status, val_tone = _pillar_status(val_score)

    # 2. PROFITABILITY & GROWTH PILLAR
    prof_earned = 0.0
    prof_possible = 0.0

    roe = kpis.get("roePct")
    op_margin = kpis.get("operatingMarginPct")
    net_margin = kpis.get("profitMarginPct")
    rev_growth = kpis.get("revenueGrowthPct")
    earn_growth = kpis.get("earningsGrowthPct")

    if roe is not None:
        prof_possible += 8
        if roe >= 18:
            prof_earned += 8
            bullish.append(f"Strong Return on Equity (ROE) at {roe}% (>18% benchmark).")
        elif roe >= 12:
            prof_earned += 5.5
        elif roe >= 6:
            prof_earned += 3
            watchouts.append(f"Sub-12% ROE ({roe}%) suggests modest capital efficiency.")
        else:
            risks.append(f"Weak ROE ({roe}%) indicates poor return on shareholder capital.")

    if op_margin is not None:
        prof_possible += 6
        if op_margin >= 18:
            prof_earned += 6
            bullish.append(f"High operating margin ({op_margin}%) reflects pricing power.")
        elif op_margin >= 10:
            prof_earned += 4
        elif op_margin >= 0:
            prof_earned += 1.5
        else:
            risks.append(f"Negative operating margin ({op_margin}%).")

    if net_margin is not None:
        prof_possible += 4
        if net_margin >= 12:
            prof_earned += 4
        elif net_margin >= 5:
            prof_earned += 2.5
        elif net_margin < 0:
            risks.append(f"Net loss margin of {net_margin}%.")

    if rev_growth is not None:
        prof_possible += 4
        if rev_growth >= 12:
            prof_earned += 4
            bullish.append(f"Solid YoY revenue growth of {rev_growth}%.")
        elif rev_growth >= 4:
            prof_earned += 2.5
        elif rev_growth < 0:
            watchouts.append(f"Revenue contraction of {rev_growth}% YoY.")

    if earn_growth is not None:
        prof_possible += 3
        if earn_growth >= 15:
            prof_earned += 3
            bullish.append(f"Earnings growing briskly at {earn_growth}% YoY.")
        elif earn_growth >= 0:
            prof_earned += 1.8
        else:
            risks.append(f"Earnings declined {earn_growth}% YoY.")

    prof_score = _normalize_pillar(prof_earned, prof_possible)
    prof_status, prof_tone = _pillar_status(prof_score)

    # 3. FINANCIAL HEALTH & RISK PILLAR
    health_earned = 0.0
    health_possible = 0.0

    dte = kpis.get("debtToEquity")
    curr_ratio = kpis.get("currentRatio")
    fcf = kpis.get("freeCashFlowCr")
    beta = kpis.get("beta")
    current_px = price_info.get("current")
    high_52w = price_info.get("high52w")

    if dte is not None and not is_financial:
        health_possible += 8
        # yfinance debtToEquity is in percentage (e.g., 45.2 means 0.45x)
        if dte <= 40:
            health_earned += 8
            bullish.append(f"Conservative leverage with Debt/Equity at {dte}%.")
        elif dte <= 100:
            health_earned += 5
        elif dte <= 180:
            health_earned += 2
            watchouts.append(f"Moderate-to-high Debt/Equity ({dte}%) increases interest sensitivity.")
        else:
            risks.append(f"Heavy debt load: Debt/Equity at {dte}%.")

    if curr_ratio is not None and not is_financial:
        health_possible += 5
        if curr_ratio >= 1.5:
            health_earned += 5
        elif curr_ratio >= 1.0:
            health_earned += 3.2
        else:
            health_earned += 1
            risks.append(f"Current Ratio below 1.0 ({curr_ratio}) signals tight short-term liquidity.")

    if fcf is not None and not is_financial:
        health_possible += 6
        if fcf > 0:
            health_earned += 6
            bullish.append(f"Positive Free Cash Flow of ₹{fcf:,.0f} Cr supports self-funded growth.")
        else:
            risks.append(f"Negative Free Cash Flow (₹{fcf:,.0f} Cr).")

    if beta is not None:
        health_possible += 3
        if beta <= 1.05:
            health_earned += 3
        elif beta <= 1.35:
            health_earned += 1.8
        else:
            health_earned += 0.5
            watchouts.append(f"High Beta ({beta}) means sharper swings than NIFTY 50.")

    if current_px and high_52w and high_52w > 0:
        health_possible += 3
        drawdown_pct = ((current_px - high_52w) / high_52w) * 100.0
        if drawdown_pct >= -12:
            health_earned += 3
        elif drawdown_pct >= -25:
            health_earned += 2
            watchouts.append(f"Trading {abs(drawdown_pct):.1f}% below its 52-week high (₹{high_52w:,.2f}).")
        else:
            health_earned += 0.8
            risks.append(f"Deep drawdown: {abs(drawdown_pct):.1f}% below 52-week high (₹{high_52w:,.2f}).")

    health_score = _normalize_pillar(health_earned, health_possible)
    health_status, health_tone = _pillar_status(health_score)

    # 4. TECHNICAL & MOMENTUM PILLAR
    mom_earned = 0.0
    mom_possible = 0.0

    sma50 = tech.get("sma50")
    sma200 = tech.get("sma200")
    rsi = tech.get("rsi14")
    ret_1y = tech.get("return1Y")
    vol_ratio = tech.get("volumeRatio")

    if current_px and sma50 and sma200:
        mom_possible += 10
        if current_px > sma50 > sma200:
            mom_earned += 10
            bullish.append(f"Bullish trend alignment: Price (₹{current_px:,.2f}) > 50-DMA (₹{sma50:,.2f}) > 200-DMA (₹{sma200:,.2f}).")
        elif current_px > sma200:
            mom_earned += 6.5
            watchouts.append(f"Above 200-DMA (₹{sma200:,.2f}) but below 50-DMA (₹{sma50:,.2f}) — short-term consolidation.")
        elif current_px > sma50:
            mom_earned += 4.5
            watchouts.append(f"Reclaiming 50-DMA (₹{sma50:,.2f}), still below 200-DMA (₹{sma200:,.2f}).")
        else:
            mom_earned += 1
            risks.append(f"Bearish trend: trading below both 50-DMA (₹{sma50:,.2f}) and 200-DMA (₹{sma200:,.2f}).")

    if rsi is not None:
        mom_possible += 6
        if 45 <= rsi <= 65:
            mom_earned += 6
            bullish.append(f"Healthy RSI(14) at {rsi} — balanced momentum without overheating.")
        elif 30 <= rsi < 45:
            mom_earned += 4
            watchouts.append(f"RSI(14) at {rsi} indicates cooling momentum near support.")
        elif rsi < 30:
            mom_earned += 3.5
            watchouts.append(f"Oversold RSI(14) at {rsi} (<30) — watch for reversal confirmation.")
        elif rsi > 70:
            mom_earned += 2.5
            watchouts.append(f"Overbought RSI(14) at {rsi} (>70) — prone to short-term pullback.")
        else:
            mom_earned += 4.5

    if ret_1y is not None:
        mom_possible += 6
        if ret_1y >= 15:
            mom_earned += 6
            bullish.append(f"Strong 1-year return of +{ret_1y}%.")
        elif ret_1y >= 0:
            mom_earned += 3.8
        else:
            mom_earned += 1
            risks.append(f"Negative 1-year return of {ret_1y}%.")

    if vol_ratio is not None:
        mom_possible += 3
        if vol_ratio >= 1.2:
            mom_earned += 3
        elif vol_ratio >= 0.7:
            mom_earned += 2
        else:
            mom_earned += 1

    mom_score = _normalize_pillar(mom_earned, mom_possible)
    mom_status, mom_tone = _pillar_status(mom_score)

    overall_score = round(val_score + prof_score + health_score + mom_score, 1)

    if overall_score >= 72:
        verdict = "Strong Buy / Accumulate"
        verdict_tone = "bullish"
        verdict_note = "Favorable blend of fundamentals, balance-sheet resilience, and trend support."
    elif overall_score >= 55:
        verdict = "Hold / Watchlist"
        verdict_tone = "neutral"
        verdict_note = "Balanced profile with both strengths and watchouts; wait for better entry or catalyst."
    elif overall_score >= 40:
        verdict = "Caution / Stretch"
        verdict_tone = "caution"
        verdict_note = "Multiple valuation, margin, or trend headwinds warrant careful position sizing."
    else:
        verdict = "High Risk / Avoid"
        verdict_tone = "bearish"
        verdict_note = "Significant fundamental or technical red flags detected across pillars."

    exec_summary = _build_executive_summary(
        bundle=bundle,
        overall_score=overall_score,
        verdict=verdict,
        pillars=[
            ("Valuation", val_score),
            ("Profitability & Growth", prof_score),
            ("Financial Health & Risk", health_score),
            ("Technical & Momentum", mom_score),
        ],
    )

    return {
        "overallScore": overall_score,
        "verdict": verdict,
        "verdictTone": verdict_tone,
        "verdictNote": verdict_note,
        "executiveSummary": exec_summary,
        "pillars": [
            {
                "id": "valuation",
                "name": "Valuation",
                "score": val_score,
                "maxScore": 25,
                "status": val_status,
                "tone": val_tone,
            },
            {
                "id": "profitability",
                "name": "Profitability & Growth",
                "score": prof_score,
                "maxScore": 25,
                "status": prof_status,
                "tone": prof_tone,
            },
            {
                "id": "health",
                "name": "Financial Health & Risk",
                "score": health_score,
                "maxScore": 25,
                "status": health_status,
                "tone": health_tone,
            },
            {
                "id": "momentum",
                "name": "Technical & Momentum",
                "score": mom_score,
                "maxScore": 25,
                "status": mom_status,
                "tone": mom_tone,
            },
        ],
        "signals": {
            "bullish": bullish[:6],
            "watchouts": watchouts[:6],
            "risks": risks[:6],
        },
    }
