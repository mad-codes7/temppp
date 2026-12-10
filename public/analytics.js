// Interactive quantitative research workspaces. All computations run on the API.
const $=id=>document.getElementById(id);
const esc=s=>String(s??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=x=>x==null||!Number.isFinite(x)?'—':x.toLocaleString('en-IN',{maximumFractionDigits:2});
const money=x=>x==null?'—':'₹ '+num(x);
const pct=x=>x==null?'—':num(x*100)+'%';
const modules=['SCORE','SCREEN','RISK','SIM','BACKTEST'];
export const analyticsTabs=modules;
const configs={
 SCORE:{title:'IPO INTELLIGENCE / FACTOR SCORE',sub:'EXPLAINABLE RESEARCH',fields:[['revenueGrowth','Revenue growth (%)',-100,10000,.1,''],['margin','Net profit margin (%)',-1000,1000,.1,''],['roe','Return on equity (%)',-1000,1000,.1,''],['debtEquity','Debt / equity (x)',0,1000,.01,''],['valuation','Offer P/E ÷ peer P/E (x)',0,1000,.01,''],['subscription','Total subscription (x)',0,100000,.1,'']]},
 SCREEN:{title:'EQUITY SCREENER / FUNDAMENTALS',sub:'ANNUAL DISCLOSURES',fields:[['year','Fiscal year',2024,2026,1,2026],['minMargin','Minimum margin (%)',-1000,1000,.1,0],['minGrowth','Minimum revenue growth (%)',-1000,1000,.1,''],['minEPS','Minimum EPS (₹)',-100000,100000,.1,'']]},
 RISK:{title:'PORTFOLIO RISK / HISTORICAL ANALYSIS',sub:'MULTI-ASSET · DAILY REBALANCE',fields:[['capital','Portfolio capital (₹)',1,1e10,1,100000],['riskFree','Annual risk-free rate (%)',-10,50,.1,6]]},
 SIM:{title:'MONTE CARLO / FORWARD SCENARIOS',sub:'SEEDED GBM ENGINE',fields:[['capital','Initial investment (₹)',1,1e10,1,100000],['expectedReturn','Expected annual return (%)',-80,100,.1,12],['volatility','Annual volatility (%)',0,150,.1,20],['years','Years',1,20,1,5],['paths','Number of simulations',500,10000,100,5000],['seed','Random seed',0,4294967295,1,42]]},
 BACKTEST:{title:'STRATEGY LAB / SMA BACKTEST',sub:'LONG / CASH · NEXT-CLOSE EXECUTION',fields:[['capital','Initial investment (₹)',1,1e10,1,100000],['fast','Fast SMA (days)',2,200,1,10],['slow','Slow SMA (days)',3,400,1,30],['feeBps','Fee per transaction (bps)',0,500,1,10]]}
};
const state=Object.fromEntries(modules.map(t=>[t,{values:Object.fromEntries(configs[t].fields.map(([k,,,,,v])=>[k,String(v)])),result:null,error:'',busy:false,source:'',data:null,weights:{},asset:'',sort:'margin'}]));
let active='',selectedIPO=null,notify=()=>{};
const table=(head,rows)=>'<div class="scroll"><table><thead><tr>'+head.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const link=(u,t)=>{try{const a=new URL(u);return a.protocol==='https:'?'<a href="'+esc(a.href)+'" target="_blank" rel="noopener noreferrer">'+esc(t)+'</a>':''}catch{return ''}};
function panel(title,body,sub=''){return '<section class="panel"><div class="panel-head"><h2>'+esc(title)+'</h2><small>'+esc(sub)+'</small></div>'+body+'</section>'}
const tiles=items=>'<div class="analytics-tiles">'+items.map(([k,v,c])=>'<div><small>'+esc(k)+'</small><strong class="'+esc(c||'')+'">'+esc(v)+'</strong></div>').join('')+'</div>';
function lineChart(series,labels,{currency=false}={}){
 const all=series.flatMap(s=>s.values).filter(Number.isFinite);if(!all.length)return '';
 let lo=Math.min(...all),hi=Math.max(...all);if(hi===lo){lo-=Math.max(1,Math.abs(lo)*.01);hi+=Math.max(1,Math.abs(hi)*.01)}
 const x=(i,n)=>12+i*635/Math.max(1,n-1),y=v=>18+(hi-v)/(hi-lo)*205;
 const ticks=Array.from({length:5},(_,i)=>{const v=hi-(hi-lo)*i/4;return '<path d="M12 '+y(v)+'H647" stroke="#292b2d"/><text x="652" y="'+(y(v)+4)+'">'+esc(currency?money(v):num(v))+'</text>'}).join('');
 const curves=series.map(s=>'<polyline points="'+s.values.map((v,i)=>x(i,s.values.length)+','+y(v)).join(' ')+'" fill="none" stroke="'+s.color+'" stroke-width="'+(s.width||1.5)+'" stroke-opacity="'+(s.opacity??1)+'"/>').join('');
 return '<svg class="chart analytics-chart" viewBox="0 0 770 250" role="img" aria-label="Financial analysis time series">'+ticks+curves+'<text x="12" y="242">'+esc(labels[0])+'</text><text x="640" y="242" text-anchor="end">'+esc(labels.at(-1))+'</text></svg><div class="chart-legend">'+series.filter(s=>s.label).map(s=>'<span><i style="background:'+s.color+'"></i>'+esc(s.label)+'</span>').join('')+'</div>';
}
function fields(tab){const s=state[tab];return '<div class="analytics-fields">'+configs[tab].fields.map(([k,label,min,max,step])=>'<label>'+esc(label)+'<input type="number" data-av="'+k+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+esc(s.values[k])+'" '+(['SCORE','SCREEN'].includes(tab)?'':'required')+'></label>').join('')+'</div>'}
function dataControls(tab){const s=state[tab];return '<div class="data-import"><div class="toolbar"><button data-analysis-action="fx" type="button">LOAD REAL USD/INR</button><button data-analysis-action="sample" type="button">LOAD SYNTHETIC SAMPLE</button><label class="upload-label">IMPORT CSV<input type="file" accept=".csv,text/csv" data-analysis-file></label><button type="button" data-analysis-action="template">DOWNLOAD CSV TEMPLATE</button></div><p class="muted">CSV format: date,Asset A,Asset B… — adjusted close in one currency, ascending YYYY-MM-DD; 31–1500 rows, maximum 8 assets. No missing prices. Import data you have permission to use.</p>'+(s.data?'<div class="data-summary"><b>'+esc(s.source)+'</b><small>'+s.data.dates.length+' observations · '+esc(s.data.dates[0])+' → '+esc(s.data.dates.at(-1))+'</small></div>'+(tab==='RISK'?'<div class="analytics-fields">'+s.data.names.map((n,i)=>'<label>'+esc(n)+' WEIGHT (%)<input data-weight="'+i+'" type="number" min="0" max="100" step="0.01" value="'+esc(s.weights[i])+'"></label>').join('')+'</div>':'<label>Instrument <select data-asset>'+s.data.names.map((n,i)=>'<option value="'+i+'" '+(String(i)===s.asset?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></label>'):'<p class="muted">Load a dataset to run the engine.</p>')+'</div>'}
function inputBody(tab){const s=state[tab];let intro='';
 if(tab==='SCORE')intro='<p class="muted">Enter financial figures from the prospectus or company disclosures. Blank values stay missing. Score requires at least 60% weighted coverage.</p><div class="toolbar"><button type="button" data-analysis-action="ipo">USE SELECTED IPO SUBSCRIPTION</button><button type="button" data-analysis-action="sample">LOAD ILLUSTRATIVE FACTORS</button></div><p class="muted">'+esc(s.source||'No factors supplied')+'</p>';
 if(tab==='SCREEN')intro='<p class="muted">Filter the curated company disclosure universe. Missing fiscal-year values are not estimated.</p>';
 if(tab==='SIM')intro='<p class="muted">Specify annual drift, volatility and investment horizon. This is a hypothetical stochastic model, not a forecast.</p>';
 return '<form id="analysis-form" data-engine="'+tab+'">'+intro+(['RISK','BACKTEST'].includes(tab)?dataControls(tab):'')+fields(tab)+(tab==='SCREEN'?'<label>Rank by <select data-sort>'+[['margin','Net margin'],['growth','Revenue growth'],['revenue','Revenue'],['profit','Net income'],['eps','EPS']].map(([k,n])=>'<option value="'+k+'" '+(s.sort===k?'selected':'')+'>'+n+'</option>').join('')+'</select></label>':'')+'<div class="toolbar"><button class="primary" type="submit" '+(s.busy?'disabled':'')+'>'+ (s.busy?'COMPUTING…':'RUN ANALYSIS')+'</button><button type="button" data-analysis-action="reset">RESET</button></div></form>';
}
function statTiles(r){return tiles([['TOTAL RETURN',pct(r.totalReturn),r.totalReturn<0?'red':'green'],['ANNUALIZED RETURN',pct(r.annualReturn)],['ANNUAL VOLATILITY',pct(r.annualVolatility)],['SHARPE RATIO',num(r.sharpe)],['MAX DRAWDOWN',pct(r.maxDrawdown),'red'],['1D 95% VaR',pct(r.var95)],['1D EXPECTED SHORTFALL',pct(r.expectedShortfall95)],['DAILY RETURNS',num(r.observations)]])}
function resultBody(tab){
 const s=state[tab],r=s.result;if(s.busy)return '<div class="empty">Computing on FinDesk server…</div>';if(s.error)return '<div class="empty red" role="alert">'+esc(s.error)+'</div>';if(!r)return '<div class="empty">Set parameters and run the engine to see results.</div>';
 let b='';
 if(tab==='SCORE'){b=tiles([['RESEARCH SCORE',r.score==null?'INSUFFICIENT DATA':num(r.score)+' / 100','amber'],['WEIGHT COVERAGE',num(r.coverage)+'%'],['WEIGHTED POINTS',num(r.earned)+' / '+r.maxObserved]]);b+='<div class="factor-list">'+r.factors.map(f=>'<div><div class="row"><b>'+esc(f.label)+'</b><span>'+esc(f.points==null?'MISSING':num(f.points)+' / '+f.weight)+'</span></div><div class="track"><span style="width:'+(f.points==null?0:f.points/f.weight*100)+'%"></span></div><small>'+esc(f.rule)+'</small></div>').join('')+'</div>'}
 if(tab==='SCREEN'){b=tiles([['MATCHES',num(r.rows.length)],['UNIVERSE',num(r.universe)],['FISCAL YEAR',String(r.year)]]);b+=r.rows.length?table(['RANK','SYMBOL','REVENUE ₹ Cr','PAT ₹ Cr','NET MARGIN','GROWTH','EPS ₹'],r.rows.map((x,i)=>[i+1,x.symbol,num(x.revenue),num(x.profit),x.margin==null?'—':num(x.margin)+'%',x.growth==null?'—':num(x.growth)+'%',num(x.eps)])):'<div class="empty">No companies meet these filters.</div>';b+='<div class="linklist">'+r.rows.map(x=>link(x.url,x.symbol+' · '+x.source)).join('')+'</div>'}
 if(tab==='RISK'){b=statTiles(r)+tiles([['95% VaR AMOUNT',money(r.var95Amount)],['95% ES AMOUNT',money(r.expectedShortfall95Amount)],['MATCHED PERIOD',r.start+' → '+r.end]])+lineChart([{label:'Rebalanced portfolio',color:'#ff9f0a',values:r.curve.map(x=>x[1])}],r.curve.map(x=>x[0]),{currency:true});b+='<h3>ASSET CORRELATION MATRIX</h3><div class="scroll"><table><thead><tr><th>ASSET</th>'+r.assets.map(a=>'<th>'+esc(a.name)+'</th>').join('')+'</tr></thead><tbody>'+r.correlation.map((row,i)=>'<tr><td>'+esc(r.assets[i].name)+'</td>'+row.map(v=>'<td style="background:'+(v==null?'transparent':v>=0?'rgba(39,228,120,'+(Math.abs(v)*.25)+')':'rgba(255,85,85,'+(Math.abs(v)*.25)+')')+'">'+num(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+table(['ASSET','WEIGHT','RETURN','VOLATILITY','DRAWDOWN'],r.assets.map(a=>[a.name,pct(a.weight),pct(a.totalReturn),pct(a.annualVolatility),pct(a.maxDrawdown)]))}
 if(tab==='SIM'){b=tiles([['MEDIAN END VALUE',money(r.terminal.median),'amber'],['5TH PERCENTILE',money(r.terminal.p05)],['95TH PERCENTILE',money(r.terminal.p95)],['EXPECTED VALUE',money(r.expectedValue)],['PROBABILITY OF LOSS',pct(r.probabilityLoss),'red'],['SIMULATIONS',num(r.paths)]]);
 const band=r.bands,labels=band.map(a=>'Month '+a.month),sample=r.examples.map(v=>({values:v,color:'#888888',opacity:.16,width:.7}));b+=lineChart([...sample,{label:'5th percentile',color:'#ff5555',values:band.map(a=>a.p05)},{label:'Median',color:'#ff9f0a',values:band.map(a=>a.median),width:2.5},{label:'95th percentile',color:'#27e478',values:band.map(a=>a.p95)}],labels,{currency:true});}
 if(tab==='BACKTEST'){b=tiles([['STRATEGY VALUE',money(r.finalValue),'amber'],['BUY & HOLD VALUE',money(r.benchmarkValue)],['STRATEGY RETURN',pct(r.strategy.totalReturn),r.strategy.totalReturn<0?'red':'green'],['BENCHMARK RETURN',pct(r.benchmark.totalReturn)],['MAX DRAWDOWN',pct(r.strategy.maxDrawdown),'red'],['TRADES',num(r.trades.length)]])+lineChart([{label:'SMA strategy',color:'#ff9f0a',values:r.curve.map(x=>x.strategy)},{label:'Buy & hold',color:'#27e478',values:r.curve.map(x=>x.benchmark)}],r.curve.map(x=>x.date),{currency:true})+'<h3>EXECUTED TRANSACTIONS</h3>'+table(['DATE','SIDE','CLOSE','EQUITY AFTER FEE'],r.trades.map(x=>[x.date,x.side,num(x.price),money(x.value)]))}
 return b+'<p class="muted method-note">'+esc(r.method)+'</p>';
}
export function analyticsView(tab,ipo){active=tab;selectedIPO=ipo;return '<div class="analytics-layout">'+panel(configs[tab].title,inputBody(tab),configs[tab].sub)+panel('ANALYSIS OUTPUT','<div id="analytics-result" aria-live="polite">'+resultBody(tab)+'</div>', 'FINANCIAL ENGINE / V2')+'</div>'}
function redraw(){if(modules.includes(active))notify()}
function updateOutput(tab){if(active!==tab)return;const el=$('analytics-result');if(el)el.innerHTML=resultBody(tab)}
export function leaveAnalytics(){active=''}
export function parseCSV(text){
 if(typeof text!=='string'||text.length>800000)throw Error('CSV exceeds 800 KB.');
 const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/).filter(x=>x.trim());
 if(lines.length<32||lines.length>1501)throw Error('CSV needs 31–1500 observations plus a header.');
 const split=s=>s.split(',').map(x=>x.trim().replace(/^"|"$/g,''));
 const head=split(lines.shift()),names=head.slice(1);
 if(head[0].toLowerCase()!=='date'||!names.length||names.length>8||new Set(names).size!==names.length||names.some(n=>!n||n.length>40))throw Error('Use date followed by 1–8 unique asset names.');
 let last='';const dates=[],values=names.map(()=>[]);
 for(const line of lines){const r=split(line),d=r[0];if(r.length!==head.length||!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d||d<=last)throw Error('CSV dates must be valid, unique and ascending.');last=d;dates.push(d);
 for(let i=0;i<names.length;i++){const v=Number(r[i+1]);if(!r[i+1]||!Number.isFinite(v)||v<=0||v>1e9)throw Error('Every adjusted close must be positive and finite.');values[i].push(v)}}
 return {names,dates,values};
}
function sampleCSV(){const rows=['date,Sample A,Sample B'];for(let i=0;i<180;i++){const d=new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10);rows.push(d+','+(100+i*.15+Math.sin(i*.19)*8).toFixed(4)+','+(150+i*.08+Math.cos(i*.13)*12).toFixed(4))}return rows.join('\n')}
function setData(s,data,source){s.data=data;s.source=source;s.asset='0';s.weights={};let remaining=100;data.names.forEach((n,i)=>{const w=i===data.names.length-1?remaining:Math.floor(10000/data.names.length)/100;s.weights[i]=w.toFixed(2);remaining-=w});s.result=null;s.error=''}
function download(text,name){const u=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function bodyFor(tab,s){const b={};for(const [k,,,,,def] of configs[tab].fields){const v=s.values[k];b[k]=v.trim()===''?null:Number(v)}
 if(tab==='SCORE')return b;
 if(tab==='SCREEN'){b.sort=s.sort;return b}
 if(tab==='SIM'){b.expectedReturn/=100;b.volatility/=100;return b}
 if(!s.data)throw Error('Load historical data first.');
 const data=s.data,rows=i=>data.dates.map((d,j)=>[d,data.values[i][j]]);
 if(tab==='RISK'){b.riskFree/=100;b.assets=data.names.map((n,i)=>({name:n,weight:Number(s.weights[i])/100,rows:rows(i)}))}
 if(tab==='BACKTEST')b.rows=rows(Number(s.asset));return b;
}
async function run(tab){const s=state[tab];if(s.busy)return;s.busy=true;s.error='';s.result=null;redraw();try{
 const body=bodyFor(tab,s),key={SCORE:'score',SCREEN:'screen',RISK:'risk',SIM:'simulate',BACKTEST:'backtest'}[tab];
 const r=await fetch('/api/analytics/'+key,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const j=await r.json();if(!r.ok)throw Error(j.error||'Engine request failed');s.result=j.data;
 }catch(e){s.error=e.message}finally{s.busy=false;if(active===tab)redraw()}}
export function initAnalytics(onRender){notify=onRender;
 document.addEventListener('input',e=>{if(!modules.includes(active))return;const s=state[active],d=e.target.dataset||{};if(d.av)s.values[d.av]=e.target.value;if(d.weight!==undefined)s.weights[d.weight]=e.target.value});
 document.addEventListener('change',async e=>{if(!modules.includes(active))return;const tab=active,s=state[tab],d=e.target.dataset||{};if(d.sort!==undefined)s.sort=e.target.value;if(d.asset!==undefined)s.asset=e.target.value;if(d.analysisFile!==undefined&&e.target.files?.[0]){try{const file=e.target.files[0];if(file.size>800000)throw Error('CSV exceeds 800 KB.');setData(s,parseCSV(await file.text()),'Imported CSV · '+file.name)}catch(err){s.error=err.message;s.result=null}if(active===tab)redraw()}});
 document.addEventListener('submit',e=>{if(e.target.id!=='analysis-form'||!modules.includes(active))return;e.preventDefault();run(active)});
 document.addEventListener('click',async e=>{const b=e.target.closest?.('[data-analysis-action]');if(!b||!modules.includes(active))return;const tab=active,s=state[tab],action=b.dataset.analysisAction;if(s.busy)return;
 if(action==='reset'){state[tab]={values:Object.fromEntries(configs[tab].fields.map(([k,,,,,v])=>[k,String(v)])),result:null,error:'',busy:false,source:'',data:null,weights:{},asset:'',sort:'margin'};redraw();return}
 if(action==='template'){download(sampleCSV(),'findesk-synthetic-example.csv');return}
 if(action==='sample'){if(tab==='SCORE'){s.values={revenueGrowth:'18',margin:'14',roe:'20',debtEquity:'0.5',valuation:'1.1',subscription:'12'};s.source='Illustrative factors — not actual issuer data';s.result=null;s.error=''}else setData(s,parseCSV(sampleCSV()),'SYNTHETIC SAMPLE · NOT MARKET DATA');redraw();return}
 if(action==='ipo'){const v=selectedIPO?.total_subscription;if(v==null){s.error='Selected IPO has no exact reported total. Enter verified figures manually.';s.result=null}else{s.values.subscription=String(v);s.source='Subscription from selected issuer: '+selectedIPO.name+' · verify source and timestamp';s.result=null;s.error=''}redraw();return}
 if(action==='fx'){s.busy=true;s.error='';redraw();try{const r=await fetch('/api/public/candles?days=365'),j=await r.json();if(!r.ok||!Array.isArray(j.data))throw Error(j.error||'FX history unavailable');const rows=j.data.filter(x=>Array.isArray(x)&&typeof x[0]==='string'&&Number.isFinite(x[1])).sort((a,b)=>a[0].localeCompare(b[0]));setData(s,parseCSV('date,USD_INR\n'+rows.map(x=>x[0]+','+x[1]).join('\n')),'REAL USD/INR · '+(rows[0]?.[2]||'Frankfurter daily reference'));}catch(err){s.error=err.message;s.result=null}finally{s.busy=false;if(active===tab)redraw()}}
 });
}
