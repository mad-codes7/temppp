import test from 'node:test';
import assert from 'node:assert/strict';
import {calculate,lookup,summarize} from '../public/research.js';
import {parseRSS,publicRoute} from '../public-data.mjs';
const u=s=>new URL('/api/public/'+s,'http://localhost');
test('calculator handles gain, loss, break-even and rejects invalid inputs',()=>{
 const r=calculate(450,30,1,15);assert.equal(r.invested,13500);assert.equal(r.profit,2025);assert.ok(Math.abs(r.value-15525)<1e-8);
 assert.equal(calculate(100,10,2,-100).value,0);
 assert.equal(calculate(100,10,2,0).profit,0);
 for(const a of [[0,10,1,5],[100,1.5,1,5],[100,10,0,5],[100,10,1,-101],[100,10,1,1001]])assert.equal(calculate(...a),null);
});
test('company search and year-specific disclosed data',()=>{
 assert.equal(lookup('tata')[0].symbol,'TCS');assert.equal(lookup('infosys')[0].symbol,'INFY');assert.deepEqual(lookup('unknown'),[]);
 assert.equal(lookup('TCS')[0].years.find(x=>x.year===2026).profit,49210);
});
test('paper portfolio tracks only marked positions for profit',()=>{
 const a=summarize([{s:'TCS',q:2,c:100,mark:120},{s:'INFY',q:1,c:200,mark:null}]);
 assert.equal(a.invested,400);assert.equal(a.markedCost,200);assert.equal(a.value,240);assert.equal(a.profit,40);assert.equal(a.returnPct,20);
 assert.equal(summarize([{q:1,c:10,mark:null}]).returnPct,null);
});
test('RBI RSS parser extracts links and decodes text',()=>{
 const a=parseRSS('<rss><channel><item><title><![CDATA[Rates &amp; policy]]></title><link>https://rbi.org.in/a</link><pubDate>Thu, 10 Dec 2026 00:00:00 GMT</pubDate></item><item><title>Bad</title><link>javascript:alert(1)</link></item></channel></rss>','RBI');
 assert.equal(a.length,1);assert.equal(a[0].title,'Rates & policy');assert.equal(a[0].source,'RBI');
});
test('IPO search applies before pagination',async()=>{
 const rows=Array.from({length:40},(_,i)=>({slug:'issuer-'+i,name:'Issuer '+i,status:'OPEN'}));
 const fetcher=async()=>new Response(JSON.stringify({ok:true,ipos:rows}));
 const a=await publicRoute(u('ipo?status=all&q=Issuer%2039&page=1'),fetcher);assert.equal(a.length,1);assert.equal(a[0].id,'issuer-39');
});

test('ECB cross rates use same-day observations only',async()=>{
 const {parseECBRates}=await import('../public-data.mjs');
 const rows=parseECBRates('KEY,CURRENCY,TIME_PERIOD,OBS_VALUE\nx,USD,2026-12-09,1.1\nx,INR,2026-12-09,99\nx,USD,2026-12-10,1.2\n');
 assert.equal(rows.length,1);assert.equal(rows[0][0],'2026-12-09');assert.ok(Math.abs(rows[0][1]-90)<1e-8);assert.equal(rows[0][2],'ECB cross rate');
});
