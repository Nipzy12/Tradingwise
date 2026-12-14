// Shared swing-pivot engine (2026-12-14, Auto-Detect Fibo & Pattern chunk 1).
// One source of swing structure for Auto-Fibo now, Auto-Pattern (chunk 2) and the
// Fibo+Pattern confluence signal (chunk 3) later — all read the same pivots.
//
// Fractal pivots on wicks: bar i is a swing high when its high beats the `depth` bars on the
// left and is >= the `depth` bars on the right (leftmost of equal highs wins); swing low mirrored.
// A pivot at i is only CONFIRMED once bar i+depth exists, so callers must pass closed candles
// only (see closedCandles in signal-engine.js) — the forming candle can never create or move a
// confirmed pivot, and nothing repaints.
import {fractalPivots,zigzag,averageRange,autoDetect,anchorPatch,AUTO_FIB_TYPES,AUTO_PATTERN_TYPES} from './auto-detect.js';
import {TOOL_CATALOG} from './drawing-model.js';
export {AUTO_FIB_TYPES,AUTO_PATTERN_TYPES};

export const SENSITIVITIES=Object.freeze({
 ketat:{id:'ketat',label:'Ketat',depth:2,hint:'M1–M15'},
 normal:{id:'normal',label:'Normal',depth:3,hint:'H1'},
 lebar:{id:'lebar',label:'Lebar',depth:5,hint:'H4–D1'},
});
export const sensitivityDepth=s=>SENSITIVITIES[s]?.depth??SENSITIVITIES.normal.depth;
// Suggested sensitivity for a timeframe length in seconds (user choice always wins in the panel).
export function suggestSensitivity(tfSec){
 if(!Number.isFinite(tfSec)||tfSec<=0)return 'normal';
 if(tfSec<=15*60)return 'ketat';
 if(tfSec<4*3600)return 'normal';
 return 'lebar';
}

// detectSwingPivots(candles, {sensitivity|depth, minSwingFactor}) ->
// {pivots, raw, depth, sensitivity}
// pivots: alternating zigzag (same-type merged to the more extreme, sub-noise swings dropped).
// Each pivot: {index,time,price,type:'high'|'low',confirmedAt} where confirmedAt = index+depth
// is the first bar index at which the pivot is knowable (no look-ahead).
export function detectSwingPivots(candles,{sensitivity='normal',depth=null,minSwingFactor=.5}={}){
 const list=Array.isArray(candles)?candles:[];
 const d=Number.isInteger(depth)&&depth>=1?depth:sensitivityDepth(sensitivity);
 if(list.length<2*d+1)return {pivots:[],raw:[],depth:d,sensitivity};
 const raw=fractalPivots(list,d).map(p=>({...p,confirmedAt:p.index+d}));
 const minSwing=averageRange(list)*minSwingFactor;
 const pivots=zigzag(raw,minSwing);
 return {pivots,raw,depth:d,sensitivity};
}

// Impulse structures from the zigzag: consecutive pivot legs, oldest first.
// Each: {a,b,direction:'bullish'|'bearish',range} — a = swing origin, b = swing end.
// count = how many of the most recent legs to keep (1 = active structure only).
export function swingStructures(pivots,count=1){
 const pts=Array.isArray(pivots)?pivots:[];
 const legs=[];
 for(let i=0;i+1<pts.length;i++){
  const a=pts[i],b=pts[i+1];
  if(a.type===b.type)continue;
  const range=Math.abs(b.price-a.price);
  if(!(range>0))continue;
  legs.push({a,b,direction:b.type==='high'?'bullish':'bearish',range});
 }
 const n=Math.max(1,Math.min(3,Math.floor(count)||1));
 return legs.slice(-n);
}
// Latest A-B-C triple (impulse + correction) for trend-based extension, or null.
export function abcTriple(pivots){
 const pts=Array.isArray(pivots)?pivots:[];
 if(pts.length<3)return null;
 const [a,b,c]=pts.slice(-3);
 if(a.type===b.type||b.type===c.type)return null;
 return {a,b,c,direction:b.type==='high'?'bullish':'bearish'};
}

// Snap/track patch for one auto drawing (••• > ✨ Auto Detect master ON).
// Fib drawings anchor to the LATEST swing leg (2-point) or latest A-B-C triple (3-point),
// the same structure the Auto-Fibo overlay draws, so OTE/Equilibrium line up with the drawing.
// Pattern drawings reuse the existing pattern finder at the sensitivity depth (falling back to
// shallower windows only when the depth yields too few pivots). Callers pass CLOSED candles only.
// Returns an anchor patch for DrawingLayer.update, or null when no structure exists yet.
export function autoTrackPatch(drawing,candles,{sensitivity='normal',range=null}={}){
 if(!drawing||!Array.isArray(candles)||candles.length<10)return null;
 const type=drawing.type;
 if(AUTO_FIB_TYPES.includes(type)){
  const {pivots}=detectSwingPivots(candles,{sensitivity});
  const need=TOOL_CATALOG[type]?.points||2;
  if(need>=3){const abc=abcTriple(pivots);return abc?anchorPatch(type,[abc.a,abc.b,abc.c]):null}
  const [leg]=swingStructures(pivots,1);
  return leg?anchorPatch(type,[leg.a,leg.b]):null;
 }
 if(AUTO_PATTERN_TYPES.includes(type)){
  const depth=sensitivityDepth(sensitivity);
  const windows=[...new Set([depth,2,3,5])];
  const r=autoDetect(type,candles,range,{windows});
  return r.ok?r.patch:null;
 }
 return null;
}
// True when a patch would actually move the drawing (avoids undo/persist churn every candle).
export function patchMovesDrawing(drawing,patch){
 if(!drawing||!patch)return false;
 return Object.entries(patch).some(([k,v])=>{
  if(k==='reverse')return drawing.reverse!==v;
  const cur=drawing[k];
  return !cur||cur.time!==v.time||Math.abs(cur.price-v.price)>1e-12;
 });
}
