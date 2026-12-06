import {ctraderSymbols,ctraderCandles,pollCtrader} from './ctrader.js';
import {bucketStart} from './timeframes.js';
import {binanceSearch,binanceCandles,binanceTickers,binanceSocket,binanceHotlists} from './binance-direct.js';
// Browser market-data adapter. All prices and symbol metadata come from the Node gateway.
export const MARKETS=[];
export const PERIODS={'1m':60,'3m':180,'5m':300,'15m':900,'30m':1800,'1h':3600,'2h':7200,'4h':14400,'1d':86400,'1w':604800};
export const defaultWatchlist=['BINANCE:BTCUSDT','BINANCE:ETHUSDT','BINANCE:SOLUSDT','BINANCE:BNBUSDT','BIQUOTE:XAUUSD','BIQUOTE:EURUSD','BIQUOTE:GBPUSD'];
const metaCache=new Map();
// Public edge API for Vercel static frontend; Node self-host uses same-origin endpoints.
export const EDGE_ORIGIN = (typeof location!=='undefined' && /\.vercel\.app$/i.test(location.hostname)) ? 'https://tradingwise-market.nexoraz.workers.dev' : '';
export function legacyId(value){if(typeof value!=='string')return '';if(value.includes(':'))return value.toUpperCase();const s=value.toUpperCase();return /^(XAU|XAG|EUR|GBP|USD|AUD|NZD|CAD|CHF|JPY)/.test(s)?'BIQUOTE:'+s:'BINANCE:'+s}
export function marketInfo(id){return metaCache.get(id)||{id,provider:id.split(':')[0]||'UNKNOWN',symbol:id.split(':')[1]||id,name:id.split(':')[1]||id,market:'Unknown',exchange:id.split(':')[0]||'',source:'Unverified',icon:(id.split(':')[1]||'?').slice(0,1),quoteAsset:id.endsWith('USDT')?'USDT':/^(?:USD|EUR|GBP|AUD|NZD|CAD|CHF|JPY)$/.test(id.slice(-3))?id.slice(-3):'USD'};}
export function hasMarketInfo(id){return metaCache.has(id)}
// The initial catalog page is alphabetical, so watchlist symbols such as BTCUSDT/XAUUSD are often missing from it.
// Look each uncached id up by exact symbol so Market/Source/name come from provider metadata instead of the 'Unknown' fallback.
export async function hydrateMarketInfo(ids){
 const wanted=[...new Set(ids)].filter(id=>typeof id==='string'&&id.includes(':')&&!id.startsWith('CTRADER:')&&!metaCache.has(id));
 await Promise.all(wanted.slice(0,40).map(async id=>{const [provider,symbol]=id.split(':');try{const data=await searchSymbols({provider,q:symbol,limit:20});const hit=(data.items||[]).find(x=>x.id===id);if(hit)storeMarketInfo([hit])}catch(e){console.warn('Market metadata lookup failed for',id,e.message)}}));
 return wanted.filter(id=>metaCache.has(id)).length;
}
export function storeMarketInfo(items){for(const x of items){if(!x?.id)continue;const symbol=x.symbol||x.id.split(':')[1],icon=symbol.startsWith('BTC')?'₿':symbol.startsWith('ETH')?'Ξ':symbol.startsWith('XAU')?'Au':symbol.startsWith('EUR')?'€':symbol.slice(0,1);metaCache.set(x.id,{...x,icon})}}
export function displayNum(v,id){if(!Number.isFinite(Number(v)))return '–';const n=Number(v),symbol=marketInfo(id).symbol;const precision=/^(EUR|GBP|AUD|NZD|USD|CAD|CHF|JPY)/.test(symbol)&&n<10?5:n<1?6:n<10?4:n<100?3:2;return n.toLocaleString('en-US',{minimumFractionDigits:precision,maximumFractionDigits:precision})}
const readJson=async (url,{signal}={})=>{const response=await fetch(url,{signal,cache:'no-store',headers:{accept:'application/json'}});const payload=await response.json().catch(()=>({}));if(!response.ok)throw Object.assign(Error(payload.error||`Backend HTTP ${response.status}`),{status:response.status});return payload};
export async function searchSymbols({provider='ALL',q='',limit=70,offset=0,signal}={}){
 const prefixed=/^(BINANCE|BIQUOTE):(.+)$/i.exec(q.trim());if(prefixed&&(provider==='ALL'||provider===prefixed[1].toUpperCase())){provider=prefixed[1].toUpperCase();q=prefixed[2].trim()}

 if(provider==='CTRADER'){const data=await ctraderSymbols({q,limit,offset});storeMarketInfo(data.items||[]);return data}
 if(EDGE_ORIGIN&&provider==='BINANCE'){
  try{const data=await binanceSearch(q,limit,offset);storeMarketInfo(data.items);return data}
  catch(e){console.warn('Binance browser catalog unavailable:',e.message)}
 }
 const params=new URLSearchParams({provider,q,limit:String(limit),offset:String(offset)});
 const data=await readJson(EDGE_ORIGIN+'/api/market/symbols?'+params,{signal});
 if(EDGE_ORIGIN&&provider==='ALL'&&q.trim().length>=2){
  try{
   const direct=await binanceSearch(q,limit,offset);
   data.items=[...new Map([...data.items,...direct.items].map(x=>[x.id,x])).values()]
     .sort((a,b)=>a.symbol.localeCompare(b.symbol)||a.provider.localeCompare(b.provider));
   data.total+=direct.total;data.errors={...data.errors};delete data.errors.BINANCE;
   data.counts.BINANCE=direct.counts.BINANCE;
  }catch(e){data.errors={...data.errors,BINANCE:'Binance direct unavailable: '+e.message}}
 }
 storeMarketInfo(data.items||[]);return data
}
export async function getCandles(id,interval='1h'){
 if(id.startsWith('CTRADER:'))return ctraderCandles(id,interval,400);
 const params=new URLSearchParams({symbol:id,interval,limit:'650'});
 if(EDGE_ORIGIN&&id.startsWith('BINANCE:')){
  try{return await binanceCandles(id,interval)}catch(e){console.warn('Binance direct REST failed:',e.message)}
 }
 const result=await readJson(EDGE_ORIGIN+'/api/market/candles?'+params);
 if(!Array.isArray(result.candles)||!result.candles.length)throw Error('Provider returned no candles');
 return {candles:result.candles,source:'rest',note:`${result.provider} REST${result.aggregated?' · 1W aggregated from 1D':''}`,aggregated:result.aggregated,lastUpdate:result.lastUpdate};
}
export async function fetchTickers(ids){
 ids=ids.filter(x=>!x.startsWith('CTRADER:'));
 if(!ids.length)return[];
 const params=new URLSearchParams({symbols:[...new Set(ids)].slice(0,60).join(',')});
 const data=await readJson(EDGE_ORIGIN+'/api/market/tickers?'+params);
 const items=(data.items||[]).map(x=>({symbol:x.id,last:x.price,change:x.change,marketState:x.marketState,stale:x.stale,source:x.provider}));
 if(EDGE_ORIGIN){
  try{
   const extra=await binanceTickers(ids);
   for(const x of extra)if(!items.some(i=>i.symbol===x.symbol))items.push(x);
  }catch(e){console.warn('Binance browser tickers unavailable:',e.message)}
 }
 return items;
}
// Hotlists (top gainers / losers / most active) from Binance Spot public 24h statistics.
export async function fetchHotlists({quote='USDT',limit=20}={}){
 if(EDGE_ORIGIN){try{return await binanceHotlists({quote,limit})}catch(e){console.warn('Binance browser hotlists unavailable:',e.message)}}
 const params=new URLSearchParams({quote,limit:String(limit)});
 return readJson(EDGE_ORIGIN+'/api/market/hotlists?'+params);
}
function weekStart(timestamp){const d=new Date(timestamp*1000);return Math.floor(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()-(d.getUTCDay()+6)%7)/1000)}
// Gateway ticks update the forming bar of any time-based interval (aggregated ones too). Tick/range tfs: ignored.
export function tickToCandle(tick,last,tf){if(!tick||tick.stale||['closed','halted'].includes(tick.marketState))return null;const bucket=PERIODS[tf]&&tf!=='1w'?Math.floor(tick.time/PERIODS[tf])*PERIODS[tf]:bucketStart(Number(tick.time),tf);if(bucket===null||!Number.isFinite(bucket))return null;if(last&&bucket<last.time)return null;const price=Number(tick.price);if(!(price>0))return null;if(last&&bucket===last.time)return {...last,high:Math.max(last.high,price),low:Math.min(last.low,price),close:price,isOpen:true};return {time:bucket,open:price,high:price,low:price,close:price,volume:0,isOpen:true}}
export function subscribeMarket(id,tf,onCandle,onStatus,onTick){
 if(id.startsWith('CTRADER:'))return pollCtrader(id,tf,onCandle,onStatus);
 if(EDGE_ORIGIN&&id.startsWith('BINANCE:'))return binanceSocket(id,tf,onCandle,onStatus);
 let stopped=false,ws=null,timer=null,retry=1200;const wsUrl=()=>new URL(EDGE_ORIGIN+'/ws/market',document.baseURI).href.replace(/^http/,'ws');
 const connect=()=>{
  if(stopped)return;
  try{
   ws=new WebSocket(wsUrl());onStatus?.('connecting');
   ws.onopen=()=>{retry=1200;ws.send(JSON.stringify({action:'subscribe',symbol:id,interval:tf}))};
   ws.onmessage=e=>{let msg;try{msg=JSON.parse(e.data)}catch{return}
    if(msg.type==='status'){onStatus?.(msg.status,msg.reason);return}
    if(msg.type==='error'){onStatus?.('error',msg.message);return}
    if(msg.type==='tick'&&msg.id===id){onTick?.(msg);return}
    if(msg.type==='candle'&&msg.id===id&&msg.interval===tf){onCandle?.(msg.bar);return}
   };
   ws.onerror=()=>onStatus?.('reconnecting');
   ws.onclose=()=>{if(stopped)return;onStatus?.('reconnecting');timer=setTimeout(connect,retry);retry=Math.min(retry*2,20000)};
  }catch(e){onStatus?.('error',e.message);timer=setTimeout(connect,retry);retry=Math.min(retry*2,20000)}
 };
 connect();return ()=>{stopped=true;clearTimeout(timer);try{ws?.close()}catch{}};
}
// Jelajahi feeds. Errors keep their HTTP status so the UI can tell "not connected" (404/503) from a transient failure.
const readFeed=async(url,{signal}={})=>{const response=await fetch(url,{signal,cache:'no-store',headers:{accept:'application/json'}});const payload=await response.json().catch(()=>({}));if(!response.ok)throw Object.assign(Error(payload.error||`Backend HTTP ${response.status}`),{status:response.status});return payload};
// Quotes + 1h sparkline closes for up to 40 symbols. On the static Vercel build Binance is read browser-direct.
export async function fetchBoard(ids,{spark=true,signal}={}){
 ids=[...new Set(ids)].filter(x=>!x.startsWith('CTRADER:')).slice(0,40);if(!ids.length)return {items:[],missing:[],errors:[]};
 const direct=EDGE_ORIGIN?ids.filter(x=>x.startsWith('BINANCE:')):[],rest=ids.filter(x=>!direct.includes(x));
 const out={items:[],missing:[],errors:[]};
 if(rest.length){const data=await readFeed(EDGE_ORIGIN+'/api/market/board?'+new URLSearchParams({symbols:rest.join(','),spark:spark?'1':'0'}),{signal});out.items.push(...(data.items||[]));out.missing.push(...(data.missing||[]));out.errors.push(...(data.errors||[]))}
 if(direct.length){
  const quotes=await binanceTickers(direct);
  const sparks=spark?await Promise.allSettled(direct.map(id=>binanceCandles(id,'1h',24))):[];
  direct.forEach((id,i)=>{const q=quotes.find(x=>x.symbol===id);if(!q){out.missing.push(id);return}const s=sparks[i];out.items.push({id,price:q.last,change:q.change,marketState:'open',stale:false,provider:'BINANCE',source:'Binance Spot',spark:s?.status==='fulfilled'?s.value.candles.slice(-24).map(c=>c.close):[]})});
 }
 return out;
}
// Market news: public RSS feeds merged server-side (/api/news, 5 min server cache). refresh=true asks for a
// fresh fetch (throttled there to once per 30 s). The browser never fetches the RSS feeds itself.
export async function fetchNews({limit=30,signal,refresh=false,category='',q=''}={}){const p={limit:String(limit)};if(refresh)p.refresh='1';if(category)p.category=category;if(q)p.q=q;return readFeed(EDGE_ORIGIN+'/api/news?'+new URLSearchParams(p),{signal})}
// Economic calendar: Biquote + Forex Factory merged server-side (/api/calendar, 5 min server cache).
// refresh=true asks the server for a fresh fetch (throttled there to once per 30 s); the browser never caches it.
export async function fetchCalendar({signal,refresh=false}={}){return readFeed(EDGE_ORIGIN+'/api/calendar'+(refresh?'?refresh=1':''),{signal})}
