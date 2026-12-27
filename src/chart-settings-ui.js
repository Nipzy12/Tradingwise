// Chart Settings modal: 7 categories, live preview, Batal (revert) / Ok (persist) and ••• reset / save-as-default.
// All values live in one normalized object (chart-settings-model.js); the caller previews / commits it.
import {normalizeChartSettings,defaultChartSettings,TIMEZONES,PRECISIONS,DATE_FORMATS,LINE_STYLES,SCALE_MODES,PLACEMENTS,themeDefaults,sessionFor,resolveTimezone,offsetLabel} from './chart-settings-model.js';
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const clone=v=>JSON.parse(JSON.stringify(v));
// Own line icons (24×24, currentColor).
const ICONS={
 symbol:'<path d="M7 4v3M7 17v3M17 3v4M17 15v5" /><rect x="5" y="7" width="4" height="10" rx="1"/><rect x="15" y="7" width="4" height="8" rx="1"/>',
 statusLine:'<path d="M4 6h16M4 12h10M4 18h6"/><circle cx="18" cy="16" r="2.5"/>',
 scales:'<path d="M18 3v18M18 6h-3M18 10h-2M18 14h-3M18 18h-2"/><path d="M3 18l4-5 3 2 5-7"/>',
 canvas:'<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M3 9h18M9 4v14" opacity=".55"/><path d="M8 21h8"/>',
 trading:'<path d="M4 17l5-5 3 3 7-7"/><path d="M15 8h4v4"/><path d="M4 21h16"/>',
 alerts:'<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
 events:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/><path d="M8 14h3M13 14h3M8 17h3"/>'
};
export const CATEGORIES=[['symbol','Simbol'],['statusLine','Baris status'],['scales','Skala dan garis'],['canvas','Canvas'],['trading','Trading'],['alerts','Peringatan'],['events','Peristiwa']];
const icon=k=>'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICONS[k]+'</svg>';
const dots='<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';

