// Timeframe registry (pure, no DOM). Canonical ids are lowercase: 1t 10t (ticks), 1s 45s (seconds),
// 1m 45m (minutes), 1h 4h (hours), 1d 3d (days), 1w (weeks), 1mo 3mo 12mo (calendar months), 1r 100r (range bars).
// "mo" avoids the m/M clash: lowercase m is always minutes. Old ids ('1H','4H','D','W','1D','M') are migrated.
export const TF_UNITS=Object.freeze({
 t:{kind:'tick',max:10000,label:'tick',group:'tick'},
 s:{kind:'second',seconds:1,max:59,label:'detik',group:'second'},
 m:{kind:'time',seconds:60,max:720,label:'menit',group:'minute'},
 h:{kind:'time',seconds:3600,max:24,label:'jam',group:'hour'},
 d:{kind:'time',seconds:86400,max:31,label:'hari',group:'day'},
 w:{kind:'time',seconds:604800,max:4,label:'minggu',group:'day'},
 mo:{kind:'month',seconds:2629800,max:12,label:'bulan',group:'day'},
 r:{kind:'range',max:10000,label:'rentang',group:'range'}
});
export const TF_GROUPS=Object.freeze([
 {id:'tick',label:'TICK',items:['1t','10t','100t','1000t']},
 {id:'second',label:'DETIK',items:['1s','5s','10s','15s','30s','45s']},
 {id:'minute',label:'MENIT',items:['1m','2m','3m','5m','15m','30m','45m']},
 {id:'hour',label:'JAM',items:['1h','2h','3h','4h']},
 {id:'day',label:'HARI',items:['1d','1w','1mo','3mo','6mo','12mo']},
 {id:'range',label:'RENTANG',items:['1r','10r','100r','1000r']}
]);
export const BUILTIN_TIMEFRAMES=Object.freeze(TF_GROUPS.flatMap(g=>g.items));
// Toolbar pins before this release showed these five (plus the active interval).
export const DEFAULT_PINNED=Object.freeze(['5m','15m','1h','4h','1d']);
export const MAX_PINNED=24,MAX_CUSTOM=24;
const ORDER={t:0,s:1,m:2,h:3,d:4,w:5,mo:6,r:7};
const cache=new Map();

// Accepts canonical ids, old ids and custom input ("10m", "6H", "2d", "20s", "50T", "5R", "3M" = 3 months, "D", "W").
export function normalizeTf(input){
 if(typeof input!=='string')return null;
 let s=input.trim().replace(/\s+/g,'');if(!s||s.length>8)return null;
 if(/^[DWM]$/i.test(s)&&s===s.toUpperCase())s='1'+s;
 if(/^[dw]$/.test(s))s='1'+s;
 const m=s.match(/^(\d{1,5})(mo|MO|Mo|[tTsSmMhHdDwWrR])$/);if(!m)return null;
 const n=Number(m[1]);let u=m[2];
 if(u==='M')u='mo';else u=u.toLowerCase(); // uppercase M = month, lowercase m = minute
 const def=TF_UNITS[u];if(!def||!Number.isInteger(n)||n<1||n>def.max)return null;
 return n+u;
}
export function parseTf(input){
 const id=normalizeTf(input);if(!id)return null;
 if(cache.has(id))return cache.get(id);
 const [,num,unit]=id.match(/^(\d+)(mo|[tsmhdwr])$/);const n=Number(num),def=TF_UNITS[unit];
 const spec=Object.freeze({id,n,unit,kind:def.kind,group:def.group,seconds:def.seconds?n*def.seconds:null,
  label:n+' '+def.label,short:shortLabel(id),synthetic:def.kind==='tick'||def.kind==='range',stream:def.kind==='tick'||def.kind==='range'||def.kind==='second',
  order:ORDER[unit]*1e6+n});
 cache.set(id,spec);return spec;
}
export const isTf=x=>Boolean(parseTf(x));
export function tfSeconds(tf){return parseTf(tf)?.seconds??null}
export const isSyntheticTf=tf=>Boolean(parseTf(tf)?.synthetic);
export const isStreamTf=tf=>Boolean(parseTf(tf)?.stream);
export function tfKind(tf){return parseTf(tf)?.kind||null}
export function groupOf(tf){return parseTf(tf)?.group||null}
export function shortLabel(tf){
 const id=normalizeTf(tf);if(!id)return String(tf||'');
 const [,n,u]=id.match(/^(\d+)(mo|[tsmhdwr])$/);
 if(u==='m')return n+'m';if(u==='s')return n+'s';
 if(u==='h')return n+'H';if(u==='t')return n+'T';if(u==='r')return n+'R';
 if(u==='d')return n==='1'?'D':n+'D';if(u==='w')return n==='1'?'W':n+'W';
 return n+'M'; // months
}
export function fullLabel(tf){return parseTf(tf)?.label||String(tf||'')}
export const sortTfs=list=>[...list].sort((a,b)=>(parseTf(a)?.order??0)-(parseTf(b)?.order??0));

