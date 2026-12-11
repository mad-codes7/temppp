// Public research feeds. No credentials. Xflot requests are cached and coalesced.
import {lookup} from './public/research.js';
const cache=new Map(), pending=new Map();
const err=(message,status=502)=>Object.assign(new Error(message),{status});
async function get(url,ttl,fetcher=fetch,format='json'){
 const key=url, now=Date.now(), old=cache.get(key);
 if(old&&now-old.at<ttl)return old.data;
 if(pending.has(key))return pending.get(key);
 const work=(async()=>{try{
 const r=await fetcher(url,{headers:{Accept:format==='json'?'application/json':'text/csv'},signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw err('Public source unavailable (HTTP '+r.status+').');
 const data=await (format==='json'?r.json():r.text());cache.set(key,{at:Date.now(),data});if(cache.size>300)cache.delete(cache.keys().next().value);return data;
 }finally{pending.delete(key)}})();pending.set(key,work);return work;
}
const n=v=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?null:Number(v);
const status=v=>String(v||'unknown').toLowerCase();
const xurl='https://xflot.com/api/public/market/ipos?limit=200';
const iurl='https://ipos.markets/api/v1/subscription';
const fxurl='https://api.frankfurter.dev/v2/rates';
const validStatus=['open','upcoming','closed','listed'];
function mapX(x,disclaimer){return {id:x.slug,symbol:x.slug,name:x.name,board:x.board,status:status(x.status),minimum_price:n(x.priceMin),maximum_price:n(x.priceMax),lot_size:n(x.lotSize),issue_size:n(x.issueSizeCr),total_subscription:n(x.lastSubX),bidding_start_date:x.openDate?.slice(0,10),bidding_end_date:x.closeDate?.slice(0,10),source:'Xflot',disclaimer,subscription_basis:'reported',gmp:n(x.lastGmp),gmp_pct:n(x.lastGmpPct),gmp_sources:n(x.gmpSources),gmp_spread:n(x.gmpSpread),gmp_disputed:x.gmpDisputed===true,gmp_source:'Xflot',gmp_as_of:null}}
function mapI(x){return {id:x.slug,symbol:x.symbol||x.slug,name:x.name,board:x.board,status:status(x.status),total_subscription:x.basis==='exact'?n(x.total_times):null,lower_bound:n(x.lower_bound_times),subscription_basis:x.basis,as_of:x.as_of,source:'ipos.markets'}}
async function list(fetcher){
 try{const x=await get(xurl,60000,fetcher);if(!x.ok||!Array.isArray(x.ipos))throw err('Unexpected IPO listing response');return x.ipos.filter(v=>v.slug&&v.name).map(v=>mapX(v,x.disclaimer));}
 catch{const j=await get(iurl,300000,fetcher);if(!Array.isArray(j.issues))throw err('Public IPO feeds unavailable.');return j.issues.filter(v=>v.slug&&v.name&&v.board!=='debt').map(mapI)}
}
// Aggregate the complete provider directory before UI pagination.
export function ipoOverview(rows){
 const states=['open','upcoming','closed','listed','other'];
 const groups=Object.fromEntries(states.map(s=>[s,{mainboard:0,sme:0,other:0}]));
 const unique=[...new Map(rows.filter(x=>x.id).map(x=>[x.id,x])).values()];
 const demand=[];
 for(const r of unique){
  const s=states.includes(r.status)?r.status:'other';
  const b=String(r.board||'').toLowerCase().replace(/[^a-z]/g,'');
  groups[s][b==='mainboard'||b==='main'?'mainboard':b==='sme'?'sme':'other']++;
  if(['open','closed','listed'].includes(s)&&typeof r.total_subscription==='number'&&Number.isFinite(r.total_subscription)&&r.total_subscription>=0&&r.subscription_basis!=='lower_bound'&&r.subscription_basis!=='bids_only'){
   demand.push({id:r.id,name:r.name,status:s,board:r.board||null,multiple:r.total_subscription,source:r.source,as_of:r.as_of||null});
  }
 }
 demand.sort((a,b)=>b.multiple-a.multiple||a.name.localeCompare(b.name));
 const coverage={priceBand:0,lotSize:0,issueSize:0,offerDate:0,subscription:0};
 const months=new Map();
 for(const r of unique){
  if(Number.isFinite(r.minimum_price)&&Number.isFinite(r.maximum_price)&&r.minimum_price>0&&r.maximum_price>=r.minimum_price)coverage.priceBand++;
  if(Number.isFinite(r.lot_size)&&r.lot_size>0)coverage.lotSize++;
  if(Number.isFinite(r.issue_size)&&r.issue_size>0)coverage.issueSize++;
  if(Number.isFinite(r.total_subscription)&&r.total_subscription>=0)coverage.subscription++;
  const date=r.bidding_start_date;
  if(typeof date==='string'&&/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(date)){
   coverage.offerDate++;
   const month=date.slice(0,7);months.set(month,(months.get(month)||0)+1);
  }
 }
 return {total:unique.length,groups,eligible:demand.length,ranked:demand.slice(0,8),coverage,months:[...months].sort((a,b)=>a[0].localeCompare(b[0])).slice(-12).map(([month,count])=>({month,count})),source:unique[0]?.source||'Public IPO feed'};
}
export async function publicRoute(u,fetcher=fetch){
 const q=u.searchParams,p=u.pathname.replace('/api/public/','');
 if(p==='ipo-overview')return ipoOverview(await list(fetcher));
 if(p==='ipo'){
 const s=q.get('status')||'all';if(s!=='all'&&!validStatus.includes(s))throw err('Invalid IPO status.',400);
 const page=Math.max(1,Math.min(100,Math.trunc(Number(q.get('page'))||1)));
 const query=(q.get('q')||'').trim().toLowerCase().slice(0,100);
 const a=(await list(fetcher)).filter(x=>(s==='all'||x.status===s)&&(!query||[x.name,x.symbol,x.id].some(v=>String(v||'').toLowerCase().includes(query)))).sort((a,b)=>{const order={open:0,upcoming:1,closed:2,listed:3};return (order[a.status]??4)-(order[b.status]??4)||String(b.bidding_start_date||b.as_of||'').localeCompare(String(a.bidding_start_date||a.as_of||''));});
 return a.slice((page-1)*30,page*30);
 }
 if(p==='ipo-detail'){
 const id=q.get('id')||'';if(!/^[a-z0-9-]{1,120}$/i.test(id))throw err('Invalid IPO identifier.',400);
 const a=(await list(fetcher)).find(x=>x.id===id);if(!a)throw err('Issuer not found.',404);
 const norm=s=>String(s||'').toLowerCase().replace(/\b(limited|ltd|ipo|private|pvt)\b/g,'').replace(/[^a-z0-9]/g,'');
 const matchesIssue=j=>j&&j.slug&&(j.slug===id||(j.name&&norm(j.name)===norm(a.name)));
 const subscription=async()=>{
  let j;try{j=await get(iurl+'?symbol='+encodeURIComponent(a.symbol||id),300000,fetcher)}catch{}
  if(!matchesIssue(j)){
   const manifest=await get(iurl,300000,fetcher);
   const matches=(manifest.issues||[]).filter(x=>x.board!=='debt'&&(x.slug===id||norm(x.name)===norm(a.name)));
   if(matches.length!==1)throw err('No unambiguous subscription match.');
   j=await get(iurl+'?symbol='+encodeURIComponent(matches[0].symbol||matches[0].slug),300000,fetcher);
   if(!matchesIssue(j))throw err('Subscription identity mismatch.');
  }
  return j;
 };
 const [xd,sd]=await Promise.allSettled([a.source==='Xflot'?get('https://xflot.com/api/public/market/ipos/'+encodeURIComponent(id),60000,fetcher):Promise.resolve(null),subscription()]);
 let out={...a,details_checked_at:new Date().toISOString()};
 if(xd.status==='fulfilled'&&xd.value?.ok&&xd.value.ipo?.slug===id){
  const x=xd.value.ipo,cat=Object.fromEntries((Array.isArray(x.subs)?x.subs:[]).map(r=>[String(r.category).toUpperCase(),n(r.timesSub)]));
  const mapped=mapX({...x,slug:id,name:a.name,board:x.board||a.board,status:x.status||a.status},xd.value.disclaimer||a.disclaimer);
  for(const [k,v] of Object.entries(mapped))if(v!=null&&k!=='gmp_disputed')out[k]=v;
  out.gmp_disputed=a.gmp_disputed||x.gmpDisputed===true;
  const history=(Array.isArray(x.gmp)?x.gmp:[]).filter(r=>n(r.gmp)!=null&&typeof r.observedAt==='string'&&Number.isFinite(Date.parse(r.observedAt))).map(r=>({date:r.observedAt,value:n(r.gmp),pct:n(r.gmpPct),source:typeof r.source==='string'?r.source:null})).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date)).slice(-60);
  out.gmp_history=history;
  if(history.length){const latest=history.at(-1);if(out.gmp==null||out.gmp===latest.value){out.gmp=latest.value;out.gmp_pct=latest.pct??out.gmp_pct;out.gmp_as_of=latest.date}}
  out.qib=cat.QIB??null;out.nii=cat.NII??cat.HNI??null;out.retail=cat.RII??cat.RETAIL??null;out.total_subscription=cat.TOTAL??out.total_subscription;
  out.rhp_url=typeof x.rhpUrl==='string'?x.rhpUrl:undefined;
 }
 if(sd.status==='fulfilled'){
  const j=sd.value,cat=j.categories||{};
  out={...out,source:a.source==='ipos.markets'?'ipos.markets':a.source+' / ipos.markets',total_subscription:j.basis==='exact'?n(j.total_times):null,lower_bound:n(j.lower_bound_times),subscription_basis:j.basis,as_of:j.as_of,subscription_final:j.final===true,subscription_status:j.status,qib:n(cat.QIB?.times),nii:n(cat.NII?.times),retail:n(cat.RII?.times)};
 }
 out.detail_partial=sd.status==='rejected'||(a.source==='Xflot'&&!(xd.status==='fulfilled'&&xd.value?.ok&&xd.value.ipo?.slug===id));
 return out;
 }
 if(p==='markets'){
 const [a,f]=await Promise.allSettled([list(fetcher),fxHistory(7,fetcher)]);
 const rows=[];
 if(a.status==='fulfilled'){rows.push(...['open','upcoming','listed'].map(s=>({label:s.toUpperCase()+' IPOs',last_price:a.value.filter(x=>x.status===s).length,timestamp:'Tracked issues · '+(a.value[0]?.source||'public feed')})))}else rows.push({label:'IPO FEED',error:'Public IPO feed unavailable'});
 if(f.status==='fulfilled'&&f.value.length){const r=f.value.at(-1);rows.push({label:'USD / INR',last_price:r[1],timestamp:'Reference rate · '+r[0]+' · '+(r[2]||'Frankfurter')})}else rows.push({label:'USD / INR',error:'Reference rate unavailable'});
 return rows;
 }
 if(p==='candles'){
 const days=Math.max(7,Math.min(365,Math.trunc(Number(q.get('days'))||45)));
 return fxHistory(days,fetcher);
 }
 if(p==='search')return lookup(q.get('q')||'');
 if(p==='quotes')return lookup().filter(c=>(q.get('keys')||'').split(',').map(x=>x.trim().toUpperCase()).includes(c.symbol));
 if(p==='news')return getNews(fetcher);
 throw err('Unknown public endpoint.',404);
}

