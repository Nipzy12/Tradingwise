// Auto-Pattern engine (2026-12-14, Stage 2): pure client-side pattern detection.
// Reuses detectSwingPivots (same pivots as Auto-Fibo) + detectSnDZones FVG boxes (single
// source for imbalance). No DOM, no network, no provider names.
//
// Anti-repaint / no look-ahead: callers pass CLOSED candles when the close-lock is ON
// (app does); every event carries confirmedAt = first bar index where it is knowable
// (candlestick/gap: its last candle; swing patterns: last pivot index + fractal depth).
// Detection at bar i only uses candles <= i. With close-lock OFF the app passes the
// forming candle too, so last-bar patterns may flicker — the panel labels that honestly.
//
// Event: {id,category,kind,label,direction:'bullish'|'bearish'|'neutral',
//   startIndex,endIndex,confirmedAt,time,points:[{index,price}],lines:[{from,to,dash}],
//   zones:[{fromIndex,toIndex,top,bottom}],markers:[{index,price,dir}],
//   neckline,target,zone:{top,bottom}|null,quality}
// `zone` + direction + time + confirmedAt are the Stage-3 confluence API surface.
import {detectSwingPivots} from './swing-pivots.js';
import {averageRange,PATTERN_RULES} from './auto-detect.js';
import {detectSnDZones} from './snd-zones.js';
import {eventInScope,categoriesForScopes} from './auto-tool-scopes.js';
const ok=Number.isFinite;
const body=c=>Math.abs(c.close-c.open),range=c=>c.high-c.low;
const upWick=c=>c.high-Math.max(c.open,c.close),loWick=c=>Math.min(c.open,c.close)-c.low;
const bull=c=>c.close>c.open,bear=c=>c.close<c.open;

export const PATTERN_CATEGORIES=Object.freeze([
 {id:'candlestick',label:'Pola Candlestick Reversal',desc:'Engulfing, Pin Bar/Hammer, Morning/Evening Star, Inside Bar + panah arah'},
 {id:'classic',label:'Pola Chart Klasik',desc:'Double Top/Bottom, Head & Shoulders, Triangle, Flag + neckline & target'},
 {id:'harmonic',label:'Pola Harmonik',desc:'Gartley, Bat, Butterfly, Crab berbasis rasio Fibo + kotak PRZ'},
 {id:'liquidity',label:'Pola Likuiditas & Quasimodo',desc:'Quasimodo (QML), Three Drives, Turtle Soup sweep + garis leher'},
 {id:'gap',label:'Pola Gap & Imbalance',desc:'FVG, Inverse FVG, Opening Gap segar — hilang bila terisi penuh'},
 {id:'compression',label:'Pola Kompresi & Wedge',desc:'Rising/Falling Wedge, Pennant, Rectangle Range + panah breakout'},
 {id:'trendline',label:'Auto Trendline & Channel Paralel',desc:'Garis tren dari ≥3 pantulan swing + channel sejajar + tanda breakout'},
 {id:'score',label:'Skor Kualitas Pola & Target Proyeksi',desc:'Rating ★ % (ekor candle + volume relatif) + garis target tiap pola'},
]);
// Defaults: master stays per-drawing OFF (Stage 1 model); when enabled, the low-noise
// categories + score are ready, the rest opt-in. Close-lock ON (anti-repaint).
export const PATTERN_DEFAULTS=Object.freeze({
 direction:'all',closeLock:true,
 categories:Object.freeze({candlestick:true,classic:true,harmonic:false,liquidity:false,gap:true,compression:false,trendline:false,score:true}),
});
export function normalizePatternSettings(raw={}){
 const r=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};
 const categories={...PATTERN_DEFAULTS.categories};
 if(r.categories&&typeof r.categories==='object')for(const c of PATTERN_CATEGORIES)if(typeof r.categories[c.id]==='boolean')categories[c.id]=r.categories[c.id];
 return {
  direction:['all','bullish','bearish'].includes(r.direction)?r.direction:'all',
  closeLock:r.closeLock!==false,
  categories,
 };
}

// Quality 0-100: directional tail of the confirmation candle (40) + relative volume (30,
// neutral 15 when the feed has no volume) + pattern size vs average range (30).
export function patternQuality(candles,{endIndex,direction,size}={}){
 const c=candles[endIndex];if(!c)return 0;
 const r=range(c)||1e-9;
 const tail=direction==='bearish'?upWick(c)/r:direction==='bullish'?loWick(c)/r:Math.max(upWick(c),loWick(c))/r;
 let volScore=15;
 const vols=candles.slice(Math.max(0,endIndex-20),endIndex).map(x=>x.volume).filter(v=>ok(v)&&v>0);
 if(ok(c.volume)&&c.volume>0&&vols.length>=5){
  const avg=vols.reduce((a,b)=>a+b,0)/vols.length;
  volScore=30*Math.min(1,(c.volume/avg)/2);
 }
 const avgR=averageRange(candles,Math.max(0,endIndex-30),endIndex)||r;
 const sizeScore=30*Math.min(1,(ok(size)?size:r)/(3*avgR));
 return Math.max(0,Math.min(100,Math.round(40*Math.min(1,tail)+volScore+sizeScore)));
}

