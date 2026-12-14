// Tradingwise Auto Detect (pure, no DOM; covered by tests/auto-detect.test.mjs).
// Finds fractal swing pivots in the candles visible on screen, builds an alternating zigzag and returns exact anchors
// (candle UTC time + wick price) for every Fibonacci and pattern tool of the drawing catalog.
//
// Pivots:   bar i is a swing high when its high is above the k bars on the left and >= the k bars on the right (the
//           leftmost of equal highs wins); swing low mirrored with lows. k = 5, falling back to 4 and 3 when the tool needs
//           more pivots than the screen offers. Neighbours outside the visible range (but loaded) may confirm a visible
//           pivot; the last, still forming bar can never be a pivot because it has no bars on its right.
// Zigzag:   pivots in time order, consecutive same-type pivots merged (the more extreme one is kept), an opposite pivot
//           is ignored when it is on the wrong side (high below the last low) or when the swing is smaller than
//           minSwing = 0.5 x the average true range of the visible bars (noise filter).
// Fibs:     2-point: the most significant swing = pair of opposite zigzag pivots that are the extremes of everything in
//           between with the largest price distance (swings within 10% of the largest count as ties; the most recent
//           one wins). Low before high = Bullish impulse, high before low = Bearish. Anchors are chronological
//           (a = swing start, b = swing end); Fib Retracement additionally gets reverse=true so level 0 sits on the end of
//           the impulse and 0.618 is the 61.8% pullback (bullish: high - 0.618 x range).
//           3-point: the same significant impulse plus the deepest retracement after it that does not break the origin.
// Patterns: windows of N consecutive zigzag pivots (N = the tool's own anchor count), checked with simple rules
//           (harmonic Fibonacci ratios, Elliott rules, head above both shoulders ...). Among valid windows scoring at
//           least 50% of the best one the most recent wins; if no window passes, the most recent strong window is used and
//           the result is flagged approx ("perkiraan").
import {TOOL_CATALOG} from './drawing-model.js';
import {LABELS} from './drawing-palette-model.js';

export const AUTO_FIB_TYPES=['fibo','fibExtension','fibChannel','fibTime','fibTrendTime','fibFan','fibArc','fibCircle','fibSpiral','fibWedge','pitchfan'];
export const AUTO_PATTERN_TYPES=['xabcd','cypher','abcd','trianglePattern','threeDrives','headShoulders','chartWedge','liquidityPattern','fvgZone','trend','channel','elliottImpulse','elliottCorrection','elliottTriangle','elliottDouble','elliottTriple','cycleLines','timeCycles'];
export const FLIP_TYPES=AUTO_FIB_TYPES;
export const canAutoDetect=t=>AUTO_FIB_TYPES.includes(t)||AUTO_PATTERN_TYPES.includes(t);
export const canFlip=t=>FLIP_TYPES.includes(t);
export const PATTERN_NAMES={xabcd:'XABCD',cypher:'Cypher',abcd:'ABCD',trianglePattern:'Segitiga',threeDrives:'Three Drives',headShoulders:'Head & Shoulders',elliottImpulse:'Elliott 12345',elliottCorrection:'Elliott ABC',elliottTriangle:'Elliott ABCDE',elliottDouble:'Elliott WXY',elliottTriple:'Elliott WXYXZ',cycleLines:'Garis Siklus',timeCycles:'Siklus Waktu'};
export const PIVOT_WINDOWS=[5,4,3];
const KEYS=['a','b','c','d','e','f','g'];
export const anchorCount=t=>TOOL_CATALOG[t]?.points||0;
const toolName=t=>PATTERN_NAMES[t]||LABELS[t]||TOOL_CATALOG[t]?.label||t;
const ok=x=>Number.isFinite(x);

