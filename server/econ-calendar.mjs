// Economic calendar data service: Biquote (primary) + Forex Factory weekly export (fallback & validator).
// Pure normalize/merge/dedupe helpers + a small cached reader. Shared by the Node server and the
// Cloudflare worker (no npm deps, no Node-only APIs). Nothing here is synthesized: when both feeds fail
// and there is no cached copy, the reader returns an empty list with meta so the UI shows its
// existing "Belum tersedia"/error state.

export const BIQUOTE_CALENDAR={id:'biquote',source:'Biquote',url:'https://biquote.io/api/calendar',params:'limit=500',home:'https://biquote.io'};
export const FF_CALENDAR={id:'forexfactory',source:'Forex Factory',url:'https://nfs.faireconomy.media/ff_calendar_thisweek.json',home:'https://www.forexfactory.com/calendar'};
export const CALENDAR_TTL_MS=300000;      // 5 min shared cache (rate-limit protection)
export const CALENDAR_TIMEOUT_MS=5000;    // per source
export const REFRESH_MIN_INTERVAL_MS=30000; // ?refresh=1 re-fetches at most once per 30 s
export const IMPACTS=Object.freeze(['High','Medium','Low','Holiday']);

const clean=s=>String(s??'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
const cut=(s,n)=>{const v=clean(s);return v?v.slice(0,n):null};

// ---------- value formatting (Biquote numbers -> Forex Factory-style strings, e.g. "4.1%", "92K", "-25.5B") ----------
const SUFFIX={thousands:'K',millions:'M',billions:'B',trillions:'T'};
export function formatCalendarValue(value,{unit,multiplier,digits}={}){
 if(value===null||value===undefined||value==='')return null;
 const n=Number(value);if(!Number.isFinite(n))return cut(value,24);
 const d=Number.isInteger(digits)&&digits>=0&&digits<=6?digits:(Number.isInteger(n)?0:2);
 return n.toFixed(d)+(SUFFIX[multiplier]||'')+(unit==='percent'?'%':'');
}

// ---------- normalizers: both sources -> the event shape the existing UI renders ----------
// {id,title,country,currency,time(sec UTC),impact:'High'|'Medium'|'Low'|'Holiday',actual,forecast,previous,source}
// `country` keeps the currency code because that is what the existing rows show in the code badge.
const BQ_IMPACT={high:'High',medium:'Medium',low:'Low'};
export function normalizeBiquote(rows){
 const list=Array.isArray(rows)?rows:Array.isArray(rows?.items)?rows.items:null;
 if(!list)throw Object.assign(Error('Biquote calendar response invalid'),{status:502});
 const out=[];
 for(const r of list){
  const time=Date.parse(r?.time),title=cut(r?.name,160),currency=String(r?.currency||'').toUpperCase().slice(0,8);
  if(!title||!Number.isFinite(time))continue;
  const holiday=r.type==='holiday';
  const fmt={unit:r.unit,multiplier:r.multiplier,digits:r.digits};
  out.push({id:'bq:'+String(r.id??'').slice(0,40),title,country:currency,currency,time:Math.floor(time/1000),
   impact:holiday?'Holiday':BQ_IMPACT[String(r.importance||'').toLowerCase()]||'Low',
   actual:formatCalendarValue(r.actual,fmt),forecast:formatCalendarValue(r.forecast,fmt),
   previous:formatCalendarValue(r.revisedPrevious??r.previous,fmt),tentative:r.timeMode==='tentative'||r.timeMode==='date',source:'biquote'});
 }
 return out;
}
export function normalizeForexFactory(rows){
 if(!Array.isArray(rows))throw Object.assign(Error('Forex Factory calendar response invalid'),{status:502});
 const out=[];
 for(const r of rows){
  const time=Date.parse(r?.date),title=cut(r?.title,160),currency=String(r?.country||'').toUpperCase().slice(0,8);
  if(!title||!Number.isFinite(time))continue;
  const t=Math.floor(time/1000);
  out.push({id:'ff:'+currency+':'+t+':'+title.toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,24),title,country:currency,currency,time:t,
   impact:IMPACTS.includes(r.impact)?r.impact:'Low',actual:cut(r.actual,24),forecast:cut(r.forecast,24),previous:cut(r.previous,24),source:'forexfactory'});
 }
 return out;
}

// ---------- dedupe + smart merge ----------
// key = currency + 15-minute UTC bucket + first 10 lowercase alphanumeric chars of the title
export function calendarKey(e){
 return String(e.currency||e.country||'').toUpperCase()+'|'+Math.floor(Number(e.time)/900)+'|'+String(e.title||'').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,10);
}
export function mergeCalendars(biquote=[],forexfactory=[]){
 const map=new Map();
 for(const e of biquote){const k=calendarKey(e);if(!map.has(k))map.set(k,{...e})}
 let matched=0;
 for(const f of forexfactory){
  const k=calendarKey(f),b=map.get(k);
  if(!b){map.set(k,{...f});continue}
  if(b.source==='forexfactory')continue; // duplicate inside FF itself
  matched++;
  map.set(k,{...b,impact:f.impact||b.impact,actual:f.actual||b.actual,forecast:b.forecast??f.forecast,previous:b.previous??f.previous,source:'merged'});
 }
 const items=[...map.values()].sort((a,b)=>a.time-b.time||a.currency.localeCompare(b.currency)||a.title.localeCompare(b.title));
 return {items,matched};
}

