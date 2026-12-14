// Signal overlay viewport culling + Supply & Demand single source of truth (2026-12-10).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {detectSnDZones,firstRetest,normalizeSnDOptions,SND_DEFAULTS} from '../src/snd-zones.js';
import {sdzones} from '../src/ta-structure.js';
import {detectSupplyDemand,closedCandles} from '../src/signal-engine.js';
import {seedRecentSignals} from '../src/signal-seed.js';
import {runScript} from '../src/script-engine.js';
import {BUILTIN_INDICATORS} from '../src/indicator-scripts.js';
import {sndOptionsFromIndicators} from '../src/indicator-registry.js';
import {SignalOverlay} from '../src/signal-overlay.js';

function walk(n,base=3700,seed=42,interval=3600){let x=seed;const r=()=>{x=(x*16807)%2147483647;return x/2147483647};let p=base;const t0=1_700_000_000-(1_700_000_000%interval);
 return Array.from({length:n},(_,i)=>{const o=p,c=o+(r()-0.5)*base*0.006+Math.sin(i/15)*base*0.0015;p=c;return {time:t0+i*interval,open:o,high:Math.max(o,c)+r()*base*0.002,low:Math.min(o,c)-r()*base*0.002,close:c,volume:100}})}
const SND=BUILTIN_INDICATORS.find(d=>d.id==='supply-demand');
// What the S&D indicator actually draws (script engine → plotzones): unmitigated boxes.
const indicatorBoxes=(cs,inputs={})=>runScript(SND.source,cs,{inputs}).boxes.filter(b=>b.right===null).map(b=>({left:b.left,top:b.top,bottom:b.bottom})).sort((a,b)=>a.left-b.left||a.top-b.top);
const zoneKey=zs=>zs.map(z=>({left:z.left,top:z.top,bottom:z.bottom})).sort((a,b)=>a.left-b.left||a.top-b.top);

test('indicator and Signal Engine see identical S&D zones (defaults and custom indicator inputs)',()=>{
 let compared=0;
 for(const seed of [7,42,99,1234,777]){
  const cs=walk(400,3700,seed);
  for(const end of [120,200,300,400]){const slice=cs.slice(0,end);
   assert.deepEqual(zoneKey(detectSnDZones(slice).active),indicatorBoxes(slice),`seed ${seed} end ${end}`);
   const inputs={maxBase:2,baseAtr:.6,legAtr:1.4,continuation:false,maxZones:4};
   assert.deepEqual(zoneKey(detectSnDZones(slice,inputs).active),indicatorBoxes(slice,inputs),'custom inputs');
   compared++;
  }
 }
 assert.ok(compared>=20);
 // The script-engine wrapper is the same function.
 const cs=walk(300,3700,5);assert.deepEqual(sdzones(cs,3,.5,1,true,6),detectSnDZones(cs,SND_DEFAULTS));
});

test('every Supply & Demand Retest signal trades a zone the indicator draws at that bar',()=>{
 let n=0;
 for(const seed of [7,42,99,1234,777,31337]){
  const cs=walk(400,3700,seed);const sigs=detectSupplyDemand(cs,{symbol:'X',tf:'1h',rr:2});
  for(const s of sigs){
   const boxes=indicatorBoxes(cs.slice(0,s.bar+1));
   assert.ok(boxes.some(b=>b.top===s.reason.zoneTop&&b.bottom===s.reason.zoneBottom&&cs[b.left].time===s.reason.zoneTime),`signal ${s.id} zone on indicator`);
   n++;
  }
 }
 assert.ok(n>0,'random walks produce S&D signals');
});

test('retest only AFTER the leg-out candle (never on the base candles), broken zone gives no signal',()=>{
 const cs=[];let t=0;const bar=(o,c,w=.2)=>cs.push({time:(t++)*3600,open:o,high:Math.max(o,c)+w,low:Math.min(o,c)-w,close:c,volume:1});
 for(let i=0;i<24;i++)bar(110,110+(i%2?.3:-.3));
 bar(110,104);bar(104,104.1);bar(104.1,104.0);bar(104.0,110.5);// DBR → demand base 103.8..104.3
 bar(110.5,111);bar(111,108);bar(108,104.1);// back into the zone (close 104.1)
 bar(104.1,104.6);bar(104.6,104.5);
 const {active}=detectSnDZones(cs);const z=active.find(x=>x.type==='demand');assert.ok(z,'demand zone');
 assert.equal(z.legOut,27);assert.equal(firstRetest(cs,z),30);
 const sigs=detectSupplyDemand(cs,{symbol:'X',tf:'1h'});const s=sigs.find(x=>x.side===1);
 assert.ok(s);assert.equal(s.bar,30);assert.ok(s.bar>z.legOut,'not on base candles');assert.equal(s.reason.zoneTime,cs[z.left].time);
 // Close below the zone before any retest → mitigated → no signal and not drawn by the indicator.
 const broken=cs.slice(0,29).concat([{time:29*3600,open:108,high:108.2,low:101,close:101.5,volume:1}]);
 assert.ok(!detectSnDZones(broken).active.some(x=>x.type==='demand'&&x.left===z.left));
 assert.ok(!detectSupplyDemand(broken,{symbol:'X',tf:'1h'}).some(x=>x.reason.zoneTime===cs[z.left].time));
});

