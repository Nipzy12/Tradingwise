// Chart types for the header "Jenis chart" menu: catalogue, mini icons and pure data transforms.
// Everything here is display-only; provider OHLC stays the source for alerts, drawings, indicators and backtests.
// No tick / trade data is available in Tradingwise, so footprint, TPO and session volume profile are estimates
// built from each bar's OHLC + volume (labelled "perkiraan" in the UI).

export const CHART_TYPE_GROUPS=Object.freeze([
 [['bars','Bar'],['candles','Candle'],['hollow','Candle Kosong'],['volcandles','Candle Volume']],
 [['line','Garis'],['linemarkers','Garis dengan penanda'],['step','Garis tahap'],['area','Area'],['hlcarea','Area HLC'],['baseline','Garis dasar']],
 [['columns','Kolom'],['highlow','High-low']],
 [['footprint','Jejak volume'],['tpo','Peluang Harga Waktu'],['svp','Profil volume sesi']],
 [['heikin','Heikin Ashi'],['renko','Renko'],['linebreak','Garis Jeda'],['kagi','Kagi'],['pnf','Poin & Figur'],['range','Rentang']]
]);
export const CHART_TYPE_LIST=Object.freeze(CHART_TYPE_GROUPS.flat().map(([id,label])=>({id,label})));
export const CHART_TYPE_IDS=Object.freeze(CHART_TYPE_LIST.map(t=>t.id));
export const CHART_TYPE_LABEL=Object.freeze(Object.fromEntries(CHART_TYPE_LIST.map(t=>[t.id,t.label])));
// Bricks / columns that do not map one-to-one onto time bars.
export const NON_TIME_TYPES=Object.freeze(['renko','linebreak','kagi','pnf','range']);
export const ESTIMATED_TYPES=Object.freeze(['footprint','tpo','svp']);
export function isTimeBased(type){return !NON_TIME_TYPES.includes(type)}
export function normalizeChartType(type){return CHART_TYPE_IDS.includes(type)?type:'candles'}

// 18x18 mini icons, own artwork (stroke = currentColor).
export const CHART_TYPE_ICONS=Object.freeze({
 bars:'<path d="M5 3v12M3 6h2M5 11h2M12 4v11M10 12h2M12 7h2"/>',
 candles:'<path d="M5 2v14M12 3v13"/><rect x="3" y="5" width="4" height="7" fill="currentColor"/><rect x="10" y="6" width="4" height="6"/>',
 hollow:'<path d="M5 2v3M5 12v4M12 3v3M12 12v4"/><rect x="3" y="5" width="4" height="7"/><rect x="10" y="6" width="4" height="6" fill="currentColor"/>',
 volcandles:'<path d="M4 3v12M12 2v14"/><rect x="2.5" y="6" width="3" height="6" fill="currentColor"/><rect x="9" y="5" width="6" height="8" fill="currentColor" opacity=".55"/>',
 line:'<path d="M2 13l4-5 4 3 6-7"/>',
 linemarkers:'<path d="M2 13l4-5 4 3 6-7"/><circle cx="6" cy="8" r="1.6" fill="currentColor"/><circle cx="10" cy="11" r="1.6" fill="currentColor"/><circle cx="16" cy="4" r="1.6" fill="currentColor"/>',
 step:'<path d="M2 13h4V8h4v3h3V4h3"/>',
 area:'<path d="M2 13l4-5 4 3 6-7"/><path d="M2 13l4-5 4 3 6-7v12H2z" fill="currentColor" opacity=".3" stroke="none"/>',
 hlcarea:'<path d="M2 9l4-4 4 2 6-5M2 15l4-3 4 2 6-4"/><path d="M2 9l4-4 4 2 6-5v8l-6 4-4-2-4 3z" fill="currentColor" opacity=".3" stroke="none"/>',
 baseline:'<path d="M2 9h14" stroke-dasharray="2 2"/><path d="M2 12l4-6 4 6 6-9"/>',
 columns:'<path d="M3 16V9M7 16V6M11 16v-5M15 16V3" stroke-width="2.6"/>',
 highlow:'<path d="M4 4v10M9 2v10M14 6v9" stroke-width="2.6"/>',
 footprint:'<rect x="2" y="3" width="6" height="12"/><rect x="10" y="3" width="6" height="12"/><path d="M2 7h6M2 11h6M10 7h6M10 11h6"/>',
 tpo:'<path d="M3 4h2M3 7h6M3 10h9M3 13h5M3 16h2"/><path d="M15 3v13"/>',
 svp:'<path d="M15 2v14"/><path d="M15 4H11M15 7H7M15 10H4M15 13H9" stroke-width="2"/>',
 heikin:'<path d="M5 2v14M12 4v12"/><rect x="3" y="5" width="4" height="7" fill="currentColor"/><rect x="10" y="7" width="4" height="6" fill="currentColor" opacity=".55"/>',
 renko:'<rect x="2" y="11" width="4" height="4"/><rect x="6" y="7" width="4" height="4"/><rect x="10" y="3" width="4" height="4" fill="currentColor"/>',
 linebreak:'<rect x="2" y="9" width="3.5" height="6"/><rect x="5.5" y="5" width="3.5" height="4"/><rect x="9" y="7" width="3.5" height="7" fill="currentColor"/><rect x="12.5" y="2" width="3.5" height="6"/>',
 kagi:'<path d="M3 15V8h4v5h4V3h4v8" />',
 pnf:'<path d="M3 3l3 3M6 3L3 6M3 8l3 3M6 8l-3 3"/><circle cx="12" cy="6" r="2"/><circle cx="12" cy="11" r="2"/>',
 range:'<path d="M4 9v6M9 5v6M14 2v6" stroke-width="2.4"/><path d="M2 12h4M7 8h4M12 5h4"/>'
});