function makeEvent(candles,base){
 const ev={points:[],lines:[],zones:[],markers:[],neckline:null,target:null,zone:null,...base};
 ev.id=ev.category+':'+ev.kind+':'+ev.endIndex;
 ev.time=candles[ev.endIndex]?.time??null;
 ev.quality=patternQuality(candles,{endIndex:ev.endIndex,direction:ev.direction,size:ev.size});
 delete ev.size;
 return ev;
}
const pt=(index,price)=>({index,price});
const pv=p=>pt(p.index,p.price);

// ---- 1. Candlestick reversal (scan recent bars; latest wins per cap) ----
function candlestickEvents(cs,avgR){
 const out=[],from=Math.max(2,cs.length-160);
 for(let i=from;i<cs.length;i++){
  const c=cs[i],p=cs[i-1],r=range(c);if(!(r>0))continue;
  const push=(kind,label,direction,start,size)=>out.push(makeEvent(cs,{category:'candlestick',kind,label,direction,
   startIndex:start,endIndex:i,confirmedAt:i,size:size??r,
   markers:[{index:i,price:direction==='bearish'?c.high:c.low,dir:direction==='bearish'?'down':'up'}],
   target:direction==='neutral'?null:c.close+(direction==='bullish'?1:-1)*Math.max(r,avgR)}));
  if(bear(p)&&bull(c)&&c.open<=p.close&&c.close>=p.open&&body(c)>body(p))push('bullishEngulfing','Bullish Engulfing','bullish',i-1);
  else if(bull(p)&&bear(c)&&c.open>=p.close&&c.close<=p.open&&body(c)>body(p))push('bearishEngulfing','Bearish Engulfing','bearish',i-1);
  else if(body(c)<=.35*r&&loWick(c)>=2*body(c)&&loWick(c)>=.55*r&&upWick(c)<=.15*r)push('pinBarBullish','Pin Bar / Hammer','bullish',i);
  else if(body(c)<=.35*r&&upWick(c)>=2*body(c)&&upWick(c)>=.55*r&&loWick(c)<=.15*r)push('pinBarBearish','Pin Bar / Shooting Star','bearish',i);
  else if(c.high<=p.high&&c.low>=p.low&&range(p)>0)push('insideBar','Inside Bar','neutral',i-1,range(p));
  if(i>=2){
   const a=cs[i-2],b=cs[i-1];
   if(bear(a)&&body(a)>=.6*avgR&&body(b)<=.3*body(a)&&bull(c)&&body(c)>=.5*body(a)&&c.close>(a.open+a.close)/2)
    push('morningStar','Morning Star','bullish',i-2,range(a));
   else if(bull(a)&&body(a)>=.6*avgR&&body(b)<=.3*body(a)&&bear(c)&&body(c)>=.5*body(a)&&c.close<(a.open+a.close)/2)
    push('eveningStar','Evening Star','bearish',i-2,range(a));
  }
 }
 return out;
}

// ---- Swing-window helpers ----
const amp=(p,i)=>Math.abs(p[i+1].price-p[i].price);
function windows(pivots,n){const out=[];for(let i=0;i+n<=pivots.length;i++)out.push(pivots.slice(i,i+n));return out}

