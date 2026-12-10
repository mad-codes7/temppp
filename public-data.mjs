// Public research feeds. No credentials. Xflot requests are cached and coalesced.
const cache=new Map(), pending=new Map();
const err=(message,status=502)=>Object.assign(new Error(message),{status});
async function get(url,ttl,fetcher=fetch){
 const key=url, now=Date.now(), old=cache.get(key);
 if(old&&now-old.at<ttl)return old.data;
 if(pending.has(key))return pending.get(key);
 const work=(async()=>{try{
 const r=await fetcher(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw err('Public source unavailable (HTTP '+r.status+').');
 const data=await r.json();cache.set(key,{at:Date.now(),data});if(cache.size>300)cache.delete(cache.keys().next().value);return data;
 }finally{pending.delete(key)}})();pending.set(key,work);return work;
}
const n=v=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?null:Number(v);
const status=v=>String(v||'unknown').toLowerCase();
const xurl='https://xflot.com/api/public/market/ipos?limit=200';
const iurl='https://ipos.markets/api/v1/subscription';
const fxurl='https://api.frankfurter.dev/v2/rates';
const validStatus=['open','upcoming','closed','listed'];
function mapX(x,disclaimer){return {id:x.slug,symbol:x.slug,name:x.name,board:x.board,status:status(x.status),minimum_price:n(x.priceMin),maximum_price:n(x.priceMax),lot_size:n(x.lotSize),issue_size:n(x.issueSizeCr),total_subscription:n(x.lastSubX),bidding_start_date:x.openDate?.slice(0,10),bidding_end_date:x.closeDate?.slice(0,10),source:'Xflot',disclaimer,subscription_basis:'reported'}}
function mapI(x){return {id:x.slug,symbol:x.symbol||x.slug,name:x.name,board:x.board,status:status(x.status),total_subscription:x.basis==='exact'?n(x.total_times):null,lower_bound:n(x.lower_bound_times),subscription_basis:x.basis,as_of:x.as_of,source:'ipos.markets'}}
async function list(fetcher){
 try{const x=await get(xurl,120000,fetcher);if(!x.ok||!Array.isArray(x.ipos))throw err('Unexpected IPO listing response');return x.ipos.filter(v=>v.slug&&v.name).map(v=>mapX(v,x.disclaimer));}
 catch{const j=await get(iurl,300000,fetcher);if(!Array.isArray(j.issues))throw err('Public IPO feeds unavailable.');return j.issues.filter(v=>v.slug&&v.name&&v.board!=='debt').map(mapI)}
}
export async function publicRoute(u,fetcher=fetch){
 const q=u.searchParams,p=u.pathname.replace('/api/public/','');
 if(p==='ipo'){
 const s=q.get('status')||'all';if(s!=='all'&&!validStatus.includes(s))throw err('Invalid IPO status.',400);
 const page=Math.max(1,Math.min(100,Math.trunc(Number(q.get('page'))||1)));
 const a=(await list(fetcher)).filter(x=>s==='all'||x.status===s);
 return a.slice((page-1)*30,page*30);
 }
 if(p==='ipo-detail'){
 const id=q.get('id')||'';if(!/^[a-z0-9-]{1,120}$/i.test(id))throw err('Invalid IPO identifier.',400);
 const a=(await list(fetcher)).find(x=>x.id===id);if(!a)throw err('Issuer not found.',404);
 try{const j=await get(iurl+'?symbol='+encodeURIComponent(a.symbol||id),300000,fetcher);
 if(!j.slug||j.error)return a;
 const cat=j.categories||{};
 return {...a,source:a.source+' / ipos.markets',total_subscription:j.basis==='exact'?n(j.total_times):null,lower_bound:n(j.lower_bound_times),subscription_basis:j.basis,as_of:j.as_of,qib:n(cat.QIB?.times),nii:n(cat.NII?.times),retail:n(cat.RII?.times)};
 }catch{return a}
 }
 if(p==='markets'){
 const [a,f]=await Promise.allSettled([list(fetcher),get(fxurl+'?base=USD&quotes=INR',3600000,fetcher)]);
 const rows=[];
 if(a.status==='fulfilled'){rows.push(...['open','upcoming','listed'].map(s=>({label:s.toUpperCase()+' IPOs',last_price:a.value.filter(x=>x.status===s).length,timestamp:'Tracked issues · '+(a.value[0]?.source||'public feed')})))}else rows.push({label:'IPO FEED',error:'Public IPO feed unavailable'});
 if(f.status==='fulfilled'&&Array.isArray(f.value)){const r=f.value.find(x=>x.quote==='INR');rows.push({label:'USD / INR',last_price:n(r?.rate),timestamp:r?.date?'Reference rate · '+r.date:'Frankfurter · unavailable'})}else rows.push({label:'USD / INR',error:'Reference rate unavailable'});
 return rows;
 }
 if(p==='candles'){
 const days=Math.max(7,Math.min(365,Math.trunc(Number(q.get('days'))||45)));
 const from=new Date(Date.now()-days*86400000).toISOString().slice(0,10);
 const r=await get(fxurl+'?base=USD&quotes=INR&from='+from,3600000,fetcher);
 if(!Array.isArray(r))throw err('Unexpected FX history response');
 return r.filter(x=>x.quote==='INR'&&n(x.rate)!==null).map(x=>[x.date,n(x.rate)]);
 }
 if(p==='quotes')return [];
 if(p==='search')return [];
 throw err('Unknown public endpoint.',404);
}