test('seeding still has no look-ahead with the unified S&D detector',()=>{
 const ALL={methods:{'smc-sweep':false,'supply-demand':true,'breakout-retest':false,'trend-rsi-div':false,'fibo-pattern':false}};
 const cs=walk(320,3700,42);cs[cs.length-1].isOpen=true;
 const out=seedRecentSignals(cs,ALL,{symbol:'X',tf:'1h'});
 const closed=closedCandles(cs);
 for(const s of out){
  assert.ok(s.detectedBar>=s.bar);
  // Reproduced from candles up to its own bar only.
  const again=detectSupplyDemand(closed.slice(0,s.detectedBar+1),{symbol:'X',tf:'1h',rr:2}).find(x=>x.time===s.time);
  assert.ok(again,'reproducible without future candles');assert.equal(again.entry,s.entry);
 }
});

test('S&D options come from the indicator instance on the chart (defaults otherwise)',()=>{
 assert.deepEqual(normalizeSnDOptions(sndOptionsFromIndicators([])),SND_DEFAULTS);
 const o=sndOptionsFromIndicators([{instanceId:'a',indicatorId:'supply-demand',inputs:{maxBase:2,legAtr:1.5,continuation:false},hidden:false}]);
 assert.equal(o.maxBase,2);assert.equal(o.legAtr,1.5);assert.equal(o.continuation,false);assert.equal(o.maxZones,6);
});

// ---- viewport culling
function fakeRoot(w=360){const attrs={};return {innerHTML:'',dataset:{},setAttribute(k,v){attrs[k]=v},parentElement:{clientWidth:w,clientHeight:500},attrs}}
const fakeChart=(candles,shift=0)=>({candles,logicalToCoordinate:i=>i*4+shift,priceToCoordinate:p=>500-(p-3600)});
const textXs=html=>[...html.matchAll(/<text x="(-?[\d.]+)"/g)].map(m=>Number(m[1]));
test('signal texts follow the box (boxStartX + 6) and are culled with it off-screen; nothing over the price scale',()=>{
 const cs=walk(120);const sig={id:'s',method:'supply-demand',side:1,time:cs[50].time,outcomeTime:cs[60].time,status:'Hit SL',entry:3700,sl:3690,tp:3720,reason:{zoneTop:3702,zoneBottom:3695,pattern:'DBR',zoneTime:cs[44].time}};
 const opts={scaleWidth:()=>60}; // plot area = 300 px
 // Visible: Entry/TP/SL/method texts at boxStartX+6.
 let root=fakeRoot();let ov=new SignalOverlay(fakeChart(cs),root,opts);ov.setSignal(sig);
 const bs=50*4;assert.match(root.innerHTML,/Hit SL/);
 assert.ok(textXs(root.innerHTML).filter(x=>x===bs+6).length>=4,'Entry, TP, SL, method label bound to box');
 assert.match(root.innerHTML,/clip-path="url\(#signalPlotClip\)"/);assert.match(root.innerHTML,/<rect x="0" y="0" width="300"/);
 // Panned so the box is partly off the left edge: texts move with the box (negative x), never clamped to the edge.
 root=fakeRoot();ov=new SignalOverlay(fakeChart(cs,-220),root,opts);ov.setSignal(sig);
 assert.ok(textXs(root.innerHTML).includes(bs-220+6),'text x = boxStartX + 6 even when < 0');
 assert.ok(!textXs(root.innerHTML).some(x=>x===4),'no left-edge clamp');
 // Box fully left of the plot (boxEndX < 0): box AND texts skipped.
 root=fakeRoot();ov=new SignalOverlay(fakeChart(cs,-260),root,opts);ov.setSignal(sig);
 assert.equal(root.innerHTML,'','nothing drawn');assert.ok(Number(root.dataset.culled)>=1);
 // Box fully right of the plot area (boxStartX > plotAreaWidth, i.e. under the price scale): skipped.
 root=fakeRoot();ov=new SignalOverlay(fakeChart(cs,110),root,opts);ov.setSignal(sig); // boxStartX = 310 > 300
 assert.doesNotMatch(root.innerHTML,/Entry|TP |SL /);
});
test('renderer has no left-edge clamp on label X',async()=>{
 const src=await readFile(new URL('../src/signal-overlay.js',import.meta.url),'utf8');
 assert.doesNotMatch(src,/Math\.max\(x1,0\)|Math\.max\(0,x1\)|Math\.max\(bx,0\)/);
});