// ---- 2. Classic chart patterns ----
function classicEvents(cs,pivots,depth,avgR){
 const out=[];
 const push=(w,kind,label,direction,neckline,target,extra={})=>out.push(makeEvent(cs,{category:'classic',kind,label,direction,
  startIndex:w[0].index,endIndex:w.at(-1).index,confirmedAt:w.at(-1).index+depth,
  points:w.map(pv),neckline,target,size:Math.abs((extra.size??(neckline!=null?Math.max(...w.map(p=>p.price))-Math.min(...w.map(p=>p.price)):avgR))),
  lines:neckline!=null?[{from:pt(w[0].index,neckline),to:pt(w.at(-1).index+8,neckline),dash:'5 4'}]:[],...extra.geo}));
 for(const w of windows(pivots,3)){
  const [a,b,c]=w;
  if(a.type==='high'&&b.type==='low'&&c.type==='high'){
   const depthP=(a.price+c.price)/2-b.price;
   if(depthP>=avgR&&Math.abs(a.price-c.price)<=.25*depthP)push(w,'doubleTop','Double Top','bearish',b.price,b.price-depthP);
  }else if(a.type==='low'&&b.type==='high'&&c.type==='low'){
   const depthP=b.price-(a.price+c.price)/2;
   if(depthP>=avgR&&Math.abs(a.price-c.price)<=.25*depthP)push(w,'doubleBottom','Double Bottom','bullish',b.price,b.price+depthP);
  }
 }
 for(const w of windows(pivots,6)){
  if(!PATTERN_RULES.headShoulders.valid(w))continue;
  const top=w[1].type==='high',neck=(w[2].price+w[4].price)/2,height=Math.abs(w[3].price-neck);
  if(height<avgR)continue;
  push(w,top?'headShoulders':'inverseHeadShoulders',top?'Head & Shoulders':'Inverse Head & Shoulders',top?'bearish':'bullish',neck,neck+(top?-height:height),
   {geo:{lines:[{from:pv(w[2]),to:pt(w[5].index+8,w[4].price+(w[4].price-w[2].price)/(Math.max(1,w[4].index-w[2].index))*8),dash:'5 4'}]}});
 }
 for(const w of windows(pivots,5)){
  const highs=w.filter(p=>p.type==='high'),lows=w.filter(p=>p.type==='low');
  if(highs.length<2||lows.length<2)continue;
  const hSlope=(highs.at(-1).price-highs[0].price),lSlope=(lows.at(-1).price-lows[0].price);
  const height=Math.max(...w.map(p=>p.price))-Math.min(...w.map(p=>p.price));
  if(height<1.2*avgR)continue;
  const flat=.35*avgR,converge=(highs.at(-1).price-lows.at(-1).price)<.8*(highs[0].price-lows[0].price);
  let kind=null,label=null,direction='neutral';
  if(Math.abs(hSlope)<=flat&&lSlope>flat){kind='triangleAscending';label='Triangle Ascending';direction='bullish'}
  else if(Math.abs(lSlope)<=flat&&hSlope<-flat){kind='triangleDescending';label='Triangle Descending';direction='bearish'}
  else if(hSlope<-flat&&lSlope>flat&&converge){kind='triangleSymmetrical';label='Triangle Symmetrical'}
  if(!kind)continue;
  const mid=(highs.at(-1).price+lows.at(-1).price)/2;
  push(w,kind,label,direction,null,direction==='neutral'?null:mid+(direction==='bullish'?height:-height),
   {size:height,geo:{lines:[{from:pv(highs[0]),to:pt(w.at(-1).index+8,highs.at(-1).price),dash:null},{from:pv(lows[0]),to:pt(w.at(-1).index+8,lows.at(-1).price),dash:null}]}});
 }
 // Flag: strong pole leg, then shallow counter-trend consolidation (4 pivots, retrace <= 50%).
 for(let i=0;i+4<pivots.length;i++){
  const pole=[pivots[i],pivots[i+1]],cons=pivots.slice(i+1,i+5);
  const poleSize=amp(pole,0),up=pole[1].type==='high';
  if(poleSize<2.5*avgR||pole[1].index-pole[0].index>12)continue;
  const consTop=Math.max(...cons.map(p=>p.price)),consBot=Math.min(...cons.map(p=>p.price));
  if(consTop-consBot>.5*poleSize)continue;
  if(up?consBot<pole[1].price-.5*poleSize:consTop>pole[1].price+.5*poleSize)continue;
  const w=pivots.slice(i,i+5),breakout=up?consTop:consBot;
  push(w,up?'bullFlag':'bearFlag',up?'Bull Flag':'Bear Flag',up?'bullish':'bearish',null,breakout+(up?poleSize:-poleSize),
   {size:poleSize,geo:{lines:[{from:pt(cons[0].index,consTop),to:pt(cons.at(-1).index+8,consTop),dash:null},{from:pt(cons[0].index,consBot),to:pt(cons.at(-1).index+8,consBot),dash:null}]}});
 }
 return out;
}

