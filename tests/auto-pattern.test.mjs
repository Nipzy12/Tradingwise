// Auto-Pattern Stage 2: detection fixtures per pattern type (must detect + near-miss),
// direction filter, anti-repaint/confirmedAt, quality score, overlay culling, flyout.
import test from 'node:test';
import assert from 'node:assert/strict';
import {detectPatterns,confirmedPatternEvents,normalizePatternSettings,PATTERN_DEFAULTS,patternQuality} from '../src/auto-pattern.js';
import {AutoPatternOverlay} from '../src/auto-pattern-overlay.js';
import {autoDetectSubmenuHtml} from '../src/auto-fibo-panel.js';
import {normalizeAutoFiboSettings} from '../src/auto-fibo.js';

const T0=1700000000;
// Candles along a pivot path [[index,price],...], wick extremes at vertices.
function path(pts,{wick=.4,volume=100}={}){
 const end=pts.at(-1)[0],out=[];
 for(let i=0;i<=end;i++){
  let price=pts.at(-1)[1];
  for(let k=0;k+1<pts.length;k++){const [x0,y0]=pts[k],[x1,y1]=pts[k+1];
   if(i>=x0&&i<=x1){price=y0+(y1-y0)*(i-x0)/(x1-x0);break}}
  out.push({time:T0+i*3600,open:price,high:price+wick,low:price-wick,close:price,volume});
 }
 return out;
}
const only=cat=>({direction:'all',closeLock:true,categories:Object.fromEntries(
 ['candlestick','classic','harmonic','liquidity','gap','compression','trendline','score'].map(c=>[c,c===cat]))});
const kinds=(cs,cat,opts={})=>detectPatterns(cs,{settings:only(cat),history:3,...opts}).map(e=>e.kind);
const has=(cs,cat,kind,opts)=>kinds(cs,cat,opts).includes(kind);

test('candlestick: engulfing, pin bar, morning star, inside bar + near-miss',()=>{
 const flat=Array.from({length:30},(_,i)=>({time:T0+i*3600,open:100,high:100.5,low:99.5,close:100,volume:100}));
 const cs=[...flat,
  {time:T0+30*3600,open:102,high:102.4,low:99.6,close:100,volume:120},   // bearish
  {time:T0+31*3600,open:99.8,high:103,low:99.5,close:102.6,volume:200},  // bullish engulfing
  {time:T0+32*3600,open:102.6,high:103,low:98,close:102.9,volume:150},   // pin bar/hammer
  {time:T0+33*3600,open:102.9,high:103.1,low:102.2,close:102.5,volume:90},// inside bar
  {time:T0+34*3600,open:102.5,high:102.7,low:99,close:99.4,volume:180},  // big bearish
  {time:T0+35*3600,open:99.4,high:99.8,low:99.1,close:99.6,volume:80},   // star body
  {time:T0+36*3600,open:99.6,high:102.4,low:99.4,close:102,volume:210},  // morning star close
 ];
 const ev=detectPatterns(cs,{settings:only('candlestick'),history:3});
 const ks=ev.map(e=>e.kind);
 for(const k of ['bullishEngulfing','pinBarBullish','insideBar','morningStar'])assert.ok(ks.includes(k),k+' in '+ks);
 const eng=ev.find(e=>e.kind==='bullishEngulfing');
 assert.equal(eng.direction,'bullish');assert.equal(eng.confirmedAt,31);assert.ok(eng.markers.length);
 assert.ok(eng.quality>0&&eng.quality<=100);
 // Near-miss: bullish candle that does not engulf the prior body.
 const miss=[...flat,
  {time:T0+30*3600,open:102,high:102.4,low:99.6,close:100,volume:100},
  {time:T0+31*3600,open:100.2,high:101.5,low:100,close:101.2,volume:100}];
 assert.ok(!has(miss,'candlestick','bullishEngulfing'));
});

