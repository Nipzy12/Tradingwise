// Shared Signal panel UI (Mode Confluence, Rasio uji RR, method toggles, Win Rate, Riwayat Sinyal).
// Used by BOTH the mobile Pusat analisa Signal sub-page and the desktop right-sidebar Signal drawer,
// so there is one rendering/state path: every control writes through the same `signals` facade
// (settings + seeding + overlay auto-draw live in app.js). Only the surrounding chrome differs.
import {formatWinRate} from './signal-engine.js';
const esc=x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const rowsByRoot=new WeakMap();

// idPrefix keeps element ids unique when the mobile sheet and the desktop drawer coexist in the DOM
// ('' = legacy mobile ids sigConfluence/sigRr/sigWrBadges/sigHistory, 'desk' = deskSig*).
export function signalPaneHtml({signals,candleCount=0,idPrefix=''}){
 const s=signals.settings(),p=idPrefix;
 return '<div class="sig-select-row"><label>Mode Confluence<select id="'+p+'sigConfluence" data-sig-confluence><option value="any"'+(s.confluence==='any'?' selected':'')+'>Satu metode cukup</option><option value="all"'+(s.confluence==='all'?' selected':'')+'>Minimal 2 metode searah</option></select></label><label>Rasio uji RR<select id="'+p+'sigRr" data-sig-rr><option value="1:1.5"'+(s.rr==='1:1.5'?' selected':'')+'>1 : 1.5</option><option value="1:2"'+(s.rr==='1:2'?' selected':'')+'>1 : 2</option><option value="1:3"'+(s.rr==='1:3'?' selected':'')+'>1 : 3</option></select></label></div>'
  +Object.values(signals.methods).map(m=>'<label class="sig-method"><input type="checkbox" class="pill-switch" data-sig-method="'+esc(m.id)+'"'+(s.methods[m.id]!==false?' checked':'')+'><span class="sig-method-info"><span class="sig-method-name">'+esc(m.label)+'</span><span class="sig-method-desc">'+esc(m.desc)+'</span></span></label>').join('')
  +'<div class="hub-heading">Win Rate (micro-backtest, '+esc(String(candleCount))+' candle)</div><div id="'+p+'sigWrBadges" data-sig-wr><p class="hub-empty">Menghitung WR dari candle historis…</p></div>'
  +'<div class="hub-heading">Riwayat Sinyal</div><div id="'+p+'sigHistory" data-sig-history><p class="hub-empty">Memuat riwayat…</p></div>';
}

// Refresh Win Rate badges + Riwayat list inside `root` (the element containing signalPaneHtml output).
export async function refreshSignalPane(root,{signals,marketInfo,formatPrice,candleCount=0}){
 if(!root||!signals)return;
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
  const statusText=st=>!st||st==='open'?'Aktif':st;
  const onChart=signals.overlaySignalId?.();
  histEl.innerHTML=sigRows.length?sigRows.slice(0,20).map(r=>{const open=signals.snapshotSignalId()===r.id;return '<div class="sig-history-row'+(onChart===r.id?' on-chart':'')+'" data-sig-focus="'+esc(r.id)+'" role="button" tabindex="0" aria-label="Fokus chart ke sinyal ini"><div class="sig-row-top"><strong>'+esc(marketInfo(r.symbol).symbol||r.symbol)+' · '+(r.side>0?'LONG':'SHORT')+'</strong><span class="sig-status sig-status-'+esc(statusText(r.status).replace(/\s+/g,'-').toLowerCase())+'">'+esc(statusText(r.status))+'</span></div><div class="sig-row-sub">'+esc(signals.methods[r.method]?.label||r.method)+(r.reason?.pattern?' · '+esc(r.reason.pattern):'')+' · '+esc(r.tf||'')+' · Entry '+(Number.isFinite(r.entry)?esc(formatPrice?formatPrice(r.entry,r.symbol):String(r.entry)):'–')+(r.time?' · '+esc(new Date(r.time*1000).toLocaleString('id-ID',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})):'')+(r.backtest?' · '+esc(formatWinRate(r.backtest)):'')+(onChart===r.id?' · di chart':'')+'</div><label class="pill-row"><input type="checkbox" class="pill-switch" data-sig-snapshot="'+esc(r.id)+'"'+(open?' checked':'')+'> Tampilkan Snapshot'+(open?' (disematkan)':'')+'</label></div>'}).join(''):'<p class="hub-empty">'+(Object.values(signals.settings().methods).some(Boolean)?'Belum ada sinyal di '+esc(String(Math.min(100,candleCount)))+' candle terakhir.':'Aktifkan metode untuk memindai sinyal.')+'</p>';
 }
}

// Delegated change/click handling for one pane root. Returns true when the event was a Signal control.
// onFocus(row): Riwayat row tap. onSnapshot(row,checked): Snapshot toggle.
export function handleSignalPaneEvent(root,e,{signals,onFocus,onSnapshot,refresh}){
 if(e.type==='change'){
  const method=e.target.closest?.('[data-sig-method]');
  if(method){signals.updateSettings({methods:{...signals.settings().methods,[method.dataset.sigMethod]:method.checked}});refresh?.();return true}
  if(e.target.matches?.('[data-sig-confluence]')){signals.updateSettings({confluence:e.target.value});refresh?.();return true}
  if(e.target.matches?.('[data-sig-rr]')){signals.updateSettings({rr:e.target.value});refresh?.();return true}
  const snap=e.target.closest?.('[data-sig-snapshot]');
  if(snap){const row=(rowsByRoot.get(root)||[]).find(x=>x.id===snap.dataset.sigSnapshot);onSnapshot?.(row,snap.checked);return true}
  return false;
 }
 if(e.type==='click'){
  const sigRow=e.target.closest?.('[data-sig-focus]');
  if(sigRow&&!e.target.closest('.pill-row')){const row=(rowsByRoot.get(root)||[]).find(x=>x.id===sigRow.dataset.sigFocus);if(row)onFocus?.(row);return true}
 }
 return false;
}
export function signalPaneRows(root){return rowsByRoot.get(root)||[]}
