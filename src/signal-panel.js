// Shared Signal panel UI (master switch, Mode Confluence, Rasio uji RR, method toggles,
// Win Rate, Riwayat Sinyal + filter timeframe favorit).
// Used by BOTH the mobile Pusat analisa Signal sub-page and the desktop right-sidebar Signal drawer,
// so there is one rendering/state path: every control writes through the same `signals` facade
// (settings + seeding + overlay auto-draw live in app.js). Only the surrounding chrome differs.
import {formatWinRate} from './signal-engine.js';
import {shortLabel} from './timeframes.js';
const esc=x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const rowsByRoot=new WeakMap();

export const signalMasterOn=settings=>settings?.master!==false;
// Pil filter Riwayat: 'Semua' + timeframe favorit pengguna (bintang/pin dari menu timeframe).
// Filter tersimpan yang sudah tidak difavoritkan tetap ditampilkan sebagai pil terakhir agar
// state-nya terlihat dan bisa dibersihkan, bukan menyaring diam-diam.
export function historyTfPills(favorites,selected='all'){
 const pills=['all'];
 for(const tf of Array.isArray(favorites)?favorites:[])if(typeof tf==='string'&&tf&&!pills.includes(tf))pills.push(tf);
 if(selected&&selected!=='all'&&!pills.includes(selected))pills.push(selected);
 return pills;
}
// Baris lama tanpa tf hanya tampil di 'Semua'.
export function filterHistoryRows(rows,tf){
 const list=Array.isArray(rows)?rows:[];
 if(!tf||tf==='all')return list;
 return list.filter(r=>r.tf===tf);
}
const tfPillLabel=tf=>tf==='all'?'Semua':shortLabel(tf);
function tfPillsHtml(signals,selected){
 const favs=signals.favoriteTimeframes?.()||[];
 return historyTfPills(favs,selected).map(tf=>'<button type="button" class="sig-tf-pill'+(tf===selected?' active':'')+'" data-sig-tf-filter="'+esc(tf)+'" aria-pressed="'+(tf===selected)+'">'+esc(tfPillLabel(tf))+'</button>').join('');
}

// idPrefix keeps element ids unique when the mobile sheet and the desktop drawer coexist in the DOM
// ('' = legacy mobile ids sigConfluence/sigRr/sigWrBadges/sigHistory, 'desk' = deskSig*).
export function signalPaneHtml({signals,candleCount=0,idPrefix=''}){
 const s=signals.settings(),p=idPrefix,on=signalMasterOn(s),filter=s.historyTf||'all';
 return '<div class="sig-panel-head"><strong>Signal</strong><label class="sig-master"><span class="sig-master-state" data-sig-master-state>'+(on?'ON':'OFF')+'</span><input type="checkbox" class="pill-switch" data-sig-master aria-label="Master switch Signal"'+(on?' checked':'')+'></label></div>'
  +'<div class="sig-controls'+(on?'':' sig-controls-off')+'" data-sig-controls'+(on?'':' aria-disabled="true"')+'>'
  +'<div class="sig-select-row"><label>Mode Confluence<select id="'+p+'sigConfluence" data-sig-confluence><option value="any"'+(s.confluence==='any'?' selected':'')+'>Satu metode cukup</option><option value="all"'+(s.confluence==='all'?' selected':'')+'>Minimal 2 metode searah</option></select></label><label>Rasio uji RR<select id="'+p+'sigRr" data-sig-rr><option value="1:1.5"'+(s.rr==='1:1.5'?' selected':'')+'>1 : 1.5</option><option value="1:2"'+(s.rr==='1:2'?' selected':'')+'>1 : 2</option><option value="1:3"'+(s.rr==='1:3'?' selected':'')+'>1 : 3</option></select></label></div>'
  +Object.values(signals.methods).map(m=>'<label class="sig-method"><input type="checkbox" class="pill-switch" data-sig-method="'+esc(m.id)+'"'+(s.methods[m.id]!==false?' checked':'')+'><span class="sig-method-info"><span class="sig-method-name">'+esc(m.label)+'</span><span class="sig-method-desc">'+esc(m.desc)+'</span></span></label>').join('')
  +'<div class="hub-heading">Win Rate (micro-backtest, '+esc(String(candleCount))+' candle)</div><div id="'+p+'sigWrBadges" data-sig-wr><p class="hub-empty">Menghitung WR dari candle historis…</p></div>'
  +'</div>'
  +'<div class="sig-history-head"><span class="hub-heading sig-history-title">Riwayat Sinyal</span><div class="sig-tf-pills" data-sig-tf-pills role="group" aria-label="Filter timeframe riwayat sinyal">'+tfPillsHtml(signals,filter)+'</div></div>'
  +'<div id="'+p+'sigHistory" data-sig-history><p class="hub-empty">Memuat riwayat…</p></div>';
}

// Sinkronkan header (master switch + redup kontrol) dan pil filter dari settings terbaru,
// supaya pane yang tidak di-render ulang (mobile refresh) tetap akurat.
function syncPaneChrome(root,signals){
 const s=signals.settings(),on=signalMasterOn(s);
 const sw=root.querySelector('[data-sig-master]');if(sw)sw.checked=on;
 const state=root.querySelector('[data-sig-master-state]');if(state)state.textContent=on?'ON':'OFF';
 const controls=root.querySelector('[data-sig-controls]');
 if(controls){controls.classList.toggle('sig-controls-off',!on);if(on)controls.removeAttribute('aria-disabled');else controls.setAttribute('aria-disabled','true')}
 const pills=root.querySelector('[data-sig-tf-pills]');
 if(pills)pills.innerHTML=tfPillsHtml(signals,s.historyTf||'all');
}

