// Global price precision for every price shown or typed in the UI (labels, modals, axis, drawings, positions).
// formatSymbolPrice(price, symbol, overridePrecision?) rounds to the instrument's standard number of decimals:
//   2  gold (XAU), indices, crypto (BTCUSDT, ETHUSDT, …)
//   3  JPY pairs (USDJPY, GBPJPY, EURJPY, …) and silver (XAG)
//   5  other forex pairs (EURUSD, GBPUSD, …)
// Crypto exception: when the instrument's real tick is finer than 0.01 (DOGE, SHIB, PEPE, XRP …) the
// tick-derived precision wins, otherwise 2 decimals would destroy the price (0.00001234 -> 0.00).
// Stored drawing / order prices are never rounded by this module — only what is displayed or put in an input.
const CCY=new Set(['USD','EUR','GBP','JPY','AUD','NZD','CAD','CHF','SEK','NOK','DKK','SGD','HKD','CNH','CNY','MXN','ZAR','TRY','PLN','HUF','CZK','ILS','THB','IDR','INR','KRW','RUB','BRL']);
const CRYPTO_QUOTES=/(USDT|USDC|BUSD|FDUSD|TUSD|DAI|BTC|ETH|BNB|TRY|EUR|BRL)$/;
const INDEX=/^(US30|US100|US500|US2000|USTEC|NAS100|NDX|SPX|SPX500|SP500|DJI|DJ30|DOW|GER|DE30|DE40|DAX|UK100|FTSE|FR40|CAC|EU50|STOXX|ESP35|IT40|NL25|CH20|SWI20|JP225|NIKKEI|JPN225|HK50|HSI|AUS200|ASX|CN50|CHINA50|SG30|IN50|NIFTY|VIX|DXY|USDX)/;
const tickSizes=new Map();
const clean=s=>{const raw=String(s||'');const sym=(raw.includes(':')?raw.split(':').slice(1).join(':'):raw).toUpperCase();return {provider:raw.includes(':')?raw.split(':')[0].toUpperCase():'',sym:sym.replace(/[^A-Z0-9]/g,'')}};
export const decimalsOf=step=>{const n=Number(step);if(!(n>0)||!Number.isFinite(n))return null;for(let d=0;d<=12;d++){if(Math.abs(Math.round(n*10**d)-n*10**d)<1e-7)return d}return 12};
// Remember an instrument's real minimum price step (Binance PRICE_FILTER tickSize, Deriv pip, cTrader digits).
export function setSymbolTickSize(symbol,tick){const n=Number(tick);const {provider,sym}=clean(symbol);if(!(n>0)||!sym)return;tickSizes.set(provider+':'+sym,n);tickSizes.set(':'+sym,n)}
export function symbolTickSize(symbol){const {provider,sym}=clean(symbol);return tickSizes.get(provider+':'+sym)??tickSizes.get(':'+sym)??null}
export function instrumentClass(symbol){
 const {provider,sym}=clean(symbol);
 if(/^XAU/.test(sym))return 'gold';
 if(/^(XAG)/.test(sym))return 'silver';
 if(/^(XPT|XPD)/.test(sym))return 'metal';
 if(INDEX.test(sym))return 'index';
 if(sym.length===6&&CCY.has(sym.slice(0,3))&&CCY.has(sym.slice(3)))return sym.slice(3)==='JPY'?'jpy':'forex';
 if(provider==='BINANCE'||CRYPTO_QUOTES.test(sym))return 'crypto';
 return 'other';
}
// Significant-digit precision for prices below 1 when nothing better is known (crypto without tick, "other").
const magnitudePrecision=price=>{const n=Math.abs(Number(price));if(!(n>0)||!Number.isFinite(n))return 2;if(n>=1)return 2;return Math.min(10,Math.ceil(-Math.log10(n))+3)};
export function pricePrecision(symbol,{price,tickSize}={}){
 const cls=instrumentClass(symbol),tick=tickSize??symbolTickSize(symbol),tickDec=decimalsOf(tick);
 if(cls==='gold'||cls==='index'||cls==='metal')return 2;
 if(cls==='jpy'||cls==='silver')return 3;
 if(cls==='forex')return 5;
 if(cls==='crypto'){if(tickDec!==null)return Math.max(2,Math.min(10,tickDec));return Math.max(2,magnitudePrecision(price))}
 if(tickDec!==null)return Math.min(10,tickDec);
 const n=Math.abs(Number(price));return n>=100?2:n>=10?3:n>=1?4:magnitudePrecision(n);
}
const fixPrecision=p=>Number.isInteger(p)&&p>=0&&p<=12?p:null;
// Chart Settings → Simbol → "Presisi" (null = Bawaan). Set by src/chart-settings-store.js whenever settings are
// applied or previewed, so every display helper below follows the user's choice from one place.
// Display precedence: user "Presisi" > explicit overridePrecision argument (e.g. cTrader digits) > instrument default.
// Inputs never get coarser than the instrument (no precision lost when a field is edited); roundPrice / tick math
// (fills, P&L, position ticks) always use the instrument precision — "Presisi" is a display preference only.
// Like TradingView, "Presisi" belongs to the chart: it applies to the chart's symbol only (set with
// setUserPrecisionScope), so the watchlist / other symbols keep their own precision.
let userPrecision=null,userScope='';
export function setUserPrecisionOverride(d){userPrecision=fixPrecision(d===null||d===undefined||d===''?null:Number(d));return userPrecision}
export function setUserPrecisionScope(symbol){userScope=clean(symbol).sym}
export const userPrecisionOverride=(symbol)=>userPrecision!==null&&userScope&&clean(symbol).sym===userScope?userPrecision:null;
const displayPrecision=(n,symbol,overridePrecision)=>userPrecisionOverride(symbol)??fixPrecision(overridePrecision)??pricePrecision(symbol,{price:n});
// Round without floating-point artefacts (4000.0000000001 -> 4000, 0.1+0.2 -> 0.3).
export function roundPrice(price,symbol,overridePrecision){const n=Number(price);if(!Number.isFinite(n))return n;const p=fixPrecision(overridePrecision)??pricePrecision(symbol,{price:n});return Number(n.toFixed(p))}
// Dua urutan argumen didukung (Tahap 1):
//   formatSymbolPrice(price, symbol, override?) — bentuk lama, dipakai di banyak tempat.
//   formatSymbolPrice(symbol, price, override?) — bentuk baru sesuai spek (simbol dulu).
// Dideteksi dari tipe argumen pertama: string yang terlihat seperti simbol (huruf/':'/digit)
// + argumen kedua berupa angka/harga numerik => bentuk baru. Bentuk lama tidak berubah.
const looksLikeSymbol=s=>typeof s==='string'&&/[A-Z]/i.test(s)&&/^[A-Z0-9:._-]{2,40}$/i.test(s.trim());
export function formatSymbolPrice(a,b,overridePrecision){
 let price,symbol;
 if(looksLikeSymbol(a)&&(typeof b==='number'||(typeof b==='string'&&b.trim()!==''&&Number.isFinite(Number(b))))){symbol=a;price=b}
 else{price=a;symbol=b}
 const n=Number(price);if(price===null||price===undefined||price===''||!Number.isFinite(n))return '–';const p=displayPrecision(n,symbol,overridePrecision);const out=n.toFixed(p);return out==='-'+(0).toFixed(p)?(0).toFixed(p):out}