const finite=v=>Number.isFinite(v);
// Wilder ATR. Returns an array aligned with candles (null until enough bars).
export function atrSeries(candles,period=14){
 const out=new Array(candles.length).fill(null);let atr=null,sum=0;
 for(let i=0;i<candles.length;i++){
  const c=candles[i],p=candles[i-1];
  const tr=p?Math.max(c.high-c.low,Math.abs(c.high-p.close),Math.abs(c.low-p.close)):c.high-c.low;
  if(i<period){sum+=tr;if(i===period-1){atr=sum/period;out[i]=atr}}
  else{atr=(atr*(period-1)+tr)/period;out[i]=atr}
 }
 return out;
}
export function lastAtr(candles,period=14){const a=atrSeries(candles,period);for(let i=a.length-1;i>=0;i--)if(finite(a[i]))return a[i];return null}
// Round a box / range size to two significant digits so it reads well and stays stable between ticks.
export function niceSize(v){if(!(v>0))return null;const p=Math.pow(10,Math.floor(Math.log10(v))-1);return Number((Math.round(v/p)*p).toPrecision(12))}
// Box size from ATR(14) of completed bars (the forming bar is ignored so live ticks do not resize the bricks).
export function autoBoxSize(candles,period=14){
 const done=candles.length>period+1?candles.slice(0,-1):candles;
 const a=lastAtr(done,period);
 const ref=done.at(-1)?.close;
 return niceSize(a>0?a:Math.abs(ref||1)*0.005)||1;
}
// Strictly increasing times for derived bricks: each brick takes the time of the bar that completed it,
// pushed forward one second when several bricks complete on the same bar.
export function uniqueTimes(items){let prev=-Infinity;for(const it of items){const t=Math.max(Math.floor(it.time),prev+1);it.time=t;prev=t}return items}

export function heikinAshi(candles){
 let previous=null;
 return candles.map(bar=>{const close=(bar.open+bar.high+bar.low+bar.close)/4,open=previous?(previous.open+previous.close)/2:(bar.open+bar.close)/2;
  const next={...bar,open,close,high:Math.max(bar.high,open,close),low:Math.min(bar.low,open,close)};previous=next;return next});
}

