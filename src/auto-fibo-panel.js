// Auto Detect submenu (2026-12-14, rework): lives inside the floating drawing toolbar
// ••• menu as "✨ Auto Detect [Smart] >" — no standalone toolbar/catalog entry point.
// Master ON/OFF is PER DRAWING (drawing.autoDetect, persisted with the drawing); the visual
// controls + function toggles below are the shared global prefs (auto-fibo.js settings store).
// Fibonacci drawing -> the 10 Auto-Fibo toggles. Pattern drawing -> direction filter,
// close-lock (anti-repaint) + 8 pattern categories (Stage 2).
import {FIBO_FEATURES,ALERT_LEVELS} from './auto-fibo.js';
import {SENSITIVITIES,AUTO_FIB_TYPES} from './swing-pivots.js';
import {PATTERN_CATEGORIES,normalizePatternSettings} from './auto-pattern.js';
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

const seg=(name,options,value)=>'<div class="af-seg" role="group" aria-label="'+esc(name)+'">'+options.map(o=>'<button type="button" class="af-seg-btn'+(String(o.value)===String(value)?' active':'')+'" data-af-seg="'+esc(name)+'" data-af-value="'+esc(o.value)+'" aria-pressed="'+(String(o.value)===String(value))+'">'+esc(o.label)+'</button>').join('')+'</div>';
const toggleRow=(key,label,desc,on)=>'<label class="af-row"><span class="af-row-info"><span class="af-row-name">'+esc(label)+'</span>'+(desc?'<span class="af-row-desc">'+esc(desc)+'</span>':'')+'</span><input type="checkbox" class="pill-switch" data-af-toggle="'+esc(key)+'"'+(on?' checked':'')+'></label>';
const field=(label,control,hint)=>'<div class="af-field"><span class="af-field-label">'+esc(label)+'</span>'+control+(hint?'<small class="af-hint">'+esc(hint)+'</small>':'')+'</div>';

// ctx: {type, on, settings, htfNote} — on = this drawing's master state.
export function autoDetectSubmenuHtml({type,on,settings:s,htfNote=''}={}){
 const fib=AUTO_FIB_TYPES.includes(type),f=s.features;
 return '<div class="af-panel af-submenu" data-af-submenu>'
 +'<section class="af-section">'
 +'<label class="af-row af-master"><span class="af-row-info"><span class="af-row-name">Auto Detect '+(on?'<span class="mdp-badge on">Smart</span>':'')+'</span><span class="af-row-desc">'+(on?'Menempel &amp; mengikuti Swing High/Low terbaru':'Snap ke Swing High/Low &amp; ikuti candle baru')+'</span></span><input type="checkbox" class="pill-switch" data-af-master'+(on?' checked':'')+' aria-label="Auto Detect untuk drawing ini"></label>'
 +field('Sensitivitas Pivot',seg('sensitivity',Object.values(SENSITIVITIES).map(x=>({value:x.id,label:x.label})),s.sensitivity),'Ketat M1–M15 · Normal H1 · Lebar H4–D1')
 +field('Gaya Visual',seg('preset',[{value:'ringkas',label:'Ringkas'},{value:'lengkap',label:'Lengkap'},{value:'zona',label:'Zona Blok'}],s.preset))
 +field('Riwayat Struktur',seg('history',[{value:1,label:'1 Aktif Terbaru'},{value:2,label:'+1 Sebelumnya'},{value:3,label:'+2 Sebelumnya'}],s.history),'2–3 struktur sebelumnya tampil lebih redup')
 +'</section>'
 +(fib
  ?'<section class="af-section"><h4 class="af-head">Fungsi Auto-Fibo</h4>'
   +FIBO_FEATURES.map(x=>toggleRow('feature:'+x.id,x.label,x.desc,!!f[x.id])).join('')
   +(f.alert?field('Level alert',seg('alertLevel',ALERT_LEVELS.map(v=>({value:v,label:String(v)})),s.alertLevel)):'')
   +(f.htf&&htfNote?'<p class="af-note">'+esc(htfNote)+'</p>':'')
   +'</section>'
  :(()=>{const pat=normalizePatternSettings(s.pattern);return '<section class="af-section"><h4 class="af-head">Auto-Pattern</h4>'
   +field('Filter Arah Pola',seg('pattern.direction',[{value:'all',label:'Semua Pola'},{value:'bullish',label:'Khusus Bullish'},{value:'bearish',label:'Khusus Bearish'}],pat.direction))
   +toggleRow('pattern:closeLock','Kunci Konfirmasi Close Candle','Anti-repaint: pola dikunci setelah candle close. Mati = candle berjalan ikut dihitung, pola bisa berkedip/berubah.',pat.closeLock)
   +PATTERN_CATEGORIES.map(x=>toggleRow('pattern:cat:'+x.id,x.label,x.desc,!!pat.categories[x.id])).join('')
   +'</section>'})())
 +'<p class="af-note">Geser titik anchor manual = Auto Detect mati untuk drawing ini.</p>'
 +'</div>';
}