// ---- 3. Harmonic (XABCD ratio bands; tolerance ±0.05 on the D leg; Crab D=1.618 XA) ----
export const HARMONIC_RULES=Object.freeze({
 gartley:{label:'Gartley',b:[.382,.618],c:[.382,.886],d:[.786,.786]},
 bat:{label:'Bat',b:[.382,.5],c:[.382,.886],d:[.886,.886]},
 butterfly:{label:'Butterfly',b:[.736,.836],c:[.382,.886],d:[1.272,1.618]},
 crab:{label:'Crab',b:[.382,.618],c:[.382,.886],d:[1.618,1.618]},
});
function harmonicEvents(cs,pivots,depth,avgR){
 const out=[],TOL=.05;
 for(const w of windows(pivots,5)){
  const xa=amp(w,0);if(xa<1.5*avgR)continue;
  const bR=amp(w,1)/xa,cR=amp(w,2)/amp(w,1),dR=Math.abs(w[1].price-w[4].price)/xa; // D retrace/extension of XA from A
  for(const [kind,rule] of Object.entries(HARMONIC_RULES)){
   if(bR<rule.b[0]-TOL||bR>rule.b[1]+TOL||cR<rule.c[0]-TOL||cR>rule.c[1]+TOL||dR<rule.d[0]-TOL||dR>rule.d[1]+TOL)continue;
   const dLow=w[4].type==='low',dir=dLow?'bullish':'bearish',prz=xa*.03;
   out.push(makeEvent(cs,{category:'harmonic',kind,label:rule.label+(dLow?' Bullish':' Bearish'),direction:dir,
    startIndex:w[0].index,endIndex:w[4].index,confirmedAt:w[4].index+depth,points:w.map(pv),size:xa,
    zones:[{fromIndex:w[4].index,toIndex:w[4].index+8,top:w[4].price+prz,bottom:w[4].price-prz}],
    zone:{top:w[4].price+prz,bottom:w[4].price-prz},
    target:w[4].price+(dLow?1:-1)*.382*Math.abs(w[3].price-w[4].price)}));
   break; // one harmonic name per window (gartley -> bat -> butterfly order)
  }
 }
 return out;
}

// ---- 4. Liquidity & Quasimodo ----
function liquidityEvents(cs,pivots,depth,avgR){
 const out=[];
 for(const w of windows(pivots,5)){
  const [p0,p1,p2,p3,p4]=w;
  // Bearish QM: H, L, higher H (grab), lower L (break), rally back to the L neckline.
  if(p0.type==='high'&&p2.price>p0.price&&p3.price<p1.price&&Math.abs(p4.price-p1.price)<=Math.max(.6*avgR,.08*(p2.price-p3.price))&&p4.price<p2.price)
   out.push(makeEvent(cs,{category:'liquidity',kind:'quasimodoBearish',label:'Quasimodo (QML)',direction:'bearish',
    startIndex:p0.index,endIndex:p4.index,confirmedAt:p4.index+depth,points:w.map(pv),neckline:p1.price,target:p3.price,
    size:p2.price-p3.price,zone:{top:p1.price+.3*avgR,bottom:p1.price-.3*avgR},
    lines:[{from:pt(p1.index,p1.price),to:pt(p4.index+8,p1.price),dash:'5 4'}]}));
  else if(p0.type==='low'&&p2.price<p0.price&&p3.price>p1.price&&Math.abs(p4.price-p1.price)<=Math.max(.6*avgR,.08*(p3.price-p2.price))&&p4.price>p2.price)
   out.push(makeEvent(cs,{category:'liquidity',kind:'quasimodoBullish',label:'Quasimodo (QML)',direction:'bullish',
    startIndex:p0.index,endIndex:p4.index,confirmedAt:p4.index+depth,points:w.map(pv),neckline:p1.price,target:p3.price,
    size:p3.price-p2.price,zone:{top:p1.price+.3*avgR,bottom:p1.price-.3*avgR},
    lines:[{from:pt(p1.index,p1.price),to:pt(p4.index+8,p1.price),dash:'5 4'}]}));
 }
 for(const w of windows(pivots,6)){
  if(!PATTERN_RULES.threeDrives.valid(w))continue;
  const bearish=w[1].type==='high';
  out.push(makeEvent(cs,{category:'liquidity',kind:'threeDrives',label:'Three Drives',direction:bearish?'bearish':'bullish',
   startIndex:w[0].index,endIndex:w[5].index,confirmedAt:w[5].index+depth,points:w.map(pv),
   neckline:w[4].price,target:w[4].price,size:Math.abs(w[5].price-w[4].price),
   lines:[{from:pt(w[2].index,w[4].price),to:pt(w[5].index+8,w[4].price),dash:'5 4'}]}));
 }
 // Turtle Soup: wick sweeps a confirmed swing extreme, close back inside (<=20 bars later).
 const lastLow=pivots.filter(p=>p.type==='low').at(-1),lastHigh=pivots.filter(p=>p.type==='high').at(-1);
 for(const p of pivots){
  const from=p.index+depth,to=Math.min(cs.length-1,p.index+depth+20);
  for(let i=from;i<=to;i++){
   const c=cs[i],r=range(c);if(!(r>0))continue;
   if(p.type==='high'&&c.high>p.price&&c.close<p.price&&upWick(c)>=.3*r){
    out.push(makeEvent(cs,{category:'liquidity',kind:'turtleSoupBearish',label:'Turtle Soup Sweep',direction:'bearish',
     startIndex:p.index,endIndex:i,confirmedAt:i,neckline:p.price,target:lastLow?.price??null,size:c.high-p.price+avgR,
     markers:[{index:i,price:c.high,dir:'down'}],zone:{top:c.high,bottom:p.price},
     lines:[{from:pt(p.index,p.price),to:pt(i+8,p.price),dash:'5 4'}]}));
    break;
   }
   if(p.type==='low'&&c.low<p.price&&c.close>p.price&&loWick(c)>=.3*r){
    out.push(makeEvent(cs,{category:'liquidity',kind:'turtleSoupBullish',label:'Turtle Soup Sweep',direction:'bullish',
     startIndex:p.index,endIndex:i,confirmedAt:i,neckline:p.price,target:lastHigh?.price??null,size:p.price-c.low+avgR,
     markers:[{index:i,price:c.low,dir:'up'}],zone:{top:p.price,bottom:c.low},
     lines:[{from:pt(p.index,p.price),to:pt(i+8,p.price),dash:'5 4'}]}));
    break;
   }
  }
 }
 return out;
}

