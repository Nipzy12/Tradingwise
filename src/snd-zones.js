// Supply & Demand zones — SINGLE SOURCE OF TRUTH (2026-12-10).
// Used by BOTH the "Supply & Demand Zones" indicator (script engine ta.sdzones → plotzones) and the
// Signal Engine method "Supply & Demand Retest", so the zones the indicator draws and the zones the
// signals trade are always the same boxes. Pure ESM, no DOM, no network.
//
// Rules (one place only):
//  • Base: 1..maxBase consecutive small-body candles (body < baseAtr × ATR(14)).
//  • Leg-in: the candle before the base, body ≥ 0.8 × legAtr × ATR. Leg-out: the candle after the base,
//    body ≥ legAtr × ATR. Pattern = leg-in dir + B + leg-out dir: RBD / DBD = supply, DBR / RBR = demand.
//    RBR / DBD (continuation) can be switched off with `continuation:false`.
//  • Zone = high/low of the base candles. Only the shortest valid base per leg-out is used.
//  • Imbalance (FVG): a 3-candle gap created by the leg-out (gap centred on the leg-out candle or the
//    candle after it) in the zone's direction is attached as `zone.fvg` (null when there is none).
//  • Mitigation / invalidation: from the first candle AFTER the leg-out, a close below a demand bottom /
//    above a supply top mitigates the zone (`mitigated:true`, `end` = that bar). A mitigated zone never
//    produces a signal and is hidden by the indicator unless "Tampilkan termitigasi" is on.
//  • Overlapping zones of the same type and state are de-duplicated (newest kept).
//  • `active` = the newest `maxZones` unmitigated zones = exactly what the indicator draws by default.
// No look-ahead: everything at bar k only uses candles ≤ k (FVG needs leg-out+1/+2, which are ≤ the
// candles passed in). Callers that walk forward must pass candles[0..i] only.
import {atr} from './ta.js';
const ok=Number.isFinite;
const col=(cs,k)=>Float64Array.from(cs,c=>c[k]);

export const SND_DEFAULTS=Object.freeze({maxBase:3,baseAtr:.5,legAtr:1,continuation:true,maxZones:6});
const clamp=(v,lo,hi,d)=>{const n=Number(v);return ok(n)?Math.max(lo,Math.min(hi,n)):d};
// Normalise options (same ranges as the indicator's inputs) so indicator and engine agree on edge values.
export function normalizeSnDOptions(o={}){
 const r=o&&typeof o==='object'?o:{};
 return {
  maxBase:Math.round(clamp(r.maxBase,1,6,SND_DEFAULTS.maxBase)),
  baseAtr:clamp(r.baseAtr,.1,2,SND_DEFAULTS.baseAtr),
  legAtr:clamp(r.legAtr,.3,5,SND_DEFAULTS.legAtr),
  continuation:r.continuation===undefined?SND_DEFAULTS.continuation:!(r.continuation===false||r.continuation==='false'||r.continuation===0),
  maxZones:Math.round(clamp(r.maxZones,1,30,SND_DEFAULTS.maxZones)),
 };
}

// candles: closed candles, oldest first. Returns {kind:'zones', zones (newest first, de-duplicated,
// up to maxZones×3 incl. mitigated), active (newest maxZones unmitigated)}.
// Zone: {left, legOut, top, bottom, type:'supply'|'demand', pattern, mitigated, end, fvg:{left,top,bottom}|null}
export function detectSnDZones(candles,opts={}){
 const {maxBase,baseAtr,legAtr,continuation,maxZones}=normalizeSnDOptions(opts);
 const cs=Array.isArray(candles)?candles:[];
 const n=cs.length,out={kind:'zones',zones:[],active:[]};if(n<20)return out;
 const H=col(cs,'high'),L=col(cs,'low'),a=atr(H,L,col(cs,'close'),14);
 const body=c=>Math.abs(c.close-c.open),dirOf=c=>c.close>c.open?1:c.close<c.open?-1:0;
 const zones=[];
 for(let e=2;e<n;e++){const leg=cs[e];if(!ok(a[e])||body(leg)<legAtr*a[e])continue;
  for(let b=1;b<=maxBase;b++){const s=e-b;if(s-1<0)break;let small=true;for(let k=s;k<e;k++)if(!ok(a[k])||body(cs[k])>=baseAtr*a[k]){small=false;break}
   if(!small)break;const legIn=cs[s-1];if(!ok(a[s-1])||body(legIn)<legAtr*a[s-1]*.8)continue;
   const inDir=dirOf(legIn),outDir=dirOf(leg);if(!inDir||!outDir)continue;
   if(!continuation&&inDir===outDir)continue;
   const isSupply=outDir===-1,pattern=(inDir===1?'R':'D')+'B'+(outDir===1?'R':'D');
   let top=-Infinity,bottom=Infinity;for(let k=s;k<e;k++){top=Math.max(top,cs[k].high);bottom=Math.min(bottom,cs[k].low)}
   zones.push({left:s,legOut:e,top,bottom,type:isSupply?'supply':'demand',pattern,mitigated:false,end:null,fvg:legFvg(H,L,e,outDir,n)});break}
 }
 for(const z of zones){for(let k=z.legOut+1;k<n;k++){const c=cs[k];if(z.type==='demand'?c.close<z.bottom:c.close>z.top){z.mitigated=true;z.end=k;break}}}
 const keep=[];for(const z of zones.reverse()){if(keep.some(k=>k.type===z.type&&k.mitigated===z.mitigated&&Math.min(k.top,z.top)>Math.max(k.bottom,z.bottom)))continue;keep.push(z)}
 out.zones=keep.slice(0,Math.max(1,maxZones*3));
 out.active=out.zones.filter(z=>!z.mitigated).slice(0,maxZones);
 return out;
}
// Imbalance left by the leg-out: bullish gap low[k+1] > high[k-1] (bearish: high[k+1] < low[k-1]) for
// k = legOut or legOut+1. Only uses candles that exist in the array passed in.
function legFvg(H,L,e,dir,n){
 for(const k of [e,e+1]){if(k-1<0||k+1>=n)continue;
  if(dir===1&&L[k+1]>H[k-1])return {left:k-1,top:L[k+1],bottom:H[k-1]};
  if(dir===-1&&H[k+1]<L[k-1])return {left:k-1,top:L[k-1],bottom:H[k+1]};
 }
 return null;
}
// First retest of an ACTIVE zone: the first candle after the leg-out whose close is back inside the
// zone. Returns the bar index or -1 (a zone broken before the retest is mitigated → no retest).
export function firstRetest(candles,z){
 if(!z||z.mitigated)return -1;
 for(let i=z.legOut+1;i<candles.length;i++){const c=candles[i];
  if(c.close>=z.bottom&&c.close<=z.top)return i;
  if(z.type==='demand'?c.close<z.bottom:c.close>z.top)return -1;
 }
 return -1;
}
