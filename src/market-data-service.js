import {setSymbolTickSize} from './price-format.js';
// Client-side multi-source market data for the main chart.
// Crypto -> Binance (REST klines + browser WebSocket), forex & metals -> Deriv public WebSocket,
// everything else or any failure -> Biquote through the existing gateway (src/market.js).
// All Binance and Deriv connections are opened by the user's browser, never by the server.
// Plain ESM, no dependencies. WebSocket/fetch/timers are injectable for tests.
// Timeframes (src/timeframes.js): native provider intervals are used when they exist; any other time interval is
// resampled client-side from the largest native base that nests inside it (45m <- 15m, 3h <- 1h, 3M <- 1M or 1D,
// W <- 1D on Deriv). DETIK / TICK / RENTANG are built from raw ticks or trades (src/tf-aggregate.js).
import {parseTf,planBase,bucketStart} from './timeframes.js';
import {resampleCandles,BucketAggregator,createTickBuilder,buildFromTicks} from './tf-aggregate.js';

export const SOURCE_MODES=Object.freeze(['auto','binance','deriv','biquote']);
export const MODE_LABELS=Object.freeze({auto:'Auto (Real-Time)',binance:'Binance',deriv:'Deriv',biquote:'Biquote'});
// Binance native kline intervals (canonical ids; '1mo' is Binance '1M'). Binance 3d buckets are not epoch-aligned,
// so 3d is only used natively, never as a resampling base.
export const BINANCE_INTERVALS=new Set(['1s','1m','3m','5m','15m','30m','1h','2h','4h','6h','8h','12h','1d','3d','1w','1mo']);
export const binanceInterval=tf=>tf==='1mo'?'1M':tf;
// Deriv candle widths (seconds), checked against the public API 2026-12-07: 240 and 604800 are rejected.
// Deriv has no weekly/monthly candles: W and M are resampled from 1D.
export const DERIV_GRANULARITY=Object.freeze({'1m':60,'2m':120,'3m':180,'5m':300,'10m':600,'15m':900,'30m':1800,'1h':3600,'2h':7200,'4h':14400,'8h':28800,'1d':86400});
// Biquote native intervals through the gateway (1W is aggregated from 1D there). Others are resampled in the browser.
export const BIQUOTE_INTERVALS=new Set(['1m','5m','15m','30m','1h','4h','1d','1w']);
// cTrader trendbars through the broker gateway (2H is not mapped there).
export const CTRADER_INTERVALS=new Set(['1m','3m','5m','15m','30m','1h','4h','1d','1w']);
const NATIVE={BINANCE:BINANCE_INTERVALS,DERIV:new Set(Object.keys(DERIV_GRANULARITY)),BIQUOTE:BIQUOTE_INTERVALS,CTRADER:CTRADER_INTERVALS};
// Largest request per provider when resampling (Binance klines limit 1000 per page, Deriv count up to 5000).
const MAX_BASE={BINANCE:1000,DERIV:5000};
const BINANCE_RESAMPLE_PAGES=5;
// How `provider` serves `tf`: {how:'native'|'resample'|'ticks', base}. null = not possible.
export function routeFor(provider,tf){
 const p=parseTf(tf);if(!p)return null;
 if(p.kind==='tick'||p.kind==='range')return provider==='BINANCE'||provider==='DERIV'?{how:'ticks',base:null}:null;
 if(p.kind==='second'){
  if(provider==='DERIV')return {how:'ticks',base:null};
  if(provider!=='BINANCE')return null;
 }
 const plan=planBase(p.id,NATIVE[provider]||[]);if(!plan)return null;
 return {how:plan.native?'native':'resample',base:plan.base,ratio:plan.ratio};
}
// Deriv frx* instruments (from Deriv active_symbols, 2026-12). Only these are routed to Deriv.
export const DERIV_SYMBOLS=new Set([
 'AUDCAD','AUDCHF','AUDJPY','AUDNZD','AUDUSD','EURAUD','EURCAD','EURCHF','EURGBP','EURJPY','EURNZD','EURUSD',
 'GBPAUD','GBPCAD','GBPCHF','GBPJPY','GBPNZD','GBPUSD','NZDJPY','NZDUSD','USDCAD','USDCHF','USDJPY','USDMXN','USDPLN',
 'XAUUSD','XAGUSD','XPDUSD','XPTUSD'
]);
export const DEFAULT_CONFIG=Object.freeze({
 binanceRest:['https://api.binance.com','https://data-api.binance.vision'],
 binanceStream:['wss://stream.binance.com:9443','wss://data-stream.binance.vision:443'],
 // app_id 1089 is Deriv's long-standing public test id; Deriv's current docs point public market data at the
 // second endpoint (no app id, no auth). Both are tried in order. Own app id: localStorage 'tradingwise-deriv-app-id'.
 derivAppId:'1089',
 derivSockets:['wss://ws.derivws.com/websockets/v3?app_id={appId}','wss://api.derivws.com/trading/v1/options/ws/public'],
 limit:500,reconnectMs:3000,openTimeoutMs:5000,historyTimeoutMs:9000,pingMs:30000
});
const DERIV_APP_KEY='tradingwise-deriv-app-id';
export function readConfig(storage=globalThis.localStorage,overrides={}){
 let appId=DEFAULT_CONFIG.derivAppId;
 try{const v=storage?.getItem?.(DERIV_APP_KEY);if(/^\d{1,10}$/.test(String(v||'')))appId=String(v)}catch{}
 return {...DEFAULT_CONFIG,derivAppId:appId,...overrides};
}
export function normalizeSourceMode(v){return SOURCE_MODES.includes(v)?v:'auto'}

