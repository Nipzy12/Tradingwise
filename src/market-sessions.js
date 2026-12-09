// Penanda Sesi Market / Killzones (Tahap 2) — pure ESM, no DOM, no network.
// Jam sesi disimpan dalam WIB (UTC+7) sebagai acuan tetap, lalu label jam di chart
// ditampilkan dalam zona waktu perangkat/browser (WITA, WIB, atau apa pun) — tidak ada
// offset yang di-hardcode di sisi tampil. Arsiran ini hanya overlay waktu: tidak ada
// harga atau candle yang dibuat/disimulasikan.
export const SESSION_ID='market-sessions';
// Jam default (WIB): Asia 07:00–12:00, London 14:00–18:00, New York 19:00–23:00.
export const WIB_OFFSET_MIN=420;
export const SESSION_DEFAULTS=Object.freeze({
  asia:{name:'Asia',startMin:7*60,endMin:12*60,color:'#2962ff',enabled:true},
  london:{name:'London',startMin:14*60,endMin:18*60,color:'#f7c948',enabled:true},
  newYork:{name:'New York',startMin:19*60,endMin:23*60,color:'#ec407a',enabled:true},
  showLabels:true,
});
export const SESSION_KEYS=Object.freeze(['asia','london','newYork']);
const clampMin=v=>{const n=Math.round(Number(v));return Number.isFinite(n)?Math.min(1439,Math.max(0,n)):null};
const isColor=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
// Normalisasi input instance indikator (disimpan di workspace seperti indikator lain).
// Input tak dikenal dibuang; jam yang tidak valid kembali ke default sesi itu.
export function normalizeSessionSettings(inputs={}){
  const out={showLabels:true};
  for(const key of SESSION_KEYS){
    const d=SESSION_DEFAULTS[key],raw=inputs?.[key]&&typeof inputs[key]==='object'?inputs[key]:{};
    const start=clampMin(raw.startMin)??d.startMin,end=clampMin(raw.endMin)??d.endMin;
    out[key]={name:d.name,startMin:Math.min(start,end),endMin:Math.max(start,end),color:isColor(raw.color)?raw.color.toLowerCase():d.color,enabled:raw.enabled!==false};
  }
  out.showLabels=inputs?.showLabels!==false;
  return out;
}
export const sessionSettings=inputs=>normalizeSessionSettings(inputs||{});
// "07:00" / "12:30" — dipakai modal pengaturan (nilai dalam WIB).
export const minutesToHHMM=min=>{const m=Math.min(1439,Math.max(0,Math.round(Number(min)||0)));return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};
export const hhmmToMinutes=s=>{const m=String(s||'').match(/^(\d{1,2}):(\d{2})$/);if(!m)return null;const h=Number(m[1]),mi=Number(m[2]);return h>=0&&h<=23&&mi>=0&&mi<=59?h*60+mi:null};
// Label jam dalam zona waktu perangkat (timeZone undefined = zona perangkat).
export function formatLocalTime(utcSeconds,timeZone){
  const d=new Date(Number(utcSeconds)*1000);if(!Number.isFinite(d.getTime()))return '';
  try{return new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone}).format(d)}catch{return new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false}).format(d)}
}
export const sessionLabel=(name,startUtc,endUtc,timeZone)=>name+' '+formatLocalTime(startUtc,timeZone)+'–'+formatLocalTime(endUtc,timeZone);
// Rentang sesi (detik UTC) yang bersinggungan dengan rentang candle yang dimuat.
// Satu hari UTC dihitung per sesi: jam WIB -> UTC = WIB - 7 jam.
export function sessionRanges(candles,inputs={}, {timeZone}={}){
  const settings=normalizeSessionSettings(inputs);
  if(!Array.isArray(candles)||!candles.length)return [];
  const times=candles.map(c=>Number(c?.time)).filter(Number.isFinite);
  if(!times.length)return [];
  const from=Math.min(...times)-86400,to=Math.max(...times)+86400;
  const out=[];
  for(let dayStart=Math.floor(from/86400)*86400;dayStart<=to;dayStart+=86400){
    for(const key of SESSION_KEYS){
      const s=settings[key];if(!s.enabled)continue;
      const start=dayStart+(s.startMin-WIB_OFFSET_MIN)*60,end=dayStart+(s.endMin-WIB_OFFSET_MIN)*60;
      if(end<=start||end<from||start>to)continue;
      out.push({id:key,name:s.name,start,end,color:s.color,label:sessionLabel(s.name,start,end,timeZone)});
    }
  }
  return out.sort((a,b)=>a.start-b.start);
}