// Visible candle index window, clamped to the loaded bars. range = timeScale().getVisibleLogicalRange().
export function visibleWindow(candles,range){
 const n=candles?.length||0;if(!n)return null;
 let from=0,to=n-1;
 if(range&&ok(range.from)&&ok(range.to)){from=Math.max(0,Math.ceil(Math.min(range.from,range.to)));to=Math.min(n-1,Math.floor(Math.max(range.from,range.to)))}
 return to>=from?{from,to}:null;
}

export function fractalPivots(candles,k,from=0,to=candles.length-1){
 const out=[],n=candles.length;
 for(let i=Math.max(from,k);i<=Math.min(to,n-1-k);i++){
  const c=candles[i];if(!ok(c?.high)||!ok(c?.low))continue;
  let hi=true,lo=true;
  for(let j=i-k;j<=i+k&&(hi||lo);j++){
   if(j===i)continue;const o=candles[j];if(!o)continue;
   if(j<i){if(!(c.high>o.high))hi=false;if(!(c.low<o.low))lo=false}
   else{if(!(c.high>=o.high))hi=false;if(!(c.low<=o.low))lo=false}
  }
  if(hi)out.push({index:i,time:c.time,price:c.high,type:'high'});
  if(lo)out.push({index:i,time:c.time,price:c.low,type:'low'});
 }
 return out;
}

// Average true range of candles[from..to] (simple mean; enough for a noise threshold).
export function averageRange(candles,from=0,to=candles.length-1){
 let sum=0,count=0;
 for(let i=Math.max(0,from);i<=Math.min(to,candles.length-1);i++){
  const c=candles[i],p=candles[i-1];if(!ok(c?.high)||!ok(c?.low))continue;
  const tr=p&&ok(p.close)?Math.max(c.high-c.low,Math.abs(c.high-p.close),Math.abs(c.low-p.close)):c.high-c.low;
  sum+=tr;count++;
 }
 return count?sum/count:0;
}

export function zigzag(pivots,minSwing=0){
 const list=[...pivots].sort((x,y)=>x.index-y.index),out=[];
 const add=p=>{
  const last=out.at(-1);if(!last){out.push(p);return}
  if(last.type===p.type){if(p.type==='high'?p.price>last.price:p.price<last.price)out[out.length-1]=p;return}
  if(p.index===last.index)return;
  const swing=p.type==='high'?p.price-last.price:last.price-p.price;
  if(swing<=0||swing<minSwing)return;
  out.push(p);
 };
 for(let i=0;i<list.length;i++){
  const p=list[i],q=list[i+1];
  // Outside bar that is both a swing high and a swing low: take the one that continues the alternation first.
  if(q&&q.index===p.index){const last=out.at(-1),first=last?.type==='high'?(p.type==='low'?p:q):(p.type==='high'?p:q);add(first);add(first===p?q:p);i++;continue}
  add(p);
 }
 return out;
}

// Zigzag for the visible window with the first pivot window k that yields `need` points.
export function pivotSet(candles,range,need=2,{windows=PIVOT_WINDOWS,minSwingFactor=.5}={}){
 const win=visibleWindow(candles,range);if(!win)return {points:[],k:null,window:null,tried:[]};
 const minSwing=averageRange(candles,win.from,win.to)*minSwingFactor,tried=[];
 let best=null;
 for(const k of windows){
  const points=zigzag(fractalPivots(candles,k,win.from,win.to),minSwing);tried.push({k,points});
  if(!best||points.length>best.points.length)best={points,k};
  if(points.length>=need)return {points,k,window:win,tried,minSwing};
 }
 return {points:best?.points||[],k:best?.k??null,window:win,tried,minSwing};
}

function pickRecent(cands,tol){
 if(!cands.length)return null;
 const best=Math.max(...cands.map(c=>c.score));
 return cands.filter(c=>c.score>=best*(1-tol)-1e-12).sort((x,y)=>y.end-x.end||y.score-x.score)[0];
}

