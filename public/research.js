// Manually curated, dated figures from issuer disclosures; not a live quote feed.
// Revenue and attributable net income in INR crore, EPS in INR/share.
export const companies=[
 {symbol:'TCS',name:'Tata Consultancy Services',sector:'IT services',source:'TCS Integrated Annual Report 2025–26, Board’s Report',url:'https://www.tcs.com/content/dam/tcs/investor-relations/financial-statements/2025-26/ar/annual-report-2025-2026.pdf',years:[{year:2025,revenue:255324,profit:48553,eps:134.19},{year:2026,revenue:267021,profit:49210,eps:null}]},
 {symbol:'INFY',name:'Infosys',sector:'IT services',source:'Infosys consolidated IFRS three-year data sheet',url:'https://www.infosys.com/investors/reports-filings/financials/data-sheet.html',years:[{year:2024,revenue:153670,profit:26233,eps:63.39},{year:2025,revenue:162990,profit:26713,eps:64.50},{year:2026,revenue:178650,profit:29440,eps:71.58}]},
 {symbol:'WIPRO',name:'Wipro',sector:'IT services',source:'Wipro FY26 results, 16 April 2026 (rounded)',url:'https://www.wipro.com/newsroom/press-releases/2026/wipro-announces-results-for-the-quarter-and-year-ended-march-31-2026/',years:[{year:2026,revenue:92620,profit:13200,eps:12.6}]}
];
export function lookup(q=''){const s=String(q).trim().toUpperCase();return companies.filter(c=>!s||[c.symbol,c.name,c.sector].some(v=>v.toUpperCase().includes(s)))}
export function calculate(price,lot,lots,gain){if(![price,lot,lots,gain].every(Number.isFinite)||price<=0||price>100000||!Number.isInteger(lot)||lot<1||lot>100000||!Number.isInteger(lots)||lots<1||lots>1000||gain< -100||gain>1000)return null;const invested=price*lot*lots;return {invested,profit:invested*gain/100,value:invested*(1+gain/100),returnPct:gain}}
