// Auto-Detect Fibo engine (2026-12-14, chunk 1): pure level math + settings store.
// Rendering lives in auto-fibo-overlay.js, panel UI in auto-fibo-panel.js, swing structure in
// swing-pivots.js. Pattern settings share this store so chunk 2/3 extend one place.
//
// Level convention (same as the drawing Fib Retracement with reverse=true):
// ratio 0 sits on the impulse END (b), ratio 1 on the origin (a); 0.618 is the 61.8% pullback.
// Extensions beyond b are negative ratios here (TP -0.272/-0.618); breakout targets are labelled
// in the origin-based convention (1.272 = b + 0.272 x range) — same prices, friendlier labels.
import {defaultToolsSettings,normalizeToolsSettings} from './auto-tool-scopes.js';
const ok=Number.isFinite;
export const AUTO_FIBO_KEY='tradingwise-auto-fibo-v1';
export const FIB_RATIOS=Object.freeze([0,.236,.382,.5,.618,.786,1]);
export const OTE_ZONE=Object.freeze({from:.618,to:.786});
export const ENTRY_ZONE=Object.freeze({from:.5,to:.618});
export const SETUP_TP_RATIOS=Object.freeze([-.272,-.618]);
export const BREAKOUT_RATIOS=Object.freeze([1.272,1.618,2.618]); // origin-based labels
export const FAN_RATIOS=Object.freeze([.382,.5,.618]);
export const TIME_ZONE_COUNTS=Object.freeze([1,2,3,5,8,13]);
export const TIME_ZONE_COUNTS_34=Object.freeze([1,2,3,5,8,13,21,34]);
export const TIME_REVERSAL_COUNTS=Object.freeze([5,8,13,21]);
export const TREND_EXT_RATIOS=Object.freeze([1,1.272,1.618,2.618]);
export const ALERT_LEVELS=Object.freeze([.618,.786]);

// Legacy Stage-1 feature list, kept only so v1 stores can be migrated (see below).
export const FIBO_FEATURES=Object.freeze([
 {id:'ote'},{id:'equilibrium'},{id:'setup'},{id:'breakout'},{id:'trendExt'},
 {id:'htf'},{id:'fan'},{id:'timeZone'},{id:'confluence'},{id:'alert'},
]);
const V1_FEATURE_DEFAULTS=Object.freeze({ote:true,equilibrium:true,setup:false,breakout:false,trendExt:false,htf:false,fan:false,timeZone:false,confluence:false,alert:false});
const V1_CATEGORY_DEFAULTS=Object.freeze({candlestick:true,classic:true,harmonic:false,liquidity:false,gap:true,compression:false,trendline:false,score:true});

// Settings v2 (per-tool refactor): shared controls (sensitivity/preset/history/
// alertLevel + pattern direction/closeLock) + `tools` scoped toggles per drawing
// tool (auto-tool-scopes.js). Clean defaults: core function(s) only per tool.
export const AUTO_FIBO_DEFAULTS=Object.freeze({
 version:2,
 sensitivity:'normal',preset:'ringkas',history:1,
 alertLevel:.618,
 pattern:Object.freeze({direction:'all',closeLock:true}),
 tools:Object.freeze(defaultToolsSettings()),
});
// Migrate a v1 store ({features, pattern:{categories}}) to scoped tools. A store
// still at v1 defaults was never customized -> clean core-only defaults (no
// spiderweb). Customized toggles map to their owning tool scope.
function migrateV1(r){
 const tools=defaultToolsSettings();
 const f=r.features&&typeof r.features==='object'?r.features:null;
 const customized=f&&Object.entries(V1_FEATURE_DEFAULTS).some(([k,v])=>typeof f[k]==='boolean'&&f[k]!==v);
 if(customized){
  const on=id=>f[id]===true;
  Object.assign(tools.fibRetracement,{ote:on('ote'),equilibrium:on('equilibrium'),setup:on('setup'),
   breakout:on('breakout'),htf:on('htf'),confluence:on('confluence'),alert:on('alert')});
  if(on('trendExt'))Object.assign(tools.fibExtension,{ext100:true,ext1272:true,ext1618:true,ext2618:true});
  if(on('fan'))Object.assign(tools.fibFan,{fan382:true,fan50:true,fan618:true});
  if(on('timeZone'))Object.assign(tools.fibTime,{series13:true});
 }
 const cats=r.pattern?.categories&&typeof r.pattern.categories==='object'?r.pattern.categories:null;
 const catsCustom=cats&&Object.entries(V1_CATEGORY_DEFAULTS).some(([k,v])=>typeof cats[k]==='boolean'&&cats[k]!==v);
 if(catsCustom){
  const on=id=>cats[id]===true,score=on('score');
  if(on('harmonic'))Object.assign(tools.harmonic,{gartley:true,bat:true,butterfly:true,crab:true,score});
  Object.assign(tools.chartWedge,{classic:on('classic'),compression:on('compression'),candlestick:on('candlestick'),score});
  if(on('liquidity'))Object.assign(tools.liquidity,{quasimodo:true,turtleSoup:true,threeDrives:true,score});
  if(on('gap'))Object.assign(tools.fvg,{fvg:true,inverseFvg:true,openingGap:true,score});
  if(on('trendline')){tools.trendline.snap=true;tools.channel.snap=true;tools.trendline.score=score;tools.channel.score=score}
 }
 return tools;
}
export function normalizeAutoFiboSettings(raw={}){
 const r=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};
 const tools=r.version>=2||r.tools?normalizeToolsSettings(r.tools):migrateV1(r);
 return {
  version:2,
  sensitivity:['ketat','normal','lebar'].includes(r.sensitivity)?r.sensitivity:'normal',
  preset:['ringkas','lengkap','zona'].includes(r.preset)?r.preset:'ringkas',
  history:[1,2,3].includes(r.history)?r.history:1,
  alertLevel:ALERT_LEVELS.includes(r.alertLevel)?r.alertLevel:.618,
  pattern:{
   direction:['all','bullish','bearish'].includes(r.pattern?.direction)?r.pattern.direction:'all',
   closeLock:r.pattern?.closeLock!==false,
  },
  tools,
 };
}
export function loadAutoFiboSettings(storage){
 try{return normalizeAutoFiboSettings(JSON.parse(storage?.getItem(AUTO_FIBO_KEY)||'{}'))}catch{return normalizeAutoFiboSettings({})}
}
export function saveAutoFiboSettings(storage,settings){
 try{storage?.setItem(AUTO_FIBO_KEY,JSON.stringify(normalizeAutoFiboSettings(settings)))}catch{}
}

