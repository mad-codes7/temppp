import test from 'node:test';
import assert from 'node:assert/strict';
import {portfolioRisk,monteCarlo,backtest,ipoScore,screener,validateSeries} from '../analytics/engine.mjs';
import {companies} from '../public/research.js';
import {parseCSV,parseFundCSV} from '../public/analytics.js';
import {createServer} from '../server.mjs';
const near=(a,b,t=1e-7)=>assert.ok(Math.abs(a-b)<=t, a+' != '+b);
const dates=n=>Array.from({length:n},(_,i)=>new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10));
const rows=(n,fn)=>dates(n).map((d,i)=>[d,fn(i)]);
test('IPO factors are weighted and missing factors are not fabricated',()=>{
 const full=ipoScore({revenueGrowth:30,margin:25,roe:25,debtEquity:0,valuation:.5,subscription:20});
 near(full.score,100);assert.equal(full.coverage,100);
 const partial=ipoScore({subscription:20});assert.equal(partial.score,null);assert.equal(partial.coverage,10);
 assert.equal(partial.factors[0].points,null);
 assert.throws(()=>ipoScore({debtEquity:-1}),{status:400});
});
test('screener excludes missing periods and missing requested growth',()=>{
 const all=screener({year:2026,sort:'margin'},companies);assert.equal(all.rows.length,3);
 const growth=screener({year:2026,minGrowth:0,sort:'growth'},companies);assert.ok(growth.rows.length<3);assert.ok(growth.rows.every(x=>x.growth>=0));
 const eps=screener({year:2026,minEPS:10},companies);assert.ok(!eps.rows.some(x=>x.symbol==='TCS'));
});
test('portfolio risk aligns dates, weights and calculates correlation',()=>{
 const a=rows(50,i=>100+i+Math.sin(i)*2),b=a.map(([d,v])=>[d,v*2]);
 const r=portfolioRisk({assets:[{name:'A',weight:.6,rows:a},{name:'B',weight:.4,rows:b}],capital:100000,riskFree:.06});
 near(r.totalReturn,a.at(-1)[1]/a[0][1]-1);near(r.correlation[0][1],1);assert.equal(r.observations,49);assert.equal(r.curve.length,50);
 assert.ok(r.annualVolatility>0);assert.ok(r.maxDrawdown>=0);assert.ok(r.var95>=0);
 assert.throws(()=>portfolioRisk({assets:[{name:'A',weight:.5,rows:a}]}),{status:400});
});
test('constant price has zero risk, no defined Sharpe',()=>{
 const r=portfolioRisk({assets:[{name:'Flat',weight:1,rows:rows(35,()=>100)}]});near(r.annualVolatility,0);near(r.maxDrawdown,0);assert.equal(r.sharpe,null);near(r.var95,0);near(r.expectedShortfall95,0);
});
test('GBM deterministic seed and zero-volatility analytical result',()=>{
 const b={capital:100000,expectedReturn:.12,volatility:0,years:2,paths:500,seed:7};
 const r=monteCarlo(b);near(r.terminal.median,100000*Math.exp(.24));assert.equal(r.probabilityLoss,0);
 assert.deepEqual(monteCarlo({...b,volatility:.2}),monteCarlo({...b,volatility:.2}));
 const v=monteCarlo({...b,volatility:.2});assert.ok(v.terminal.p05<v.terminal.median&&v.terminal.median<v.terminal.p95);
 assert.throws(()=>monteCarlo({...b,paths:10001}),{status:400});
});
test('backtest executes prior-close signal at next close and charges both fees',()=>{
 const a=rows(45,i=>100+i),r=backtest({rows:a,fast:2,slow:3,capital:100000,feeBps:10});
 assert.equal(r.trades[0].side,'BUY');assert.equal(r.trades[0].date,a[3][0]);assert.equal(r.trades.at(-1).side,'SELL');
 near(r.finalValue,100000*.999*(a.at(-1)[1]/a[3][1])*.999);
 near(r.benchmarkValue,100000*.999*(a.at(-1)[1]/a[2][1])*.999);
 assert.throws(()=>backtest({rows:a,fast:5,slow:3}),{status:400});
});
test('CSV importer rejects invalid dates, gaps, duplicates and bad prices',()=>{
 const valid='date,A,B\n'+rows(35,i=>100+i).map(([d,v])=>d+','+v+','+(v*2)).join('\n');
 const d=parseCSV(valid);assert.equal(d.names.length,2);assert.equal(d.dates.length,35);
 assert.throws(()=>parseCSV(valid.replace('2025-01-02','2025-01-01')));
 assert.throws(()=>parseCSV(valid.replace(',100,200',',0,200')));
 assert.throws(()=>validateSeries(rows(35,i=>i===4?0:100)),{status:400});
});
test('analytics HTTP endpoints perform computation and enforce JSON validation',async t=>{
 const s=createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));t.after(()=>s.close());const base='http://127.0.0.1:'+s.address().port;
 const post=async(p,b)=>fetch(base+'/api/analytics/'+p,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});
 const r=await post('score',{margin:25});assert.equal(r.status,200);assert.equal((await r.json()).data.coverage,20);
 assert.equal((await post('risk',{assets:[]})).status,400);assert.equal((await post('unknown',{})).status,404);
 assert.equal((await fetch(base+'/api/analytics/score')).status,405);
 assert.equal((await fetch(base+'/analytics.js')).status,200);
});

test('advanced screener calculates ratios from imported annual data',()=>{
 const imported=parseFundCSV('symbol,year,revenue,profit,eps,prevRevenue,equity,debt,ebit,capitalEmployed,price\nEXAMPLE,2026,1000,200,10,800,500,100,250,1000,150');
 const r=screener({year:2026,imported,minROE:30,minROCE:20,maxDebt:.5,maxPE:20,sort:'pe'},companies);
 assert.equal(r.rows.length,1);const c=r.rows[0];assert.equal(c.symbol,'EXAMPLE');near(c.roe,40);near(c.roce,25);near(c.debtEquity,.2);near(c.pe,15);near(c.growth,25);
 assert.throws(()=>parseFundCSV('symbol,year,revenue,profit,eps,prevRevenue,equity,debt,ebit,capitalEmployed,price\nA,2026,0,20,,,,,,,'));
});
test('momentum and Wilder RSI obey prior-close execution',()=>{
 const a=rows(60,i=>100+i);
 const m=backtest({rows:a,strategy:'momentum',lookback:5,capital:100000,feeBps:0});
 assert.equal(m.trades[0].date,a[6][0]);near(m.finalValue,100000*a.at(-1)[1]/a[6][1]);
 const r=backtest({rows:a,strategy:'rsi',lookback:14,oversold:30,overbought:70,capital:100000,feeBps:0});
 assert.equal(r.trades.length,0);near(r.finalValue,100000);near(r.curve[0].rsi,100);
 const down=rows(60,i=>100-i),d=backtest({rows:down,strategy:'rsi',lookback:14,oversold:30,overbought:70});
 assert.equal(d.trades[0].date,down[15][0]);
 assert.throws(()=>backtest({rows:a,strategy:'rsi',lookback:14,oversold:80,overbought:20}),{status:400});
});
