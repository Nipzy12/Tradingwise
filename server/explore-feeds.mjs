// Explore ("Jelajahi") feeds: market board (quotes + sparklines), news headlines (public RSS)
// and an economic calendar (public weekly JSON export). Read-only, cached, no API keys.
// Nothing here is synthesized: a feed that fails or is switched off reports that instead of
// returning placeholder rows, and the UI shows "Belum tersedia".
import {getJson,parseMarketId,normalizeBinanceKlines,normalizeBiquoteOhlc,tickFromBiquote,DEFAULT_BASES} from './providers.mjs';

export const BOARD_MAX=40;
export const SPARK_POINTS=24;
export const NEWS_FEEDS=Object.freeze([
 {id:'cnbcindonesia',source:'CNBC Indonesia',url:'https://www.cnbcindonesia.com/market/rss',home:'https://www.cnbcindonesia.com/market'},
 {id:'antara',source:'ANTARA',url:'https://www.antaranews.com/rss/ekonomi-finansial.xml',home:'https://www.antaranews.com/ekonomi/finansial'}
]);
export const CALENDAR_FEED=Object.freeze({source:'Forex Factory',url:'https://nfs.faireconomy.media/ff_calendar_thisweek.json',home:'https://www.forexfactory.com/calendar'});

const isOff=v=>/^(off|0|false|no)$/i.test(String(v??'').trim());

// ---------- Market board ----------
async function getText(url,fetchFn=fetch,timeout=11000){
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),timeout);
 try{
  const res=await fetchFn(url,{signal:ctl.signal,headers:{accept:'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.5','user-agent':'Tradingwise/1.0 (+RSS reader)'}});
  if(!res.ok){const e=Error(`Feed HTTP ${res.status}`);e.status=502;throw e}
  const text=await res.text();if(text.length>3_000_000)throw Error('Feed too large');return text;
 }finally{clearTimeout(timer)}
}
export function sparkFromCandles(candles,points=SPARK_POINTS){
 return (Array.isArray(candles)?candles:[]).slice(-points).map(c=>Number(c.close)).filter(v=>Number.isFinite(v)&&v>0);
}
export class BoardReader{
 constructor({catalog,fetchFn=fetch,bases=DEFAULT_BASES,quoteTtlMs=30000,sparkTtlMs=600000}={}){this.catalog=catalog;this.fetchFn=fetchFn;this.bases=bases;this.quoteTtlMs=quoteTtlMs;this.sparkTtlMs=sparkTtlMs;this.quotes=new Map();this.sparks=new Map()}
 async quotesFor(list){
  const now=Date.now(),need=list.filter(x=>{const c=this.quotes.get(x.id);return !c||now-c.at>this.quoteTtlMs});
  const binance=need.filter(x=>x.provider==='BINANCE'),biquote=need.filter(x=>x.provider==='BIQUOTE'),errors=[];
  const jobs=[];
  if(binance.length)jobs.push((async()=>{
   const res=await getJson(`${this.bases.BINANCE_REST}/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(binance.map(x=>x.symbol)))}`,this.fetchFn,10000);
   for(const x of Array.isArray(res)?res:[res]){const id='BINANCE:'+x.symbol,price=Number(x.lastPrice),change=Number(x.priceChangePercent);if(price>0)this.quotes.set(id,{at:now,q:{id,price,change:Number.isFinite(change)?change:null,marketState:'open',stale:false,provider:'BINANCE',source:'Binance Spot'}})}
  })());
  for(let i=0;i<biquote.length;i+=30){const chunk=biquote.slice(i,i+30);jobs.push((async()=>{
   const params=new URLSearchParams();for(const x of chunk)params.append('symbols',x.symbol);
   const res=await getJson(`${this.bases.BIQUOTE_REST}/api/latest?${params}`,this.fetchFn,10000);
   const rows=Array.isArray(res)?res:Array.isArray(res?.items)?res.items:Object.values(res||{}).filter(x=>x&&typeof x==='object'&&x.symbol);
   for(const x of rows){const t=tickFromBiquote(x);if(!t||!chunk.some(c=>c.id===t.id))continue;
    // Unlike the watchlist ticker, the board keeps the last session's change for closed markets and flags it.
    this.quotes.set(t.id,{at:now,q:{id:t.id,price:t.price,change:Number.isFinite(t.change)?t.change:null,marketState:t.marketState,stale:t.stale,provider:'BIQUOTE',source:'Biquote',quoteAgeSeconds:t.quoteAgeSeconds,description:String(x.description||'').slice(0,80)}})}
  })())}
  for(const r of await Promise.allSettled(jobs))if(r.status==='rejected')errors.push(String(r.reason?.message||r.reason));
  return errors;
 }
 async sparkFor(x){
  const c=this.sparks.get(x.id);if(c&&Date.now()-c.at<this.sparkTtlMs)return c.points;
  const url=x.provider==='BINANCE'?`${this.bases.BINANCE_REST}/api/v3/klines?symbol=${encodeURIComponent(x.symbol)}&interval=1h&limit=${SPARK_POINTS}`:`${this.bases.BIQUOTE_REST}/api/${encodeURIComponent(x.symbol)}/ohlc?interval=1h&limit=${SPARK_POINTS}`;
  const body=await getJson(url,this.fetchFn,10000);
  const points=sparkFromCandles(x.provider==='BINANCE'?normalizeBinanceKlines(body):normalizeBiquoteOhlc(body));
  this.sparks.set(x.id,{at:Date.now(),points});return points;
 }
 async read({ids=[],spark=true}={}){
  const list=[...new Set(ids)].slice(0,BOARD_MAX).map(parseMarketId);
  const errors=await this.quotesFor(list);
  const sparkResults=spark?await Promise.allSettled(list.map(x=>this.sparkFor(x))):[];
  const items=[];
  list.forEach((x,i)=>{const q=this.quotes.get(x.id)?.q;if(!q)return;const s=sparkResults[i];items.push({...q,spark:s?.status==='fulfilled'?s.value:[]})});
  return {items,missing:list.filter(x=>!this.quotes.get(x.id)).map(x=>x.id),errors,sparkInterval:'1h',sparkPoints:SPARK_POINTS};
 }
}

