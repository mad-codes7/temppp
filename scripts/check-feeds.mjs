import {publicRoute} from '../public-data.mjs';
const url=path=>new URL('/api/public/'+path,'http://localhost');
const check=async(name,fn)=>{try{const value=await fn();console.log('[feed check] '+name+': '+value)}catch(e){console.warn('[feed check] '+name+': UNAVAILABLE ('+String(e.message).replace(/[\r\n]/g,' ')+')')}};
await Promise.all([
 check('IPO HOME charts',async()=>{const d=await publicRoute(url('ipo-overview'));if(!d.total)throw Error('empty directory');return d.total+' tracked issues; '+d.eligible+' with reported subscription; '+d.ranked.length+' leaders; '+d.months.length+' reported months; field coverage '+JSON.stringify(d.coverage)}),
 check('IPO directory and subscription',async()=>{const rows=await publicRoute(url('ipo?status=all'));if(!rows.length)throw Error('empty directory');const first=rows.find(x=>x.status==='open')||rows[0];const d=await publicRoute(url('ipo-detail?id='+encodeURIComponent(first.id)));return rows.length+' records; selected '+d.name+'; category multiples available: '+[d.qib,d.nii,d.retail].filter(x=>x!=null).length+'; GMP present '+(d.gmp!=null)+'; GMP history '+(d.gmp_history?.length||0)+' observations; partial '+d.detail_partial}),
 check('FX reference history',async()=>{const rows=await publicRoute(url('candles?days=30'));if(!rows.length)throw Error('empty series');return rows.length+' observations; latest '+rows.at(-1)[0]}),
 check('RBI headlines',async()=>{const rows=await publicRoute(url('news'));if(!rows.length)throw Error('empty feed');return rows.length+' headlines'})
]);
