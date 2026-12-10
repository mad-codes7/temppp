# FinDesk Terminal 2.0
Bloomberg-inspired Indian capital-market research and decision-support workstation. Academic FinTech project — Madhur Biradar, roll 65.

## Run
Node.js 22+, no external npm dependencies.
```sh
git clone https://github.com/mad-codes7/temppp.git
cd temppp
npm start
```
Open http://127.0.0.1:3000 or https://findesk-terminal.onrender.com.

## Architecture
Browser terminal modules → Node HTTP JSON API → modular quantitative engine and public data ingestion/cache. Existing Node deployment retained; no external database or authentication is required. Portfolio positions use browser local storage. Uploaded data and inputs are sent to the server to calculate results, not stored in a server-side database. No AI model or broker trading integration is enabled.

| Command | Function |
| --- | --- |
| HOME, IPO [issuer] | Public IPO directory and demand analysis |
| EQ TCS, CMP TCS INFY | Sourced annual company financial research |
| NEWS, PORT, CALC, HELP | RBI headlines, paper portfolio, return calculator and shortcuts |
| SCORE | Weighted six-factor IPO research rubric, partial-data coverage, selected IPO subscription |
| SCREEN | Annual fundamental screening and ranking; optional custom financial CSV |
| RISK | Multi-asset historical rebalanced-portfolio analysis, correlation, volatility, Sharpe, drawdown, historical daily VaR and ES |
| SIM | Seeded geometric Brownian motion Monte Carlo, 500–10,000 paths, percentile bands and loss probability |
| BACKTEST | SMA crossover, momentum and Wilder RSI long/cash simulations with next-close execution and entry/exit fees |

## Data and methods
No Demat account or API key required for the public research workspace.
- Xflot (https://xflot.com/api-docs): tracked IPO calendar, bands, lot sizes and reported subscription; cached with attribution.
- ipos.markets (https://ipos.markets/api-docs): category subscriptions and exact vs lower-bound totals. Xflot detail fallback.
- Frankfurter (https://frankfurter.dev) and ECB (https://data.ecb.europa.eu/): daily reference rates (not live equity prices).
- RBI (https://www.rbi.org.in/Scripts/rss.aspx): press releases and notification RSS.
- TCS, Infosys and Wipro: curated dated annual disclosures with source links. Missing advanced ratio inputs are blank unless supplied by the user.

RISK and BACKTEST accept a simple wide CSV with header date,Asset A,Asset B, ascending ISO dates and adjusted closes in one currency. 31–1500 rows, 1–8 assets. Use the real USD/INR reference history or explicitly synthetic sample for testing; the FX series represents exchange-rate movement, not an equity or tradable portfolio return. Risk uses daily arithmetic returns with 252-day annualization, constant-weight rebalancing, historical 95% daily VaR/ES and Pearson correlation. Backtests execute the previous close's signal at the next close, charge entry/exit fees, and force liquidation at the end. No slippage, taxes or dividends beyond what adjusted prices capture.

SCREEN supports the downloadable CSV template: symbol,year,revenue,profit,eps,prevRevenue,equity,debt,ebit,capitalEmployed,price. Financial amounts must share units (INR crore); EPS and price in INR/share. Equity and capital employed should be period averages. ROE = PAT/average equity; ROCE = EBIT/average capital employed; D/E = debt/average equity; P/E = price/EPS, only positive denominators. Imported data is user-provided and not verified. SCORE is an educational heuristic, not a validated prediction or recommendation. SIM uses monthly independent Gaussian increments and constant parameters, not an investment forecast.

## Analytics endpoints
POST JSON /api/analytics/score, /screen, /risk, /simulate, /backtest. See analytics/engine.mjs for validation, formulas, assumptions and limits. Payloads capped at 900 KB. Existing GET /api/public/* feed endpoints remain available.

## Verification
`npm test` runs numerical, endpoint, CSV, parser and frontend event-harness tests. `npm run check:feeds` attempts actual external feed requests. Render builds run tests and syntax checks. Real-time licensed stock prices, a server-side database, accounts, AI document retrieval and full browser visual validation are not included. No trade execution or investment advice.