// ---- 5. Gap & imbalance (fresh only; fully filled boxes are removed) ----
function gapEvents(cs,avgR){
 const out=[],n=cs.length,seen=new Set();
 const add=(kind,label,direction,left,top,bottom,endIndex)=>{
  const key=kind+':'+left+':'+top.toFixed(8)+':'+bottom.toFixed(8);
  if(seen.has(key))return;seen.add(key);
  out.push(makeEvent(cs,{category:'gap',kind,label,direction,startIndex:left,endIndex,confirmedAt:endIndex,
   zones:[{fromIndex:left,toIndex:Math.min(n-1,endIndex+8),top,bottom}],zone:{top,bottom},size:top-bottom,
   target:direction==='bullish'?top+(top-bottom):direction==='bearish'?bottom-(top-bottom):null}));
 };
 for(let i=2;i<n;i++){
  // Bullish FVG: low[i] > high[i-2]. Filled when a later low reaches the bottom.
  if(cs[i].low>cs[i-2].high&&cs[i].low-cs[i-2].high>=.1*avgR){
   const top=cs[i].low,bottom=cs[i-2].high;let filled=-1,inv=-1;
   for(let k=i+1;k<n;k++){if(cs[k].close<bottom){inv=k;break}if(cs[k].low<=bottom){filled=k;break}}
   if(inv>0){ // closed through -> Inverse FVG (resistance) until price reclaims the top
    let reclaimed=false;for(let k=inv+1;k<n;k++)if(cs[k].high>=top){reclaimed=true;break}
    if(!reclaimed)add('inverseFvgBearish','Inverse FVG','bearish',i-1,top,bottom,inv);
   }else if(filled<0)add('fvgBullish','FVG','bullish',i-1,top,bottom,i);
  }
  if(cs[i].high<cs[i-2].low&&cs[i-2].low-cs[i].high>=.1*avgR){
   const top=cs[i-2].low,bottom=cs[i].high;let filled=-1,inv=-1;
   for(let k=i+1;k<n;k++){if(cs[k].close>top){inv=k;break}if(cs[k].high>=top){filled=k;break}}
   if(inv>0){
    let reclaimed=false;for(let k=inv+1;k<n;k++)if(cs[k].low<=bottom){reclaimed=true;break}
    if(!reclaimed)add('inverseFvgBullish','Inverse FVG','bullish',i-1,top,bottom,inv);
   }else if(filled<0)add('fvgBearish','FVG','bearish',i-1,top,bottom,i);
  }
 }
 for(let i=1;i<n;i++){ // Opening gap: open beyond prior range, unfilled back to prior close
  const p=cs[i-1],c=cs[i];
  if(c.open>p.high&&c.open-p.close>=.5*avgR){
   let filled=false;for(let k=i;k<n;k++)if(cs[k].low<=p.close){filled=true;break}
   if(!filled)add('openingGapBullish','Opening Gap','bullish',i,c.open,p.close,i);
  }else if(c.open<p.low&&p.close-c.open>=.5*avgR){
   let filled=false;for(let k=i;k<n;k++)if(cs[k].high>=p.close){filled=true;break}
   if(!filled)add('openingGapBearish','Opening Gap','bearish',i,p.close,c.open,i);
  }
 }
 // Single-source: S&D engine's active-zone FVG boxes merge in (deduped by geometry).
 try{
  for(const z of detectSnDZones(cs).active||[]){
   if(!z.fvg)continue;
   add(z.type==='demand'?'fvgBullish':'fvgBearish','FVG',z.type==='demand'?'bullish':'bearish',
    z.fvg.left,z.fvg.top,z.fvg.bottom,Math.min(n-1,z.fvg.left+2));
  }
 }catch{/* zones optional */}
 return out;
}

