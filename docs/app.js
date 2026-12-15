(() => {
  const state = {
    allStocks: [],
    snapshots: null,
    filteredStocks: [],
    activeIndex: -1,
    selectedSymbol: "RELIANCE",
    period: "1y",
    chartInstance: null,
    currentBundle: null,
    chatBySymbol: {},
    isChatting: false,
    provider: "gemini",
    model: "gemini-flash-lite-latest",
    apiKey: "",
  };

  const els = {
    universeCount: document.getElementById("universeCount"),
    themeToggle: document.getElementById("themeToggle"),
    workspaceLayout: document.getElementById("workspaceLayout"),
    aiSidebar: document.getElementById("aiSidebar"),
    chatFab: document.getElementById("chatFab"),
    chatCloseBtn: document.getElementById("chatCloseBtn"),
    chatSettingsBtn: document.getElementById("chatSettingsBtn"),
    chatConfigPanel: document.getElementById("chatConfigPanel"),
    chatActivePanel: document.getElementById("chatActivePanel"),
    providerSelect: document.getElementById("providerSelect"),
    modelSelect: document.getElementById("modelSelect"),
    customModelLabel: document.getElementById("customModelLabel"),
    modelInput: document.getElementById("modelInput"),
    comboboxWrap: document.getElementById("comboboxWrap"),
    stockSearch: document.getElementById("stockSearch"),
    dropdownToggle: document.getElementById("dropdownToggle"),
    stockDropdown: document.getElementById("stockDropdown"),
    quickChips: document.getElementById("quickChips"),
    loadingBanner: document.getElementById("loadingBanner"),
    errorBanner: document.getElementById("errorBanner"),
    dashboardContent: document.getElementById("dashboardContent"),
    chatStockContext: document.getElementById("chatStockContext"),
    chatQuotaBadge: document.getElementById("chatQuotaBadge"),
    apiKeyInput: document.getElementById("apiKeyInput"),
    saveKeyBtn: document.getElementById("saveKeyBtn"),
    chatQuickPrompts: document.getElementById("chatQuickPrompts"),
    chatMessages: document.getElementById("chatMessages"),
    chatForm: document.getElementById("chatForm"),
    chatInput: document.getElementById("chatInput"),
    chatSendBtn: document.getElementById("chatSendBtn"),
    heroSymbol: document.getElementById("heroSymbol"),
    heroSector: document.getElementById("heroSector"),
    heroName: document.getElementById("heroName"),
    heroPrice: document.getElementById("heroPrice"),
    heroChange: document.getElementById("heroChange"),
    low52w: document.getElementById("low52w"),
    high52w: document.getElementById("high52w"),
    rangeFill: document.getElementById("rangeFill"),
    rangeMarker: document.getElementById("rangeMarker"),
    miniMcap: document.getElementById("miniMcap"),
    miniPE: document.getElementById("miniPE"),
    miniROE: document.getElementById("miniROE"),
    miniRSI: document.getElementById("miniRSI"),
    mini1Y: document.getElementById("mini1Y"),
    verdictBadge: document.getElementById("verdictBadge"),
    overallScore: document.getElementById("overallScore"),
    verdictNote: document.getElementById("verdictNote"),
    pillarList: document.getElementById("pillarList"),
    bullishList: document.getElementById("bullishList"),
    watchoutList: document.getElementById("watchoutList"),
    riskList: document.getElementById("riskList"),
    timeframeGroup: document.getElementById("timeframeGroup"),
    priceChart: document.getElementById("priceChart"),
    valuationKpis: document.getElementById("valuationKpis"),
    profitabilityKpis: document.getElementById("profitabilityKpis"),
    healthKpis: document.getElementById("healthKpis"),
    technicalKpis: document.getElementById("technicalKpis"),
    companySummary: document.getElementById("companySummary"),
  };

  const fmtNum = (val, decimals = 2) => {
    if (val === null || val === undefined || Number.isNaN(val)) return "N/A";
    return Number(val).toLocaleString("en-IN", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  };
  const fmtInr = (val) => (val === null || val === undefined ? "N/A" : `₹${fmtNum(val, 2)}`);
  const fmtPct = (val) => {
    if (val === null || val === undefined) return "N/A";
    return `${val > 0 ? "+" : ""}${fmtNum(val, 2)}%`;
  };
  const fmtCr = (val) => (val === null || val === undefined ? "N/A" : `₹${fmtNum(val, 0)} Cr`);
  const fmtVol = (val) => {
    if (val === null || val === undefined) return "N/A";
    if (val >= 1e7) return `${(val / 1e7).toFixed(2)} Cr`;
    if (val >= 1e5) return `${(val / 1e5).toFixed(2)} L`;
    return Number(val).toLocaleString("en-IN");
  };

  async function loadStockUniverse() {
    try {
      const res = await fetch("./data/nse_stocks.json");
      if (!res.ok) throw new Error("Failed to load NSE stock list");
      state.allStocks = await res.json();
      els.universeCount.textContent = `${state.allStocks.length.toLocaleString("en-IN")} NSE Equities · GitHub Pages`;
      filterDropdown("");
    } catch (err) {
      els.universeCount.textContent = "NSE List Unavailable";
      console.error(err);
    }
  }

  function filterDropdown(query) {
    const q = (query || "").trim().toLowerCase();
    if (!q) {
      state.filteredStocks = state.allStocks.slice(0, 80);
    } else {
      const prefix = [];
      const contains = [];
      for (const s of state.allStocks) {
        const sym = s.symbol.toLowerCase();
        const name = s.name.toLowerCase();
        if (sym.startsWith(q)) prefix.push(s);
        else if (sym.includes(q) || name.includes(q)) contains.push(s);
        if (prefix.length + contains.length >= 100) break;
      }
      state.filteredStocks = prefix.concat(contains).slice(0, 80);
    }
    state.activeIndex = state.filteredStocks.length > 0 ? 0 : -1;
    renderDropdown();
  }

  function renderDropdown() {
    els.stockDropdown.innerHTML = "";
    if (state.filteredStocks.length === 0) {
      els.stockDropdown.innerHTML = `<li class="dropdown-item"><span class="muted">No matching NSE symbol found</span></li>`;
      return;
    }
    state.filteredStocks.forEach((stock, idx) => {
      const li = document.createElement("li");
      li.className = `dropdown-item${idx === state.activeIndex ? " active" : ""}`;
      li.innerHTML = `<span class="sym">${stock.symbol}</span><span class="cname">${stock.name}</span>`;
      li.addEventListener("mousedown", (e) => {
        e.preventDefault();
        selectStock(stock.symbol, stock.name);
      });
      els.stockDropdown.appendChild(li);
    });
  }

  function openDropdown() { els.stockDropdown.classList.remove("hidden"); }
  function closeDropdown() { els.stockDropdown.classList.add("hidden"); }

  function selectStock(symbol, name = "") {
    const clean = symbol.trim().toUpperCase();
    if (!clean) return;
    state.selectedSymbol = clean;
    const match = state.allStocks.find((s) => s.symbol === clean);
    const displayName = name || (match ? match.name : "");
    els.stockSearch.value = displayName ? `${clean} — ${displayName}` : clean;
    closeDropdown();
    els.quickChips.querySelectorAll(".chip").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.symbol === clean);
    });
    loadTriage(clean, state.period, displayName);
  }

  async function loadSnapshots() {
    if (state.snapshots) return state.snapshots;
    try {
      const res = await fetch("./data/snapshots.json");
      if (res.ok) {
        state.snapshots = await res.json();
        return state.snapshots;
      }
    } catch (_) {
      // ignore
    }
    state.snapshots = {};
    return state.snapshots;
  }

  async function fetchYahooChart(yfSymbol, range) {
    const targetUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yfSymbol)}?range=${range}&interval=1d`;
    try {
      const controller = new AbortController();
      const id = setTimeout(() => controller.abort(), 6000);
      const res = await fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(targetUrl)}`, { signal: controller.signal });
      clearTimeout(id);
      if (res.ok) {
        const wrapper = await res.json();
        const json = JSON.parse(wrapper.contents || "{}");
        const result = json?.chart?.result?.[0];
        if (result && result.timestamp && result.indicators?.quote?.[0]?.close) {
          return result;
        }
      }
    } catch (_) {
      // fall through
    }
    const available = Object.keys(state.snapshots || {}).join(", ");
    throw new Error(`Live browser proxy unavailable for ${yfSymbol}. Try the preloaded NIFTY stocks (${available}) or run the local FastAPI backend for all 2,651 NSE stocks.`);
  }

  function computeRsi(closes, period = 14) {
    if (closes.length < period + 1) return null;
    let avgGain = 0;
    let avgLoss = 0;
    for (let i = 1; i <= period; i++) {
      const diff = closes[i] - closes[i - 1];
      if (diff >= 0) avgGain += diff;
      else avgLoss += -diff;
    }
    avgGain /= period;
    avgLoss /= period;
    for (let i = period + 1; i < closes.length; i++) {
      const diff = closes[i] - closes[i - 1];
      const g = diff >= 0 ? diff : 0;
      const l = diff < 0 ? -diff : 0;
      avgGain = (avgGain * (period - 1) + g) / period;
      avgLoss = (avgLoss * (period - 1) + l) / period;
    }
    if (avgLoss === 0) return 100;
    const rs = avgGain / avgLoss;
    return Number((100 - 100 / (1 + rs)).toFixed(2));
  }

  function pctReturn(closes, days) {
    if (closes.length <= days) return null;
    const start = closes[closes.length - 1 - days];
    const end = closes[closes.length - 1];
    if (!start) return null;
    return Number((((end - start) / start) * 100).toFixed(2));
  }

  function buildBrowserBundle(symbol, companyName, period, yahooResult) {
    const meta = yahooResult.meta || {};
    const timestamps = yahooResult.timestamp || [];
    const quote = yahooResult.indicators.quote[0] || {};
    const rawCloses = quote.close || [];
    const rawVols = quote.volume || [];

    const rows = [];
    for (let i = 0; i < timestamps.length; i++) {
      if (rawCloses[i] != null) {
        rows.push({
          date: new Date(timestamps[i] * 1000).toISOString().slice(0, 10),
          close: Number(rawCloses[i].toFixed(2)),
          volume: rawVols[i] || 0,
        });
      }
    }
    if (rows.length === 0) throw new Error(`No price history available for ${symbol}.`);

    const closes = rows.map((r) => r.close);
    const vols = rows.map((r) => r.volume);
    const current = meta.regularMarketPrice ?? closes[closes.length - 1];
    const prevClose = meta.chartPreviousClose ?? (closes.length >= 2 ? closes[closes.length - 2] : current);
    const change = Number((current - prevClose).toFixed(2));
    const changePct = prevClose ? Number(((change / prevClose) * 100).toFixed(2)) : 0;

    const smaAt = (idx, win) => {
      if (idx + 1 < win) return null;
      let sum = 0;
      for (let j = idx - win + 1; j <= idx; j++) sum += closes[j];
      return Number((sum / win).toFixed(2));
    };

    const windowMap = { "1m": 22, "3m": 65, "6m": 126, "1y": 252, "2y": 504, "5y": 1260 };
    const sliceLen = windowMap[period] || 252;
    const startIdx = Math.max(0, rows.length - sliceLen);
    const chart = [];
    for (let i = startIdx; i < rows.length; i++) {
      chart.push({
        date: rows[i].date,
        close: rows[i].close,
        sma50: smaAt(i, 50),
        sma200: smaAt(i, 200),
      });
    }

    const sma50 = smaAt(rows.length - 1, 50);
    const sma200 = smaAt(rows.length - 1, 200);
    const rsi14 = computeRsi(closes, 14);
    const high52w = meta.fiftyTwoWeekHigh ?? Math.max(...closes.slice(-252));
    const low52w = meta.fiftyTwoWeekLow ?? Math.min(...closes.slice(-252));
    const latestVol = vols[vols.length - 1] || null;
    const avgVol20 = vols.slice(-20).reduce((a, b) => a + b, 0) / Math.min(20, vols.length);
    const volRatio = latestVol && avgVol20 ? Number((latestVol / avgVol20).toFixed(2)) : null;

    const ret1M = pctReturn(closes, 21);
    const ret3M = pctReturn(closes, 63);
    const ret6M = pctReturn(closes, 126);
    const ret1Y = pctReturn(closes, 252);

    // Triage scoring in browser
    const bullish = [];
    const watchouts = [];
    const risks = [];

    let momEarned = 0;
    let momPossible = 0;
    if (sma50 && sma200) {
      momPossible += 10;
      if (current > sma50 && sma50 > sma200) {
        momEarned += 10;
        bullish.push(`Bullish trend: Price (₹${current.toFixed(2)}) > 50-DMA (₹${sma50}) > 200-DMA (₹${sma200}).`);
      } else if (current > sma200) {
        momEarned += 6.5;
        watchouts.push(`Above 200-DMA (₹${sma200}) but below 50-DMA (₹${sma50}).`);
      } else {
        momEarned += 1;
        risks.push(`Bearish trend: trading below both 50-DMA (₹${sma50}) and 200-DMA (₹${sma200}).`);
      }
    }
    if (rsi14 !== null) {
      momPossible += 6;
      if (rsi14 >= 45 && rsi14 <= 65) {
        momEarned += 6;
        bullish.push(`Healthy RSI(14) at ${rsi14} — balanced momentum.`);
      } else if (rsi14 < 30) {
        momEarned += 3.5;
        watchouts.push(`Oversold RSI(14) at ${rsi14} (<30).`);
      } else if (rsi14 > 70) {
        momEarned += 2.5;
        watchouts.push(`Overbought RSI(14) at ${rsi14} (>70).`);
      } else {
        momEarned += 4;
        watchouts.push(`RSI(14) at ${rsi14} shows cooling momentum.`);
      }
    }
    if (ret1Y !== null) {
      momPossible += 6;
      if (ret1Y >= 15) {
        momEarned += 6;
        bullish.push(`Strong 1-year return of +${ret1Y}%.`);
      } else if (ret1Y >= 0) {
        momEarned += 3.8;
      } else {
        momEarned += 1;
        risks.push(`Negative 1-year return of ${ret1Y}%.`);
      }
    }
    const momScore = momPossible ? Number(((momEarned / momPossible) * 25).toFixed(1)) : 12.5;

    let ddScore = 15;
    if (high52w) {
      const dd = ((current - high52w) / high52w) * 100;
      if (dd >= -10) {
        ddScore = 22;
        bullish.push(`Trading near 52-week high (₹${high52w.toFixed(2)}).`);
      } else if (dd >= -25) {
        ddScore = 15;
        watchouts.push(`Trading ${Math.abs(dd).toFixed(1)}% below 52-week high (₹${high52w.toFixed(2)}).`);
      } else {
        ddScore = 8;
        risks.push(`Deep drawdown: ${Math.abs(dd).toFixed(1)}% below 52-week high.`);
      }
    }
    if (volRatio && volRatio >= 1.2) {
      bullish.push(`Above-average trading volume (${volRatio}x 20D avg).`);
    }

    const overallScore = Number((momScore * 2 + ddScore * 2).toFixed(1));
    let verdict = "Hold / Watchlist";
    let verdictTone = "neutral";
    if (overallScore >= 72) { verdict = "Strong Buy / Accumulate"; verdictTone = "bullish"; }
    else if (overallScore < 40) { verdict = "High Risk / Avoid"; verdictTone = "bearish"; }
    else if (overallScore < 55) { verdict = "Caution / Stretch"; verdictTone = "caution"; }

    const toneOf = (s) => (s >= 18 ? ["Strong", "bullish"] : s >= 13 ? ["Fair", "neutral"] : s >= 8.5 ? ["Stretched", "caution"] : ["Weak", "bearish"]);
    const [mSt, mTn] = toneOf(momScore);
    const [hSt, hTn] = toneOf(ddScore);

    return {
      symbol,
      name: meta.longName || meta.shortName || companyName || symbol,
      sector: "NSE Equity",
      industry: "Live Browser Mode",
      summary: "Running in static GitHub Pages browser mode using live Yahoo Finance NSE market data. Run the FastAPI backend locally for full fundamental balance-sheet ratios (P/E, ROE, FCF, Debt/Equity).",
      price: { current, previousClose: prevClose, change, changePct, high52w, low52w },
      kpis: { marketCapCr: null, trailingPE: null, forwardPE: null, priceToBook: null, evToEbitda: null, epsTTM: null, dividendYieldPct: null, pegRatio: null, roePct: null, roaPct: null, operatingMarginPct: null, profitMarginPct: null, revenueGrowthPct: null, earningsGrowthPct: null, debtToEquity: null, currentRatio: null, freeCashFlowCr: null, totalCashCr: null, totalDebtCr: null, beta: null },
      technicals: { rsi14, sma50, sma200, latestVolume: latestVol, avgVolume20d: Math.round(avgVol20), volumeRatio: volRatio, return1M: ret1M, return3M: ret3M, return6M: ret6M, return1Y: ret1Y },
      triage: {
        overallScore,
        verdict,
        verdictTone,
        verdictNote: "Computed live from NSE price action, 50/200-DMA trend, RSI(14), and 52-week range position.",
        pillars: [
          { id: "momentum", name: "Technical & Momentum", score: momScore, maxScore: 25, status: mSt, tone: mTn },
          { id: "health", name: "52W Range & Volume", score: ddScore, maxScore: 25, status: hSt, tone: hTn },
        ],
        signals: { bullish, watchouts, risks },
      },
      chart,
    };
  }

  async function loadTriage(symbol, period, companyName = "") {
    const loadingText = els.loadingBanner.querySelector("span");
    const startedAt = Date.now();
    if (loadingText) loadingText.textContent = `Fetching live NSE quotes & triage for ${symbol}...`;
    const timer = setInterval(() => {
      if (loadingText) {
        const secs = Math.floor((Date.now() - startedAt) / 1000);
        loadingText.textContent = `Fetching live NSE quotes & triage for ${symbol}... ${secs}s`;
      }
    }, 1000);

    els.loadingBanner.classList.remove("hidden");
    els.errorBanner.classList.add("hidden");

    try {
      const snapshots = await loadSnapshots();
      let data;
      if (snapshots[symbol]) {
        const snap = snapshots[symbol];
        const windowMap = { "1m": 22, "3m": 65, "6m": 126, "1y": 252, "2y": 504, "5y": 1260 };
        const sliceLen = windowMap[period] || 252;
        data = { ...snap, chart: (snap.chart || []).slice(-sliceLen) };
      } else {
        const fetchRange = period === "5y" ? "5y" : "2y";
        const yahooRes = await fetchYahooChart(`${symbol}.NS`, fetchRange);
        data = buildBrowserBundle(symbol, companyName, period, yahooRes);
      }
      state.currentBundle = data;
      renderDashboard(data);
      els.dashboardContent.classList.remove("hidden");
    } catch (err) {
      els.errorBanner.textContent = err.message || "Failed to fetch live NSE stock data.";
      els.errorBanner.classList.remove("hidden");
    } finally {
      clearInterval(timer);
      els.loadingBanner.classList.add("hidden");
    }
  }

  function renderDashboard(data) {
    const { price, kpis, technicals, triage, chart } = data;
    els.chatStockContext.textContent = `Context: ${data.symbol} · ${fmtInr(price.current)} · ${triage.overallScore}/100 (${triage.verdict})`;
    renderChatMessages(data.symbol);

    els.heroSymbol.textContent = data.symbol;
    els.heroSector.textContent = `${data.sector} · ${data.industry}`;
    els.heroName.textContent = data.name;
    els.heroPrice.textContent = fmtInr(price.current);

    const chg = price.change ?? 0;
    els.heroChange.textContent = `${chg >= 0 ? "+" : ""}${fmtNum(chg, 2)} (${fmtPct(price.changePct)})`;
    els.heroChange.className = `hero-change ${chg >= 0 ? "pos" : "neg"}`;

    els.low52w.textContent = fmtInr(price.low52w);
    els.high52w.textContent = fmtInr(price.high52w);
    let posPct = 50;
    if (price.current && price.low52w != null && price.high52w != null && price.high52w > price.low52w) {
      posPct = Math.min(100, Math.max(0, ((price.current - price.low52w) / (price.high52w - price.low52w)) * 100));
    }
    els.rangeFill.style.width = `${posPct.toFixed(1)}%`;
    els.rangeMarker.style.left = `${posPct.toFixed(1)}%`;

    els.miniMcap.textContent = fmtCr(kpis.marketCapCr);
    els.miniPE.textContent = kpis.trailingPE != null ? `${fmtNum(kpis.trailingPE)}x` : "N/A";
    els.miniROE.textContent = kpis.roePct != null ? `${fmtNum(kpis.roePct)}%` : "N/A";
    els.miniRSI.textContent = technicals.rsi14 != null ? fmtNum(technicals.rsi14) : "N/A";
    els.mini1Y.textContent = fmtPct(technicals.return1Y);
    els.mini1Y.className = `mono ${(technicals.return1Y ?? 0) >= 0 ? "pos" : "neg"}`;

    els.verdictBadge.textContent = triage.verdict;
    els.verdictBadge.className = `verdict-badge tone-${triage.verdictTone}`;
    els.overallScore.textContent = triage.overallScore;
    els.verdictNote.textContent = triage.verdictNote;

    els.pillarList.innerHTML = "";
    triage.pillars.forEach((p) => {
      const pct = Math.round((p.score / p.maxScore) * 100);
      const row = document.createElement("div");
      row.className = "pillar-item";
      row.innerHTML = `
        <div class="pillar-head"><span>${p.name}</span><span class="mono"><strong>${p.score}</strong>/${p.maxScore} · ${p.status}</span></div>
        <div class="pillar-bar"><div class="pillar-fill fill-${p.tone}" style="width: ${pct}%"></div></div>
      `;
      els.pillarList.appendChild(row);
    });

    renderSignalList(els.bullishList, triage.signals.bullish, "No strong bullish signals flagged.");
    renderSignalList(els.watchoutList, triage.signals.watchouts, "No major watchouts flagged.");
    renderSignalList(els.riskList, triage.signals.risks, "No critical red flags detected.");
    renderChart(chart, data.symbol);

    renderKpiGrid(els.valuationKpis, [
      { label: "Market Cap", value: fmtCr(kpis.marketCapCr) },
      { label: "Trailing P/E", value: kpis.trailingPE != null ? `${fmtNum(kpis.trailingPE)}x` : "N/A" },
      { label: "Forward P/E", value: kpis.forwardPE != null ? `${fmtNum(kpis.forwardPE)}x` : "N/A" },
      { label: "Price / Book", value: kpis.priceToBook != null ? `${fmtNum(kpis.priceToBook)}x` : "N/A" },
      { label: "EV / EBITDA", value: kpis.evToEbitda != null ? `${fmtNum(kpis.evToEbitda)}x` : "N/A" },
      { label: "EPS (TTM)", value: fmtInr(kpis.epsTTM) },
      { label: "Dividend Yield", value: kpis.dividendYieldPct != null ? `${fmtNum(kpis.dividendYieldPct)}%` : "N/A" },
      { label: "PEG Ratio", value: kpis.pegRatio != null ? fmtNum(kpis.pegRatio) : "N/A" },
    ]);

    renderKpiGrid(els.profitabilityKpis, [
      { label: "ROE", value: kpis.roePct != null ? `${fmtNum(kpis.roePct)}%` : "N/A" },
      { label: "ROA", value: kpis.roaPct != null ? `${fmtNum(kpis.roaPct)}%` : "N/A" },
      { label: "Operating Margin", value: kpis.operatingMarginPct != null ? `${fmtNum(kpis.operatingMarginPct)}%` : "N/A" },
      { label: "Net Profit Margin", value: kpis.profitMarginPct != null ? `${fmtNum(kpis.profitMarginPct)}%` : "N/A" },
      { label: "Revenue Growth YoY", value: fmtPct(kpis.revenueGrowthPct) },
      { label: "Earnings Growth YoY", value: fmtPct(kpis.earningsGrowthPct) },
    ]);

    renderKpiGrid(els.healthKpis, [
      { label: "Debt / Equity", value: kpis.debtToEquity != null ? `${fmtNum(kpis.debtToEquity)}%` : "N/A" },
      { label: "Current Ratio", value: kpis.currentRatio != null ? `${fmtNum(kpis.currentRatio)}x` : "N/A" },
      { label: "Free Cash Flow", value: fmtCr(kpis.freeCashFlowCr) },
      { label: "Total Cash", value: fmtCr(kpis.totalCashCr) },
      { label: "Total Debt", value: fmtCr(kpis.totalDebtCr) },
      { label: "Beta (vs Market)", value: kpis.beta != null ? fmtNum(kpis.beta) : "N/A" },
    ]);

    renderKpiGrid(els.technicalKpis, [
      { label: "RSI (14-Day)", value: technicals.rsi14 != null ? fmtNum(technicals.rsi14) : "N/A" },
      { label: "50-Day SMA", value: fmtInr(technicals.sma50) },
      { label: "200-Day SMA", value: fmtInr(technicals.sma200) },
      { label: "Latest Volume", value: fmtVol(technicals.latestVolume) },
      { label: "20D Avg Volume", value: fmtVol(technicals.avgVolume20d) },
      { label: "Volume Ratio", value: technicals.volumeRatio != null ? `${fmtNum(technicals.volumeRatio)}x` : "N/A" },
      { label: "1M Return", value: fmtPct(technicals.return1M) },
      { label: "3M Return", value: fmtPct(technicals.return3M) },
      { label: "6M Return", value: fmtPct(technicals.return6M) },
    ]);

    els.companySummary.textContent = data.summary || "No company business description available.";
  }

  function renderSignalList(ul, items, emptyText) {
    ul.innerHTML = "";
    const list = items && items.length ? items : [emptyText];
    list.forEach((txt) => {
      const li = document.createElement("li");
      li.textContent = txt;
      ul.appendChild(li);
    });
  }

  function renderKpiGrid(container, items) {
    container.innerHTML = "";
    items.forEach((item) => {
      const tile = document.createElement("div");
      tile.className = "kpi-tile";
      tile.innerHTML = `<div class="kpi-label">${item.label}</div><div class="kpi-value">${item.value}</div>`;
      container.appendChild(tile);
    });
  }

  function renderChart(points, symbol) {
    if (state.chartInstance) state.chartInstance.destroy();
    const isLight = document.documentElement.dataset.theme === "light";
    const tickColor = isLight ? "#475569" : "#8b9bb4";
    const gridColor = isLight ? "rgba(148, 163, 184, 0.35)" : "rgba(36, 48, 71, 0.4)";
    const legendColor = isLight ? "#1e293b" : "#cbd5e1";
    state.chartInstance = new Chart(els.priceChart.getContext("2d"), {
      type: "line",
      data: {
        labels: points.map((p) => p.date),
        datasets: [
          { label: `${symbol} Close (₹)`, data: points.map((p) => p.close), borderColor: "#3b82f6", backgroundColor: "rgba(59, 130, 246, 0.12)", borderWidth: 2, fill: true, pointRadius: 0, tension: 0.15 },
          { label: "50-DMA", data: points.map((p) => p.sma50), borderColor: "#f59e0b", borderWidth: 1.5, borderDash: [5, 4], pointRadius: 0, tension: 0.15 },
          { label: "200-DMA", data: points.map((p) => p.sma200), borderColor: "#10b981", borderWidth: 1.5, pointRadius: 0, tension: 0.15 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: { legend: { labels: { color: legendColor, usePointStyle: true } } },
        scales: {
          x: { ticks: { color: tickColor, maxTicksLimit: 8 }, grid: { color: gridColor } },
          y: { ticks: { color: tickColor, callback: (val) => `₹${val}` }, grid: { color: gridColor } },
        },
      },
    });
  }

  function escapeHtml(str) {
    return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function formatInlineMarkdown(escapedLine) {
    return escapedLine.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*(.+?)\*/g, "<em>$1</em>");
  }
  function renderMarkdownSafe(rawText) {
    const lines = String(rawText || "").replace(/\r\n/g, "\n").split("\n");
    const out = [];
    let inList = false;
    const closeList = () => { if (inList) { out.push("</ul>"); inList = false; } };
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) { closeList(); continue; }
      const h = trimmed.match(/^#{1,4}\s+(.+)$/);
      if (h) { closeList(); out.push(`<h4>${formatInlineMarkdown(escapeHtml(h[1]))}</h4>`); continue; }
      const b = trimmed.match(/^[-*•]\s+(.+)$/);
      if (b) { if (!inList) { out.push("<ul>"); inList = true; } out.push(`<li>${formatInlineMarkdown(escapeHtml(b[1]))}</li>`); continue; }
      closeList();
      out.push(`<p>${formatInlineMarkdown(escapeHtml(trimmed))}</p>`);
    }
    closeList();
    return out.join("");
  }

  function getSymbolHistory(symbol) {
    if (!state.chatBySymbol[symbol]) {
      state.chatBySymbol[symbol] = [{
        role: "assistant",
        text: `Live data for ${symbol} is loaded. Paste your Gemini API key above to ask questions about ${symbol}'s price action, RSI, moving averages, and triage signals.`,
      }];
    }
    return state.chatBySymbol[symbol];
  }

  function renderChatMessages(symbol) {
    const msgs = getSymbolHistory(symbol);
    els.chatMessages.innerHTML = "";
    msgs.forEach((m) => {
      const wrap = document.createElement("div");
      wrap.className = `chat-msg ${m.role}`;
      const bubble = document.createElement("div");
      bubble.className = "msg-bubble";
      if (m.role === "assistant") bubble.innerHTML = renderMarkdownSafe(m.text);
      else bubble.textContent = m.text;
      wrap.appendChild(bubble);
      els.chatMessages.appendChild(wrap);
    });
    els.chatMessages.scrollTop = els.chatMessages.scrollHeight;
  }

  async function sendChatQuestion(question) {
    const text = (question || "").trim();
    if (!text || state.isChatting) return;
    if (!state.apiKey) {
      els.chatConfigPanel.classList.remove("hidden");
      els.chatActivePanel.classList.add("hidden");
      return;
    }

    const symbol = state.selectedSymbol;
    const history = getSymbolHistory(symbol);
    history.push({ role: "user", text });
    renderChatMessages(symbol);
    els.chatInput.value = "";
    state.isChatting = true;
    els.chatSendBtn.disabled = true;

    const chatStartedAt = Date.now();
    const thinkingWrap = document.createElement("div");
    thinkingWrap.className = "chat-msg assistant";
    thinkingWrap.innerHTML = `<div class="chat-loading-pill"><span class="spinner-sm"></span><span class="chat-wait-label">Analyzing ${symbol} with ${state.provider}... 0s</span></div>`;
    els.chatMessages.appendChild(thinkingWrap);
    els.chatMessages.scrollTop = els.chatMessages.scrollHeight;
    const waitLabel = thinkingWrap.querySelector(".chat-wait-label");
    const chatTimer = setInterval(() => {
      if (waitLabel) waitLabel.textContent = `Analyzing ${symbol} with ${state.provider}... ${Math.floor((Date.now() - chatStartedAt) / 1000)}s`;
    }, 1000);

    try {
      const ctx = state.currentBundle || {};
      const sysPrompt = `You are NSE Pulse AI, an Indian equity research assistant. Answer concisely using ONLY the live NSE stock data below:\n${JSON.stringify({ symbol: ctx.symbol, name: ctx.name, sector: ctx.sector, price: ctx.price, kpis: ctx.kpis, technicals: ctx.technicals, triage: ctx.triage })}`;
      let answer = "";

      if (state.provider === "gemini") {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(state.model)}:generateContent?key=${encodeURIComponent(state.apiKey)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: sysPrompt }] },
            contents: [{ role: "user", parts: [{ text }] }],
            generationConfig: { temperature: 0.3, maxOutputTokens: 500 },
          }),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error?.message || `HTTP ${res.status}`);
        answer = (body?.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join(" ").trim();
      } else if (state.provider === "anthropic") {
        const res = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "x-api-key": state.apiKey,
            "anthropic-version": "2023-06-01",
            "anthropic-dangerous-direct-browser-access": "true",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: state.model,
            system: sysPrompt,
            messages: [{ role: "user", content: text }],
            max_tokens: 500,
            temperature: 0.3,
          }),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error?.message || `HTTP ${res.status}`);
        answer = (body?.content || []).filter((b) => b.type === "text").map((b) => b.text || "").join(" ").trim();
      } else {
        const baseUrl = state.provider === "groq" ? "https://api.groq.com/openai/v1" : "https://api.openai.com/v1";
        const res = await fetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${state.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: state.model,
            messages: [
              { role: "system", content: sysPrompt },
              { role: "user", content: text },
            ],
            temperature: 0.3,
            max_tokens: 500,
          }),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error?.message || `HTTP ${res.status}`);
        answer = (body?.choices?.[0]?.message?.content || "").trim();
      }
      history.push({ role: "assistant", text: answer || "No response returned." });
    } catch (err) {
      history.push({ role: "assistant", text: `Error: ${err.message}` });
    } finally {
      clearInterval(chatTimer);
      state.isChatting = false;
      els.chatSendBtn.disabled = false;
      if (state.selectedSymbol === symbol) renderChatMessages(symbol);
    }
  }

  let PROVIDER_MODELS = {
    gemini: ["gemini-flash-lite-latest", "gemini-flash-latest", "gemini-2.5-pro", "gemma-4-26b-a4b-it"],
    openai: ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "o4-mini"],
    anthropic: ["claude-3-5-haiku-latest", "claude-3-7-sonnet-latest", "claude-sonnet-4-0"],
    groq: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "mixtral-8x7b-32768"],
  };

  async function loadProviderModels() {
    try {
      const res = await fetch("./data/ai_models.json");
      if (res.ok) {
        PROVIDER_MODELS = await res.json();
      }
    } catch (_) {
      // use embedded fallback
    }
    populateModelOptions(els.providerSelect.value);
  loadProviderModels();
  }

  function populateModelOptions(provider) {
    const models = PROVIDER_MODELS[provider] || [];
    els.modelSelect.innerHTML = "";
    models.forEach((m) => {
      const opt = document.createElement("option");
      opt.value = m;
      opt.textContent = m;
      els.modelSelect.appendChild(opt);
    });
    const customOpt = document.createElement("option");
    customOpt.value = "__custom__";
    customOpt.textContent = "Custom model...";
    els.modelSelect.appendChild(customOpt);
    els.customModelLabel.classList.add("hidden");
  }

  els.providerSelect.addEventListener("change", () => {
    populateModelOptions(els.providerSelect.value);
  loadProviderModels();
  });

  els.modelSelect.addEventListener("change", () => {
    const isCustom = els.modelSelect.value === "__custom__";
    els.customModelLabel.classList.toggle("hidden", !isCustom);
    if (isCustom) els.modelInput.focus();
  });

  els.saveKeyBtn.addEventListener("click", () => {
    const k = els.apiKeyInput.value.trim();
    const chosen = els.modelSelect.value === "__custom__" ? els.modelInput.value.trim() : els.modelSelect.value;
    if (!k) {
      els.apiKeyInput.focus();
      return;
    }
    state.provider = els.providerSelect.value;
    state.model = chosen || (PROVIDER_MODELS[state.provider] || [])[0];
    state.apiKey = k;
    els.chatQuotaBadge.textContent = `${state.provider}`;
    els.apiKeyInput.value = "";
    els.chatConfigPanel.classList.add("hidden");
    els.chatActivePanel.classList.remove("hidden");
    renderChatMessages(state.selectedSymbol);
  });

  populateModelOptions(els.providerSelect.value);
  loadProviderModels();

  els.chatSettingsBtn.addEventListener("click", () => {
    const showingConfig = !els.chatConfigPanel.classList.contains("hidden");
    if (showingConfig && state.apiKey) {
      els.chatConfigPanel.classList.add("hidden");
      els.chatActivePanel.classList.remove("hidden");
    } else {
      els.chatConfigPanel.classList.remove("hidden");
      els.chatActivePanel.classList.add("hidden");
    }
  });

  els.chatFab.addEventListener("click", () => {
    els.aiSidebar.classList.toggle("hidden");
  });

  els.chatCloseBtn.addEventListener("click", () => {
    els.aiSidebar.classList.add("hidden");
  });

  els.themeToggle.addEventListener("click", () => {
    const isLight = document.documentElement.dataset.theme === "light";
    document.documentElement.dataset.theme = isLight ? "dark" : "light";
    els.themeToggle.textContent = isLight ? "☀ Light" : "🌙 Dark";
    if (state.currentBundle) {
      renderChart(state.currentBundle.chart, state.currentBundle.symbol);
    }
  });

  els.stockSearch.addEventListener("focus", () => { filterDropdown(els.stockSearch.value.includes("—") ? "" : els.stockSearch.value); openDropdown(); });
  els.stockSearch.addEventListener("input", (e) => { filterDropdown(e.target.value); openDropdown(); });
  els.stockSearch.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); if (state.filteredStocks.length) { state.activeIndex = (state.activeIndex + 1) % state.filteredStocks.length; renderDropdown(); } }
    else if (e.key === "ArrowUp") { e.preventDefault(); if (state.filteredStocks.length) { state.activeIndex = (state.activeIndex - 1 + state.filteredStocks.length) % state.filteredStocks.length; renderDropdown(); } }
    else if (e.key === "Enter") { e.preventDefault(); const p = state.filteredStocks[state.activeIndex]; if (p) selectStock(p.symbol, p.name); else if (els.stockSearch.value.trim()) selectStock(els.stockSearch.value.trim()); }
    else if (e.key === "Escape") closeDropdown();
  });
  els.dropdownToggle.addEventListener("click", () => { if (els.stockDropdown.classList.contains("hidden")) { filterDropdown(""); openDropdown(); els.stockSearch.focus(); } else closeDropdown(); });
  document.addEventListener("click", (e) => { if (!els.comboboxWrap.contains(e.target)) closeDropdown(); });
  els.quickChips.addEventListener("click", (e) => { const btn = e.target.closest(".chip"); if (btn) selectStock(btn.dataset.symbol); });
  els.timeframeGroup.addEventListener("click", (e) => {
    const btn = e.target.closest(".tf-btn");
    if (!btn) return;
    state.period = btn.dataset.period;
    els.timeframeGroup.querySelectorAll(".tf-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    loadTriage(state.selectedSymbol, state.period);
  });
  els.chatForm.addEventListener("submit", (e) => { e.preventDefault(); sendChatQuestion(els.chatInput.value); });
  els.chatQuickPrompts.addEventListener("click", (e) => { const btn = e.target.closest(".prompt-chip"); if (btn) sendChatQuestion(btn.dataset.q); });

  loadStockUniverse();
  selectStock("RELIANCE", "Reliance Industries Limited");
})();