const feedCache={at:0,items:[]};
const decode=s=>s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").trim();
export function parseRSS(xml,source){
 const field=(item,tag)=>decode(item.match(new RegExp('<'+tag+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+tag+'>','i'))?.[1]||'');
 return [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].slice(0,25).map(m=>({title:field(m[1],'title'),url:field(m[1],'link'),date:field(m[1],'pubDate'),source})).filter(x=>{try{return x.title&&new URL(x.url).protocol==='https:'}catch{return false}});
}
let newsPending;
async function getNews(fetcher){
 if(Date.now()-feedCache.at<300000)return feedCache.items;
 if(newsPending)return newsPending;
 newsPending=(async()=>{try{
 const feeds=[['https://rbi.org.in/pressreleases_rss.xml','RBI press releases'],['https://rbi.org.in/notifications_rss.xml','RBI notifications']];
 const result=await Promise.allSettled(feeds.map(async([url,source])=>{const r=await fetcher(url,{headers:{Accept:'application/rss+xml, application/xml, text/xml'},signal:AbortSignal.timeout(10000)});if(!r.ok)throw err('RBI feed unavailable');return parseRSS(await r.text(),source)}));
 const items=result.flatMap(r=>r.status==='fulfilled'?r.value:[]).sort((a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0));
 if(!items.length)throw err('RBI news feed unavailable; use official source links.');
 feedCache.at=Date.now();feedCache.items=items;return items;
 }finally{newsPending=undefined}})();return newsPending;
}