// ---- 6. Compression & wedge ----
function compressionEvents(cs,pivots,depth,avgR){
 const out=[];
 const push=(w,kind,label,direction,target,lines,size)=>out.push(makeEvent(cs,{category:'compression',kind,label,direction,
  startIndex:w[0].index,endIndex:w.at(-1).index,confirmedAt:w.at(-1).index+depth,points:w.map(pv),target,lines,size,
  markers:[{index:w.at(-1).index,price:w.at(-1).price,dir:direction==='bearish'?'down':'up'}]}));
 for(const w of windows(pivots,5)){
  const highs=w.filter(p=>p.type==='high'),lows=w.filter(p=>p.type==='low');
  if(highs.length<2||lows.length<2)continue;
  const hSlope=highs.at(-1).price-highs[0].price,lSlope=lows.at(-1).price-lows[0].price;
  const height=Math.max(...w.map(p=>p.price))-Math.min(...w.map(p=>p.price));
  const converge=(highs.at(-1).price-lows.at(-1).price)<.95*(highs[0].price-lows[0].price); // + slope test below = boundaries closing in
  const lines=[{from:pv(highs[0]),to:pt(w.at(-1).index+8,highs.at(-1).price),dash:null},
               {from:pv(lows[0]),to:pt(w.at(-1).index+8,lows.at(-1).price),dash:null}];
  if(height<1.2*avgR||!converge)continue;
  if(hSlope>.35*avgR&&lSlope>hSlope)push(w,'risingWedge','Rising Wedge','bearish',lows.at(-1).price-height,lines,height);
  else if(lSlope<-.35*avgR&&hSlope<lSlope)push(w,'fallingWedge','Falling Wedge','bullish',highs.at(-1).price+height,lines,height);
 }
 // Pennant: pole + converging consolidation no taller than half the pole.
 for(let i=0;i+5<pivots.length;i++){
  const poleSize=amp(pivots,i),up=pivots[i+1].type==='high',cons=pivots.slice(i+1,i+6);
  if(poleSize<2.5*avgR||pivots[i+1].index-pivots[i].index>12)continue;
  const highs=cons.filter(p=>p.type==='high'),lows=cons.filter(p=>p.type==='low');
  if(highs.length<2||lows.length<2)continue;
  const h0=highs[0].price-lows[0].price,h1=highs.at(-1).price-lows.at(-1).price;
  if(h0>.5*poleSize||h1>=.8*h0)continue;
  const w=pivots.slice(i,i+6),breakout=up?highs.at(-1).price:lows.at(-1).price;
  push(w,up?'pennantBullish':'pennantBearish','Pennant',up?'bullish':'bearish',breakout+(up?poleSize:-poleSize),
   [{from:pv(highs[0]),to:pt(w.at(-1).index+8,highs.at(-1).price),dash:null},
    {from:pv(lows[0]),to:pt(w.at(-1).index+8,lows.at(-1).price),dash:null}],poleSize);
 }
 // Rectangle: flat top/bottom, >=2 touches each side.
 for(const w of windows(pivots,5)){
  const highs=w.filter(p=>p.type==='high'),lows=w.filter(p=>p.type==='low');
  if(highs.length<2||lows.length<2)continue;
  const top=Math.max(...highs.map(p=>p.price)),bot=Math.min(...lows.map(p=>p.price)),height=top-bot;
  if(height<avgR)continue;
  if(Math.max(...highs.map(p=>p.price))-Math.min(...highs.map(p=>p.price))>.35*avgR)continue;
  if(Math.max(...lows.map(p=>p.price))-Math.min(...lows.map(p=>p.price))>.35*avgR)continue;
  push(w,'rectangle','Rectangle Range','neutral',null,
   [{from:pt(w[0].index,top),to:pt(w.at(-1).index+8,top),dash:null},
    {from:pt(w[0].index,bot),to:pt(w.at(-1).index+8,bot),dash:null}],height);
 }
 return out;
}