// Refresh Win Rate badges + Riwayat list inside `root` (the element containing signalPaneHtml output).
export async function refreshSignalPane(root,{signals,marketInfo,formatPrice,candleCount=0}){
 if(!root||!signals)return;
 syncPaneChrome(root,signals);
 const wrEl=root.querySelector('[data-sig-wr]');
 if(wrEl){wrEl.innerHTML='<p class="hub-empty">Menghitung WR dari candle historis…</p>';
  const rows=await Promise.all(Object.values(signals.methods).map(async m=>{const b=await signals.backtest(m.id);return {m,b}}));
  if(!wrEl.isConnected)return;
  wrEl.innerHTML=rows.map(({m,b})=>'<div class="sig-method"><div class="sig-method-info"><div class="sig-method-name">'+esc(m.label)+'</div><div class="sig-method-desc">'+esc(m.desc)+'</div></div><span class="sig-wr-badge'+(b.total&&b.total<10?' low':'')+'">'+esc(formatWinRate(b))+'</span></div>').join('')}
 const histEl=root.querySelector('[data-sig-history]');
 if(histEl){
  const rows=await signals.history();
  if(!histEl.isConnected)return;
  const sigRows=rows.filter(r=>r.engine==='signal');
  rowsByRoot.set(root,sigRows);
  const filter=signals.settings().historyTf||'all';
  const shown=filterHistoryRows(sigRows,filter);
  const statusText=st=>!st||st==='open'?'Aktif':st;
  const onChart=signals.overlaySignalId?.();
  const pinnedId=signals.snapshotSignalId?.();
  if(shown.length){
   histEl.innerHTML=shown.slice(0,20).map(r=>'<div class="sig-history-row'+(onChart===r.id?' on-chart':'')+(pinnedId===r.id?' pinned':'')+'" data-sig-focus="'+esc(r.id)+'" role="button" tabindex="0" aria-label="Fokus chart ke sinyal ini"><div class="sig-row-top"><strong>'+esc(marketInfo(r.symbol).symbol||r.symbol)+' · '+(r.side>0?'LONG':'SHORT')+'</strong><span class="sig-status sig-status-'+esc(statusText(r.status).replace(/\s+/g,'-').toLowerCase())+'">'+esc(statusText(r.status))+'</span></div><div class="sig-row-sub">'+esc(signals.methods[r.method]?.label||r.method)+(r.reason?.pattern?' · '+esc(r.reason.pattern):'')+' · '+esc(r.tf?shortLabel(r.tf):'')+' · Entry '+(Number.isFinite(r.entry)?esc(formatPrice?formatPrice(r.entry,r.symbol):String(r.entry)):'–')+(r.time?' · '+esc(new Date(r.time*1000).toLocaleString('id-ID',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})):'')+(r.backtest?' · '+esc(formatWinRate(r.backtest)):'')+(pinnedId===r.id?' · disematkan di chart':onChart===r.id?' · di chart':'')+'</div></div>').join('');
  }else if(filter!=='all'&&sigRows.length){
   histEl.innerHTML='<p class="hub-empty">Belum ada sinyal pada timeframe '+esc(tfPillLabel(filter))+'. Pilih pil Semua untuk melihat seluruh riwayat.</p>';
  }else{
   histEl.innerHTML='<p class="hub-empty">'+(!signalMasterOn(signals.settings())?'Signal nonaktif sementara — nyalakan master switch untuk memindai sinyal.':Object.values(signals.settings().methods).some(Boolean)?'Belum ada sinyal di '+esc(String(Math.min(100,candleCount)))+' candle terakhir.':'Aktifkan metode untuk memindai sinyal.')+'</p>';
  }
 }
}

// Delegated change/click handling for one pane root. Returns true when the event was a Signal control.
// onFocus(row): Riwayat card tap (chart jumps to the signal and pins it on the overlay).
export function handleSignalPaneEvent(root,e,{signals,onFocus,refresh}){
 if(e.type==='change'){
  const master=e.target.closest?.('[data-sig-master]');
  if(master){if(signals.setMaster)signals.setMaster(master.checked);else signals.updateSettings({master:master.checked});refresh?.();return true}
  const method=e.target.closest?.('[data-sig-method]');
  if(method){signals.updateSettings({methods:{...signals.settings().methods,[method.dataset.sigMethod]:method.checked}});refresh?.();return true}
  if(e.target.matches?.('[data-sig-confluence]')){signals.updateSettings({confluence:e.target.value});refresh?.();return true}
  if(e.target.matches?.('[data-sig-rr]')){signals.updateSettings({rr:e.target.value});refresh?.();return true}
  return false;
 }
 if(e.type==='click'){
  const pill=e.target.closest?.('[data-sig-tf-filter]');
  if(pill){const tf=pill.dataset.sigTfFilter;if(signals.setHistoryTf)signals.setHistoryTf(tf);else signals.updateSettings({historyTf:tf});refresh?.();return true}
  const sigRow=e.target.closest?.('[data-sig-focus]');
  if(sigRow){const row=(rowsByRoot.get(root)||[]).find(x=>x.id===sigRow.dataset.sigFocus);if(row)onFocus?.(row);return true}
 }
 return false;
}
export function signalPaneRows(root){return rowsByRoot.get(root)||[]}