// Classic close-based Renko: a new brick needs a move of one box in the trend direction, two boxes to reverse.
export function renko(candles,box){
 const out=[];if(!candles.length||!(box>0))return out;
 const eps=box*1e-9,ref=Math.floor(candles[0].close/box+1e-9)*box;
 let last=null;
 const push=(open,close,time,source)=>{last={open,close,dir:close>open?1:-1};out.push({time,open,close,high:Math.max(open,close),low:Math.min(open,close),dir:last.dir,source})};
 for(let i=0;i<candles.length;i++){
  const c=candles[i],p=c.close;let guard=0;
  while(guard++<10000){
   if(!last){if(p>=ref+box-eps)push(ref,ref+box,c.time,i);else if(p<=ref-box+eps)push(ref,ref-box,c.time,i);else break;continue}
   if(last.dir===1){if(p>=last.close+box-eps)push(last.close,last.close+box,c.time,i);else if(p<=last.open-box+eps)push(last.open,last.open-box,c.time,i);else break}
   else{if(p<=last.close-box+eps)push(last.close,last.close-box,c.time,i);else if(p>=last.open+box-eps)push(last.open,last.open+box,c.time,i);else break}
  }
 }
 return uniqueTimes(out);
}

// N-line break (default 3) on closes: continue on a new close beyond the last line,
// reverse only when the close breaks the extreme of the last N lines.
export function lineBreak(candles,lines=3){
 const out=[];if(!candles.length)return out;
 let start=candles[0].close;
 for(let i=1;i<candles.length;i++){
  const c=candles[i],p=c.close,last=out.at(-1);
  if(!last){if(p!==start)out.push({time:c.time,open:start,close:p,dir:p>start?1:-1,source:i});continue}
  const recent=out.slice(-lines),hi=Math.max(...recent.map(l=>Math.max(l.open,l.close))),lo=Math.min(...recent.map(l=>Math.min(l.open,l.close)));
  if(last.dir===1){if(p>last.close)out.push({time:c.time,open:last.close,close:p,dir:1,source:i});else if(p<lo)out.push({time:c.time,open:last.open,close:p,dir:-1,source:i})}
  else{if(p<last.close)out.push({time:c.time,open:last.close,close:p,dir:-1,source:i});else if(p>hi)out.push({time:c.time,open:last.open,close:p,dir:1,source:i})}
 }
 for(const l of out){l.high=Math.max(l.open,l.close);l.low=Math.min(l.open,l.close)}
 return uniqueTimes(out);
}

// Kagi on closes. Each line runs from `from` to `to`; it reverses when price moves `reversal` against it.
// Thickness: yang (thick) after price rises above the previous shoulder, yin (thin) after it falls below the
// previous waist; `segments` split a line where the thickness changes.
export function kagi(candles,reversal){
 const lines=[];if(!candles.length||!(reversal>0))return lines;
 const start=candles[0].close;let dir=0,ext=start,extTime=candles[0].time;const turns=[{price:start,time:candles[0].time}];
 for(let i=1;i<candles.length;i++){
  const p=candles[i].close,t=candles[i].time;
  if(dir===0){if(p-start>=reversal){dir=1;ext=p;extTime=t}else if(start-p>=reversal){dir=-1;ext=p;extTime=t}continue}
  if(dir===1){if(p>ext){ext=p;extTime=t}else if(ext-p>=reversal){turns.push({price:ext,time:extTime});dir=-1;ext=p;extTime=t}}
  else{if(p<ext){ext=p;extTime=t}else if(p-ext>=reversal){turns.push({price:ext,time:extTime});dir=1;ext=p;extTime=t}}
 }
 if(dir!==0)turns.push({price:ext,time:extTime});
 let thick=null;
 for(let i=0;i+1<turns.length;i++){
  const from=turns[i].price,to=turns[i+1].price,up=to>from;
  if(thick===null)thick=up;
  const prev=i>0?turns[i-1].price:null,segments=[];
  if(up&&!thick&&prev!==null&&to>prev){segments.push({from,to:prev,thick:false},{from:prev,to,thick:true});thick=true}
  else if(!up&&thick&&prev!==null&&to<prev){segments.push({from,to:prev,thick:true},{from:prev,to,thick:false});thick=false}
  else segments.push({from,to,thick});
  lines.push({time:turns[i+1].time,from,to,dir:up?1:-1,thick,segments,open:from,close:to,high:Math.max(from,to),low:Math.min(from,to)});
 }
 return uniqueTimes(lines);
}

