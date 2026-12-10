// FinDesk 2.0 — dependency-free financial analytics, executed on the server.
// Returns are arithmetic daily returns; annualization uses 252 observations/year.
const fail=m=>{throw Object.assign(new Error(m),{status:400})};
const finite=(v,name,min,max)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)fail(name+' must be between '+min+' and '+max);return v};
const integer=(v,name,min,max)=>{finite(v,name,min,max);if(!Number.isInteger(v))fail(name+' must be an integer');return v};
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const variance=a=>{const m=mean(a);return a.reduce((s,v)=>s+(v-m)**2,0)/(a.length-1)};
const quantile=(a,p)=>{const s=[...a].sort((x,y)=>x-y),i=(s.length-1)*p,j=Math.floor(i);return s[j]+(s[Math.min(j+1,s.length-1)]-s[j])*(i-j)};
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const cov=(a,b)=>{const x=mean(a),y=mean(b);return a.reduce((s,v,i)=>s+(v-x)*(b[i]-y),0)/(a.length-1)};
const dateOK=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export function validateSeries(rows,{min=31}={}){
 if(!Array.isArray(rows)||rows.length<min||rows.length>1500)fail('Supply '+min+'–1500 daily observations.');
 let last='';
 return rows.map((r,i)=>{if(!Array.isArray(r)||r.length!==2||!dateOK(r[0])||r[0]<=last)fail('Dates must be unique, valid and ascending (row '+(i+1)+').');last=r[0];return [r[0],finite(r[1],'Adjusted close',0.000001,1e9)]});
}
function stats(returns,rf=0){
 const daily=mean(returns),sd=Math.sqrt(variance(returns)),years=returns.length/252,tail=quantile(returns,.05);
 let wealth=1,peak=1,drawdown=0;
 for(const r of returns){wealth*=1+r;peak=Math.max(peak,wealth);drawdown=Math.max(drawdown,1-wealth/peak)}
 const annual=wealth**(1/years)-1,vol=sd*Math.sqrt(252);
 if(!Number.isFinite(wealth)||!Number.isFinite(annual)||!Number.isFinite(vol))fail('Price series produces non-finite results. Check adjusted prices and units.');
 return {observations:returns.length,totalReturn:wealth-1,annualReturn:annual,annualVolatility:vol,sharpe:sd>1e-12?(daily-rf/252)/sd*Math.sqrt(252):null,maxDrawdown:drawdown,var95:Math.max(0,-tail),expectedShortfall95:Math.max(0,-mean(returns.filter(r=>r<=tail)))};
}
export function portfolioRisk(body){
 if(!Array.isArray(body.assets)||body.assets.length<1||body.assets.length>8)fail('Provide 1–8 assets.');
 const names=new Set(),assets=body.assets.map(a=>{if(!a||typeof a.name!=='string'||!a.name.trim()||a.name.length>40||names.has(a.name))fail('Use unique asset names (1–40 characters).');names.add(a.name);return {name:a.name,weight:finite(a.weight,'Weight',0,1),rows:validateSeries(a.rows)}});
 const sum=assets.reduce((s,a)=>s+a.weight,0);if(Math.abs(sum-1)>1e-6)fail('Weights must sum to 100%.');
 const maps=assets.map(a=>new Map(a.rows)),dates=assets[0].rows.map(r=>r[0]).filter(d=>maps.every(m=>m.has(d)));
 if(dates.length<31)fail('At least 31 matching dates are required.');
 const rs=maps.map(m=>dates.slice(1).map((d,i)=>m.get(d)/m.get(dates[i])-1));
 const daily=dates.slice(1).map((_,i)=>rs.reduce((s,r,j)=>s+r[i]*assets[j].weight,0));
 const rf=finite(body.riskFree??0,'Risk-free rate',-0.1,0.5),capital=finite(body.capital??100000,'Capital',1,1e10);
 const correlation=rs.map(a=>rs.map(b=>{const sd=Math.sqrt(variance(a)*variance(b));return sd>1e-16?clamp(cov(a,b)/sd,-1,1):null}));
 let v=capital;const curve=[[dates[0],capital],...daily.map((r,i)=>[dates[i+1],v*=1+r])];
 const s=stats(daily,rf);return {...s,var95Amount:s.var95*capital,expectedShortfall95Amount:s.expectedShortfall95*capital,capital,curve,correlation,assets:assets.map((a,i)=>({name:a.name,weight:a.weight,...stats(rs[i],rf)})),start:dates[0],end:dates.at(-1),method:'Daily constant-weight rebalanced portfolio; historical 95% one-day VaR and ES; 252 trading days/year. No fees.'};
}
// Seeded PRNG + Box-Muller independent Gaussian increments; reproducible GBM.
function rng(seed){let s=seed>>>0;return ()=>{s=(s+0x6D2B79F5)|0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}}
export function monteCarlo(body){
 const capital=finite(body.capital,'Capital',1,1e10),mu=finite(body.expectedReturn,'Expected annual return',-.8,1),sigma=finite(body.volatility,'Annual volatility',0,1.5),years=integer(body.years,'Years',1,20),paths=integer(body.paths??5000,'Paths',500,10000),seed=integer(body.seed??42,'Seed',0,4294967295);
 const random=rng(seed),steps=years*12,dt=1/12,drift=(mu-sigma*sigma/2)*dt,shock=sigma*Math.sqrt(dt),columns=Array.from({length:steps+1},()=>[]),examples=[];
 for(let p=0;p<paths;p++){let v=capital;const sample=p<20?[capital]:null;columns[0].push(v);
  for(let t=1;t<=steps;t++){const z=Math.sqrt(-2*Math.log(Math.max(random(),1e-12)))*Math.cos(2*Math.PI*random());v*=Math.exp(drift+shock*z);columns[t].push(v);if(sample)sample.push(v)}
  if(sample)examples.push(sample);
 }
 const bands=columns.map((a,i)=>({month:i,p05:quantile(a,.05),p25:quantile(a,.25),median:quantile(a,.5),p75:quantile(a,.75),p95:quantile(a,.95)}));
 const final=columns.at(-1);return {capital,years,paths,seed,expectedValue:mean(final),probabilityLoss:final.filter(x=>x<capital).length/paths,bands,examples,terminal:bands.at(-1),method:'Geometric Brownian motion, monthly independent normal increments, constant annual drift and volatility. Hypothetical; excludes fees, tax and cash flows.'};
}
export function backtest(body){
 const rows=validateSeries(body.rows),strategy=body.strategy??'sma';
 if(!['sma','momentum','rsi'].includes(strategy))fail('Unknown strategy.');
 const capital=finite(body.capital??100000,'Capital',1,1e10),fee=finite(body.feeBps??10,'Fee (bps)',0,500)/10000;
 const px=rows.map(r=>r[1]),prefix=[0];for(const p of px)prefix.push(prefix.at(-1)+p);
 const sma=(i,n)=>(prefix[i+1]-prefix[i+1-n])/n;
 let start,signal,indicator,description;
 if(strategy==='sma'){
  const fast=integer(body.fast,'Fast SMA',2,200),slow=integer(body.slow,'Slow SMA',3,400);
  if(fast>=slow)fail('Fast SMA must be smaller than slow SMA.');
  start=slow-1;signal=i=>Number(sma(i,fast)>sma(i,slow));indicator=i=>({fast:sma(i,fast),slow:sma(i,slow)});description='SMA '+fast+'/'+slow+' crossover';
 }else{
  const lookback=integer(body.lookback??14,'Lookback',2,200);start=lookback;
  if(strategy==='momentum'){signal=i=>Number(px[i]>px[i-lookback]);indicator=i=>({momentum:px[i]/px[i-lookback]-1});description='Positive '+lookback+'-day momentum'}
  else{
   const low=finite(body.oversold??30,'Oversold RSI',1,99),high=finite(body.overbought??70,'Overbought RSI',1,99);if(low>=high)fail('Oversold RSI must be below overbought RSI.');
   const values=Array(px.length).fill(null);let gain=0,loss=0;
   for(let i=1;i<=lookback&&i<px.length;i++){const delta=px[i]-px[i-1];gain+=Math.max(0,delta);loss+=Math.max(0,-delta)}
   gain/=lookback;loss/=lookback;
   const rsi=()=>loss===0?(gain===0?50:100):100-100/(1+gain/loss);
   values[lookback]=rsi();
   for(let i=lookback+1;i<px.length;i++){const delta=px[i]-px[i-1];gain=(gain*(lookback-1)+Math.max(0,delta))/lookback;loss=(loss*(lookback-1)+Math.max(0,-delta))/lookback;values[i]=rsi()}
   signal=(i,pos)=>values[i]<=low?1:values[i]>=high?0:pos;indicator=i=>({rsi:values[i]});description='Wilder RSI '+lookback+' ('+low+'/'+high+') mean reversion';
  }
 }
 if(rows.length<start+3)fail('Insufficient observations for this lookback; add more history.');
 let wealth=capital,position=0,buyhold=capital*(1-fee),trades=[],returns=[],benchmarkReturns=[],curve=[{date:rows[start][0],strategy:capital,benchmark:capital,...indicator(start)}];
 // Prior-close signal; execution at next close, returns only after execution.
 for(let i=start+1;i<rows.length;i++){const before=wealth,beforeB=buyhold,r=px[i]/px[i-1]-1;
  wealth*=1+position*r;buyhold*=1+r;
  const target=i===rows.length-1?0:signal(i-1,position);
  if(target!==position){wealth*=1-fee;trades.push({date:rows[i][0],side:target?'BUY':'SELL',price:px[i],value:wealth});position=target}
  if(i===rows.length-1)buyhold*=1-fee;
  returns.push(wealth/before-1);benchmarkReturns.push(i===start+1?buyhold/capital-1:buyhold/beforeB-1);
  curve.push({date:rows[i][0],strategy:wealth,benchmark:buyhold,...indicator(i)});
 }
 return {capital,finalValue:wealth,benchmarkValue:buyhold,trades,curve,strategy:stats(returns),benchmark:stats(benchmarkReturns),method:description+'; long/cash, prior-close signal and next-close execution; fee per entry/exit, forced liquidation at final close. Buy-and-hold includes entry and exit fees. Adjusted closes; no slippage or taxes.'};
}
const scoreRules=[
 ['revenueGrowth','Revenue growth',20,x=>clamp((x+10)/40),'−10% = 0; +30% = full points',-100,10000],
 ['margin','Net margin',20,x=>clamp(x/25),'0% = 0; 25% = full points',-1000,1000],
 ['roe','Return on equity',15,x=>clamp(x/25),'0% = 0; 25% = full points',-1000,1000],
 ['debtEquity','Debt/equity',15,x=>clamp(1-x/2),'0x = full points; ≥2x = 0',0,1000],
 ['valuation','Offer P/E vs peer P/E',20,x=>clamp(1.5-x),'≤0.5x peer = full points; ≥1.5x = 0',0,1000],
 ['subscription','Total subscription',10,x=>clamp(Math.log1p(x)/Math.log(21)),'0x = 0; ≥20x = full points',0,100000]
];
export function ipoScore(body){
 let earned=0,coverage=0;
 const factors=scoreRules.map(([key,label,weight,fn,rule,min,max])=>{const v=body[key];if(v===null||v===undefined)return {key,label,weight,value:null,points:null,rule};
 const value=finite(v,label,min,max),points=weight*fn(value);earned+=points;coverage+=weight;return {key,label,weight,value,points,rule}});
 return {score:coverage>=60?earned/coverage*100:null,coverage,earned,maxObserved:coverage,factors,method:'User-selected heuristic thresholds, normalized over available factors. Minimum 60% weight coverage; not a predictive model or investment recommendation. Missing factors excluded, not scored zero.'};
}
export function screener(body,companies){
 const year=integer(body.year??2026,'Fiscal year',2020,2035),margin=finite(body.minMargin??-100,'Minimum margin',-1000,1000),growth=body.minGrowth==null?null:finite(body.minGrowth,'Minimum growth',-1000,1000),eps=body.minEPS==null?null:finite(body.minEPS,'Minimum EPS',-100000,100000),sort=body.sort??'margin';
 if(!['margin','growth','revenue','profit','eps','roe','roce','debtEquity','pe'].includes(sort))fail('Invalid sort field');
 const filters=[['roe',body.minROE,'Minimum ROE',-1000,1000,1],['roce',body.minROCE,'Minimum ROCE',-1000,1000,1],['debtEquity',body.maxDebt,'Maximum debt/equity',0,1000,-1],['pe',body.maxPE,'Maximum P/E',0,100000,-1]].map(([k,v,label,min,max,dir])=>[k,v==null?null:finite(v,label,min,max),dir]);
 const optional=(v,label,min=-1e12,max=1e12)=>v==null?null:finite(v,label,min,max);
 let universe=companies.map(c=>{const y=c.years.find(a=>a.year===year),p=c.years.find(a=>a.year===year-1);return y?{symbol:c.symbol,name:c.name,year,revenue:y.revenue,profit:y.profit,eps:y.eps,prevRevenue:p?.revenue??null,equity:null,debt:null,ebit:null,capitalEmployed:null,price:null,source:c.source,url:c.url}:null}).filter(Boolean);
 if(body.imported!=null){
  if(!Array.isArray(body.imported)||body.imported.length>500)fail('Import at most 500 fundamental rows.');
  const imported=body.imported.map(r=>{
   if(!r||typeof r.symbol!=='string'||!/^[A-Z0-9][A-Z0-9._&-]{0,24}$/.test(r.symbol))fail('Invalid imported company symbol.');
   return {symbol:r.symbol,name:r.symbol,year:integer(r.year,'Imported fiscal year',2020,2035),revenue:finite(r.revenue,'Revenue',.000001,1e12),profit:finite(r.profit,'Net income',-1e12,1e12),eps:optional(r.eps,'EPS',-1e8,1e8),prevRevenue:optional(r.prevRevenue,'Prior revenue',.000001),equity:optional(r.equity,'Average equity'),debt:optional(r.debt,'Debt',0),ebit:optional(r.ebit,'EBIT'),capitalEmployed:optional(r.capitalEmployed,'Average capital employed'),price:optional(r.price,'Observed price',.000001,1e9),source:'User-imported disclosures; not independently verified',url:null};
  }).filter(r=>r.year===year);
  if(new Set(imported.map(r=>r.symbol)).size!==imported.length)fail('Duplicate imported symbol for fiscal year.');
  const used=new Set(imported.map(r=>r.symbol));universe=universe.filter(r=>!used.has(r.symbol)).concat(imported);
 }
 const rows=universe.map(r=>({...r,margin:r.revenue?r.profit/r.revenue*100:null,growth:r.prevRevenue?(r.revenue/r.prevRevenue-1)*100:null,roe:r.equity>0?r.profit/r.equity*100:null,roce:r.capitalEmployed>0&&r.ebit!=null?r.ebit/r.capitalEmployed*100:null,debtEquity:r.equity>0&&r.debt!=null?r.debt/r.equity:null,pe:r.price!=null&&r.eps>0?r.price/r.eps:null}))
 .filter(r=>r.margin!=null&&r.margin>=margin&&(growth===null||(r.growth!=null&&r.growth>=growth))&&(eps===null||(r.eps!=null&&r.eps>=eps))&&filters.every(([k,v,dir])=>v===null||(r[k]!=null&&dir*(r[k]-v)>=0)))
 .sort((a,b)=>{if(a[sort]==null)return b[sort]==null?0:1;if(b[sort]==null)return -1;return ['debtEquity','pe'].includes(sort)?a[sort]-b[sort]:b[sort]-a[sort]});
 return {year,rows,universe:universe.length,method:'Annual disclosures plus optional user-imported financials. ROE = PAT / average equity; ROCE = EBIT / average capital employed; debt/equity uses supplied debt and average equity; P/E uses manually supplied price / EPS. Missing or non-positive denominators excluded; P/E and debt ratios rank low to high. No live prices.'};
}
