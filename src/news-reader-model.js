// Tahap 5 — model In-App News Reader + auto-translate gratis.
// - Kategori memakai kategori RSS server yang sudah ada (Forex/Gold/Crypto/Energy/Macro).
// - Terjemahan memakai endpoint publik Google Translate web (client=gtx, tanpa API key)
//   dengan cache IndexedDB (store newsCache Tahap 1). Gagal → teks asli + pesan gagal,
//   tidak pernah diklaim sebagai terjemahan resmi/berbayar.
// - Artikel TIDAK disalin: reader memuat halaman publisher via iframe; bila situs
//   menolak iframe (X-Frame-Options), tampilkan tombol "Buka di situs sumber".
import {newsMatchesWatchlist} from './watchlist-model.js';

export const NEWS_READER_CATEGORIES=Object.freeze([
 {id:'all',label:'Seluruhnya'},
 {id:'forex',label:'Forex'},
 {id:'commodity',label:'Komoditas'},
 {id:'crypto',label:'Crypto'},
 {id:'watchlist',label:'Daftar Pantau'},
]);

const CATEGORY_OF={
 forex:['forex'],
 commodity:['gold','energy','commodity'],
 crypto:['crypto'],
};

export function newsCategoryOf(item){
 const category=String(item?.category||'').toLowerCase();
 if(CATEGORY_OF.forex.includes(category))return 'forex';
 if(CATEGORY_OF.commodity.includes(category))return 'commodity';
 if(CATEGORY_OF.crypto.includes(category))return 'crypto';
 return 'macro';
}

export function filterNewsItems(items,{category='all',q='',watchlistCodes=[]}={}){
 const query=String(q||'').trim().toLowerCase();
 return (Array.isArray(items)?items:[]).filter(item=>{
  if(!item)return false;
  if(category==='watchlist'&&!newsMatchesWatchlist(item,watchlistCodes))return false;
  if(category!=='all'&&category!=='watchlist'&&newsCategoryOf(item)!==category)return false;
  if(query){
   const text=((item.title||'')+' '+(item.summary||'')+' '+(item.source||'')).toLowerCase();
   if(!text.includes(query))return false;
  }
  return true;
 });
}

// Kode aset yang disebut di judul/ringkasan → pil simbol terkait (klik → chart).
const KNOWN_CODES=['BTC','ETH','SOL','XRP','DOGE','BNB','ADA','XAU','XAG','WTI','BRENT','EURUSD','GBPUSD','USDJPY','AUDUSD','USDCAD','EURGBP','DXY','SPX','NAS100','US30','OIL','GOLD','SILVER'];
export function extractRelatedSymbols(item){
 if(!item)return [];
 const text=((item.title||'')+' '+(item.summary||'')).toUpperCase();
 return KNOWN_CODES.filter(code=>new RegExp(`\\b${code}\\b`).test(text));
}

// ---------- translate ----------
export function translateCacheKey(text,targetLang='id'){
 let hash=0;
 const s=String(text||'');
 for(let i=0;i<s.length;i++){hash=((hash<<5)-hash+s.charCodeAt(i))|0}
 return `translate:${targetLang}:${hash}:${s.length}`;
}

export function translateEndpoint(text,targetLang='id'){
 const params=new URLSearchParams({client:'gtx',sl:'auto',tl:targetLang,dt:'t',q:String(text||'')});
 return `https://translate.googleapis.com/translate_a/single?${params.toString()}`;
}

export function parseTranslateResponse(json){
 // Bentuk: [[["Terjemahan","Asli",null,null,1]],null,"en",...]
 if(!Array.isArray(json)||!Array.isArray(json[0]))return null;
 const parts=json[0].map(seg=>Array.isArray(seg)?seg[0]:'').filter(Boolean);
 if(!parts.length)return null;
 return parts.join('');
}

// fetchFn: fetch bawaan (bisa di-inject di test). getCached/putCached: API newsCache
// hybrid-storage (putNewsTranslation/getNewsTranslation) atau Map sederhana.
export async function translateText(text,{targetLang='id',fetchFn=globalThis.fetch,getCached=null,putCached=null}={}){
 const source=String(text||'').trim();
 if(!source)return {text:'',fromCache:false,source:'none'};
 const key=translateCacheKey(source,targetLang);
 if(getCached){
  try{const cached=await getCached(key);if(typeof cached==='string'&&cached)return {text:cached,fromCache:true,source:'cache'}}catch{}
 }
 let response;
 try{
  response=await fetchFn(translateEndpoint(source,targetLang),{headers:{Accept:'application/json'}});
 }catch(e){throw new Error('Terjemahan gagal (tidak bisa terhubung) — menampilkan teks asli.')}
 if(!response||!response.ok)throw new Error('Terjemahan gagal (server terjemahan menolak) — menampilkan teks asli.');
 let json;
 try{json=await response.json()}catch{throw new Error('Terjemahan gagal (respons tidak valid) — menampilkan teks asli.')}
 const translated=parseTranslateResponse(json);
 if(!translated)throw new Error('Terjemahan gagal (respons kosong) — menampilkan teks asli.');
 if(putCached){try{await putCached(key,translated,targetLang)}catch{}}
 return {text:translated,fromCache:false,source:'google-gtx'};
}

// ---------- state reader ----------
export function createReaderState(items,index=0){
 return {items:Array.isArray(items)?items:[],index:Math.max(0,Math.min(index,(items||[]).length-1)),fontSize:16,showTranslation:false,translation:null,translationError:''};
}
export function readerCurrent(state){return state.items[state.index]||null}
export function readerNavigate(state,direction){
 const next=Math.max(0,Math.min(state.items.length-1,state.index+direction));
 return {...state,index:next,showTranslation:false,translation:null,translationError:''};
}
export function readerSetFontSize(state,size){
 const fontSize=Math.max(12,Math.min(24,Number(size)||16));
 return {...state,fontSize};
}