// ---- 7. Auto trendline & parallel channel (>=3 touches) ----
function trendlineEvents(cs,pivots,depth,avgR){
 const out=[],tol=.35*avgR,last=cs.at(-1);
 for(const type of ['low','high']){
  const pts=pivots.filter(p=>p.type===type).slice(-8);
  let best=null;
  for(let i=0;i<pts.length;i++)for(let k=i+2;k<pts.length;k++){
   const a=pts[i],b=pts[k];if(b.index-a.index<6)continue;
   const slope=(b.price-a.price)/(b.index-a.index);
   const touches=pts.filter(p=>p.index>=a.index&&p.index<=b.index&&Math.abs(p.price-(a.price+slope*(p.index-a.index)))<=tol);
   if(touches.length<3)continue;
   const score=touches.length*1000+b.index;
   if(!best||score>best.score)best={a,b,slope,touches,score};
  }
  if(!best)continue;
  const endIdx=cs.length-1+8,lineAt=x=>best.a.price+best.slope*(x-best.a.index);
  // Parallel channel through the most extreme opposite pivot inside the span.
  const opp=pivots.filter(p=>p.type!==type&&p.index>=best.a.index&&p.index<=best.b.index);
  const lines=[{from:pv(best.a),to:pt(endIdx,lineAt(endIdx)),dash:null}];
  let channel=null;
  if(opp.length){
   const extreme=type==='low'?opp.reduce((m,p)=>p.price>m.price?p:m):opp.reduce((m,p)=>p.price<m.price?p:m);
   const offset=extreme.price-lineAt(extreme.index);
   channel={from:pt(best.a.index,lineAt(best.a.index)+offset),to:pt(endIdx,lineAt(endIdx)+offset),dash:'5 4'};
   lines.push(channel);
  }
  const support=type==='low',nowLine=lineAt(cs.length-1);
  const broken=support?last.close<nowLine-tol:last.close>nowLine+tol;
  out.push(makeEvent(cs,{category:'trendline',kind:support?'trendlineSupport':'trendlineResistance',
   label:(channel?'Channel ':'Trendline ')+(support?'Support':'Resistance')+(broken?' · Breakout':''),
   direction:support?'bullish':'bearish',startIndex:best.a.index,endIndex:best.b.index,
   confirmedAt:best.b.index+depth,points:best.touches.map(pv),lines,size:Math.abs(best.b.price-best.a.price)+avgR,
   markers:broken?[{index:cs.length-1,price:last.close,dir:support?'down':'up'}]:[],
   target:channel?lineAt(cs.length-1)+(channel.from.price-lineAt(best.a.index)):null}));
 }
 return out;
}

// Main entry. opts: {sensitivity, settings (pattern prefs), history 1-3}
// Caps keep the chart clean: structural categories keep `history` latest, candle/gap
// keep 3/5/8. Direction filter: neutral patterns pass every filter.
export function detectPatterns(candles,{sensitivity='normal',settings=null,history=1}={}){
 const cs=Array.isArray(candles)?candles:[];
 const s=normalizePatternSettings(settings||{});
 if(cs.length<10)return [];
 const {pivots,depth}=detectSwingPivots(cs,{sensitivity});
 const avgR=averageRange(cs.slice(-120))||1;
 const cats=s.categories,all=[];
 if(cats.candlestick)all.push(...candlestickEvents(cs,avgR));
 if(cats.classic)all.push(...classicEvents(cs,pivots,depth,avgR));
 if(cats.harmonic)all.push(...harmonicEvents(cs,pivots,depth,avgR));
 if(cats.liquidity)all.push(...liquidityEvents(cs,pivots,depth,avgR));
 if(cats.gap)all.push(...gapEvents(cs,avgR));
 if(cats.compression)all.push(...compressionEvents(cs,pivots,depth,avgR));
 if(cats.trendline)all.push(...trendlineEvents(cs,pivots,depth,avgR));
 const h=[1,2,3].includes(history)?history:1;
 const capFor=cat=>(cat==='candlestick'||cat==='gap')?[3,5,8][h-1]:h;
 const byCat=new Map();
 for(const ev of all){
  if(s.direction!=='all'&&ev.direction!=='neutral'&&ev.direction!==s.direction)continue;
  if(ev.confirmedAt>cs.length-1&&s.closeLock)continue; // not yet knowable on closed bars
  if(!byCat.has(ev.category))byCat.set(ev.category,[]);
  byCat.get(ev.category).push(ev);
 }
 const out=[];
 for(const [cat,list] of byCat){
  list.sort((a,b)=>a.endIndex-b.endIndex||a.startIndex-b.startIndex);
  // Same kind overlapping windows: keep the latest of each kind first, then fill by recency.
  const kept=[],kinds=new Set();
  for(let i=list.length-1;i>=0&&kept.length<capFor(cat);i--){
   if(kinds.has(list[i].kind)&&kept.length>=Math.min(capFor(cat),2))continue;
   kinds.add(list[i].kind);kept.push(list[i]);
  }
  out.push(...kept);
 }
 return out.sort((a,b)=>a.endIndex-b.endIndex||a.category.localeCompare(b.category));
}
// Stage-3 surface: confirmed pattern events (direction + zone + time) for the
// Fibo+Pattern Confluence signal. Zone falls back to the pattern's price extent.
export function confirmedPatternEvents(candles,opts={}){
 return detectPatterns(candles,opts)
  .filter(ev=>ev.direction!=='neutral')
  .map(ev=>{
   const prices=[...ev.points.map(p=>p.price),...ev.markers.map(m=>m.price)];
   const zone=ev.zone||(prices.length?{top:Math.max(...prices),bottom:Math.min(...prices)}:null);
   return {kind:ev.kind,category:ev.category,label:ev.label,direction:ev.direction,
    time:ev.time,startIndex:ev.startIndex,endIndex:ev.endIndex,confirmedAt:ev.confirmedAt,
    quality:ev.quality,target:ev.target,neckline:ev.neckline,zone};
  });
}

