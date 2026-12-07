// Replay trading simulator (pure, no DOM, no network). Separate from the live paper-trading account
// (src/paper-trading.js): own storage namespace, own balance, prices come only from revealed replay bars.
//
// Rules (documented for the user):
// - Bars carry one price (mid). Bid = mid - spread/2, Ask = mid + spread/2; spread defaults to 0 (price units).
// - Market BUY fills at Ask, SELL at Bid of the last revealed close. Long positions close at Bid, shorts at Ask.
// - Pending orders are checked on every newly revealed segment (bar): Buy Limit fills when Ask <= price,
//   Sell Limit when Bid >= price, Buy Stop when Ask >= price, Sell Stop when Bid <= price. Fill at the order price,
//   or at the segment open when the market gapped through it.
// - TP/SL use segment high/low. Gap beyond a level at the open closes at the open. If both TP and SL lie inside one
//   segment the SL is taken (conservative, order inside a bar is unknown). On the segment where a pending order
//   fills only the SL is checked (pessimistic); TP needs a later segment.
// - Lots × contract size: forex 100,000 units, XAU 100 oz, XAG 5,000 oz, other metals 100, crypto 1 coin,
//   indices / everything else 1 unit. P&L is converted to USD: USD/USDT/USDC quote = 1:1, USD base = ÷ price,
//   other quotes use a fixed approximate rate (flagged approx).
export const REPLAY_DEFAULT_BALANCE=10000;
export const ORDER_TYPES=Object.freeze(['buy_limit','sell_limit','buy_stop','sell_stop']);
export const ORDER_LABELS=Object.freeze({buy_limit:'Buy Limit',sell_limit:'Sell Limit',buy_stop:'Buy Stop',sell_stop:'Sell Stop'});
const MAX_OPEN=40,MAX_HISTORY=500;
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const r8=n=>Math.round(n*1e8)/1e8;
const r2=n=>Math.round(n*100)/100;
const USD_QUOTES=new Set(['USD','USDT','USDC','BUSD','FDUSD','TUSD','DAI']);
const FX=new Set(['EUR','GBP','AUD','NZD','USD','CAD','CHF','JPY','SGD','HKD','NOK','SEK','DKK','PLN','MXN','ZAR','TRY','CNH','CZK','HUF']);
// Approximate USD value of one unit of currency (only for crosses whose quote is not USD).
export const APPROX_USD=Object.freeze({EUR:1.08,GBP:1.27,AUD:0.66,NZD:0.6,CAD:0.73,CHF:1.12,JPY:1/150,SGD:0.74,HKD:0.128,NOK:0.093,SEK:0.095,DKK:0.145,PLN:0.25,MXN:0.055,ZAR:0.054,TRY:0.03,CNH:0.14,CZK:0.043,HUF:0.0027});
const INDEX_QUOTES=[[/^(US|NAS|SPX|DJ|DOW|NDX|RUT)/,'USD'],[/^(DE|GER|FR|FRA|EU|STOXX)/,'EUR'],[/^(UK|FTSE)/,'GBP'],[/^(JP|JPN|NIK)/,'JPY'],[/^(AUS|ASX)/,'AUD'],[/^(HK|HSI)/,'HKD']];

