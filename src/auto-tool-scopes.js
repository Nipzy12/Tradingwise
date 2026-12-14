// Per-drawing-tool Auto-Detect scopes (2026-12-14 refactor): 1 drawing tool = its own
// Auto-Detect functions only, in BOTH the ••• flyout menu and overlay rendering.
// A scope owns a set of drawing types (aliases share the scope of their family tool),
// its toggle list, and clean defaults: first Auto ON shows only the primary core
// function(s); secondary overlays stay OFF until the user toggles them.
//
// Pattern scopes map toggles to detectPatterns categories/kinds (kindPrefixes match
// event.kind). Score ★% is a per-pattern-tool toggle, default OFF (secondary).
const T=(id,label,desc,core=false)=>Object.freeze({id,label,desc,core});

export const AUTO_TOOL_SCOPES=Object.freeze({
 fibRetracement:Object.freeze({id:'fibRetracement',label:'Fib Retracement',family:'fib',types:Object.freeze(['fibo']),toggles:Object.freeze([
  T('ote','Zona OTE / Golden Pocket','Blok koreksi 0.618–0.786, zona pantulan utama',true),
  T('equilibrium','Zona Equilibrium 50% (Premium/Discount)','Blok tipis Premium di atas 0.5, Discount di bawahnya'),
  T('setup','Setup Entry + Auto SL & TP','Entry 0.5–0.618 · SL di balik 1.0 · TP −0.272 / −0.618 (visual saja)'),
  T('breakout','Target Ekstensi Breakout','Ekstensi 1.272 (−0.272) / 1.618 (−0.618) / 2.618 saat harga menembus 0.0'),
  T('htf','Referensi Multi-Timeframe (HTF)','Swing High/Low timeframe lebih tinggi, garis putus-putus'),
  T('confluence','Filter Confluence S&D/FVG','Tonjolkan level yang bertumpuk zona S&D / FVG'),
  T('alert','Alert Sentuh 0.618/0.786','Notifikasi in-app saat harga menyentuh level pilihan'),
 ])}),
 fibExtension:Object.freeze({id:'fibExtension',label:'Trend-Based Fib Extension',family:'fib',types:Object.freeze(['fibExtension']),toggles:Object.freeze([
  T('ext100','Target Ekstensi 1.0','Proyeksi gelombang A–B–C ke rasio 1.0',true),
  T('ext1272','Target Ekstensi 1.272','Proyeksi gelombang A–B–C ke rasio 1.272'),
  T('ext1618','Target Ekstensi 1.618','Proyeksi gelombang A–B–C ke rasio 1.618',true),
  T('ext2618','Target Ekstensi 2.618','Proyeksi gelombang A–B–C ke rasio 2.618'),
  T('confluence','Filter Confluence S&D/FVG','Tonjolkan target yang bertumpuk zona S&D / FVG'),
 ])}),
 fibFan:Object.freeze({id:'fibFan',label:'Fib Fan',family:'fib',types:Object.freeze(['fibFan']),toggles:Object.freeze([
  T('fan382','Fan 0.382','Garis kipas diagonal rasio 0.382 sebagai S/R dinamis',true),
  T('fan50','Fan 0.5','Garis kipas diagonal rasio 0.5 sebagai S/R dinamis',true),
  T('fan618','Fan 0.618','Garis kipas diagonal rasio 0.618 sebagai S/R dinamis',true),
  T('fanAlert','Alert Breakout Fan','Notifikasi saat candle close menembus garis fan'),
 ])}),
 fibTime:Object.freeze({id:'fibTime',label:'Fib Time Zone',family:'fib',types:Object.freeze(['fibTime','fibTrendTime']),toggles:Object.freeze([
  T('series13','Deret 1–13','Garis vertikal 1, 2, 3, 5, 8, 13 candle dari titik ekstrem',true),
  T('series34','Deret 1–34','Lanjutan deret sampai 21 dan 34 candle'),
  T('reversalHighlight','Highlight Zona Waktu Reversal','Arsiran jendela waktu sekitar deret 5, 8, 13, 21'),
 ])}),
 harmonic:Object.freeze({id:'harmonic',label:'Pola Harmonik XABCD',family:'pattern',types:Object.freeze(['xabcd','cypher','abcd']),
  categories:Object.freeze(['harmonic']),kindToggles:Object.freeze({gartley:'gartley',bat:'bat',butterfly:'butterfly',crab:'crab'}),toggles:Object.freeze([
  T('gartley','Gartley','Struktur XABCD Gartley + kotak PRZ & target',true),
  T('bat','Bat','Struktur XABCD Bat + kotak PRZ & target',true),
  T('butterfly','Butterfly','Struktur XABCD Butterfly + kotak PRZ & target',true),
  T('crab','Crab','Struktur XABCD Crab (D 1.618 XA) + kotak PRZ & target',true),
  T('score','Skor Kualitas & Target','Rating ★ % + garis target proyeksi'),
 ])}),
 chartWedge:Object.freeze({id:'chartWedge',label:'Pola Chart & Wedge',family:'pattern',types:Object.freeze(['chartWedge','headShoulders','trianglePattern']),
  categories:Object.freeze(['classic','compression','candlestick']),
  kindToggles:Object.freeze({classic:'classic',compression:'compression',candlestick:'candlestick'}),toggles:Object.freeze([
  T('classic','Pola Chart Klasik','Double Top/Bottom, Head & Shoulders, Triangle, Flag + neckline & target breakout',true),
  T('compression','Pola Kompresi & Wedge','Rising/Falling Wedge, Pennant, Rectangle Range + panah breakout'),
  T('candlestick','Pola Candlestick','Engulfing, Pin Bar/Hammer, Morning/Evening Star, Inside Bar + panah arah'),
  T('score','Skor Kualitas & Target','Rating ★ % + garis target proyeksi'),
 ])}),
 liquidity:Object.freeze({id:'liquidity',label:'Pola Likuiditas & Quasimodo',family:'pattern',types:Object.freeze(['liquidityPattern','threeDrives']),
  categories:Object.freeze(['liquidity']),
  kindToggles:Object.freeze({quasimodo:'quasimodo',turtleSoup:'turtleSoup',threeDrives:'threeDrives'}),toggles:Object.freeze([
  T('quasimodo','Quasimodo (QML)','Struktur Quasimodo + garis leher & target',true),
  T('turtleSoup','Turtle Soup Sweep','Sapuan wick likuiditas + tanda sweep'),
  T('threeDrives','Three Drives','Struktur Three Drives + garis leher'),
  T('score','Skor Kualitas & Target','Rating ★ % + garis target proyeksi'),
 ])}),
 fvg:Object.freeze({id:'fvg',label:'Zona FVG / Imbalance',family:'pattern',types:Object.freeze(['fvgZone']),
  categories:Object.freeze(['gap']),kindToggles:Object.freeze({fvg:'fvg',inverseFvg:'inverseFvg',openingGap:'openingGap'}),toggles:Object.freeze([
  T('fvg','Fair Value Gap (FVG)','Kotak FVG segar — hilang bila terisi penuh',true),
  T('inverseFvg','Inverse FVG','FVG yang tertembus close, berbalik jadi S/R'),
  T('openingGap','Opening Gap','Gap pembukaan yang belum terisi ke close sebelumnya'),
  T('score','Skor Kualitas & Target','Rating ★ % + garis target proyeksi'),
 ])}),
 trendline:Object.freeze({id:'trendline',label:'Trendline',family:'pattern',types:Object.freeze(['trend']),
  categories:Object.freeze(['trendline']),toggles:Object.freeze([
  T('snap','Snap ≥3 Sentuhan Swing','Garis tren menempel ke ≥3 pantulan swing terbaru',true),
  T('breakoutAlert','Alert Breakout Trendline','Notifikasi saat candle close menembus garis tren'),
  T('score','Skor Kualitas & Target','Rating ★ % pada garis tren'),
 ])}),
 channel:Object.freeze({id:'channel',label:'Parallel Channel',family:'pattern',types:Object.freeze(['channel']),
  categories:Object.freeze(['trendline']),toggles:Object.freeze([
  T('snap','Channel Paralel ≥3 Sentuhan','Channel sejajar dari ≥3 pantulan swing + garis seberang',true),
  T('breakoutAlert','Alert Breakout Channel','Notifikasi saat candle close menembus batas channel'),
  T('score','Skor Kualitas & Target','Rating ★ % pada channel'),
 ])}),
});