// Point & Figure on closes: X columns rise, O columns fall; a new column needs `reversal` boxes against the current one.
// The last (forming) column is included.
export function pointFigure(candles,box,reversal=3){
 const cols=[];if(!candles.length||!(box>0))return cols;
 const fl=v=>Math.floor(v/box+1e-9)*box,ce=v=>Math.ceil(v/box-1e-9)*box,ref=fl(candles[0].close);
 let col=null;
 for(let i=0;i<candles.length;i++){
  const p=candles[i].close,t=candles[i].time;
  if(!col){if(p>=ref+box)col={dir:1,bottom:ref+box,top:fl(p),time:t};else if(p<=ref-box)col={dir:-1,top:ref-box,bottom:ce(p),time:t};continue}
  if(col.dir===1){if(fl(p)>col.top){col.top=fl(p);col.time=t}else if(p<=col.top-reversal*box){cols.push(col);col={dir:-1,top:col.top-box,bottom:ce(p),time:t}}}
  else{if(ce(p)<col.bottom){col.bottom=ce(p);col.time=t}else if(p>=col.bottom+reversal*box){cols.push(col);col={dir:1,bottom:col.bottom+box,top:fl(p),time:t}}}
 }
 if(col)cols.push(col);
 for(const c of cols){c.boxes=Math.round((c.top-c.bottom)/box)+1;c.high=c.top;c.low=c.bottom;c.open=c.dir===1?c.bottom:c.top;c.close=c.dir===1?c.top:c.bottom;c.box=box}
 return uniqueTimes(cols);
}

// Range bars: a bar closes as soon as its high-low span reaches `range`. Without ticks each source bar is walked
// along an assumed path open → low → high → close (bullish) or open → high → low → close (bearish).
export function rangeBars(candles,range){
 const out=[];if(!candles.length||!(range>0))return out;
 const eps=range*1e-9;let bar=null;
 const startBar=(price,time)=>({time,open:price,high:price,low:price,close:price});
 const walk=(to,time)=>{
  let guard=0;
  while(guard++<100000){
   if(to>bar.close){const cap=bar.low+range;if(to>=cap-eps){bar.high=cap;bar.close=cap;bar.time=time;out.push(bar);bar=startBar(cap,time);if(Math.abs(to-cap)<=eps)return;continue}bar.high=Math.max(bar.high,to);bar.close=to;return}
   if(to<bar.close){const cap=bar.high-range;if(to<=cap+eps){bar.low=cap;bar.close=cap;bar.time=time;out.push(bar);bar=startBar(cap,time);if(Math.abs(to-cap)<=eps)return;continue}bar.low=Math.min(bar.low,to);bar.close=to;return}
   return;
  }
 };
 for(const c of candles){
  if(!bar)bar=startBar(c.open,c.time);
  const path=c.close>=c.open?[c.open,c.low,c.high,c.close]:[c.open,c.high,c.low,c.close];
  for(const p of path)walk(p,c.time);
 }
 // forming bar (still growing)
 if(bar&&out.at(-1)!==bar&&(bar.high>bar.low||!out.length))out.push({...bar,time:candles.at(-1).time,forming:true});
 return uniqueTimes(out.map(b=>({...b})));
}

