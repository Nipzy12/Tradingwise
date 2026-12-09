// Bar Replay model (pure, no DOM). The replay position is ONE global cursor in UTC seconds (`replayCursorEpoch`),
// never an array index, so every timeframe can be cut at the same moment.
//
// Cursor semantics: cursor = exclusive END time of the revealed period. A bar is fully revealed when
// barEnd(bar) <= cursor. The bar with bar.time < cursor < barEnd(bar) is the "running" bar: it is rebuilt
// intra-bar from lower-timeframe bars that end at or before the cursor (no look-ahead). Example: cursor 10:25 on
// 15m reveals 10:00 and a running 10:15 bar made of the 5m bars 10:15 + 10:20.
import {parseTf,tfSeconds} from './timeframes.js';

export const REPLAY_SPEEDS=Object.freeze([0.5,1,2,3,5,10]);
// 1x = one bar per second; 10x = ten bars per second.
export const BASE_STEP_MS=1000;
export function stepDelay(speed){const s=REPLAY_SPEEDS.includes(Number(speed))?Number(speed):1;return Math.round(BASE_STEP_MS/s)}
export function normalizeSpeed(v){const n=Number(v);return REPLAY_SPEEDS.includes(n)?n:1}

// Step-forward interval (Tahap 3): one Step press advances the cursor by this much time.
// '1m' | '5m' | '15m' | '1h'. Default follows the chart timeframe when it is one of these.
export const STEP_INTERVALS=Object.freeze(['1m','5m','15m','1h']);
export const STEP_SECONDS=Object.freeze({'1m':60,'5m':300,'15m':900,'1h':3600});
export function normalizeStepInterval(v,fallback='1m'){return STEP_INTERVALS.includes(v)?v:(STEP_INTERVALS.includes(fallback)?fallback:'1m')}
export const stepSecondsFor=v=>STEP_SECONDS[normalizeStepInterval(v)]??60;
// Cursor after one step of `stepSeconds`: the end of the last bar fully revealed by
// cursor+stepSeconds (the target is an exclusive end: +5m from 10:15 reveals through
// 10:20, not 10:25). Falls back to the next bar end when the step is smaller than one
// bar (the step would otherwise stall inside the running bar).
export function cursorAfterStep(candles,tf,cursor,stepSeconds){
 const step=Number(stepSeconds);if(!(step>0)||!Number.isFinite(cursor))return null;
 const target=cursor+step,n=revealCount(candles,tf,target);
 if(n>0){const end=barEnd(candles[n-1].time,tf);if(end>cursor)return end}
 return nextCursor(candles,tf,cursor);
}

// Exclusive end of a bar that opened at `time` (months are calendar months, weeks 7 days, the rest fixed widths).
export function barEnd(time,tf){
 const p=parseTf(tf);if(!p||!p.seconds)return time+60;
 if(p.unit==='mo'){const d=new Date(time*1000);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+p.n,d.getUTCDate(),d.getUTCHours(),d.getUTCMinutes(),d.getUTCSeconds())/1000}
 return time+p.seconds;
}
// Number of bars fully revealed at `cursor` (bars are ascending, so their ends are ascending too).
export function revealCount(candles,tf,cursor){
 let lo=0,hi=candles.length;
 while(lo<hi){const m=(lo+hi)>>1;if(barEnd(candles[m].time,tf)<=cursor)lo=m+1;else hi=m}
 return lo;
}
// Last bar whose open time is <= t (or -1).
export function indexAtOrBefore(candles,t){
 let lo=0,hi=candles.length-1,ans=-1;
 while(lo<=hi){const m=(lo+hi)>>1;if(candles[m].time<=t){ans=m;lo=m+1}else hi=m-1}
 return ans;
}

// Lower-timeframe bars that lie inside [from, to): open >= from and end <= to. `sources` = [{tf, candles}].
// Prefers the largest timeframe whose bars reach exactly `to`; returns {bars, tf} or null.
export function lowerBars(sources,from,to){
 const list=(sources||[]).filter(s=>s&&Array.isArray(s.candles)&&s.candles.length&&tfSeconds(s.tf)).sort((a,b)=>tfSeconds(b.tf)-tfSeconds(a.tf));
 for(const s of list){
  const i0=Math.max(0,indexAtOrBefore(s.candles,from-1)+1);const bars=[];
  for(let i=i0;i<s.candles.length;i++){const b=s.candles[i];if(b.time<from)continue;if(barEnd(b.time,s.tf)>to)break;bars.push(b)}
  if(bars.length&&barEnd(bars.at(-1).time,s.tf)===to)return {bars,tf:s.tf};
 }
 return null;
}
// Combine bars into one OHLCV bar (time = first bar's time unless given).
export function combine(bars,time=bars[0]?.time){
 if(!bars.length)return null;let high=-Infinity,low=Infinity,volume=0,hasVol=false;
 for(const b of bars){if(b.high>high)high=b.high;if(b.low<low)low=b.low;if(Number.isFinite(b.volume)){volume+=b.volume;hasVol=true}}
 return {time,open:bars[0].open,high,low,close:bars.at(-1).close,...(hasVol?{volume}:{})};
}