const TYPE_TO_SCOPE=new Map();
for(const scope of Object.values(AUTO_TOOL_SCOPES))for(const t of scope.types)TYPE_TO_SCOPE.set(t,scope.id);
export const scopeIdForType=type=>TYPE_TO_SCOPE.get(type)||null;
export const scopeForType=type=>AUTO_TOOL_SCOPES[scopeIdForType(type)]||null;
export const isPatternScope=scopeId=>AUTO_TOOL_SCOPES[scopeId]?.family==='pattern';
export const isFibScope=scopeId=>AUTO_TOOL_SCOPES[scopeId]?.family==='fib';

// Clean defaults per scope: core toggles only.
export function defaultToolToggles(scopeId){
 const scope=AUTO_TOOL_SCOPES[scopeId];if(!scope)return {};
 return Object.fromEntries(scope.toggles.map(t=>[t.id,t.core===true]));
}
export function defaultToolsSettings(){
 return Object.fromEntries(Object.keys(AUTO_TOOL_SCOPES).map(id=>[id,defaultToolToggles(id)]));
}
export function normalizeToolsSettings(raw){
 const out=defaultToolsSettings();
 if(raw&&typeof raw==='object')for(const scope of Object.values(AUTO_TOOL_SCOPES)){
  const src=raw[scope.id];
  if(src&&typeof src==='object')for(const t of scope.toggles)if(typeof src[t.id]==='boolean')out[scope.id][t.id]=src[t.id];
 }
 return out;
}
// Does a pattern event belong to this scope's enabled toggles? Kind-prefix toggles
// (harmonic/liquidity/gap) match event.kind; category toggles (chartWedge) match
// event.category. Trendline/channel share the trendline category (line filtering is
// done by the caller: trendline = main line only, channel = both lines).
export function eventInScope(ev,scopeId,toggles){
 const scope=AUTO_TOOL_SCOPES[scopeId];
 if(!ev||!scope||scope.family!=='pattern')return false;
 if(!scope.categories.includes(ev.category))return false;
 const tg=toggles||defaultToolToggles(scopeId);
 if(scopeId==='trendline'||scopeId==='channel')return tg.snap===true;
 for(const [toggleId,prefix] of Object.entries(scope.kindToggles||{})){
  if(tg[toggleId]!==true)continue;
  if(ev.category===prefix||ev.kind===prefix||ev.kind.startsWith(prefix))return true;
 }
 return false;
}
// detectPatterns category switches needed to serve a set of active scopes+toggles.
export function categoriesForScopes(activeScopes,tools){
 const cats={candlestick:false,classic:false,harmonic:false,liquidity:false,gap:false,compression:false,trendline:false,score:false};
 for(const scopeId of activeScopes||[]){
  const scope=AUTO_TOOL_SCOPES[scopeId];if(!scope||scope.family!=='pattern')continue;
  const tg=(tools||{})[scopeId]||defaultToolToggles(scopeId);
  for(const cat of scope.categories){
   // Category needed only when at least one of its toggles is on.
   const needed=Object.entries(scope.kindToggles||{}).some(([tid,prefix])=>tg[tid]===true&&(prefix===cat||scope.categories.length===1))
    ||((scopeId==='trendline'||scopeId==='channel')&&tg.snap===true);
   if(needed)cats[cat]=true;
  }
 }
 return cats;
}
