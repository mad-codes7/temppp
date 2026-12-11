import test from 'node:test';
import assert from 'node:assert/strict';
// Lightweight DOM/event harness exercises the actual frontend module and state transitions.
test('terminal starts, routes commands, compares disclosures, calculates and rejects removed commands',async t=>{
 const elements=new Map(),listeners=new Map(),store=new Map();
 const element=id=>{if(!elements.has(id))elements.set(id,{id,value:'',innerHTML:'',textContent:'',className:'',dataset:{},focus(){}});return elements.get(id)};
 const orig={document:globalThis.document,localStorage:globalThis.localStorage,fetch:globalThis.fetch,setInterval:globalThis.setInterval};
 Object.defineProperty(globalThis,'document',{configurable:true,writable:true,value:{getElementById:element,activeElement:null,visibilityState:'visible',addEventListener(k,fn){if(!listeners.has(k))listeners.set(k,[]);listeners.get(k).push(fn)}}});
 Object.defineProperty(globalThis,'localStorage',{configurable:true,writable:true,value:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)}});
 globalThis.setInterval=()=>0;
 let resolveOld;let deferOld=false;
 const ipo={id:'test-ipo',symbol:'TEST',name:'Test IPO',status:'open',minimum_price:90,maximum_price:100,lot_size:10,qib:4,nii:3,retail:2};
 const second={...ipo,id:'second-ipo',name:'Second IPO',qib:9,gmp:20,gmp_pct:10};
 globalThis.fetch=async (path,opts)=>{const u=new URL(path,'http://localhost');const p=u.pathname.split('/').at(-1);if(p==='ipo-detail'&&u.searchParams.get('id')===ipo.id&&deferOld)await new Promise(r=>{resolveOld=r});const data=p==='ipo-overview'?{total:1,groups:{open:{mainboard:1,sme:0,other:0}},eligible:1,ranked:[{id:'test-ipo',name:'Test IPO',status:'open',multiple:4}],source:'Mock'}:p==='ipo'?[ipo,second]:p==='ipo-detail'?(u.searchParams.get('id')===second.id?second:ipo):p==='markets'?[{label:'OPEN IPOs',last_price:1}]:p==='candles'?[['2026-12-09',90],['2026-12-10',91]]:p==='news'?[{title:'RBI test headline',source:'RBI',date:'2026-12-10',url:'https://rbi.org.in/'}]:[];return new Response(JSON.stringify({data,receivedAt:'2026-12-10T10:00:00Z'}))};
 t.after(()=>{for(const [k,v] of Object.entries(orig)){if(v===undefined)delete globalThis[k];else Object.defineProperty(globalThis,k,{configurable:true,writable:true,value:v})}});
 await import('../public/app.js');
 const flush=async()=>{for(let i=0;i<4;i++)await new Promise(setImmediate)};
 await flush();
 const submit=id=>{for(const fn of listeners.get('submit')||[])fn({target:{id},preventDefault(){}})};
 const command=c=>{element('cmd').value=c;submit('command')};
 const html=()=>element('workspace').innerHTML;
 assert.match(html(),/Test IPO/);assert.match(html(),/SUBSCRIPTION ANALYSIS/);assert.match(html(),/IPO MARKET STRUCTURE/);assert.match(html(),/IPO SUBSCRIPTION LEADERS/);assert.doesNotMatch(html(),/PEER COMPARISON|IPO RETURN CALCULATOR/);assert.match(html(),/4x/);
 const clickRow=id=>{for(const fn of listeners.get('click')||[])fn({target:{closest:q=>q==='[data-ipo-row]'?{dataset:{ipoRow:id}}:null}})};
 deferOld=true;clickRow('test-ipo');await flush();clickRow('second-ipo');assert.match(html(),/SELECTED \/ Second IPO/);await flush();
 assert.match(html(),/GREY MARKET PREMIUM/);assert.match(html(),/\+₹ 20/);assert.match(html(),/9x/);resolveOld();await flush();assert.match(html(),/SELECTED \/ Second IPO/);assert.match(html(),/9x/);deferOld=false;
 command('EQ INFY');assert.match(html(),/Infosys/);assert.match(html(),/1,78,650/);
 command('CMP TCS WIPRO');assert.match(html(),/TCS/);assert.match(html(),/WIPRO/);
 command('CALC');assert.match(html(),/IPO RETURN CALCULATOR/);
 for(const [k,value] of Object.entries({price:'100',lot:'10',lots:'2',gain:'15'})){for(const fn of listeners.get('input')||[])fn({target:{dataset:{calc:k},value}})}
 assert.match(element('calc-result').innerHTML,/2,000/);assert.match(element('calc-result').innerHTML,/300/);
 command('NEWS');await flush();assert.match(html(),/RBI test headline/);
 command('HELP');assert.match(html(),/COMMAND DIRECTORY/);
 for(const removed of ['PORT','SCORE','SCREEN','RISK','SIM','BACKTEST']){
  assert.doesNotMatch(element('nav').innerHTML,new RegExp('data-tab="'+removed+'"'));
  command(removed);assert.match(element('msg').textContent,/Unknown command/);
  assert.match(html(),/COMMAND DIRECTORY/);
 }
 command('HOME');assert.doesNotMatch(html(),/open-score/);
});