// Bucket start (UTC seconds) of `time` on a time-based tf. Minutes/hours/days/seconds: multiples of the width since
// the UTC epoch (same as Binance/Deriv). Weeks: Monday 00:00 UTC (Binance weeks start Monday). Months: calendar month
// start, n-month groups aligned to January (3M = Jan/Apr/Jul/Oct, 6M = Jan/Jul, 12M = Jan).
const MONDAY_OFFSET=4*86400; // 1970-01-01 was a Thursday; 1970-01-05 a Monday
export function bucketStart(time,tf){
 const p=parseTf(tf);if(!p||p.synthetic||!Number.isFinite(time))return null;
 if(p.unit==='w'){const w=p.n*604800;return Math.floor((time-MONDAY_OFFSET)/w)*w+MONDAY_OFFSET}
 if(p.unit==='mo'){const d=new Date(time*1000);const idx=d.getUTCFullYear()*12+d.getUTCMonth();const g=idx-((idx%p.n)+p.n)%p.n;return Date.UTC(Math.floor(g/12),g%12,1)/1000}
 return Math.floor(time/p.seconds)*p.seconds;
}
// Start of the bucket after the one containing `time` (exclusive end).
export function bucketEnd(time,tf){
 const p=parseTf(tf);const s=bucketStart(time,tf);if(s===null)return null;
 if(p.unit==='mo'){const d=new Date(s*1000);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+p.n,1)/1000}
 if(p.unit==='w')return s+p.n*604800;
 return s+p.seconds;
}

// Pick how a provider serves `tf`: natively, or resampled from the largest native base whose buckets nest exactly
// inside tf's buckets. `natives` = canonical ids the provider has. Returns {base, native, ratio} or null.
export function planBase(tf,natives){
 const p=parseTf(tf);if(!p||p.synthetic)return null;
 const set=new Set(natives);if(set.has(p.id))return {base:p.id,native:true,ratio:1};
 let best=null;
 for(const id of set){
  const b=parseTf(id);if(!b||b.synthetic)continue;
  if(!nests(b,p))continue;
  if(!best||approxSeconds(b)>approxSeconds(best))best=b;
 }
 if(!best)return null;
 return {base:best.id,native:false,ratio:Math.max(1,Math.round(approxSeconds(p)/approxSeconds(best)))};
}
const approxSeconds=p=>p.seconds;
// Does every bucket of `b` lie inside exactly one bucket of `p`?
function nests(b,p){
 if(b.unit==='mo')return p.unit==='mo'&&p.n%b.n===0&&b.n===1;
 if(b.unit==='w')return p.unit==='w'&&p.n%b.n===0&&b.n===1;
 if(p.unit==='mo')return b.unit!=='mo'&&b.unit!=='w'&&86400%b.seconds===0; // days (and divisors of a day) tile months
 if(p.unit==='w')return 86400%b.seconds===0||b.seconds===86400; // 1d and below tile Monday weeks
 if(b.unit==='d'&&b.n>1)return false; // multi-day natives (e.g. Binance 3d) are not epoch-aligned
 return p.seconds%b.seconds===0&&p.seconds>b.seconds;
}

// ---------- custom intervals ----------
// User-added items. Builtins are rejected as "already in the list".
export function validateCustom(input,existing=[]){
 const id=normalizeTf(input);
 if(!id)return {ok:false,error:'Format tidak dikenal. Contoh: 10m, 6h, 2d, 20s, 50T, 5R, 2M (bulan)'};
 if(BUILTIN_TIMEFRAMES.includes(id)||existing.includes(id))return {ok:false,error:shortLabel(id)+' sudah ada di daftar',id};
 return {ok:true,id};
}
export function normalizeTfList(list,max=MAX_PINNED){
 if(!Array.isArray(list))return [];
 const out=[];for(const x of list){const id=normalizeTf(x);if(id&&!out.includes(id))out.push(id);if(out.length>=max)break}
 return out;
}
export function normalizeCustomList(list){return normalizeTfList(list,MAX_CUSTOM).filter(id=>!BUILTIN_TIMEFRAMES.includes(id))}
export const TF_GROUP_IDS=Object.freeze(TF_GROUPS.map(g=>g.id));
export function normalizeCollapsed(list){return Array.isArray(list)?[...new Set(list.filter(x=>TF_GROUP_IDS.includes(x)))]:[]}
// Groups with custom items merged into their category, each sorted by size.
export function groupedTimeframes(custom=[]){
 const extra=normalizeCustomList(custom);
 return TF_GROUPS.map(g=>({...g,items:sortTfs([...g.items,...extra.filter(id=>groupOf(id)===g.id)]),custom:extra.filter(id=>groupOf(id)===g.id)}));
}