// ---------- fetching ----------
export async function fetchJsonWithTimeout(url,{fetchFn=fetch,timeoutMs=CALENDAR_TIMEOUT_MS}={}){
 const ctl=new AbortController();let timer;
 const timeout=new Promise((_,rej)=>{timer=setTimeout(()=>{ctl.abort();rej(Object.assign(Error('timeout'),{timeout:true}))},timeoutMs)});
 try{
  const res=await Promise.race([fetchFn(url,{signal:ctl.signal,headers:{accept:'application/json','user-agent':'Tradingwise/1.0 (+economic calendar)'}}),timeout]);
  if(!res.ok)throw Object.assign(Error('HTTP '+res.status),{status:res.status});
  return await Promise.race([res.json(),timeout]);
 }catch(e){if(e?.name==='AbortError')throw Object.assign(Error('timeout'),{timeout:true});throw e}
 finally{clearTimeout(timer)}
}
const outcomeOf=r=>r.status==='fulfilled'?'ok':r.reason?.timeout?'timeout':'error';

export class EconCalendar{
 constructor({fetchFn=fetch,enabled=true,ttlMs=CALENDAR_TTL_MS,timeoutMs=CALENDAR_TIMEOUT_MS,refreshMinMs=REFRESH_MIN_INTERVAL_MS,now=()=>Date.now(),biquote=BIQUOTE_CALENDAR,forexfactory=FF_CALENDAR}={}){
  Object.assign(this,{fetchFn,enabled,ttlMs,timeoutMs,refreshMinMs,now,biquote,forexfactory});this.cache=null;this.pending=null;this.lastFetch=0;
 }
 async fetchBoth(){
  const opts={fetchFn:this.fetchFn,timeoutMs:this.timeoutMs};
  const bqUrl=this.biquote.url+(this.biquote.params?'?'+this.biquote.params:'');
  const [bq,ff]=await Promise.allSettled([
   fetchJsonWithTimeout(bqUrl,opts).then(normalizeBiquote),
   fetchJsonWithTimeout(this.forexfactory.url,opts).then(normalizeForexFactory)
  ]);
  const sources={biquote:outcomeOf(bq),forexfactory:outcomeOf(ff)};
  const errors={};if(bq.status==='rejected')errors.biquote=String(bq.reason?.message||bq.reason).slice(0,160);if(ff.status==='rejected')errors.forexfactory=String(ff.reason?.message||ff.reason).slice(0,160);
  const b=bq.status==='fulfilled'?bq.value:[],f=ff.status==='fulfilled'?ff.value:[];
  const {items,matched}=mergeCalendars(b,f);
  return {items,sources,errors,counts:{biquote:b.length,forexfactory:f.length,matched,merged:items.length}};
 }
 async read({refresh=false}={}){
  if(!this.enabled)throw Object.assign(Error('Kalender ekonomi dimatikan di server (ECON_CALENDAR=off)'),{status:503});
  const now=this.now();
  const fresh=this.cache&&now-this.cache.at<this.ttlMs;
  const allowRefresh=refresh&&now-this.lastFetch>=this.refreshMinMs;
  if(!fresh||allowRefresh){
   this.pending??=(async()=>{
    try{
     this.lastFetch=this.now();
     const r=await this.fetchBoth();
     if(r.items.length){this.cache={at:this.now(),...r,stale:false};return}
     // both failed (or both empty): keep serving the last good copy, flagged stale
     if(this.cache){this.cache={...this.cache,sources:r.sources,errors:r.errors,stale:true};return}
     // nothing at all: remember it briefly so a retry is possible after the refresh interval
     this.cache={at:this.now()-this.ttlMs+this.refreshMinMs,...r,stale:false,empty:true};
    }finally{this.pending=null}
   })();
   await this.pending;
  }
  const c=this.cache;
  return {items:c.items,updatedAt:Math.floor(c.at/1000),stale:Boolean(c.stale),empty:Boolean(c.empty),
   meta:{sources:c.sources,errors:c.errors,counts:c.counts,updatedAt:Math.floor(c.at/1000),cacheSeconds:Math.round(this.ttlMs/1000)},
   source:sourceLabel(c.sources),home:FF_CALENDAR.home,actualProvided:c.items.some(x=>x.actual)};
 }
}
export function sourceLabel(sources={}){
 const on=[sources.biquote==='ok'&&'Biquote',sources.forexfactory==='ok'&&'Forex Factory'].filter(Boolean);
 return on.join(' + ')||'–';
}
