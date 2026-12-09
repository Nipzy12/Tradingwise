// Dual Drum-Wheel picker (Tahap 1): pure helpers, no DOM — bisa dites di Node.
// - wheelSymbolItems: roda Simbol hanya berisi favorit ∪ watchlist aktif (dedup), simbol aktif
//   tetap terlihat walau bukan favorit; seluruh katalog TIDAK pernah masuk roda.
// - magnifierForSymbol / magnifierForTimeframe: isi overlay "Pembesar Gulir Pemilih" di tengah
//   layar (ikon + kode simbol, atau nama lengkap timeframe seperti "15 menit").
// - vibrateIfEnabled: getar ringan navigator.vibrate(10) saat item tengah berubah, hanya bila
//   didukung dan preferensi haptics aktif (default ON, src/ui-preferences.js).
import {fullLabel,shortLabel} from './timeframes.js';
export function wheelSymbolItems(favorites,watchlist,current){
  const values=[...new Set([...(Array.isArray(favorites)?favorites:[]),...(Array.isArray(watchlist)?watchlist:[])].filter(x=>typeof x==='string'&&x))];
  if(current&&!values.includes(current))values.push(current);
  return values;
}
export function magnifierForSymbol(id,marketInfo=()=>({})){
  const info=marketInfo(id)||{};
  const code=info.symbol||String(id||'').split(':').at(-1)||String(id||'');
  return {kind:'symbol',icon:info.icon||'•',code,label:info.name&&info.name!==code?info.name:code};
}
export function magnifierForTimeframe(tf){
  return {kind:'timeframe',icon:'◷',code:shortLabel(tf),label:fullLabel(tf)};
}
// `navigatorObj` di-inject agar bisa di-mock di test. Mengembalikan true bila getar dipicu.
export function vibrateIfEnabled(navigatorObj,prefs={}){
  if(prefs&&prefs.haptics===false)return false;
  try{
    const nav=navigatorObj??globalThis.navigator;
    if(typeof nav?.vibrate==='function'){nav.vibrate(10);return true}
  }catch{/* desktop / browser tanpa vibrate: diam-diam tidak ada getar */}
  return false;
}
