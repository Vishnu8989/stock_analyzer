# NSE Pulse — Stock Triage & KPI Terminal

A fast, live NSE (National Stock Exchange of India) stock triage & KPI dashboard built with **FastAPI**, **yfinance**, and a **filterable in-memory NSE equity dropdown** (2,650+ NSE stocks, zero local disk CSV or `localStorage` required).

## Features
- **Instant Filterable NSE Dropdown**: Loads the full NSE equity universe into memory on startup and filters by symbol or company name in real time.
- **4-Pillar Stock Triage Engine (0–100 Score)**:
  - **Valuation**: Trailing/Forward P/E, P/B, EV/EBITDA, Dividend Yield
  - **Profitability & Growth**: ROE, ROA, Operating & Net Margins, Revenue & Earnings Growth
  - **Financial Health & Risk**: Debt/Equity, Current Ratio, Free Cash Flow, Beta, 52W Drawdown
  - **Technical & Momentum**: Price vs 50-DMA & 200-DMA, RSI(14), Volume Ratio, 1M/3M/6M/1Y Returns
- **Interactive Price & Moving Averages Chart**: 1M / 3M / 6M / 1Y / 2Y / 5Y timeframes.

## Run Locally
```powershell
python -m uvicorn backend.app:app --host 127.0.0.1 --port 8000 --reload
```
Then open `http://127.0.0.1:8000` in your browser.