// Same precision with thousands separators, for chart labels / legend (46,107.69).
export function displaySymbolPrice(price,symbol,overridePrecision){const n=Number(price);if(price===null||price===undefined||price===''||!Number.isFinite(n))return '–';const p=displayPrecision(n,symbol,overridePrecision);const v=Number(n.toFixed(p));return (Object.is(v,-0)?0:v).toLocaleString('en-US',{minimumFractionDigits:p,maximumFractionDigits:p})}
// Value for <input type=number>: plain digits, no separators, step = one unit of the last decimal.
export const inputPrice=(price,symbol,overridePrecision)=>{const n=Number(price);if(price===null||price===undefined||price===''||!Number.isFinite(n))return '';const base=fixPrecision(overridePrecision)??pricePrecision(symbol,{price:n}),p=Math.max(base,userPrecisionOverride(symbol)??0);const out=n.toFixed(p);return out==='-'+(0).toFixed(p)?(0).toFixed(p):out};
export const priceStep=(symbol,price)=>{const p=pricePrecision(symbol,{price});return p?(1/10**p).toFixed(p):'1'};
// Lightweight Charts priceFormat for the main series.
export function lwPriceFormat(symbol,price){const p=userPrecisionOverride(symbol)??pricePrecision(symbol,{price});return {type:'price',precision:p,minMove:Number((1/10**p).toFixed(p))}}
// Strip float artefacts from any number shown in text (ratios, R/R, amounts): 2.3800000001 -> "2.38".
export const fmtNum=(v,d=2)=>{const n=Number(v);if(!Number.isFinite(n))return '–';const s=n.toFixed(d);return s==='-'+(0).toFixed(d)?(0).toFixed(d):s};

// A raw step/tick value (not a price): shown with its own decimals, never with the user's "Presisi".
export const formatStep=(v,d)=>fmtNum(v,Number.isInteger(d)?d:(decimalsOf(v)??2));
