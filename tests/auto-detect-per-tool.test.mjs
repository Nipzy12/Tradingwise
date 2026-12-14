// Per-tool Auto-Detect separation: menu contents, render scoping, clean defaults,
// v1->v2 migration, Crab, fan/trendline breakout alerts, palette tools.
import test from 'node:test';
import assert from 'node:assert/strict';
import {AUTO_TOOL_SCOPES,scopeIdForType,scopeForType,defaultToolToggles,eventInScope,categoriesForScopes} from '../src/auto-tool-scopes.js';
import {normalizeAutoFiboSettings,createCrossAlert,timeZoneBars,TIME_ZONE_COUNTS_34} from '../src/auto-fibo.js';
import {autoDetectSubmenuHtml} from '../src/auto-fibo-panel.js';
import {AutoFiboOverlay} from '../src/auto-fibo-overlay.js';
import {detectPatterns,patternTrackPatch,HARMONIC_RULES} from '../src/auto-pattern.js';
import {paletteGroups,LABELS} from '../src/drawing-palette-model.js';
import {TOOL_CATALOG} from '../src/drawing-model.js';

const togglesOf=html=>[...html.matchAll(/data-af-toggle="tool:([^"]+)"/g)].map(m=>m[1]);
const s0=()=>normalizeAutoFiboSettings({});

test('palette: distinct fib + pattern/trend tools with spec labels',()=>{
 const fib=paletteGroups('fib').flatMap(g=>g.items);
 for(const id of ['fibo','fibExtension','fibFan','fibTime'])assert.ok(fib.includes(id),id);
 assert.equal(LABELS.fibo,'Fib Retracement');assert.equal(LABELS.fibExtension,'Trend-Based Fib Extension');
 assert.equal(LABELS.fibFan,'Fib Fan');assert.equal(LABELS.fibTime,'Fib Time Zone');
 const motif=paletteGroups('patterns').flatMap(g=>g.items);
 for(const id of ['xabcd','chartWedge','liquidityPattern','fvgZone'])assert.ok(motif.includes(id),id);
 assert.equal(LABELS.xabcd,'Pola Harmonik XABCD');assert.equal(LABELS.chartWedge,'Pola Chart & Wedge');
 assert.equal(LABELS.liquidityPattern,'Pola Likuiditas & Quasimodo');assert.equal(LABELS.fvgZone,'Zona FVG / Imbalance');
 const trend=paletteGroups('trend').flatMap(g=>g.items);
 assert.ok(trend.includes('trend')&&trend.includes('channel'));
 assert.equal(LABELS.trend,'Trendline');assert.equal(LABELS.channel,'Parallel Channel');
 for(const id of ['chartWedge','liquidityPattern'])assert.ok(TOOL_CATALOG[id].points>=4,id+' manual tool');
});

test('menu contents: exact scoped toggle set per tool, no cross-tool toggles',()=>{
 const expect={
  fibo:['fibRetracement:ote','fibRetracement:equilibrium','fibRetracement:setup','fibRetracement:breakout','fibRetracement:htf','fibRetracement:confluence','fibRetracement:alert'],
  fibExtension:['fibExtension:ext100','fibExtension:ext1272','fibExtension:ext1618','fibExtension:ext2618','fibExtension:confluence'],
  fibFan:['fibFan:fan382','fibFan:fan50','fibFan:fan618','fibFan:fanAlert'],
  fibTime:['fibTime:series13','fibTime:series34','fibTime:reversalHighlight'],
  xabcd:['harmonic:gartley','harmonic:bat','harmonic:butterfly','harmonic:crab','harmonic:score'],
  chartWedge:['chartWedge:classic','chartWedge:compression','chartWedge:candlestick','chartWedge:score'],
  liquidityPattern:['liquidity:quasimodo','liquidity:turtleSoup','liquidity:threeDrives','liquidity:score'],
  fvgZone:['fvg:fvg','fvg:inverseFvg','fvg:openingGap','fvg:score'],
  trend:['trendline:snap','trendline:breakoutAlert','trendline:score'],
  channel:['channel:snap','channel:breakoutAlert','channel:score'],
 };
 for(const [type,want] of Object.entries(expect)){
  const html=autoDetectSubmenuHtml({type,on:true,settings:s0()});
  assert.deepEqual(togglesOf(html),want,type);
 }
 // aliases share their family scope; unscoped tools get no function toggles
 assert.equal(scopeIdForType('cypher'),'harmonic');assert.equal(scopeIdForType('headShoulders'),'chartWedge');
 assert.equal(scopeIdForType('threeDrives'),'liquidity');assert.equal(scopeIdForType('fibTrendTime'),'fibTime');
 assert.deepEqual(togglesOf(autoDetectSubmenuHtml({type:'elliottImpulse',on:true,settings:s0()})),[]);
 assert.deepEqual(togglesOf(autoDetectSubmenuHtml({type:'fibArc',on:true,settings:s0()})),[]);
 // pattern scopes carry direction filter + close-lock; fib scopes do not
 assert.match(autoDetectSubmenuHtml({type:'chartWedge',on:true,settings:s0()}),/Filter Arah/);
 assert.doesNotMatch(autoDetectSubmenuHtml({type:'fibFan',on:true,settings:s0()}),/Filter Arah/);
});

