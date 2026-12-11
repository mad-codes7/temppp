import test from 'node:test';
import assert from 'node:assert/strict';
import {route,createServer} from '../server.mjs';
const url=p=>new URL(p,'http://localhost');
test('requires a token',async()=>{await assert.rejects(route(url('/api/markets'),''),{status:401})});
test('rejects invalid IPO status',async()=>{await assert.rejects(route(url('/api/ipo?status=bad'),'test'),{status:400})});
test('rejects invalid instrument keys',async()=>{await assert.rejects(route(url('/api/quotes?keys=invalid'),'test'),{status:400})});
test('fetches authorized IPO list',async()=>{let called=false;const result=await route(url('/api/ipo?status=open'),'test',async(u,o)=>{called=true;assert.ok(u.startsWith('https://api.upstox.com/v2/ipos?status=open'));assert.equal(o.headers.Authorization,'Bearer test');return new Response(JSON.stringify({status:'success',data:[{id:'example-ipo'}]}))});assert.ok(called);assert.deepEqual(result,[{id:'example-ipo'}])});
test('rejects expired token from provider',async()=>{await assert.rejects(route(url('/api/ipo?status=open'),'test',async()=>new Response('{}',{status:401})),{status:401})});
test('serves browser application and rejects non-GET requests',async t=>{const s=createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));t.after(()=>s.close());const base='http://127.0.0.1:'+s.address().port;const r=await fetch(base);assert.equal(r.status,200);assert.match(await r.text(),/FinDesk/);assert.equal((await fetch(base+'/app.js')).status,200);assert.equal((await fetch(base+'/api/markets')).status,process.env.NODE_ENV==='production'?403:401);assert.equal((await fetch(base+'/api/markets',{method:'POST'})).status,405)});

test('public IPO list and subscription detail without credentials',async()=>{
 const {publicRoute}=await import('../public-data.mjs');
 const mock=async u=>new Response(JSON.stringify(u.includes('xflot')?(u.includes('/ipos?')?{ok:true,disclaimer:'Aggregated public information.',ipos:[{slug:'example-ipo',name:'Example IPO',status:'OPEN',priceMin:100,priceMax:110,lotSize:50,lastSubX:2,lastGmp:0,lastGmpPct:0,gmpDisputed:true}]}:{ok:true,ipo:{slug:'example-ipo',gmp:[{observedAt:'2026-12-01',gmp:10},{observedAt:'2026-12-02',gmp:0,gmpPct:0}],subs:[]}}):{slug:'example-ipo',basis:'exact',total_times:2,categories:{QIB:{times:3},RII:{times:1.2}}}));
 const rows=await publicRoute(url('/api/public/ipo?status=open'),mock);assert.equal(rows[0].maximum_price,110);assert.equal(rows[0].gmp,0);assert.equal(rows[0].gmp_disputed,true);
 const d=await publicRoute(url('/api/public/ipo-detail?id=example-ipo'),mock);assert.equal(d.qib,3);assert.equal(d.retail,1.2);assert.equal(d.gmp,0);assert.equal(d.gmp_as_of,'2026-12-02');assert.equal(d.gmp_history.length,2);assert.equal(d.detail_partial,false);
});
test('public FX history preserves reference rate data',async()=>{const {publicRoute}=await import('../public-data.mjs');const data=await publicRoute(url('/api/public/candles?days=30'),async()=>new Response(JSON.stringify([{date:'2026-12-01',base:'USD',quote:'INR',rate:90.1}])));assert.deepEqual(data,[['2026-12-01',90.1]])});

test('retired analytics routes and static script are unavailable',async t=>{const s=createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));t.after(()=>s.close());const base='http://127.0.0.1:'+s.address().port;for(const p of ['score','screen','risk','simulate','backtest'])assert.equal((await fetch(base+'/api/analytics/'+p,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,404);assert.equal((await fetch(base+'/analytics.js')).status,404)});