test('classic: double top/bottom, head & shoulders, triangle, flag + near-miss',()=>{
 const dt=path([[0,100],[8,120],[16,108],[24,120.5],[32,104],[40,110]]);
 assert.ok(has(dt,'classic','doubleTop'),kinds(dt,'classic'));
 const ev=detectPatterns(dt,{settings:only('classic'),history:3}).find(e=>e.kind==='doubleTop');
 assert.equal(ev.direction,'bearish');assert.ok(Math.abs(ev.neckline-107.6)<.01);assert.ok(ev.target<ev.neckline);
 const miss=path([[0,100],[8,120],[16,108],[24,112],[32,104],[40,110]]);
 assert.ok(!has(miss,'classic','doubleTop'),'unequal highs are not a double top');
 const db=path([[0,120],[8,100],[16,112],[24,99.5],[32,116],[40,110]]);
 assert.ok(has(db,'classic','doubleBottom'),kinds(db,'classic'));
 const hs=path([[0,106],[6,98],[14,112],[22,104],[30,122],[38,104.5],[46,113],[54,99]]);
 assert.ok(has(hs,'classic','headShoulders'),kinds(hs,'classic'));
 const tri=path([[0,100],[8,120],[16,108],[24,120.3],[32,113],[40,120.1],[48,116]]);
 assert.ok(has(tri,'classic','triangleAscending'),kinds(tri,'classic'));
 const flag=path([[0,104],[5,100],[11,130],[17,124],[23,128],[29,123],[35,127],[41,138]]);
 assert.ok(has(flag,'classic','bullFlag'),kinds(flag,'classic'));
});

test('harmonic: gartley, bat, butterfly ratio bands + PRZ, near-miss rejected',()=>{
 const gartley=path([[0,112],[8,100],[16,140],[24,115.3],[32,130.6],[40,108.6],[48,122]]);
 const ev=detectPatterns(gartley,{settings:only('harmonic'),history:3});
 assert.ok(ev.some(e=>e.kind==='gartley'),ev.map(e=>e.kind));
 const g=ev.find(e=>e.kind==='gartley');
 assert.equal(g.direction,'bullish');assert.ok(g.zone&&g.zone.top>g.zone.bottom);assert.ok(g.zones.length);
 const bat=path([[0,112],[8,100],[16,140],[24,120],[32,132.4],[40,104.6],[48,118]]);
 assert.ok(has(bat,'harmonic','bat'),kinds(bat,'harmonic'));
 const fly=path([[0,112],[8,100],[16,140],[24,108.6],[32,128],[40,89.1],[48,104]]);
 assert.ok(has(fly,'harmonic','butterfly'),kinds(fly,'harmonic'));
 const miss=path([[0,112],[8,100],[16,140],[24,115.3],[32,130.6],[40,116],[48,126]]); // D only .6 retrace
 assert.equal(kinds(miss,'harmonic').length,0,'D outside every band: '+kinds(miss,'harmonic'));
});

test('liquidity: quasimodo, three drives, turtle soup sweep',()=>{
 const qm=path([[0,100],[8,120],[16,108],[24,124],[32,104],[40,108.4],[48,96]]);
 const ev=detectPatterns(qm,{settings:only('liquidity'),history:3});
 assert.ok(ev.some(e=>e.kind==='quasimodoBearish'),ev.map(e=>e.kind));
 assert.ok(Math.abs(ev.find(e=>e.kind==='quasimodoBearish').neckline-107.6)<.01);
 const td=path([[0,108],[8,100],[16,120],[24,112],[32,128],[40,118],[48,136],[56,120]]);
 assert.ok(has(td,'liquidity','threeDrives'),kinds(td,'liquidity'));
 const ts=path([[0,100],[8,120],[16,110],[24,116],[32,108]]);
 ts[20]={...ts[20],open:114,high:121,low:113.5,close:115}; // wick sweep above 120.4, close back inside
 assert.ok(has(ts,'liquidity','turtleSoupBearish'),kinds(ts,'liquidity'));
});