// ---------- News (RSS headlines only: title, link, source, time) ----------
const ENTITIES={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};
export function decodeEntities(s){return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(m,e)=>{if(e[0]==='#'){const n=e[1]==='x'||e[1]==='X'?parseInt(e.slice(2),16):parseInt(e.slice(1),10);return Number.isFinite(n)&&n>0&&n<0x110000?String.fromCodePoint(n):''}return ENTITIES[e.toLowerCase()]??m})}
function tag(block,name){const m=new RegExp('<'+name+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+name+'>','i').exec(block);if(!m)return '';let v=m[1].trim();const cdata=/^<!\[CDATA\[([\s\S]*?)\]\]>$/.exec(v);if(cdata)v=cdata[1];return v}
const clean=s=>decodeEntities(String(s).replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim();
export function parseRss(xml,{source,limit=30}={}){
 const out=[];
 for(const m of String(xml).matchAll(/<item[\s>][\s\S]*?<\/item>/gi)){
  const block=m[0],title=clean(tag(block,'title')).slice(0,240);
  let link=clean(tag(block,'link'));if(!/^https?:\/\//i.test(link))link=clean(tag(block,'guid'));
  const published=Date.parse(clean(tag(block,'pubDate'))||clean(tag(block,'dc:date')));
  if(!title||!/^https?:\/\//i.test(link)||!Number.isFinite(published))continue;
  out.push({title,link:link.slice(0,500),source,published:Math.floor(published/1000)});
  if(out.length>=limit)break;
 }
 return out;
}
export class NewsReader{
 constructor({fetchFn=fetch,feeds=NEWS_FEEDS,ttlMs=600000,enabled=true}={}){this.fetchFn=fetchFn;this.feeds=feeds;this.ttlMs=ttlMs;this.enabled=enabled;this.cache=null;this.pending=null}
 async read({limit=30}={}){
  if(!this.enabled)throw Object.assign(Error('Berita dimatikan di server (NEWS_FEEDS=off)'),{status:503});
  const n=Math.max(1,Math.min(60,Math.trunc(Number(limit))||30));
  if(!(this.cache&&Date.now()-this.cache.at<this.ttlMs)){
   this.pending??=(async()=>{
    try{
     const results=await Promise.allSettled(this.feeds.map(f=>getText(f.url,this.fetchFn).then(x=>parseRss(x,{source:f.source,limit:40}))));
     const items=[],errors={};
     results.forEach((r,i)=>{if(r.status==='fulfilled')items.push(...r.value);else errors[this.feeds[i].source]=String(r.reason?.message||r.reason)});
     if(!items.length){if(this.cache)return this.cache;throw Object.assign(Error('Semua feed berita gagal dimuat'),{status:502,errors})}
     const seen=new Set(),dedup=items.filter(x=>!seen.has(x.link)&&seen.add(x.link)).sort((a,b)=>b.published-a.published);
     this.cache={at:Date.now(),items:dedup,errors};return this.cache;
    }finally{this.pending=null}
   })();
   await this.pending;
  }
  return {items:this.cache.items.slice(0,n),errors:this.cache.errors,updatedAt:Math.floor(this.cache.at/1000),sources:this.feeds.map(f=>({source:f.source,home:f.home}))};
 }
}

// ---------- Economic calendar ----------
const IMPACTS=new Set(['High','Medium','Low','Holiday']);
export function normalizeCalendar(rows){
 if(!Array.isArray(rows))throw Object.assign(Error('Calendar response invalid'),{status:502});
 const out=[];
 for(const r of rows){
  const time=Date.parse(r?.date);const title=clean(r?.title||'').slice(0,160);const country=String(r?.country||'').toUpperCase().slice(0,8);
  if(!title||!Number.isFinite(time))continue;
  const val=v=>{const s=clean(v??'');return s?s.slice(0,24):null};
  out.push({title,country,time:Math.floor(time/1000),impact:IMPACTS.has(r.impact)?r.impact:'Low',forecast:val(r.forecast),previous:val(r.previous),actual:val(r.actual)});
 }
 return out.sort((a,b)=>a.time-b.time);
}
export class CalendarReader{
 // The public export asks clients not to poll it often, so one shared copy is kept for an hour.
 constructor({fetchFn=fetch,feed=CALENDAR_FEED,ttlMs=3600000,enabled=true}={}){this.fetchFn=fetchFn;this.feed=feed;this.ttlMs=ttlMs;this.enabled=enabled;this.cache=null;this.pending=null}
 async read(){
  if(!this.enabled)throw Object.assign(Error('Kalender ekonomi dimatikan di server (ECON_CALENDAR=off)'),{status:503});
  if(!(this.cache&&Date.now()-this.cache.at<this.ttlMs)){
   this.pending??=(async()=>{
    try{const items=normalizeCalendar(await getJson(this.feed.url,this.fetchFn,12000));this.cache={at:Date.now(),items};return this.cache}
    catch(e){if(this.cache)return this.cache;throw e}
    finally{this.pending=null}
   })();
   await this.pending;
  }
  return {items:this.cache.items,updatedAt:Math.floor(this.cache.at/1000),source:this.feed.source,home:this.feed.home,actualProvided:this.cache.items.some(x=>x.actual)};
 }
}
export function feedSwitches(env={}){return {news:!isOff(env.NEWS_FEEDS),calendar:!isOff(env.ECON_CALENDAR)}}