// Hex colour + alpha (0..1) → #rrggbbaa.
export function withAlpha(hex,alpha){const a=Math.round(Math.max(0,Math.min(1,alpha))*255).toString(16).padStart(2,'0');return /^#[0-9a-f]{6}$/i.test(hex)?hex+a:hex}
// Candle opacity by relative volume (volume / 20-bar average). Bars without volume stay fully opaque.
export function volumeAlpha(candles,i,lookback=20){
 const v=candles[i]?.volume;if(!(v>0))return 1;
 let sum=0,n=0;for(let k=Math.max(0,i-lookback+1);k<=i;k++){const x=candles[k].volume;if(x>0){sum+=x;n++}}
 const avg=n?sum/n:v,ratio=v/avg;
 return Math.max(0.28,Math.min(1,0.25+0.45*ratio));
}

// Close location: share of a bar's volume estimated as buying (1 = closed at the high).
export function buyShare(bar){const r=bar.high-bar.low;if(!(r>0))return .5;return Math.max(0,Math.min(1,(bar.close-bar.low)/r))}
// Spread a bar's weight evenly over its high-low range into the given price bins (by overlap).
export function spreadOverBins(low,high,weight,binLow,binSize,count,target){
 if(!(weight>0)||!(binSize>0))return target;
 if(!(high>low)){const k=Math.min(count-1,Math.max(0,Math.floor((low-binLow)/binSize)));target[k]+=weight;return target}
 const first=Math.max(0,Math.floor((low-binLow)/binSize)),last=Math.min(count-1,Math.floor((high-binLow)/binSize-1e-9));
 for(let k=first;k<=last;k++){const a=Math.max(low,binLow+k*binSize),b=Math.min(high,binLow+(k+1)*binSize);if(b>a)target[k]+=weight*(b-a)/(high-low)}
 return target;
}
// Estimated footprint for one bar: `rows` price levels with buy / sell volume.
export function footprintBar(bar,rows=8){
 const size=(bar.high-bar.low)/rows||0,vol=bar.volume>0?bar.volume:0,share=buyShare(bar);
 const total=spreadOverBins(bar.low,bar.high,vol,bar.low,size||1,size?rows:1,new Array(size?rows:1).fill(0));
 return total.map((v,k)=>({low:bar.low+k*size,high:bar.low+(k+1)*size,buy:v*share,sell:v*(1-share)}));
}
// Session length (seconds) for profiles: intraday bars → 1 day, daily → 1 week, weekly → ~1 month.
export function sessionSeconds(tfSeconds){return tfSeconds<86400?86400:tfSeconds<604800?604800:2629800}
export function sessionKey(time,length){
 if(length===604800)return Math.floor((time-345600)/604800); // weeks starting Monday 00:00 UTC
 if(length===2629800){const d=new Date(time*1000);return d.getUTCFullYear()*12+d.getUTCMonth()}
 return Math.floor(time/length);
}
export function groupSessions(candles,tfSeconds){
 const len=sessionSeconds(tfSeconds),out=[];let cur=null;
 candles.forEach((c,i)=>{const k=sessionKey(c.time,len);if(!cur||cur.key!==k){cur={key:k,startIndex:i,endIndex:i};out.push(cur)}else cur.endIndex=i});
 return out;
}
// Session volume profile (estimate): volume spread over each bar's range. When the feed has no volume, every bar
// counts as 1 (time-at-price) and `byVolume` is false. Includes POC and the 70 % value area.
export function sessionProfile(candles,startIndex,endIndex,rows=24){
 let low=Infinity,high=-Infinity,hasVol=false;
 for(let i=startIndex;i<=endIndex;i++){const c=candles[i];low=Math.min(low,c.low);high=Math.max(high,c.high);if(c.volume>0)hasVol=true}
 if(!(high>=low))return null;
 const size=(high-low)/rows||Math.abs(high)*1e-4||1,bins=new Array(rows).fill(0);
 for(let i=startIndex;i<=endIndex;i++){const c=candles[i];spreadOverBins(c.low,c.high,hasVol?c.volume||0:1,low,size,rows,bins)}
 const total=bins.reduce((a,b)=>a+b,0);let poc=0;bins.forEach((v,k)=>{if(v>bins[poc])poc=k});
 let lo=poc,hi=poc,acc=bins[poc];
 while(total>0&&acc<total*.7&&(lo>0||hi<rows-1)){const down=lo>0?bins[lo-1]:-1,up=hi<rows-1?bins[hi+1]:-1;if(up>=down){hi++;acc+=bins[hi]}else{lo--;acc+=bins[lo]}}
 return {startIndex,endIndex,low,high,size,bins,poc,valLow:lo,valHigh:hi,total,byVolume:hasVol};
}
export const TPO_LETTERS='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
// TPO profile (estimate): the session is cut into periods (30 min, or one bar when bars are longer);
// each price row lists the period letters whose range touched it.
export function tpoProfile(candles,startIndex,endIndex,tfSeconds,rows=24){
 let low=Infinity,high=-Infinity;for(let i=startIndex;i<=endIndex;i++){low=Math.min(low,candles[i].low);high=Math.max(high,candles[i].high)}
 if(!(high>=low))return null;
 const size=(high-low)/rows||Math.abs(high)*1e-4||1,period=Math.max(tfSeconds,1800),t0=candles[startIndex].time;
 const periods=[];
 for(let i=startIndex;i<=endIndex;i++){const k=Math.floor((candles[i].time-t0)/period);const p=periods[k]||(periods[k]={low:Infinity,high:-Infinity});p.low=Math.min(p.low,candles[i].low);p.high=Math.max(p.high,candles[i].high)}
 const letters=Array.from({length:rows},()=>[]);
 periods.forEach((p,k)=>{if(!p)return;const a=Math.max(0,Math.floor((p.low-low)/size)),b=Math.min(rows-1,Math.floor((p.high-low)/size-1e-9));for(let r=a;r<=b;r++)letters[r].push(TPO_LETTERS[k%TPO_LETTERS.length])});
 let poc=0;letters.forEach((l,r)=>{if(l.length>letters[poc].length)poc=r});
 return {startIndex,endIndex,low,high,size,letters,poc,periods:periods.filter(Boolean).length};
}

// Series data for the main series of each type. `params` carries the fixed box/range size for derived types.
export function seriesData(candles,type,{params={},upColor='#089981',downColor='#f23645'}={}){
 switch(type){
  case 'line':case 'linemarkers':case 'step':case 'area':case 'baseline':case 'hlcarea':return candles.map(c=>({time:c.time,value:c.close}));
  case 'columns':return candles.map((c,i)=>({time:c.time,value:c.close,color:withAlpha(i&&c.close<candles[i-1].close?downColor:upColor,.75)}));
  case 'volcandles':return candles.map((c,i)=>{const col=withAlpha(c.close>=c.open?upColor:downColor,volumeAlpha(candles,i));return {time:c.time,open:c.open,high:c.high,low:c.low,close:c.close,color:col,wickColor:col,borderColor:col}});
  case 'heikin':return heikinAshi(candles).map(({time,open,high,low,close})=>({time,open,high,low,close}));
  case 'renko':return renko(candles,params.box).map(({time,open,high,low,close})=>({time,open,high,low,close}));
  case 'linebreak':return lineBreak(candles,params.lines||3).map(({time,open,high,low,close})=>({time,open,high,low,close}));
  case 'range':return rangeBars(candles,params.range).map(({time,open,high,low,close})=>({time,open,high,low,close}));
  case 'kagi':return kagi(candles,params.reversal).map(l=>({time:l.time,value:l.to}));
  case 'pnf':return pointFigure(candles,params.box,params.reversal||3).map(c=>({time:c.time,value:c.close}));
  default:return candles.map(({time,open,high,low,close})=>({time,open,high,low,close}));
 }
}
// Derived items (with extra drawing fields) for types drawn by a primitive.
export function derivedItems(candles,type,params={}){
 if(type==='kagi')return kagi(candles,params.reversal);
 if(type==='pnf')return pointFigure(candles,params.box,params.reversal||3);
 return null;
}
// Fixed parameters for derived types, computed once per data load from completed bars.
export function deriveParams(candles,type){
 if(!NON_TIME_TYPES.includes(type))return {};
 const box=autoBoxSize(candles);
 if(type==='renko')return {box};
 if(type==='pnf')return {box,reversal:3};
 if(type==='kagi')return {reversal:box};
 if(type==='range')return {range:box};
 return {lines:3};
}
// Tick / range timeframes already are non-time bars: brick types (Renko, Line Break, Kagi, P&F, ATR "Rentang") and the
// session profiles (TPO, session volume profile) would be computed on synthetic times, so they fall back to candles
// there. The saved chart type is kept and comes back on a time-based interval.
export const SYNTHETIC_BLOCKED_TYPES=Object.freeze([...NON_TIME_TYPES,'tpo','svp']);
export function effectiveChartType(type,synthetic){return synthetic&&SYNTHETIC_BLOCKED_TYPES.includes(type)?'candles':normalizeChartType(type)}
