// Stage 3: Signal method 'Fibo + Pattern Confluence' — pattern reversal/likuiditas terkonfirmasi
// di Golden Pocket 0.618–0.786 struktur swing searah. Fixtures: impuls 100→200 (pocket ≈121.2–138.1)
// lalu pin bar di dalam pocket; cermin bearish 200→100.
import test from 'node:test';
import assert from 'node:assert/strict';
import {detectFiboPattern,SIGNAL_METHODS,METHOD_IDS,normalizeSignalSettings,confluenceMerge,runSignalEngine,microBacktest,FIBO_PATTERN_KINDS} from '../src/signal-engine.js';
import {seedRecentSignals,seedKey,pickOverlaySignal} from '../src/signal-seed.js';
import {SignalOverlay} from '../src/signal-overlay.js';
import {signalPaneHtml} from '../src/signal-panel.js';

const T0=1700000000;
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
const candle=(i,open,high,low,close)=>({time:T0+i*3600,open,high,low,close,volume:200});
// Long: impuls 99.6→200.4, koreksi ke pocket, pin bar low 128 close 133.5 di bar 37.
const longCs=()=>[...path([[0,110],[8,100],[24,200],[36,132]]),candle(37,133,134,128,133.5)];
const ONLY={methods:{'smc-sweep':false,'supply-demand':false,'breakout-retest':false,'trend-rsi-div':false,'fibo-pattern':true},rr:'1:2',confluence:'any'};
const ctx={symbol:'X',tf:'1h'};

test('panel lists 5 methods incl. Fibo + Pattern Confluence, default ON like the others',()=>{
 assert.equal(SIGNAL_METHODS.length,5);
 assert.ok(METHOD_IDS.includes('fibo-pattern'));
 assert.equal(normalizeSignalSettings({}).methods['fibo-pattern'],true);
 const signals={settings:()=>normalizeSignalSettings({}),methods:Object.fromEntries(SIGNAL_METHODS.map(m=>[m.id,m]))};
 const html=signalPaneHtml({signals,candleCount:300});
 assert.equal((html.match(/data-sig-method=/g)||[]).length,5);
 assert.match(html,/Fibo \+ Pattern Confluence/);
 assert.match(html,/Golden Pocket 0\.618–0\.786/);
});

test('pin bar inside Golden Pocket of up-leg → Long, entry=confirmation close, SL beyond 1.0, TP from RR',()=>{
 const [s]=detectFiboPattern(longCs(),{...ctx,rr:2});
 assert.ok(s,'signal produced');
 assert.equal(s.method,'fibo-pattern');assert.equal(s.side,1);assert.equal(s.bar,37);
 assert.equal(s.entry,133.5);
 assert.ok(Math.abs(s.sl-94.56)<.01,'SL ratio 1.05: '+s.sl);
 assert.ok(Math.abs(s.tp-(133.5+2*(133.5-94.56)))<.01,'TP RR 1:2: '+s.tp);
 assert.ok(Math.abs(s.invalid-99.6)<.01,'invalid = swing origin 1.0');
 assert.equal(s.reason.pattern,'Pin Bar / Hammer');
 assert.ok(s.reason.zoneBottom<128&&128<s.reason.zoneTop,'pattern low inside pocket');
 assert.ok(Math.abs(s.reason.zoneTop-138.11)<.05&&Math.abs(s.reason.zoneBottom-121.17)<.05);
 // RR setting dihormati
 const [s15]=detectFiboPattern(longCs(),{...ctx,rr:1.5});
 assert.ok(Math.abs(s15.tp-(133.5+1.5*(133.5-94.56)))<.01);
});

test('mirror: shooting star inside Golden Pocket of down-leg → Short',()=>{
 const cs=[...path([[0,190],[8,200],[24,100],[36,168]]),candle(37,167,172,166,166.5)];
 const [s]=detectFiboPattern(cs,{...ctx,rr:2});
 assert.ok(s);assert.equal(s.side,-1);assert.equal(s.entry,166.5);
 assert.ok(s.sl>200,'SL beyond 1.0 origin');assert.ok(s.tp<s.entry);
 assert.equal(s.reason.pattern,'Pin Bar / Shooting Star');
});

test('pattern outside pocket → no signal; wrong direction in pocket → no signal',()=>{
 // Pin bar low 148 (di atas pocket 121–138): koreksi dangkal, bukan Golden Pocket.
 const outside=[...path([[0,110],[8,100],[24,200],[36,152]]),candle(37,153,154,148,153.5)];
 assert.deepEqual(detectFiboPattern(outside,ctx),[]);
 // Shooting star (bearish) di pocket leg naik: arah tidak sepakat struktur.
 const wrong=[...path([[0,110],[8,100],[24,200],[36,132]]),candle(37,133,137,132.5,132.8)];
 assert.deepEqual(detectFiboPattern(wrong,ctx),[]);
 // Eligible set: reversal/likuiditas saja, bukan continuation/gap/trendline.
 for(const k of ['bullFlag','triangleAscending','fvgBullish','trendlineSupport','insideBar'])assert.ok(!FIBO_PATTERN_KINDS.has(k),k);
 for(const k of ['pinBarBullish','quasimodoBearish','turtleSoupBullish','doubleBottom','headShoulders','gartley'])assert.ok(FIBO_PATTERN_KINDS.has(k),k);
});