export function splitId(id){const s=String(id||'').toUpperCase(),i=s.indexOf(':');return i<0?{provider:'',symbol:s}:{provider:s.slice(0,i),symbol:s.slice(i+1)}}
export function binanceSymbolFor(id,info={}){
 const {provider,symbol}=splitId(id);if(!/^[A-Z0-9]{2,30}$/.test(symbol))return null;
 if(provider==='BINANCE')return symbol;
 if(provider==='BIQUOTE'&&info?.market==='Crypto'&&/^[A-Z0-9]{2,20}(USDT|USDC|FDUSD)$/.test(symbol))return symbol;
 return null;
}
export function derivSymbolFor(id){const {provider,symbol}=splitId(id);if(provider!=='BINANCE'&&provider!=='BIQUOTE')return null;const s=symbol.replace(/[^A-Z]/g,'');return DERIV_SYMBOLS.has(s)?'frx'+s:null}
export function biquoteIdFor(id){const {provider,symbol}=splitId(id);if(!/^[A-Z0-9_.-]{1,40}$/.test(symbol))return null;return provider==='BIQUOTE'||provider==='BINANCE'?'BIQUOTE:'+symbol:null}

// Can `source` serve this symbol at this timeframe? Reasons are user-facing (Indonesian).
const tfName=tf=>parseTf(tf)?.short||String(tf||'').toUpperCase();
function tfReason(source,tf){
 const p=parseTf(tf),name={BINANCE:'Binance',DERIV:'Deriv',BIQUOTE:'Biquote',CTRADER:'cTrader'}[source]||source;
 if(!p)return 'timeframe tidak valid';
 if(p.kind==='tick'||p.kind==='range'||p.kind==='second')return name+' tidak punya data tick/detik';
 return name+' tidak punya timeframe '+tfName(tf);
}
export function sourceSupport(source,id,tf,info={}){
 if(source==='BINANCE'){if(!binanceSymbolFor(id,info))return {ok:false,reason:'simbol tidak ada di Binance'};if(!routeFor('BINANCE',tf))return {ok:false,reason:tfReason(source,tf)};return {ok:true}}
 if(source==='DERIV'){if(!derivSymbolFor(id))return {ok:false,reason:'Deriv hanya untuk forex & logam'};if(!routeFor('DERIV',tf))return {ok:false,reason:tfReason(source,tf)};return {ok:true}}
 if(source==='BIQUOTE'){if(!biquoteIdFor(id))return {ok:false,reason:'tidak tersedia'};if(!routeFor('BIQUOTE',tf))return {ok:false,reason:tfReason(source,tf)};return {ok:true}}
 if(source==='CTRADER'){if(!routeFor('CTRADER',tf))return {ok:false,reason:tfReason(source,tf)};return {ok:true}}
 return {ok:false,reason:'sumber tidak dikenal'};
}
// Can any source in the plan serve this symbol/timeframe? {ok, reason} for greying out menu items.
export function tfAvailability({id,tf,mode='auto',info={}}){
 const plan=planSources({id,tf,mode,info});
 if(plan.chain.length)return {ok:true,provider:plan.chain[0],route:routeFor(plan.chain[0],tf)};
 return {ok:false,reason:plan.notes[0]||tfReason(splitId(id).provider||'BIQUOTE',tf)};
}
// Ordered list of sources to try. Auto: Binance for crypto, Deriv for forex/metals, Biquote last.
// A manual pick goes first when it can serve the symbol/TF; otherwise the Auto order is used and a note explains why.
export function planSources({id,tf,mode='auto',info={}}){
 const {provider}=splitId(id);
 if(provider==='CTRADER'){const s=sourceSupport('CTRADER',id,tf,info);return {chain:s.ok?['CTRADER']:[],notes:s.ok?[]:['cTrader: '+s.reason],mode:'auto'}}
 mode=normalizeSourceMode(mode);
 const auto=[];if(binanceSymbolFor(id,info))auto.push('BINANCE');else if(derivSymbolFor(id))auto.push('DERIV');auto.push('BIQUOTE');
 const chain=[],notes=[];
 if(mode!=='auto'){const want=mode.toUpperCase(),s=sourceSupport(want,id,tf,info);if(s.ok)chain.push(want);else notes.push(MODE_LABELS[mode]+': '+s.reason)}
 for(const s of auto)if(!chain.includes(s)){const r=sourceSupport(s,id,tf,info);if(r.ok)chain.push(s);else if(mode==='auto'&&(s!=='BIQUOTE'||!chain.length))notes.push(MODE_LABELS[s.toLowerCase()]+': '+r.reason)}
 return {chain,notes,mode};
}

