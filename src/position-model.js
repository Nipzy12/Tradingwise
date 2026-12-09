// Long / Short position ("Posisi Pembelian" / "Posisi Penjualan") risk calculator. Pure functions, no DOM.
// Assumptions (also shown as notes in the Input tab):
//  - Tick = the instrument's minimum price step: the real tick when known (Binance PRICE_FILTER via setSymbolTickSize),
//    otherwise one unit of the displayed precision: 0.01 gold / indices / crypto, 0.001 JPY pairs & silver, 0.00001 forex.
//  - Contract size per 1 lot: forex 100,000 units of the base currency, XAU 100 oz, XAG 5,000 oz, XPT/XPD 100 oz,
//    indices 1 unit × price (1 point = 1 quote unit per lot), crypto 1 coin, other 1 unit. A custom contract kept from the
//    old position format (risk.contract) overrides the class default until the user resets it.
//  - P/L is computed in the quote currency. USD-like quotes (USD, USDT, USDC, …) are reported as USD. USD-based JPY pairs
//    (USDJPY) are converted with the pair price itself (1 USD = price JPY). Anything else (EURGBP, GER40, ETHBTC …) is shown
//    "≈ dalam mata uang quote" without conversion; account size and USD risk are then treated as that currency.
//  - Lot ↔ risk: risk.sizing decides which value drives. 'risk' (user edited Risiko): lot = risk amount / (stop distance ×
//    contract), floored to the quantity precision so the planned risk is never exceeded. 'lot' (user edited Ukuran lot,
//    default): the lot is fixed and the risk amount / % follows from the stop distance. Dragging SL keeps the driver.
import {instrumentClass,symbolTickSize,pricePrecision,decimalsOf} from './price-format.js';
export const RISK_DEFAULTS=Object.freeze({account:1000,lot:0.01,riskValue:1,riskUnit:'%',leverage:100,qtyPrecision:'default',sizing:'lot'});
export const CONTRACT_SIZES=Object.freeze({forex:100000,jpy:100000,gold:100,silver:5000,metal:100,index:1,crypto:1,other:1});
export const CONTRACT_NOTES=Object.freeze({forex:'1 lot = 100.000 unit mata uang dasar',jpy:'1 lot = 100.000 unit mata uang dasar',gold:'1 lot = 100 oz emas',silver:'1 lot = 5.000 oz perak',metal:'1 lot = 100 oz',index:'1 lot = 1 unit × harga indeks (1 poin = 1 unit quote)',crypto:'1 lot = 1 koin',other:'1 lot = 1 unit'});
export const POS_STYLE_DEFAULTS=Object.freeze({targetColor:'#089981',stopColor:'#f23645',textColor:'#ffffff',fontSize:12,priceLabels:true,compact:false,alwaysStats:false,stats:Object.freeze({offset:true,percent:true,ticks:true,amount:true,rr:true})});
export const STAT_KEYS=[['offset','Offset harga'],['percent','Persentase'],['ticks','Tick / poin'],['amount','Jumlah (USD)'],['rr','Rasio R/R']];
const num=(x,f)=>x!==null&&x!==''&&x!==undefined&&Number.isFinite(Number(x))?Number(x):f;
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const hex=(s,f)=>typeof s==='string'&&/^#[a-f0-9]{6}$/i.test(s)?s.toLowerCase():f;
const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const USD_LIKE=new Set(['USD','USDT','USDC','BUSD','FDUSD','TUSD','DAI','USDP']);
const INDEX_QUOTES=[[/^(US30|US100|US500|US2000|USTEC|NAS100|NDX|SPX|SPX500|SP500|DJI|DJ30|DOW|VIX|DXY|USDX)/,'USD'],[/^(GER|DE30|DE40|DAX|FR40|CAC|EU50|STOXX|ESP35|IT40|NL25)/,'EUR'],[/^(UK100|FTSE)/,'GBP'],[/^(JP225|NIKKEI|JPN225)/,'JPY'],[/^(HK50|HSI)/,'HKD'],[/^(AUS200|ASX)/,'AUD'],[/^(CH20|SWI20)/,'CHF'],[/^(SG30)/,'SGD'],[/^(IN50|NIFTY)/,'INR']];
const bare=s=>{const raw=String(s||'');return (raw.includes(':')?raw.split(':').slice(1).join(':'):raw).toUpperCase().replace(/[^A-Z0-9]/g,'')};
export function contractSize(symbol){return CONTRACT_SIZES[instrumentClass(symbol)]??1}
export function contractNote(symbol){return CONTRACT_NOTES[instrumentClass(symbol)]||CONTRACT_NOTES.other}
// {base, quote} best effort; quote null when unknown.
export function quoteOf(symbol){
 const s=bare(symbol),cls=instrumentClass(symbol);
 if(cls==='forex'||cls==='jpy'||/^(XAU|XAG|XPT|XPD)[A-Z]{3}$/.test(s))return {base:s.slice(0,3),quote:s.slice(3,6)};
 if(cls==='index'){for(const [re,q] of INDEX_QUOTES)if(re.test(s))return {base:s,quote:q};return {base:s,quote:null}}
 const m=s.match(/(USDT|USDC|BUSD|FDUSD|TUSD|DAI|USDP|USD|BTC|ETH|BNB|EUR|TRY|BRL)$/);if(m&&m.index>0)return {base:s.slice(0,m.index),quote:m[1]};
 return {base:s,quote:null};
}
// Quote → USD factor (USD per 1 quote unit) or null when no honest conversion exists. rate = current pair price.
export function usdFactor(symbol,rate){const {base,quote}=quoteOf(symbol);if(quote&&USD_LIKE.has(quote))return 1;if(quote==='JPY'&&base==='USD'&&Number(rate)>0)return 1/Number(rate);return null}
export function currencyLabel(symbol){const {quote}=quoteOf(symbol);if(quote&&USD_LIKE.has(quote))return 'USD';return usdFactor(symbol,1)?'USD':quote?'≈ '+quote:'≈ quote'}
// Minimum price step used by the Tick inputs.
export function positionTick(symbol,price){const t=Number(symbolTickSize(symbol));if(t>0&&Number.isFinite(t))return {tick:t,source:'instrument'};const p=pricePrecision(symbol,{price});return {tick:Number((1/10**p).toFixed(p)),source:'precision'}}
// One tick up (+1) or down (-1) from `price` (TP/SL stepper, Tahap 3). Rounded to the tick's decimals.
export function stepLevel(price,symbol,dir){
 const {tick}=positionTick(symbol,price);const d=tickDecimals(tick,symbol,price);
 const n=Number(price)+(dir>=0?tick:-tick);return Number(n.toFixed(d));
}
const tickDecimals=(tick,symbol,price)=>Math.max(decimalsOf(tick)??0,pricePrecision(symbol,{price}));
export function ticksBetween(from,to,tick){const t=Number(tick);if(!(t>0))return 0;return Number((Math.abs(Number(to)-Number(from))/t).toFixed(2))}
// side 'tp' | 'sl'; direction long = 1, short = -1. Rounded to the tick's decimals (no 4000.0000000001 artefacts).
export function priceFromTicks(entry,ticks,tick,{type='long',side='tp',symbol}={}){const dir=type==='short'?-1:1,sign=side==='tp'?dir:-dir,raw=Number(entry)+sign*Math.abs(Number(ticks))*Number(tick);return Number(raw.toFixed(tickDecimals(tick,symbol,entry)))}
export const QTY_PRECISIONS=['default',0,1,2];
export function qtyDecimals(qtyPrecision,symbol){if(qtyPrecision===0||qtyPrecision===1||qtyPrecision===2)return qtyPrecision;return instrumentClass(symbol)==='crypto'?3:2}
const floorTo=(v,d)=>{const f=10**d;return Math.floor(v*f+1e-9)/f};
const roundTo=(v,d)=>Number(Number(v).toFixed(d));
// Normalizes d.risk. Old format {balance,percent,contract} (percent-driven) migrates losslessly: account=balance,
// riskValue=percent, riskUnit='%', sizing='risk' and the old contract is kept as an override (so qty/P/L stay identical).
export function normalizeRisk(risk={}){
 if(!risk||typeof risk!=='object')risk={};
 const legacy=!has(risk,'account')&&!has(risk,'riskUnit')&&!has(risk,'lot')&&(has(risk,'balance')||has(risk,'percent')||has(risk,'contract'));
 const src=legacy?{account:risk.balance,riskValue:risk.percent,riskUnit:'%',sizing:'risk',contract:risk.contract}:risk;
 const riskUnit=src.riskUnit==='USD'?'USD':'%',qp=QTY_PRECISIONS.includes(src.qtyPrecision)?src.qtyPrecision:QTY_PRECISIONS.includes(Number(src.qtyPrecision))&&src.qtyPrecision!==''&&src.qtyPrecision!==null?Number(src.qtyPrecision):'default';
 const out={account:clamp(num(src.account,RISK_DEFAULTS.account),0,1e12),lot:clamp(num(src.lot,RISK_DEFAULTS.lot),0,1e9),riskValue:clamp(num(src.riskValue,legacy?1:RISK_DEFAULTS.riskValue),0,riskUnit==='%'?100:1e12),riskUnit,leverage:clamp(num(src.leverage,RISK_DEFAULTS.leverage),1,5000),qtyPrecision:qp,sizing:src.sizing==='risk'?'risk':'lot'};
 if(src.contract!==undefined&&src.contract!==null&&Number(src.contract)>0&&Number.isFinite(Number(src.contract)))out.contract=clamp(Number(src.contract),1e-8,1e12);
 return out;
}
export function normalizePositionStyle(p={}){
 if(!p||typeof p!=='object')p={};const D=POS_STYLE_DEFAULTS,s=p.stats&&typeof p.stats==='object'?p.stats:{};
 return {targetColor:hex(p.targetColor,D.targetColor),stopColor:hex(p.stopColor,D.stopColor),textColor:hex(p.textColor,D.textColor),fontSize:clamp(Math.round(num(p.fontSize,D.fontSize)),8,24),priceLabels:p.priceLabels!==false,compact:p.compact===true,alwaysStats:p.alwaysStats===true,stats:Object.fromEntries(STAT_KEYS.map(([k])=>[k,s[k]!==false]))};
}
// Full statistics. opts: {symbol, rate (current price for JPY conversion; defaults to entry)}. null when TP/SL are not on
// opposite sides of the entry. qty === lots (kept for the old API).
export function positionMetrics(d,{symbol,rate}={}){
 if(!d?.a||!d?.b||!d?.c)return null;
 const dir=d.type==='short'?-1:1,entry=d.a.price,reward=(d.b.price-entry)*dir,risk=(entry-d.c.price)*dir;
 if(!(reward>0&&risk>0))return null;
 const cfg=normalizeRisk(d.risk),contract=cfg.contract??contractSize(symbol),factorKnown=usdFactor(symbol,rate||entry),factor=factorKnown??1;
 const budget=cfg.riskUnit==='%'?cfg.account*cfg.riskValue/100:cfg.riskValue,qd=qtyDecimals(cfg.qtyPrecision,symbol);
 const lotsRaw=cfg.sizing==='risk'?budget/factor/(risk*contract):cfg.lot,lots=cfg.sizing==='risk'?floorTo(lotsRaw,qd):roundTo(cfg.lot,qd),units=lots*contract;
 const q=v=>Number((v*factor).toFixed(8)),targetPnL=q(units*reward),stopPnL=q(-units*risk),actualRisk=-stopPnL,denom=Math.abs(entry);
 const {tick,source}=positionTick(symbol,entry);
 return {risk,reward,rr:reward/risk,budget,qty:lots,lots,lotsRaw,units,contract,qtyDecimals:qd,targetPnL,stopPnL,actualRisk,actualRiskPercent:cfg.account?actualRisk/cfg.account*100:null,rewardPercent:denom?reward/denom*100:null,riskPercent:denom?risk/denom*100:null,targetBalance:cfg.account+targetPnL,stopBalance:cfg.account+stopPnL,margin:q(units*entry/cfg.leverage),leverage:cfg.leverage,tick,tickSource:source,rewardTicks:ticksBetween(entry,d.b.price,tick),riskTicks:ticksBetween(entry,d.c.price,tick),currency:currencyLabel(symbol),converted:factorKnown!==null,sizing:cfg.sizing,cfg};
}
// Value the Risiko input shows: the configured risk (sizing 'risk') or the risk that follows from the fixed lot.
export function displayedRisk(m){if(!m)return null;const c=m.cfg;if(c.sizing==='risk')return c.riskValue;return c.riskUnit==='%'?(c.account?m.actualRisk/c.account*100:0):m.actualRisk}
// Badge text (one array of lines per badge). opts.price(v) formats a price distance, e.g. displaySymbolPrice.
const tickTxt=v=>String(Math.round(Number(v)||0));
export function positionBadges(m,pos,{price=v=>String(v)}={}){
 if(!m)return {tp:[],entry:[],sl:[]};const st=normalizePositionStyle(pos),s=st.stats,ccy=m.currency,lot=m.lots.toFixed(m.qtyDecimals),amt=v=>(v>0?'+':'')+(Math.abs(v)<5e-9?'0.00':Number(v).toFixed(2))+' '+ccy;
 const side=(label,dist,pct,ticks,pnl)=>{const head=[s.offset?price(dist):'',s.percent?'('+(Number(pct)||0).toFixed(2)+'%)':'',s.ticks?tickTxt(ticks)+(st.compact?'':' tick'):''].filter(Boolean).join(' '),money=s.amount?amt(pnl):'';
  if(st.compact)return [[head,money].filter(Boolean).join(' · ')].filter(Boolean);return [[head?label+': '+head:'',money?'Jumlah: '+money:''].filter(Boolean).join(', ')].filter(Boolean)};
 const rr=Number(m.rr).toFixed(2),entry=st.compact?[[s.rr?'R/R '+rr:'',lot+' lot',s.ticks?tickTxt(m.rewardTicks)+'/'+tickTxt(m.riskTicks):''].filter(Boolean).join(' · ')]:[['Lot '+lot,s.ticks?tickTxt(m.rewardTicks)+' / '+tickTxt(m.riskTicks)+' tick':''].filter(Boolean).join(' · '),...(s.rr?['Rasio Risiko/Imbalan: '+rr]:[])];
 return {tp:side('Target',m.reward,m.rewardPercent,m.rewardTicks,m.targetPnL),entry,sl:side('Stop',m.risk,m.riskPercent,m.riskTicks,m.stopPnL)};
}
