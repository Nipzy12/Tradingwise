import test from 'node:test';
import assert from 'node:assert/strict';
import {fractalPivots,zigzag,visibleWindow,pivotSet,bestSwing,autoDetect,anchorPatch,flipPatch,canAutoDetect,canFlip,AUTO_FIB_TYPES,AUTO_PATTERN_TYPES,findPattern,insufficientMessage} from '../src/auto-detect.js';
import {TOOL_CATALOG,normalizeDrawing} from '../src/drawing-model.js';

const T0=1_700_000_000,STEP=3600;
// Candles that follow straight legs between waypoints [[barIndex, price], ...]; wick = close +/- 0.5.
function series(waypoints,{wick=.5}={}){
 const out=[],last=waypoints.at(-1)[0];
 for(let i=0;i<=last;i++){
  let k=0;while(k<waypoints.length-2&&waypoints[k+1][0]<i)k++;
  const [i0,p0]=waypoints[k],[i1,p1]=waypoints[k+1],close=p0+(p1-p0)*(i-i0)/(i1-i0);
  out.push({time:T0+i*STEP,open:close,high:close+wick,low:close-wick,close,volume:1});
 }
 return out;
}
const full=c=>({from:0,to:c.length-1});
const at=(c,i)=>c[i];

test('fractal pivots land on the turning bars with wick prices',()=>{
 const c=series([[0,120],[10,100],[25,200],[40,150],[55,190]]);
 const p=fractalPivots(c,5);
 assert.deepEqual(p.map(x=>[x.index,x.type]),[[10,'low'],[25,'high'],[40,'low']]);
 assert.equal(p[0].price,at(c,10).low);assert.equal(p[1].price,at(c,25).high);assert.equal(p[1].time,at(c,25).time);
});

test('zigzag alternates and keeps the more extreme of consecutive same-type pivots',()=>{
 const z=zigzag([{index:1,type:'low',price:10},{index:3,type:'low',price:8},{index:5,type:'high',price:20},{index:7,type:'high',price:25},{index:9,type:'low',price:24.9},{index:11,type:'low',price:12}],1);
 assert.deepEqual(z.map(x=>[x.index,x.type]),[[3,'low'],[7,'high'],[11,'low']]);
 for(let i=1;i<z.length;i++)assert.notEqual(z[i].type,z[i-1].type);
});

test('visible window clamps the logical range to loaded bars',()=>{
 const c=series([[0,1],[30,2]]);
 assert.deepEqual(visibleWindow(c,{from:-12.4,to:44.2}),{from:0,to:30});
 assert.deepEqual(visibleWindow(c,{from:5.2,to:20.7}),{from:6,to:20});
 assert.equal(visibleWindow([],{from:0,to:3}),null);
});

test('bullish fib: low before high, anchors on exact candle time and wick, retracement reversed',()=>{
 const c=series([[0,130],[10,100],[40,200],[55,160],[70,180]]);
 const r=autoDetect('fibo',c,full(c));
 assert.equal(r.ok,true);assert.equal(r.direction,'bullish');
 assert.deepEqual(r.anchors,[{time:c[10].time,price:c[10].low},{time:c[40].time,price:c[40].high}]);
 assert.equal(r.patch.reverse,true);assert.match(r.message,/Bullish Fib/);assert.match(r.message,/pivot aktif/);
});

test('bearish fib: high before low',()=>{
 const c=series([[0,170],[10,200],[40,100],[55,140],[70,120]]);
 const r=autoDetect('fibTime',c,full(c));
 assert.equal(r.direction,'bearish');
 assert.deepEqual(r.anchors,[{time:c[10].time,price:c[10].high},{time:c[40].time,price:c[40].low}]);
 assert.equal(r.patch.reverse,undefined);
});