test('clean defaults: core function only per tool',()=>{
 const on=id=>Object.entries(defaultToolToggles(id)).filter(([,v])=>v).map(([k])=>k);
 assert.deepEqual(on('fibRetracement'),['ote']);
 assert.deepEqual(on('fibExtension'),['ext100','ext1618']);
 assert.deepEqual(on('fibFan'),['fan382','fan50','fan618']);
 assert.deepEqual(on('fibTime'),['series13']);
 assert.deepEqual(on('harmonic'),['gartley','bat','butterfly','crab']);
 assert.deepEqual(on('chartWedge'),['classic']);
 assert.deepEqual(on('liquidity'),['quasimodo']);
 assert.deepEqual(on('fvg'),['fvg']);
 assert.deepEqual(on('trendline'),['snap']);
 assert.deepEqual(on('channel'),['snap']);
 const s=s0();
 for(const id of Object.keys(AUTO_TOOL_SCOPES))assert.deepEqual(s.tools[id],defaultToolToggles(id),id);
});

test('migration: untouched v1 -> clean defaults; customized v1 maps to owning scopes',()=>{
 const untouched=normalizeAutoFiboSettings({features:{ote:true,equilibrium:true,setup:false,breakout:false,trendExt:false,htf:false,fan:false,timeZone:false,confluence:false,alert:false},
  pattern:{direction:'all',closeLock:true,categories:{candlestick:true,classic:true,harmonic:false,liquidity:false,gap:true,compression:false,trendline:false,score:true}}});
 assert.equal(untouched.tools.fibRetracement.equilibrium,false,'no spiderweb from untouched v1');
 assert.equal(untouched.tools.chartWedge.candlestick,false);
 const custom=normalizeAutoFiboSettings({features:{ote:true,equilibrium:false,setup:true,breakout:false,trendExt:true,htf:false,fan:true,timeZone:true,confluence:false,alert:true},
  pattern:{direction:'bullish',closeLock:false,categories:{candlestick:false,classic:true,harmonic:true,liquidity:false,gap:false,compression:true,trendline:true,score:false}}});
 assert.equal(custom.tools.fibRetracement.setup,true);assert.equal(custom.tools.fibRetracement.alert,true);
 assert.equal(custom.tools.fibExtension.ext2618,true);assert.equal(custom.tools.fibFan.fan618,true);
 assert.equal(custom.tools.fibTime.series13,true);
 assert.equal(custom.tools.harmonic.crab,true);assert.equal(custom.tools.chartWedge.compression,true);
 assert.equal(custom.tools.chartWedge.candlestick,false);assert.equal(custom.tools.trendline.snap,true);
 assert.equal(custom.pattern.direction,'bullish');assert.equal(custom.pattern.closeLock,false);
 assert.equal(custom.version,2);
});

// Fib overlay render scoping with a fake chart.
const bull={a:{index:10,price:100},b:{index:20,price:200},direction:'bullish',range:100};
function fakeFib(){
 const root={parentElement:{clientWidth:600,clientHeight:400},dataset:{},innerHTML:'',setAttribute(){}};
 const chart={candles:Array.from({length:80},(_,i)=>({time:i,open:1,high:2,low:0,close:1})),
  logicalToCoordinate:i=>i*5,priceToCoordinate:p=>400-p};
 return {root,ov:new AutoFiboOverlay(chart,root,{format:v=>String(Math.round(v)),scaleWidth:()=>60})};
}
const fibData=scopes=>({structures:[bull],abc:{a:{index:0,price:100},b:{index:10,price:200},c:{index:16,price:150},direction:'bullish'},
 settings:s0(),scopes,zones:[],fvgs:[],htf:null,lastClose:190});
test('render scoping: retracement never emits fan/timezone/extension; fan never emits OTE',()=>{
 const allOn=id=>Object.fromEntries(Object.keys(defaultToolToggles(id)).map(k=>[k,true]));
 const r=fakeFib();r.ov.setData(fibData({fibRetracement:allOn('fibRetracement')}));
 assert.match(r.root.innerHTML,/data-af-scope="fibRetracement"/);
 assert.doesNotMatch(r.root.innerHTML,/data-af-scope="fibFan"|data-af-scope="fibTime"|data-af-scope="fibExtension"/);
 assert.doesNotMatch(r.root.innerHTML,/Fan 0|Trend Ext|Zona Waktu/);
 const f=fakeFib();f.ov.setData(fibData({fibFan:allOn('fibFan')}));
 assert.match(f.root.innerHTML,/Fan 0\.382/);
 assert.doesNotMatch(f.root.innerHTML,/Golden Pocket|Premium|>0\.618</);
 const t=fakeFib();t.ov.setData(fibData({fibTime:allOn('fibTime')}));
 assert.match(t.root.innerHTML,/Zona Waktu 13/);
 assert.doesNotMatch(t.root.innerHTML,/Golden Pocket|Fan/);
 const e=fakeFib();e.ov.setData(fibData({fibExtension:allOn('fibExtension')}));
 assert.match(e.root.innerHTML,/Trend Ext 2\.618/);
 assert.doesNotMatch(e.root.innerHTML,/Golden Pocket/);
 // coexistence: two scopes render side by side, each only its own geometry
 const both=fakeFib();both.ov.setData(fibData({fibRetracement:defaultToolToggles('fibRetracement'),fibFan:defaultToolToggles('fibFan')}));
 assert.match(both.root.innerHTML,/Golden Pocket/);assert.match(both.root.innerHTML,/Fan 0\.5/);
 assert.doesNotMatch(both.root.innerHTML,/data-af-scope="fibTime"/);
});

