import {companies,lookup,calculate} from './research.js';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?'—':Number(v).toLocaleString('en-IN',{maximumFractionDigits:2});
const money=v=>num(v)==='—'?'—':'₹ '+num(v);
const cl=v=>Number(v)<0?'red':Number(v)>0?'green':'muted';
const pct=v=>num(v)==='—'?'—':(Number(v)>0?'+':'')+num(v)+'%';
const tabs=['HOME','IPO','EQUITY','CMP','NEWS','CALC','HELP'];
const samples=[['NEXUS','Nexus Technologies',420,450,30,840,12.4,'open'],['APEX','Apex Finance',265,280,50,510,8.2,'open'],['VERTEX','Vertex Energy',590,620,24,1200,null,'upcoming'],['ORBIT','Orbit Logistics',180,195,75,320,null,'upcoming'],['MERIDIAN','Meridian Systems',310,330,45,670,24.8,'listed']].map(a=>({id:a[0],symbol:a[0],name:a[1],minimum_price:a[2],maximum_price:a[3],lot_size:a[4],issue_size:a[5],total_subscription:a[6],status:a[7],qib:a[0]==='NEXUS'?18.4:null,nii:a[0]==='NEXUS'?12.6:null,retail:a[0]==='NEXUS'?5.2:null}));
const demoQuotes=[{label:'NIFTY',last_price:24850.2,net_change:202.1},{label:'SENSEX',last_price:81420.5,net_change:517.8},{label:'VIX',last_price:13.42,net_change:-.16}];
const known={TCS:'NSE_EQ|INE467B01029',INFY:'NSE_EQ|INE009A01021',RELIANCE:'NSE_EQ|INE002A01018',HDFCBANK:'NSE_EQ|INE040A01034',WIPRO:'NSE_EQ|INE075A01022'};
let overview=null,overviewError='',detailLoading=false,detailError='';
let token='public',tab='HOME',filter='all',page=1,ipos=samples,selected=samples[0],markets=demoQuotes,candles=[],range=30,lastFetch='',query='',equity='TCS',compare=['TCS','INFY'],quoteRows=[],ratios=[],news=[],error='',busy=false,seq=0,detailSeq=0;
let calc={price:450,lot:30,lots:1,gain:15};
let newsError='',newsLoading=false,newsTime=0,eqQuery='',eqPrice=null,eqYear=2026,ipoSearchTimer,newsSeq=0,calcEdited=false;
const demoCandles=Array.from({length:365},(_,i)=>{const o=24100+i*31+Math.sin(i*2)*70,c=o+Math.cos(i*1.5)*65;return [new Date(Date.UTC(2025,0,i+1)).toISOString(),o,Math.max(o,c)+35,Math.min(o,c)-35,c,1000+(i*123)%1300]});
candles=demoCandles;
async function api(path,params={}){
 if(!token)throw Error('Connect market data first.');
 const r=await fetch('/api/public/'+path+'?'+new URLSearchParams(params),{cache:'no-store'});const j=await r.json();if(!r.ok)throw Error(j.error||'Provider error');lastFetch=j.receivedAt;return j.data;
}
function panel(title,body,sub=''){return '<section class="panel"><div class="panel-head"><h2>'+esc(title)+'</h2><small>'+esc(sub)+'</small></div>'+body+'</section>'}
function table(head,rows){return '<div class="scroll"><table><thead><tr>'+head.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>'}
function cells(vals){return vals.map(v=>'<td>'+esc(v)+'</td>').join('')}
function empty(s){return '<div class="empty">'+esc(s)+'</div>'}
function safeLink(url,label){try{const u=new URL(url);if(u.protocol!=='https:')return '';return '<a href="'+esc(u.href)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>'}catch{return ''}}
function metrics(){
 const names={NIFTY:'NIFTY 50',SENSEX:'SENSEX',VIX:'INDIA VIX'};
 const expected=token?['OPEN IPOs','UPCOMING IPOs','LISTED IPOs','USD / INR']:['NIFTY','SENSEX','VIX'];
 const rows=expected.map(label=>markets.find(m=>m.label===label)||{label,error:busy?'Fetching data…':'Unavailable'});
 if(!token)rows.push({label:'DATA CONNECTION',display:'DEMO',timestamp:'Fictional data'});
 $('metrics').innerHTML=rows.map(m=>{const p=m.last_price,d=m.net_change,v=p!=null&&d!=null&&Number(p)-Number(d)!==0?Number(d)/(Number(p)-Number(d))*100:null;
 return '<div class="metric"><b>'+esc(names[m.label]||m.label)+'</b><div class="value">'+esc(m.display||num(p))+(v==null?'':' <span class="'+cl(v)+'">'+pct(v)+'</span>')+'</div><small>'+esc(m.error||m.timestamp||(token?'Public source':'Fictional sample'))+'</small></div>'}).join('');
}
function chart(){
 if(token){const a=candles.filter(x=>Array.isArray(x)&&x[1]!=null&&Number.isFinite(+x[1])).sort((a,b)=>String(a[0]).localeCompare(String(b[0])));if(!a.length)return empty('FX history unavailable.');const lo=Math.min(...a.map(x=>+x[1])),hi=Math.max(...a.map(x=>+x[1]));const x=i=>12+i*535/Math.max(1,a.length-1),y=v=>12+(hi-v)/(hi-lo||1)*140;const pts=a.map((r,i)=>x(i)+','+y(+r[1])).join(' ');const grid=Array.from({length:5},(_,i)=>{const v=hi-(hi-lo)*i/4,yy=y(v);return '<path d="M8 '+yy+'H550" stroke="#26282a"/><text x="556" y="'+(yy+3)+'">'+esc(num(v))+'</text>'}).join('');const dots=a.map((r,i)=>'<circle cx="'+x(i)+'" cy="'+y(+r[1])+'" r="3" fill="#ff9f0a" fill-opacity="0.2"><title>'+esc(r[0]+' • '+num(r[1]))+'</title></circle>').join('');return '<div class="chart-summary"><strong>'+num(a.at(-1)[1])+'</strong><small>'+esc(a.at(-1)[0])+' · DAILY REFERENCE</small></div><svg class="chart" viewBox="0 0 620 190" role="img" aria-label="USD INR daily reference rates">'+grid+'<polyline points="'+pts+'" fill="none" stroke="#ff9f0a" stroke-width="2"/>'+dots+'<text x="8" y="181">'+esc(a[0][0])+'</text><text x="490" y="181">'+esc(a.at(-1)[0])+'</text></svg>'}

 const a=candles.filter(x=>Array.isArray(x)&&x.slice(1,5).every(v=>v!==null&&Number.isFinite(Number(v)))).slice().sort((a,b)=>Date.parse(a[0])-Date.parse(b[0])).slice(-range);
 if(!a.length)return empty('No candle data available.');
 const lo=Math.min(...a.map(x=>+x[3])),hi=Math.max(...a.map(x=>+x[2])),y=v=>12+(hi-v)/(hi-lo||1)*140,w=560/a.length;
 let svg='<svg class="chart" viewBox="0 0 620 190" role="img" aria-label="Historical candlestick chart">';
 for(let i=0;i<5;i++){const v=hi-(hi-lo)*i/4,yy=y(v);svg+='<path d="M8 '+yy+'H568" stroke="#293542"/><text x="571" y="'+(yy+3)+'">'+esc(num(v))+'</text>'}
 a.forEach((x,i)=>{const xx=8+(i+.5)*w,co=+x[4]>=+x[1]?'#38d996':'#ff6675';svg+='<line x1="'+xx+'" x2="'+xx+'" y1="'+y(+x[2])+'" y2="'+y(+x[3])+'" stroke="'+co+'"/><rect x="'+(xx-w*.28)+'" y="'+Math.min(y(+x[1]),y(+x[4]))+'" width="'+w*.56+'" height="'+Math.max(1,Math.abs(y(+x[1])-y(+x[4])))+'" fill="'+co+'"/>'});
 svg+='<text x="8" y="181">'+esc(String(a[0][0]).slice(0,10))+'</text><text x="488" y="181">'+esc(String(a.at(-1)[0]).slice(0,10))+'</text></svg>';return svg;
}
function chartPanel(){return panel((token?'USD / INR REFERENCE RATE':tab==='EQUITY'?equity:'NIFTY 50')+' / HISTORICAL TREND','<div class="toolbar">'+[7,30,90,365].map(n=>'<button data-range="'+n+'" class="'+(range===n?'active':'')+'">'+n+'D</button>').join('')+'</div>'+chart(),token?(candles[0]?.[2]?'ECB · DAILY CROSS RATE':'FRANKFURTER · DAILY REFERENCE'):'FICTIONAL SAMPLE')}
function demoOverview(){
 const groups=Object.fromEntries(['open','upcoming','closed','listed','other'].map(s=>[s,{mainboard:0,sme:0,other:0}]));
 for(const r of samples)groups[r.status].other++;
 const ranked=samples.filter(r=>r.status!=='upcoming'&&r.total_subscription!=null).sort((a,b)=>b.total_subscription-a.total_subscription).map(r=>({id:r.id,name:r.name,status:r.status,multiple:r.total_subscription}));
 return {total:samples.length,groups,ranked,eligible:ranked.length,source:'Fictional sample'};
}
function overviewPanel(kind){
 const d=token?overview:demoOverview(),title=kind==='pipeline'?'IPO MARKET STRUCTURE':'IPO SUBSCRIPTION LEADERS';
 if(!d)return panel(title,empty(busy?'Loading market analytics…':overviewError||'IPO analytics unavailable.'),token?'PUBLIC FEED':'DEMO');
 if(kind==='pipeline'){
 const keys=['open','upcoming','closed','listed','other'],segments=['mainboard','sme','other'],colors=['#ff9f0a','#5e9fce','#666b70'];
 const counts=keys.map(k=>segments.reduce((s,b)=>s+(d.groups[k]?.[b]||0),0)),max=Math.max(1,...counts);
 const rows=keys.map((k,i)=>{const n=counts[i],g=d.groups[k];return '<div class="market-bar-row"><div class="market-bar-label"><span>'+esc(k.toUpperCase())+'</span><strong>'+num(n)+'</strong></div><div class="market-bar-track" role="img" aria-label="'+esc(k+' '+n+' issues')+'">'+segments.map((b,j)=>'<span style="width:'+((g?.[b]||0)/max*100)+'%;background:'+colors[j]+'" title="'+esc(b+': '+(g?.[b]||0))+'"></span>').join('')+'</div></div>'}).join('');
 return panel(title,'<div class="market-chart-summary"><strong>'+num(d.total)+'</strong><small>TRACKED ISSUES · ALL STATUSES</small></div><div class="market-legend">'+segments.map((b,i)=>'<span><i style="background:'+colors[i]+'"></i>'+esc(b==='other'?'Other / unknown':b==='sme'?'SME':'Mainboard')+'</span>').join('')+'</div>'+rows+'<p class="muted market-note">Counts grouped by provider status and listing board. Directory coverage, not all Indian IPOs.</p>',token?esc(d.source):'SIMULATED DATA');
 }
 const ranked=Array.isArray(d.ranked)?d.ranked:[],max=Math.max(1,...ranked.map(r=>r.multiple));
 if(token&&!ranked.length){
  const months=Array.isArray(d.months)?d.months:[];
  if(months.length>=2){
   const peak=Math.max(1,...months.map(m=>m.count));
   return panel('IPO OFFERING ACTIVITY','<div class="market-chart-summary"><strong>'+num(d.coverage?.offerDate)+'</strong><small>TRACKED ISSUES WITH OFFER DATES</small></div><div class="activity-chart" role="img" aria-label="Offer opening counts by reported month">'+months.map(m=>'<div><strong>'+num(m.count)+'</strong><span style="height:'+m.count/peak*100+'%"></span><small>'+esc(m.month)+'</small></div>').join('')+'</div><p class="muted market-note">Latest 12 reported months, based on known offer opening dates. Missing dates excluded; months with no supplied records omitted. Subscription ranking unavailable.</p>',d.source);
  }
  const c=d.coverage||{},items=[['Price band','priceBand'],['Lot size','lotSize'],['Issue size','issueSize'],['Offer date','offerDate'],['Subscription','subscription']];
  return panel('IPO DATA AVAILABILITY','<div class="market-chart-summary"><strong>'+num(d.total)+'</strong><small>TRACKED ISSUES</small></div>'+items.map(([label,k])=>{const n=c[k]||0;return '<div class="market-bar-row"><div class="market-bar-label"><span>'+esc(label)+'</span><strong>'+num(n)+' / '+num(d.total)+'</strong></div><div class="market-bar-track"><span style="width:'+(d.total?n/d.total*100:0)+'%;background:#ff9f0a"></span></div></div>'}).join('')+'<p class="muted market-note">Directory field coverage. Subscription ranking and date-based activity cannot be calculated reliably from the available records.</p>',d.source);
 }
 const rows=ranked.map((r,i)=>'<div class="leader-row"><div class="market-bar-label"><button data-leader="'+esc(r.name)+'" title="'+esc(r.name+' · '+r.status)+'">'+(i+1)+'. '+esc(r.name)+'</button><strong class="green">'+num(r.multiple)+'x</strong></div><div class="market-bar-track" role="img" aria-label="'+esc(r.name+' '+r.multiple+' times subscribed')+'"><span style="width:'+r.multiple/max*100+'%;background:#ff9f0a"></span></div></div>').join('');
 return panel(title,'<div class="market-chart-summary"><strong>'+num(d.eligible)+'</strong><small>ISSUES WITH REPORTED TOTALS</small></div>'+(rows||empty('No exact or reported subscription multiples are available in this directory.'))+'<p class="muted market-note">Top 8 open, closed or listed issues by last reported subscription; not a live ranking or listing-return forecast. Upcoming, missing and lower-bound totals excluded. Select an issuer to research it.</p>',token?d.source:'SIMULATED DATA');
}
const logos={'runwal enterprises':'https://runwalenterprises.com/resources/assets/frontcss/images/runwal-logo.png','national stock exchange of india':'https://www.nse.in/_next/image?q=75&url=%2Fnext-assets%2Fimages%2FGroup-5414.png&w=256'};
function issuerIcon(name){
 const key=String(name||'').toLowerCase().replace(/\s+(limited|ltd\.?)$/,'').trim(),initials=String(name||'?').split(/\s+/).slice(0,2).map(s=>s[0]||'').join('').toUpperCase(),url=Object.hasOwn(logos,key)?logos[key]:null;
 return '<span class="issuer-icon"><span aria-hidden="true">'+esc(initials)+'</span>'+(url?'<img class="issuer-logo" src="'+esc(url)+'" alt="" referrerpolicy="no-referrer" loading="lazy">':'')+'</span>';
}
function gmpText(x){return x.gmp==null?'—':(x.gmp>0?'+':'')+money(x.gmp)+(x.gmp_disputed?' ⚠':'')}
function gmpPanel(x){
 if(!token)return '';
 const pts=(Array.isArray(x.gmp_history)?x.gmp_history:[]).filter(r=>Number.isFinite(r.value));
 let chart='';
 if(pts.length>=2){const lo=Math.min(0,...pts.map(r=>r.value)),hi=Math.max(0,...pts.map(r=>r.value)),y=v=>10+(hi-v)*75/(hi-lo||1),xx=i=>10+i*300/(pts.length-1);chart='<svg class="gmp-chart" viewBox="0 0 350 108" role="img" aria-label="Reported unofficial GMP history"><path d="M10 '+y(0)+'H310" stroke="#555" stroke-dasharray="3 3"/><polyline points="'+pts.map((r,i)=>xx(i)+','+y(r.value)).join(' ')+'" stroke="#ff9f0a" stroke-width="2" fill="none"/>'+pts.map((r,i)=>'<circle cx="'+xx(i)+'" cy="'+y(r.value)+'" r="3" fill="#ff9f0a"><title>'+esc(r.date+' · '+money(r.value))+'</title></circle>').join('')+'<text x="10" y="103">'+esc(pts[0].date.slice(0,10))+'</text><text x="310" y="103" text-anchor="end">'+esc(pts.at(-1).date.slice(0,10))+'</text><text x="315" y="14">'+esc(num(hi))+'</text><text x="315" y="86">'+esc(num(lo))+'</text></svg>'}
 return '<div class="gmp-block"><div class="row"><h3>GREY MARKET PREMIUM · UNOFFICIAL</h3><strong class="'+cl(x.gmp)+'">'+esc(gmpText(x))+'</strong></div><small>'+esc(x.gmp_pct==null?'Premium % unavailable':pct(x.gmp_pct))+' · '+esc(x.gmp_as_of||'Observation time unavailable')+(x.gmp_sources!=null?' · '+num(x.gmp_sources)+' sources':'')+'</small>'+(x.gmp_disputed?'<p class="amber">⚠ Reported sources disagree; premium is uncertain.</p>':'')+chart+'<p class="muted">GMP is unofficial, unverifiable and not an exchange quote or listing prediction. '+safeLink('https://xflot.com/api-docs','Source: Xflot')+'. Missing values are not zero.</p></div>';
}
function ipoPanel(){
 const items=ipos.filter(x=>(filter==='all'||x.status===filter)&&(!query||[x.name,x.symbol,x.id].some(v=>String(v||'').toUpperCase().includes(query.toUpperCase()))));
 const toolbar='<div class="toolbar">'+['all','open','upcoming','closed','listed'].map(s=>'<button data-filter="'+s+'" class="'+(filter===s?'active':'')+'">'+(s==='open'?'ONGOING':s.toUpperCase())+'</button>').join('')+'<form id="ipo-search-form" class="search-form"><input id="ipo-search" placeholder="Search all issuers" aria-label="Search issuers" value="'+esc(query)+'"><button>SEARCH</button></form></div>';
 const rows=items.map(x=>{const r=selected?.id===x.id?{...x,...selected}:x;return '<tr data-ipo-row="'+esc(x.id)+'" class="selectable '+(selected?.id===x.id?'selected':'')+'"><td><button type="button" data-ipo="'+esc(x.id)+'" aria-pressed="'+(selected?.id===x.id)+'">'+issuerIcon(x.name)+'<span>'+esc(x.name)+'</span></button>'+(x.board?'<span class="board">'+esc(String(x.board).toUpperCase())+'</span>':'')+'</td>'+cells([r.maximum_price!=null?money(r.minimum_price)+'–'+num(r.maximum_price):'—',r.lot_size??'—'])+'<td class="'+(r.total_subscription==null?'muted':'green')+'">'+(r.total_subscription!=null?num(r.total_subscription)+'x':r.lower_bound!=null?'≥'+num(r.lower_bound)+'x':'—')+'</td><td class="'+cl(r.gmp)+'">'+esc(token?gmpText(r):'—')+'</td><td>'+esc(r.issue_size==null?'—':money(r.issue_size)+' Cr')+'</td><td><span class="status '+(x.status==='open'?'open':x.status==='listed'?'listed':'')+'">'+esc(String(x.status).toUpperCase())+'</span></td></tr>'});
 return panel('IPO MONITOR',toolbar+(rows.length?table(['COMPANY','PRICE BAND','LOT','SUBSCRIPTION','GMP*','ISSUE SIZE','STATUS'],rows):empty(busy?'Loading IPO data…':'No matching IPOs.'))+(token?'<div class="toolbar"><button id="prev" '+(page===1?'disabled':'')+'>‹ PREV</button><small>PAGE '+page+'</small><button id="next" '+(ipos.length<30?'disabled':'')+'>NEXT ›</button><small>'+items.length+' ISSUERS SHOWN</small></div>':'')+'<div class="selected-strip"><b class="amber">SELECTED / '+esc(selected?.name||'—')+'</b><p>'+esc(selected?.source||'Select an issuer for subscription information.')+'</p></div>'+(token?'<small>* GMP = unofficial grey market premium; last reported values, not exchange prices. ⚠ = disputed.</small>':''),token?'PUBLIC IPO FEED':'SIMULATED DATA');
}
function demand(){
 if(!selected)return panel('SUBSCRIPTION ANALYSIS',empty(busy?'Loading subscription data…':'Select an issuer.'),'QIB / NII / RETAIL');
 const a=selected,cat=[['QIB',a.qib],['NII (HNI)',a.nii],['Retail',a.retail]],max=Math.max(1,...cat.map(x=>Number(x[1])||0));
 let b='<div class="issuer-detail-title">'+issuerIcon(a.name)+'<b>'+esc(a.name)+'</b><small role="status">'+esc(detailLoading?'Refreshing details…':detailError|| (a.detail_partial?'Partial provider response':a.details_checked_at?'Checked '+new Date(a.details_checked_at).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata'})+' IST':'Select an issuer'))+'</small></div><div class="scroll"><table class="subscription-table"><thead><tr><th>Category</th><th>Demand</th><th>Subscribed (x)</th></tr></thead><tbody>';
 b+=cat.map(([n,v])=>'<tr><td>'+n+'</td><td><div class="track"><span style="width:'+Math.max(0,Math.min(100,(Number(v)||0)/max*100))+'%"></span></div></td><td class="'+(v==null?'muted':'green')+'">'+(v==null?'—':num(v)+'x')+'</td></tr>').join('');
 b+='<tr class="total-row"><td>Total</td><td></td><td>'+(a.total_subscription!=null?num(a.total_subscription)+'x':a.lower_bound!=null?'≥'+num(a.lower_bound)+'x':'—')+'</td></tr></tbody></table></div>';
 b+='<div class="detail">'+[['ISSUE SIZE',a.issue_size==null?'—':money(a.issue_size)+' Cr'],['LOT SIZE',a.lot_size],['OPEN',a.bidding_start_date],['CLOSE',a.bidding_end_date],['LISTING',a.timeline?.listing_date],['BOARD',a.board]].map(x=>'<div><small>'+x[0]+'</small>'+esc(x[1])+'</div>').join('')+'</div>';
 if(token&&a.subscription_final&&a.status==='upcoming')b+='<p class="amber">Provider status conflict: final historical subscription book, not current bidding.</p>';
 if(token)b+='<small>'+esc(a.subscription_basis==='lower_bound'?'Overall lower bound, not an exact multiple.':a.subscription_basis==='bids_only'?'Only bids available.':'Reported subscription; missing fields shown as —.')+' · '+esc(a.source||'Public feed')+' · '+esc(a.as_of||'No observation timestamp supplied')+'</small>';
 return panel('SUBSCRIPTION ANALYSIS',b+gmpPanel(a)+(token&&a.disclaimer?'<p class="muted">'+esc(a.disclaimer)+'</p>':'')+safeLink(a.rhp_url,' Read prospectus ↗'),a.name)
}
function calcPanel(){
 return panel('IPO RETURN CALCULATOR','<div class="calc-layout"><div class="calc">'+[['price','IPO PRICE (₹)',0.01,100000],['lot','LOT SIZE (SHARES)',1,100000],['lots','NUMBER OF LOTS',1,1000],['gain','LISTING CHANGE (%)',-100,1000]].map(([k,n,min,max])=>'<label>'+n+'<input data-calc="'+k+'" type="number" min="'+min+'" max="'+max+'" step="'+(k==='price'||k==='gain'?'.01':'1')+'" value="'+(Number.isFinite(calc[k])?calc[k]:'')+'"></label>').join('')+'</div><div class="calc-result" id="calc-result"></div></div><div class="calc-actions"><button class="primary" id="calculate">CALCULATE</button><button id="reset-calc">RESET</button></div><small>Hypothetical returns · excludes fees and taxes.</small>','CALC')
}
function updateCalc(){
 const e=$('calc-result');if(!e)return;const result=calculate(calc.price,calc.lot,calc.lots,calc.gain);
 const out=(n,value,c='')=>'<div class="out"><small>'+n+'</small><strong class="'+c+'">'+value+'</strong></div>';
 e.innerHTML=result?out('INVESTMENT',money(result.invested))+out('LISTING VALUE',money(result.value))+out('ABSOLUTE RETURN',money(result.profit),cl(result.profit))+out('RETURN (%)',pct(result.returnPct),cl(result.returnPct)):empty('Enter valid inputs within the stated ranges.');
}
function financialTable(list,year=eqYear){
 const rows=list.map(c=>{const y=c.years.find(x=>x.year===year);return '<tr><td><button data-company="'+esc(c.symbol)+'">'+esc(c.symbol)+'</button></td>'+cells([num(y?.revenue),num(y?.profit),y?.revenue?pct(y.profit/y.revenue*100):'—',num(y?.eps)])+'</tr>'});
 return rows.length?table(['SYMBOL','REV (₹ Cr)','PAT* (₹ Cr)','MARGIN*','EPS (₹)'],rows):empty('No matching company in the research dataset.');
}
function yearControl(){return '<div class="toolbar">'+[2024,2025,2026].map(y=>'<button data-year="'+y+'" class="'+(eqYear===y?'active':'')+'">FY '+y+'</button>').join('')+'</div>'}
function peer(){return panel('PEER COMPARISON',yearControl()+financialTable(companies)+'<small>*Attributable net income and its ratio to revenue. Dated annual disclosures, not current prices.</small>','FY '+eqYear)}
function equityPanel(){
 const c=companies.find(x=>x.symbol===equity), matches=lookup(eqQuery);
 const search='<form id="eq-form" class="toolbar"><input id="eq-query" placeholder="TCS, INFY, WIPRO" value="'+esc(eqQuery)+'"><button>SEARCH</button></form><div class="toolbar">'+matches.map(x=>'<button data-company="'+x.symbol+'" class="'+(equity===x.symbol?'active':'')+'">'+x.symbol+'</button>').join('')+'</div>';
 if(!c)return panel('EQUITY RESEARCH',search+empty('No matching issuer. Available: TCS, INFY, WIPRO.'),'ANNUAL DISCLOSURES');
 const y=c.years.find(x=>x.year===eqYear), prev=c.years.find(x=>x.year===eqYear-1);
 const details='<div class="detail">'+[['REVENUE (₹ Cr)',num(y?.revenue)],['NET INCOME (₹ Cr)',num(y?.profit)],['EPS (₹)',num(y?.eps)],['NET MARGIN',y?.revenue?pct(y.profit/y.revenue*100):'—'],['REVENUE GROWTH',prev&&y?pct((y.revenue/prev.revenue-1)*100):'—'],['P/E · MANUAL PRICE',eqPrice!=null&&y?.eps?num(eqPrice/y.eps)+'x':'—']].map(x=>'<div><small>'+x[0]+'</small>'+esc(x[1])+'</div>').join('')+'</div>';
 const history=table(['FY','REVENUE (₹ Cr)','NET INCOME (₹ Cr)','EPS (₹)'],c.years.map(x=>'<tr>'+cells([x.year,num(x.revenue),num(x.profit),num(x.eps)])+'</tr>'));
 return panel('EQUITY / '+c.name,search+yearControl()+details+'<form id="valuation-form" class="toolbar"><input id="valuation-price" type="number" min=".01" step=".01" placeholder="Enter observed share price (₹)" value="'+esc(eqPrice??'')+'" required><button>CALCULATE P/E</button></form>'+history+'<p>'+safeLink(c.url,c.source)+'</p><small>Historical annual disclosure figures; share price is user-entered, not a live quote. Blank fields are unavailable.</small>','NSE / '+c.symbol);
}
function comparison(){const options=s=>companies.map(c=>'<option value="'+c.symbol+'" '+(s===c.symbol?'selected':'')+'>'+c.symbol+' — '+esc(c.name)+'</option>').join('');const list=compare.map(s=>companies.find(c=>c.symbol===s)).filter(Boolean);return panel('COMPANY COMPARISON','<form id="cmp-form" class="toolbar"><select id="cmp-a" aria-label="First company">'+options(compare[0])+'</select><select id="cmp-b" aria-label="Second company">'+options(compare[1])+'</select><button class="primary">COMPARE</button></form>'+yearControl()+financialTable(list)+'<div class="linklist">'+list.map(c=>safeLink(c.url,c.symbol+' — '+c.source)).join('')+'</div><small>Same fiscal year comparison. Annual figures are not live quotes; Wipro values rounded. Missing periods are not estimated.</small>','FY '+eqYear)}
function newsPanel(){
 const links='<div class="linklist">'+safeLink('https://www.rbi.org.in/Scripts/rss.aspx','RBI official RSS directory')+safeLink('https://www.nseindia.com/companies-listing/corporate-filings-announcements','NSE corporate announcements')+safeLink('https://www.bseindia.com/corporates/ann.html','BSE corporate announcements')+safeLink('https://www.sebi.gov.in/','SEBI disclosures and updates')+'</div>';
 const rows=news.map(n=>'<tr><td>'+esc(n.date?new Date(n.date).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}):'—')+'</td><td>'+esc(n.source)+'</td><td>'+safeLink(n.url,n.title)+'</td></tr>');
 return panel('NEWS / REGULATORY INTELLIGENCE','<div class="toolbar"><button id="news-refresh">↻ REFRESH NEWS</button><small>'+esc(newsLoading?'Loading…':newsError|| (newsTime?'Retrieved '+new Date(newsTime).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST':'RBI official headlines'))+'</small></div>'+(rows.length?table(['DATE / IST','SOURCE','HEADLINE'],rows):empty(newsLoading?'Fetching RBI feeds…':newsError||'No headlines received.'))+links,'RBI RSS / OFFICIAL SOURCES');
}
async function loadNews(force=false){
 if(newsLoading||(!force&&newsTime&&Date.now()-newsTime<300000))return;
 newsLoading=true;newsError='';const k=++newsSeq;if(tab==='NEWS')render();
 try{const r=await fetch('/api/public/news');const j=await r.json();if(!r.ok||!Array.isArray(j.data))throw Error(j.error||'News feed unavailable.');if(k!==newsSeq)return;news=j.data;newsTime=Date.now()}catch(e){if(k===newsSeq)newsError=e.message}finally{if(k===newsSeq){newsLoading=false;if(tab==='NEWS')render()}}
}
function help(){return panel('COMMAND DIRECTORY',table(['COMMAND','ACTION'],[['HOME','Market dashboard'],['IPO [name]','IPO monitor or search'],['EQ TCS','Annual financial research: TCS, INFY, WIPRO'],['CMP TCS INFY','Compare two equities'],['NEWS','RBI news and official links'],['CALC','Investment calculator'],['HELP','Command directory']].map(a=>'<tr>'+cells(a)+'</tr>')))}
function render(){
 $('connect').textContent=token?'DEMO MODE':'PUBLIC DATA'; $('mode').className=token?'green':'amber';$('mode').textContent=token?'● PUBLIC DATA':'● DEMO DATA';$('notice').textContent=error|| (busy?'Fetching provider data…':token?'Public research feeds · Auto-refresh 60s • '+(lastFetch?'Last response '+new Date(lastFetch).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST':'Not yet verified'):'Educational demo • All sample data is fictional. Switch to PUBLIC DATA for actual IPO and FX feeds.');
 $('nav').innerHTML=tabs.map((t,i)=>'<button data-tab="'+t+'" class="'+(tab===t?'active':'')+'">'+(t==='EQUITY'?'EQ':t)+'</button>').join('');
 metrics();let b='';
 if(tab==='HOME')b='<div class="topgrid">'+ipoPanel()+demand()+'</div><div class="bottomgrid home-charts">'+chartPanel()+overviewPanel('pipeline')+overviewPanel('leaders')+'</div>';
 if(tab==='IPO')b='<div class="topgrid">'+ipoPanel()+demand()+'</div><div class="bottomgrid">'+chartPanel()+peer()+calcPanel()+'</div>';
 if(tab==='EQUITY')b=equityPanel();if(tab==='CMP')b=comparison();if(tab==='CALC')b=calcPanel();if(tab==='HELP')b=help();
 if(tab==='NEWS')b=newsPanel();
 const workspace=$('workspace'),prev=workspace.querySelector?.('.topgrid>.panel:first-child .scroll'),scrollTop=prev?.scrollTop||0,scrollLeft=prev?.scrollLeft||0;
 workspace.innerHTML=b;const next=workspace.querySelector?.('.topgrid>.panel:first-child .scroll');if(next){next.scrollTop=scrollTop;next.scrollLeft=scrollLeft}updateCalc();
}
async function selectIPO(id,applyCalc=true){
 const a=ipos.find(x=>String(x.id)===String(id));if(!a)return;
 const k=++detailSeq,previous=selected?.id===a.id?selected:null;
 selected=previous?{...previous,...a,gmp:a.gmp??previous.gmp,gmp_history:previous.gmp_history,qib:previous.qib,nii:previous.nii,retail:previous.retail,total_subscription:previous.total_subscription??a.total_subscription}:a;
 detailLoading=!!token;detailError='';
 if(applyCalc){calc.price=a.maximum_price??NaN;calc.lot=a.lot_size??NaN;calcEdited=false}
 render();if(!token)return;
 try{const d=await api('ipo-detail',{id:a.id});if(k!==detailSeq||selected?.id!==a.id||!token)return;if(!d||d.id!==a.id)throw Error('Issuer detail mismatch');
 selected={...a,...d};if(applyCalc&&!calcEdited){calc.price=selected.maximum_price??NaN;calc.lot=selected.lot_size??NaN}
 }catch(e){if(k===detailSeq&&selected?.id===a.id&&token)detailError='Detail unavailable: '+e.message}
 finally{if(k===detailSeq){detailLoading=false;if(['HOME','IPO'].includes(tab))render()}}
}
async function refresh(){
 if(!token){render();return}const generation=++seq;busy=true;error='';if(!ipos.length)render();else $('notice').textContent='Refreshing public data…';
 const results=await Promise.allSettled([api('markets'),api('ipo',{status:filter,page,q:query}),api('candles',{days:range}),api('ipo-overview')]);
 if(generation!==seq||!token)return;busy=false;const msgs=[];
 const read=(r,label)=>{if(r.status==='fulfilled'&&Array.isArray(r.value))return r.value;msgs.push(label+': '+(r.reason?.message||'Unexpected response'));return []};
 markets=read(results[0],'Market overview');ipos=read(results[1],'IPO');candles=read(results[2],'FX');
 const ov=results[3];overview=ov.status==='fulfilled'&&ov.value&&typeof ov.value.groups==='object'?ov.value:null;overviewError=overview?'':ov.reason?.message||'IPO overview unavailable.';
 const old=selected?.id,id=ipos.find(x=>x.id===old)?.id||ipos[0]?.id;
 if(!id){selected=null;detailSeq++;detailLoading=false;detailError=''}error=[...new Set(msgs)].join(' • ');render();
 if(id)await selectIPO(id,id!==old&&!calcEdited);
}
function go(t){tab=t;render();if(t==='NEWS')loadNews()}
function equitySearch(q){eqQuery=q.trim();const c=lookup(eqQuery)[0];equity=c?.symbol||'';eqPrice=null;go('EQUITY')}
function cmd(s){
 const [c,...a]=s.trim().toUpperCase().split(/\s+/);if(!c)return;
 if(c==='EQ'||c==='EQUITY'){if(a.length)equitySearch(a.join(' '));else go('EQUITY')}
 else if(c==='IPO'){query=a.join(' ');filter='all';page=1;go('IPO');if(token)refresh();else{const x=ipos.find(x=>[x.symbol,x.name].some(v=>String(v).toUpperCase().includes(query)));if(query&&x)selectIPO(x.id)}}
 else if(c==='CMP'){if(a.length){if(a.length!==2||!a.every(s=>companies.some(x=>x.symbol===s))||a[0]===a[1]){$('msg').textContent='Use CMP TCS INFY or CMP INFY WIPRO.';return}compare=a}go('CMP')}
 else if(tabs.includes(c))go(c);else{$('msg').textContent='Unknown command. Type HELP.';return}
 $('msg').textContent=c+' MODULE LOADED';
}
document.addEventListener('click',e=>{
 const row=e.target.closest('[data-ipo-row]');if(row?.dataset?.ipoRow){selectIPO(row.dataset.ipoRow);return}
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.tab)go(d.tab);
 if(d.company){equity=d.company;eqQuery='';eqPrice=null;go('EQUITY')}
 if(d.year){eqYear=+d.year;render()}
 if(d.filter){filter=d.filter;page=1;query='';token?refresh():render()}
 if(d.ipo)selectIPO(d.ipo);
 if(d.leader){query=d.leader;filter='all';page=1;go('IPO');if(token)refresh();else{const match=samples.find(r=>r.name===query);if(match)selectIPO(match.id)}}
 if(d.range){range=+d.range;token?refresh():render()}
 if(b.id==='calculate'){updateCalc();$('msg').textContent='CALC / RESULT UPDATED'}
 if(b.id==='reset-calc'){calc={price:selected?.maximum_price??(token?NaN:450),lot:selected?.lot_size??(token?NaN:30),lots:1,gain:0};calcEdited=true;render()}
 if(b.id==='prev'&&page>1){page--;refresh()}
 if(b.id==='next'&&ipos.length===30){page++;refresh()}
 if(b.id==='news-refresh')loadNews(true);
});
document.addEventListener('error',e=>{if(e.target?.classList?.contains('issuer-logo'))e.target.hidden=true},true);
document.addEventListener('input',e=>{if(e.target.dataset.calc){calcEdited=true;calc[e.target.dataset.calc]=e.target.value===''?NaN:Number(e.target.value);updateCalc()}});
document.addEventListener('submit',e=>{
 const id=e.target.id;
 if(!['command','ipo-search-form','cmp-form','eq-form','valuation-form'].includes(id))return;e.preventDefault();
 if(id==='command'){const v=$('cmd').value;$('cmd').value='';cmd(v)}
 if(id==='ipo-search-form'){query=$('ipo-search').value.trim();page=1;filter='all';token?refresh():render()}
 if(id==='cmp-form'){const next=[$('cmp-a').value,$('cmp-b').value];if(next[0]===next[1]){$('msg').textContent='Choose two different companies.';return}compare=next;render()}
 if(id==='eq-form')equitySearch($('eq-query').value);
 if(id==='valuation-form'){const p=+$('valuation-price').value;if(Number.isFinite(p)&&p>0){eqPrice=p;render()}}
});
$('connect').onclick=()=>{seq++;detailSeq++;busy=false;error='';lastFetch='';filter='all';query='';page=1;calcEdited=false;overview=null;overviewError='';detailLoading=false;detailError='';if(token){token='';markets=demoQuotes;ipos=samples;selected=samples[0];candles=demoCandles;calc={price:450,lot:30,lots:1,gain:15};render()}else{token='public';markets=[];ipos=[];selected=null;candles=[];calc={price:NaN,lot:NaN,lots:1,gain:0};refresh()}};
$('refresh').onclick=()=>tab==='NEWS'?loadNews(true):refresh();
document.addEventListener('keydown',e=>{if(e.key==='F1'){e.preventDefault();go('HELP')}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('cmd').focus()}});
setInterval(()=>{if(token&&!busy&&document.visibilityState==='visible'&&!document.activeElement?.matches('input,select,textarea')&&['HOME','IPO'].includes(tab))refresh();if(tab==='NEWS'&&document.visibilityState==='visible')loadNews()},60000);
function clock(){const t=$('clock');if(t)t.textContent=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date())+' IST'}
clock();setInterval(clock,1000);
markets=[];ipos=[];selected=null;candles=[];calc={price:NaN,lot:NaN,lots:1,gain:0};refresh();
