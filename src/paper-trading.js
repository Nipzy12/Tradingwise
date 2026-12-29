// Local paper-trading simulator. Pure functions; no network, no real orders.
// Prices always come from the caller (the live market feed); this module never invents them.
export const PAPER_DEFAULT_BALANCE=10000;
export const PAPER_LEVERAGES=[1,2,5,10,20,50,100];
const MAX_POSITIONS=50,MAX_HISTORY=200;
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const round=n=>Math.round(n*1e8)/1e8;
const optionalLevel=v=>{if(v===''||v===null||v===undefined)return null;const n=Number(v);return finite(n)&&n>0?n:NaN};

export function createAccount(balance=PAPER_DEFAULT_BALANCE){
 const initial=finite(balance)&&balance>0?balance:PAPER_DEFAULT_BALANCE;
 return {version:1,initial,balance:initial,positions:[],orders:[],history:[],seq:0};
}

function cleanPosition(p){
 if(!p||typeof p.symbol!=='string'||!['buy','sell'].includes(p.side))return null;
 const qty=Number(p.qty),entry=Number(p.entry);if(!(qty>0)||!(entry>0))return null;
 const lev=PAPER_LEVERAGES.includes(Number(p.leverage))?Number(p.leverage):1;
 const sl=optionalLevel(p.sl),tp=optionalLevel(p.tp);
 return {id:String(p.id||Date.now()),symbol:p.symbol,side:p.side,qty,entry,leverage:lev,sl:Number.isNaN(sl)?null:sl,tp:Number.isNaN(tp)?null:tp,openedAt:Number(p.openedAt)||0};
}