// Most significant swing: opposite pivots that are the extremes of every zigzag point between them.
export function significantSwings(points){
 const out=[];
 for(let i=0;i<points.length;i++){
  const s=points[i];let lo=s.price,hi=s.price;
  for(let j=i+1;j<points.length;j++){
   const e=points[j];lo=Math.min(lo,e.price);hi=Math.max(hi,e.price);
   if(s.type==='low'&&lo<s.price)break;
   if(s.type==='high'&&hi>s.price)break;
   if(e.type===s.type)continue;
   if(e.type==='high'?e.price<hi:e.price>lo)continue;
   out.push({i,j,start:s,end:j,stop:e,score:Math.abs(e.price-s.price)});
  }
 }
 return out;
}
export function bestSwing(points,tol=.1){const c=pickRecent(significantSwings(points),tol);return c?{start:c.start,end:c.stop,i:c.i,j:c.j}:null}

// Impulse + retracement for 3-point fibs: the swing, then the deepest opposite pivot after it that keeps the origin intact.
export function bestImpulse(points,tol=.1){
 const cands=[];
 for(const s of significantSwings(points)){
  const a=s.start,b=s.stop,up=b.type==='high';let c=null;
  for(let m=s.j+1;m<points.length;m++){
   const p=points[m];
   if(up?p.price>b.price:p.price<b.price)break; // new extreme beyond b: the impulse continued
   if(p.type===a.type&&(up?p.price>a.price:p.price<a.price)&&(!c||(up?p.price<c.price:p.price>c.price)))c={p,m};
   if(up?p.price<=a.price:p.price>=a.price)break; // origin broken
  }
  if(c)cands.push({score:s.score,end:s.j,points:[a,b,c.p]});
 }
 return pickRecent(cands,tol)?.points||null;
}

const amp=(p,i)=>Math.abs(p[i+1].price-p[i].price);
const inR=(x,lo,hi,t=.03)=>ok(x)&&x>=lo-t&&x<=hi+t;
const sumAmp=p=>{let s=0;for(let i=0;i+1<p.length;i++)s+=amp(p,i);return s};
const endsLow=p=>p.at(-1).type==='low';
const firstUp=p=>p[0].type==='low';
// Per pattern: valid(points) + direction(points) ('bullish' | 'bearish') + score(points).
const RULES={
 xabcd:{valid:p=>inR(amp(p,1)/amp(p,0),.382,.886)&&inR(amp(p,2)/amp(p,1),.382,.886)&&inR(amp(p,3)/amp(p,2),1.13,2.618),dir:p=>endsLow(p)?'bullish':'bearish'},
 cypher:{valid:p=>{const [X,A,,C,D]=p.map(x=>x.price),xa=A-X,xc=C-X;return inR(amp(p,1)/amp(p,0),.382,.618)&&inR(xc/xa,1.13,1.414)&&inR((C-D)/xc,.786,.786,.07)},dir:p=>endsLow(p)?'bullish':'bearish'},
 abcd:{valid:p=>inR(amp(p,1)/amp(p,0),.382,.886)&&inR(amp(p,2)/amp(p,1),1.13,2.618),dir:p=>endsLow(p)?'bullish':'bearish'},
 trianglePattern:{valid:p=>inR(amp(p,1)/amp(p,0),.382,.99,0),dir:p=>firstUp(p)?'bullish':'bearish'},
 threeDrives:{valid:p=>{const up=p[1].type==='high',s=up?1:-1,v=p.map(x=>x.price*s);return v[3]>v[1]&&v[5]>v[3]&&v[4]>v[2]&&inR(amp(p,1)/amp(p,0),.382,.886)&&inR(amp(p,3)/amp(p,2),.382,.886)&&inR(amp(p,2)/amp(p,1),1.13,2.618)&&inR(amp(p,4)/amp(p,3),1.13,2.618)},dir:p=>p[1].type==='high'?'bearish':'bullish'},
 headShoulders:{valid:p=>{const top=p[1].type==='high',s=top?1:-1,[,LS,N1,H,N2,RS]=p.map(x=>x.price*s),neck=Math.max(N1,N2);return H>LS&&H>RS&&N1<Math.min(LS,RS)&&N2<Math.min(LS,RS)&&Math.abs(LS-RS)<=.7*(H-neck)},dir:p=>p[1].type==='high'?'bearish':'bullish',score:p=>{const s=p[1].type==='high'?1:-1;return (p[3].price-(p[2].price+p[4].price)/2)*s}},
 elliottImpulse:{valid:p=>{const s=firstUp(p)?1:-1,v=p.map(x=>x.price*s),w1=amp(p,0),w3=amp(p,2),w5=amp(p,4);return v[2]>v[0]&&v[3]>v[1]&&v[4]>v[1]&&!(w3<w1&&w3<w5)},dir:p=>firstUp(p)?'bullish':'bearish'},
 elliottCorrection:{valid:p=>{const s=firstUp(p)?1:-1,v=p.map(x=>x.price*s);return inR(amp(p,1)/amp(p,0),.236,.99,0)&&v[3]>v[1]},dir:p=>firstUp(p)?'bullish':'bearish'},
 elliottTriangle:{valid:p=>amp(p,1)<amp(p,0)&&amp(p,2)<amp(p,1)&&amp(p,3)<amp(p,2)&&amp(p,4)<amp(p,3),dir:p=>firstUp(p)?'bullish':'bearish'},
 elliottDouble:{valid:p=>inR(amp(p,1)/amp(p,0),.236,.99,0)&&inR(amp(p,2)/amp(p,0),.618,1.618),dir:p=>firstUp(p)?'bullish':'bearish'},
 elliottTriple:{valid:p=>inR(amp(p,1)/amp(p,0),.236,.99,0)&&inR(amp(p,3)/amp(p,2),.236,.99,0)&&inR(amp(p,2)/amp(p,0),.618,1.618)&&inR(amp(p,4)/amp(p,2),.618,1.618),dir:p=>firstUp(p)?'bullish':'bearish'}
};
export const PATTERN_RULES=RULES;