// ---------- parsers ----------
const finite=b=>[b.open,b.high,b.low,b.close].every(x=>Number.isFinite(x)&&x>0)&&Number.isFinite(b.time)&&b.time>0;
const TF_SECONDS={'1m':60,'3m':180,'5m':300,'15m':900,'30m':1800,'1h':3600,'2h':7200,'4h':14400,'1d':86400,'1w':604800};
const widthOf=tf=>TF_SECONDS[tf]||parseTf(tf)?.seconds||60;
export function binanceKlineRows(rows,tf,nowMs=Date.now()){
 if(!Array.isArray(rows))return [];
 return rows.map(r=>{const time=Math.floor(Number(r[0])/1000),close=Number(r[6]);return {time,open:Number(r[1]),high:Number(r[2]),low:Number(r[3]),close:Number(r[4]),volume:Number(r[5])||0,isOpen:(Number.isFinite(close)&&close>0?close+1:(time+widthOf(tf))*1000)>nowMs}}).filter(finite);
}
export function parseBinanceKline(packet,symbol,tf){
 const k=packet?.k;if(packet?.e!=='kline'||!k||packet.s!==symbol||k.i!==binanceInterval(tf))return null;
 const b={time:Math.floor(Number(k.t)/1000),open:Number(k.o),high:Number(k.h),low:Number(k.l),close:Number(k.c),volume:Number(k.v)||0,isOpen:!k.x};
 return finite(b)?b:null;
}
export function derivCandleList(list,granularity,nowSec=Date.now()/1000){
 if(!Array.isArray(list))return [];
 return list.map(c=>({time:Number(c.epoch),open:Number(c.open),high:Number(c.high),low:Number(c.low),close:Number(c.close),volume:0,isOpen:Number(c.epoch)+granularity>nowSec})).filter(finite).sort((a,b)=>a.time-b.time);
}
export function parseDerivOhlc(ohlc,symbol,granularity){
 if(!ohlc||ohlc.symbol!==symbol||Number(ohlc.granularity)!==granularity)return null;
 const b={time:Number(ohlc.open_time),open:Number(ohlc.open),high:Number(ohlc.high),low:Number(ohlc.low),close:Number(ohlc.close),volume:0,isOpen:true};
 return finite(b)?b:null;
}

// ---------- providers ----------
const memo={binanceRest:0,binanceStream:0,deriv:0}; // index of the endpoint that last worked (per page session)
export function _resetEndpointMemo(){memo.binanceRest=0;memo.binanceStream=0;memo.deriv=0}
const rotate=(list,start)=>list.map((_,i)=>list[(start+i)%list.length]);

async function binanceHistory(symbol,tf,{fetchFn,config,limit=config.limit,pages=1,signal}){
 const errors=[];const bases=rotate(config.binanceRest,memo.binanceRest);
 for(const base of bases){
  try{
   let candles=[],endTime=null;
   // Resampled intervals may need more than one 1000-bar page (e.g. 45s from 1s): walk back with endTime.
   for(let page=0;page<Math.max(1,pages);page++){
    const q={symbol,interval:binanceInterval(tf),limit:String(Math.min(1000,limit))};if(endTime)q.endTime=String(endTime);
    const r=await fetchFn(base+'/api/v3/klines?'+new URLSearchParams(q),{signal,headers:{accept:'application/json'}});
    if(!r.ok)throw Error('HTTP '+r.status);
    const rows=binanceKlineRows(await r.json(),tf);
    if(!rows.length)break;
    candles=[...rows.filter(b=>!candles.length||b.time<candles[0].time),...candles];
    if(rows.length<Math.min(1000,limit))break;endTime=rows[0].time*1000-1;
   }
   if(!candles.length)throw Error('candle kosong');
   memo.binanceRest=config.binanceRest.indexOf(base);return candles;
  }catch(e){if(signal?.aborted)throw e;errors.push(new URL(base).host+' '+e.message)}
 }
 throw Error('Binance REST gagal ('+errors.join('; ')+')');
}

// One socket with: per-endpoint open timeout, endpoint rotation until the first successful open,
// then a fixed reconnect delay after drops. `alive()` false makes every late event a no-op.
function managedSocket({urls,memoKey,deps,config,alive,onOpen,onMessage,onDrop,onFirstFail,onReconnecting}){
 let ws=null,timer=null,openTimer=null,everOpened=false,lastOpenOk=true,closedByUs=false,index=memo[memoKey]%urls.length,tried=0;
 const clear=()=>{deps.clearTimeout(timer);deps.clearTimeout(openTimer);timer=openTimer=null};
 function connect(){
  if(closedByUs||!alive())return;
  const url=urls[index];let sock;
  try{sock=new deps.WebSocket(url)}catch(e){return failed(null,e.message)}
  ws=sock;
  openTimer=deps.setTimeout(()=>{if(ws===sock&&sock.readyState!==1){failed(sock,'timeout');try{sock.close()}catch{}}},config.openTimeoutMs);
  sock.onopen=()=>{if(ws!==sock||!alive())return;deps.clearTimeout(openTimer);const first=!everOpened;everOpened=true;lastOpenOk=true;memo[memoKey]=index;onOpen(sock,{first,url})};
  sock.onmessage=e=>{if(ws!==sock||!alive())return;let msg;try{msg=JSON.parse(e.data)}catch{return}onMessage(msg,sock)};
  sock.onerror=()=>{};
  sock.onclose=()=>{if(ws!==sock)return;failed(sock,'closed')};
 }
 function failed(sock,why){
  if(sock&&ws!==sock)return;ws=null;clear();
  if(closedByUs||!alive())return;
  if(!everOpened){tried++;index=(index+1)%urls.length;if(tried<urls.length){connect();return}onFirstFail?.(why);return}
  onDrop?.();onReconnecting?.();
  if(!lastOpenOk)index=(index+1)%urls.length; // retry the same endpoint once, then rotate
  lastOpenOk=false;
  timer=deps.setTimeout(connect,config.reconnectMs);
 }
 connect();
 return {
  send(obj){try{if(ws&&ws.readyState===1){ws.send(JSON.stringify(obj));return true}}catch{}return false},
  close(){closedByUs=true;clear();const s=ws;ws=null;if(s){s.onopen=s.onmessage=s.onclose=s.onerror=null;try{s.close(1000)}catch{}}},
  get socket(){return ws}
 };
}