// Pending (Limit/Stop) order for the live paper account (Tahap 3). Same validation shape as
// the replay pending orders, but against the live last price (no spread: the feed has no bid/ask).
export const PENDING_TYPES=Object.freeze(['buy_limit','sell_limit','buy_stop','sell_stop']);
export const PENDING_LABELS=Object.freeze({buy_limit:'Buy Limit',sell_limit:'Sell Limit',buy_stop:'Buy Stop',sell_stop:'Sell Stop'});
function cleanPending(o){
 if(!o||typeof o.symbol!=='string'||!PENDING_TYPES.includes(o.type))return null;
 const qty=Number(o.qty),price=Number(o.price);if(!(qty>0)||!(price>0))return null;
 const lev=PAPER_LEVERAGES.includes(Number(o.leverage))?Number(o.leverage):1;
 const sl=optionalLevel(o.sl),tp=optionalLevel(o.tp);
 if(Number.isNaN(sl)||Number.isNaN(tp))return null;
 return {id:String(o.id||Date.now()),symbol:o.symbol,type:o.type,side:o.type.startsWith('buy')?'buy':'sell',qty,price,leverage:lev,sl,tp,placedAt:Number(o.placedAt)||0};
}
export function pendingTypeForLive(side,price,ref){
 if(!finite(price)||!finite(ref)||!(ref>0))return null;
 return side==='buy'?(price<ref?'buy_limit':'buy_stop'):(price>ref?'sell_limit':'sell_stop');
}
export function validatePendingLive(type,price,ref){
 if(!PENDING_TYPES.includes(type))throw Error('Tipe order tidak dikenal');
 if(!finite(price)||!(price>0))throw Error('Harga order tidak valid');
 if(!finite(ref)||!(ref>0))throw Error('Harga live belum tersedia');
 if(type==='buy_limit'&&!(price<ref))throw Error('Buy Limit harus di bawah harga saat ini');
 if(type==='sell_limit'&&!(price>ref))throw Error('Sell Limit harus di atas harga saat ini');
 if(type==='buy_stop'&&!(price>ref))throw Error('Buy Stop harus di atas harga saat ini');
 if(type==='sell_stop'&&!(price<ref))throw Error('Sell Stop harus di bawah harga saat ini');
}
export function placePendingOrder(account,{symbol,type,qty,price,sl,tp,leverage=1,time=Date.now()},priceOf=()=>null){
 if(typeof symbol!=='string'||!symbol)throw Error('Simbol tidak valid');
 const ref=priceOf(symbol);
 validatePendingLive(type,price,ref);
 const side=type.startsWith('buy')?'buy':'sell';
 const levels=validateOrder({side,qty,price,sl,tp});
 if(account.positions.length+(account.orders?.length||0)>=MAX_POSITIONS)throw Error('Maksimal '+MAX_POSITIONS+' posisi/order simulasi');
 const lev=PAPER_LEVERAGES.includes(Number(leverage))?Number(leverage):1;
 const order={id:'O'+(++account.seq)+'-'+time,symbol,type,side,qty:Number(qty),price:Number(price),leverage:lev,sl:levels.sl,tp:levels.tp,placedAt:time};
 (account.orders??=[]).push(order);
 return order;
}
export function cancelPendingOrder(account,id){
 const o=(account.orders||[]).find(x=>x.id===id);if(!o)return null;
 account.orders=account.orders.filter(x=>x.id!==id);return o;
}
// Fill pending orders whose trigger price was reached by the latest live price.
// A fill opens a market position at the order price (no spread on the live feed).
// Returns [{order, position}] — fills, not journal entries.
export function checkPending(account,symbol,price,time=Date.now(),priceOf=()=>null){
 if(!finite(price)||!(price>0))return [];
 const fills=[];
 for(const o of [...(account.orders||[])]){
  if(o.symbol!==symbol)continue;
  const hit=o.type==='buy_limit'?price<=o.price:o.type==='sell_limit'?price>=o.price:o.type==='buy_stop'?price>=o.price:price<=o.price;
  if(!hit)continue;
  account.orders=account.orders.filter(x=>x.id!==o.id);
  try{
   const position=openPosition(account,{symbol:o.symbol,side:o.side,qty:o.qty,price:o.price,sl:o.sl,tp:o.tp,leverage:o.leverage,time},priceOf);
   fills.push({order:o,position});
  }catch{/* margin penuh: order dibatalkan tanpa posisi */}
 }
 return fills;
}
// Close every open position at its current mark. Returns the close records (journal entries).
export function closeAllPositions(account,priceOf,{time=Date.now(),reason='manual'}={}){
 const records=[];
 for(const p of [...account.positions]){const price=priceOf(p.symbol);if(!finite(price)||!(price>0))continue;
  try{records.push(closePosition(account,p.id,price,{time,reason}))}catch{}}
 return records;
}
// Change a position's TP/SL by drag or edit. Throws when the new level is on the wrong side of the entry.
export function modifyPositionLevels(account,id,{sl,tp}){
 const p=account.positions.find(x=>x.id===id);if(!p)return null;
 const levels=validateOrder({side:p.side,qty:p.qty,price:p.entry,sl:sl===undefined?p.sl:sl,tp:tp===undefined?p.tp:tp});
 p.sl=levels.sl;p.tp=levels.tp;return p;
}
// Edit a pending order (Edit Posisi): order price, TP and SL. The order type (Limit/Stop) must still be valid
// against the live price; TP/SL are checked against the new order price. Throws with a user-facing message.
export function modifyPendingOrder(account,id,{price,sl,tp}={},priceOf=()=>null){
 const o=(account.orders||[]).find(x=>x.id===id);if(!o)return null;
 const nextPrice=price===undefined||price===null||price===''?o.price:Number(price);
 validatePendingLive(o.type,nextPrice,priceOf(o.symbol));
 const levels=validateOrder({side:o.side,qty:o.qty,price:nextPrice,sl:sl===undefined?o.sl:sl,tp:tp===undefined?o.tp:tp});
 o.price=nextPrice;o.sl=levels.sl;o.tp=levels.tp;return o;
}
// Side rule for one TP/SL level vs the entry (drag-to-create / Edit Posisi). null = valid, else a short message.
export function levelSideError(side,entry,kind,price){
 const n=Number(price);if(!finite(n)||!(n>0))return (kind==='tp'?'Take profit':'Stop loss')+' tidak valid';
 const long=side==='buy';
 if(kind==='tp'&&(long?n<=entry:n>=entry))return long?'TP harus di atas entry untuk Long':'TP harus di bawah entry untuk Short';
 if(kind==='sl'&&(long?n>=entry:n<=entry))return long?'SL harus di bawah entry untuk Long':'SL harus di atas entry untuk Short';
 return null;
}
// Estimated P&L ($, quote currency like unrealizedPnl) if the position/order closes at `level`.
export function pnlAtLevel(item,level){
 const entry=Number(item?.entry??item?.price),n=Number(level);
 if(!finite(entry)||!finite(n)||!(n>0))return null;
 return unrealizedPnl({side:item.side,qty:Number(item.qty)||0,entry},n);
}
// Nearest TP/SL level of an open position to `price` (for drag-to-modify on the chart).
// `tolerance` is in price units. Returns {position, kind:'tp'|'sl', price, distance} or null.
export function nearestLevel(account,symbol,price,tolerance){
 if(!finite(price)||!(tolerance>0))return null;
 let best=null;
 for(const p of account.positions){
  if(p.symbol!==symbol)continue;
  for(const kind of ['tp','sl']){
   const lv=p[kind];if(lv===null||lv===undefined)continue;
   const d=Math.abs(Number(lv)-price);if(d<=tolerance&&(!best||d<best.distance))best={position:p,kind,price:Number(lv),distance:d};
  }
 }
 return best;
}