export function parseECBRates(csv){
 const lines=csv.trim().split(/\r?\n/), parse=s=>[...s.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(m=>(m[1]??m[2]).replace(/""/g,'"'));
 const header=parse(lines.shift()||'').map(x=>x.replace(/^\uFEFF/,''));
 const c=header.indexOf('CURRENCY'),t=header.indexOf('TIME_PERIOD'),v=header.indexOf('OBS_VALUE');
 if([c,t,v].some(x=>x<0))throw err('Unexpected ECB response');
 const byDate=new Map();
 for(const line of lines){const row=parse(line),value=n(row[v]),date=row[t];if(!/^\d{4}-\d{2}-\d{2}$/.test(date||'')||value===null||value<=0||!['USD','INR'].includes(row[c]))continue;const o=byDate.get(date)||{};o[row[c]]=value;byDate.set(date,o)}
 return [...byDate].filter(([,o])=>o.USD&&o.INR).map(([d,o])=>[d,o.INR/o.USD,'ECB cross rate']).sort((a,b)=>a[0].localeCompare(b[0]));
}
async function fxHistory(days,fetcher){
 const from=new Date(Date.now()-days*86400000).toISOString().slice(0,10);
 try{const r=await get(fxurl+'?base=USD&quotes=INR&from='+from,3600000,fetcher);
 if(!Array.isArray(r))throw err('Unexpected FX history response');
 const rows=r.filter(x=>x.quote==='INR'&&n(x.rate)!==null&&x.rate>0).map(x=>[x.date,n(x.rate)]).sort((a,b)=>a[0].localeCompare(b[0]));if(!rows.length)throw err('No FX data');return rows;
 }catch{
 const csv=await get('https://data-api.ecb.europa.eu/service/data/EXR/D.USD+INR.EUR.SP00.A?startPeriod='+from+'&format=csvdata',3600000,fetcher,'text');
 const rows=parseECBRates(csv);if(!rows.length)throw err('FX reference rates unavailable.');return rows;
 }
}