test('gap: fresh FVG kept, filled removed, closed-through becomes inverse FVG, opening gap',()=>{
 const base=Array.from({length:25},(_,i)=>({time:T0+i*3600,open:100,high:100.4,low:99.6,close:100,volume:100}));
 const jump=[...base,
  {time:T0+25*3600,open:100,high:104,low:99.8,close:103.8,volume:200},
  {time:T0+26*3600,open:103.8,high:104.6,low:103.2,close:104.2,volume:150},
  {time:T0+27*3600,open:104.2,high:105,low:103.6,close:104.8,volume:120}];
 assert.ok(has(jump,'gap','fvgBullish'),kinds(jump,'gap'));
 const filled=[...jump,{time:T0+28*3600,open:104.8,high:105,low:100.2,close:101,volume:160}];
 assert.ok(!has(filled,'gap','fvgBullish'),'fully filled FVG removed');
 const inverse=[...jump,{time:T0+28*3600,open:104.8,high:105,low:99,close:99.4,volume:220},
  {time:T0+29*3600,open:99.4,high:100.1,low:98.8,close:99.8,volume:140}];
 assert.ok(has(inverse,'gap','inverseFvgBearish'),kinds(inverse,'gap'));
 assert.ok(!has(inverse,'gap','fvgBullish'));
 const og=[...base,{time:T0+25*3600,open:102,high:102.8,low:101.6,close:102.5,volume:180},
  {time:T0+26*3600,open:102.5,high:103.2,low:102,close:103,volume:120}];
 assert.ok(has(og,'gap','openingGapBullish'),kinds(og,'gap'));
});

test('compression: rising wedge, pennant, rectangle',()=>{
 const wedge=path([[0,104],[8,120],[16,108],[24,124],[32,116],[40,127],[48,122],[56,112]]);
 assert.ok(has(wedge,'compression','risingWedge'),kinds(wedge,'compression'));
 const pennant=path([[0,104],[5,100],[11,132],[17,124],[23,130],[29,126],[35,129],[39,126.5],[45,138]]);
 assert.ok(has(pennant,'compression','pennantBullish'),kinds(pennant,'compression'));
 const rect=path([[0,110],[8,120],[16,108],[24,120.2],[32,108.2],[40,119.9],[48,110]]);
 assert.ok(has(rect,'compression','rectangle'),kinds(rect,'compression'));
});

test('trendline: >=3 touches support + parallel channel',()=>{
 const cs=path([[0,112],[8,100],[16,118],[24,104],[32,122],[40,108],[48,120]]);
 const ev=detectPatterns(cs,{settings:only('trendline'),history:3});
 assert.ok(ev.some(e=>e.kind==='trendlineSupport'),ev.map(e=>e.kind+':'+e.label));
 const tl=ev.find(e=>e.kind==='trendlineSupport');
 assert.ok(tl.points.length>=3);assert.ok(tl.lines.length>=2,'channel line present');
});

test('direction filter, caps, anti-repaint confirmedAt, no look-ahead',()=>{
 const dt=path([[0,100],[8,120],[16,108],[24,120.5],[32,104],[40,110]]);
 const bearOnly=detectPatterns(dt,{settings:{...only('classic'),direction:'bearish'},history:3});
 assert.ok(bearOnly.length&&bearOnly.every(e=>e.direction!=='bullish'));
 const bullOnly=detectPatterns(dt,{settings:{...only('classic'),direction:'bullish'},history:3});
 assert.ok(!bullOnly.some(e=>e.kind==='doubleTop'));
 // Every event knowable by the last bar; prefix detection is a subset of full (same ids).
 const full=detectPatterns(dt,{settings:only('classic'),history:3});
 for(const e of full)assert.ok(e.confirmedAt<=dt.length-1,e.kind+' confirmedAt');
 const prefix=detectPatterns(dt.slice(0,36),{settings:only('classic'),history:3});
 for(const e of prefix){
  assert.ok(e.confirmedAt<36);
  assert.ok(full.some(f=>f.id===e.id),e.id+' stable when later bars arrive');
 }
 // Cap: history 1 keeps at most 1 structural pattern per category.
 const capped=detectPatterns(dt,{settings:{direction:'all',closeLock:true,categories:{classic:true,compression:true}},history:1});
 assert.ok(capped.filter(e=>e.category==='classic').length<=1);
});

test('settings defaults: close-lock ON, sensible categories, persisted via fibo store',()=>{
 assert.equal(PATTERN_DEFAULTS.closeLock,true);
 assert.equal(normalizePatternSettings({}).direction,'all');
 assert.equal(normalizePatternSettings({closeLock:false}).closeLock,false);
 assert.equal(normalizePatternSettings({direction:'bogus'}).direction,'all');
 const s=normalizeAutoFiboSettings({pattern:{direction:'bullish',categories:{harmonic:true}}});
 assert.equal(s.pattern.direction,'bullish');
 assert.equal(s.tools.harmonic.gartley,true,'v1 category migrated to harmonic scope');
 assert.equal(s.tools.chartWedge.candlestick,false,'clean default: classic only');
 assert.equal(s.pattern.closeLock,true);
});