// Bars visible at `cursor`: fully revealed bars plus, when possible, the running bar rebuilt from lower timeframes.
// Returns {bars, partial: 'none'|'built'|'missing', running:{time,end}|null}.
export function sliceAt(candles,tf,cursor,lower=[]){
 const n=revealCount(candles,tf,cursor);const bars=candles.slice(0,n).map(b=>b.isOpen?{...b,isOpen:false}:b);
 const next=candles[n];
 if(!next||next.time>=cursor)return {bars,partial:'none',running:null};
 const running={time:next.time,end:barEnd(next.time,tf)};
 const sub=lowerBars(lower,next.time,cursor);
 if(!sub)return {bars,partial:'missing',running};
 bars.push({...combine(sub.bars,next.time),isOpen:true,replayPartial:true});
 return {bars,partial:'built',running,from:sub.tf};
}

// Next cursor after one step on `tf`: the end of the first bar that is not fully revealed yet (null = end of data).
export function nextCursor(candles,tf,cursor){const n=revealCount(candles,tf,cursor);return n<candles.length?barEnd(candles[n].time,tf):null}
// Cursor that makes candles[i] the last revealed bar.
export function cursorForIndex(candles,tf,i){const b=candles[Math.max(0,Math.min(candles.length-1,i))];return b?barEnd(b.time,tf):null}
// Cursor for a chosen moment: the bar containing `t` becomes the last revealed bar. null when t precedes the data.
export function cursorForTime(candles,tf,t){const i=indexAtOrBefore(candles,t);return i<0?null:barEnd(candles[i].time,tf)}
// Random start that leaves history on the left and bars to play on the right.
export function randomIndex(n,rand=Math.random){
 if(!(n>=20))return null;
 const lo=Math.max(10,Math.floor(n*0.15)),hi=Math.max(lo,n-1-Math.max(10,Math.floor(n*0.2)));
 return lo+Math.min(hi-lo,Math.floor(rand()*(hi-lo+1)));
}

// Price path revealed between two cursors, as chronological OHLC segments for order execution.
// `bars` = what is visible at `next` (sliceAt(...).bars). A bar fully inside (prev, next] is one segment; a bar that
// straddles `prev` (we were mid-bar) uses lower-timeframe bars for its new part when available, otherwise the bar
// as a whole (approx=true: movement from before `prev` may be included).
export function segmentsBetween({prev,next,bars,tf,lower=[]}){
 const segments=[];let approx=false;
 for(const b of bars){
  if(b.time>=next)break;
  const end=b.replayPartial?next:barEnd(b.time,tf);
  if(end<=prev)continue;
  if(b.time>=prev&&end<=next){segments.push({time:b.time,end,open:b.open,high:b.high,low:b.low,close:b.close});continue}
  const from=Math.max(prev,b.time),to=Math.min(next,end);
  const sub=lowerBars(lower,from,to);
  if(sub){for(const s of sub.bars)segments.push({time:s.time,end:barEnd(s.time,sub.tf),open:s.open,high:s.high,low:s.low,close:s.close});continue}
  approx=true;segments.push({time:from,end:to,open:b.open,high:b.high,low:b.low,close:b.close});
 }
 return {segments,approx};
}

// Lower timeframe to fetch for a running bar [start, cursor): largest candidate that tiles the span exactly.
export const INTRABAR_CANDIDATES=Object.freeze(['1m','3m','5m','15m','30m','1h','2h','4h','1d']);
export function intrabarTf(tf,start,cursor,available=()=>true){
 const sec=tfSeconds(tf);if(!sec)return null;const span=cursor-start;if(!(span>0))return null;
 const list=INTRABAR_CANDIDATES.filter(c=>{const s=tfSeconds(c);return s<sec&&span%s===0&&start%s===0&&available(c)});
 return list.at(-1)||null;
}
// Merge two ascending candle lists by time (later list wins on equal times).
export function mergeByTime(a,b){const m=new Map();for(const x of a||[])m.set(x.time,x);for(const x of b||[])m.set(x.time,x);return [...m.values()].sort((x,y)=>x.time-y.time)}
