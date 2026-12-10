# FinDesk Terminal
Bloomberg-inspired Indian IPO and capital-market research workstation. Academic FinTech project — Madhur Biradar, roll 65.

## Run locally
Node.js 22+. No external npm dependencies.
```sh
git clone https://github.com/mad-codes7/temppp.git
cd temppp
npm start
```
Open http://127.0.0.1:3000 or https://findesk-terminal.onrender.com.

## Public data
No account, Demat account or API key required for the public research workspace.
- Xflot (https://xflot.com/api-docs): tracked IPO calendar, price bands, lot sizes and reported subscription; shared cache, attribution and disclaimer.
- ipos.markets (https://ipos.markets/api-docs): category subscriptions, exact vs lower-bound totals and issue directory. Xflot issuer details provide a fallback.
- Frankfurter (https://frankfurter.dev): daily USD/INR reference rates; ECB (https://data.ecb.europa.eu/) cross rates are the fallback.
- RBI (https://www.rbi.org.in/Scripts/rss.aspx): press-release and notification RSS headlines, linked to originals.
- TCS, Infosys and Wipro: curated annual disclosure figures with source links and fiscal-year labels (not a live feed).

Missing upstream fields are not fabricated. The public quote screen is a historical financial research tool, not a real-time equity trading feed. Live NSE/BSE prices need an appropriately licensed provider. P/E and paper portfolio valuations use manually entered prices. Demo IPOs and market charts are explicitly fictional; annual disclosure research remains actual. No trade execution.

## Commands
HOME; IPO [issuer]; EQ TCS; CMP TCS INFY; NEWS; PORT; CALC; HELP. Ctrl+K focuses the command input, F1 opens help. IPO search operates across the tracked directory before pagination. Portfolio positions, manually entered marks and CSV exports are browser-local.

## Verification
`npm test` runs backend, calculation, parser and frontend event-harness regression tests. `npm run check:feeds` attempts real upstream requests; external failures are reported separately. Render builds run both checks and frontend syntax validation. Source availability may vary.