function startBinance(ctx){
 const {id,tf,info,deps,config}=ctx,symbol=binanceSymbolFor(id,info);
 return (async()=>{
  const candles=await binanceHistory(symbol,tf,ctx);
  if(!ctx.alive())throw ctx.aborted();
  return await new Promise((resolve,reject)=>{
   let done=false;
   ctx.onStop(()=>sock?.close());
   const sock=managedSocket({urls:rotate(config.binanceStream,0).map(b=>b+'/ws/'+symbol.toLowerCase()+'@kline_'+binanceInterval(tf)),memoKey:'binanceStream',deps,config,alive:ctx.alive,
    onOpen:(s,{first})=>{ctx.emit('status','connected');
     if(first&&!done){done=true;resolve({candles,stop:()=>sock.close(),info:{source:'rest',note:'BINANCE REST + WebSocket (browser)',aggregated:false,marketState:'open'}});return}
     // after a reconnect, fill the gap with the latest few closed candles
     binanceHistory(symbol,tf,{...ctx,limit:5}).then(list=>{if(ctx.alive())for(const b of list)ctx.emit('candle',b)}).catch(()=>{});
    },
    onMessage:msg=>{const b=parseBinanceKline(msg,symbol,tf);if(b)ctx.emit('candle',b)},
    onReconnecting:()=>ctx.emit('status','reconnecting','Binance WebSocket terputus · sambung ulang 3 dtk'),
    onFirstFail:why=>{if(!done){done=true;sock.close();reject(Error('Binance WebSocket gagal ('+why+')'))}}
   });
  });
 })();
}

function startDeriv(ctx){
 const {id,tf,deps,config}=ctx,symbol=derivSymbolFor(id),granularity=DERIV_GRANULARITY[tf];
 const urls=config.derivSockets.map(u=>u.replace('{appId}',encodeURIComponent(config.derivAppId)));
 return new Promise((resolve,reject)=>{
  let done=false,ended=false,reqId=0,current=0,subId=null,closed=false,pinger=null,historyTimer=null,lastTime=0,sock=null;
  const request=(s,{subscribe=true,count=ctx.limit||config.limit}={})=>{
   current=++reqId;
   const msg={ticks_history:symbol,style:'candles',granularity,count,end:'latest',adjust_start_time:1,req_id:current};
   if(subscribe)msg.subscribe=1;sock.send(msg);
  };
  const fail=why=>{if(done)return;done=true;stopAll();reject(Error('Deriv: '+why))};
  ctx.onStop(()=>stopAll());
  const stopAll=()=>{ended=true;deps.clearInterval(pinger);deps.clearTimeout(historyTimer);if(subId)sock?.send({forget:subId});sock?.close()};
  sock=managedSocket({urls,memoKey:'deriv',deps,config,alive:()=>ctx.alive()&&!ended,
   onOpen:(s,{first})=>{
    subId=null;request(s,{count:first?ctx.limit||config.limit:5});
    deps.clearInterval(pinger);pinger=deps.setInterval(()=>sock.send({ping:1}),config.pingMs);
    if(first){deps.clearTimeout(historyTimer);historyTimer=deps.setTimeout(()=>fail('tidak ada respons riwayat'),config.historyTimeoutMs)}
   },
   onMessage:msg=>{
    if(msg.msg_type==='ping'||msg.msg_type==='forget')return;
    if(msg.req_id&&msg.req_id!==current&&msg.msg_type!=='ohlc')return; // stale reply from an earlier request
    if(msg.error){
     const code=msg.error.code||'';
     if(code==='MarketIsClosed'&&msg.echo_req?.subscribe){closed=true;request(null,{subscribe:false,count:done?5:ctx.limit||config.limit});return}
     if(!done){fail(msg.error.message||code||'error');return}
     ctx.emit('status','error','Deriv: '+(msg.error.message||code));return;
    }
    if(msg.msg_type==='candles'){
     if(msg.subscription?.id)subId=msg.subscription.id;
     const candles=derivCandleList(msg.candles,granularity);
     if(!done){
      if(!candles.length){fail('candle kosong');return}
      done=true;deps.clearTimeout(historyTimer);lastTime=candles.at(-1).time;
      const marketState=closed?'closed':'open';
      if(closed){ended=true;deps.clearInterval(pinger);sock.close()} // market closed: history only, no fake ticks
      resolve({candles,stop:()=>stopAll(),info:{source:'rest',note:closed?'DERIV · pasar tutup · candle terakhir':'DERIV WebSocket (browser)',aggregated:false,marketState}});
      ctx.emit('status',closed?'closed':'connected',closed?'Pasar tutup (Deriv)':'');
      return;
     }
     for(const b of candles)if(b.time>=lastTime){lastTime=b.time;ctx.emit('candle',b)}
     ctx.emit('status',closed?'closed':'connected');
     if(closed){ended=true;deps.clearInterval(pinger);sock.close()}
     return;
    }
    if(msg.msg_type==='ohlc'){
     if(msg.subscription?.id)subId=msg.subscription.id;
     const b=parseDerivOhlc(msg.ohlc,symbol,granularity);if(b&&b.time>=lastTime){lastTime=b.time;ctx.emit('candle',b)}
    }
   },
   onDrop:()=>{deps.clearInterval(pinger);subId=null},
   onReconnecting:()=>ctx.emit('status','reconnecting','Deriv WebSocket terputus · sambung ulang 3 dtk'),
   onFirstFail:why=>fail('WebSocket gagal ('+why+')')
  });
 });
}