export function findPattern(type,points,{tol=.5}={}){
 const rule=RULES[type],n=anchorCount(type);if(!rule||points.length<n)return null;
 const all=[];
 for(let i=0;i+n<=points.length;i++){const w=points.slice(i,i+n);all.push({points:w,end:i+n-1,score:(rule.score||sumAmp)(w),valid:rule.valid(w)})}
 const valid=pickRecent(all.filter(c=>c.valid&&c.score>0),tol);
 const chosen=valid||pickRecent(all.filter(c=>c.score>0),tol)||all.at(-1);
 return {points:chosen.points,direction:rule.dir(chosen.points),approx:!valid};
}

// Two consecutive pivots of the same type (cycle length), the most recent prominent pair.
export function findCycle(points,{tol=.5}={}){
 const prom=i=>{const p=points[i],d=[points[i-1],points[i+1]].filter(Boolean).map(q=>Math.abs(q.price-p.price));return d.length?Math.min(...d):0};
 const all=[];for(let i=0;i+2<points.length;i++)all.push({points:[points[i],points[i+2]],end:i+2,score:Math.min(prom(i),prom(i+2))});
 const c=pickRecent(all.filter(x=>x.score>0),tol);return c?{points:c.points,direction:c.points[0].type==='low'?'bullish':'bearish',approx:false}:null;
}

const strip=p=>({time:p.time,price:p.price});
export function insufficientMessage(type){return '✨ Auto Detect: pivot di layar belum cukup untuk '+(AUTO_PATTERN_TYPES.includes(type)?'pola ':'')+toolName(type)+' — perbesar/geser chart'}
export const NON_TIME_MESSAGE='✨ Auto Detect butuh sumbu waktu · tidak tersedia di timeframe tick/rentang atau chart Renko/Kagi/P&F/Garis Jeda/Rentang';
const dirLabel=d=>d==='bullish'?'Bullish':'Bearish';