export function contractSpec(id,info={}){
 const sym=String(info.symbol||String(id||'').split(':').pop()||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
 const provider=String(info.provider||String(id||'').split(':')[0]||'').toUpperCase();
 const market=String(info.market||'').toLowerCase();
 if(/^XAU/.test(sym))return {kind:'metal',size:100,base:'XAU',quote:sym.slice(3,6)||'USD',unit:'oz'};
 if(/^XAG/.test(sym))return {kind:'metal',size:5000,base:'XAG',quote:sym.slice(3,6)||'USD',unit:'oz'};
 if(/^X(PT|PD)/.test(sym))return {kind:'metal',size:100,base:sym.slice(0,3),quote:sym.slice(3,6)||'USD',unit:'oz'};
 if(provider==='BINANCE'||market.includes('crypto')||/(USDT|USDC|BUSD|FDUSD)$/.test(sym)){
  const quote=info.quoteAsset||(sym.match(/(USDT|USDC|BUSD|FDUSD|BTC|ETH|BNB|TRY|EUR)$/)?.[1])||'USDT';
  return {kind:'crypto',size:1,base:info.baseAsset||sym.slice(0,Math.max(1,sym.length-quote.length)),quote,unit:'coin'};
 }
 if(sym.length===6&&FX.has(sym.slice(0,3))&&FX.has(sym.slice(3)))return {kind:'forex',size:100000,base:sym.slice(0,3),quote:sym.slice(3),unit:'unit'};
 const q=INDEX_QUOTES.find(([re])=>re.test(sym))?.[1]||'USD';
 return {kind:'index',size:1,base:sym,quote:q,unit:'unit'};
}
// USD per 1 unit of the quote currency at `price`; {rate, approx}.
export function quoteToUsd(spec,price){
 if(USD_QUOTES.has(spec.quote))return {rate:1,approx:false};
 if(spec.base==='USD'&&finite(price)&&price>0)return {rate:1/price,approx:false};
 const r=APPROX_USD[spec.quote];return {rate:finite(r)?r:1,approx:true};
}
export function pnlUsd(side,lots,spec,entry,exit){
 const dir=side==='buy'?1:-1;const raw=(exit-entry)*dir*lots*spec.size;const {rate,approx}=quoteToUsd(spec,exit);
 return {usd:r2(raw*rate),approx};
}
export const bidAsk=(mid,spread=0)=>({bid:r8(mid-(spread||0)/2),ask:r8(mid+(spread||0)/2)});

export function createReplayAccount(balance=REPLAY_DEFAULT_BALANCE){
 const initial=finite(balance)&&balance>0?balance:REPLAY_DEFAULT_BALANCE;
 return {version:1,initial,balance:initial,spread:0,positions:[],orders:[],history:[],seq:0};
}
export function normalizeReplayAccount(raw){
 if(!raw||typeof raw!=='object'||raw.version!==1)return createReplayAccount();
 const a=createReplayAccount(finite(raw.initial)?raw.initial:REPLAY_DEFAULT_BALANCE);
 a.balance=finite(raw.balance)?raw.balance:a.initial;a.spread=finite(raw.spread)&&raw.spread>=0?raw.spread:0;a.seq=Number.isInteger(raw.seq)?raw.seq:0;
 const ok=p=>p&&typeof p.symbol==='string'&&['buy','sell'].includes(p.side)&&p.lots>0&&p.size>0;
 a.positions=(Array.isArray(raw.positions)?raw.positions:[]).filter(p=>ok(p)&&p.entry>0).slice(0,MAX_OPEN);
 a.orders=(Array.isArray(raw.orders)?raw.orders:[]).filter(o=>ok(o)&&ORDER_TYPES.includes(o.type)&&o.price>0).slice(0,MAX_OPEN);
 a.history=(Array.isArray(raw.history)?raw.history:[]).filter(h=>h&&typeof h.symbol==='string'&&finite(h.pnl)).slice(-MAX_HISTORY);
 return a;
}
const level=v=>{if(v===''||v===null||v===undefined)return null;const n=Number(v);return finite(n)&&n>0?n:NaN};
// TP/SL sides relative to a reference price (entry for positions, order price for pending orders).
export function validateLevels(side,ref,sl,tp){
 const s=level(sl),t=level(tp);
 if(Number.isNaN(s))throw Error('Stop loss tidak valid');if(Number.isNaN(t))throw Error('Take profit tidak valid');
 if(s!==null&&(side==='buy'?s>=ref:s<=ref))throw Error(side==='buy'?'SL harus di bawah harga entry untuk Buy':'SL harus di atas harga entry untuk Sell');
 if(t!==null&&(side==='buy'?t<=ref:t>=ref))throw Error(side==='buy'?'TP harus di atas harga entry untuk Buy':'TP harus di bawah harga entry untuk Sell');
 return {sl:s,tp:t};
}
const sideOf=type=>type.startsWith('buy')?'buy':'sell';
// Order type implied by a price on the chart for a direction (limit = better than market, stop = worse).
export function pendingTypeFor(side,price,mid,spread=0){const {bid,ask}=bidAsk(mid,spread);return side==='buy'?(price<ask?'buy_limit':'buy_stop'):(price>bid?'sell_limit':'sell_stop')}
export function validatePending(type,price,mid,spread=0){
 if(!ORDER_TYPES.includes(type))throw Error('Tipe order tidak dikenal');if(!finite(price)||!(price>0))throw Error('Harga order tidak valid');
 const {bid,ask}=bidAsk(mid,spread);
 if(type==='buy_limit'&&!(price<ask))throw Error('Buy Limit harus di bawah harga Ask');
 if(type==='sell_limit'&&!(price>bid))throw Error('Sell Limit harus di atas harga Bid');
 if(type==='buy_stop'&&!(price>ask))throw Error('Buy Stop harus di atas harga Ask');
 if(type==='sell_stop'&&!(price<bid))throw Error('Sell Stop harus di bawah harga Bid');
}
function checkLots(lots){const n=Number(lots);if(!(n>0)||!finite(n)||n>1000)throw Error('Lot harus antara 0 dan 1000');return n}
function nextId(acc,prefix){acc.seq=(acc.seq||0)+1;return prefix+acc.seq}
function room(acc){if(acc.positions.length+acc.orders.length>=MAX_OPEN)throw Error('Maksimal '+MAX_OPEN+' posisi/order replay')}

export function placeMarket(acc,{symbol,spec,side,lots,mid,sl,tp,time}){
 if(!['buy','sell'].includes(side))throw Error('Arah order tidak valid');if(!finite(mid)||!(mid>0))throw Error('Harga replay belum tersedia');
 room(acc);lots=checkLots(lots);const {bid,ask}=bidAsk(mid,acc.spread);const entry=side==='buy'?ask:bid;
 const lv=validateLevels(side,entry,sl,tp);
 const p={id:nextId(acc,'P'),symbol,side,lots,size:spec.size,spec,entry,sl:lv.sl,tp:lv.tp,openedAt:time,type:'market'};
 acc.positions.push(p);return p;
}
export function placePending(acc,{symbol,spec,type,lots,price,mid,sl,tp,time}){
 room(acc);lots=checkLots(lots);price=Number(price);validatePending(type,price,mid,acc.spread);
 const lv=validateLevels(sideOf(type),price,sl,tp);
 const o={id:nextId(acc,'O'),symbol,type,side:sideOf(type),lots,size:spec.size,spec,price,sl:lv.sl,tp:lv.tp,placedAt:time};
 acc.orders.push(o);return o;
}
export function cancelOrder(acc,id){const o=acc.orders.find(x=>x.id===id);if(!o)return null;acc.orders=acc.orders.filter(x=>x.id!==id);return o}
function record(acc,p,exit,reason,time){
 const {usd,approx}=pnlUsd(p.side,p.lots,p.spec,p.entry,exit);
 const h={id:p.id,symbol:p.symbol,side:p.side,lots:p.lots,entry:p.entry,exit:r8(exit),sl:p.sl,tp:p.tp,pnl:usd,approx,reason,type:p.type||'market',openedAt:p.openedAt,closedAt:time};
 acc.balance=r2(acc.balance+usd);acc.positions=acc.positions.filter(x=>x.id!==p.id);acc.history.push(h);if(acc.history.length>MAX_HISTORY)acc.history.shift();return h;
}
// Manual close at the current revealed price (long at Bid, short at Ask).
export function closeAt(acc,id,mid,{reason='manual',time}={}){
 const p=acc.positions.find(x=>x.id===id);if(!p||!finite(mid))return null;const {bid,ask}=bidAsk(mid,acc.spread);
 return record(acc,p,p.side==='buy'?bid:ask,reason,time);
}
export function floatingPnl(p,mid,spread=0){if(!finite(mid))return null;const {bid,ask}=bidAsk(mid,spread);return pnlUsd(p.side,p.lots,p.spec,p.entry,p.side==='buy'?bid:ask)}
// Move TP / SL (and the price of a pending order) after a drag or an edit. Throws on an invalid side.
export function modifyLevels(acc,id,{sl,tp,price},mid){
 const p=acc.positions.find(x=>x.id===id);
 if(p){const lv=validateLevels(p.side,p.entry,sl===undefined?p.sl:sl,tp===undefined?p.tp:tp);p.sl=lv.sl;p.tp=lv.tp;return p}
 const o=acc.orders.find(x=>x.id===id);if(!o)return null;
 const np=price===undefined?o.price:Number(price);
 if(price!==undefined)validatePending(o.type,np,mid,acc.spread);
 const lv=validateLevels(o.side,np,sl===undefined?o.sl:sl,tp===undefined?o.tp:tp);o.price=np;o.sl=lv.sl;o.tp=lv.tp;return o;
}
// Exit check for one segment. `fresh` = position filled inside this segment (only SL is checked then).
function exitFor(p,seg,s,fresh){
 const h=s/2;
 if(p.side==='buy'){
  const open=seg.open-h,low=seg.low-h,high=seg.high-h;
  if(!fresh){if(p.sl!==null&&open<=p.sl)return {price:open,reason:'sl'};if(p.tp!==null&&open>=p.tp)return {price:open,reason:'tp'}}
  if(p.sl!==null&&low<=p.sl)return {price:p.sl,reason:'sl'};
  if(!fresh&&p.tp!==null&&high>=p.tp)return {price:p.tp,reason:'tp'};
 }else{
  const open=seg.open+h,low=seg.low+h,high=seg.high+h;
  if(!fresh){if(p.sl!==null&&open>=p.sl)return {price:open,reason:'sl'};if(p.tp!==null&&open<=p.tp)return {price:open,reason:'tp'}}
  if(p.sl!==null&&high>=p.sl)return {price:p.sl,reason:'sl'};
  if(!fresh&&p.tp!==null&&low<=p.tp)return {price:p.tp,reason:'tp'};
 }
 return null;
}
function fillFor(o,seg,s){
 const h=s/2;
 if(o.type==='buy_limit'){const open=seg.open+h;if(open<=o.price)return open;return seg.low+h<=o.price?o.price:null}
 if(o.type==='sell_limit'){const open=seg.open-h;if(open>=o.price)return open;return seg.high-h>=o.price?o.price:null}
 if(o.type==='buy_stop'){const open=seg.open+h;if(open>=o.price)return open;return seg.high+h>=o.price?o.price:null}
 const open=seg.open-h;if(open<=o.price)return open;return seg.low-h<=o.price?o.price:null; // sell_stop
}
// Run the newly revealed segments (chronological) through pending orders and open positions of `symbol`.
// Returns events [{kind:'fill'|'tp'|'sl', ...}].
export function processSegments(acc,symbol,segments){
 const events=[];const s=acc.spread||0;
 for(const seg of segments||[]){
  for(const p of [...acc.positions]){if(p.symbol!==symbol)continue;const x=exitFor(p,seg,s,false);if(x){const h=record(acc,p,x.price,x.reason,seg.end??seg.time);events.push({kind:x.reason,trade:h})}}
  for(const o of [...acc.orders]){
   if(o.symbol!==symbol)continue;const fill=fillFor(o,seg,s);if(fill===null)continue;
   acc.orders=acc.orders.filter(x=>x.id!==o.id);
   const p={id:o.id.replace(/^O/,'P'),symbol,side:o.side,lots:o.lots,size:o.size,spec:o.spec,entry:r8(fill),sl:o.sl,tp:o.tp,openedAt:seg.time,type:o.type};
   acc.positions.push(p);events.push({kind:'fill',order:o,position:p});
   const x=exitFor(p,seg,s,true);if(x){const h=record(acc,p,x.price,x.reason,seg.end??seg.time);events.push({kind:x.reason,trade:h})}
  }
 }
 return events;
}
// Close everything of `symbol` (exit / re-select): positions at the revealed price, pending orders cancelled.
export function flatten(acc,symbol,mid,{reason='exit',time}={}){
 const closed=[];for(const p of [...acc.positions])if(p.symbol===symbol){const h=closeAt(acc,p.id,mid,{reason,time});if(h)closed.push(h)}
 const cancelled=acc.orders.filter(o=>o.symbol===symbol);acc.orders=acc.orders.filter(o=>o.symbol!==symbol);
 return {closed,cancelled};
}
export function replayStats(acc){
 const h=acc.history;let wins=0,losses=0,gp=0,gl=0,eq=acc.initial,peak=acc.initial,maxDd=0;
 for(const t of h){if(t.pnl>0){wins++;gp+=t.pnl}else if(t.pnl<0){losses++;gl+=-t.pnl}eq+=t.pnl;if(eq>peak)peak=eq;const dd=peak-eq;if(dd>maxDd)maxDd=dd}
 const total=h.length;
 return {total,wins,losses,winRate:total?r2(wins/total*100):0,net:r2(acc.balance-acc.initial),balance:r2(acc.balance),grossProfit:r2(gp),grossLoss:r2(gl),
  profitFactor:gl>0?r2(gp/gl):(gp>0?Infinity:0),maxDrawdown:r2(maxDd),maxDrawdownPct:peak>0?r2(maxDd/peak*100):0,approx:h.some(t=>t.approx)};
}
export function resetReplayAccount(acc,balance=acc.initial){const fresh=createReplayAccount(balance);fresh.spread=acc.spread||0;Object.assign(acc,fresh);return acc}

// ---------------------------------------------------------------- display (Chart Settings → Trading)
// P&L text for a replay line in the unit chosen under Trading → "Nilai keuntungan dan kerugian":
//   money   "+$12.30" (contract-aware USD, same number as the account) — optionally with points
//   ticks   "+125 tick" (price distance / instrument tick)
//   percent "+1.25%"  (price distance / entry)
const sMoney=v=>{const a=Math.abs(v)<0.005?0:v;return (a<0?'-$':'+$')+Math.abs(a).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})};
export function replayPnlText(p,price,mode='money',{tickSize=0.01,points=false}={}){
 if(!p||!finite(price)||!finite(p.entry))return '–';
 const dir=p.side==='sell'?-1:1,diff=(price-p.entry)*dir,tick=tickSize>0?tickSize:0.01,ticks=Math.round(diff/tick);
 if(mode==='ticks')return (ticks>=0?'+':'')+ticks+' tick';
 if(mode==='percent'){const v=p.entry?diff/p.entry*100:0,a=Math.abs(v)<0.005?0:v;return (a>=0?'+':'')+a.toFixed(2)+'%'}
 return sMoney(pnlUsd(p.side,p.lots,p.spec,p.entry,price).usd)+(points?' · '+ticks+' pts':'');
}
// Which replay notifications to show: Trading → "Hanya tampilkan notifikasi penolakan" keeps errors only.
export const replayToastAllowed=(prefs,type)=>!(prefs&&prefs.rejectOnly)||type==='error';
