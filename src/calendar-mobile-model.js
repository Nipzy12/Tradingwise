// Tahap 5 — model kalender ekonomi mobile (kartu kompak 3 baris + filter bar).
// Murni (tanpa DOM): filter waktu/mata uang/dampak dan badge status Akt-vs-Prak.
// Data aktual TIDAK pernah dikarang: badge Good/Bad hanya muncul bila nilai aktual
// benar-benar ada di feed; bila tidak ada, tampilkan Est: (prakiraan) / status jadwal.
import {actualTone,parseCalendarNumber} from './calendar-panel-model.js';

export const CAL_TIME_RANGES=Object.freeze([
 {id:'yesterday',label:'Kemarin'},
 {id:'today',label:'Hari Ini'},
 {id:'tomorrow',label:'Besok'},
 {id:'week',label:'Minggu Ini'},
]);
export const CAL_CURRENCIES=Object.freeze(['all','USD','EUR','GBP','JPY']);
export const CAL_IMPACT_MODES=Object.freeze([
 {id:'high-medium',label:'🔥 Tinggi & Sedang'},
 {id:'high',label:'Tinggi'},
 {id:'all',label:'Semua dampak'},
]);
export const DEFAULT_CALENDAR_MOBILE_FILTERS=Object.freeze({range:'today',impact:'high-medium',currency:'all'});

export function normalizeCalendarMobileFilters(input={}){
 const raw=input&&typeof input==='object'?input:{};
 const range=CAL_TIME_RANGES.some(r=>r.id===raw.range)?raw.range:'today';
 const impact=CAL_IMPACT_MODES.some(m=>m.id===raw.impact)?raw.impact:'high-medium';
 const currency=CAL_CURRENCIES.includes(raw.currency)?raw.currency:'all';
 return {range,impact,currency};
}

// Batas hari lokal (00:00–23:59) untuk sebuah tanggal.
function dayBounds(date){
 const start=new Date(date.getFullYear(),date.getMonth(),date.getDate());
 const end=new Date(start.getTime()+86400000-1);
 return [start.getTime(),end.getTime()];
}

export function calendarTimeRangeBounds(range,nowMs=Date.now()){
 const now=new Date(nowMs);
 if(range==='yesterday'){const d=new Date(now);d.setDate(d.getDate()-1);return dayBounds(d)}
 if(range==='tomorrow'){const d=new Date(now);d.setDate(d.getDate()+1);return dayBounds(d)}
 if(range==='week'){
  const day=(now.getDay()+6)%7; // Senin = 0
  const monday=new Date(now.getFullYear(),now.getMonth(),now.getDate()-day);
  const sunday=new Date(monday.getTime()+6*86400000+86399999);
  return [monday.getTime(),sunday.getTime()];
 }
 return dayBounds(now); // today
}

function impactMatches(event,mode){
 const impact=String(event?.impact||'').toLowerCase();
 if(mode==='all')return true;
 if(mode==='high')return impact==='high';
 if(mode==='high-medium')return impact==='high'||impact==='medium';
 return true;
}

export function filterCalendarMobile(items,filters={},nowMs=Date.now()){
 const f=normalizeCalendarMobileFilters(filters);
 const [from,to]=calendarTimeRangeBounds(f.range,nowMs);
 return (Array.isArray(items)?items:[]).filter(e=>{
  if(!e||!Number.isFinite(Number(e.time)))return false;
  const ms=Number(e.time)*1000;
  if(ms<from||ms>to)return false;
  if(!impactMatches(e,f.impact))return false;
  if(f.currency!=='all'&&String(e.currency||e.country||'').toUpperCase()!==f.currency)return false;
  return true;
 });
}

// Badge status dinamis untuk baris 1 kartu kompak.
// - actual ada → Good/Bad for [cc] (actualTone sudah menangani logika terbalik,
//   mis. Unemployment Rate: aktual lebih rendah = better).
// - actual tidak ada tapi forecast ada → "Est: <forecast>".
// - keduanya tidak ada → "Jadwal".
export function calendarStatusBadge(event){
 const currency=String(event?.currency||event?.country||'–').toUpperCase();
 const actual=parseCalendarNumber(event?.actual);
 if(Number.isFinite(actual)){
  const tone=actualTone(event);
  if(tone==='better')return {kind:'good',label:`Good for ${currency} 🟢`};
  if(tone==='worse')return {kind:'bad',label:`Bad for ${currency} 🔴`};
  return {kind:'neutral',label:'Sesuai prakiraan ⚪'};
 }
 const forecast=parseCalendarNumber(event?.forecast);
 if(Number.isFinite(forecast))return {kind:'estimate',label:`Est: ${String(event.forecast).trim()}`};
 return {kind:'scheduled',label:'Jadwal'};
}

// Data kartu kompak 3 baris (dipakai desktop calendarCard + mobile calRow).
export function compactCalendarCard(event,nowSec=Date.now()/1000){
 const e=event||{};
 const currency=String(e.currency||e.country||'–').toUpperCase();
 const when=new Date(Number(e.time)*1000);
 const time=Number.isFinite(when.getTime())
  ?when.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false})
  :String(e.time??'–');
 return {
  time,
  date:when.toLocaleDateString('id-ID',{day:'2-digit',month:'short'}),
  impact:String(e.impact||'Low'),
  currency,
  badge:calendarStatusBadge(e),
  title:String(e.title||'–'),
  actual:actualTextValue(e,nowSec),
  forecast:valueOrDash(e.forecast),
  previous:valueOrDash(e.previous),
  past:Number(e.time)<nowSec-3600,
  soon:Number(e.time)*1000>Date.now(),
 };
}

function valueOrDash(value){
 const text=String(value??'').trim();
 return text===''?'–':text;
}

function actualTextValue(event,nowSec){
 const actual=parseCalendarNumber(event?.actual);
 if(Number.isFinite(actual))return String(event.actual).trim();
 return Number(event?.time)*1000>Date.now()?'Segera':'–';
}