// Price of retracement ratio r on a structure (0 = b/end, 1 = a/origin, negative = beyond b).
export function levelPrice(structure,r){
 if(!structure||!ok(r))return NaN;
 const sign=structure.direction==='bullish'?1:-1;
 return structure.b.price-sign*r*structure.range;
}
export function fibLevels(structure,ratios=FIB_RATIOS){
 return ratios.map(r=>({ratio:r,price:levelPrice(structure,r)}));
}
// Setup Entry/SL/TP prices. SL sits beyond the origin (ratio 1) by 5% of the swing.
export function setupLevels(structure){
 if(!structure)return null;
 return {
  entryFrom:levelPrice(structure,ENTRY_ZONE.from),entryTo:levelPrice(structure,ENTRY_ZONE.to),
  sl:levelPrice(structure,1.05),slRatio:1.05,
  tps:SETUP_TP_RATIOS.map(r=>({ratio:r,price:levelPrice(structure,r)})),
 };
}
// Breakout extension targets (origin-based labels) + whether price already broke the 0.0 end.
export function breakoutLevels(structure,lastClose){
 if(!structure)return null;
 const sign=structure.direction==='bullish'?1:-1;
 const broken=ok(lastClose)&&(sign>0?lastClose>structure.b.price:lastClose<structure.b.price);
 return {broken,levels:BREAKOUT_RATIOS.map(r=>({ratio:r,price:structure.a.price+sign*r*structure.range}))};
}
// Trend-based extension from A-B-C: targets projected from C by ratios of the A->B impulse.
export function trendExtensionLevels(abc,ratios=TREND_EXT_RATIOS){
 if(!abc)return null;
 const sign=abc.direction==='bullish'?1:-1,impulse=Math.abs(abc.b.price-abc.a.price);
 if(!(impulse>0))return null;
 return ratios.map(r=>({ratio:r,price:abc.c.price+sign*r*impulse}));
}
// Fan ray price at a bar index: ray from origin a through (b.index, retracement price r).
export function fanPriceAt(structure,ratio,barIndex){
 if(!structure||!ok(barIndex))return NaN;
 const span=structure.b.index-structure.a.index;
 if(span<=0)return NaN;
 const slope=(levelPrice(structure,ratio)-structure.a.price)/span;
 return structure.a.price+slope*(barIndex-structure.a.index);
}
// Vertical time-zone bar indexes counted from the latest extreme (b).
export function timeZoneBars(structure,counts=TIME_ZONE_COUNTS){
 if(!structure)return [];
 return counts.map(n=>({count:n,index:structure.b.index+n}));
}
// Higher timeframe for the HTF swing (tf strings match the app's: 15m, 1h, 4h, 1d, 1w).
export function htfFor(tfSec){
 if(!ok(tfSec)||tfSec<=0)return '4h';
 if(tfSec<3600)return '4h';
 if(tfSec<4*3600)return '1d';
 if(tfSec<86400)return '1w';
 return null; // already daily+: no higher swing to borrow
}
// Confluence: a level is confluent when its price sits inside an S&D zone or FVG box
// (zones from detectSnDZones: {top,bottom,type}, fvg boxes {top,bottom}).
export function levelConfluence(price,zones=[],fvgs=[]){
 if(!ok(price))return null;
 for(const z of zones||[])if(z&&ok(z.top)&&ok(z.bottom)&&price<=z.top&&price>=z.bottom)return {kind:'snd',type:z.type||null};
 for(const f of fvgs||[])if(f&&ok(f.top)&&ok(f.bottom)&&price<=f.top&&price>=f.bottom)return {kind:'fvg',type:null};
 return null;
}
// Touch alert state machine: fires once when price enters the tolerance band around the level,
// re-arms only after price leaves a wider band (hysteresis, no spam while hovering).
export function createTouchAlert({band=0.01,rearmBand=0.03}={}){
 let armed=true;
 return {
  get armed(){return armed},
  reset(){armed=true},
  update(price,level,range){
   if(!ok(price)||!ok(level)||!(range>0))return false;
   const dist=Math.abs(price-level)/range;
   if(armed&&dist<=band){armed=false;return true}
   if(!armed&&dist>=rearmBand)armed=true;
   return false;
  },
 };
}

// Breakout cross alert (fan / trendline / channel): fires once when the close crosses
// the line beyond a tolerance band, re-arms after price returns inside the band.
export function createCrossAlert({band=0.01}={}){
 let side=0; // -1 below, +1 above, 0 unknown/inside
 return {
  get side(){return side},
  reset(){side=0},
  update(price,line,range){
   if(!ok(price)||!ok(line)||!(range>0))return false;
   const dist=(price-line)/range;
   if(Math.abs(dist)<=band){side=0;return false}
   const now=dist>0?1:-1;
   const crossed=side!==0&&now!==side;
   side=now;
   return crossed;
  },
 };
}
