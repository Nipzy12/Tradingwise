// Auto-Detect Fibo engine (2026-12-14, chunk 1): pure level math + settings store.
// Rendering lives in auto-fibo-overlay.js, panel UI in auto-fibo-panel.js, swing structure in
// swing-pivots.js. Pattern settings share this store so chunk 2/3 extend one place.
//
// Level convention (same as the drawing Fib Retracement with reverse=true):
// ratio 0 sits on the impulse END (b), ratio 1 on the origin (a); 0.618 is the 61.8% pullback.
// Extensions beyond b are negative ratios here (TP -0.272/-0.618); breakout targets are labelled
// in the origin-based convention (1.272 = b + 0.272 x range) — same prices, friendlier labels.
import {normalizePatternSettings,PATTERN_DEFAULTS} from './auto-pattern.js';
const ok=Number.isFinite;
export const AUTO_FIBO_KEY='tradingwise-auto-fibo-v1';
export const FIB_RATIOS=Object.freeze([0,.236,.382,.5,.618,.786,1]);
export const OTE_ZONE=Object.freeze({from:.618,to:.786});
export const ENTRY_ZONE=Object.freeze({from:.5,to:.618});
export const SETUP_TP_RATIOS=Object.freeze([-.272,-.618]);
export const BREAKOUT_RATIOS=Object.freeze([1.272,1.618,2.618]); // origin-based labels
export const FAN_RATIOS=Object.freeze([.382,.5,.618]);
export const TIME_ZONE_COUNTS=Object.freeze([1,2,3,5,8,13]);
export const TREND_EXT_RATIOS=Object.freeze([.618,1,1.618]);
export const ALERT_LEVELS=Object.freeze([.618,.786]);

export const FIBO_FEATURES=Object.freeze([
 {id:'ote',label:'Zona OTE / Golden Pocket',desc:'Blok koreksi 0.618–0.786, zona pantulan utama'},
 {id:'equilibrium',label:'Equilibrium 50% (Discount & Premium)',desc:'Blok tipis Premium di atas 0.5, Discount di bawahnya'},
 {id:'setup',label:'Setup Entry + Auto SL & TP',desc:'Entry 0.5–0.618 · SL di balik 1.0 · TP −0.272 / −0.618 (visual saja)'},
 {id:'breakout',label:'Target Ekstensi Breakout',desc:'Level 1.272 / 1.618 / 2.618 saat harga menembus 0.0'},
 {id:'trendExt',label:'Trend-Based Extension (3 Titik)',desc:'Proyeksi gelombang lanjutan dari titik A–B–C'},
 {id:'htf',label:'Auto Fibo Multi-Timeframe (HTF)',desc:'Swing High/Low timeframe lebih tinggi, garis putus-putus'},
 {id:'fan',label:'Auto Fibo Fan',desc:'Kipas diagonal 0.382 / 0.5 / 0.618 sebagai S/R dinamis'},
 {id:'timeZone',label:'Auto Fibo Time Zone',desc:'Garis vertikal 1, 2, 3, 5, 8, 13 candle dari titik ekstrem'},
 {id:'confluence',label:'Filter Confluence Zona',desc:'Tonjolkan level yang bertumpuk zona S&D / FVG'},
 {id:'alert',label:'Alert Sentuh Level Krusial',desc:'Notifikasi in-app saat harga menyentuh level pilihan'},
]);

// Defaults: both masters OFF so nothing new appears for existing users; when the user turns
// Auto-Fibo on, OTE + Equilibrium are ready, the rest opt-in.
export const AUTO_FIBO_DEFAULTS=Object.freeze({
 fiboOn:false,patternOn:false,
 sensitivity:'normal',preset:'ringkas',history:1,
 features:Object.freeze({ote:true,equilibrium:true,setup:false,breakout:false,trendExt:false,htf:false,fan:false,timeZone:false,confluence:false,alert:false}),
 alertLevel:.618,
 pattern:PATTERN_DEFAULTS, // Stage 2: direction filter, close-lock, 8 categories
});
export function normalizeAutoFiboSettings(raw={}){
 const r=raw&&typeof raw==='object'?raw:{};
 const features={...AUTO_FIBO_DEFAULTS.features};
 if(r.features&&typeof r.features==='object')for(const f of FIBO_FEATURES)if(typeof r.features[f.id]==='boolean')features[f.id]=r.features[f.id];
 return {
  fiboOn:r.fiboOn===true,patternOn:r.patternOn===true,
  sensitivity:['ketat','normal','lebar'].includes(r.sensitivity)?r.sensitivity:'normal',
  preset:['ringkas','lengkap','zona'].includes(r.preset)?r.preset:'ringkas',
  history:[1,2,3].includes(r.history)?r.history:1,
  features,
  alertLevel:ALERT_LEVELS.includes(r.alertLevel)?r.alertLevel:.618,
  pattern:normalizePatternSettings(r.pattern),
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
export function trendExtensionLevels(abc){
 if(!abc)return null;
 const sign=abc.direction==='bullish'?1:-1,impulse=Math.abs(abc.b.price-abc.a.price);
 if(!(impulse>0))return null;
 return TREND_EXT_RATIOS.map(r=>({ratio:r,price:abc.c.price+sign*r*impulse}));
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
export function timeZoneBars(structure){
 if(!structure)return [];
 return TIME_ZONE_COUNTS.map(n=>({count:n,index:structure.b.index+n}));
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