export function mountChartSettingsModal({openModal,closeModal,getSettings,getUserDefault,saveUserDefault,preview,commit,getTheme=()=>'dark',getSymbol=()=>'',toast=()=>{}}){
 let draft=null,original=null,section='symbol',committed=false,root=null,observer=null;
 const get=path=>{const [a,b]=path.split('.');return draft[a][b]};
 const set=(path,v)=>{const [a,b]=path.split('.');draft[a][b]=v;draft=normalizeChartSettings(draft)};
 const theme=()=>themeDefaults(getTheme());
 // ---------- control builders
 const check=(path,label,{disabled='',extra=''}={})=>'<div class="cs-row'+(disabled?' cs-disabled':'')+'"'+(disabled?' title="'+esc(disabled)+'"':'')+'><label class="cs-check"><input type="checkbox" data-cs="'+path+'"'+(get(path)?' checked':'')+(disabled?' disabled':'')+'><span>'+esc(label)+'</span></label>'+(extra?'<div class="cs-inline">'+extra+'</div>':'')+(disabled?'<small class="cs-reason">'+esc(disabled)+'</small>':'')+'</div>';
 const select=(path,opts,{disabled=[],label='',aria=''}={})=>'<select data-cs="'+path+'" aria-label="'+esc(aria||label)+'">'+opts.map(([v,t])=>'<option value="'+esc(v)+'"'+(String(get(path))===String(v)?' selected':'')+(disabled.includes(v)?' disabled':'')+'>'+esc(t)+'</option>').join('')+'</select>';
 const color=(path,themeKey,aria,fallback='#2962ff')=>{const v=get(path)||(themeKey?theme()[themeKey]:fallback);return '<span class="cs-color"><input type="color" data-cs="'+path+'" value="'+esc(v)+'" aria-label="'+esc(aria||path)+'">'+(themeKey&&get(path)?'<button type="button" class="cs-theme-reset" data-cs-null="'+path+'" title="Ikuti tema">↺</button>':'')+'</span>'};
 const number=(path,min,max,suffix,aria)=>'<span class="cs-num"><input type="number" inputmode="numeric" data-cs="'+path+'" min="'+min+'" max="'+max+'" value="'+get(path)+'" aria-label="'+esc(aria)+'">'+(suffix?'<i>'+esc(suffix)+'</i>':'')+'</span>';
 const row=(label,control,{note=''}={})=>'<div class="cs-row"><span class="cs-label">'+esc(label)+'</span><div class="cs-inline">'+control+'</div>'+(note?'<small class="cs-reason">'+esc(note)+'</small>':'')+'</div>';
 const head=t=>'<h5 class="cs-head">'+esc(t)+'</h5>';
 const pair=(a,b,label)=>color(a,null,label+' naik')+color(b,null,label+' turun');
 // ---------- sections
 function panel(){
  const d=draft,sym=getSymbol(),sess=sessionFor(sym),now=Date.now()/1000;
  switch(section){
   case 'symbol':return head('Batang lilin')+
    check('symbol.body','Badan',{extra:pair('symbol.bodyUp','symbol.bodyDown','Badan')})+
    check('symbol.borders','Batas-batas',{extra:pair('symbol.borderUp','symbol.borderDown','Batas')})+
    check('symbol.wick','Sumbu',{extra:pair('symbol.wickUp','symbol.wickDown','Sumbu')})+
    '<p class="cs-note">Warna berlaku untuk Candle, Hollow, Heikin Ashi dan jenis berbasis candle. Bar/Line memakai warna Badan.</p>'+
    head('Sesi')+row('Sesi',select('symbol.session',[['eth','Jam perdagangan elektronik'],['rth','Jam perdagangan reguler']],{label:'Sesi'})+color('symbol.ethBg',null,'Warna latar jam elektronik'),
     {note:sess?sess.label+'. Elektronik: jam di luar sesi diberi latar. Reguler: jam di luar sesi diredupkan.':'Simbol ini diperdagangkan 24 jam (kripto / forex / logam), jadi tidak ada pemisahan sesi. Berlaku untuk indeks (US500, US30, NAS100, DE40, UK100, JP225, HK50 …).'})+
    head('Modifikasi data')+row('Presisi',select('symbol.precision',PRECISIONS,{label:'Presisi'}),{note:'Desimal harga di skala, crosshair, legenda dan garis harga.'})+
    row('Zona waktu',select('symbol.timezone',TIMEZONES.map(([v,t])=>[v,v==='browser'?t+' ('+resolveTimezone('browser')+')':t+(v==='UTC'?'':' · '+offsetLabel(now,v))]),{label:'Zona waktu'}),{note:'Label sumbu waktu, crosshair, jam chart dan waktu berita.'});
   case 'statusLine':return head('Simbol')+
    check('statusLine.show','Tampilkan baris status')+
    check('statusLine.logo','Logo')+
    check('statusLine.title','Judul',{extra:select('statusLine.titleMode',[['symbol','Simbol'],['description','Deskripsi']],{label:'Judul'})})+
    check('statusLine.marketStatus','Status pasar buka/tutup')+
    check('statusLine.ohlc','Nilai OHLC')+check('statusLine.barChange','Perubahan nilai batang')+check('statusLine.volume','Volume')+check('statusLine.dayChange','Perubahan nilai hari terakhir')+
    head('Indikator')+check('statusLine.indTitle','Judul')+check('statusLine.indInputs','Input')+check('statusLine.indValues','Nilai')+
    check('statusLine.bg','Latar belakang',{extra:'<input type="range" min="0" max="100" data-cs="statusLine.bgOpacity" value="'+d.statusLine.bgOpacity+'" aria-label="Opasitas latar"><i class="cs-val">'+d.statusLine.bgOpacity+'%</i>'});
   case 'scales':return head('Skala harga')+
    row('Mata uang dan unit',select('scales.currencyUnit',[['always','Selalu terlihat'],['hidden','Tersembunyi']],{label:'Mata uang dan unit'}),{note:'Label mata uang kuotasi di samping skala (hanya tampilan, tidak mengonversi harga).'})+
    row('Mode skala',select('scales.scaleMode',SCALE_MODES,{label:'Mode skala'}))+
    check('scales.lockRatio','Kunci rasio harga ke batang')+
    row('Penempatan skala',select('scales.placement',PLACEMENTS,{disabled:['left'],label:'Penempatan skala'}),{note:'Kiri belum tersedia: gambar, SMC dan badge berita diposisikan dari tepi kiri chart.'})+
    head('Label harga & garis')+
    check('scales.noOverlap','Tidak ada label yang tumpang tindih')+
    check('scales.plusButton','Tombol tanda plus (tambah peringatan)')+
    check('scales.countdown','Hitungan mundur penutupan batang')+
    check('scales.symbolLine','Simbol (label & garis harga terakhir)',{extra:color('scales.symbolLineColor',null,'Warna garis harga',d.symbol.bodyUp)+(d.scales.symbolLineColor?'<button type="button" class="cs-theme-reset" data-cs-null="scales.symbolLineColor" title="Ikuti warna candle">↺</button>':'')})+
    check('scales.prevClose','Penutupan hari sebelumnya',{extra:color('scales.prevCloseColor',null,'Warna penutupan kemarin')})+
    check('scales.indicatorLabels','Indikator dan finansial (label nilai)')+
    check('scales.highLow','Garis tertinggi dan terendah (area terlihat)',{extra:color('scales.highLowColor',null,'Warna tertinggi/terendah')})+
    check('scales.bidAsk','Bid dan ask',{disabled:'Data feed hanya memberi harga last/OHLC, tanpa order book.'})+
    head('Skala waktu')+
    check('scales.dayOfWeek','Hari dalam seminggu pada label')+
    row('Format tanggal',select('scales.dateFormat',DATE_FORMATS,{label:'Format tanggal'}))+
    row('Format jam',select('scales.timeFormat',[['24','24 jam'],['12','12 jam (AM/PM)']],{label:'Format jam'}))+
    row('Jarak batang',`<input type="range" min="3" max="22" data-cs="scales.barSpacing" value="${d.scales.barSpacing}" aria-label="Jarak batang"><i class="cs-val">${d.scales.barSpacing}px</i>`)+
    check('scales.keepLeftEdge','Pertahankan tepi kiri saat ganti interval')+
    check('scales.extraZoomOut','Izinkan zoom out ekstra');
   case 'canvas':return head('Gaya dasar chart')+
    row('Latar belakang',select('canvas.bgType',[['solid','Solid'],['gradient','Gradien']],{label:'Latar belakang'})+color('canvas.bg1','bg1','Warna latar 1')+(d.canvas.bgType==='gradient'?color('canvas.bg2','bg2','Warna latar 2'):''))+
    check('canvas.vGrid','Garis grid vertikal',{extra:color('canvas.vGridColor','vGridColor','Warna grid vertikal')})+
    check('canvas.hGrid','Garis grid horizontal',{extra:color('canvas.hGridColor','hGridColor','Warna grid horizontal')})+
    check('canvas.crosshair','Crosshair',{extra:color('canvas.crosshairColor','crosshairColor','Warna crosshair')+select('canvas.crosshairStyle',LINE_STYLES,{label:'Gaya crosshair'})+select('canvas.crosshairMode',[['normal','Normal'],['magnet','Magnet'],['magnetOhlc','Magnet OHLC']],{label:'Mode crosshair'})})+
    row('Watermark',select('canvas.watermark',[['ticker','Ticker dan interval'],['lumavun','LUMAVUN'],['hidden','Tersembunyi']],{label:'Watermark'})+color('canvas.watermarkColor',null,'Warna watermark'))+
    head('Skala')+row('Teks',color('canvas.scaleText','scaleText','Warna teks skala')+select('canvas.scaleFont',[9,10,11,12,13,14,16].map(n=>[n,n+' px']),{label:'Ukuran huruf'}))+
    row('Garis',color('canvas.scaleLine','scaleLine','Warna garis skala'))+
    head('Tombol')+row('Navigasi',select('canvas.navButtons',[['hover','Terlihat saat mouse di atas'],['always','Selalu terlihat'],['hidden','Tersembunyi']],{label:'Tombol navigasi'}),{note:'Pil zoom / geser di bawah chart (desktop).'})+
    row('Panel',select('canvas.paneButtons',[['hover','Terlihat saat mouse di atas'],['always','Selalu terlihat'],['hidden','Tersembunyi']],{label:'Tombol panel'}),{note:'Tombol aksi baris indikator (lihat, pengaturan, hapus) dan tombol skala A/L.'})+
    check('canvas.favoritesBar','Toolbar favorit')+
    head('Margin')+row('Atas',number('canvas.marginTop',0,40,'%','Margin atas'))+row('Bawah',number('canvas.marginBottom',0,40,'%','Margin bawah'))+row('Kanan',number('canvas.marginRight',0,50,'batang','Margin kanan'));
   case 'trading':return head('Umum')+
    check('trading.oneTap','Trading sekali klik',{extra:'<small class="cs-hint">Mati = konfirmasi sebelum order simulasi</small>'})+
    check('trading.rejectOnly','Hanya tampilkan notifikasi penolakan')+
    head('Tampilan')+check('trading.positions','Posisi dan pesanan (garis di chart)')+check('trading.reverseButton','Tombol balik posisi')+
    row('Kontrol trading',select('trading.controls',[['hidden','Tersembunyi'],['buysell','Tombol Beli / Jual di chart']],{label:'Kontrol trading'}))+
    check('trading.pnl','Laba rugi',{extra:'<label class="cs-sub">Posisi '+select('trading.pnlPosition',[['money','Uang'],['ticks','Tick'],['percent','%']],{label:'Laba rugi posisi'})+'</label><label class="cs-sub">Bracket '+select('trading.pnlBracket',[['money','Uang'],['ticks','Tick'],['percent','%']],{label:'Laba rugi bracket'})+'</label>'})+
    check('trading.execMarks','Tanda eksekusi')+check('trading.execLabels','Label eksekusi')+check('trading.extendLines','Perpanjang garis ke kiri')+
    row('Penjajaran',select('trading.align',[['right','Kanan'],['left','Kiri']],{label:'Penjajaran label'}))+
    '<p class="cs-note">Berlaku untuk paper trading (simulasi) di chart ini; tidak ada order ke broker.</p>';
   case 'alerts':return head('Peringatan')+
    check('alerts.lines','Garis peringatan',{extra:color('alerts.color',null,'Warna garis peringatan')})+
    check('alerts.activeOnly','Hanya tampilkan peringatan aktif')+
    check('alerts.autoHideToast','Sembunyikan notifikasi otomatis',{extra:'<small class="cs-hint">Mati = notifikasi tetap sampai diklik</small>'});
   case 'events':return head('Peristiwa')+
    check('events.sessionBreaks','Batas sesi (pergantian hari)',{extra:color('events.sessionColor',null,'Warna batas sesi')+select('events.sessionStyle',LINE_STYLES,{label:'Gaya batas sesi'})})+
    check('events.econ','Peristiwa ekonomi (badge)')+check('events.futureOnly','Hanya tampilkan peristiwa di masa mendatang')+check('events.eventBreaks','Batas peristiwa (garis di peristiwa berdampak tinggi)')+
    head('Berita')+check('events.latestNews','Berita terbaru (tanda N di chart)')+check('events.newsNotify','Notifikasi berita')+
    '<p class="cs-note">Berita dari /api/news (RSS gratis), dicocokkan ke simbol; dicek tiap 5 menit.</p>';
  }
  return '';
 }
 function html(){
  const ud=getUserDefault();
  return '<div class="cs-modal" id="chartSettingsV2" data-cs-section="'+section+'"><nav class="cs-nav" role="tablist" aria-label="Kategori pengaturan">'+
   CATEGORIES.map(([k,t])=>'<button type="button" role="tab" class="cs-nav-item'+(k===section?' active':'')+'" data-cs-nav="'+k+'" aria-selected="'+(k===section)+'">'+icon(k)+'<span>'+esc(t)+'</span></button>').join('')+
   '</nav><div class="cs-panel" role="tabpanel">'+panel()+'</div>'+
   '<footer class="cs-footer"><div class="cs-more-wrap"><button type="button" class="cs-more" id="csMore" aria-haspopup="menu" title="Template">'+dots+'</button>'+
   '<div class="cs-menu hidden" id="csMenu" role="menu"><button type="button" role="menuitem" data-cs-act="reset">'+(ud?'Atur ulang ke default saya':'Atur ulang ke bawaan')+'</button>'+
   (ud?'<button type="button" role="menuitem" data-cs-act="factory">Atur ulang ke bawaan pabrik</button>':'')+
   '<button type="button" role="menuitem" data-cs-act="saveDefault">Simpan sebagai default</button>'+
   (ud?'<button type="button" role="menuitem" data-cs-act="clearDefault">Hapus default saya</button>':'')+'</div></div>'+
   '<span class="cs-spacer"></span><button type="button" class="mini-btn" id="csCancel">Batal</button><button type="button" class="primary-tiny" id="csOk">Ok</button></footer></div>';
 }
 function rerender(keepScroll=true){
  if(!root)return;const p=root.querySelector('.cs-panel'),top=keepScroll&&p?p.scrollTop:0;
  const box=root.querySelector('#chartSettingsV2');if(box)box.outerHTML=html();else root.innerHTML=html();
  const np=root.querySelector('.cs-panel');if(np)np.scrollTop=top;
 }
 function onInput(e){
  const t=e.target,path=t.dataset?.cs;if(!path)return;
  let v=t.type==='checkbox'?t.checked:t.type==='number'||t.type==='range'?Number(t.value):t.value;
  if(path==='canvas.scaleFont')v=Number(v);
  if(t.type==='number'&&!Number.isFinite(v))return;
  set(path,v);preview(draft);
  if(t.type==='range'){const val=t.parentElement.querySelector('.cs-val');if(val)val.textContent=get(path)+(path==='scales.barSpacing'?'px':'%');return}
  if(e.type==='change'&&(t.tagName==='SELECT'||t.type==='checkbox'||t.type==='color'))rerender();
 }
 function onClick(e){
  const nav=e.target.closest('[data-cs-nav]');if(nav){section=nav.dataset.csNav;rerender(false);root.querySelector('.cs-nav-item.active')?.scrollIntoView?.({block:'nearest',inline:'nearest'});return}
  const nul=e.target.closest('[data-cs-null]');if(nul){set(nul.dataset.csNull,null);preview(draft);rerender();return}
  const menu=root.querySelector('#csMenu');
  if(e.target.closest('#csMore')){menu?.classList.toggle('hidden');return}
  const act=e.target.closest('[data-cs-act]')?.dataset.csAct;
  if(act){menu?.classList.add('hidden');
   if(act==='reset'){draft=normalizeChartSettings(clone(getUserDefault()||defaultChartSettings()));preview(draft);rerender();toast('Pengaturan dikembalikan — tekan Ok untuk menyimpan','')}
   if(act==='factory'){draft=defaultChartSettings();preview(draft);rerender();toast('Bawaan pabrik — tekan Ok untuk menyimpan','')}
   if(act==='saveDefault'){saveUserDefault(clone(draft));rerender();toast('Disimpan sebagai default Anda','success')}
   if(act==='clearDefault'){saveUserDefault(null);rerender();toast('Default Anda dihapus','')}
   return}
  if(menu&&!menu.classList.contains('hidden')&&!e.target.closest('.cs-more-wrap'))menu.classList.add('hidden');
  if(e.target.closest('#csCancel')){cancel();closeModal();return}
  if(e.target.closest('#csOk')){committed=true;commit(draft);closeModal()}
 }
 function cancel(){if(!committed&&original){preview(original);committed=true}}
 function open(initial){
  original=normalizeChartSettings(getSettings());draft=clone(original);committed=false;if(initial&&CATEGORIES.some(c=>c[0]===initial))section=initial;
  openModal('Pengaturan chart',html(),body=>{
   root=body;const back=document.getElementById('modalBackdrop');if(back)back.dataset.sheet='chart-settings';
   body.oninput=onInput;body.onchange=onInput;body.onclick=onClick;
   // Closing with ×, backdrop, Escape or Android back = Batal (the live preview is reverted).
   observer?.disconnect();observer=new MutationObserver(()=>{if(!body.querySelector('#chartSettingsV2')){observer.disconnect();observer=null;cancel();if(back?.dataset.sheet==='chart-settings')back.dataset.sheet='default';root=null}});
   observer.observe(body,{childList:true});
  });
 }
 return {open,get draft(){return draft},get section(){return section}};
}
