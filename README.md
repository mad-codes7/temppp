# FinDesk Terminal

Bloomberg-inspired Indian IPO and capital-market research workstation. Academic FinTech project — Madhur Biradar, roll 65.

## Run
Node.js 22+. No external npm dependencies.

    git clone https://github.com/mad-codes7/temppp.git
    cd temppp
    npm start

Open http://127.0.0.1:3000 or https://findesk-terminal.onrender.com.

## Public data mode (default)
No account, Demat account or API key required.

- Xflot: https://xflot.com/api-docs — IPO calendar, price bands, lot sizes and reported subscriptions; shared 120-second cache, attribution and disclaimer.
- ipos.markets: https://ipos.markets/api-docs — IPO subscription details, QIB/NII/RII, exact versus lower-bound totals, fallback issue directory.
- Frankfurter: https://frankfurter.dev — USD/INR daily reference rates and history, cached for one hour.

Missing data remains unavailable; the app never substitutes fictional values into public mode. IPO detail availability depends on issuer identifiers and upstream coverage. IPO counts refer to tracked issues. FX rates are reference rates, not live trade prices.

Public equity quotes and fundamental ratios require an appropriately licensed source; those are not connected. The educational demo mode retains clearly labelled fictional data. The old Upstox routes are blocked in production; they remain for local private testing only.

Public sources can be temporarily unavailable. This educational application does not execute trades or provide investment advice.

## Features
IPO listing filters, search, issuer detail, subscription visualization, FX history, return calculator, paper portfolio and keyboard command navigation. NEWS links to official sources; an in-terminal news feed is not yet connected.

## Tests
    npm test

Unit tests use mocked provider responses; they do not guarantee external feed availability. Render builds run tests and frontend syntax checks. Use HOST=0.0.0.0 and PORT for remote hosting.
