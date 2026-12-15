# NSE Pulse — Stock Triage & Multi-Provider AI Terminal

**Live GitHub Pages Demo:** [https://vishnu8989.github.io/stock_analyzer/](https://vishnu8989.github.io/stock_analyzer/)

A live **NSE (National Stock Exchange of India)** stock triage, KPI, and AI research dashboard built with **FastAPI**, **yfinance**, and a **filterable in-memory NSE equity dropdown** (2,650+ NSE stocks, zero local CSV or browser `localStorage` required).

![NSE Pulse Dashboard Demo](assets/dashboard_demo.png)

## Features
- **Instant Filterable NSE Dropdown**: Loads the official NSE equity universe (`EQUITY_L.csv`) into memory on startup and filters by symbol or company name in real time.
- **4-Pillar Stock Triage Engine (0–100 Score)**:
  - **Valuation (25 pts)**: Trailing/Forward P/E, P/B, EV/EBITDA, Dividend Yield
  - **Profitability & Growth (25 pts)**: ROE, ROA, Operating & Net Margins, Revenue & Earnings Growth YoY
  - **Financial Health & Risk (25 pts)**: Debt/Equity, Current Ratio, Free Cash Flow, Beta, 52W Drawdown
  - **Technical & Momentum (25 pts)**: Price vs 50-DMA & 200-DMA, RSI(14), Volume Ratio, 1M/3M/6M/1Y Returns
- **Interactive Price & Moving Averages Chart**: `1M`, `3M`, `6M`, `1Y`, `2Y`, and `5Y` timeframes with 50-DMA & 200-DMA overlays.
- **Floating AI Stock Chat & Light/Dark Mode**: Circular bottom-right `✦` chat bubble, Light/Dark theme toggle, Markdown-formatted AI answers, and multi-provider support (**Google Gemini, OpenAI, Anthropic Claude, Groq**).
- **GitHub Pages Static Mode (`docs/`)**: Bundles static NSE equities + NIFTY snapshots (`docs/data/snapshots.json`) with in-chat BYOK (Bring Your Own Key) provider & model selection.
- **FastAPI Backend Mode (`backend/`)**: Live quotes + full fundamentals for all 2,650+ NSE stocks, plus per-IP rate limiting (5 free messages per IP in `backend/data/ip_rate_limits.json`) and persistent per-IP chat history (`backend/data/chat_history.json`).

---

## Quick Start

### 1. Clone & Install Dependencies
```powershell
git clone https://github.com/Vishnu8989/stock_analyzer.git
cd stock_analyzer
pip install -r requirements.txt
```

### 2. Configure Your AI API Key (`.env`)
Copy `.env.example` to `.env` (automatically loaded on startup via `python-dotenv`):
```powershell
Copy-Item .env.example .env
```

Set **any one** (or multiple for automatic fallback) in `.env`:

| Provider | Environment Variable(s) | Default Model |
| :--- | :--- | :--- |
| **Google Gemini** | `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) | `gemini-flash-lite-latest` |
| **OpenAI** | `OPENAI_API_KEY` *(optional `OPENAI_BASE_URL`)* | `gpt-4o-mini` |
| **Anthropic Claude** | `ANTHROPIC_API_KEY` | `claude-3-5-haiku-latest` |
| **Groq** | `GROQ_API_KEY` | `llama-3.3-70b-versatile` |
| **Custom OpenAI-Compatible** *(OpenRouter, Together, DeepSeek, Ollama)* | `LLM_API_KEY` + `LLM_BASE_URL` + `LLM_MODEL` | `gpt-4o-mini` |

Optional overrides in `.env`:
- `AI_PROVIDER=auto` — force a specific provider (`gemini`, `openai`, `anthropic`, `groq`, `openai_compatible`), or leave `auto` to use whichever key is present.
- `AI_MODEL=` — override the default model name for your chosen provider.

### 3. Run the Server
**Local only:**
```powershell
python -m uvicorn backend.app:app --host 127.0.0.1 --port 8000
```
Open `http://127.0.0.1:8000`.

**Share with phones on the same Wi-Fi (LAN):**
```powershell
python -m uvicorn backend.app:app --host 0.0.0.0 --port 8000
```
Find your PC's IPv4 address (`ipconfig`) and open `http://<YOUR_PC_IP>:8000` on any phone on the same network. If Windows Firewall blocks inbound connections, allow port `8000` from an Administrator PowerShell:
```powershell
New-NetFirewallRule -DisplayName "NSE Pulse 8000" -Direction Inbound -Protocol TCP -LocalPort 8000 -Action Allow
```
