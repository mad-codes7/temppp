# FinDesk Terminal

Bloomberg-inspired Indian IPO and capital-market research workstation. Academic FinTech project — Madhur Biradar, roll 65.

## Run locally

Requirements: Node.js 22 or later and Git. No npm dependencies.

    git clone https://github.com/mad-codes7/temppp.git
    cd temppp
    npm start

Open http://127.0.0.1:3000. The app starts in explicitly labelled demo mode.

## Market data

Use CONNECT DATA to enter an authorized Upstox access token in your own private instance. The token stays in browser-tab memory, is sent as an Authorization header to the same-origin server and is forwarded to the fixed Upstox API host. It is not stored in localStorage, committed to GitHub, or printed in logs. Do not paste credentials into GitHub or chat. For remote hosting, require HTTPS and restrict access appropriately. Do not share a personal provider account or redistribute market data without authorization.

API references:
- https://upstox.com/developer/api-documentation/authentication/
- https://upstox.com/developer/api-documentation/get-full-market-quote/
- https://upstox.com/developer/api-documentation/get-ipos/
- https://upstox.com/developer/api-documentation/get-ipo-details/
- https://upstox.com/developer/api-documentation/v3/get-historical-candle-data/
- https://upstox.com/developer/api-documentation/instrument-search/
- https://upstox.com/developer/api-documentation/api-usage-policy/

Provider mode requests market quotes, IPO lists and details, instrument search and daily historical OHLC data. It polls while the tab is visible and not editing inputs, approximately every 60 seconds. Actual freshness and market coverage depend on the provider, entitlements, exchange hours and token validity. This is not an exchange-level streaming feed. Authentication, API errors and missing fields are surfaced; fictional samples are never used as fallback in provider mode. Live connectivity requires an authorized token and has not yet been verified against a real account.

## Modules

- HOME / IPO: filter and search IPO listings, select an issuer, view total subscription and details.
- EQUITY / EQ TCS: equity search and daily historical price chart.
- CMP TCS INFY: provider quote comparison; illustrative fundamental ratios only in demo mode.
- CALC: editable issue price, shares per lot, lots and hypothetical return.
- PORT: local paper positions, invested capital, removal.
- NEWS: official disclosure source links, not an in-terminal live feed.
- HELP: command directory; F1 for help, Ctrl+K for command entry.

The provider IPO endpoint documents overall subscription, not QIB/NII/retail breakdown; category values are unavailable in live mode. USD/INR, actual fundamental ratios, news API and live portfolio marking remain future additions. All demo market figures and issuers are illustrative. No real orders or IPO applications are submitted.

## Tests

    npm test

The tests exercise backend validation and mocked provider responses; they do not establish live connectivity. This repository is not yet deployed. The default server binds to localhost; for a private Node hosting environment set HOST=0.0.0.0 and PORT as required. Use appropriate authentication and HTTPS. Vercel serverless adaptation is not included in this version.

Educational research only, not investment advice.