export function autoDetect(type,candles,range,opts={}){
 if(!canAutoDetect(type))return {ok:false,message:'✨ Auto Detect hanya untuk alat Fibonacci, Pattern, Trendline & Channel'};
 const n=anchorCount(type),fib=AUTO_FIB_TYPES.includes(type),cycle=type==='cycleLines'||type==='timeCycles';
 const need=fib?(n>=3?3:2):cycle?3:n;
 let result=null,k=null,approxFallback=null;
 for(const w of opts.windows||PIVOT_WINDOWS){
  const set=pivotSet(candles,range,need,{...opts,windows:[w]});if(set.points.length<need)continue;
  let r=null;
  if(fib){const pts=n>=3?bestImpulse(set.points):(s=>s&&[s.start,s.end])(bestSwing(set.points));if(pts)r={points:pts,direction:pts[1].type==='high'?'bullish':'bearish',approx:false}}
  else if(cycle)r=findCycle(set.points);
  else r=findPattern(type,set.points,opts)
   // Per-tool scopes (trend/channel/FVG/chart-wedge/liquidity): latest pivots as
   // anchors; the scoped detector refines them via patternTrackPatch in app.
   ||(['trend','channel','fvgZone','chartWedge','liquidityPattern'].includes(type)&&set.points.length>=need
     ?{points:set.points.slice(-need),direction:set.points.at(-1).type==='high'?'bullish':'bearish',approx:true}:null);
  if(!r)continue;
  if(!r.approx){result=r;k=w;break}
  if(!approxFallback){approxFallback=r;k=w}
 }
 if(!result&&approxFallback)result=approxFallback;
 if(!result)return {ok:false,type,message:insufficientMessage(type)};
 const anchors=result.points.map(strip);
 const patch=anchorPatch(type,anchors);
 const name=toolName(type);
 let message;
 if(fib)message='✨ Auto Detect: '+dirLabel(result.direction)+' Fib ('+name+') diterapkan pada pivot aktif';
 else if(cycle){const bars=result.points[1].index-result.points[0].index;message='✨ Auto Detect: '+name+' '+bars+' bar ('+(result.points[0].type==='low'?'lembah ke lembah':'puncak ke puncak')+') diterapkan pada pivot aktif'}
 else message='✨ Auto Detect: Pola '+(type==='headShoulders'&&result.direction==='bullish'?'Inverse ':'')+name+' ('+dirLabel(result.direction)+') diterapkan pada pivot aktif'+(result.approx?' · perkiraan (rasio ideal tidak terpenuhi)':'');
 return {ok:true,type,anchors,pivots:result.points,direction:result.direction,approx:result.approx,k,patch,message};
}

// Anchors -> drawing keys. Fib channel: baseline through the two same-type pivots (p0 -> p2), the opposite pivot p1 sets
// the channel width. Fib retracement: reverse=true so level 0 is the end of the impulse.
export function anchorPatch(type,anchors){
 const pts=type==='fibChannel'&&anchors.length===3?[anchors[0],anchors[2],anchors[1]]:anchors,patch={};
 pts.forEach((p,i)=>{if(KEYS[i])patch[KEYS[i]]=strip(p)});
 if(type==='fibo')patch.reverse=true;
 return patch;
}

// Balik Arah: 2-point fibs swap a <-> b; fib channel swaps its baseline a <-> b (c is the width); other 3-point fibs reverse
// the anchor order a,b,c -> c,b,a. Returns a patch for DrawingLayer.update or null for non-fib types.
export function flipPatch(d){
 if(!d||!canFlip(d.type))return null;
 const n=anchorCount(d.type);
 if(n<=2||d.type==='fibChannel')return {a:d.b,b:d.a};
 const keys=KEYS.slice(0,n),vals=keys.map(k=>d[k]);if(vals.some(v=>!v))return null;
 return Object.fromEntries(keys.map((k,i)=>[k,vals[n-1-i]]));
}
