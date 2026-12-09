// Layout Manager + isolasi Layout Signal (Tahap 4). Pure ESM, storage bisa di-inject.
// Berbeda dari chart-layouts.js (grid multi-chart 1-8 panel): ini menyimpan FILE layout
// pribadi pengguna (nama, simbol, timeframe, indikator, pengaturan chart) — Buat baru /
// Simpan / Buka — di localStorage key 'tradingwise-layouts-v1', terpisah dari workspace
// ('lumavun-supercharts-workspace') yang tidak disentuh.
// Isolasi snapshot: saat membuka snapshot sinyal, layout pribadi disimpan aman di latar
// belakang, layar pindah ke file 'Layout Signal (Baca Saja)' (readOnly) yang melompat ke
// simbol/timeframe/candle sinyal; tombol kembali memulihkan layout pribadi.
// Cooldown Auto-Purge 30 menit: file Layout Signal dihapus otomatis 30 menit setelah sinyal
// berstatus Hit TP / Hit SL / Invalid — ditunda bila snapshot sedang dibuka. Catatan hasil
// & WR tetap permanen di IndexedDB Riwayat Sinyal (bukan di file layout).
export const LAYOUTS_KEY='tradingwise-layouts-v1';
export const SIGNAL_LAYOUT_NAME='Layout Signal (Baca Saja)';
export const PURGE_AFTER_MS=30*60*1000;
const nowSec=()=>Math.floor(Date.now()/1000);
const clone=o=>o&&typeof o==='object'?JSON.parse(JSON.stringify(o)):o;
const validName=n=>typeof n==='string'&&n.trim().length>0&&n.trim().length<=60;

export function normalizeLayoutFile(raw={}){
 if(!raw||typeof raw!=='object')return null;
 const name=String(raw.name||'').trim();
 if(!validName(name))return null;
 return {
  id:String(raw.id||('layout-'+name.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'-'+Math.random().toString(36).slice(2,7))),
  name, symbol:typeof raw.symbol==='string'?raw.symbol:'', tf:typeof raw.tf==='string'?raw.tf:'',
  indicators:Array.isArray(raw.indicators)?raw.indicators.filter(x=>typeof x==='string'):[],
  drawings:raw.drawings&&typeof raw.drawings==='object'?clone(raw.drawings):null,
  chartSettings:raw.chartSettings&&typeof raw.chartSettings==='object'?clone(raw.chartSettings):null,
  readOnly:raw.readOnly===true, signalId:typeof raw.signalId==='string'?raw.signalId:null,
  signal:raw.signal&&typeof raw.signal==='object'?clone(raw.signal):null,
  outcome:typeof raw.outcome==='string'?raw.outcome:null,
  outcomeAt:Number.isFinite(raw.outcomeAt)?raw.outcomeAt:null,
  savedAt:Number.isFinite(raw.savedAt)?raw.savedAt:nowSec(),
 };
}
export function createLayoutStore(storage){
 const key=LAYOUTS_KEY;
 const read=()=>{
  try{const raw=JSON.parse(storage?.getItem?.(key)||'[]');
   return Array.isArray(raw)?raw.map(normalizeLayoutFile).filter(Boolean):[]}catch{return []}
 };
 const write=list=>{try{storage?.setItem?.(key,JSON.stringify(list));return true}catch{return false}};
 return {
  list(){return read()},
  get(id){return read().find(l=>l.id===id)||null},
  getByName(name){return read().find(l=>l.name===name)||null},
  save(layout){
   const file=normalizeLayoutFile(layout);if(!file)return null;
   const list=read(),i=list.findIndex(l=>l.id===file.id);
   if(i>=0)list[i]=file;else list.push(file);
   write(list);return file;
  },
  create(name,state={}){
   if(!validName(name))return null;
   const existing=read().find(l=>l.name===name.trim());
   if(existing)return null; // nama harus unik
   return this.save({name:name.trim(),symbol:state.symbol||'',tf:state.tf||'',
    indicators:state.indicators||[],drawings:state.drawings??null,
    chartSettings:state.chartSettings??null,savedAt:nowSec()});
  },
  remove(id){const list=read().filter(l=>l.id!==id);return write(list)},
  rename(id,name){
   if(!validName(name))return null;
   const list=read(),f=list.find(l=>l.id===id);if(!f)return null;
   if(list.some(l=>l.id!==id&&l.name===name.trim()))return null;
   f.name=name.trim();f.savedAt=nowSec();write(list);return f;
  },
 };
}
// Simpan layout pribadi saat ini, lalu buat/buka file snapshot sinyal (read-only).
export function enterSignalSnapshot(store,{current,signal}){
 const prevName=typeof current?.name==='string'&&current.name?current.name:'Default';
 const previous=store.save({name:prevName,symbol:current?.symbol||'',tf:current?.tf||'',
  indicators:current?.indicators||[],drawings:current?.drawings??null,
  chartSettings:current?.chartSettings??null,savedAt:nowSec()});
 const snapshot=store.save({name:SIGNAL_LAYOUT_NAME,symbol:signal.symbol,tf:signal.tf,
  indicators:current?.indicators||[],readOnly:true,signalId:signal.id,signal:clone(signal),
  outcome:signal.outcome||null,outcomeAt:signal.outcomeAt||null,savedAt:nowSec()});
 return {previous,snapshot};
}
export function exitSignalSnapshot(store,previousId){
 const prev=previousId?store.get(previousId):null;
 return prev;
}
// File Layout Signal yang kedaluwarsa (outcome > 30 menit lalu). Ditunda bila sedang dibuka.
export function purgeDueSignalLayouts(store,nowMs=Date.now(),{openSignalId=null}={}){
 const list=store.list();
 const due=list.filter(l=>l.name===SIGNAL_LAYOUT_NAME&&l.signalId&&l.signalId!==openSignalId
  &&Number.isFinite(l.outcomeAt)&&(nowMs-l.outcomeAt*1000)>=PURGE_AFTER_MS);
 for(const l of due)store.remove(l.id);
 return due.map(l=>l.id);
}
export function signalLayoutExpiry(layout){
 if(!layout||!Number.isFinite(layout.outcomeAt))return null;
 return layout.outcomeAt*1000+PURGE_AFTER_MS;
}
// '⏳ Terhapus dlm 29m' — hitung mundur ke penghapusan otomatis.
export function purgeCountdownText(expiresAtMs,nowMs=Date.now()){
 if(!Number.isFinite(expiresAtMs))return '';
 const left=expiresAtMs-nowMs;
 if(left<=0)return '⏳ Terhapus sekarang';
 const mins=Math.floor(left/60000);
 if(mins<1)return '⏳ Terhapus dlm <1m';
 if(mins<60)return `⏳ Terhapus dlm ${mins}m`;
 return `⏳ Terhapus dlm ${Math.floor(mins/60)}j ${mins%60}m`;
}
