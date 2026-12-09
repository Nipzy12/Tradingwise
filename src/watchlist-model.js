// Tahap 5 — model watchlist: grup kategori lipat, bendera warna, sort & menu •••.
// Grup diambil dari info pasar yang sudah ada (provider/nama/simbol); tidak ada
// kategori karangan — simbol yang tidak dikenali masuk grup "Lainnya".
import {orderWatchlist} from './ui-preferences.js';

export const WATCHLIST_GROUPS=Object.freeze([
 {id:'crypto',label:'Crypto',flag:'#f7931a'},
 {id:'commodity',label:'Commodity',flag:'#c9a227'},
 {id:'fx',label:'FX',flag:'#2e86de'},
 {id:'other',label:'Lainnya',flag:'#8a94a6'},
]);
export const WATCHLIST_GROUP_MAP=Object.fromEntries(WATCHLIST_GROUPS.map(g=>[g.id,g]));
export const WATCHLIST_MENU_ACTIONS=Object.freeze([
 {id:'alert',label:'Buat peringatan pada daftar'},
 {id:'edit',label:'Edit (urutan / hapus / grup)'},
 {id:'sort',label:'Urut berdasarkan'},
 {id:'news',label:'Berita berdasarkan daftar pantau'},
]);
export const WATCHLIST_SORT_MODES=Object.freeze([
 {id:'manual',label:'Manual'},
 {id:'favorites',label:'Favorit dahulu'},
 {id:'symbol',label:'Simbol A–Z'},
 {id:'price',label:'Harga tertinggi'},
 {id:'change',label:'Perubahan % tertinggi'},
]);

const COMMODITY_RE=/gold|silver|oil|brent|wti|xau|xag|natural\s*gas|gas\s*alam|platinum|palladium|copper|tembaga/i;
const FOREX_PAIR_RE=/^[A-Z]{6}$/;
const FIAT_RE=/^(EUR|USD|GBP|JPY|AUD|CAD|CHF|NZD|CNY|HKD|SGD)/;

// Klasifikasi grup dari marketInfo yang sudah ada: {id, provider, symbol, name, quote}.
export function groupOfWatchItem(info={}){
 const id=String(info.id||'');
 const symbol=String(info.symbol||id.split(':').at(-1)||'').toUpperCase();
 const name=String(info.name||'');
 const provider=String(info.provider||'').toUpperCase();
 if(COMMODITY_RE.test(symbol+' '+name))return 'commodity';
 if(provider==='BINANCE')return 'crypto';
 if(provider==='BIQUOTE'){
  if(FOREX_PAIR_RE.test(symbol)&&FIAT_RE.test(symbol))return 'fx';
  if(symbol.includes('/')&&FIAT_RE.test(symbol.split('/')[0]))return 'fx';
  // Biquote non-kripto non-komoditas (indeks/saham) → Lainnya.
  return 'other';
 }
 // Provider lain: pasangan forex 6 huruf → FX, sisanya Lainnya.
 if(FOREX_PAIR_RE.test(symbol)&&FIAT_RE.test(symbol))return 'fx';
 return 'other';
}

export function groupWatchlist(ids,marketInfo=()=>({})){
 const groups=WATCHLIST_GROUPS.map(g=>({...g,items:[]}));
 const byId=Object.fromEntries(groups.map(g=>[g.id,g]));
 for(const id of Array.isArray(ids)?ids:[]){
  const group=groupOfWatchItem({id,...marketInfo(id)});
  byId[group].items.push(id);
 }
 return groups.filter(g=>g.items.length>0);
}

// Sort memakai orderWatchlist yang sudah ada (manual/simbol/favorit/perubahan);
// mode 'price' memakai harga live dari cache ticker (tanpa harga → paling bawah).
export function sortWatchlistIds(ids,mode='manual',{favorites=[],changes={},prices={}}={}){
 if(mode==='price'){
  const priceOf=id=>Number(prices[id]);
  return [...ids].sort((a,b)=>{
   const pa=priceOf(a),pb=priceOf(b);
   if(Number.isFinite(pa)&&Number.isFinite(pb))return pb-pa;
   if(Number.isFinite(pa))return -1;
   if(Number.isFinite(pb))return 1;
   return 0;
  });
 }
 return orderWatchlist(ids,mode,favorites,changes);
}

// State grup lipat: array id grup yang sedang tertutup (disimpan di localStorage).
export function normalizeCollapsedGroups(input){
 if(!Array.isArray(input))return [];
 return [...new Set(input.filter(id=>WATCHLIST_GROUP_MAP[id]))];
}
export function toggleCollapsedGroup(collapsed,groupId){
 const set=new Set(normalizeCollapsedGroups(collapsed));
 if(set.has(groupId))set.delete(groupId);else set.add(groupId);
 return [...set];
}

// Berita yang relevan dengan watchlist: judul/ringkasan menyebut kode dasar
// simbol (BTC, XAU, EURUSD, …). Bukan berita karangan — hanya filter feed nyata.
const QUOTE_SUFFIXES=['USDT','USDC','BUSD','DAI','USD','EUR','GBP','BTC','ETH'];
function baseAsset(symbol){
 for(const q of QUOTE_SUFFIXES){
  if(symbol.length>q.length&&symbol.endsWith(q))return symbol.slice(0,-q.length);
 }
 return symbol;
}

export function watchlistBaseCodes(ids,marketInfo=()=>({})){
 const codes=new Set();
 for(const id of Array.isArray(ids)?ids:[]){
  const info=marketInfo(id)||{};
  const symbol=String(info.symbol||id.split(':').at(-1)||'').toUpperCase();
  const clean=symbol.replace(/[^A-Z]/g,'');
  const base=baseAsset(clean);
  if(base.length>=2&&base.length<=6)codes.add(base);
  // Pasangan forex 6 huruf → kode pasangan + kedua mata uangnya juga relevan.
  if(clean.length===6&&FIAT_RE.test(clean)){codes.add(clean);codes.add(clean.slice(0,3));codes.add(clean.slice(3))}
 }
 return [...codes];
}

export function newsMatchesWatchlist(item,baseCodes){
 if(!item||!Array.isArray(baseCodes)||!baseCodes.length)return false;
 const text=((item.title||'')+' '+(item.summary||'')).toUpperCase();
 return baseCodes.some(code=>new RegExp(`\\b${code}\\b`).test(text));
}
