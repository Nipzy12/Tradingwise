// Client-side candle aggregation (pure, no DOM, no network).
// - resampleCandles: base OHLCV -> any time tf (45m from 15m, 3h from 1h, 3M from 1M or 1d, W from 1d ...)
// - BucketAggregator: live base candles -> the forming aggregated candle (feeds series.update())
// - SecondBucketer / TickCounter / RangeBuilder: raw ticks/trades -> bars for DETIK / TICK / RENTANG
// Tick and range bars use synthetic sequential times (SYNTHETIC_T0 + n) so Lightweight Charts never sees two bars
// with the same time; the real time of the bar's first tick is kept in `realTime` (axis labels use it).
import {parseTf,bucketStart} from './timeframes.js';

export const SYNTHETIC_T0=1_000_000_000;
const num=x=>Number.isFinite(x)?x:0;

// Group ascending base candles into `tf` buckets. With dropPartialFirst the first bucket is removed when its first
// base candle does not start at the bucket start (the provider page began mid-bucket, so the bar would be incomplete).
export function resampleCandles(bars,tf,{dropPartialFirst=false}={}){
 const p=parseTf(tf);if(!p||p.synthetic||!Array.isArray(bars))return [];
 const out=[];let cur=null,firstBase=null;
 for(const b of bars){
  if(!b||!Number.isFinite(b.time))continue;
  const t=bucketStart(b.time,p.id);
  if(cur&&t===cur.time){cur.high=Math.max(cur.high,b.high);cur.low=Math.min(cur.low,b.low);cur.close=b.close;cur.volume+=num(b.volume);cur.isOpen=Boolean(b.isOpen);continue}
  if(cur&&t<cur.time)continue; // out of order
  cur={time:t,open:b.open,high:b.high,low:b.low,close:b.close,volume:num(b.volume),isOpen:Boolean(b.isOpen)};
  if(!out.length)firstBase=b.time;
  out.push(cur);
 }
 if(dropPartialFirst&&out.length>1&&firstBase>out[0].time)out.shift();
 return out;
}

// Live aggregation. Base candles for the same base time replace each other (a forming base candle is re-sent with
// new OHLCV), so the bucket is rebuilt from its parts on every push.
export class BucketAggregator{
 constructor(tf){this.tf=parseTf(tf)?.id;this.time=null;this.parts=new Map()}
 // Seed from history so the first live update keeps the earlier part of the current bucket.
 seed(baseBars){
  this.parts.clear();this.time=null;const last=baseBars?.at?.(-1);if(!last)return;
  this.time=bucketStart(last.time,this.tf);
  for(const b of baseBars)if(bucketStart(b.time,this.tf)===this.time)this.parts.set(b.time,b);
 }
 push(base){
  if(!base||!Number.isFinite(base.time))return null;
  const t=bucketStart(base.time,this.tf);if(t===null)return null;
  if(this.time!==null&&t<this.time)return null; // late candle of an older bucket
  if(t!==this.time){this.time=t;this.parts.clear()}
  this.parts.set(base.time,base);
  const list=[...this.parts.values()].sort((a,b)=>a.time-b.time);
  const bar={time:t,open:list[0].open,high:-Infinity,low:Infinity,close:list.at(-1).close,volume:0,isOpen:Boolean(list.at(-1).isOpen)};
  for(const b of list){bar.high=Math.max(bar.high,b.high);bar.low=Math.min(bar.low,b.low);bar.volume+=num(b.volume)}
  return bar;
 }
}

// ---------- tick based builders ----------
// A tick is {time: seconds (may be fractional), price, volume?}. push() returns the bars that changed, oldest first
// (a closed bar followed by the new forming bar when a boundary is crossed).
const validTick=t=>t&&Number.isFinite(t.time)&&Number.isFinite(t.price)&&t.price>0;

export class SecondBucketer{
 constructor(seconds,{tickVolume=false}={}){this.n=Math.max(1,Math.floor(seconds));this.cur=null;this.count=0;this.tickVolume=tickVolume}
 push(tick){
  if(!validTick(tick))return [];
  const t=Math.floor(Math.floor(tick.time)/this.n)*this.n,v=this.tickVolume?1:num(tick.volume);
  if(this.cur&&t<this.cur.time)return [];
  this.count++;
  if(this.cur&&t===this.cur.time){const c=this.cur;c.high=Math.max(c.high,tick.price);c.low=Math.min(c.low,tick.price);c.close=tick.price;c.volume+=v;c.ticks++;return [{...c}]}
  const out=[];if(this.cur)out.push({...this.cur,isOpen:false});
  this.cur={time:t,open:tick.price,high:tick.price,low:tick.price,close:tick.price,volume:v,ticks:1,isOpen:true};
  out.push({...this.cur});return out;
 }
}

