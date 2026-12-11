# FinDesk Terminal
Bloomberg-inspired Indian IPO and capital-market research workstation.

## Run
Node.js 22+, no external npm dependencies.
```sh
git clone https://github.com/mad-codes7/temppp.git
cd temppp
npm start
```
Open http://127.0.0.1:3000 or https://findesk-terminal.onrender.com.

## Terminal commands

| Command | Function |
| --- | --- |
| HOME | Market overview, IPO monitor, subscription analysis, currency history and calculator |
| IPO [issuer] | Search, filter and research tracked IPOs |
| EQ TCS | Annual company financial research |
| CMP TCS INFY | Compare annual financial performance |
| NEWS | RBI headlines and official disclosure links |
| CALC | Hypothetical IPO investment and return calculations |
| HELP | Command directory and keyboard shortcuts |

Ctrl+K focuses the command input; F1 opens help.

## Data and architecture
Browser terminal → Node.js JSON API → public data ingestion, validation and caching.
No Demat account or API key required.
- Xflot (https://xflot.com/api-docs): tracked IPO calendar, price bands, lot sizes and subscription figures.
- ipos.markets (https://ipos.markets/api-docs): subscription categories and exact versus lower-bound totals.
- Frankfurter (https://frankfurter.dev) and ECB (https://data.ecb.europa.eu/): daily USD/INR reference rates.
- RBI (https://www.rbi.org.in/Scripts/rss.aspx): press releases and notification headlines.
- TCS, Infosys and Wipro: curated annual disclosures with source links.

Missing provider values are not fabricated. Demo market and IPO data are explicitly fictional. Live equity quotes are not connected. The application is for educational research, not trading or investment advice.

## Tests
`npm test` runs the backend, calculator, feed parser and frontend command regression tests.
`npm run check:feeds` checks external data availability. Render builds run these checks and frontend syntax validation.
