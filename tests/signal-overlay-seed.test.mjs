// Signal overlay + instant seeding (2026-12-10).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {seedRecentSignals,pickOverlaySignal,seedWrites,seedKey,SEED_WINDOW} from '../src/signal-seed.js';
import {SignalOverlay,barIndexByTime,rrBoxSpan} from '../src/signal-overlay.js';

function walk(n,base=3700,seed=42,interval=3600){let x=seed;const r=()=>{x=(x*16807)%2147483647;return x/2147483647};let p=base;const t0=1_700_000_000-(1_700_000_000%interval);
 return Array.from({length:n},(_,i)=>{const o=p,c=o+(r()-0.5)*base*0.006+Math.sin(i/15)*base*0.0015;p=c;return {time:t0+i*interval,open:o,high:Math.max(o,c)+r()*base*0.002,low:Math.min(o,c)-r()*base*0.002,close:c,volume:100,isOpen:i===n-1}})}
const ALL={methods:{'smc-sweep':true,'supply-demand':true,'breakout-retest':true,'trend-rsi-div':true}};
const ctx={symbol:'BIQUOTE:XAUUSD',tf:'1h'};

test('seeding finds signals in the last window, newest first, inside the window, closed candles only',()=>{
 const cs=walk(300);const out=seedRecentSignals(cs,ALL,ctx);
 assert.ok(out.length>0,'random walk produces signals');
 for(let i=1;i<out.length;i++)assert.ok(out[i-1].time>=out[i].time,'newest first');
 const closed=cs.slice(0,-1),firstAllowed=closed[closed.length-SEED_WINDOW].time;
 for(const s of out){assert.ok(s.time>=firstAllowed,'inside last 100 closed');assert.notEqual(s.time,cs.at(-1).time,'forming candle excluded');assert.equal(s.seeded,true);assert.ok(['open','Hit TP','Hit SL','Invalid'].includes(s.status))}
});
test('no look-ahead: each seeded signal is reproduced by the engine using only candles up to its detection bar',()=>{
 const cs=walk(300);const out=seedRecentSignals(cs,ALL,ctx);
 // Appending future candles must not change signals already detected earlier (same id, entry, sl, tp).
 const longer=walk(340);const out2=seedRecentSignals(longer,ALL,ctx,{window:SEED_WINDOW+40});
 const byId=new Map(out2.map(s=>[s.id,s]));
 for(const s of out){const t=byId.get(s.id);assert.ok(t,'still present with more future data: '+s.id);assert.equal(t.entry,s.entry);assert.equal(t.sl,s.sl);assert.equal(t.tp,s.tp);assert.ok(s.detectedBar>=s.bar)}
 // Changing a FUTURE candle (after detection) must not change the detected signal itself.
 const s=out.at(-1),mod=cs.map((c,i)=>i>s.detectedBar+1&&i<cs.length-1?{...c,high:c.high*1.05,low:c.low*0.95}:c);
 const again=seedRecentSignals(mod,ALL,ctx).find(x=>x.id===s.id);
 assert.ok(again);assert.equal(again.entry,s.entry);assert.equal(again.sl,s.sl);
});
test('dedupe: unique ids, re-scan writes nothing new, outcome upgrades only',()=>{
 const cs=walk(300);const out=seedRecentSignals(cs,ALL,ctx);
 assert.equal(new Set(out.map(s=>s.id)).size,out.length);
 assert.equal(seedWrites(out,[]).length,out.length);
 assert.equal(seedWrites(out,out).length,0,'second scan: nothing to write');
 const stored=out.map(s=>({...s,status:'open'}));
 const up=seedWrites(out,stored);assert.equal(up.length,out.filter(s=>s.status!=='open').length,'only rows whose outcome became known');
 const done=out.map(s=>({...s,status:'Hit TP'}));assert.equal(seedWrites(out.map(s=>({...s,status:'open'})),done).length,0,'never downgrade a stored outcome');
});
test('no methods ON → no seeding; key changes with symbol/tf/methods',()=>{
 assert.deepEqual(seedRecentSignals(walk(200),{methods:{'smc-sweep':false,'supply-demand':false,'breakout-retest':false,'trend-rsi-div':false,'fibo-pattern':false}},ctx),[]);
 const a=seedKey({symbol:'A',tf:'1h',settings:ALL}),b=seedKey({symbol:'A',tf:'4h',settings:ALL}),c=seedKey({symbol:'B',tf:'1h',settings:ALL}),d=seedKey({symbol:'A',tf:'1h',settings:{methods:{'smc-sweep':true,'supply-demand':false,'breakout-retest':false,'trend-rsi-div':false}}});
 assert.equal(new Set([a,b,c,d]).size,4);assert.equal(a,seedKey({symbol:'A',tf:'1h',settings:ALL}));
});
test('pickOverlaySignal prefers the newest still-active signal',()=>{
 const l=[{id:'a',time:3,status:'Hit TP'},{id:'b',time:2,status:'open'},{id:'c',time:1,status:'open'}];
 assert.equal(pickOverlaySignal(l).id,'b');
 assert.equal(pickOverlaySignal([{id:'x',time:1,status:'Hit SL'},{id:'y',time:5,status:'Invalid'}]),null,'no Aktif signal → nothing auto-drawn');
 assert.equal(pickOverlaySignal([]),null);
});
function fakeRoot(){const attrs={};return {innerHTML:'',dataset:{},classList:{add(){}},setAttribute(k,v){attrs[k]=v},parentElement:{clientWidth:360,clientHeight:500},attrs}}
const fakeChart=candles=>({candles,logicalToCoordinate:i=>i*4,priceToCoordinate:p=>500-(p-3600)})
test('overlay draws zone + R:R box with Entry/TP/SL labels in signalOverlayLayer',()=>{
 const cs=walk(120);const root=fakeRoot();const ov=new SignalOverlay(fakeChart(cs),root,{format:v=>v.toFixed(2)});
 assert.equal(root.dataset.layer,'signalOverlayLayer');
 const sig={id:'supply-demand:X:1h:'+cs[50].time,method:'supply-demand',side:1,time:cs[50].time,entry:3700,sl:3690,tp:3720,reason:{zoneTop:3702,zoneBottom:3695,pattern:'RBR'}};
 ov.setSignal(sig);
 assert.equal((root.innerHTML.match(/<rect[^>]*fill-opacity/g)||[]).length,3,'zone + TP box + SL box');
 assert.match(root.innerHTML,/Long Entry 3700\.00 · Aktif/);assert.match(root.innerHTML,/TP 3720\.00/);assert.match(root.innerHTML,/SL 3690\.00/);assert.match(root.innerHTML,/Demand RBR/);
 assert.equal(root.dataset.signalId,sig.id);
 ov.clear();assert.equal(root.innerHTML,'');assert.equal(root.dataset.signalId,'');
 // replay: signal candle not revealed yet → nothing drawn
 ov.setSignal({...sig,time:cs.at(-1).time+3600});assert.equal(root.innerHTML,'');
 assert.equal(barIndexByTime(cs,cs[7].time),7);assert.equal(barIndexByTime(cs,1),-1);
 assert.deepEqual(rrBoxSpan({...sig,outcomeTime:cs[90].time},cs),{from:50,to:90});
});
test('overlay is isolated from user drawings (never reads/writes drawing storage)',async()=>{
 const drawings=[{id:'d1',type:'trend',points:[]}];const snapshot=JSON.stringify(drawings);
 const cs=walk(120);const root=fakeRoot();const ov=new SignalOverlay(fakeChart(cs),root);
 ov.setSignal({id:'s',method:'smc-sweep',side:-1,time:cs[60].time,entry:3700,sl:3710,tp:3680,reason:{sweepPrice:3712,structurePrice:3690,structureLabel:'CHoCH',fvgTop:3705,fvgBottom:3701}});
 assert.match(root.innerHTML,/Sweep BSL/);assert.match(root.innerHTML,/CHoCH/);assert.match(root.innerHTML,/FVG/);
 assert.equal(JSON.stringify(drawings),snapshot);
 for(const f of ['../src/signal-overlay.js','../src/signal-seed.js']){
  const src=await readFile(new URL(f,import.meta.url),'utf8');
  assert.doesNotMatch(src,/drawing-layer|drawings\.js|userDrawings|localStorage|indexedDB/i,f+' has no drawing/storage access');
 }
 const app=await readFile(new URL('../src/app.js',import.meta.url),'utf8');
 const fn=app.slice(app.indexOf('async function seedSignalsNow'),app.indexOf('function purgeLegacySignalLayouts'));
 assert.ok(fn.length>200);assert.doesNotMatch(fn,/drawingLayer|layoutStore|applyLayoutFile/,'seed/focus never touch drawings or layouts');
 assert.doesNotMatch(app,/enterSignalSnapshotView|hubLayoutManager|signalBackBtn/,'Layout Signal switch removed');
});