export class TickCounter{
 constructor(n,{start=SYNTHETIC_T0,tickVolume=false}={}){this.n=Math.max(1,Math.floor(n));this.seq=start-1;this.cur=null;this.count=0;this.tickVolume=tickVolume}
 push(tick){
  if(!validTick(tick))return [];
  this.count++;const v=this.tickVolume?1:num(tick.volume);
  if(this.cur&&this.cur.ticks<this.n){const c=this.cur;c.high=Math.max(c.high,tick.price);c.low=Math.min(c.low,tick.price);c.close=tick.price;c.volume+=v;c.ticks++;c.realEnd=tick.time;c.isOpen=c.ticks<this.n;return [{...c}]}
  this.seq++;
  this.cur={time:this.seq,realTime:tick.time,realEnd:tick.time,open:tick.price,high:tick.price,low:tick.price,close:tick.price,volume:v,ticks:1,isOpen:this.n>1};
  return [{...this.cur}];
 }
}

// Range bars: every finished bar spans exactly n x tickSize from low to high. When a tick goes past the boundary the
// bar closes at the boundary and the next bar opens there; a jump of several ranges creates the intermediate bars.
export class RangeBuilder{
 constructor(n,tickSize,{start=SYNTHETIC_T0,tickVolume=false,maxBarsPerTick=200}={}){
  if(!(tickSize>0))throw Error('tickSize tidak valid');
  this.tick=tickSize;this.size=Math.max(1,Math.floor(n))*tickSize;this.seq=start-1;this.cur=null;this.count=0;this.tickVolume=tickVolume;this.max=maxBarsPerTick;
  this.dec=Math.min(12,Math.max(0,Math.ceil(-Math.log10(tickSize)-1e-9)));
 }
 round(x){return Number((Math.round(x/this.tick)*this.tick).toFixed(this.dec))}
 open(price,time){this.seq++;this.cur={time:this.seq,realTime:time,realEnd:time,open:price,high:price,low:price,close:price,volume:0,ticks:0,isOpen:true};return this.cur}
 push(tick){
  if(!validTick(tick))return [];
  this.count++;const price=this.round(tick.price),v=this.tickVolume?1:num(tick.volume),out=[];
  if(!this.cur)this.open(price,tick.time);
  const eps=this.tick*1e-6;
  for(let guard=0;guard<this.max;guard++){
   const c=this.cur;
   if(price-c.low>this.size+eps){c.high=this.round(c.low+this.size);c.close=c.high;c.isOpen=false;out.push({...c});this.open(c.high,tick.time);this.cur.low=this.cur.high=c.high;continue}
   if(c.high-price>this.size+eps){c.low=this.round(c.high-this.size);c.close=c.low;c.isOpen=false;out.push({...c});this.open(c.low,tick.time);continue}
   break;
  }
  const c=this.cur;c.high=Math.max(c.high,price);c.low=Math.min(c.low,price);c.close=price;c.volume+=v;c.ticks++;c.realEnd=tick.time;
  // exactly on the boundary: this bar is complete, the next tick opens a new one
  if(c.high-c.low>=this.size-eps){c.isOpen=false;out.push({...c});this.open(price,tick.time)}
  else out.push({...c});
  return out;
 }
}
// Build a stream-tf builder. tickVolume: count ticks as volume (Deriv quotes carry no traded volume).
export function createTickBuilder(tf,{tickSize,tickVolume=false}={}){
 const p=parseTf(tf);if(!p)throw Error('timeframe tidak valid');
 if(p.kind==='second')return new SecondBucketer(p.n,{tickVolume});
 if(p.kind==='tick')return new TickCounter(p.n,{tickVolume});
 if(p.kind==='range')return new RangeBuilder(p.n,tickSize,{tickVolume});
 throw Error('timeframe '+p.id+' tidak berbasis tick');
}
// Replay history ticks into a builder and return the finished candle list (last one may be forming).
export function buildFromTicks(builder,ticks){
 const bars=[];
 for(const t of ticks)for(const b of builder.push(t)){if(bars.length&&bars.at(-1).time===b.time)bars[bars.length-1]=b;else bars.push(b)}
 return bars;
}