test('most significant swing prefers the most recent among near ties',()=>{
 const pts=[{index:1,type:'high',price:200},{index:2,type:'low',price:100},{index:3,type:'high',price:150},{index:4,type:'low',price:140},{index:5,type:'high',price:195}];
 const s=bestSwing(pts);
 assert.equal(s.start.index,2);assert.equal(s.end.index,5); // 100 vs 95 (within 10%) -> the recent swing wins
 assert.equal(bestSwing(pts,0).end.index,2); // without tolerance the larger one
});

test('only pivots inside the visible range are used',()=>{
 const c=series([[0,130],[10,100],[40,200],[55,160],[70,185],[85,150],[100,170]]);
 const r=autoDetect('fibo',c,{from:50,to:100});
 assert.ok(r.anchors.every(a=>a.time>=c[50].time));
});

test('3-point fibs: impulse + retracement; fib channel baseline through same-type pivots',()=>{
 const c=series([[0,130],[10,100],[40,200],[55,160],[70,180]]);
 const r=autoDetect('fibExtension',c,full(c));
 assert.deepEqual(r.anchors.map(a=>a.time),[c[10].time,c[40].time,c[55].time]);
 assert.equal(r.anchors[2].price,c[55].low);
 const ch=autoDetect('fibChannel',c,full(c));
 assert.deepEqual([ch.patch.a.time,ch.patch.b.time,ch.patch.c.time],[c[10].time,c[55].time,c[40].time]);
});

test('every fib and pattern type has a real catalog tool and returns its own anchor count',()=>{
 const c=series([[0,130],[8,100],[20,150],[30,120],[45,210],[55,170],[68,230],[78,200],[90,260],[100,215],[112,250],[124,205],[136,240]]);
 for(const t of [...AUTO_FIB_TYPES,...AUTO_PATTERN_TYPES]){
  assert.ok(TOOL_CATALOG[t],t+' exists');
  const r=autoDetect(t,c,full(c));assert.equal(r.ok,true,t);
  assert.equal(r.anchors.length,t==='cycleLines'||t==='timeCycles'?2:TOOL_CATALOG[t].points,t);
  for(const a of r.anchors){const bar=c.find(b=>b.time===a.time);assert.ok(bar&&(a.price===bar.high||a.price===bar.low),t+' anchor on a wick')}
  const d=normalizeDrawing({id:'x',type:t,...r.patch},c);assert.ok(d,t+' normalizes');
 }
});

test('XABCD: ratio-valid sequence is picked and flagged bullish',()=>{
 const c=series([[0,120],[5,100],[15,200],[25,138.2],[35,176.4],[50,110],[60,115]],{wick:.01});
 const r=autoDetect('xabcd',c,full(c));
 assert.equal(r.ok,true);assert.equal(r.approx,false);assert.equal(r.direction,'bullish');
 assert.deepEqual(r.anchors.map(a=>a.time),[5,15,25,35,50].map(i=>c[i].time));
 assert.match(r.message,/Pola XABCD \(Bullish\) diterapkan pada pivot aktif/);
 assert.deepEqual(Object.keys(r.patch),['a','b','c','d','e']);
});

test('XABCD: broken ratios fall back to an approximate sequence',()=>{
 const c=series([[0,120],[5,100],[15,200],[25,190],[35,195],[50,110],[60,115]],{wick:.01});
 const r=autoDetect('xabcd',c,full(c));
 assert.equal(r.ok,true);assert.equal(r.approx,true);assert.match(r.message,/perkiraan/);
});

test('XABCD picks the most recent valid window among several',()=>{
 const pts=[];const add=(t,p)=>pts.push({index:pts.length*10,time:pts.length,type:t,price:p});
 // valid, then junk, then valid again (later)
 add('low',100);add('high',200);add('low',138.2);add('high',176.4);add('low',110);add('high',300);add('low',290);add('high',295);
 add('low',100);add('high',200);add('low',138.2);add('high',176.4);add('low',110);
 const r=findPattern('xabcd',pts);assert.equal(r.approx,false);assert.equal(r.points[0].index,80);
});