test('event scoping: harmonic event only in harmonic scope; kind toggles gate kinds',()=>{
 const gartley={category:'harmonic',kind:'gartley',direction:'bullish'};
 assert.equal(eventInScope(gartley,'harmonic',defaultToolToggles('harmonic')),true);
 assert.equal(eventInScope(gartley,'chartWedge',defaultToolToggles('chartWedge')),false);
 assert.equal(eventInScope({...gartley,kind:'crab'},'harmonic',{...defaultToolToggles('harmonic'),crab:false}),false);
 const dt={category:'classic',kind:'doubleTop',direction:'bearish'};
 assert.equal(eventInScope(dt,'chartWedge',defaultToolToggles('chartWedge')),true);
 assert.equal(eventInScope({category:'candlestick',kind:'pinBarBullish',direction:'bullish'},'chartWedge',defaultToolToggles('chartWedge')),false,'candlestick off by default');
 const cats=categoriesForScopes(['harmonic'],s0().tools);
 assert.equal(cats.harmonic,true);assert.equal(cats.classic,false);assert.equal(cats.gap,false);
});

function path(pts,wick=.4){
 const out=[];const end=pts.at(-1)[0];
 for(let i=0;i<=end;i++){
  let price=pts.at(-1)[1];
  for(let k=0;k+1<pts.length;k++){const[x0,y0]=pts[k],[x1,y1]=pts[k+1];if(i>=x0&&i<=x1){price=y0+(y1-y0)*(i-x0)/(x1-x0);break}}
  out.push({time:1700000000+i*3600,open:price,high:price+wick,low:price-wick,close:price,volume:10});
 }
 return out;
}
test('Crab: D at 1.618 XA detected as crab with PRZ; near-miss D rejected',()=>{
 assert.deepEqual(HARMONIC_RULES.crab.d,[1.618,1.618]);
 // X=100 A=200 (XA=100), B=150 (0.5), C=180, D=200-161.8=38.2 bullish crab
 const crab=path([[0,140],[8,100],[18,200],[26,150],[34,180],[44,38.2],[52,60]]);
 const ev=detectPatterns(crab,{settings:{direction:'all',closeLock:true,categories:{candlestick:false,classic:false,harmonic:true,liquidity:false,gap:false,compression:false,trendline:false,score:false}},history:3});
 assert.ok(ev.some(e=>e.kind==='crab'&&e.zones.length),JSON.stringify(ev.map(e=>e.kind)));
 const miss=path([[0,140],[8,100],[18,200],[26,150],[34,180],[44,90],[52,110]]);
 const ev2=detectPatterns(miss,{settings:{direction:'all',closeLock:true,categories:{candlestick:false,classic:false,harmonic:true,liquidity:false,gap:false,compression:false,trendline:false,score:false}},history:3});
 assert.ok(!ev2.some(e=>e.kind==='crab'));
});

test('cross alert: fires once per cross, re-arms inside band (fan/trendline)',()=>{
 const a=createCrossAlert();
 assert.equal(a.update(90,100,100),false); // below
 assert.equal(a.update(110,100,100),true); // cross up
 assert.equal(a.update(115,100,100),false); // still above
 assert.equal(a.update(100.5,100,100),false); // back inside band -> re-arm
 assert.equal(a.update(90,100,100),false); // exit below from inside: no fire
 assert.equal(a.update(110,100,100),true); // cross again
});

test('time zone series 1-34 + patternTrackPatch snaps trendline/fvg anchors',()=>{
 assert.deepEqual(timeZoneBars(bull,TIME_ZONE_COUNTS_34).map(x=>x.count),[1,2,3,5,8,13,21,34]);
 const cs=path([[0,120],[8,100],[16,115],[24,101],[32,116],[40,102],[48,118],[56,110]]);
 const r=patternTrackPatch('trendline',cs,{tools:s0().tools});
 assert.ok(r?.patch?.a&&r?.patch?.b,'trendline snap patch');
 const gap=path([[0,100],[10,100],[12,112],[30,112]]);
 const g=patternTrackPatch('fvg',gap,{tools:{fvg:{fvg:true,inverseFvg:true,openingGap:true,score:false}}});
 assert.ok(g?.patch?.a&&g?.patch?.b,'fvg snap patch');
});