// Anchor patch that snaps a pattern-scope drawing to its latest detected event
// (per-tool refactor). Returns {patch,event} or null. Anchors are {time,price};
// future indexes clamp to the last candle. Caller passes closed candles when the
// close-lock is ON (anti-repaint), same as detectPatterns.
export function patternTrackPatch(scopeId,candles,{sensitivity='normal',direction='all',closeLock=true,tools=null,history=1}={}){
 const cs=Array.isArray(candles)?candles:[];
 if(cs.length<10)return null;
 const cats=categoriesForScopes([scopeId],tools||{});
 const events=detectPatterns(cs,{sensitivity,settings:{direction,closeLock,categories:cats},history})
  .filter(ev=>eventInScope(ev,scopeId,tools?.[scopeId]));
 const ev=events.at(-1);
 const at=(index,price)=>({time:cs[Math.max(0,Math.min(cs.length-1,index))].time,price});
 if(!ev){
  // No exact pattern yet: master ON still snaps the drawing to the latest swing
  // pivots (approx, like the legacy finder); the overlay renders only detected
  // patterns, and tracking re-snaps to the real pattern once one confirms.
  const {pivots}=detectSwingPivots(cs,{sensitivity});
  if(pivots.length<2)return null;
  const patch={};
  if(scopeId==='fvg'){
   const [a,b]=pivots.slice(-2);
   patch.a=at(a.index,Math.max(a.price,b.price));patch.b=at(b.index,Math.min(a.price,b.price));
  }else if(scopeId==='trendline'||scopeId==='channel'){
   const [a,b]=pivots.slice(-2);
   patch.a=at(a.index,a.price);patch.b=at(b.index,b.price);
   if(scopeId==='channel')patch.c=at(b.index,a.price);
  }else{
   const need=scopeId==='harmonic'||scopeId==='liquidity'?5:4;
   const pts=pivots.slice(-need);
   while(pts.length<need)pts.unshift(pts[0]);
   pts.forEach((p,i)=>{patch[['a','b','c','d','e'][i]]=at(p.index,p.price)});
  }
  return {patch,event:null,approx:true};
 }
 const keys=['a','b','c','d','e'];
 const patch={};
 if(scopeId==='fvg'){
  const z=ev.zones?.[0]||ev.zone;if(!z)return null;
  patch.a=at(z.fromIndex??ev.startIndex,z.top);patch.b=at(z.toIndex??ev.endIndex,z.bottom);
 }else if(scopeId==='trendline'||scopeId==='channel'){
  const pts=ev.points||[];if(pts.length<2)return null;
  patch.a=at(pts[0].index,pts[0].price);patch.b=at(pts.at(-1).index,pts.at(-1).price);
  if(scopeId==='channel'){
   const ch=ev.lines?.[1];if(!ch)return null;
   patch.c=at(ch.from.index,ch.from.price);
  }
 }else{
  let pts=(ev.points||[]).slice();
  if(pts.length<2){
   const m=ev.markers?.[0];
   pts=[{index:ev.startIndex,price:cs[ev.startIndex]?.low},{index:ev.endIndex,price:m?.price??cs[ev.endIndex]?.high}];
  }
  const need=scopeId==='harmonic'||scopeId==='liquidity'?5:4;
  while(pts.length<need)pts.push(pts.at(-1));
  pts.slice(0,need).forEach((p,i)=>{patch[keys[i]]=at(p.index,p.price)});
 }
 return {patch,event:ev};
}
