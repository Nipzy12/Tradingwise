// Auto Detect submenu (2026-12-14, per-tool refactor): lives inside the floating
// drawing toolbar ••• menu as "✨ Auto Detect [Smart] >" — no standalone entry.
// Master ON/OFF is PER DRAWING (drawing.autoDetect); Sensitivitas/Gaya Visual/
// Riwayat Struktur (+ pattern direction/close-lock) are shared prefs; function
// toggles are SCOPED to the selected drawing's tool (auto-tool-scopes.js) — a Fib
// Retracement never shows Fan/Time Zone/3-point toggles, etc. Drawing types with
// no scope (Elliott, Gann, other fibs) keep snap/track + shared controls only.
import {ALERT_LEVELS} from './auto-fibo.js';
import {SENSITIVITIES} from './swing-pivots.js';
import {scopeForType,defaultToolToggles} from './auto-tool-scopes.js';
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

const seg=(name,options,value)=>'<div class="af-seg" role="group" aria-label="'+esc(name)+'">'+options.map(o=>'<button type="button" class="af-seg-btn'+(String(o.value)===String(value)?' active':'')+'" data-af-seg="'+esc(name)+'" data-af-value="'+esc(o.value)+'" aria-pressed="'+(String(o.value)===String(value))+'">'+esc(o.label)+'</button>').join('')+'</div>';
const toggleRow=(key,label,desc,on)=>'<label class="af-row"><span class="af-row-info"><span class="af-row-name">'+esc(label)+'</span>'+(desc?'<span class="af-row-desc">'+esc(desc)+'</span>':'')+'</span><input type="checkbox" class="pill-switch" data-af-toggle="'+esc(key)+'"'+(on?' checked':'')+'></label>';
const field=(label,control,hint)=>'<div class="af-field"><span class="af-field-label">'+esc(label)+'</span>'+control+(hint?'<small class="af-hint">'+esc(hint)+'</small>':'')+'</div>';

// ctx: {type, on, settings, htfNote} — on = this drawing's master state.
export function autoDetectSubmenuHtml({type,on,settings:s,htfNote=''}={}){
 const scope=scopeForType(type);
 const tg=scope?{...defaultToolToggles(scope.id),...(s.tools?.[scope.id]||{})}:{};
 const pat=s.pattern||{direction:'all',closeLock:true};
 let section='';
 if(scope){
  section='<section class="af-section"><h4 class="af-head">'+esc(scope.label)+'</h4>'
   +(scope.family==='pattern'
     ?field('Filter Arah',seg('pattern.direction',[{value:'all',label:'Semua'},{value:'bullish',label:'Bullish'},{value:'bearish',label:'Bearish'}],pat.direction))
      +toggleRow('pattern:closeLock','Kunci Close Candle','Anti-repaint: pola dikunci setelah candle close. Mati = candle berjalan ikut dihitung, pola bisa berkedip/berubah.',pat.closeLock!==false)
     :'')
   +scope.toggles.map(x=>toggleRow('tool:'+scope.id+':'+x.id,x.label,x.desc,!!tg[x.id])).join('')
   +(scope.id==='fibRetracement'&&tg.alert?field('Level alert',seg('alertLevel',ALERT_LEVELS.map(v=>({value:v,label:String(v)})),s.alertLevel)):'')
   +(scope.id==='fibRetracement'&&tg.htf&&htfNote?'<p class="af-note">'+esc(htfNote)+'</p>':'')
   +'</section>';
 }else{
  section='<section class="af-section"><p class="af-note">Alat ini hanya snap &amp; mengikuti Swing High/Low. Fungsi khusus tersedia di tool Fib Retracement, Trend-Based Fib Extension, Fib Fan, Fib Time Zone, Pola Harmonik XABCD, Pola Chart &amp; Wedge, Pola Likuiditas &amp; Quasimodo, Zona FVG / Imbalance, Trendline, dan Parallel Channel.</p></section>';
 }
 return '<div class="af-panel af-submenu" data-af-submenu'+(scope?' data-af-scope="'+esc(scope.id)+'"':'')+'>'
 +'<section class="af-section">'
 +'<label class="af-row af-master"><span class="af-row-info"><span class="af-row-name">Auto Detect '+(on?'<span class="mdp-badge on">Smart</span>':'')+'</span><span class="af-row-desc">'+(on?'Menempel &amp; mengikuti Swing High/Low terbaru':'Snap ke Swing High/Low &amp; ikuti candle baru')+'</span></span><input type="checkbox" class="pill-switch" data-af-master'+(on?' checked':'')+' aria-label="Auto Detect untuk drawing ini"></label>'
 +field('Sensitivitas Pivot',seg('sensitivity',Object.values(SENSITIVITIES).map(x=>({value:x.id,label:x.label})),s.sensitivity),'Ketat M1–M15 · Normal H1 · Lebar H4–D1')
 +field('Gaya Visual',seg('preset',[{value:'ringkas',label:'Ringkas'},{value:'lengkap',label:'Lengkap'},{value:'zona',label:'Zona Blok'}],s.preset))
 +field('Riwayat Struktur',seg('history',[{value:1,label:'1 Aktif Terbaru'},{value:2,label:'+1 Sebelumnya'},{value:3,label:'+2 Sebelumnya'}],s.history),'2–3 struktur sebelumnya tampil lebih redup')
 +'</section>'
 +section
 +'<p class="af-note">Geser titik anchor manual = Auto Detect mati untuk drawing ini.</p>'
 +'</div>';
}
