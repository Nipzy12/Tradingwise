// Instant signal seeding (2026-12-10): when a method is switched ON, or the symbol/timeframe changes
// while a method is ON, walk forward over the already-loaded CLOSED candles (default last 100) and
// collect the signals each method would have produced at that moment — no look-ahead: at bar i a
// detector only sees candles[0..i]. Outcome (Aktif / Hit TP / Hit SL / Invalid) comes from the
// candles after the signal. Pure ESM, no DOM.
import {normalizeSnDOptions} from './snd-zones.js';
import {DETECTORS,closedCandles,normalizeSignalSettings,rrValue,evaluateOutcome,confluenceMerge,METHOD_IDS} from './signal-engine.js';

export const SEED_WINDOW=100;
// Returns signals newest first: {...signal, bar (index in closed candles), detectedBar, detectedTime,
//  status:'open'|'Hit TP'|'Hit SL'|'Invalid', outcomeBar, outcomeTime, seeded:true}.
export function seedRecentSignals(candles,settingsInput={},ctx={},{window=SEED_WINDOW,context=300,nowSec}={}){
 const settings=normalizeSignalSettings(settingsInput);
 const enabled=METHOD_IDS.filter(id=>settings.methods[id]);
 if(!enabled.length)return [];
 const cs=closedCandles(candles,nowSec);
 const n=cs.length,start=Math.max(0,n-window),rr=rrValue(settings.rr);
 const found=new Map();
 for(let i=start;i<n;i++){
  const off=Math.max(0,i+1-context),slice=cs.slice(off,i+1);
  for(const id of enabled){
   let list=[];try{list=DETECTORS[id](slice,{...ctx,rr,settings:ctx.smcSettings||{}})}catch{list=[]}
   for(const s of list){
    const bar=off+s.bar;
    if(bar<start||bar>i||found.has(s.id))continue;
    if(cs[bar]?.time!==s.time)continue; // index/time mismatch → skip rather than guess
    found.set(s.id,{...s,rr:settings.rr,bar,detectedBar:i,detectedTime:cs[i].time,seeded:true});
   }
  }
 }
 let all=[...found.values()].sort((a,b)=>a.bar-b.bar);
 if(settings.confluence==='all')all=confluenceMerge(all);
 return all.map(s=>{const o=evaluateOutcome(s,cs);return {...s,status:o.status,outcomeBar:o.bar,outcomeTime:o.time}})
  .sort((a,b)=>b.time-a.time||b.bar-a.bar);
}
// The signal to AUTO-draw on the chart: the newest one that is still Aktif (TP/SL not touched, not
// Invalid). No fallback: when every signal already hit TP/SL, nothing is auto-drawn — those stay in
// Riwayat Sinyal and appear on the chart only when the user taps them (or pins a Snapshot).
export function pickOverlaySignal(list){
 if(!Array.isArray(list)||!list.length)return null;
 const sorted=[...list].sort((a,b)=>(b.time??0)-(a.time??0));
 return sorted.find(s=>!s.status||s.status==='open')||null;
}
// Merge seeded rows into stored history rows: never downgrade a stored outcome, never duplicate ids.
// Returns only rows that need to be written.
export function seedWrites(seeded,stored){
 const byId=new Map((stored||[]).map(r=>[r.id,r]));
 const out=[];
 for(const s of seeded){
  const prev=byId.get(s.id);
  if(!prev){out.push(s);continue}
  if((!prev.status||prev.status==='open')&&s.status&&s.status!=='open')out.push({...prev,status:s.status,outcomeBar:s.outcomeBar});
 }
 return out;
}
// Stable key: re-seed only when something that changes the result changed.
export function seedKey({symbol,tf,settings,snd,sensitivity}){
 const s=normalizeSignalSettings(settings);
 const z=s.methods['supply-demand']&&snd?JSON.stringify(normalizeSnDOptions(snd)):'';
 // Fibo+Pattern memakai Sensitivitas Pivot Auto-Detect -> ganti sensitivitas = seed ulang.
 const f=s.methods['fibo-pattern']?(sensitivity||'normal'):'';
 return [symbol,tf,METHOD_IDS.filter(id=>s.methods[id]).join('+'),s.rr,s.confluence,z,f].join('|');
}
