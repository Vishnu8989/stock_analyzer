(() => {
  const state = {
    allStocks: [],
    filteredStocks: [],
    activeIndex: -1,
    selectedSymbol: "RELIANCE",
    period: "1y",
    chartInstance: null,
    chatBySymbol: {},
    isChatting: false,
  };

  const els = {
    universeCount: document.getElementById("universeCount"),
    themeToggle: document.getElementById("themeToggle"),
    comboboxWrap: document.getElementById("comboboxWrap"),
    stockSearch: document.getElementById("stockSearch"),
    dropdownToggle: document.getElementById("dropdownToggle"),
    stockDropdown: document.getElementById("stockDropdown"),
    quickChips: document.getElementById("quickChips"),
    loadingBanner: document.getElementById("loadingBanner"),
    errorBanner: document.getElementById("errorBanner"),
    dashboardContent: document.getElementById("dashboardContent"),
    aiSidebar: document.getElementById("aiSidebar"),
    chatFab: document.getElementById("chatFab"),
    chatCloseBtn: document.getElementById("chatCloseBtn"),
    chatStockContext: document.getElementById("chatStockContext"),
    chatQuotaBadge: document.getElementById("chatQuotaBadge"),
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
    const sign = val > 0 ? "+" : "";
    return `${sign}${fmtNum(val, 2)}%`;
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
      const res = await fetch("/api/stocks?limit=5000");
      if (!res.ok) throw new Error("Failed to load NSE stock list");
      const data = await res.json();
      state.allStocks = data.items || [];
      els.universeCount.textContent = `${state.allStocks.length.toLocaleString("en-IN")} NSE Equities Ready`;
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
        if (sym.startsWith(q)) {
          prefix.push(s);
        } else if (sym.includes(q) || name.includes(q)) {
          contains.push(s);
        }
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
      const li = document.createElement("li");
      li.className = "dropdown-item";
      li.innerHTML = `<span class="muted">No matching NSE symbol found</span>`;
      els.stockDropdown.appendChild(li);
      return;
    }

    state.filteredStocks.forEach((stock, idx) => {
      const li = document.createElement("li");
      li.className = `dropdown-item${idx === state.activeIndex ? " active" : ""}`;
      li.setAttribute("role", "option");
      li.innerHTML = `<span class="sym">${stock.symbol}</span><span class="cname">${stock.name}</span>`;
      li.addEventListener("mousedown", (e) => {
        e.preventDefault();
        selectStock(stock.symbol, stock.name);
      });
      els.stockDropdown.appendChild(li);
    });
  }

  function openDropdown() {
    els.stockDropdown.classList.remove("hidden");
  }

  function closeDropdown() {
    els.stockDropdown.classList.add("hidden");
  }

  function selectStock(symbol, name = "") {
    const clean = symbol.trim().toUpperCase();
    if (!clean) return;
    state.selectedSymbol = clean;
    els.stockSearch.value = name ? `${clean} — ${name}` : clean;
    closeDropdown();
    highlightQuickChip(clean);
    loadTriage(clean, state.period);
  }

  function highlightQuickChip(symbol) {
    els.quickChips.querySelectorAll(".chip").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.symbol === symbol);
    });
  }

  async function loadTriage(symbol, period) {
    const loadingText = els.loadingBanner.querySelector("span");
    const startedAt = Date.now();
    if (loadingText) {
      loadingText.textContent = `Fetching live NSE quotes & triage for ${symbol}...`;
    }
    const timer = setInterval(() => {
      if (loadingText) {
        const secs = Math.floor((Date.now() - startedAt) / 1000);
        loadingText.textContent = `Fetching live NSE quotes & triage for ${symbol}... ${secs}s`;
      }
    }, 1000);

    els.loadingBanner.classList.remove("hidden");
    els.errorBanner.classList.add("hidden");

    try {
      const res = await fetch(`/api/triage/${encodeURIComponent(symbol)}?period=${period}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || `Unable to load ${symbol}`);
      }
      renderDashboard(data);
      els.dashboardContent.classList.remove("hidden");
    } catch (err) {
      els.errorBanner.textContent = err.message || "Failed to fetch stock triage data.";
      els.errorBanner.classList.remove("hidden");
    } finally {
      clearInterval(timer);
      els.loadingBanner.classList.add("hidden");
    }
  }

  function renderDashboard(data) {
    const { price, kpis, technicals, triage, chart } = data;

    // Update AI Sidebar Context
    els.chatStockContext.textContent = `Context: ${data.symbol} · ${fmtInr(price.current)} · ${triage.overallScore}/100 (${triage.verdict})`;
    renderChatMessages(data.symbol);
    loadChatHistory(data.symbol);

    // Hero
    els.heroSymbol.textContent = data.symbol;
    els.heroSector.textContent = `${data.sector} · ${data.industry}`;
    els.heroName.textContent = data.name;
    els.heroPrice.textContent = fmtInr(price.current);

    const chg = price.change ?? 0;
    const chgSign = chg >= 0 ? "+" : "";
    els.heroChange.textContent = `${chgSign}${fmtNum(chg, 2)} (${fmtPct(price.changePct)})`;
    els.heroChange.className = `hero-change ${chg >= 0 ? "pos" : "neg"}`;

    // 52W Range
    els.low52w.textContent = fmtInr(price.low52w);
    els.high52w.textContent = fmtInr(price.high52w);
    let posPct = 50;
    if (price.current && price.low52w != null && price.high52w != null && price.high52w > price.low52w) {
      posPct = Math.min(100, Math.max(0, ((price.current - price.low52w) / (price.high52w - price.low52w)) * 100));
    }
    els.rangeFill.style.width = `${posPct.toFixed(1)}%`;
    els.rangeMarker.style.left = `${posPct.toFixed(1)}%`;

    // Mini stats
    els.miniMcap.textContent = fmtCr(kpis.marketCapCr);
    els.miniPE.textContent = kpis.trailingPE != null ? `${fmtNum(kpis.trailingPE)}x` : "N/A";
    els.miniROE.textContent = kpis.roePct != null ? `${fmtNum(kpis.roePct)}%` : "N/A";
    els.miniRSI.textContent = technicals.rsi14 != null ? fmtNum(technicals.rsi14) : "N/A";
    els.mini1Y.textContent = fmtPct(technicals.return1Y);
    els.mini1Y.className = `mono ${(technicals.return1Y ?? 0) >= 0 ? "pos" : "neg"}`;

    // Triage Verdict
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
        <div class="pillar-head">
          <span>${p.name}</span>
          <span class="mono"><strong>${p.score}</strong>/${p.maxScore} · ${p.status}</span>
        </div>
        <div class="pillar-bar">
          <div class="pillar-fill fill-${p.tone}" style="width: ${pct}%"></div>
        </div>
      `;
      els.pillarList.appendChild(row);
    });

    // Signals
    renderSignalList(els.bullishList, triage.signals.bullish, "No strong bullish signals flagged.");
    renderSignalList(els.watchoutList, triage.signals.watchouts, "No major watchouts flagged.");
    renderSignalList(els.riskList, triage.signals.risks, "No critical red flags detected.");

    // Chart
    renderChart(chart, data.symbol);

    // KPI Grids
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
    if (!items || items.length === 0) {
      const li = document.createElement("li");
      li.textContent = emptyText;
      ul.appendChild(li);
      return;
    }
    items.forEach((txt) => {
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
      tile.innerHTML = `
        <div class="kpi-label">${item.label}</div>
        <div class="kpi-value">${item.value}</div>
      `;
      container.appendChild(tile);
    });
  }

  function renderChart(points, symbol) {
    const labels = points.map((p) => p.date);
    const closes = points.map((p) => p.close);
    const sma50 = points.map((p) => p.sma50);
    const sma200 = points.map((p) => p.sma200);

    if (state.chartInstance) {
      state.chartInstance.destroy();
    }

    state.chartInstance = new Chart(els.priceChart.getContext("2d"), {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: `${symbol} Close (₹)`,
            data: closes,
            borderColor: "#3b82f6",
            backgroundColor: "rgba(59, 130, 246, 0.12)",
            borderWidth: 2,
            fill: true,
            pointRadius: 0,
            tension: 0.15,
          },
          {
            label: "50-DMA",
            data: sma50,
            borderColor: "#f59e0b",
            borderWidth: 1.5,
            borderDash: [5, 4],
            pointRadius: 0,
            tension: 0.15,
          },
          {
            label: "200-DMA",
            data: sma200,
            borderColor: "#10b981",
            borderWidth: 1.5,
            pointRadius: 0,
            tension: 0.15,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: {
            labels: { color: "#cbd5e1", usePointStyle: true },
          },
          tooltip: {
            backgroundColor: "#0f172a",
            borderColor: "#334155",
            borderWidth: 1,
          },
        },
        scales: {
          x: {
            ticks: { color: "#8b9bb4", maxTicksLimit: 8 },
            grid: { color: "rgba(36, 48, 71, 0.4)" },
          },
          y: {
            ticks: {
              color: "#8b9bb4",
              callback: (val) => `₹${val}`,
            },
            grid: { color: "rgba(36, 48, 71, 0.4)" },
          },
        },
      },
    });
  }

  // Event Listeners
  els.stockSearch.addEventListener("focus", () => {
    filterDropdown(els.stockSearch.value.includes("—") ? "" : els.stockSearch.value);
    openDropdown();
  });

  els.stockSearch.addEventListener("input", (e) => {
    filterDropdown(e.target.value);
    openDropdown();
  });

  els.stockSearch.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (state.filteredStocks.length > 0) {
        state.activeIndex = (state.activeIndex + 1) % state.filteredStocks.length;
        renderDropdown();
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (state.filteredStocks.length > 0) {
        state.activeIndex = (state.activeIndex - 1 + state.filteredStocks.length) % state.filteredStocks.length;
        renderDropdown();
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      const picked = state.filteredStocks[state.activeIndex];
      if (picked) {
        selectStock(picked.symbol, picked.name);
      } else if (els.stockSearch.value.trim()) {
        selectStock(els.stockSearch.value.trim());
      }
    } else if (e.key === "Escape") {
      closeDropdown();
    }
  });

  els.dropdownToggle.addEventListener("click", () => {
    if (els.stockDropdown.classList.contains("hidden")) {
      filterDropdown("");
      openDropdown();
      els.stockSearch.focus();
    } else {
      closeDropdown();
    }
  });

  document.addEventListener("click", (e) => {
    if (!els.comboboxWrap.contains(e.target)) {
      closeDropdown();
    }
  });

  els.quickChips.addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    selectStock(btn.dataset.symbol);
  });

  els.timeframeGroup.addEventListener("click", (e) => {
    const btn = e.target.closest(".tf-btn");
    if (!btn) return;
    state.period = btn.dataset.period;
    els.timeframeGroup.querySelectorAll(".tf-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    loadTriage(state.selectedSymbol, state.period);
  });

  function updateQuotaUI(usage) {
    if (!usage) return;
    const rem = usage.remaining ?? 0;
    const lim = usage.limit ?? 5;
    els.chatQuotaBadge.textContent = `${rem}/${lim} left`;
    els.chatQuotaBadge.classList.toggle("exhausted", rem <= 0);
    if (rem <= 0) {
      els.chatInput.disabled = true;
      els.chatSendBtn.disabled = true;
      els.chatInput.placeholder = "Pay Premium for more requests!";
      appendPaywallMeme();
    }
  }

  function appendPaywallMeme() {
    if (els.chatMessages.querySelector(".paywall-meme-card")) return;
    const card = document.createElement("div");
    card.className = "paywall-meme-card";
    card.innerHTML = `
      <svg viewBox="0 0 320 150" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Stonks Pay Premium Meme">
        <rect width="320" height="150" rx="10" fill="#0f172a"/>
        <polyline points="18,125 80,105 130,115 195,62 240,72 300,20" fill="none" stroke="#10b981" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
        <polygon points="300,20 282,22 295,36" fill="#10b981"/>
        <circle cx="88" cy="58" r="22" fill="#fde68a"/>
        <rect x="64" y="80" width="48" height="58" rx="10" fill="#1e293b"/>
        <polygon points="88,80 82,115 88,124 94,115" fill="#ef4444"/>
        <circle cx="81" cy="54" r="2.5" fill="#0f172a"/>
        <circle cx="95" cy="54" r="2.5" fill="#0f172a"/>
        <path d="M81 65 Q88 70 95 65" stroke="#0f172a" stroke-width="2" fill="none"/>
        <text x="208" y="114" fill="#fbbf24" font-family="Inter, sans-serif" font-size="16" font-weight="800" text-anchor="middle">STONKS?</text>
        <text x="208" y="134" fill="#e2e8f0" font-family="Inter, sans-serif" font-size="11" font-weight="600" text-anchor="middle">FREE TRIAL OVER</text>
      </svg>
      <div class="paywall-title">5/5 Free AI Requests Used!</div>
      <div class="paywall-sub">Pay Premium for more requests &amp; unlock unlimited stonks wisdom.</div>
      <button type="button" class="premium-btn" onclick="this.textContent='Ask the host to unlock Premium!'">Pay Premium</button>
    `;
    els.chatMessages.appendChild(card);
    els.chatMessages.scrollTop = els.chatMessages.scrollHeight;
    if (els.chatInput.disabled) {
      appendPaywallMeme();
    }
  }

  async function loadChatQuota() {
    try {
      const res = await fetch("/api/chat/quota");
      if (res.ok) {
        updateQuotaUI(await res.json());
      }
    } catch (_) {
      // ignore
    }
  }

  async function loadChatHistory(symbol) {
    if (state.loadedHistorySymbols && state.loadedHistorySymbols.has(symbol)) {
      return;
    }
    state.loadedHistorySymbols = state.loadedHistorySymbols || new Set();

    const loaderEl = document.createElement("div");
    loaderEl.className = "chat-loading-pill";
    loaderEl.innerHTML = `<span class="spinner-sm"></span><span>Restoring your previous chat for ${symbol}...</span>`;
    if (state.selectedSymbol === symbol) {
      els.chatMessages.appendChild(loaderEl);
      els.chatMessages.scrollTop = els.chatMessages.scrollHeight;
    }

    try {
      const res = await fetch(`/api/chat/history?symbol=${encodeURIComponent(symbol)}`);
      if (!res.ok) return;
      const data = await res.json();
      state.loadedHistorySymbols.add(symbol);
      const saved = Array.isArray(data.messages) ? data.messages : [];
      if (saved.length > 0) {
        state.chatBySymbol[symbol] = [
          {
            role: "assistant",
            text: `Live data for ${symbol} is loaded. Ask me about its valuation, ROE, margins, debt, RSI, or triage signals.`,
          },
          ...saved,
        ];
        if (state.selectedSymbol === symbol) {
          renderChatMessages(symbol);
        }
      }
    } catch (_) {
      // ignore
    } finally {
      loaderEl.remove();
    }
  }

  function getSymbolHistory(symbol) {
    if (!state.chatBySymbol[symbol]) {
      state.chatBySymbol[symbol] = [
        {
          role: "assistant",
          text: `Live data for ${symbol} is loaded. Ask me about its valuation, ROE, margins, debt, RSI, or triage signals.`,
        },
      ];
    }
    return state.chatBySymbol[symbol];
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatInlineMarkdown(escapedLine) {
    return escapedLine
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>");
  }

  function renderMarkdownSafe(rawText) {
    const lines = String(rawText || "").replace(/\r\n/g, "\n").split("\n");
    const out = [];
    let inList = false;

    const closeList = () => {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
    };

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) {
        closeList();
        continue;
      }

      const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
      if (headingMatch) {
        closeList();
        out.push(`<h4>${formatInlineMarkdown(escapeHtml(headingMatch[1]))}</h4>`);
        continue;
      }

      const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
      if (bulletMatch) {
        if (!inList) {
          out.push("<ul>");
          inList = true;
        }
        out.push(`<li>${formatInlineMarkdown(escapeHtml(bulletMatch[1]))}</li>`);
        continue;
      }

      closeList();
      out.push(`<p>${formatInlineMarkdown(escapeHtml(trimmed))}</p>`);
    }

    closeList();
    return out.join("");
  }

  function renderChatMessages(symbol) {
    const msgs = getSymbolHistory(symbol);
    els.chatMessages.innerHTML = "";
    msgs.forEach((m) => {
      const wrap = document.createElement("div");
      wrap.className = `chat-msg ${m.role}`;
      const bubble = document.createElement("div");
      bubble.className = "msg-bubble";
      if (m.role === "assistant") {
        bubble.innerHTML = renderMarkdownSafe(m.text);
      } else {
        bubble.textContent = m.text;
      }
      wrap.appendChild(bubble);
      els.chatMessages.appendChild(wrap);
    });
    els.chatMessages.scrollTop = els.chatMessages.scrollHeight;
    if (els.chatInput.disabled) {
      appendPaywallMeme();
    }
  }

  async function sendChatQuestion(question) {
    const text = (question || "").trim();
    if (!text || state.isChatting) return;

    const symbol = state.selectedSymbol;
    const history = getSymbolHistory(symbol);
    // Pass prior turns (excluding initial greeting)
    const apiHistory = history.slice(1);
    history.push({ role: "user", text });
    renderChatMessages(symbol);

    els.chatInput.value = "";
    state.isChatting = true;
    els.chatSendBtn.disabled = true;
    els.chatSendBtn.textContent = "...";
    els.chatQuickPrompts.querySelectorAll(".prompt-chip").forEach((b) => (b.disabled = true));

    // Temporary thinking bubble with live API stage + elapsed seconds
    const chatStartedAt = Date.now();
    const thinkingWrap = document.createElement("div");
    thinkingWrap.className = "chat-msg assistant";
    thinkingWrap.innerHTML = `<div class="chat-loading-pill"><span class="spinner-sm"></span><span class="chat-wait-label">Analyzing ${symbol} with AI... 0s</span></div>`;
    els.chatMessages.appendChild(thinkingWrap);
    els.chatMessages.scrollTop = els.chatMessages.scrollHeight;
    const waitLabel = thinkingWrap.querySelector(".chat-wait-label");
    const chatTimer = setInterval(() => {
      if (waitLabel) {
        const secs = Math.floor((Date.now() - chatStartedAt) / 1000);
        waitLabel.textContent = `Analyzing ${symbol} with AI... ${secs}s`;
      }
    }, 1000);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol,
          question: text,
          history: apiHistory,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 429) {
          updateQuotaUI({ remaining: 0, limit: 5 });
        }
        throw new Error(data.detail || "Failed to get AI response.");
      }
      if (data.usage) {
        updateQuotaUI(data.usage);
      }
      history.push({ role: "assistant", text: data.answer });
    } catch (err) {
      history.push({
        role: "assistant",
        text: `Error: ${err.message || "Could not reach AI assistant."}`,
      });
    } finally {
      clearInterval(chatTimer);
      state.isChatting = false;
      els.chatSendBtn.textContent = "Send";
      els.chatQuickPrompts.querySelectorAll(".prompt-chip").forEach((b) => (b.disabled = false));
      if (!els.chatInput.disabled) {
        els.chatSendBtn.disabled = false;
      }
      if (state.selectedSymbol === symbol) {
        renderChatMessages(symbol);
      }
    }
  }

  els.chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    sendChatQuestion(els.chatInput.value);
  });

  els.chatQuickPrompts.addEventListener("click", (e) => {
    const btn = e.target.closest(".prompt-chip");
    if (!btn) return;
    sendChatQuestion(btn.dataset.q);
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
  });

  // Boot
  loadStockUniverse();
  loadChatQuota();
  selectStock("RELIANCE", "Reliance Industries Limited");
})();