// Accepts saved data or the older Trading Panel positions ({id,symbol,side,qty,entry,demo}).
export function normalizeAccount(raw,legacyPositions=[]){
 const base=createAccount(raw&&finite(raw.initial)?raw.initial:PAPER_DEFAULT_BALANCE);
 if(raw&&typeof raw==='object'&&raw.version===1){
  base.balance=finite(raw.balance)?raw.balance:base.initial;
  base.positions=(Array.isArray(raw.positions)?raw.positions:[]).map(cleanPosition).filter(Boolean).slice(0,MAX_POSITIONS);
  base.orders=(Array.isArray(raw.orders)?raw.orders:[]).map(cleanPending).filter(Boolean).slice(0,MAX_POSITIONS);
  base.history=(Array.isArray(raw.history)?raw.history:[]).filter(h=>h&&typeof h.symbol==='string'&&finite(h.pnl)).slice(-MAX_HISTORY);
  base.seq=Number.isInteger(raw.seq)?raw.seq:0;
 }else if(Array.isArray(legacyPositions)){
  base.positions=legacyPositions.map(cleanPosition).filter(Boolean).slice(0,MAX_POSITIONS);
 }
 return base;
}

export function unrealizedPnl(position,price){
 if(!finite(price)||!(price>0))return null;
 return round((price-position.entry)*position.qty*(position.side==='buy'?1:-1));
}
export function positionMargin(position){return position.entry*position.qty/(position.leverage||1)}
export function usedMargin(account){return account.positions.reduce((s,p)=>s+positionMargin(p),0)}

// priceOf(symbol) returns the live price or null; positions without a price count as 0 P&L.
export function accountSummary(account,priceOf=()=>null){
 let open=0,unpriced=0;
 for(const p of account.positions){const pnl=unrealizedPnl(p,priceOf(p.symbol));if(pnl===null)unpriced++;else open+=pnl}
 const margin=usedMargin(account),equity=account.balance+open;
 return {balance:round(account.balance),equity:round(equity),openPnl:round(open),usedMargin:round(margin),freeMargin:round(equity-margin),unpriced,realized:round(account.balance-account.initial)};
}

export function validateOrder({side,qty,price,sl,tp}){
 if(!['buy','sell'].includes(side))throw Error('Arah order tidak valid');
 if(!(Number(qty)>0)||!Number.isFinite(Number(qty)))throw Error('Quantity harus lebih dari 0');
 if(!finite(price)||!(price>0))throw Error('Harga live belum tersedia');
 const s=optionalLevel(sl),t=optionalLevel(tp);
 if(Number.isNaN(s))throw Error('Stop loss tidak valid');
 if(Number.isNaN(t))throw Error('Take profit tidak valid');
 if(s!==null&&(side==='buy'?s>=price:s<=price))throw Error(side==='buy'?'Stop loss harus di bawah harga untuk Buy':'Stop loss harus di atas harga untuk Sell');
 if(t!==null&&(side==='buy'?t<=price:t>=price))throw Error(side==='buy'?'Take profit harus di atas harga untuk Buy':'Take profit harus di bawah harga untuk Sell');
 return {sl:s,tp:t};
}

export function openPosition(account,{symbol,side,qty,price,sl,tp,leverage=1,time=Date.now()},priceOf=()=>null){
 if(typeof symbol!=='string'||!symbol)throw Error('Simbol tidak valid');
 const levels=validateOrder({side,qty,price,sl,tp});
 if(account.positions.length>=MAX_POSITIONS)throw Error('Maksimal '+MAX_POSITIONS+' posisi simulasi');
 const lev=PAPER_LEVERAGES.includes(Number(leverage))?Number(leverage):1;
 const amount=Number(qty),margin=price*amount/lev,free=accountSummary(account,priceOf).freeMargin;
 if(margin>free+1e-9)throw Error('Margin tidak cukup (butuh '+margin.toFixed(2)+', tersedia '+Math.max(0,free).toFixed(2)+')');
 const position={id:'P'+(++account.seq)+'-'+time,symbol,side,qty:amount,entry:price,leverage:lev,sl:levels.sl,tp:levels.tp,openedAt:time};
 account.positions.push(position);
 return position;
}