async function startGateway(ctx,gatewayId){
 const {tf,gateway}=ctx;
 const result=await gateway.getCandles(gatewayId,tf);
 if(!ctx.alive())throw ctx.aborted();
 const cancel=gateway.subscribeMarket(gatewayId,tf,b=>ctx.emit('candle',b),(s,r)=>ctx.emit('status',s,r),t=>ctx.emit('tick',t));
 return {candles:result.candles,stop:()=>{try{cancel?.()}catch{}},info:{source:result.source||'rest',note:result.note,aggregated:result.aggregated,lastUpdate:result.lastUpdate}};
}

// ---------- tick / trade streams (DETIK on Deriv, TICK, RENTANG) ----------
// Binance: GET /api/v3/trades (latest 1000 trades) seeds the bars, then the raw @trade stream (every trade, deduped by
// trade id) keeps building. Deriv: ticks_history style=ticks count<=5000 + subscribe; closed market = history only.
const tickSizeCache=new Map();
// Real price step of a crypto instrument for display precision (DOGE/SHIB/PEPE need more than 2 decimals).
// One cached exchangeInfo request per symbol; failures are silent (display falls back to magnitude-based precision).
export async function loadInstrumentTickSize(id,info={},{fetchFn=globalThis.fetch?.bind(globalThis),config=readConfig(),signal}={}){
 const symbol=binanceSymbolFor(id,info);if(!symbol||!fetchFn)return null;
 try{return await binanceTickSizeFor(symbol,{fetchFn,config,signal})}catch{return null}
}
export function binanceTickSize(exchangeInfo,symbol){
 const s=exchangeInfo?.symbols?.find?.(x=>x.symbol===symbol);const f=s?.filters?.find?.(x=>x.filterType==='PRICE_FILTER');
 const v=Number(f?.tickSize);return v>0?v:null;
}
async function binanceTickSizeFor(symbol,{fetchFn,config,signal}){
 if(tickSizeCache.has('B:'+symbol))return tickSizeCache.get('B:'+symbol);
 for(const base of rotate(config.binanceRest,memo.binanceRest)){
  try{const r=await fetchFn(base+'/api/v3/exchangeInfo?'+new URLSearchParams({symbol}),{signal,headers:{accept:'application/json'}});if(!r.ok)throw Error('HTTP '+r.status);
   const v=binanceTickSize(await r.json(),symbol);if(v){tickSizeCache.set('B:'+symbol,v);setSymbolTickSize('BINANCE:'+symbol,v);return v}}catch(e){if(signal?.aborted)throw e}
 }
 throw Error('tickSize Binance tidak tersedia');
}
export const derivPipToTickSize=pip=>{const n=Number(pip);if(!(n>0))return null;return n>=1&&Number.isInteger(n)?Number((10**-n).toFixed(n)):n};
export function parseBinanceTrade(packet,symbol){
 if(packet?.e!=='trade'||packet.s!==symbol)return null;const price=Number(packet.p);if(!(price>0))return null;
 return {id:Number(packet.t),time:Number(packet.T)/1000,price,volume:Number(packet.q)||0};
}
export function binanceTradeRows(rows){
 if(!Array.isArray(rows))return [];
 return rows.map(r=>({id:Number(r.id),time:Number(r.time)/1000,price:Number(r.price),volume:Number(r.qty)||0})).filter(t=>t.price>0&&Number.isFinite(t.time)).sort((a,b)=>a.id-b.id);
}
export function derivTickHistory(history){
 const prices=history?.prices||[],times=history?.times||[];const out=[];
 for(let i=0;i<Math.min(prices.length,times.length);i++){const price=Number(prices[i]),time=Number(times[i]);if(price>0&&Number.isFinite(time))out.push({time,price,volume:0})}
 return out;
}
function streamInfo(builder,extra){return {source:'stream',aggregated:false,stream:true,collected:builder.count,...extra}}
function startBinanceTrades(ctx){
 const {id,tf,info,deps,config}=ctx,symbol=binanceSymbolFor(id,info),kind=parseTf(tf).kind;
 return (async()=>{
  const tickSize=kind==='range'?await binanceTickSizeFor(symbol,ctx):null;
  let rows=[];
  for(const base of rotate(config.binanceRest,memo.binanceRest)){
   try{const r=await ctx.fetchFn(base+'/api/v3/trades?'+new URLSearchParams({symbol,limit:'1000'}),{headers:{accept:'application/json'}});if(!r.ok)throw Error('HTTP '+r.status);rows=binanceTradeRows(await r.json());break}catch{}
  }
  if(!ctx.alive())throw ctx.aborted();
  const builder=createTickBuilder(tf,{tickSize});const candles=buildFromTicks(builder,rows);let lastId=rows.at(-1)?.id||0;
  return await new Promise((resolve,reject)=>{
   let done=false;ctx.onStop(()=>sock?.close());
   const sock=managedSocket({urls:config.binanceStream.map(b=>b+'/ws/'+symbol.toLowerCase()+'@trade'),memoKey:'binanceStream',deps,config,alive:ctx.alive,
    onOpen:(s,{first})=>{ctx.emit('status','connected');if(first&&!done){done=true;resolve({candles,stop:()=>sock.close(),info:streamInfo(builder,{note:'BINANCE trade stream (browser) · '+rows.length+' trade terakhir',tickSize,marketState:'open'})})}},
    onMessage:msg=>{const t=parseBinanceTrade(msg,symbol);if(!t||t.id<=lastId)return;lastId=t.id;for(const b of builder.push(t))ctx.emit('candle',b);ctx.emit('progress',{count:builder.count})},
    onReconnecting:()=>ctx.emit('status','reconnecting','Binance WebSocket terputus · sambung ulang 3 dtk'),
    onFirstFail:why=>{if(!done){done=true;sock.close();reject(Error('Binance WebSocket gagal ('+why+')'))}}
   });
  });
 })();
}
function startDerivTicks(ctx){
 const {id,tf,deps,config}=ctx,symbol=derivSymbolFor(id),kind=parseTf(tf).kind;
 const urls=config.derivSockets.map(u=>u.replace('{appId}',encodeURIComponent(config.derivAppId)));
 return new Promise((resolve,reject)=>{
  let done=false,ended=false,reqId=0,current=0,subId=null,closed=false,pinger=null,historyTimer=null,builder=null,lastEpoch=0,sock=null,tickSize=null;
  const request=({subscribe=true,count=5000}={})=>{current=++reqId;const msg={ticks_history:symbol,style:'ticks',count,end:'latest',req_id:current};if(subscribe)msg.subscribe=1;sock.send(msg)};
  const fail=why=>{if(done)return;done=true;stopAll();reject(Error('Deriv: '+why))};
  const stopAll=()=>{ended=true;deps.clearInterval(pinger);deps.clearTimeout(historyTimer);if(subId)sock?.send({forget:subId});sock?.close()};
  ctx.onStop(()=>stopAll());
  const feed=t=>{if(t.time<lastEpoch)return;lastEpoch=t.time;for(const b of builder.push(t))ctx.emit('candle',b);ctx.emit('progress',{count:builder.count})};
  sock=managedSocket({urls,memoKey:'deriv',deps,config,alive:()=>ctx.alive()&&!ended,
   onOpen:(s,{first})=>{subId=null;request({count:first?5000:50});deps.clearInterval(pinger);pinger=deps.setInterval(()=>sock.send({ping:1}),config.pingMs);
    if(first){deps.clearTimeout(historyTimer);historyTimer=deps.setTimeout(()=>fail('tidak ada respons riwayat tick'),config.historyTimeoutMs)}},
   onMessage:msg=>{
    if(msg.msg_type==='ping'||msg.msg_type==='forget')return;
    if(msg.req_id&&msg.req_id!==current&&msg.msg_type!=='tick')return;
    if(msg.error){const code=msg.error.code||'';
     if(code==='MarketIsClosed'&&msg.echo_req?.subscribe){closed=true;request({subscribe:false,count:done?50:5000});return}
     if(!done){fail(msg.error.message||code||'error');return}
     ctx.emit('status','error','Deriv: '+(msg.error.message||code));return}
    if(msg.msg_type==='history'){
     if(msg.subscription?.id)subId=msg.subscription.id;
     const ticks=derivTickHistory(msg.history);
     if(!done){
      tickSize=derivPipToTickSize(msg.pip_size);
      if(kind==='range'&&!tickSize){fail('pip size tidak tersedia');return}
      try{builder=createTickBuilder(tf,{tickSize,tickVolume:true})}catch(e){fail(e.message);return}
      const candles=buildFromTicks(builder,ticks);lastEpoch=ticks.at(-1)?.time||0;
      done=true;deps.clearTimeout(historyTimer);
      if(closed){ended=true;deps.clearInterval(pinger);sock.close()}
      resolve({candles,stop:()=>stopAll(),info:streamInfo(builder,{note:closed?'DERIV · pasar tutup · '+ticks.length+' tick terakhir':'DERIV tick stream (browser)',tickSize,marketState:closed?'closed':'open'})});
      ctx.emit('status',closed?'closed':'connected',closed?'Pasar tutup (Deriv) · tick tidak mengalir':'');
      return;
     }
     for(const t of ticks)if(t.time>lastEpoch)feed(t);
     ctx.emit('status',closed?'closed':'connected');if(closed){ended=true;deps.clearInterval(pinger);sock.close()}
     return;
    }
    if(msg.msg_type==='tick'&&builder){if(msg.subscription?.id)subId=msg.subscription.id;const q=Number(msg.tick?.quote),e=Number(msg.tick?.epoch);if(msg.tick?.symbol===symbol&&q>0&&e>0)feed({time:e,price:q,volume:0})}
   },
   onDrop:()=>{deps.clearInterval(pinger);subId=null},
   onReconnecting:()=>ctx.emit('status','reconnecting','Deriv WebSocket terputus · sambung ulang 3 dtk'),
   onFirstFail:why=>fail('WebSocket gagal ('+why+')')
  });
 });
}