test('quality score: volume present beats absent, bounded 0-100',()=>{
 const mk=vol=>Array.from({length:40},(_,i)=>({time:T0+i*3600,open:100,high:101,low:99,close:100.5,volume:vol}));
 const withVol=mk(100);withVol[39]={...withVol[39],low:97,volume:300};
 const noVol=mk(undefined);noVol[39]={...noVol[39],low:97,volume:undefined};
 const a=patternQuality(withVol,{endIndex:39,direction:'bullish',size:4});
 const b=patternQuality(noVol,{endIndex:39,direction:'bullish',size:4});
 assert.ok(a>b,a+' > '+b);assert.ok(a<=100&&b>=0);
});

test('confirmedPatternEvents: Stage-3 surface (direction, zone, time)',()=>{
 const dt=path([[0,100],[8,120],[16,108],[24,120.5],[32,104],[40,110]]);
 const ev=confirmedPatternEvents(dt,{settings:only('classic'),history:3});
 assert.ok(ev.length);
 for(const e of ev){
  assert.ok(['bullish','bearish'].includes(e.direction));
  assert.ok(e.zone&&e.zone.top>=e.zone.bottom);
  assert.ok(Number.isFinite(e.time)&&Number.isFinite(e.confirmedAt));
 }
});

test('flyout: harmonic drawing shows filter, close-lock ON, scoped toggles only, no provider names',()=>{
 const html=autoDetectSubmenuHtml({type:'xabcd',on:true,settings:normalizeAutoFiboSettings({})});
 assert.match(html,/Filter Arah/);assert.match(html,/Semua/);
 assert.match(html,/Kunci Close Candle/);
 assert.equal((html.match(/data-af-toggle="tool:harmonic:/g)||[]).length,5,'gartley/bat/butterfly/crab/score');
 assert.match(html,/data-af-toggle="pattern:closeLock" checked/);
 assert.doesNotMatch(html,/Quasimodo|Golden Pocket|Binance|Biquote|Deriv/i);
 const fib=autoDetectSubmenuHtml({type:'fibo',on:false,settings:normalizeAutoFiboSettings({})});
 assert.equal((fib.match(/data-af-toggle="tool:fibRetracement:/g)||[]).length,7,'retracement scoped toggles');
});
test('overlay culling + presets: off-left draws nothing, zona hides polylines, score label',()=>{
 const fake=offset=>{
  const root={parentElement:{clientWidth:400,clientHeight:300},dataset:{},innerHTML:'',setAttribute(){}};
  const chart={candles:Array.from({length:80},(_,i)=>({time:i,open:1,high:2,low:0,close:1})),
   logicalToCoordinate:i=>offset+i*5,priceToCoordinate:p=>300-p};
  return {root,ov:new AutoPatternOverlay(chart,root,{format:v=>String(Math.round(v)),scaleWidth:()=>60})};
 };
 const ev={scope:'chartWedge',showScore:true,category:'classic',kind:'doubleTop',label:'Double Top',direction:'bearish',startIndex:8,endIndex:24,
  points:[{index:8,price:120},{index:16,price:108},{index:24,price:120}],lines:[],zones:[],markers:[],
  neckline:108,target:96,quality:85};
 const off=fake(-1000);off.ov.setData({events:[ev],preset:'ringkas'});
 assert.equal(off.root.innerHTML,'');assert.ok(Number(off.root.dataset.culled)>0);
 const on=fake(0);on.ov.setData({events:[ev],preset:'ringkas'});
 assert.match(on.root.innerHTML,/Double Top ★ 85%/);
 assert.match(on.root.innerHTML,/polyline/);
 assert.match(on.root.innerHTML,/Target 96/);
 const zona=fake(0);zona.ov.setData({events:[ev],preset:'zona'});
 assert.doesNotMatch(zona.root.innerHTML,/polyline/);
 const noScore=fake(0);noScore.ov.setData({events:[{...ev,showScore:false}],preset:'ringkas'});
 assert.doesNotMatch(noScore.root.innerHTML,/★|Target/);
});