export function closePosition(account,id,price,{time=Date.now(),reason='manual'}={}){
 const index=account.positions.findIndex(p=>p.id===id);if(index<0)throw Error('Posisi tidak ditemukan');
 const position=account.positions[index],pnl=unrealizedPnl(position,price);
 if(pnl===null)throw Error('Harga live untuk '+position.symbol+' belum tersedia');
 account.positions.splice(index,1);
 account.balance=round(account.balance+pnl);
 const record={...position,exit:price,pnl,reason,closedAt:time};
 account.history.push(record);if(account.history.length>MAX_HISTORY)account.history.shift();
 return record;
}

// Checks stop loss / take profit for one symbol against the latest live price.
// Fills at that price (a gap past the level gives the worse/better real price, like a market stop).
export function checkStops(account,symbol,price,time=Date.now()){
 if(!finite(price)||!(price>0))return [];
 const hits=[];
 for(const p of [...account.positions]){
  if(p.symbol!==symbol)continue;
  const long=p.side==='buy';
  const slHit=p.sl!==null&&(long?price<=p.sl:price>=p.sl);
  const tpHit=p.tp!==null&&(long?price>=p.tp:price<=p.tp);
  if(slHit||tpHit)hits.push(closePosition(account,p.id,price,{time,reason:slHit?'sl':'tp'}));
 }
 return hits;
}

export function resetAccount(account,balance=account.initial||PAPER_DEFAULT_BALANCE){
 const fresh=createAccount(balance);Object.assign(account,fresh);return account;
}

// Qty ringkas untuk badge: maks 4 angka signifikan (0.0027854222 -> 0.002785).
export function formatQty(qty){const n=Number(qty);if(!Number.isFinite(n))return String(qty);return String(Number(n.toPrecision(4)))}

// Lines to draw on the chart for open positions of the current symbol.
export function chartMarkers(account,symbol){
 const out=[];
 for(const p of account.positions){
  if(p.symbol!==symbol)continue;
  const tag=(p.side==='buy'?'LONG ':'SHORT ')+formatQty(p.qty);
  out.push({price:p.entry,kind:'entry',title:'Sim '+tag});
  if(p.sl!==null)out.push({price:p.sl,kind:'sl',title:'SL'});
  if(p.tp!==null)out.push({price:p.tp,kind:'tp',title:'TP'});
 }
 return out;
}

// Chart Settings → Trading applied to the chart lines. `prefs` = getTradingDisplayPrefs(); `fmt(position,mark,mode)` = P&L text.
// Returns price-line specs: {price,kind,title,label,lineVisible,openedAt,side}. Positions off → nothing is drawn.
export function styledChartMarkers(account,symbol,mark,prefs={},fmt=null){
 const p0={positions:true,pnl:true,pnlPosition:'money',pnlBracket:'money',extendLines:true,align:'right',...prefs};
 if(!p0.positions)return [];
 const out=[];
 for(const p of account.positions){
  if(p.symbol!==symbol)continue;
  const tag=(p.side==='buy'?'LONG ':'SHORT ')+formatQty(p.qty);
  const pnl=p0.pnl&&fmt&&Number.isFinite(mark)?' '+fmt(p,mark,p0.pnlPosition):'';
  const bracket=price=>p0.pnl&&fmt?' '+fmt(p,price,p0.pnlBracket):'';
  const common={id:p.id,lineVisible:p0.extendLines,openedAt:p.openedAt,side:p.side,align:p0.align};
  out.push({...common,price:p.entry,kind:'entry',label:'Sim '+tag+pnl});
  if(p.sl!==null)out.push({...common,price:p.sl,kind:'sl',label:'SL'+bracket(p.sl),pnl:bracket(p.sl).trim()});
  if(p.tp!==null)out.push({...common,price:p.tp,kind:'tp',label:'TP'+bracket(p.tp),pnl:bracket(p.tp).trim()});
 }
 for(const m of out)m.title=m.align==='left'?'':m.label;
 return out;
}