test('no look-ahead: signal only at confirmation bar, prefix-stable under future candles',()=>{
 const cs=longCs();
 assert.deepEqual(detectFiboPattern(cs.slice(0,37),ctx),[],'before confirmation candle: nothing');
 const [s]=detectFiboPattern(cs,{...ctx,rr:2});
 // Seed di data yang sama vs data + masa depan: sinyal yang sama, entry/sl/tp identik.
 const future=[...cs,...path([[38,140],[48,180],[58,160]]).slice(38)];
 const a=seedRecentSignals(cs,ONLY,ctx).find(x=>x.id===s.id);
 const b=seedRecentSignals(future,ONLY,ctx,{window:100}).find(x=>x.id===s.id);
 assert.ok(a&&b,'seeded in both');
 assert.equal(a.entry,b.entry);assert.equal(a.sl,b.sl);assert.equal(a.tp,b.tp);
 assert.equal(a.status,'open','still Aktif at confirmation');
});

test('seeding outcomes: rally → Hit TP, breakdown → Hit SL; auto-draw only Aktif',()=>{
 const cs=longCs();
 const rally=[...cs,...path([[38,150],[46,190],[54,225]]).slice(38)];
 const hitTp=seedRecentSignals(rally,ONLY,ctx).find(x=>x.bar===37);
 assert.ok(hitTp);assert.equal(hitTp.status,'Hit TP');
 const drop=[...cs,...path([[38,120],[40,90],[46,92]]).slice(38)];
 const hitSl=seedRecentSignals(drop,ONLY,ctx).find(x=>x.bar===37);
 assert.ok(hitSl);assert.equal(hitSl.status,'Hit SL');
 // Aktif confluence signal is the auto-draw pick; Hit TP one is not.
 const seeded=seedRecentSignals(cs,ONLY,ctx);
 assert.equal(pickOverlaySignal(seeded)?.method,'fibo-pattern');
 assert.equal(pickOverlaySignal([hitTp]),null);
});

test('Mode Confluence: participates like other methods (merge needs a second method)',()=>{
 const [s]=detectFiboPattern(longCs(),{...ctx,rr:2});
 const other={...s,id:'supply-demand:X:1h:'+s.time,method:'supply-demand'};
 const merged=confluenceMerge([s,other]);
 assert.equal(merged.length,1);assert.deepEqual(merged[0].methods,['fibo-pattern','supply-demand']);
 assert.deepEqual(confluenceMerge([s]),[],'single method alone is not confluence');
 // Engine 'all' with only fibo-pattern enabled → nothing (same rule as other methods).
 assert.deepEqual(runSignalEngine(longCs(),{...ONLY,confluence:'all'},ctx),[]);
 assert.equal(runSignalEngine(longCs(),ONLY,ctx).length,1);
});

test('micro-backtest + seedKey sensitivity: method runs in WR scan, key follows sensitivity',()=>{
 const flat=Array.from({length:40},(_,i)=>({time:T0+i*3600,open:110,high:110.4,low:109.6,close:110,volume:100}));
 const shift=cs=>cs.map(c=>({...c,time:c.time+40*3600}));
 const cs=[...flat,...shift(longCs()),...shift(path([[38,150],[46,190],[54,225],[70,200]]).slice(38))];
 const bt=microBacktest(cs,'fibo-pattern',{...ONLY,lookback:300},ctx);
 assert.ok(bt.total>=1,'sample counted: '+JSON.stringify(bt));
 assert.ok(bt.wins>=1,'rally fixture wins');
 const a=seedKey({symbol:'X',tf:'1h',settings:ONLY,sensitivity:'normal'});
 const b=seedKey({symbol:'X',tf:'1h',settings:ONLY,sensitivity:'ketat'});
 assert.notEqual(a,b,'sensitivity change reseeds');
 const off={methods:{...ONLY.methods,'fibo-pattern':false}};
 assert.equal(seedKey({symbol:'X',tf:'1h',settings:off,sensitivity:'normal'}),
  seedKey({symbol:'X',tf:'1h',settings:off,sensitivity:'ketat'}),'method off: sensitivity irrelevant');
});

test('overlay: Golden Pocket block + pattern marker + Fibo + Pattern label',()=>{
 const cs=longCs();
 const [s]=detectFiboPattern(cs,{...ctx,rr:2});
 const root={innerHTML:'',dataset:{},setAttribute(){},parentElement:{clientWidth:390,clientHeight:600}};
 const chart={candles:cs,logicalToCoordinate:i=>i*8,priceToCoordinate:p=>600-(p-80)*2};
 const ov=new SignalOverlay(chart,root,{format:v=>v.toFixed(2),methodLabel:id=>id});
 ov.setSignal({...s,status:'open'});
 assert.match(root.innerHTML,/Golden Pocket 0\.618–0\.786/);
 assert.match(root.innerHTML,/▲ Pin Bar \/ Hammer/);
 assert.match(root.innerHTML,/Fibo \+ Pattern · Pin Bar \/ Hammer/);
 assert.match(root.innerHTML,/Long Entry 133\.50 · Aktif/);
});