test('Elliott impulse rules: valid wave count vs. wave 4 overlapping wave 1',()=>{
 const good=series([[0,110],[6,100],[16,150],[24,120],[40,210],[48,170],[60,230],[66,225]],{wick:.01});
 const r=autoDetect('elliottImpulse',good,full(good));
 assert.equal(r.approx,false);assert.equal(r.direction,'bullish');assert.equal(r.anchors.length,6);
 assert.equal(r.anchors[3].price,good[40].high);
 const bad=series([[0,110],[6,100],[16,150],[24,120],[40,210],[48,140],[60,230],[66,225]],{wick:.01});
 const b=autoDetect('elliottImpulse',bad,full(bad));
 assert.equal(b.ok,true);assert.equal(b.approx,true);
});

test('Head and shoulders: head above both shoulders = bearish; inverse = bullish',()=>{
 const top=series([[0,110],[6,100],[16,150],[24,120],[34,180],[44,122],[54,152],[64,105],[70,108]],{wick:.01});
 const r=autoDetect('headShoulders',top,full(top));
 assert.equal(r.approx,false);assert.equal(r.direction,'bearish');assert.equal(r.anchors.length,7);
 assert.equal(r.anchors[3].price,top[34].high);
 const inv=series([[0,190],[6,200],[16,150],[24,180],[34,120],[44,178],[54,148],[64,195],[70,192]],{wick:.01});
 const i=autoDetect('headShoulders',inv,full(inv));
 assert.equal(i.direction,'bullish');assert.equal(i.approx,false);assert.match(i.message,/Inverse Head & Shoulders \(Bullish\)/);
});

test('insufficient pivots -> honest failure message',()=>{
 const c=series([[0,100],[30,130]]);
 const r=autoDetect('xabcd',c,full(c));
 assert.equal(r.ok,false);assert.equal(r.message,insufficientMessage('xabcd'));assert.match(r.message,/belum cukup untuk pola XABCD — perbesar\/geser chart/);
 assert.equal(autoDetect('fibo',c,full(c)).ok,false);
 assert.equal(autoDetect('trend',c,full(c)).ok,false);
});

test('cycle lines use two consecutive same-type pivots',()=>{
 const c=series([[0,130],[10,100],[25,150],[40,102],[55,149],[70,101],[80,120]],{wick:.01});
 const r=autoDetect('cycleLines',c,full(c));
 assert.equal(r.ok,true);
 const bars=r.pivots.map(p=>p.index);assert.equal(r.pivots[0].type,r.pivots[1].type);assert.equal(bars[1]-bars[0],30);
});

test('pivot window falls back from 5 to smaller windows when the screen has too few pivots',()=>{
 const c=series([[0,104],[4,100],[8,110],[12,103],[16,112],[20,104],[24,113],[28,106]],{wick:.01});
 const s=pivotSet(c,full(c),5);assert.ok(s.k<5);assert.ok(s.points.length>=5);
});

test('Balik Arah: fib anchors swap / reverse, other tools are not flippable',()=>{
 const a={time:1,price:1},b={time:2,price:2},c={time:3,price:3};
 assert.deepEqual(flipPatch({type:'fibo',a,b}),{a:b,b:a});
 assert.deepEqual(flipPatch({type:'fibExtension',a,b,c}),{a:c,b,c:a});
 assert.deepEqual(flipPatch({type:'fibChannel',a,b,c}),{a:b,b:a});
 assert.equal(flipPatch({type:'xabcd',a,b,c}),null);
 assert.equal(canFlip('trend'),false);assert.equal(canAutoDetect('trend'),true);assert.equal(canAutoDetect('channel'),true);assert.equal(canAutoDetect('rectangle'),false);assert.equal(canAutoDetect('elliottImpulse'),true);
 assert.deepEqual(anchorPatch('fibo',[a,b]),{a,b,reverse:true});
});
