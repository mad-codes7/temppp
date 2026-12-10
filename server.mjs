import http from 'node:http';
import {publicRoute} from './public-data.mjs';
import {ipoScore,screener,portfolioRisk,monteCarlo,backtest} from './analytics/engine.mjs';
import {companies} from './public/research.js';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const base='https://api.upstox.com';
const root=fileURLToPath(new URL('./public/',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8'};
const statuses=['open','upcoming','closed','listed'];
const keys={NIFTY:'NSE_INDEX|Nifty 50',SENSEX:'BSE_INDEX|SENSEX',VIX:'NSE_INDEX|India VIX',RELIANCE:'NSE_EQ|INE002A01018',TCS:'NSE_EQ|INE467B01029',INFY:'NSE_EQ|INE009A01021',HDFCBANK:'NSE_EQ|INE040A01034',WIPRO:'NSE_EQ|INE075A01022'};
const validKey=k=>typeof k==='string'&&/^[A-Z_]+\|[\w .&-]{1,80}$/.test(k);
const err=(message,status)=>Object.assign(new Error(message),{status});
export async function route(u,token,fetcher=fetch){
 if(!token)throw err('Connect your authorized Upstox access token first.',401);
 async function get(endpoint){
  const r=await fetcher(base+endpoint,{headers:{Accept:'application/json',Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000),redirect:'error'});
  if(!r.ok)throw err(r.status===401?'Access token invalid or expired. Reconnect.':'Upstox request failed ('+r.status+').',r.status===401?401:502);
  const j=await r.json();if(j.status!=='success'||!('data'in j))throw err('Unexpected provider response.',502);return j.data;
 }
 const q=u.searchParams;
 if(u.pathname==='/api/markets'){
  const entries=Object.entries(keys).slice(0,3);
  const results=await Promise.allSettled(entries.map(async ([label,k])=>({label,key:k,...Object.values(await get('/v2/market-quote/quotes?instrument_key='+encodeURIComponent(k)))[0]})));
  if(results.every(r=>r.status==='rejected'))throw results[0].reason;
  return results.map((r,i)=>r.status==='fulfilled'?r.value:{label:entries[i][0],error:r.reason.message});
 }
 if(u.pathname==='/api/ipo'){
  const s=q.get('status')||'open';if(!statuses.includes(s))throw err('Invalid IPO status.',400);
  const page=Math.max(1,Math.min(100,Math.trunc(Number(q.get('page'))||1)));
  return get('/v2/ipos?status='+s+'&page_number='+page+'&records=30');
 }
 if(u.pathname==='/api/ipo-detail'){
  const id=q.get('id')||'';if(!/^[a-z0-9-]{1,120}$/i.test(id))throw err('Invalid IPO identifier.',400);
  return get('/v2/ipos/'+encodeURIComponent(id));
 }
 if(u.pathname==='/api/search'){
  const query=(q.get('q')||'').trim();if(!query||query.length>50)throw err('Enter a valid symbol or name.',400);
  return get('/v2/instruments/search?'+new URLSearchParams({query,exchanges:'NSE,BSE',segments:'EQ',records:'15'}));
 }
 if(u.pathname==='/api/quotes'){
  const ks=(q.get('keys')||'').split(',').map(k=>keys[k]||k);
  if(ks.length>15||ks.some(k=>!validKey(k)))throw err('Invalid instrument keys.',400);
  const data=await get('/v2/market-quote/quotes?instrument_key='+encodeURIComponent(ks.join(',')));
  return Object.entries(data).map(([providerKey,v])=>({providerKey,...v}));
 }
 if(u.pathname==='/api/candles'){
  const k=keys[q.get('key')]||q.get('key');if(!validKey(k))throw err('Invalid instrument.',400);
  const days=Math.max(7,Math.min(365,Number(q.get('days'))||45));
  const now=new Date(),from=new Date(now.getTime()-days*86400000);
  const fmt=d=>d.toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});
  return (await get('/v3/historical-candle/'+encodeURIComponent(k)+'/days/1/'+fmt(now)+'/'+fmt(from))).candles;
 }
 throw err('Unknown endpoint.',404);
}
const engines={'score':ipoScore,'screen':b=>screener(b,companies),'risk':portfolioRisk,'simulate':monteCarlo,'backtest':backtest};
async function readJSON(req){
 if(!String(req.headers['content-type']||'').startsWith('application/json'))throw err('Content-Type must be application/json.',415);
 let size=0;const chunks=[];
 for await(const chunk of req){size+=chunk.length;if(size>900000)throw err('Request too large (900 KB limit).',413);chunks.push(chunk)}
 try{const b=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!b||Array.isArray(b)||typeof b!=='object')throw Error();return b}catch{throw err('Invalid JSON object.',400)}
}
export function createServer(fetcher=fetch){return http.createServer(async(req,res)=>{
 const send=(status,data,type='application/json; charset=utf-8')=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'"});res.end(type.startsWith('application/json')?JSON.stringify(data):data)};
 try{
  const u=new URL(req.url,'http://localhost');
  if(u.pathname.startsWith('/api/analytics/')){
   if(req.method!=='POST')return send(405,{error:'POST JSON required.'});
   const name=u.pathname.slice('/api/analytics/'.length);
   if(!Object.hasOwn(engines,name))return send(404,{error:'Unknown analytics engine.'});
   if(req.headers['sec-fetch-site']==='cross-site')return send(403,{error:'Cross-site analytics requests are disabled.'});
   const body=await readJSON(req);const data=engines[name](body);
   return send(200,{data,source:'FinDesk quantitative engine',computedAt:new Date().toISOString()});
  }
  if(req.method!=='GET')return send(405,{error:'GET only.'});
  if(u.pathname.startsWith('/api/public/')){
   const data=await publicRoute(u,fetcher);return send(200,{data,receivedAt:new Date().toISOString(),source:'Public data feeds'});
  }
  if(u.pathname.startsWith('/api/')){
   if(process.env.NODE_ENV==='production')return send(403,{error:'Broker API is disabled on the public deployment. Use public data.'});
   const token=req.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1]||'';
   const data=await route(u,token,fetcher);return send(200,{data,receivedAt:new Date().toISOString(),source:'Upstox'});
  }
  const name=u.pathname==='/'?'index.html':u.pathname.slice(1);
  if(!['index.html','app.js','style.css','research.js','analytics.js'].includes(name))return send(404,{error:'Not found'});
  return send(200,await readFile(path.join(root,name)),types[path.extname(name)]);
 }catch(e){return send(e.status||502,{error:e.status?e.message:'Network or provider error. Try again later.'});}
})}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 createServer().listen(Number(process.env.PORT||3000),process.env.HOST||'127.0.0.1',()=>console.log('FinDesk listening on port '+(process.env.PORT||3000)));
}
