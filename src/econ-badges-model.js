// Economic news badges on the chart: pure logic (currency of the active symbol, filtering, bucketing to bars).
const FX=['USD','EUR','GBP','JPY','AUD','NZD','CAD','CHF','CNY','CNH','SEK','NOK','SGD','HKD','MXN','ZAR','TRY','PLN'];
const METALS=['XAU','XAG','XPT','XPD'];
// Index / country CFDs → the currency whose releases move them. Unknown symbols fall back to USD.
const INDEX_CCY=[[/^(US500|US30|US100|NAS100|NDX|SPX|SPX500|DJI|US2000|DXY|VIX)/,'USD'],[/^(DE30|DE40|GER30|GER40|DAX|FR40|FRA40|STOXX50|EU50|ESP35|IT40|NL25)/,'EUR'],[/^(UK100|FTSE)/,'GBP'],[/^(JP225|JPN225|NIKKEI)/,'JPY'],[/^(AUS200|ASX)/,'AUD'],[/^(HK50|HSI)/,'HKD'],[/^(CN50|CHINA50)/,'CNY'],[/^(CA60)/,'CAD'],[/^(SWI20|CH20)/,'CHF']];
export function symbolCurrencies(id){
 let s=String(id||'').split(':').pop().toUpperCase().replace(/^FRX/,'').replace(/[^A-Z0-9]/g,'');
 for(const [re,c] of INDEX_CCY)if(re.test(s))return [c];
 if(s.length===6){const a=s.slice(0,3),b=s.slice(3);
  if(FX.includes(a)&&FX.includes(b))return [a,b];
  if(METALS.includes(a)&&FX.includes(b))return b==='USD'?['USD']:[b,'USD'];}
 // Crypto / USDT-quoted ETFs and commodities: US releases drive them.
 return ['USD'];
}
export function impactRank(impact){const v=String(impact||'').toLowerCase();return v==='high'?2:v==='medium'?1:0}
export function badgeEvents(items,currencies){
 const set=new Set(currencies);
 return (Array.isArray(items)?items:[]).filter(e=>impactRank(e?.impact)>0&&Number.isFinite(Number(e?.time))&&set.has(String(e.currency||e.country||'').toUpperCase())).map(e=>({...e,time:Number(e.time)})).sort((a,b)=>a.time-b.time);
}
// Index of the bar whose start time is <= t (binary search). -1 before the first bar.
export function barIndexAt(times,t){let lo=0,hi=times.length-1,ans=-1;while(lo<=hi){const m=(lo+hi)>>1;if(times[m]<=t){ans=m;lo=m+1}else hi=m-1}return ans}
// Group events per bar. Events after the forming bar get a projected logical index (last + n intervals);
// events before the first loaded bar are dropped (they would be placed on the wrong candle).
export function bucketEvents(events,candles,periodSec){
 const times=candles.map(c=>c.time),out=new Map();if(!times.length)return [];
 const last=times.length-1,end=times[last]+periodSec;
 for(const e of events){
  let idx;
  if(e.time<times[0])continue;
  if(e.time>=end)idx=last+Math.floor((e.time-times[last])/periodSec);
  else idx=barIndexAt(times,e.time);
  if(idx<0)continue;
  const b=out.get(idx)||{index:idx,time:idx<=last?times[idx]:times[last]+(idx-last)*periodSec,events:[],impact:'medium',future:idx>last};
  b.events.push(e);if(impactRank(e.impact)===2)b.impact='high';out.set(idx,b);
 }
 return [...out.values()].sort((a,b)=>a.index-b.index);
}
