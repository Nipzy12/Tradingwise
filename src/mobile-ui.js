import {sourceLabel} from './source-menu.js';
import {favoriteWheel,supportsTimeframe,nativeQuote,tfLabel,CURRENCIES,readRate,makeDisplay} from './mobile-preferences.js';
import {wheelSymbolItems,magnifierForSymbol,magnifierForTimeframe,vibrateIfEnabled} from './wheel-picker.js';
import {createDraggableBottomSheet} from './draggable-bottom-sheet.js';
import {TOOL_CATALOG} from './drawing-model.js';
import {marketFilter,mergeCatalogPage,shellRoute} from './mobile-shell-model.js';
import {HUB_LAYOUT,HUB_BROKER,HUB_SECTIONS,HUB_PAGES,hubPageOf} from './analysis-hub-model.js';
import {mountExplore} from './mobile-explore.js';
import {PAPER_DEFAULT_BALANCE,PAPER_LEVERAGES,unrealizedPnl} from './paper-trading.js';
import {technicalGauge} from './technical-gauge.js';
import {stepLevel,ticksBetween,positionTick} from './position-model.js';
import {createRoomState,createRoom,joinRoom,leaveRoom,roomSyncMessage,roomChatMessage,applyRoomMessage,addChatMessage,parseMentions,mentionsForMe,toggleMic,ROOM_CHANNEL,ROOM_VOICE_STATUS,ROOM_CHAT_STATUS} from './community-room-model.js';
import {createAuthState,loginGate,logout,AUTH_UNCONFIGURED_MESSAGE} from './guest-auth-model.js';
import {formatWinRate} from './signal-engine.js';
import {paperLevelSummary} from './paper-level-summary.js';
import {positionEditHtml,bindPositionEdit} from './position-edit.js';
import {readAppSettings,writeAppSettings,requestWakeLock,deleteDataPlan,CONTACT_EMAIL,OPEN_SOURCE_ATTRIBUTION} from './app-settings-model.js';
import {watchlistBaseCodes} from './watchlist-model.js';
const $=id=>document.getElementById(id);
export const isMobileLayout=()=>window.matchMedia('(max-width: 760px)').matches;
const esc=x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const click=id=>$(id)?.click();
const rowHeight=24;
function wheel(root,{items,selected,label,choose,open,onCenter,onSettle}){
 let signature='',values=[],current='',timer,armed=false,lastCenter='';
 const visible=()=>root.getClientRects().length>0&&root.clientHeight>0&&$('app').dataset.mobilePage==='chart';
 function cancel(){clearTimeout(timer);armed=false}
 function centerValue(){const index=Math.max(0,Math.min(values.length-1,Math.round(root.scrollTop/rowHeight)));return values[index]}
 function settle(){
  if(!armed||!visible()){cancel();return}
  cancel();
  const value=centerValue(); if(value&&value!==current)choose(value);
  onSettle?.();
 }
 root.addEventListener('pointerdown',()=>{if(visible())armed=true},{passive:true});
 root.addEventListener('wheel',()=>{if(visible())armed=true},{passive:true});
 // Saat digulir: laporkan item tengah (untuk magnifier + getar) TANPA memuat chart —
 // chart baru dimuat di settle() setelah jari dilepas (Load-on-Release, 160 ms).
 root.addEventListener('scroll',()=>{if(!armed||!visible())return;const v=centerValue();if(v&&v!==lastCenter){lastCenter=v;onCenter?.(v)}clearTimeout(timer);timer=setTimeout(settle,160)},{passive:true});
 root.addEventListener('click',event=>{
  const button=event.target.closest('[data-wheel-value]');if(!button)return;
  cancel();const value=button.dataset.wheelValue;
  if(value===current)open();else choose(value);
 });
 root.addEventListener('keydown',e=>{
  if(e.target!==root)return;
  if(e.key==='Enter'||e.key===' '){e.preventDefault();open();return}
  if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();const i=values.indexOf(current)+(e.key==='ArrowUp'?-1:1);if(values[i])choose(values[i])}
 });
 return {cancel,render(force=false){
  if(!visible()){cancel();return}
  const next=items(),active=selected(),names=next.map(label);
  const key=JSON.stringify([next,active,names]);
  if(key===signature&&!force)return;
  signature=key; values=next;current=active;cancel();lastCenter=active;
  root.innerHTML=values.map((v,i)=>'<button type="button" role="option" tabindex="-1" data-wheel-value="'+esc(v)+'" aria-selected="'+(v===current)+'" class="'+(v===current?'selected':'')+'" title="'+esc(names[i])+'">'+esc(names[i])+'</button>').join('');
  root.scrollTop=Math.max(0,values.indexOf(current))*rowHeight;
 }};
}
export function mountMobileUI({state,chart,ui,drawingLayer,marketInfo,updateSymbol,updateTF,openModal,closeModal,setRight,setPanel,toast,renderDetails,renderWatchlist,refreshTickers,persist,searchSymbols,CATALOG,toggleIndicator,paper,setBuySellVisible,buySellVisible,connectBroker,symbolDetail,technical,signals,notificationHistory=null,markNotificationsRead=null,openNewsReader=null,applyRoomSync=null,setAppTheme=null,getAppSettings=null,saveAppSettings=null,getProfileStats=null,exportWorkspace=null,shareApp=null}){
 let pairWheel,tfWheel,display=null,quote=null,quoteRequest=0,quoteAbort=null,lastSymbol='',installed=false,queued=false,previousMobile=false,fxCache=new Map();
 const prefs=()=>ui.exportPrefs();
 let explore=null,page='chart',watchFilter='ALL',exploreProvider='BIQUOTE',exploreItems=[],exploreOffset=0,exploreTotal=0,exploreController=null,exploreSeq=0,exploreTimer=null,exploreLoading=false;
 // Tahap 5 — Room Trabar Beta + auth Guest-First + Pengaturan aplikasi.
 let roomState=createRoomState(),roomChannel=null,wakeLockObj=null;
 const authState=createAuthState({storage:localStorage});
 const appSettings=()=>{try{return getAppSettings?.()||readAppSettings(localStorage)}catch{return readAppSettings(localStorage)}};
 const saveSettings=next=>{try{saveAppSettings?.(next)}catch{}writeAppSettings(localStorage,next)};
 const favoritesOpen=()=>prefs().showDrawingFavorites;
 const svg=id=>'<svg aria-hidden="true"><use href="#i-'+esc(id)+'"/></svg>';
 function updateWatchCount(){
  const rows=$('watchRows');if(!rows)return;let count=0;
  rows.querySelectorAll('[data-symbol]').forEach(row=>{const yes=marketFilter(watchFilter,row.dataset.provider,row.dataset.favorite==='true');row.classList.toggle('mobile-filter-hidden',!yes);if(yes)count++});
  // Tahap 5 — header grup disembunyikan bila semua baris grup itu terfilter.
  rows.querySelectorAll('[data-watch-group]:not([data-symbol])').forEach(h=>{const gid=h.dataset.watchGroup;const any=[...rows.querySelectorAll('[data-symbol][data-watch-group="'+gid+'"]')].some(r=>!r.classList.contains('mobile-filter-hidden'));h.classList.toggle('mobile-filter-hidden',!any)});
  $('mobileWatchCount').textContent=count+' / '+state.watchlist.length+' simbol';
 }
 function renderToolStrip(){
  const bar=$('mobileToolFavorites'),ids=prefs().favorites.tools.filter(id=>TOOL_CATALOG[id]);
  bar.classList.toggle('hidden',!favoritesOpen()||page!=='chart');
  const mark='<button type="button" data-mobile-tool="pointer" title="Kursor" aria-label="Kursor">'+svg('pointer')+'</button>'+ids.map(id=>'<button type="button" data-mobile-tool="'+esc(id)+'" title="'+esc(TOOL_CATALOG[id].label)+'" aria-label="'+esc(TOOL_CATALOG[id].label)+'">'+svg(TOOL_CATALOG[id].icon.replace(/^i-/,''))+'</button>').join('')+'<button type="button" data-mobile-tool="all" title="Semua tool" aria-label="Semua tool">'+svg('grid')+'</button>';
  if(bar.dataset.markup!==mark){bar.dataset.markup=mark;bar.innerHTML=mark}
  bar.querySelectorAll('[data-mobile-tool]').forEach(b=>{b.classList.toggle('active',b.dataset.mobileTool===drawingLayer.tool);b.setAttribute('aria-pressed',String(b.dataset.mobileTool===drawingLayer.tool))});
 }
 function refreshMenu(){const el=$('mobileThemeLabel');if(el)el.textContent=state.theme==='light'?'Terang':'Gelap';const bs=$('mobileBuySellLabel');if(bs)bs.textContent=buySellVisible?.()?'Aktif':'Mati';const dot=$('mobileNotifDot');if(dot){let unread=0;try{unread=(notificationHistory?.()||[]).filter(n=>!n.read).length}catch{}dot.classList.toggle('hidden',!unread);dot.textContent=unread>99?'99+':String(unread)}}
 function fillExplore(){
  const list=$('mobileExploreResults'),status=$('mobileExploreStatus');list.innerHTML=exploreItems.map(m=>'<div class="mobile-explore-row"><button type="button" data-explore-open="'+esc(m.id)+'"><span class="mobile-explore-icon">'+esc(m.icon||marketInfo(m.id).icon||'•')+'</span><span class="mobile-explore-symbol"><strong>'+esc(m.symbol||m.id)+'</strong><small>'+esc(m.name||m.symbol)+' · '+esc(m.provider)+'</small></span><span class="mobile-provider-label">'+esc(m.provider)+'</span></button><button type="button" data-explore-save="'+esc(m.id)+'" class="mobile-watch-add'+(state.watchlist.includes(m.id)?' added':'')+'" aria-label="'+(state.watchlist.includes(m.id)?'Sudah di daftar pantau':'Tambah ke daftar pantau')+'">'+(state.watchlist.includes(m.id)?'✓':'+')+'</button></div>').join('');
  $('mobileExploreMore').classList.toggle('hidden',exploreLoading||exploreOffset>=exploreTotal||exploreProvider==='FAVORITES');
  if(!exploreItems.length&&!exploreLoading&&!status.textContent)status.textContent='Tidak ada simbol.';
 }
 async function loadExplore(append=false){
  if(page!=='explore'||$('exploreAll')?.classList.contains('hidden'))return;const seq=++exploreSeq;exploreController?.abort();exploreController=new AbortController();exploreLoading=true;
  if(!append){exploreItems=[];exploreOffset=0;exploreTotal=0}
  const status=$('mobileExploreStatus');status.textContent='Memuat katalog…';fillExplore();
  try{
   const q=$('mobileExploreSearch').value.trim(),provider=exploreProvider;
   const result=provider==='FAVORITES'?ui.favoriteCatalog(q):await searchSymbols({q,provider,offset:exploreOffset,limit:50,signal:exploreController.signal});
   if(seq!==exploreSeq||page!=='explore')return;
   const items=Array.isArray(result.items)?result.items:[];exploreItems=mergeCatalogPage(exploreItems,items);exploreOffset+=items.length;exploreTotal=Number(result.total)||exploreOffset;
   if(!items.length)exploreTotal=exploreOffset;
   const errors=Object.entries(result.errors||{}).map(([k,v])=>k+': '+v).join(' · ');
   status.textContent=(exploreItems.length?exploreItems.length+' / '+exploreTotal+' simbol':'Tidak ada hasil')+(errors?' · '+errors:'');
  }catch(e){if(seq!==exploreSeq||page!=='explore')return;status.textContent='Katalog tidak tersedia · '+e.message}
  finally{if(seq===exploreSeq){exploreLoading=false;fillExplore()}}
 }

 const currencyLabel=()=>display?'≈ '+display.target:quote||nativeQuote(marketInfo(state.symbol),state.symbol)||'QUOTE';
 function setDisplay(next){
  display=next;chart.setPriceDisplay(next);$('mobileCurrencyCode').textContent=currencyLabel();$('priceCurrency').textContent=currencyLabel();
  const rateNote=$('mobileRateNote');rateNote.hidden=!next;
  if(next){rateNote.textContent='≈ '+next.target+' · kurs referensi';rateNote.title='Coinbase • 1 '+next.base+' = '+next.rate+' '+next.target+' • '+new Date(next.updatedAt).toLocaleString()+'. OHLC/drawing/backtest asli tidak diubah.'}
  if(!state.loading)renderDetails();
 }
 function render(){
  if(!installed||!isMobileLayout())return;
  const info=marketInfo(state.symbol),base=nativeQuote(info,state.symbol);
  if(state.symbol!==lastSymbol||base!==quote){
   lastSymbol=state.symbol;quote=base;quoteRequest++;quoteAbort?.abort();
   if(display)setDisplay(null);
  }
  $('mobileHeaderName').textContent=info.symbol||state.symbol.split(':').at(-1);
  $('mobileSymbolIcon').textContent=info.icon||'•';
  $('mobileSymbolIcon').classList.toggle('crypto',info.provider==='BINANCE');
  const badge=$('mobileMarketBadge'),closed=['closed','halted'].includes(state.marketState);
  // Shows the active data source (BINANCE/DERIV/BIQUOTE • LIVE/TUTUP); tapping it opens the source menu.
  const src=state.dataSource||(state.source==='loading'?'':info.provider),l=sourceLabel({source:src,status:state.wsStatus,marketState:closed?'closed':state.marketState,loading:state.source==='loading',error:state.source==='error'});
  const text=state.source==='loading'?'Loading':info.provider==='CTRADER'?(state.source==='error'?'OFFLINE':'CTRADER'):l.text;
  badge.innerHTML=(l.live?'<i class="src-dot live" aria-hidden="true"></i>':'')+'<span>'+text.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))+'</span>';
  badge.classList.toggle('live',l.live);badge.classList.toggle('error',l.state==='error');
  const pinned=ui.hasFavorite('symbols',state.symbol);
  $('mobileFavorite').textContent=pinned?'★':'☆';$('mobileFavorite').setAttribute('aria-pressed',String(pinned));$('mobileFavorite').classList.toggle('is-favorite',pinned);
  $('mobileIndicatorCount').textContent=String((state.indicators?state.indicators.length:state.enabled.length));
  $('mobileCurrencyCode').textContent=currencyLabel();$('mobileCurrency').title=display?'Konversi tampilan berdasarkan kurs referensi, bukan harga historis yang dikonversi':'Mata uang quote dari instrumen';
  $('mobileCurrency').disabled=!quote;
  $('mobileLog').setAttribute('aria-pressed',String(prefs().settings.priceScale==='logarithmic'));
  // Tahap 5 — host room menyiarkan simbol/timeframe saat chart berubah.
  if(roomState.room?.isHost&&(roomState.sync.symbol!==state.symbol||roomState.sync.tf!==state.tf)){
   roomState={...roomState,sync:{symbol:state.symbol,tf:state.tf}};
   broadcastRoom(roomSyncMessage(roomState.room,{symbol:state.symbol,tf:state.tf}));
   renderRoom();
  }
  pairWheel.render();tfWheel.render();renderToolStrip();refreshMenu();
 }
 function schedule(){if(!queued){queued=true;queueMicrotask(()=>{queued=false;render()})}}
 function nav(name){document.querySelectorAll('[data-mobile-nav]').forEach(b=>{const active=b.dataset.mobileNav===name;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')})}
 function changePage(name,save=true){
  const next=shellRoute(name);if(page==='explore'&&name!=='explore'){exploreSeq++;exploreController?.abort();clearTimeout(exploreTimer);explore?.leave()}
  pairWheel?.cancel();tfWheel?.cancel();page=next.page;$('app').dataset.mobilePage=page;
  $('mobileExplorePage').classList.toggle('hidden',page!=='explore');$('mobileMenuPage').classList.toggle('hidden',page!=='menu');
  $('mobileCommunityPage').classList.toggle('hidden',page!=='community');
  if(page!=='menu')$('mobileSettingsPage')?.classList.add('hidden');
  $('app').classList.remove('mobile-focus');$('mobileChartToolbar').querySelector('[data-mobile-action="focus"]')?.setAttribute('aria-pressed','false');
  $('bottomPanel').classList.add('collapsed');
  if(next.sidebar){setRight(next.sidebar,true);$('rightTitle').textContent=next.sidebar==='watchlist'?'Daftar Pantau':next.sidebar==='objects'?'Object tree':'Alert';updateWatchCount()}
  else{$('rightbar').classList.remove('expanded');$('rightbar').classList.add('shrunk');if(save){ui.setLayout('sidebarCollapsed',true);ui.setLayout('panelCollapsed',true)}}
  nav(next.tab);renderToolStrip();refreshMenu();if(page==='menu')void renderMenuProfile();if(page==='community')renderRoomAuth();if(page==='explore')explore?.open();if(page==='chart'){requestAnimationFrame(()=>{chart.resize();pairWheel.render(true);tfWheel.render(true)})}
 }
 function showChart(save=true){changePage('chart',save)}
 function showSidebar(name){changePage(name)}
 function menuAction(id){
  if(['watchlist','alerts','objects'].includes(id)){showSidebar(id);return}
  if(id==='favorites'){ui.favoritesModal();return}
  if(id==='buySell'){setBuySellVisible?.(!buySellVisible?.());refreshMenu();return}
  if(['pine','tester','trade'].includes(id)){showChart();setPanel(id);return}
  if(id==='import'){$('workspaceFile').click();return}
  if(id==='notifications'){notificationHistoryModal();return}
  if(id==='appSettings'){openSettingsPage();return}
  if(id==='helpCenter'){helpCenterModal();return}
  if(id==='shareApp'){shareApp?.();refreshMenu();return}
  if(id==='backup'){backupModal();return}
  if(id==='login'){loginModal();return}

  if(id==='logout'){logoutModal();return}
  click(id);refreshMenu()
 }
 // ---------- Tahap 5: Menu — profil, riwayat notifikasi, bantuan, keluar ----------
 async function renderMenuProfile(){
  const set=(id,v)=>{const el=$(id);if(el)el.textContent=v};
  $('mobileLoginPill')?.classList.toggle('hidden',authState.status==='signed-in');
  try{
   const stats=await getProfileStats?.();
   if(!stats)return;
   set('mobileStatJournal',String(stats.journal));
   set('mobileStatWinRate',stats.journal?Math.round(stats.journalWinRate)+'%':'0%');
   set('mobileStatSignals',String(stats.signals));
   set('mobileStatLayouts',String(stats.layouts));
  }catch{
   set('mobileStatJournal','0');set('mobileStatWinRate','0%');set('mobileStatSignals','0');set('mobileStatLayouts','0');
  }
 }
 function notificationHistoryModal(){
  const items=(()=>{try{return notificationHistory?.()||[]}catch{return []}})();
  openModal('Riwayat Notifikasi',
   (items.length?items.map(n=>'<div class="notif-item '+n.level+'"><span class="notif-dot" aria-hidden="true"></span><div><strong>'+esc(n.title)+'</strong>'+(n.detail?'<small>'+esc(n.detail)+'</small>':'')+'</div><time>'+esc(new Date(n.time).toLocaleTimeString('en-GB',{hour12:false}))+'</time></div>').join(''):'<div class="side-info">Belum ada notifikasi di sesi ini. Trigger alert, event SMC server dan perubahan koneksi akan muncul di sini.</div>')
   +'<div class="modal-actions"><button class="mini-btn" id="notifMarkRead">Tandai sudah dibaca</button><button class="primary-tiny" id="notifClose">Tutup</button></div>',
   ()=>{
    $('notifClose').onclick=closeModal;
    $('notifMarkRead').onclick=()=>{markNotificationsRead?.();refreshMenu();closeModal()};
   });
 }
 function helpCenterModal(){
  openModal('Pusat Bantuan',
   '<p class="modal-help">Butuh bantuan? Hubungi tim Tradingwise melalui email resmi di bawah.</p>'
   +'<div class="settings-contact"><span>'+esc(CONTACT_EMAIL)+'</span><button type="button" class="mini-btn" id="helpCopyEmail">Salin</button></div>'
   +'<p class="modal-help">Atribusi open-source: '+esc(OPEN_SOURCE_ATTRIBUTION)+'.</p>'
   +'<div class="modal-actions"><button class="primary-tiny" id="helpClose">Tutup</button></div>',
   ()=>{
    $('helpClose').onclick=closeModal;
    $('helpCopyEmail').onclick=async()=>{try{await navigator.clipboard.writeText(CONTACT_EMAIL);toast('Email disalin','success')}catch{toast('Tidak bisa menyalin','error')}};
   });
 }
 function logoutModal(){
  if(authState.status==='signed-in'){
   openModal('Keluar','<p class="modal-help">Keluar dari akun? Data lokal di perangkat ini TIDAK dihapus.</p><div class="modal-actions"><button class="mini-btn" id="logoutCancel">Batal</button><button class="primary-tiny" id="logoutConfirm">Keluar</button></div>',()=>{
    $('logoutCancel').onclick=closeModal;
    $('logoutConfirm').onclick=()=>{Object.assign(authState,logout(authState));closeModal();void renderMenuProfile();toast('Keluar — kembali ke mode Guest')};
   });
   return;
  }
  openModal('Keluar','<p class="modal-help">Anda sedang dalam mode Guest — tidak ada sesi login untuk diakhiri. Data lokal Anda tetap tersimpan di perangkat ini.</p><div class="modal-actions"><button class="primary-tiny" id="logoutGuestOk">Tetap di Guest</button><button class="mini-btn danger" id="logoutWipe">Hapus data lokal…</button></div>',()=>{
   $('logoutGuestOk').onclick=closeModal;
   $('logoutWipe').onclick=()=>{closeModal();deleteDataModal()};
  });
 }
 function wipeLocalData(){
  const keys=['lumavun-supercharts-workspace','tradingwise-ui-v08','tradingwise-app-settings-v1','tradingwise-layouts-v1','tradingwise-watchlist-groups-v1','tradingwise-firebase-config','tradingwise-signals-v1'];
  try{for(const k of keys)localStorage.removeItem(k)}catch{}
  try{globalThis.indexedDB?.deleteDatabase?.('tradingwise-v1')}catch{}
  location.reload();
 }
 // ---------- Tahap 5: Pengaturan ----------
 function openSettingsPage(){$('mobileMenuPage').classList.add('hidden');$('mobileSettingsPage').classList.remove('hidden');renderSettings()}
 function closeSettingsPage(){$('mobileSettingsPage').classList.add('hidden');$('mobileMenuPage').classList.remove('hidden');refreshMenu()}
 function renderSettings(){
  const s=appSettings();
  document.querySelectorAll('#settingsThemeSeg [data-settings-theme]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.settingsTheme===s.theme)));
  document.querySelectorAll('#settingsLangSeg [data-settings-language]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.settingsLanguage===s.language)));
  document.querySelectorAll('[data-settings-toggle]').forEach(input=>{
   const path=input.dataset.settingsToggle.split('.');
   const value=path.length===2?s[path[0]]?.[path[1]]:s[path[0]];
   input.checked=Boolean(value);
  });
 }
 function applySettingsEffects(s){
  document.body.classList.toggle('tw-hide-watch-logo',!!s.watchlist.hideLogo);
  document.body.classList.toggle('tw-hide-symbol-screen',!s.watchlist.showSymbolScreen);
  document.body.classList.toggle('tw-hide-tabbar-landscape',!!s.chart.hideTabBarLandscape);
  try{ui.setChartPreference('priceScale',s.watchlist.logScale?'logarithmic':'normal')}catch{}
  try{ui.setHaptics?.(s.watchlist.chartVibration)}catch{}
 }
 async function setSettingsToggle(path,value){
  const s=appSettings();
  const parts=path.split('.');
  if(parts.length===2)s[parts[0]][parts[1]]=value;else s[parts[0]]=value;
  if(path==='wakeLock'&&value){
   const res=await requestWakeLock(globalThis.navigator);
   if(!res.ok){toast(res.message||'Wake Lock tidak didukung','error');renderSettings();return}
   wakeLockObj=res.lock;
  }else if(path==='wakeLock'&&!value){
   try{await wakeLockObj?.release?.()}catch{}
   wakeLockObj=null;
  }
  saveSettings(s);
  applySettingsEffects(s);
  renderSettings();
 }
 function deleteDataModal(){
  const plan=deleteDataPlan({authConfigured:authState.configured,signedIn:authState.status==='signed-in'});
  openModal('Hapus akun / reset data lokal',
   '<p class="modal-help"><strong>'+esc(plan.local.label)+':</strong> '+esc(plan.local.detail)+'</p>'
   +'<p class="modal-help"><strong>'+esc(plan.server.label)+':</strong> '+esc(plan.server.detail)+'</p>'
   +'<div class="modal-actions"><button class="mini-btn" id="deleteCancel">Batal</button><button class="mini-btn danger" id="deleteLocal">Hapus data lokal</button><button class="mini-btn danger" id="deleteServer" '+(plan.server.available?'':'disabled')+'>Hapus akun server</button></div>',
   ()=>{
    $('deleteCancel').onclick=closeModal;
    $('deleteLocal').onclick=()=>{
     if(!window.confirm('Hapus SEMUA data lokal Tradingwise di perangkat ini? Tidak bisa dibatalkan.'))return;
     wipeLocalData();
    };
    $('deleteServer').onclick=()=>{if(!plan.server.available)return;toast('Hapus akun server belum tersedia','error')};
   });
 }
 // ---------- Tahap 5: Room Trabar Beta ----------
 function renderRoomAuth(){
  const el=$('mobileRoomAuth');if(!el)return;
  el.innerHTML=authState.status==='signed-in'
   ?'Masuk sebagai '+esc(authState.user?.displayName||authState.user?.email||'pengguna')+'.'
   :'Anda masuk sebagai Guest. <button type="button" class="mini-btn" data-room-action="login">Masuk / Daftar</button>';
 }
 function initRoomChannel(){
  if(roomChannel||!('BroadcastChannel' in globalThis))return;
  try{
   roomChannel=new BroadcastChannel(ROOM_CHANNEL);
   roomChannel.onmessage=e=>{
    const before=roomState.messages.length;
    const res=applyRoomMessage(roomState,e.data);
    if(!res.applied)return;
    roomState=res.state;
    if(e.data?.type==='room-chat'&&roomState.messages.length>before){
     const m=roomState.messages[roomState.messages.length-1];
     if((m.mentions||[]).some(x=>['saya','guest','all','semua'].includes(String(x).toLowerCase())))toast('Anda di-mention di Room Trabar');
    }
    if(res.changed){applyRoomSync?.(res.changed);toast('Host mengganti chart: '+res.changed.symbol+' · '+res.changed.tf)}
    renderRoom();
   };
  }catch{roomChannel=null}
 }
 function broadcastRoom(msg){if(!msg)return;try{roomChannel?.postMessage(msg)}catch{}}
 function renderRoom(){
  const view=$('mobileRoomView'),controls=$('mobileRoomControls');
  if(!view)return;
  const inRoom=!!roomState.room;
  view.classList.toggle('hidden',!inRoom);
  controls?.classList.toggle('hidden',inRoom);
  if(!inRoom)return;
  $('mobileRoomCodeLabel').textContent=roomState.room.code;
  $('mobileRoomSync').textContent='Sinkron: '+(roomState.sync.symbol||'–')+' · '+(roomState.sync.tf||'–');
  $('mobileRoomVoiceStatus').textContent=ROOM_VOICE_STATUS;
  $('mobileRoomParticipants').innerHTML=roomState.participants.map(p=>'<span class="room-participant">'+esc(p.name)+(p.isHost?' · Host':'')+'</span>').join('')||'<span class="room-participant">Belum ada peserta.</span>';
  const chat=$('mobileRoomChat');
  chat.innerHTML=roomState.messages.map(m=>{
   const segs=parseMentions(m.text).map(x=>x.type==='mention'?'<b class="room-mention">@'+esc(x.value)+'</b>':esc(x.value)).join('');
   return '<div class="room-msg'+(m.system?' room-msg-system':'')+'"><strong>'+esc(m.author)+'</strong><span>'+segs+'</span></div>';
  }).join('')||'<div class="room-msg room-msg-system"><span>Belum ada pesan.</span></div>';
  chat.scrollTop=chat.scrollHeight;
  const mic=$('mobileRoomMic');if(mic)mic.textContent='🎙 Mic: '+(roomState.voice.mic?'Aktif':'Mati');
 }
 function sendRoomChat(){
  const input=$('mobileRoomChatInput');if(!input||!roomState.room)return;
  const {state:next,message,error}=addChatMessage(roomState,{text:input.value});
  if(error)return toast(error,'error');
  roomState=next;input.value='';
  broadcastRoom(roomChatMessage(roomState.room,{author:'Saya (Guest)',text:message.text}));
  renderRoom();
 }
 // Modal Masuk / Daftar (Google / Email). Tombol login baru aktif setelah SDK Firebase +
 // config proyek dihubungkan; sampai itu tombol nonaktif dengan pesan singkat (tanpa config karangan).
 function loginModal(){
  const gate=loginGate(authState,'masuk');
  const ready=false; // SDK Firebase belum dihubungkan di repo ini.
  const note=gate.reason==='unconfigured'||!ready?'<p class="login-note">Login belum tersedia. Semua fitur tetap bisa dipakai penuh sebagai Guest.</p>':'';
  const dis=ready?'':' disabled';
  openModal('Masuk / Daftar','<div class="login-sheet" id="loginSheet"><button type="button" class="login-provider" data-login="google"'+dis+'><span class="login-g" aria-hidden="true">G</span>Lanjut dengan Google</button><div class="login-sep"><span>atau</span></div><label class="login-field">Email<input type="email" id="loginEmail" autocomplete="email" placeholder="nama@email.com"'+dis+'></label><label class="login-field">Kata sandi<input type="password" id="loginPassword" autocomplete="current-password" placeholder="Kata sandi"'+dis+'></label><div class="login-actions"><button type="button" class="primary-tiny" data-login="email"'+dis+'>Masuk</button><button type="button" class="mini-btn" data-login="register"'+dis+'>Daftar</button></div>'+note+'<button type="button" class="mini-btn login-guest" id="loginClose">Lanjut sebagai Guest</button></div>',root=>{
   $('loginClose').onclick=closeModal;
   root.onclick=e=>{const b=e.target.closest('[data-login]');if(!b||b.disabled)return;toast('Login belum tersedia','error')};
  });
 }
 function backupModal(){
  openModal('Backup & Restore JSON','<div class="modal-list mobile-menu-list backup-list" id="backupSheet"><button type="button" class="modal-symbol" data-backup="saveBtn"><span><strong>Simpan workspace</strong><small>Simpan chart, drawing & indikator di perangkat ini</small></span><span class="right-tag">›</span></button><button type="button" class="modal-symbol" data-backup="exportWorkspace"><span><strong>Ekspor workspace</strong><small>Unduh file backup JSON</small></span><span class="right-tag">›</span></button><button type="button" class="modal-symbol" data-backup="import"><span><strong>Impor workspace</strong><small>Pulihkan dari file backup JSON</small></span><span class="right-tag">›</span></button></div>',root=>{
   root.onclick=e=>{const b=e.target.closest('[data-backup]');if(!b)return;const id=b.dataset.backup;closeModal();
    if(id==='import'){$('workspaceFile').click();return}
    if(id==='exportWorkspace'){exportWorkspace?exportWorkspace():click('exportWorkspace');refreshMenu();return}
    click('saveBtn');refreshMenu()};
  });
 }
 function hubAction(id){
  if(id==='drawing'){drawings();return}
  if(id==='paper'){paperSheet();return}
  if(id==='broker'){connectBroker();return}
  if(id==='symbolDetail'){symbolDetail();return}
  if(id==='technical'){technical();return}
  if(id==='toolstrip'){ui.setDrawingFavoritesVisible(!favoritesOpen());renderToolStrip();return}
  if(id==='exportWorkspace'){click('exportWorkspace');return}
  menuAction(id)
 }
 // "Pusat analisa" — DraggableBottomSheet tanpa tab bar: langsung daftar utama (Semua alat, broker,
 // Peralatan, Info, Lainnya). Signal / Peringatan / Teknikal / Kalender adalah sub-halaman di dalam sheet
 // yang sama (header "← Judul" kembali ke daftar, ✕ menutup). Android back: sub-halaman → daftar → tutup.
 let hubPage='main';
 function gaugeSvg(g){
  const cx=110,cy=100,r=80,angle=180-((g.score+100)/200)*180,rad=angle*Math.PI/180;
  const x=cx+r*Math.cos(rad),y=cy-r*Math.sin(rad);
  const arc=(a0,a1,col)=>{const p0=[cx+r*Math.cos(a0*Math.PI/180),cy-r*Math.sin(a0*Math.PI/180)],p1=[cx+r*Math.cos(a1*Math.PI/180),cy-r*Math.sin(a1*Math.PI/180)];return '<path d="M '+p0[0].toFixed(1)+' '+p0[1].toFixed(1)+' A '+r+' '+r+' 0 0 1 '+p1[0].toFixed(1)+' '+p1[1].toFixed(1)+'" fill="none" stroke="'+col+'" stroke-width="12" stroke-linecap="round"/>'};
  return '<svg viewBox="0 0 220 115" width="220" height="115" role="img" aria-label="Gauge sentimen '+esc(g.label)+'">'+arc(180,144,'#ef5350')+arc(144,108,'#ffb02e')+arc(108,72,'#787b86')+arc(72,36,'#7dd3a8')+arc(36,0,'#26a69a')+'<line x1="'+cx+'" y1="'+cy+'" x2="'+x.toFixed(1)+'" y2="'+y.toFixed(1)+'" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="'+cx+'" cy="'+cy+'" r="6" fill="currentColor"/></svg>';
 }
 let lastSigRows=[];
 window.addEventListener('tw:signals-seeded',()=>{const r=hubRoot?.();if(r&&hubPage==='signal')refreshSignalTab(r)});
 async function refreshSignalTab(root){
  if(!signals)return;
  const wrEl=root.querySelector('#sigWrBadges');if(wrEl){wrEl.innerHTML='<p class="hub-empty">Menghitung WR dari candle historis…</p>';
   const rows=await Promise.all(Object.values(signals.methods).map(async m=>{const b=await signals.backtest(m.id);return {m,b}}));
   wrEl.innerHTML=rows.map(({m,b})=>'<div class="sig-method"><div class="sig-method-info"><div class="sig-method-name">'+esc(m.label)+'</div><div class="sig-method-desc">'+esc(m.desc)+'</div></div><span class="sig-wr-badge'+(b.total&&b.total<10?' low':'')+'">'+esc(formatWinRate(b))+'</span></div>').join('')}
  const histEl=root.querySelector('#sigHistory');if(histEl){
   const rows=await signals.history();
   const sigRows=rows.filter(r=>r.engine==='signal');
   lastSigRows=sigRows;
   const statusText=st=>!st||st==='open'?'Aktif':st;
   const onChart=signals.overlaySignalId?.();
   histEl.innerHTML=sigRows.length?sigRows.slice(0,20).map(r=>{const open=signals.snapshotSignalId()===r.id;return '<div class="sig-history-row'+(onChart===r.id?' on-chart':'')+'" data-sig-focus="'+esc(r.id)+'" role="button" tabindex="0" aria-label="Fokus chart ke sinyal ini"><div class="sig-row-top"><strong>'+esc(marketInfo(r.symbol).symbol||r.symbol)+' · '+(r.side>0?'LONG':'SHORT')+'</strong><span class="sig-status sig-status-'+esc(statusText(r.status).replace(/\s+/g,'-').toLowerCase())+'">'+esc(statusText(r.status))+'</span></div><div class="sig-row-sub">'+esc(signals.methods[r.method]?.label||r.method)+' · '+esc(r.tf||'')+' · Entry '+(Number.isFinite(r.entry)?esc(paper.format?paper.format(r.entry,r.symbol):String(r.entry)):'–')+(r.time?' · '+esc(new Date(r.time*1000).toLocaleString('id-ID',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})):'')+(r.backtest?' · '+esc(formatWinRate(r.backtest)):'')+(onChart===r.id?' · di chart':'')+'</div><label class="pill-row"><input type="checkbox" class="pill-switch" data-sig-snapshot="'+esc(r.id)+'"'+(open?' checked':'')+'> Tampilkan Snapshot'+(open?' (disematkan)':'')+'</label></div>'}).join(''):'<p class="hub-empty">'+(Object.values(signals.settings().methods).some(Boolean)?'Belum ada sinyal di '+esc(String(Math.min(100,state.candles.length)))+' candle terakhir.':'Aktifkan metode untuk memindai sinyal.')+'</p>';
   histEl.querySelectorAll('[data-sig-snapshot]').forEach(cb=>cb.onchange=()=>{if(cb.checked){const row=sigRows.find(x=>x.id===cb.dataset.sigSnapshot);if(row){closeModal();signals.enterSnapshot(row)}}else{signals.exitSnapshot();refreshSignalTab(root)}});
  }
 }
 function hubPagePane(page){
  if(page==='alerts')return '<div id="hubPaneAlerts">'+(state.alerts.length?state.alerts.map(a=>'<div class="sig-history-row"><div class="sig-row-top"><strong>'+esc(marketInfo(a.symbol).symbol||a.symbol||'')+'</strong><span>'+esc(a.condition||a.type||'')+'</span></div><div class="sig-row-sub">Harga '+(Number.isFinite(a.price)?esc(String(a.price)):'–')+(a.note?' · '+esc(a.note):'')+'</div></div>').join(''):'<p class="hub-empty">Belum ada price alert.</p>')+'</div><div class="hub-page-actions"><button type="button" class="hub-btn primary" id="hubNewAlert">+ Buat peringatan</button><button type="button" class="hub-btn" id="hubOpenAlerts">Buka halaman Peringatan</button></div>';
  if(page==='signal'&&signals){
   const s=signals.settings();
   return '<div id="hubPaneSignal"><div class="sig-select-row"><label>Mode Confluence<select id="sigConfluence"><option value="any"'+(s.confluence==='any'?' selected':'')+'>Satu metode cukup</option><option value="all"'+(s.confluence==='all'?' selected':'')+'>Minimal 2 metode searah</option></select></label><label>Rasio uji RR<select id="sigRr"><option value="1:1.5"'+(s.rr==='1:1.5'?' selected':'')+'>1 : 1.5</option><option value="1:2"'+(s.rr==='1:2'?' selected':'')+'>1 : 2</option><option value="1:3"'+(s.rr==='1:3'?' selected':'')+'>1 : 3</option></select></label></div>'
    +Object.values(signals.methods).map(m=>'<label class="sig-method"><input type="checkbox" class="pill-switch" data-sig-method="'+esc(m.id)+'"'+(s.methods[m.id]!==false?' checked':'')+'><span class="sig-method-info"><span class="sig-method-name">'+esc(m.label)+'</span><span class="sig-method-desc">'+esc(m.desc)+'</span></span></label>').join('')
    +'<div class="hub-heading">Win Rate (micro-backtest, '+esc(String(state.candles.length))+' candle)</div><div id="sigWrBadges"><p class="hub-empty">Menghitung WR dari candle historis…</p></div>'
    +'<div class="hub-heading">Riwayat Sinyal</div><div id="sigHistory"><p class="hub-empty">Memuat riwayat…</p></div></div>';
  }
  if(page==='signal')return '<p class="hub-empty">Signal Engine belum tersedia di sesi ini.</p>';
  if(page==='calendar')return '<div id="hubPaneCalendar"><p class="hub-empty">Kalender ekonomi &amp; event pasar untuk simbol aktif.</p><button type="button" class="hub-btn primary" id="hubOpenCalendar">Buka Kalender</button></div>';
  const g=technicalGauge(state.candles);
  return '<div id="hubPaneTechnical">'+(g.insufficient?'<p class="hub-empty">Data candle kurang (butuh ≥ 50 candle) untuk menghitung sentimen teknikal.</p>':'<div class="gauge-wrap">'+gaugeSvg(g)+'<div class="gauge-label">'+esc(g.label)+'</div><div class="gauge-score">Skor '+g.score+' / −100…100 · dari '+esc(String(g.n))+' candle</div><div class="gauge-components">'+g.components.map(c=>'<div class="gc-row"><span>'+esc(c.label)+'<div class="gc-note">'+esc(c.note)+'</div></span><b>'+(c.value>0?'+':'')+c.value+'</b></div>').join('')+'</div></div>')+'<button type="button" class="hub-btn" id="hubOpenTechnical" style="margin-top:10px">Lihat ringkasan Teknikal</button></div>';
 }
 function hubMainPane(){
  const tile=(it,cls='')=>'<button type="button" class="hub-tile'+cls+'" data-hub-action="'+esc(it.id)+'"'+(it.page?' data-hub-page="'+esc(it.page)+'"':'')+'>'+svg(it.icon)+'<span>'+esc(it.id==='toolstrip'?it.label+(favoritesOpen()?' · aktif':''):it.label)+'</span></button>';
  const layout='<div class="hub-grid hub-grid-3">'+HUB_LAYOUT.map(it=>tile(it,' hub-tile-compact')).join('')+'</div>';
  const broker='<button type="button" class="hub-broker" data-hub-action="'+HUB_BROKER.id+'">'+svg(HUB_BROKER.icon)+'<span><strong>'+esc(HUB_BROKER.label)+'</strong><small>'+esc(HUB_BROKER.sub)+'</small></span></button>';
  const buySell='<label class="hub-toggle"><span class="hub-toggle-text"><span>Tampilkan Tombol Beli/Jual</span><small>Widget SELL / Lot / BUY di chart</small></span><input type="checkbox" class="pill-switch" id="hubBuySellToggle" data-buysell-toggle></label>';
  const sections=HUB_SECTIONS.map(sec=>{const lead=sec.lead?sec.items.slice(0,sec.lead):[],rest=sec.items.slice(lead.length);return '<div class="hub-heading">'+esc(sec.title)+'</div>'+(lead.length?'<div class="hub-grid hub-grid-3 hub-grid-lead" data-hub-lead="'+esc(sec.title.toLowerCase())+'">'+lead.map(it=>tile(it)).join('')+'</div>':'')+'<div class="hub-grid hub-grid-2">'+rest.map(it=>tile(it)).join('')+'</div>'}).join('');
  const favorites=prefs().favorites.indicators.map(id=>CATALOG.find(c=>c.id===id)).filter(Boolean);
  const favHtml='<div class="hub-heading">Indikator favorit</div>'+(favorites.length?favorites.map(c=>'<button type="button" class="mobile-hub-indicator" data-hub-indicator="'+esc(c.id)+'"><span>'+esc(c.name)+'</span><strong>'+((state.enabled.includes(c.id))?'Aktif ✓':'+ Tambah')+'</strong></button>').join(''):'<p class="settings-note">Beri bintang indikator untuk akses cepat.</p>');
  return '<div id="hubPaneTools"><div class="hub-heading">Semua alat</div>'+layout+broker+buySell+sections+favHtml+'</div>';
 }
 // Render isi sheet tanpa membuka modal baru: posisi/drag sheet tetap, scroll kembali ke atas.
 function renderHub(root){
  const hub=root.querySelector('#analysisHub');if(!hub)return;
  const sub=hubPage!=='main';
  hub.dataset.hubPage=hubPage;
  hub.innerHTML='<div id="hubPane" data-hub-pane="'+esc(hubPage)+'">'+(sub?hubPagePane(hubPage):hubMainPane())+'</div>';
  const title=$('modalTitle');if(title)title.textContent=sub?HUB_PAGES[hubPage]:'Pusat analisa';
  const header=title?.closest('.modal-header');let backBtn=$('hubBackBtn');
  if(sub&&header&&!backBtn){backBtn=document.createElement('button');backBtn.type='button';backBtn.id='hubBackBtn';backBtn.className='hub-back-btn';backBtn.setAttribute('aria-label','Kembali ke Pusat analisa');backBtn.innerHTML='<span aria-hidden="true">←</span>';header.insertBefore(backBtn,title);backBtn.onclick=()=>hubBack()}
  if(!sub&&backBtn)backBtn.remove();
  header?.classList.toggle('hub-sub-header',sub);
  root.scrollTop=0;const m=root.closest('.modal');if(m)m.scrollTop=0;
  const t=root.querySelector('#hubBuySellToggle');if(t){t.checked=buySellVisible?.()===true;t.onchange=e=>{setBuySellVisible?.(e.target.checked);renderHub(root)}}
  if(hubPage==='signal'&&signals)refreshSignalTab(root);
 }
 function hubRoot(){const r=$('modalBody');return r&&r.querySelector('#analysisHub')&&!$('modalBackdrop').classList.contains('hidden')?r:null}
 function hubGo(page){
  const root=hubRoot();if(!root)return;
  if(page!=='main'&&hubPage==='main'&&isMobileLayout()&&history.state?.twSheet){try{history.pushState({...history.state,twSheetDepth:2,twHubSub:true},'')}catch{}}
  hubPage=page;renderHub(root);
 }
 function hubBack(){if(isMobileLayout()&&history.state?.twHubSub){history.back();return}hubGo('main')}
 // Dipanggil oleh listener popstate global (app.js) sebelum sheet ditutup. true = back ditangani.
 window.twSheetBack=()=>{if(hubPage!=='main'&&hubRoot()){hubPage='main';renderHub(hubRoot());return true}if(paperEdit&&paperOpenSheet()){paperEditClose();return true}return false};
 function analysis(){
  hubPage='main';
  openModal('Pusat analisa','<div id="analysisHub" data-hub-page="main"></div>',root=>{
   root.onclick=e=>{
    if(e.target.closest('#hubBackBtn'))return;
    const indicator=e.target.closest('[data-hub-indicator]');if(indicator){toggleIndicator(indicator.dataset.hubIndicator);renderHub(root);return}
    if(e.target.closest('#hubNewAlert')){closeModal();click('alertBtn');return}
    if(e.target.closest('#hubOpenAlerts')){closeModal();setRight('alerts');return}
    if(e.target.closest('#hubOpenCalendar')){closeModal();if(isMobileLayout()){document.querySelector('[data-mobile-nav=explore]')?.click();setTimeout(()=>document.querySelector('[data-explore-tab=economy]')?.click(),60)}else setRight('calendar');return}
    if(e.target.closest('#hubOpenTechnical')){closeModal();technical();return}
    const sigRow=e.target.closest('[data-sig-focus]');if(sigRow&&!e.target.closest('.pill-row')&&signals){const row=lastSigRows.find(x=>x.id===sigRow.dataset.sigFocus);if(row){closeModal();signals.focus(row)}return}
    const b=e.target.closest('[data-hub-action]');if(!b)return;const id=b.dataset.hubAction;
    const page=hubPageOf(id);if(page){hubGo(page);return}
    closeModal();hubAction(id)};
   root.onchange=e=>{
    if(e.target.matches('[data-sig-method]')){signals.updateSettings({methods:{...signals.settings().methods,[e.target.dataset.sigMethod]:e.target.checked}});refreshSignalTab(root);return}
    if(e.target.id==='sigConfluence'){signals.updateSettings({confluence:e.target.value});refreshSignalTab(root);return}
    if(e.target.id==='sigRr'){signals.updateSettings({rr:e.target.value});refreshSignalTab(root);return}
   };
   renderHub(root);
   return ()=>{hubPage='main';$('hubBackBtn')?.remove();document.querySelector('.modal-header.hub-sub-header')?.classList.remove('hub-sub-header')};
  })
 }
 // Paper trading sheet. Prices come only from the live chart feed / watchlist tickers.
 let paperForm={side:'buy',type:'market',price:'',qty:'0.01',leverage:1,sl:'',tp:''};
 const money=n=>Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
 const signed=n=>(n>=0?'+':'−')+money(Math.abs(n));
 const signedUsd=n=>{const v=Math.abs(n)<0.005?0:n;return (v<0?'-$':'+$')+money(Math.abs(v))};
 const PENCIL='<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="M14 7l3 3"/></svg>';
 const editBtn=(kind,id)=>'<button type="button" class="paper-edit-btn" data-paper-edit="'+kind+':'+esc(id)+'" title="Edit TP/SL" aria-label="Edit">'+PENCIL+'</button>';
 // Edit Posisi inside the same Trading simulasi sheet (sub-page with ←, ✕ closes, Android back → list first).
 let paperEdit=null; // {kind,id}
 function paperEditOpen(kind,id){
  const root=paperOpenSheet();if(!root||!paper.editSpec)return;
  const spec=paper.editSpec(kind,id);if(!spec){toast('Posisi tidak ditemukan','error');return}
  if(!paperEdit&&isMobileLayout()&&history.state?.twSheet){try{history.pushState({...history.state,twSheetDepth:2,twPaperSub:true},'')}catch{}}
  paperEdit={kind,id};
  const pane=root.querySelector('#paperEditPane');pane.innerHTML=positionEditHtml(spec);root.classList.add('pe-mode');
  bindPositionEdit(pane,{...spec,onSave:patch=>{spec.save(patch);paperEditBack()},onCancel:()=>paperEditBack()});
  const title=$('modalTitle');if(title)title.textContent='Edit Posisi';
  const header=title?.closest('.modal-header');
  if(header&&!$('paperBackBtn')){const b=document.createElement('button');b.type='button';b.id='paperBackBtn';b.className='hub-back-btn';b.setAttribute('aria-label','Kembali ke Trading simulasi');b.innerHTML='<span aria-hidden="true">←</span>';header.insertBefore(b,title);b.onclick=()=>paperEditBack();header.classList.add('hub-sub-header')}
  root.scrollTop=0;const m=root.closest('.modal');if(m)m.scrollTop=0;
 }
 function paperEditClose(){
  paperEdit=null;const root=paperOpenSheet();
  if(root){root.classList.remove('pe-mode');const pane=root.querySelector('#paperEditPane');if(pane)pane.innerHTML=''}
  $('paperBackBtn')?.remove();document.querySelector('.modal-header.hub-sub-header')?.classList.remove('hub-sub-header');
  const title=$('modalTitle');if(title&&root)title.textContent='Trading simulasi';
  paperRefresh();
 }
 function paperEditBack(){if(isMobileLayout()&&history.state?.twPaperSub){history.back();return}paperEditClose()}
 function paperOpenSheet(){return !$('modalBackdrop').classList.contains('hidden')&&$('paperSheet')}
 function paperRefresh(){
  const root=paperOpenSheet();if(!root)return;
  const acc=paper.account(),sum=paper.summary(),price=paper.priceOf(state.symbol),name=marketInfo(state.symbol).symbol||state.symbol.split(':').at(-1);
  root.querySelector('#paperStats').innerHTML=[['Saldo',money(sum.balance)],['Equity',money(sum.equity)],['P&L terbuka',signed(sum.openPnl),sum.openPnl>=0?'up':'down'],['Margin bebas',money(sum.freeMargin)]].map(([k,v,c])=>'<div><span>'+k+'</span><strong class="'+(c||'')+'">'+v+'</strong></div>').join('');
  root.querySelector('#paperQuote').innerHTML='<strong>'+esc(name)+'</strong><span>'+(price?esc(paper.format(price,state.symbol)):'Harga live belum tersedia')+'</span>';
  for(const b of root.querySelectorAll('[data-paper-side]')){b.disabled=!price;b.querySelector('small').textContent=price?paper.format(price,state.symbol):'–'}
  root.querySelector('#paperOpenCount').textContent=String(acc.positions.length);
  root.querySelector('#paperOpenList').innerHTML=acc.positions.map(p=>{const mark=paper.priceOf(p.symbol),pnl=mark?unrealizedPnl(p,mark):null,sym=marketInfo(p.symbol).symbol||p.symbol.split(':').at(-1);return '<div class="paper-row"><div><strong>'+esc(sym)+' <em class="'+(p.side==='buy'?'up':'down')+'">'+(p.side==='buy'?'LONG':'SHORT')+'</em> '+esc(p.qty)+(p.leverage>1?' · '+p.leverage+'x':'')+'</strong><small>Entry '+esc(paper.format(p.entry,p.symbol))+' → '+(mark?esc(paper.format(mark,p.symbol)):'–')+(p.sl!==null?' · SL '+esc(paper.format(p.sl,p.symbol)):'')+(p.tp!==null?' · TP '+esc(paper.format(p.tp,p.symbol)):'')+'</small></div><div class="paper-row-actions"><b class="paper-row-pnl '+(pnl===null?'':pnl>=0?'up':'down')+'">'+(pnl===null?'–':signedUsd(pnl))+'</b>'+editBtn('position',p.id)+'<button type="button" class="paper-close-btn" data-paper-close="'+esc(p.id)+'">Tutup</button></div></div>'}).join('')||'<p class="settings-note">Belum ada posisi terbuka.</p>';
  const pendEl=root.querySelector('#paperPendingList');
  if(pendEl)pendEl.innerHTML=(paper.orders?paper.orders():[]).map(o=>{const sym=marketInfo(o.symbol).symbol||o.symbol.split(':').at(-1);return '<div class="paper-row"><div><strong>'+esc(sym)+' '+esc(o.type.replace('_',' ').toUpperCase())+' '+esc(o.qty)+'</strong><small>Harga '+esc(paper.format(o.price,o.symbol))+(o.sl!==null?' · SL '+esc(paper.format(o.sl,o.symbol)):'')+(o.tp!==null?' · TP '+esc(paper.format(o.tp,o.symbol)):'')+'</small></div><div class="paper-row-actions"><b class="paper-row-pnl muted">menunggu</b>'+editBtn('order',o.id)+'<button type="button" class="paper-close-btn" data-paper-cancel-order="'+esc(o.id)+'">Batal</button></div></div>'}).join('')||'<p class="settings-note">Belum ada order tertunda.</p>';
  const hist=acc.history.slice(-20).reverse();
  root.querySelector('#paperHistory').innerHTML=hist.map(h=>{const sym=marketInfo(h.symbol).symbol||h.symbol.split(':').at(-1);return '<div class="paper-row paper-row-history"><div><strong>'+esc(sym)+' <em class="'+(h.side==='buy'?'up':'down')+'">'+(h.side==='buy'?'LONG':'SHORT')+'</em> '+esc(h.qty)+'</strong><small>'+esc(paper.format(h.entry,h.symbol))+' → '+esc(paper.format(h.exit,h.symbol))+' · '+({sl:'Stop loss',tp:'Take profit',manual:'Manual'}[h.reason]||esc(h.reason))+'</small></div><b class="'+(h.pnl>=0?'up':'down')+'">'+signed(h.pnl)+'</b></div>'}).join('')||'<p class="settings-note">Belum ada riwayat.</p>';
  // Ringkasan TP/SL: sisi yang kosong → "Belum diatur" (tidak dihitung terhadap 0).
  const estEl=root.querySelector('#paperFormEst');
  if(estEl){const {tick}=Number.isFinite(price)&&price>0?positionTick(state.symbol,price):{tick:null};
   estEl.textContent=paperLevelSummary({price,qty:paperForm.qty,side:paperForm.side,tp:paperForm.tp,sl:paperForm.sl,tick,pnlAt:level=>unrealizedPnl({side:paperForm.side,qty:Number(paperForm.qty)||0,entry:price,leverage:1},level),money})}
  const bs=root.querySelector('#paperSheetBuySell');if(bs)bs.checked=buySellVisible?.()===true;
 }
 // Tab Jurnal & WR (mobile): statistik dari jurnal tersimpan, kosong → 0 / '–' jujur.
 async function renderPaperJournal(){
  const root=paperOpenSheet();if(!root)return;
  const filter=root.querySelector('#paperJournalFilter')?.value||'all';
  const {stats,entries}=await paper.journal(filter);
  const stEl=root.querySelector('#paperJournalStats'),listEl=root.querySelector('#paperJournalList');
  if(!stEl||!listEl)return;
  stEl.innerHTML=[['Win Rate',stats.total?stats.winRate.toFixed(1)+'%':'–'],['Net PnL','$'+money(stats.net)],['Profit Factor',stats.profitFactor===Infinity?'∞':stats.total?stats.profitFactor.toFixed(2):'–'],['Total Trade',String(stats.total)],['Rata-rata RR',stats.avgRR===null?'–':stats.avgRR.toFixed(2)]].map(([k,v])=>'<div class="result-stat"><span>'+k+'</span><b>'+v+'</b></div>').join('');
  listEl.innerHTML=entries.slice().reverse().map(e=>'<div class="journal-row"><div><strong>'+esc(marketInfo(e.symbol).symbol||e.symbol)+' '+(e.side==='buy'?'LONG':'SHORT')+'</strong><small>Entry '+esc(paper.format(e.entry,e.symbol))+' → Exit '+esc(paper.format(e.exit,e.symbol))+' · '+esc(e.reasonLabel||e.reason)+' · '+(e.session==='replay'?'Bar Replay':'Live/Paper')+'</small></div><b class="'+(e.pnl>=0?'up':'down')+'">'+signed(e.pnl)+'</b><input type="text" class="journal-note" data-journal-note="'+esc(e.id)+'" placeholder="Catatan setup..." value="'+esc(e.note||'')+'"></div>').join('')||'Belum ada trade.';
 }
 function paperSheet(){
  showChart();
  const levers=PAPER_LEVERAGES.map(l=>'<option value="'+l+'"'+(Number(paperForm.leverage)===l?' selected':'')+'>'+l+'x</option>').join('');
  const types=[['market','Market'],['buy_limit','Buy Limit'],['sell_limit','Sell Limit'],['buy_stop','Buy Stop'],['sell_stop','Sell Stop']].map(([v,l])=>'<option value="'+v+'"'+(paperForm.type===v?' selected':'')+'>'+l+'</option>').join('');
  openModal('Trading simulasi','<div id="paperSheet"><div id="paperEditPane"></div><div class="paper-banner" title="Simulasi — bukan uang sungguhan. Tanpa spread, biaya, swap atau slippage.">Simulasi — bukan uang sungguhan</div><div class="paper-stats" id="paperStats"></div><div class="paper-quote" id="paperQuote"></div><div class="trade-tabs" role="tablist"><button type="button" class="trade-tab active" data-paper-tab="trade" role="tab">Trading</button><button type="button" class="trade-tab" data-paper-tab="journal" role="tab">Jurnal &amp; WR</button></div><div id="paperTabTrade"><div class="paper-form"><label>Tipe order<select id="paperFormType">'+types+'</select></label><label id="paperFormPriceWrap" class="'+(paperForm.type&&paperForm.type!=='market'?'':'hidden')+'">Harga order<input id="paperFormPrice" type="number" inputmode="decimal" step="any" placeholder="Harga" value="'+esc(paperForm.price||'')+'"></label><label>Qty (unit)<input id="paperFormQty" type="number" inputmode="decimal" min="0" step="any" placeholder="0.01" value="'+esc(paperForm.qty)+'"></label><label>Leverage<select id="paperFormLev">'+levers+'</select></label><div class="paper-level-row"><span class="paper-level-label">Stop loss</span><span class="stepper"><button type="button" class="step-btn" data-step-sl="-1" title="Turun 1 tick" aria-label="Stop loss turun 1 tick">−</button><input id="paperFormSl" type="number" inputmode="decimal" step="any" placeholder="Opsional" aria-label="Stop loss" value="'+esc(paperForm.sl)+'"><button type="button" class="step-btn" data-step-sl="1" title="Naik 1 tick" aria-label="Stop loss naik 1 tick">+</button></span></div><div class="paper-level-row"><span class="paper-level-label">Take profit</span><span class="stepper"><button type="button" class="step-btn" data-step-tp="-1" title="Turun 1 tick" aria-label="Take profit turun 1 tick">−</button><input id="paperFormTp" type="number" inputmode="decimal" step="any" placeholder="Opsional" aria-label="Take profit" value="'+esc(paperForm.tp)+'"><button type="button" class="step-btn" data-step-tp="1" title="Naik 1 tick" aria-label="Take profit naik 1 tick">+</button></span></div></div><div class="paper-est" id="paperFormEst"></div><div class="paper-actions"><button type="button" class="paper-sell" data-paper-side="sell">Jual / Short<small>–</small></button><button type="button" class="paper-buy" data-paper-side="buy">Beli / Long<small>–</small></button></div><div class="paper-actions"><label class="paper-toggle"><span>Tombol Beli/Jual</span><input type="checkbox" class="pill-switch" id="paperSheetBuySell" data-buysell-toggle></label><button type="button" class="mini-btn" id="paperCloseAllBtn">Tutup semua</button></div><div class="hub-heading">Posisi terbuka (<span id="paperOpenCount">0</span>)</div><div id="paperOpenList"></div><div class="hub-heading">Order tertunda</div><div id="paperPendingList"></div><div class="hub-heading">Riwayat</div><div id="paperHistory"></div><button type="button" class="paper-reset" id="paperResetBtn">Reset akun ke '+money(PAPER_DEFAULT_BALANCE)+'</button><p class="settings-note">Akun simulasi disimpan di browser ini saja. Harga dari feed chart yang aktif; P&amp;L dalam mata uang quote simbol tanpa konversi.</p></div><div id="paperTabJournal" class="hidden"><div class="journal-controls"><label>Sesi <select id="paperJournalFilter"><option value="all">Semua</option><option value="live">Live/Paper</option><option value="replay">Bar Replay</option></select></label></div><div class="results-grid journal-stats" id="paperJournalStats"></div><div class="journal-list" id="paperJournalList">Belum ada trade.</div></div></div>',root=>{
   const read=()=>{paperForm={side:paperForm.side,type:root.querySelector('#paperFormType').value,price:root.querySelector('#paperFormPrice').value,qty:root.querySelector('#paperFormQty').value,leverage:Number(root.querySelector('#paperFormLev').value)||1,sl:root.querySelector('#paperFormSl').value,tp:root.querySelector('#paperFormTp').value}};
   root.oninput=read;root.onchange=e=>{read();if(e.target.id==='paperFormType'){root.querySelector('#paperFormPriceWrap').classList.toggle('hidden',paperForm.type==='market');if(paperForm.type!=='market'&&!paperForm.price){const last=paper.priceOf(state.symbol);if(last){paperForm.price=String(last);root.querySelector('#paperFormPrice').value=paperForm.price}}}if(e.target.id==='paperJournalFilter')renderPaperJournal();if(e.target.id==='paperSheetBuySell')setBuySellVisible?.(e.target.checked);const note=e.target.closest('[data-journal-note]');if(note)paper.saveJournalNote?.(note.dataset.journalNote,note.value);paperRefresh()};
   root.onclick=e=>{
    const tab=e.target.closest('[data-paper-tab]');
    if(tab){root.querySelectorAll('[data-paper-tab]').forEach(x=>x.classList.toggle('active',x===tab));root.querySelector('#paperTabTrade').classList.toggle('hidden',tab.dataset.paperTab!=='trade');root.querySelector('#paperTabJournal').classList.toggle('hidden',tab.dataset.paperTab!=='journal');if(tab.dataset.paperTab==='journal')renderPaperJournal();return}
    const step=e.target.closest('[data-step-sl],[data-step-tp]');
    if(step){read();const kind=step.dataset.stepSl!==undefined?'sl':'tp',dir=Number(step.dataset.stepSl??step.dataset.stepTp),input=root.querySelector(kind==='sl'?'#paperFormSl':'#paperFormTp'),base=Number(input.value)||paper.priceOf(state.symbol);if(!Number.isFinite(base))return;input.value=stepLevel(base,state.symbol,dir);read();paperRefresh();return}
    const side=e.target.closest('[data-paper-side]'),close=e.target.closest('[data-paper-close]'),clear=e.target.closest('[data-paper-clear-level]'),cancel=e.target.closest('[data-paper-cancel-order]');
    if(side){read();paperForm.side=side.dataset.paperSide;try{
     if(paperForm.type&&paperForm.type!=='market'){const price=Number(paperForm.price);if(!Number.isFinite(price))throw Error('Isi harga order tertunda');paper.placePending({symbol:state.symbol,type:paperForm.type,qty:Number(paperForm.qty),price,sl:paperForm.sl,tp:paperForm.tp,leverage:paperForm.leverage});toast('Order '+paperForm.type.replace('_',' ')+' dibuat','success')}
     else{paper.open({side:side.dataset.paperSide,qty:Number(paperForm.qty),leverage:paperForm.leverage,sl:paperForm.sl,tp:paperForm.tp});paperForm.sl='';paperForm.tp='';root.querySelector('#paperFormSl').value='';root.querySelector('#paperFormTp').value=''}
    }catch(err){toast(err.message,'error')}paperRefresh();return}
    const edit=e.target.closest('[data-paper-edit]');if(edit){const [kind,id]=edit.dataset.paperEdit.split(':');paperEditOpen(kind,id);return}
    if(e.target.closest('#paperEditPane'))return;
    if(close){paper.close(close.dataset.paperClose);paperRefresh();return}
    if(clear){const [id,kind]=clear.dataset.paperClearLevel.split(':');try{paper.modifyLevels(id,{[kind]:null})}catch(err){toast(err.message,'error')}paperRefresh();return}
    if(cancel){paper.cancelOrder(cancel.dataset.paperCancelOrder);paperRefresh();return}
    if(e.target.closest('#paperCloseAllBtn')){const closed=paper.closeAll();toast(closed.length?('Tutup semua: '+closed.length+' posisi ditutup'):'Tidak ada posisi','success');paperRefresh();return}
    if(e.target.closest('#paperResetBtn')){if(confirm('Reset akun simulasi? Semua posisi dan riwayat simulasi dihapus.')){paper.reset();paperRefresh()}}
   };
   paperEdit=null;paperRefresh();
   return ()=>{paperEdit=null;$('paperBackBtn')?.remove();document.querySelector('.modal-header.hub-sub-header')?.classList.remove('hub-sub-header')};
  })
 }
 // Pembesar Gulir Pemilih: overlay tengah layar saat drum-wheel digulir; disembunyikan saat settle/load.
 let magnifierTimer=null;
 function showWheelMagnifier(content){
  const root=$('wheelMagnifier');if(!root)return;
  $('wheelMagnifierIcon').textContent=content.icon||'•';
  $('wheelMagnifierCode').textContent=content.code||'';
  $('wheelMagnifierLabel').textContent=content.label||'';
  root.classList.add('on');root.setAttribute('aria-hidden','false');
  clearTimeout(magnifierTimer);magnifierTimer=setTimeout(hideWheelMagnifier,900);
 }
 function hideWheelMagnifier(){const root=$('wheelMagnifier');if(!root)return;clearTimeout(magnifierTimer);root.classList.remove('on');root.setAttribute('aria-hidden','true')}
 function wheelCenter(kind,value){
  // Tahap 5 — pembesar & getar pemilih mengikuti Pengaturan → Chart.
  const s=appSettings();
  if(s.chart.showWheelMagnifier)showWheelMagnifier(kind==='symbol'?magnifierForSymbol(value,marketInfo):magnifierForTimeframe(value));
  if(s.chart.wheelVibration){try{vibrateIfEnabled(globalThis.navigator,prefs())}catch{}}
 }
 // Bottom sheet mobile 3 posisi (src/draggable-bottom-sheet.js): 55% default, 95% penuh,
 // tutup saat digeser turun dari handle/header atau tap backdrop/chart di luar sheet.
 // Desktop tidak berubah: controller hanya dibuka saat layout mobile.
 let sheetController=null;
 function installSheetDrag(){
  const back=$('modalBackdrop'),modal=back.querySelector('.modal');
  sheetController=createDraggableBottomSheet({sheet:modal,backdrop:back,enabled:isMobileLayout,viewportHeight:()=>Math.round(back.getBoundingClientRect().height)||window.innerHeight,onClose:()=>{if(isMobileLayout())closeModal()}});
  // Modal dibuka dari banyak tempat (openModal di app.js): saat backdrop muncul di mobile,
  // buka sheet di posisi default 55% agar chart di atas tetap terlihat.
  new MutationObserver(()=>{
   if(isMobileLayout()&&!back.classList.contains('hidden'))sheetController.open('half');
  }).observe(back,{attributes:true,attributeFilter:['class']});
 }
 function listModal(title,items){openModal(title,'<div class="modal-list mobile-menu-list">'+items.map((it,i)=>'<button type="button" class="modal-symbol" data-mobile-menu="'+i+'"><strong>'+esc(it[0])+'</strong><span class="right-tag">›</span></button>').join('')+'</div>',root=>{root.onclick=e=>{const b=e.target.closest('[data-mobile-menu]');if(!b)return;const item=items[Number(b.dataset.mobileMenu)];if(item){closeModal();item[1]()}}})}
 function drawings(){showChart();ui.drawingToolsModal()}

 async function chooseCurrency(target){
  const base=quote;if(!base)return;
  const request=++quoteRequest;quoteAbort?.abort();
  if(target===base){setDisplay(null);return}
  const key=base+':'+target;let data=fxCache.get(key);
  try{
   if(!data||Date.now()-data.updatedAt>300000){
    const controller=new AbortController();quoteAbort=controller;const timeout=setTimeout(()=>controller.abort(),12000);
    try{
     const response=await fetch('https://api.coinbase.com/v2/exchange-rates?currency='+encodeURIComponent(base),{signal:controller.signal,cache:'no-store',headers:{accept:'application/json'}});
     if(!response.ok)throw Error('HTTP '+response.status);
     data=makeDisplay(base,target,readRate(await response.json(),base,target));fxCache.set(key,data);
    }finally{clearTimeout(timeout)}
   }
   if(request!==quoteRequest||base!==quote)return;
   setDisplay(data);toast('Skala tampilan: '+target+' (kurs referensi Coinbase)','success');
  }catch(e){if(request===quoteRequest)toast('Kurs '+base+' → '+target+' tidak tersedia. Skala tidak diubah.','error')}
 }
 function currencyModal(){
  if(!quote)return;
  const items=[[quote+' · Mata uang simbol',()=>chooseCurrency(quote)],...CURRENCIES.filter(c=>c!==quote).map(c=>[c,()=>chooseCurrency(c)])];
  listModal('Mata uang skala harga',items);
  const note=document.createElement('p');note.className='settings-note';note.textContent='Konversi tampilan memakai kurs referensi terbaru saat dipilih, bukan konversi historis per candle. Harga sumber, alert, indikator, dan backtest tidak diubah.';$('modalBody').prepend(note)
 }
 function install(){
  if(installed)return;installed=true;
  // Roda Simbol: favorit ∪ watchlist aktif saja (bukan seluruh katalog); simbol aktif tetap
  // terlihat walau bukan favorit. Roda Timeframe: timeframe favorit saja (sudah ada).
  // Tap item yang sudah terpilih membuka modal pencarian lengkap; chart baru dimuat setelah
  // jari dilepas (Load-on-Release di wheel(): choose hanya dipanggil di settle()).
  pairWheel=wheel($('mobilePairWheel'),{items:()=>wheelSymbolItems(prefs().favorites.symbols,state.watchlist,state.symbol),selected:()=>state.symbol,label:id=>marketInfo(id).symbol||id.split(':').at(-1),choose:id=>{showChart();updateSymbol(id)},open:()=>click('symbolBtn'),onCenter:v=>wheelCenter('symbol',v),onSettle:hideWheelMagnifier});
  tfWheel=wheel($('mobileTfWheel'),{items:()=>favoriteWheel(prefs().favorites.timeframes,state.tf,tf=>supportsTimeframe(state.symbol,tf,prefs().dataSource||'auto',marketInfo(state.symbol))),selected:()=>state.tf,label:tfLabel,choose:tf=>{if(supportsTimeframe(state.symbol,tf,prefs().dataSource||'auto',marketInfo(state.symbol))){showChart();updateTF(tf)}},open:()=>ui.timeframesModal(),onCenter:v=>wheelCenter('timeframe',v),onSettle:hideWheelMagnifier});
  $('mobileHeaderSymbol').onclick=()=>click('symbolBtn');
  $('mobileFavorite').onclick=()=>ui.toggleFavorite('symbols',state.symbol);
  $('mobileCurrency').onclick=currencyModal;
  $('mobileLegendToggle').onclick=()=>{const open=$('chartWindow').classList.toggle('mobile-info-open');$('mobileLegendToggle').setAttribute('aria-expanded',String(open))};
  $('mobileAuto').onclick=()=>{chart.autoScale();$('mobileAuto').setAttribute('aria-pressed','true')};
  $('mobileLog').onclick=()=>{const current=prefs().settings.priceScale;ui.setChartPreference('priceScale',current==='logarithmic'?'normal':'logarithmic')};
  $('mobileActions').addEventListener('click',e=>{const b=e.target.closest('[data-mobile-action]');if(!b)return;const id=b.dataset.mobileAction;if(id==='drawing')drawings();else if(id==='analysis')analysis();else if(id==='paper')paperSheet();else if(id==='focus'){const active=$('app').classList.toggle('mobile-focus');b.setAttribute('aria-pressed',String(active));chart.resize()}else click(id)});
  document.querySelector('.mobile-nav').addEventListener('click',e=>{const b=e.target.closest('[data-mobile-nav]');if(b)changePage(b.dataset.mobileNav)});
  $('mobilePanelBack').onclick=()=>showChart();
  $('mobileWatchFilters').onclick=e=>{const b=e.target.closest('[data-watch-filter]');if(!b)return;watchFilter=b.dataset.watchFilter;for(const el of $('mobileWatchFilters').querySelectorAll('button'))el.setAttribute('aria-pressed',String(el===b));updateWatchCount()};
  $('mobileExploreFilters').onclick=e=>{const b=e.target.closest('[data-explore-provider]');if(!b)return;exploreProvider=b.dataset.exploreProvider;for(const el of $('mobileExploreFilters').querySelectorAll('button'))el.setAttribute('aria-pressed',String(el===b));void loadExplore()};
  $('mobileExploreSearch').oninput=()=>{clearTimeout(exploreTimer);exploreSeq++;exploreController?.abort();exploreTimer=setTimeout(()=>loadExplore(),260)};
  explore=mountExplore({onOpenSymbol:id=>{updateSymbol(id);showChart()},onBroker:()=>connectBroker?.(),onAllSymbols:()=>{void loadExplore();setTimeout(()=>$('mobileExploreSearch')?.focus({preventScroll:true}),60)},isActive:()=>page==='explore',onOpenNews:(items,index)=>openNewsReader?.(items,index),getWatchlistCodes:()=>watchlistBaseCodes(state.watchlist,marketInfo)});
  $('mobileExploreRefresh').onclick=()=>loadExplore();$('mobileExploreMore').onclick=()=>{if(!exploreLoading)void loadExplore(true)};
  $('mobileExploreResults').onclick=e=>{const save=e.target.closest('[data-explore-save]'),open=e.target.closest('[data-explore-open]');if(save){const id=save.dataset.exploreSave;if(state.watchlist.includes(id)){toast('Simbol sudah di daftar pantau');return}if(state.watchlist.length>=60){toast('Maksimal 60 simbol','error');return}state.watchlist.push(id);persist();renderWatchlist();void refreshTickers();fillExplore();toast('Simbol ditambahkan','success')}else if(open){updateSymbol(open.dataset.exploreOpen);showChart()}};
  $('mobileMenuPage').onclick=e=>{const b=e.target.closest('[data-mobile-menu-action]');if(b)menuAction(b.dataset.mobileMenuAction)};
  // Komunitas: hanya pintasan ke data existing yang nyata (hotlist, berita, kalender, pusat analisa).
  $('mobileCommunityPage').onclick=e=>{const b=e.target.closest('[data-community-action]');if(!b)return;const id=b.dataset.communityAction;
   if(id==='analysis'){analysis();return}
   if(id==='hotlists')setRight('hotlists',true);
   else if(id==='news')setRight('news',true);
   else if(id==='calendar')setRight('calendar',true)};
  // Tahap 5 — Room Trabar Beta (UI + BroadcastChannel antar tab perangkat yang sama).
  $('mobileRoom')?.addEventListener('click',e=>{
   const b=e.target.closest('[data-room-action]');if(!b)return;
   const act=b.dataset.roomAction;
   if(act==='login'){loginModal();return}
   if(act==='create'){
    initRoomChannel();
    roomState=createRoom(roomState,{symbol:state.symbol,tf:state.tf});
    renderRoom();toast('Room '+roomState.room.code+' dibuat (mode lokal)');
   }else if(act==='join'){
    const code=$('mobileRoomCode').value;
    const {state:next,error}=joinRoom(roomState,code);
    if(error)return toast(error,'error');
    initRoomChannel();
    roomState=next;renderRoom();toast('Bergabung ke room '+roomState.room.code+' (mode lokal)');
   }else if(act==='leave'){
    roomState=leaveRoom(roomState);renderRoom();toast('Keluar dari room');
   }else if(act==='mic'){
    const res=toggleMic(roomState);
    roomState=res.state;renderRoom();
    if(res.error)toast(res.error,'error');
    else if(roomState.voice.mic)toast(ROOM_VOICE_STATUS);
   }else if(act==='send'){sendRoomChat()}
  });
  $('mobileRoomChatInput')?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();sendRoomChat()}});
  // Tahap 5 — Halaman Pengaturan.
  $('mobileSettingsBack').onclick=closeSettingsPage;
  $('mobileSettingsPage').addEventListener('click',e=>{
   const theme=e.target.closest('[data-settings-theme]');if(theme){const s=appSettings();s.theme=theme.dataset.settingsTheme;saveSettings(s);setAppTheme?.(s.theme);renderSettings();refreshMenu();return}
   const lang=e.target.closest('[data-settings-language]');if(lang){const s=appSettings();s.language=lang.dataset.settingsLanguage;saveSettings(s);renderSettings();if(s.language!=='id')toast('English baru sebagian diterjemahkan — sebagian string masih Bahasa Indonesia');return}
   if(e.target.closest('#settingsCopyEmail')){navigator.clipboard?.writeText(CONTACT_EMAIL).then(()=>toast('Email disalin','success')).catch(()=>toast('Tidak bisa menyalin','error'));return}
   if(e.target.closest('#settingsDeleteData')){deleteDataModal();return}
  });
  $('mobileSettingsPage').addEventListener('change',e=>{
   const input=e.target.closest('[data-settings-toggle]');if(!input)return;
   void setSettingsToggle(input.dataset.settingsToggle,input.checked);
  });
  applySettingsEffects(appSettings());
  $('mobileToolFavorites').onclick=e=>{const b=e.target.closest('[data-mobile-tool]');if(!b)return;if(b.dataset.mobileTool==='all')drawings();else drawingLayer.setTool(b.dataset.mobileTool);renderToolStrip()};
  window.addEventListener('tw:draw-tool',renderToolStrip);
  window.addEventListener('tw:paper',paperRefresh);
  installSheetDrag();
  window.addEventListener('tw:ui-render',schedule);
  const mq=window.matchMedia('(max-width: 760px)');previousMobile=mq.matches;
  mq.addEventListener?.('change',()=>{if(mq.matches&&!previousMobile){showChart(false);render()}else if(!mq.matches){showChart(false);if(display)setDisplay(null)}previousMobile=mq.matches});
  schedule();
 }
 return {install,render,showChart,currencyLabel,updateWatchCount,openSidebar:id=>showSidebar(id)};
}