const defaultDeps=()=>({WebSocket:globalThis.WebSocket,fetch:(...a)=>globalThis.fetch(...a),setTimeout:(...a)=>globalThis.setTimeout(...a),clearTimeout:x=>globalThis.clearTimeout(x),setInterval:(...a)=>globalThis.setInterval(...a),clearInterval:x=>globalThis.clearInterval(x)});

// Start one chart feed. Returns {plan, ready, listen(handlers), stop()}.
// `ready` resolves with {candles, provider, source, note, aggregated, marketState, notes, errors} once history
// (and, for Binance/Deriv, the first WebSocket open) is in. Live events are buffered until listen().
export function startMarketFeed({id,tf,mode='auto',info={},gateway,deps={},config}){
 deps={...defaultDeps(),...deps};config=config||readConfig();
 const plan=planSources({id,tf,mode,info});
 let stopped=false,attempt=0,activeStop=null,handlers=null,abortAttempt=null;const queue=[];
 const aborted=()=>Object.assign(Error('dibatalkan'),{aborted:true});
 const ready=(async()=>{
  const errors=[];
  for(const provider of plan.chain){
   if(stopped)throw aborted();
   const mine=++attempt;
   const route=routeFor(provider,tf)||{how:'native',base:tf};
   const resample=route.how==='resample',agg=resample?new BucketAggregator(tf):null;
   const baseLimit=resample?Math.min(MAX_BASE[provider]||config.limit,Math.ceil(config.limit*route.ratio)):config.limit;
   const pages=resample&&provider==='BINANCE'?Math.min(BINANCE_RESAMPLE_PAGES,Math.ceil(config.limit*route.ratio/1000)):1;
   const deliver=(type,args)=>{if(handlers)handlers[type]?.(...args);else queue.push([type,args])};
   const ctx={id,tf:route.how==='ticks'?tf:route.base,info,deps,config,gateway,fetchFn:deps.fetch,aborted,alive:()=>!stopped&&attempt===mine,limit:baseLimit,pages,
    emit:(type,...args)=>{if(stopped||attempt!==mine)return;
     if(agg&&type==='candle'){const b=agg.push(args[0]);if(b)deliver('candle',[b]);return}
     deliver(type,args)},
    cleanups:[],onStop(fn){this.cleanups.push(fn)}};
   try{
    const work=route.how==='ticks'?(provider==='BINANCE'?startBinanceTrades(ctx):startDerivTicks(ctx)):provider==='BINANCE'?startBinance(ctx):provider==='DERIV'?startDeriv(ctx):startGateway(ctx,provider==='CTRADER'?id:biquoteIdFor(id));
    // stop() while this source is still loading: release its socket and abandon the attempt
    const abort=new Promise((_,reject)=>{abortAttempt=()=>{for(const fn of ctx.cleanups)try{fn()}catch{}reject(aborted())}});
    work.then(r=>{if(stopped)r.stop()},()=>{});
    const r=await Promise.race([work,abort]);abortAttempt=null;
    if(stopped){r.stop();throw aborted()}
    activeStop=r.stop;
    let candles=r.candles,extra={};
    if(resample){
     // A full base page most likely starts mid-bucket: drop that first (partial) aggregated bar.
     const full=r.candles.length>=baseLimit*Math.max(1,pages)*0.98||provider==='BIQUOTE'||provider==='CTRADER';
     candles=resampleCandles(r.candles,tf,{dropPartialFirst:full});agg.seed(r.candles);
     extra={aggregated:true,base:route.base,note:(r.info.note?r.info.note+' · ':'')+'diagregasi dari '+(parseTf(route.base)?.short||route.base)};
    }
    return {...r.info,...extra,candles,provider,route:route.how,base:route.base,mode:plan.mode,notes:[...plan.notes,...errors],errors,fallback:provider!==plan.chain[0]};
   }catch(e){if(e?.aborted||stopped)throw aborted();errors.push(e.message||String(e));queue.length=0}
  }
  throw Error(errors.length?errors.join(' · '):(plan.notes.join(' · ')||'Tidak ada sumber data untuk simbol/timeframe ini'));
 })();
 ready.catch(()=>{});
 return {
  plan,ready,
  listen(h){handlers=h;const q=queue.splice(0);for(const [type,args] of q)handlers[type]?.(...args)},
  stop(){if(stopped)return;stopped=true;attempt++;queue.length=0;handlers=null;try{activeStop?.()}catch{}activeStop=null;abortAttempt?.();abortAttempt=null}
 };
}

// ---------- older history (infinite scroll to the left) ----------
// Only Binance (klines endTime) and Deriv (ticks_history end) can page backwards. Biquote's /ohlc already returns
// its full retention in the first load (a `to` before the oldest bar returns 0 bars, checked 2026-12-06) and
// cTrader is read through the broker gateway, so both report "no more history".
export const HISTORY_PAGE=1000;
export const MAX_HISTORY_BARS=10000;
// Tick and range bars (synthetic time axis) and Deriv seconds (built from live ticks) have no pageable history.
export function canPageHistory(provider,tf){
 if(provider!=='BINANCE'&&provider!=='DERIV')return false;
 if(tf===undefined)return true;
 const r=routeFor(provider,tf);return Boolean(r&&r.how!=='ticks');
}
// Deriv pages can start mid-bucket on native intervals; resampled bars are already bucket aligned.
export function historyAlign(provider,tf){const r=routeFor(provider,tf);return provider==='DERIV'&&r?.how==='native'?DERIV_GRANULARITY[tf]||0:0}
export function historyRequest(provider,{id,tf,info={},oldest,limit=HISTORY_PAGE}){
 if(!Number.isFinite(oldest)||oldest<=0)return null;
 if(provider==='BINANCE'){const symbol=binanceSymbolFor(id,info);if(!symbol||!BINANCE_INTERVALS.has(tf))return null;return {symbol,interval:binanceInterval(tf),endTime:String(oldest*1000-1),limit:String(limit)}}
 if(provider==='DERIV'){const symbol=derivSymbolFor(id),granularity=DERIV_GRANULARITY[tf];if(!symbol||!granularity)return null;return {ticks_history:symbol,style:'candles',granularity,count:limit,end:oldest-1}} // no subscribe
 return null;
}
// Prepend an older batch: only bars strictly older than the current first bar count (Deriv answers an out-of-range
// `end` with recent candles), duplicates collapse onto the current copy, result is ascending.
// Deriv's first candle of a page can start mid-bucket (e.g. 10:15 on 1H); with `align` such partial bars are dropped
// from the batch and a partial leading current bar is replaced by the full bar of the same bucket.
export function mergeOlderCandles(older,current,{align=0}={}){
 const cur=Array.isArray(current)?current:[];const first=cur[0]?.time??Infinity;
 let batch=(Array.isArray(older)?older:[]).filter(b=>b&&Number.isFinite(b.time)&&b.time<first);
 let rest=cur;
 if(align>0){
  batch=batch.filter(b=>b.time%align===0);
  if(batch.length&&rest.length&&rest[0].time%align!==0){const bucket=rest[0].time-rest[0].time%align;if(batch.some(b=>b.time===bucket))rest=rest.slice(1)}
 }
 const map=new Map();for(const b of batch)map.set(b.time,{...b,isOpen:false});
 const olderSorted=[...map.values()].sort((a,b)=>a.time-b.time);
 return {merged:olderSorted.length?[...olderSorted,...rest]:cur,added:olderSorted.length-(cur.length-rest.length),olderCount:olderSorted.length};
}
async function binanceOlder(req,tf,{fetchFn,config,signal}){
 const errors=[];
 for(const base of rotate(config.binanceRest,memo.binanceRest)){
  try{
   const r=await fetchFn(base+'/api/v3/klines?'+new URLSearchParams(req),{signal,headers:{accept:'application/json'}});
   if(!r.ok)throw Error('HTTP '+r.status);
   const rows=await r.json();memo.binanceRest=config.binanceRest.indexOf(base);return binanceKlineRows(rows,tf);
  }catch(e){if(signal?.aborted)throw e;errors.push(new URL(base).host+' '+e.message)}
 }
 throw Error('Binance riwayat gagal ('+errors.join('; ')+')');
}
// Short-lived socket per page, so the live `ohlc` subscription on the main socket is never touched.
function derivOlder(req,{deps,config,signal}){
 const urls=rotate(config.derivSockets.map(u=>u.replace('{appId}',encodeURIComponent(config.derivAppId))),memo.deriv);
 return new Promise((resolve,reject)=>{
  let i=0,ws=null,timer=null,settled=false;
  const finish=(err,val)=>{if(settled)return;settled=true;deps.clearTimeout(timer);if(ws){ws.onopen=ws.onmessage=ws.onclose=ws.onerror=null;try{ws.close(1000)}catch{}}signal?.removeEventListener?.('abort',onAbort);err?reject(err):resolve(val)};
  const onAbort=()=>finish(Object.assign(Error('dibatalkan'),{name:'AbortError',aborted:true}));
  if(signal?.aborted)return onAbort();signal?.addEventListener?.('abort',onAbort);
  const next=why=>{if(settled)return;if(i>=urls.length)return finish(Error('Deriv riwayat gagal ('+why+')'));const url=urls[i++];
   try{ws=new deps.WebSocket(url)}catch(e){return next(e.message)}
   const sock=ws;deps.clearTimeout(timer);timer=deps.setTimeout(()=>{if(ws===sock)next('timeout')},config.historyTimeoutMs);
   sock.onopen=()=>{if(ws!==sock)return;memo.deriv=config.derivSockets.findIndex(u=>u.replace('{appId}',encodeURIComponent(config.derivAppId))===url);sock.send(JSON.stringify({...req,req_id:1}))};
   sock.onmessage=e=>{if(ws!==sock)return;let m;try{m=JSON.parse(e.data)}catch{return}
    if(m.msg_type==='ping')return;
    if(m.error)return finish(Error('Deriv: '+(m.error.message||m.error.code)));
    if(m.msg_type==='candles')finish(null,derivCandleList(m.candles,req.granularity,Infinity));};
   sock.onerror=()=>{};sock.onclose=()=>{if(ws===sock&&!settled)next('closed')};
  };
  next('');
 });
}
// One older page for the chart's current provider. Resolves to candles (possibly empty = nothing older).
// Resampled intervals request a page of base candles ending just before `oldest` (the first loaded bucket start),
// aggregate it and drop the page's first bucket when the page was full (it most likely started mid-bucket).
export async function fetchOlderCandles({provider,id,tf,info={},oldest,signal,deps={},config,limit=HISTORY_PAGE}){
 deps={...defaultDeps(),...deps};config=config||readConfig();
 const route=routeFor(provider,tf);if(!route||route.how==='ticks')return [];
 const base=route.how==='resample'?route.base:tf;
 const baseLimit=route.how==='resample'?Math.min(MAX_BASE[provider]||limit,Math.max(limit,Math.ceil(limit*route.ratio/4))):limit;
 const req=historyRequest(provider,{id,tf:base,info,oldest,limit:baseLimit});if(!req)return [];
 const rows=provider==='BINANCE'?await binanceOlder(req,base,{fetchFn:deps.fetch,config,signal}):await derivOlder(req,{deps,config,signal});
 if(route.how!=='resample')return rows;
 const end=bucketStart(oldest,tf)??oldest;
 return resampleCandles(rows.filter(b=>b.time<end),tf,{dropPartialFirst:rows.length>=baseLimit*0.98});
}
