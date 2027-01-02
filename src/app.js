import {inputPrice,roundPrice,setUserPrecisionScope} from './price-format.js';
import {startCtraderLogin,ctraderAccounts,selectCtraderAccount} from './ctrader.js';
import {mountWorkspaceUI} from './workspace-ui.js';
import {mountMobileUI, isMobileLayout} from './mobile-ui.js';
import {mountAuth} from './auth-ui.js';
await window.lwcReady;
import {MARKETS,marketInfo,defaultWatchlist,displayNum,getCandles,subscribeMarket,fetchTickers,searchSymbols,storeMarketInfo,hydrateMarketInfo,legacyId,tickToCandle} from './market.js';
import {ema as emaSeries} from './indicators.js';
import {sndOptionsFromIndicators,migrateIndicatorState,catalogList,getDefinition,newInstance,instanceFromLegacy,enabledIds,findByAnyId,applyLegendAction,runInstance,chartModel,scriptSchema,legendLabel,substituteDefaults,makeCustomScript,LEGACY_IDS,MAX_INSTANCES,MAX_CUSTOM} from './indicator-registry.js';
import {runScript} from './script-engine.js';
import {mountIndicatorUI} from './indicator-ui.js';
import {ChartEngine} from './chart.js';
import {CHART_TYPES} from './chart-display.js';import {mountChartNav} from './chart-nav.js';import {mountChartTypeMenu} from './chart-type-menu.js';import {mountEconBadges} from './econ-badges.js';import {mountMultiChart} from './multi-chart.js';import {CHART_TYPE_LABEL,isTimeBased} from './chart-types.js';
import {DrawingLayer} from './drawings.js';
import {mountMobileDrawing} from './mobile-drawing.js';
import {TOOL_CATALOG,drawingStoreKey,migrateDrawingStore} from './drawing-model.js';
import {openDrawingProperties,composeChartSnapshot} from './drawing-ui.js';
import {EXAMPLE,compilePineSubset} from './pine.js';
import {emaBacktest} from './backtest.js';
import {SMC_ID,SMC_DEFAULTS,SMC_GROUPS,smcSettings,computeSMC} from './smc.js';
import {SMCOverlay} from './smc-overlay.js';
import {SESSION_ID,sessionSettings,sessionRanges,normalizeSessionSettings,minutesToHHMM,hhmmToMinutes,SESSION_KEYS} from './market-sessions.js';
import {SessionOverlay} from './session-overlay.js';
import {mountFloatingFavorites} from './floating-favorites.js';
import {PERIODS,fetchHotlists,fetchCalendar,fetchNews} from './market.js';
import {calendarDays,formatCalendarWhen,formatNewsMeta} from './explore-model.js';
import {normalizeCalendarFilters,filterCalendarEvents,impactTier,impactLabel,actualTone,actualText,valueText} from './calendar-panel-model.js';
import {RIGHT_PANELS,RIGHT_PANEL_IDS,normalizeRightPanel,rightPanel,rightViewId,stepRightPanel,railClick} from './right-panels-model.js';
import {createNotificationLog,connectionEvent} from './notifications-model.js';
import {dataWindowRows} from './data-window-model.js';
import {compactVolume} from './hotlists-model.js';
import {mountCopilot} from './ai-copilot-ui.js';
import {normalizeAccount,openPosition,closePosition,checkStops,resetAccount,accountSummary,unrealizedPnl,chartMarkers,styledChartMarkers,placePendingOrder,cancelPendingOrder,checkPending,closeAllPositions,modifyPositionLevels,nearestLevel,modifyPendingOrder,levelSideError} from './paper-trading.js';
import {mountPaperOverlay,overlayItems} from './paper-chart-overlay.js';
import {positionEditHtml,bindPositionEdit} from './position-edit.js';
import {stepLevel,ticksBetween,positionTick} from './position-model.js';
import {journalEntryFromTrade,journalStats,filterJournal,mergeJournalEntries} from './trading-journal.js';
import {mountBuySellWidget} from './buy-sell-widget.js';
import {WORKSPACE_KEY,normalizeWorkspaceState,allWorkspaces,addCustomWorkspace,renameWorkspace,duplicateWorkspace,deleteWorkspace,moveWorkspace,addWorkspaceWidget,removeWorkspaceWidget,moveWorkspaceWidget,focusWorkspaceWidget,workspaceWidgets,workspaceLayout,indicatorCountLabel,visibleRangeLabel,clockLabels} from './workspace-model.js';
import {currentChartSettings,getTradingDisplayPrefs,getChartTimezone} from './chart-settings-store.js';
import {mountChartSettingsOverlay} from './chart-settings-overlay.js';
import {dayChangePercent,pnlText,tickSizeFor,offsetLabel,zonedParts,formatClock,sessionFor} from './chart-settings-model.js';
import {anchor as drawAnchor,logicalAt,timeAt} from './drawing-model.js';
import {mountReplay} from './replay-ui.js';
import {loadInstrumentTickSize,startMarketFeed,fetchOlderCandles,mergeOlderCandles,canPageHistory,MAX_HISTORY_BARS,historyAlign,tfAvailability} from './market-data-service.js';
import {hybridStorage} from './hybrid-storage.js';
import {compactCalendarCard} from './calendar-mobile-model.js';
import {groupWatchlist,WATCHLIST_GROUP_MAP,watchlistBaseCodes,normalizeCollapsedGroups,toggleCollapsedGroup} from './watchlist-model.js';
import {filterNewsItems} from './news-reader-model.js';
import {mountNewsReader} from './news-reader-ui.js';
import {readAppSettings,writeAppSettings,resolveTheme} from './app-settings-model.js';
import {LAYOUTS_KEY} from './signal-layouts.js';
import {runSignalEngine,normalizeSignalSettings,SIGNAL_METHODS,evaluateOutcome,microBacktest,wrBadge,closedCandles} from './signal-engine.js';
import {createLayoutStore,SIGNAL_LAYOUT_NAME} from './signal-layouts.js';
import {seedRecentSignals,pickOverlaySignal,seedWrites,seedKey} from './signal-seed.js';
import {SignalOverlay} from './signal-overlay.js';
import {signalPaneHtml,refreshSignalPane,handleSignalPaneEvent} from './signal-panel.js';
import {detectSwingPivots,swingStructures,abcTriple,autoTrackPatch,patchMovesDrawing} from './swing-pivots.js';
import {NON_TIME_MESSAGE,insufficientMessage} from './auto-detect.js';
import {loadAutoFiboSettings,saveAutoFiboSettings,normalizeAutoFiboSettings,levelPrice,htfFor,createTouchAlert,createCrossAlert,fanPriceAt} from './auto-fibo.js';
import {scopeIdForType,eventInScope,categoriesForScopes,isFibScope,isPatternScope} from './auto-tool-scopes.js';
import {AutoFiboOverlay} from './auto-fibo-overlay.js';
import {detectPatterns,patternTrackPatch} from './auto-pattern.js';
import {AutoPatternOverlay} from './auto-pattern-overlay.js';
import {ScanAiOverlay,buildScanAiData} from './scan-ai-overlay.js';
import {detectSnDZones} from './snd-zones.js';
import {normalizeTf,tfSeconds,shortLabel,fullLabel,isSyntheticTf,isStreamTf,tfKind,parseTf} from './timeframes.js';
import {effectiveChartType} from './chart-types.js';
import {createHistoryPager} from './history-pager.js';
import {mountSourceMenu,sourceLabel} from './source-menu.js';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const safeLoad=()=>{try{return JSON.parse(localStorage.getItem('lumavun-supercharts-workspace')||'{}')}catch{return {}}};
const persist=()=>{try{localStorage.setItem('lumavun-supercharts-workspace',JSON.stringify(exportState()))}catch{}};
const old=safeLoad();
// Tahap 5 — "Ingat chart terakhir": bila toggle mati, simbol/timeframe kembali ke default.
const rememberLastChart=readAppSettings(localStorage).chart.rememberLastChart;
// Indicator instances ({instanceId, indicatorId, inputs, styles, hidden}) + user scripts; old `enabled` ids are migrated.
const indInit=migrateIndicatorState(old);
const state={symbol:rememberLastChart?(legacyId(old.symbol)||(location.hostname.endsWith('.vercel.app')?'BIQUOTE:XAUUSD':'BINANCE:BTCUSDT')):(location.hostname.endsWith('.vercel.app')?'BIQUOTE:XAUUSD':'BINANCE:BTCUSDT'),tf:rememberLastChart?(normalizeTf(old.tf)||'1d'):'1d',type:CHART_TYPES.includes(old.type)?old.type:'candles',theme:old.theme||'dark',watchlist:Array.isArray(old.watchlist)?old.watchlist.map(legacyId).filter(Boolean):defaultWatchlist,enabled:enabledIds(indInit.instances),indicators:indInit.instances,customScripts:indInit.customScripts,editorTarget:old.editorTarget&&typeof old.editorTarget==='object'?{indicatorId:String(old.editorTarget.indicatorId||'').slice(0,60),custom:!!old.editorTarget.custom,name:String(old.editorTarget.name||'').slice(0,80)}:null,smcSettings:smcSettings(old.smcSettings),pineCode:typeof old.pineCode==='string'?old.pineCode:EXAMPLE,drawings:migrateDrawingStore(typeof old.drawings==='object'&&old.drawings?old.drawings:{}).store,alerts:Array.isArray(old.alerts)?old.alerts:[],paper:normalizeAccount(old.paper,old.positions),source:'loading',wsStatus:'disconnected',marketState:'unknown',aggregated:false,lastRenderAt:0,marketNote:'',candles:[],fullCandles:[],custom:[],rightView:'watchlist',panel:'pine',replay:false,replayIndex:0,replayTimer:null,cancelSocket:null,reqId:0,compareSymbol:null,compareSeries:null,loading:false};
setUserPrecisionScope(state.symbol); // Chart Settings "Presisi" applies to the chart symbol only (src/price-format.js)
// Tahap 1 — Hybrid storage: cache candle ditulis ke IndexedDB (write-through) di loadMarket;
// Auto-Prune berjalan berkala untuk candle simbol/timeframe yang sudah tidak aktif.
// Feed provider tidak berubah: cache hanya pelengkap, kegagalan cache tidak pernah menggagalkan load.
const hybrid=hybridStorage();
hybrid.ready().then(()=>hybrid.startAutoPrune(()=>new Set([state.symbol+'|'+state.tf]))).catch(()=>{});
// Compatibility catalog (legacy ids + scripted catalog) for the favourites bar, mobile hub and object list.
const LEGACY_CATALOG=[{id:'ema9',name:'EMA 9',category:'trend',desc:'EMA 9'},{id:'ema21',name:'EMA 21',category:'trend',desc:'EMA 21'},{id:'sma20',name:'SMA 20',category:'trend',desc:'SMA 20'}];
const CATALOG=[];function refreshCatalog(){CATALOG.splice(0,CATALOG.length,...LEGACY_CATALOG,...catalogList(state.customScripts))}refreshCatalog();
const sym=()=>marketInfo(state.symbol);
// Timeframe availability for the current symbol + data-source choice (greys out toolbar / menu items with a reason).
function tfAvail(tf){let mode='auto';try{mode=ui.exportPrefs().dataSource||'auto'}catch{}return tfAvailability({id:state.symbol,tf,mode,info:sym()})}
// Chart type actually drawn: brick types / session profiles fall back to candles on tick and range intervals.
function applyChartType(){chart.setType(effectiveChartType(state.type,isSyntheticTf(state.tf)))}
function applyChartAxis(){chart.setTimeAxis({synthetic:isSyntheticTf(state.tf),seconds:tfKind(state.tf)==='second'});applyChartType()}
// "Live Stream" badge for tick / second / range intervals while bars are being collected.
let badgeRaf=0;
// Tick/second/range feeds can open several bars per second: coalesce full redraws (setData + indicators) to one per 300 ms.
let streamRenderTimer=0;
function scheduleStreamRender(id){if(streamRenderTimer)return;streamRenderTimer=setTimeout(()=>{streamRenderTimer=0;if(id!==state.reqId||!state.stream)return;state.lastRenderAt=Date.now();chart.setCandles(state.candles,{fit:false});applyIndicatorsLive();renderDetails();renderWatchlist();renderPositions()},300)}
function renderStreamBadgeSoon(){if(!badgeRaf)badgeRaf=requestAnimationFrame(()=>{badgeRaf=0;renderStreamBadge()})}
function renderStreamBadge(){
 const el=$('streamBadge');if(!el)return;
 const st=state.stream,on=Boolean(isStreamTf(state.tf)&&!state.loading&&state.source!=='error'&&st);
 el.classList.toggle('hidden',!on);if(!on)return;
 const closed=st.closed||state.marketState==='closed';
 el.classList.toggle('closed',closed);
 el.innerHTML=closed?'<b>Pasar tutup</b> · tick tidak mengalir · '+st.bars+' bar dari riwayat':'<i></i><b>Live Stream</b> • Merekam pergerakan real-time · <span>'+(st.count===null?'':st.count.toLocaleString('id-ID')+' tick · ')+st.bars+' bar</span>';
}
const pct=n=>`${n>=0?'+':''}${n.toFixed(2)}%`;
const nf=(n,d=2)=>Number(n).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const cache={};
// Chart Settings → Peringatan → "Sembunyikan notifikasi otomatis": off = toasts stay until clicked.
function toast(message,type='',ms=3800,onClick=null){const root=$('toastContainer');const el=document.createElement('div');el.className=`toast ${type}`;el.textContent=message;root.appendChild(el);const sticky=!currentChartSettings().alerts.autoHideToast;if(sticky){el.classList.add('toast-sticky');el.title='Klik untuk menutup'}if(sticky||onClick)el.addEventListener('click',()=>{el.remove();onClick?.()});if(!sticky)setTimeout(()=>el.remove(),Number(ms)>0?Number(ms):3800)}
// Trading → "Hanya tampilkan notifikasi penolakan": confirmations of simulated orders are silenced, errors still show.
function tradeToast(message,type){if(getTradingDisplayPrefs().rejectOnly&&type!=='error')return;toast(message,type)}
function exportState(){return{version:1,symbol:state.symbol,tf:state.tf,type:state.type,theme:state.theme,watchlist:state.watchlist,enabled:state.enabled,indicators:state.indicators,customScripts:state.customScripts,editorTarget:state.editorTarget,smcSettings:state.smcSettings,pineCode:state.pineCode,drawings:state.drawings,alerts:state.alerts,positions:state.paper.positions,paper:state.paper,uiPrefs:ui.exportPrefs()};}
function download(content,name,mime='text/plain'){const blob=new Blob([content],{type:mime});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500)}
function toastSave(){persist();toast('Workspace tersimpan di perangkat ini','success')}
let multi=null;let replay=null; // multi-chart layout (src/multi-chart.js), mounted in boot()
const chart=new ChartEngine($('chartStage'),{getSymbol:()=>state.symbol,onMove:bar=>showLegend(bar||state.candles.at(-1)),tfSeconds:()=>tfSeconds(state.tf)||60});
const drawingLayer=new DrawingLayer(chart,{getKey:()=>drawingKey(),getTimeframe:()=>state.tf,onChange:()=>{if(drawingLayer.ready){state.drawings[drawingKey()]=drawingLayer.drawings;persist()}renderObjects();try{updateAutoFibo()}catch{/* before auto-fibo init */}},onToast:msg=>toast(msg)});
const ui=mountWorkspaceUI({state,chart,drawingLayer,marketInfo,CATALOG,toast,persist,renderWatchlist,updateSymbol,updateTF,toggleIndicator,openModal,closeModal,tfAvailability:tf=>tfAvail(tf),isMobile:()=>isMobileLayout(),
 // Tahap 5 — menu ••• watchlist: peringatan pada daftar & berita berdasarkan daftar pantau.
 onWatchlistAlert:()=>newAlertModal(),
 onWatchlistNews:()=>{newsWatchlistOnly=true;setRight('news',true);void loadNewsPanel(true)}});
const indUI=mountIndicatorUI({root:$('indicatorChips'),getState:()=>state,dispatch:(a,id)=>indicatorAction(a,id),openModal:(...a)=>openModal(...a),closeModal:()=>closeModal(),toast,prefs:()=>ui.exportPrefs(),toggleFavorite:id=>{const favs=ui.exportPrefs().favorites.indicators;const legacy=favs.filter(f=>f!==id&&LEGACY_IDS[f]?.indicatorId===id);if(legacy.length)legacy.forEach(f=>ui.toggleFavorite('indicators',f));else ui.toggleFavorite('indicators',id)},isMobile:()=>isMobileLayout()});
// One Signal facade shared by the mobile Pusat analisa page and the desktop Signal drawer.
const signalFacade={
  settings:()=>signalSettings,
  updateSettings(patch){signalSettings=normalizeSignalSettings({...signalSettings,...patch});saveSignalSettings();lastEngineBarTime=0;applyIndicators();void seedSignalsNow();return signalSettings},
  seed:()=>seedSignalsNow({force:true}),
  history:()=>refreshSignalHistory(),
  backtest:async methodId=>{const r=microBacktest(state.candles,methodId,signalSettings,{symbol:state.symbol,tf:state.tf,smcSettings:state.smcSettings,snd:sndOpts(),sensitivity:autoFiboSettings.sensitivity});return {...r,badge:wrBadge(r)}},
  // Riwayat: tap kartu = chart lompat ke sinyal itu + sematkan zona/box-nya di overlay
  // (menggantikan toggle lama "Tampilkan Snapshot"; master OFF / master ON melepas sematan).
  focus:row=>focusSignal(row,{pin:true}),
  snapshotSignalId:()=>pinnedSignal?.id||null,
  // Master switch header Signal + filter timeframe favorit Riwayat (pil dari pin timeframe pengguna).
  setMaster:on=>setSignalMaster(on),
  setHistoryTf:tf=>{signalSettings=normalizeSignalSettings({...signalSettings,historyTf:tf});saveSignalSettings();return signalSettings},
  favoriteTimeframes:()=>ui.exportPrefs().favorites.timeframes,
  overlaySignalId:()=>signalOverlay.signal?.id||null,
  countdown:()=>'',
  methods:Object.fromEntries(SIGNAL_METHODS.map(m=>[m.id,m])),
 };
const mobile=mountMobileUI({state,chart,ui,drawingLayer,marketInfo,updateSymbol,updateTF,openModal,closeModal,setRight,setPanel,toast,renderDetails,renderWatchlist,refreshTickers,persist,searchSymbols,CATALOG,toggleIndicator,paper:{account:()=>state.paper,priceOf:symbol=>paperPrice(symbol),summary:()=>accountSummary(state.paper,paperPrice),open:order=>paperOpen(order),close:id=>paperClose(id),reset:()=>paperReset(),format:(n,symbol)=>displayNum(n,symbol),
 placePending:order=>placePendingOrder(state.paper,order,paperPrice),
 orders:()=>state.paper.orders,
 cancelOrder:id=>{cancelPendingOrder(state.paper,id);paperChanged()},
 closeAll:()=>{const last=paperPrice(state.symbol);if(!last)return [];const closed=closeAllPositions(state.paper,state.symbol,last,{reason:'manual'});journalTradesLive(closed);paperChanged();renderJournal();return closed},
 modifyLevels:(id,patch)=>{modifyPositionLevels(state.paper,id,patch);paperChanged()},
 editSpec:(kind,id)=>paperEditSpec(kind,id),
 journal:async filter=>{let entries=[];try{const idb=await hybridStorage().listJournal();entries=mergeJournalEntries(idb,state.paper.history||[],[])}catch{entries=mergeJournalEntries([],state.paper.history||[],[])}const shown=filterJournal(entries,filter);return {stats:journalStats(shown),entries:shown}},
 saveJournalNote:async (id,note)=>{try{const idb=await hybridStorage().listJournal();const base=idb.find(x=>x.id===id)||mergeJournalEntries([],state.paper.history||[],[]).find(x=>x.id===id);if(base)await hybridStorage().saveJournal({...base,note})}catch(e){toast('Gagal menyimpan catatan: '+e.message,'error')}}},
 setBuySellVisible,buySellVisible:()=>getTradingDisplayPrefs().controls==='buysell',connectBroker:()=>connectBroker(),symbolDetail:()=>symbolDetailModal(),technical:()=>technicalModal(),
 signals:signalFacade,
 // Tahap 5 — Menu & Pengaturan mobile.
 notificationHistory:()=>notifications.list(),
 markNotificationsRead:()=>notifications.markAllRead(),
 openNewsReader:(items,index)=>newsReader.openReader(items,index),
 applyRoomSync:({symbol,tf})=>{if(symbol&&symbol!==state.symbol)updateSymbol(symbol);if(tf&&tf!==state.tf)updateTF(tf)},
 setAppTheme:themeId=>setAppThemePreference(themeId),
 getAppSettings:()=>readAppSettings(localStorage),
 saveAppSettings:settings=>writeAppSettings(localStorage,settings),
 getProfileStats:async()=>{
  let journal=[],signals=[];
  try{journal=await hybrid.listJournal(500)}catch{}
  try{signals=await hybrid.listSignals(null,500)}catch{}
  const stats=journalStats(journal);
  let layouts=0;try{layouts=Object.keys(JSON.parse(localStorage.getItem(LAYOUTS_KEY)||'{}')).length}catch{}
  return {journal:journal.length,journalWinRate:Math.round(stats.winRate),signals:signals.length,layouts};
 },
 exportWorkspace,
 shareApp:async()=>{
  const data={title:'Tradingwise',text:'Tradingwise — workspace charting oleh LUMAVUN',url:location.href};
  try{if(navigator.share){await navigator.share(data);return true}throw new Error('no-share')}
  catch{try{await navigator.clipboard.writeText(location.href);toast('Tautan aplikasi disalin','success');return true}catch{toast('Tidak bisa membagikan di perangkat ini','error');return false}}
 },
});
drawingLayer.onSelect=renderObjects;
drawingLayer.onEdit=id=>openDrawingProperties(drawingLayer,id,{openModal,closeModal,toast});
const smcOverlay=new SMCOverlay(chart,$('smcOverlay'));
const sessionOverlay=new SessionOverlay(chart,$('sessionOverlay'));
// Tahap 4 — Signal Engine + Layout Signal: state sinyal, layout manager (localStorage) dan overlay snapshot.
const SIGNAL_SETTINGS_KEY='tradingwise-signals-v1';
function loadSignalSettings(){try{return normalizeSignalSettings(JSON.parse(localStorage.getItem(SIGNAL_SETTINGS_KEY)||'{}'))}catch{return normalizeSignalSettings({})}}
let signalSettings=loadSignalSettings();
function saveSignalSettings(){try{localStorage.setItem(SIGNAL_SETTINGS_KEY,JSON.stringify(signalSettings))}catch{}}
const layoutStore=createLayoutStore(localStorage);
const SIGNAL_LABEL=Object.fromEntries(SIGNAL_METHODS.map(m=>[m.id,m.label]));
const signalOverlay=new SignalOverlay(chart,$('signalOverlay'),{format:v=>displayNum(v,state.symbol),methodLabel:id=>SIGNAL_LABEL[id]||id,isVisible:()=>signalOverlayAllowed(),scaleWidth:()=>{try{return chart.engine?.chart?.priceScale('right').width()||60}catch{return 60}}});

// ---- Auto-Detect Fibo (chunk 1) + Pattern master (chunk 2): shared swing pivots, own overlay ----
// Recompute on candle close / symbol / TF change (applyIndicators cadence); forming candle never
// moves confirmed pivots. Replay: pivots from revealed candles only. Brick/tick/range: hidden.
let autoFiboSettings=loadAutoFiboSettings(localStorage);
const autoFiboOverlay=new AutoFiboOverlay(chart,$('autoFiboOverlay'),{format:v=>displayNum(v,state.symbol),isVisible:()=>signalOverlayAllowed(),scaleWidth:()=>{try{return chart.engine?.chart?.priceScale('right').width()||60}catch{return 60}}});
const autoFiboTouch=createTouchAlert();
const autoCrossAlerts={fan:createCrossAlert(),trendline:createCrossAlert(),channel:createCrossAlert()};
const autoPatternOverlay=new AutoPatternOverlay(chart,$('autoPatternOverlay'),{format:v=>displayNum(v,state.symbol),isVisible:()=>signalOverlayAllowed(),scaleWidth:()=>{try{return chart.engine?.chart?.priceScale('right').width()||60}catch{return 60}}});
let autoFiboKey='',autoPatternKey='',autoFiboHtf={key:'',data:null,note:'',at:0};
// Scan AI (30 Des, koreksi observasi Charting): state TERPISAH dari master
// Signal. Aktif = toolbar Saran + ikon saran pill; klik ikon menambahkan
// drawing solid permanen, ikon diganti saran berikutnya; hover/long-press
// kartu penjelasan. Matikan: toolbar+ikon hilang, drawing tetap.
const SCAN_AI_KEY='tradingwise-scan-ai-v1';
let scanAiState=(()=>{try{const v=JSON.parse(localStorage.getItem(SCAN_AI_KEY)||'{}');return{on:v.on===true,mode:v.mode==='mendalam'?'mendalam':'normal'}}catch{return{on:false,mode:'normal'}}})();
function saveScanAiState(){try{localStorage.setItem(SCAN_AI_KEY,JSON.stringify(scanAiState))}catch{}}
function scanAiTrendText(){
 const cs=autoFiboCandles();if(cs.length<21)return'';
 const a=cs.at(-21).close,b=cs.at(-1).close;if(!a)return'';
 const pct=(b-a)/Math.abs(a)*100;
 return 'Tren '+String(state.tf).toUpperCase()+': '+(pct>=0?'naik ':'turun ')+Math.abs(pct).toFixed(2)+'% (20 candle)';
}
const scanAiOverlay=new ScanAiOverlay(chart,$('scanAiOverlay'),$('scanAiIcons'),$('scanAiBar'),$('scanAiCard'),{
 format:v=>displayNum(v,state.symbol),isVisible:()=>signalOverlayAllowed(),
 scaleWidth:()=>{try{return chart.engine?.chart?.priceScale('right').width()||60}catch{return 60}},
 mode:scanAiState.mode,
 currentPrice:()=>state.candles.at(-1)?.close,
 trendText:scanAiTrendText,
 onAccept:ev=>acceptScanSuggestion(ev),
 onAcceptAll:list=>{let n=0;for(const ev of [...list])if(acceptScanSuggestion(ev,{quiet:true}))n++;if(n)toast(n+' saran ditambahkan ke grafik','success')},
 onMode:mode=>{scanAiState.mode=mode;saveScanAiState();scanAiOverlay.setMode(mode);scanAiKey='';updateScanAi(true)},
 onClose:()=>{setScanAi(false);toast('Scan AI ditutup — drawing yang ditambahkan tetap')},
 onAskAi:ev=>{
  setRight('copilot');
  const q='Jelaskan saran Scan AI "'+ev.label+'" ('+(ev.direction||'netral')+') pada '+state.symbol+' '+state.tf+
   (Number.isFinite(ev.price)?', level '+displayNum(ev.price,state.symbol):'')+
   (Number.isFinite(ev.target)?', target '+displayNum(ev.target,state.symbol):'')+
   '. Apa alasan pola ini, risiko invalidasinya, dan level kunci yang harus diperhatikan?';
  setTimeout(()=>{const input=$('aiInput');if(input){input.value=q;input.focus()}},60);
 }});
let scanAiKey='',scanAiCtx='';
function setScanAi(on){
 scanAiState.on=!!on;saveScanAiState();
 document.querySelectorAll('.scan-ai-btn').forEach(b=>{b.classList.toggle('on',scanAiState.on);b.setAttribute('aria-pressed',String(scanAiState.on))});
 scanAiKey='';updateScanAi(true);
}
function updateScanAi(force=false){
 if(!scanAiState.on||!signalOverlayAllowed()){scanAiOverlay.clear();scanAiKey='';return}
 const candles=autoFiboCandles();
 if(candles.length<10){scanAiOverlay.clear();return}
 const ctx=state.symbol+'|'+state.tf;
 if(ctx!==scanAiCtx){scanAiCtx=ctx;scanAiOverlay.resetAccepted()}
 const last=candles.at(-1);
 const key=[ctx,last.time,candles.length,autoFiboSettings.sensitivity,scanAiState.mode].join('|');
 if(!force&&key===scanAiKey){scanAiOverlay.render();return}
 scanAiKey=key;
 // Normal: jendela 160 candle. Mendalam: 320 candle + riwayat pola lebih
 // dalam, sehingga saran lebih banyak/lebih jauh.
 const deep=scanAiState.mode==='mendalam';
 const win=candles.slice(deep?-320:-160),off=candles.length-win.length;
 const shiftPt=p=>p?{...p,index:p.index+off}:p;
 const {pivots}=detectSwingPivots(win,{sensitivity:autoFiboSettings.sensitivity});
 const events=detectPatterns(win,{sensitivity:autoFiboSettings.sensitivity,
  settings:{direction:'all',closeLock:true,categories:{candlestick:true,classic:true,harmonic:true,liquidity:true,gap:true,compression:true,trendline:true,score:true}},history:deep?3:2})
  .map(ev=>({...ev,startIndex:ev.startIndex+off,endIndex:ev.endIndex+off,
   points:(ev.points||[]).map(shiftPt),markers:(ev.markers||[]).map(shiftPt),
   lines:(ev.lines||[]).map(l=>({from:shiftPt(l.from),to:shiftPt(l.to),dash:l.dash})),
   zones:(ev.zones||[]).map(z=>({...z,fromIndex:z.fromIndex+off,toIndex:z.toIndex+off}))}));
 scanAiOverlay.setData(buildScanAiData(candles,{pivots:pivots.map(shiftPt),events,maxQueue:deep?40:30}));
}
// Klik ikon saran = Tambahkan ke grafik: drawing SOLID permanen sistem
// drawing existing (tersimpan per simbol, bisa dipilih/dihapus user).
function acceptScanSuggestion(ev,{quiet=false}={}){
 if(!ev||!drawingLayer.ready)return false;
 const cs=state.candles,fmt=v=>displayNum(v,state.symbol);
 const at=(i,price)=>drawAnchor(cs,Math.max(0,Math.min(cs.length+60,i)),price);
 const style={color:'#f5a623',fill:'#f5a623',width:2,opacity:.13,dash:'solid'};
 let added=0;
 const addDraw=(type,pts,text='')=>{const item=drawingLayer.make(type,pts);item.style={...style};if(text)item.text=text.slice(0,60);if(type==='fibo')item.fib={...(item.fib||{}),showText:true,textPos:'top-left'};if(drawingLayer.add(item))added++};
 if(ev.kind==='fib'&&ev.fib){
  addDraw('fibo',[at(ev.fib.a.index,ev.fib.a.price),at(ev.fib.b.index,ev.fib.b.price)],'Fibonacci');
 }else{
  const zone=ev.zone||(ev.zones?.[0]?{top:ev.zones[0].top,bottom:ev.zones[0].bottom}:null);
  if(zone&&Number.isFinite(zone.top)&&Number.isFinite(zone.bottom)){
   addDraw('rectangle',[at(ev.startIndex,zone.top),at(ev.endIndex+40,zone.bottom)],ev.label);
   addDraw('horizontal',[at(ev.startIndex,zone.top)],'Resistance '+fmt(zone.top));
   addDraw('horizontal',[at(ev.startIndex,zone.bottom)],'Support '+fmt(zone.bottom));
  }
  for(const l of ev.lines||[])
   addDraw('trend',[at(l.from.index,l.from.price),at(l.to.index,l.to.price)],
    l.to.price>l.from.price?'Trendline resistance':'Trendline support');
  if(ev.points?.length>1)addDraw('polyline',ev.points.map(p=>at(p.index,p.price)),ev.label);
  if(Number.isFinite(ev.neckline))addDraw('horizontal',[at(ev.startIndex,ev.neckline)],(ev.direction==='bearish'?'Support ':'Resistance ')+fmt(ev.neckline));
  if(Number.isFinite(ev.target))addDraw('horizontal',[at(ev.startIndex,ev.target)],'Target '+fmt(ev.target));
  if(!added&&Number.isFinite(ev.price))addDraw('horizontal',[at(ev.endIndex,ev.price)],ev.label+' '+fmt(ev.price));
 }
 if(!added)return false;
 drawingLayer.select(null);
 scanAiOverlay.accept(ev.scanId);
 if(!quiet)toast('Ditambahkan ke grafik: '+ev.label,'success');
 return true;
}
let lastPatternEvents=[]; // Stage 3: confirmed pattern events on the active chart
function autoFiboCandles(){
 let list=state.candles;
 const until=state.replay?replay?.until():null;
 if(Number.isFinite(until))list=list.filter(c=>c.time<=until);
 return closedCandles(list);
}
// Pattern candles: close-lock ON = closed only (anti-repaint); OFF includes the forming
// candle, so last-bar patterns may flicker (labelled in the flyout). Replay: revealed only.
function autoPatternCandles(){
 let list=state.candles;
 const until=state.replay?replay?.until():null;
 if(Number.isFinite(until))list=list.filter(c=>c.time<=until);
 return autoFiboSettings.pattern.closeLock?closedCandles(list):list;
}
// Active Auto-Detect scopes = scopes of drawings whose per-drawing master is ON.
// Each scope renders ONLY its own functions; different tools coexist without
// cross-rendering (per-tool refactor).
function activeAutoScopes(){
 const set=new Set();
 for(const d of drawingLayer.drawings)if(d.autoDetect===true){const id=scopeIdForType(d.type);if(id)set.add(id)}
 return set;
}
function updateAutoPattern(force=false){
 updateScanAi(force);
 const s=autoFiboSettings;
 const active=[...activeAutoScopes()].filter(isPatternScope);
 if(!signalOverlayAllowed()||!active.length){autoPatternOverlay.clear();autoPatternKey='';lastPatternEvents=[];return}
 const candles=autoPatternCandles();
 if(candles.length<10){autoPatternOverlay.clear();lastPatternEvents=[];return}
 const last=candles.at(-1);
 const key=[state.symbol,state.tf,last.time,candles.length,s.pattern.closeLock?'':last.close,
  drawingLayer.drawings.filter(d=>d.autoDetect).map(d=>d.id).join(','),
  s.sensitivity,s.preset,s.history,JSON.stringify(s.pattern),JSON.stringify(s.tools),active.join(',')].join('|');
 if(!force&&key===autoPatternKey){autoPatternOverlay.render();return}
 autoPatternKey=key;
 const cats=categoriesForScopes(active,s.tools);
 const detected=detectPatterns(candles,{sensitivity:s.sensitivity,
  settings:{direction:s.pattern.direction,closeLock:s.pattern.closeLock,categories:cats},history:s.history});
 // Tag each event with the scope that owns it; trendline renders the main line
 // only, channel renders both lines — never each other's geometry.
 const events=[];
 for(const ev of detected){
  for(const scopeId of active){
   if(!eventInScope(ev,scopeId,s.tools[scopeId]))continue;
   const copy={...ev,scope:scopeId,showScore:s.tools[scopeId]?.score===true};
   if(scopeId==='trendline')copy.lines=(ev.lines||[]).slice(0,1);
   events.push(copy);
   break;
  }
 }
 lastPatternEvents=events;
 autoPatternOverlay.setData({events,preset:s.preset});
 // Breakout alerts: trendline/channel close crossing the snapped line (once + re-arm).
 const live=state.candles.at(-1)?.close,range=Math.abs(candles.at(-1).high-candles.at(-1).low)||1;
 for(const scopeId of ['trendline','channel']){
  const tg=s.tools[scopeId];
  if(!active.includes(scopeId)||!tg?.breakoutAlert)continue;
  const ev=events.filter(e=>e.scope===scopeId).at(-1);
  const line=scopeId==='channel'?ev?.lines?.[1]||ev?.lines?.[0]:ev?.lines?.[0];
  if(!line)continue;
  const span=line.to.index-line.from.index;if(!span)continue;
  const linePrice=line.from.price+(line.to.price-line.from.price)*((candles.length-1-line.from.index)/span);
  if(autoCrossAlerts[scopeId].update(live,linePrice,range*10)){
   const msg='Harga menembus '+(scopeId==='channel'?'batas Parallel Channel':'garis Trendline')+' ('+displayNum(linePrice,state.symbol)+') · '+(sym().symbol||state.symbol)+' '+shortLabel(state.tf);
   toast('🔔 '+msg,'success',6000);
   try{logEvent({kind:'alert',level:'info',title:'Auto Detect: breakout '+(scopeId==='channel'?'Channel':'Trendline'),detail:msg})}catch{}
  }
 }
}
async function refreshAutoFiboHtf(){
 const tf=htfFor(tfSeconds(state.tf));
 if(!tf){autoFiboHtf={key:'none',data:null,note:'Timeframe ini sudah tinggi — tidak ada swing HTF di atasnya.',at:Date.now()};return}
 const key=state.symbol+'|'+tf;
 if(autoFiboHtf.key===key&&Date.now()-autoFiboHtf.at<5*60*1000)return;
 autoFiboHtf={key,data:autoFiboHtf.data,note:'Memuat swing HTF '+shortLabel(tf)+'…',at:Date.now()};
 try{
  const data=await getCandles(state.symbol,tf);
  if(autoFiboHtf.key!==key)return;
  const closed=closedCandles(data.candles||[]);
  const {pivots}=detectSwingPivots(closed,{sensitivity:autoFiboSettings.sensitivity});
  const highs=pivots.filter(x=>x.type==='high'),lows=pivots.filter(x=>x.type==='low');
  autoFiboHtf={key,data:highs.length&&lows.length?{high:highs.at(-1).price,low:lows.at(-1).price,label:shortLabel(tf)}:null,
   note:highs.length&&lows.length?'Swing HTF '+shortLabel(tf)+' aktif di chart (garis putus-putus).':'Swing HTF '+shortLabel(tf)+' belum terbentuk.',at:Date.now()};
 }catch{
  if(autoFiboHtf.key===key)autoFiboHtf={key,data:null,note:'Data HTF '+shortLabel(tf)+' tidak tersedia saat ini — garis HTF disembunyikan.',at:Date.now()};
 }
 updateAutoFibo(true);
}
// Per-drawing Auto Detect master (••• > ✨ Auto Detect [Smart] >): ON drawings snap to and
// track the latest swing; the overlay features render while at least one fib drawing is ON.
// Visual controls + function toggles stay shared global prefs. Replay never mutates anchors.
// Snap patch for one auto drawing: fib scopes + legacy pattern types via swing
// pivots/finder; pattern scopes via their own detector's latest event.
function autoPatchFor(d,candles){
 const scopeId=scopeIdForType(d.type);
 if(scopeId&&isPatternScope(scopeId)){
  const list=autoFiboSettings.pattern.closeLock?candles:autoPatternCandles();
  return patternTrackPatch(scopeId,list,{sensitivity:autoFiboSettings.sensitivity,
   direction:autoFiboSettings.pattern.direction,closeLock:autoFiboSettings.pattern.closeLock,
   tools:autoFiboSettings.tools,history:autoFiboSettings.history})?.patch||null;
 }
 return autoTrackPatch(d,candles,{sensitivity:autoFiboSettings.sensitivity,range:chart.visibleLogicalRange?.()});
}
function trackAutoDrawings(candles){
 if(state.replay)return;
 for(const d of drawingLayer.drawings){
  if(d.autoDetect!==true||d.locked)continue;
  const patch=autoPatchFor(d,candles);
  if(patch&&patchMovesDrawing(d,patch))drawingLayer.update(d.id,patch,{keepAuto:true,history:false});
 }
}
function setDrawingAutoDetect(d,on){
 if(!d)return false;
 if(!on){drawingLayer.update(d.id,{autoDetect:false});updateAutoFibo(true);return true}
 if(d.locked||drawingLayer.lockAll){toast('Objek dikunci.');return false}
 if(!signalOverlayAllowed()){toast(NON_TIME_MESSAGE,'',3000);return false}
 const patch=autoPatchFor(d,autoFiboCandles());
 if(!patch){toast(insufficientMessage(d.type),'',3000);return false}
 if(!drawingLayer.update(d.id,{...patch,autoDetect:true}))return false;
 toast('✨ Auto Detect aktif · mengikuti Swing High/Low terbaru','success',3000);
 updateAutoFibo(true);return true;
}
function setAutoFiboSettings(next){
 const prevSensitivity=autoFiboSettings.sensitivity;
 autoFiboSettings=normalizeAutoFiboSettings(next);
 // Sensitivitas Pivot dibagi dengan metode Signal Fibo+Pattern -> seed ulang bila berubah.
 if(autoFiboSettings.sensitivity!==prevSensitivity)void seedSignalsNow();
 saveAutoFiboSettings(localStorage,autoFiboSettings);
 autoFiboTouch.reset();Object.values(autoCrossAlerts).forEach(a=>a.reset());autoFiboKey='';autoPatternKey='';updateAutoFibo(true);
}
function updateAutoFibo(force=false){
 const s=autoFiboSettings;
 const active=activeAutoScopes();
 const fibScopes=[...active].filter(isFibScope);
 if(!signalOverlayAllowed()){autoFiboOverlay.clear();autoFiboKey='';updateAutoPattern(force);return}
 const candles=autoFiboCandles();
 if(candles.length<10){autoFiboOverlay.clear();updateAutoPattern(force);return}
 trackAutoDrawings(candles);
 updateAutoPattern(force);
 if(!fibScopes.length){autoFiboOverlay.clear();autoFiboKey='';return}
 const last=candles.at(-1);
 const key=[state.symbol,state.tf,last.time,candles.length,drawingLayer.drawings.filter(d=>d.autoDetect).map(d=>d.id).join(','),
  s.sensitivity,s.preset,s.history,JSON.stringify(s.tools),fibScopes.join(','),autoFiboHtf.key,autoFiboHtf.data?.high??''].join('|');
 if(!force&&key===autoFiboKey){autoFiboOverlay.render();return}
 autoFiboKey=key;
 const {pivots}=detectSwingPivots(candles,{sensitivity:s.sensitivity});
 const structures=swingStructures(pivots,s.history);
 if(!structures.length){autoFiboOverlay.clear();return}
 const scopes=Object.fromEntries(fibScopes.map(id=>[id,s.tools[id]]));
 let zones=[],fvgs=[];
 if(scopes.fibRetracement?.confluence||scopes.fibExtension?.confluence){
  try{const z=detectSnDZones(candles,sndOpts());zones=z.active||[];fvgs=zones.map(x=>x.fvg).filter(Boolean)}catch{}
 }
 if(scopes.fibRetracement?.htf)void refreshAutoFiboHtf();
 autoFiboOverlay.setData({structures,abc:abcTriple(pivots),settings:s,scopes,zones,fvgs,
  htf:scopes.fibRetracement?.htf?autoFiboHtf.data:null,lastClose:last.close});
 const st=structures.at(-1),live=state.candles.at(-1)?.close;
 // Alert sentuh level krusial (Fib Retracement saja): sekali per sentuhan, re-arm.
 if(scopes.fibRetracement?.alert){
  const level=levelPrice(st,s.alertLevel);
  if(autoFiboTouch.update(live,level,st.range)){
   const msg='Harga menyentuh level Fibo '+s.alertLevel+' ('+displayNum(level,state.symbol)+') · '+(sym().symbol||state.symbol)+' '+shortLabel(state.tf);
   toast('🔔 '+msg,'success',6000);
   try{logEvent({kind:'alert',level:'info',title:'Auto-Fibo: sentuh '+s.alertLevel,detail:msg})}catch{}
  }
 }
 // Alert Breakout Fan (Fib Fan saja): close menembus garis fan terdekat.
 if(scopes.fibFan?.fanAlert){
  const ratios=[[.382,scopes.fibFan.fan382],[.5,scopes.fibFan.fan50],[.618,scopes.fibFan.fan618]].filter(([,on])=>on).map(([r])=>r);
  const idx=candles.length-1;
  const nearest=ratios.map(r=>({r,price:fanPriceAt(st,r,idx)})).filter(x=>Number.isFinite(x.price))
   .sort((a,b)=>Math.abs(a.price-live)-Math.abs(b.price-live))[0];
  if(nearest&&autoCrossAlerts.fan.update(live,nearest.price,st.range)){
   const msg='Harga menembus garis Fib Fan '+nearest.r+' ('+displayNum(nearest.price,state.symbol)+') · '+(sym().symbol||state.symbol)+' '+shortLabel(state.tf);
   toast('🔔 '+msg,'success',6000);
   try{logEvent({kind:'alert',level:'info',title:'Auto-Fibo: breakout Fan '+nearest.r,detail:msg})}catch{}
  }
 }
}
// Mobile (<=760px) cursor placement, drawing-mode toolbar and floating drawing toolbar
// (shared with desktop). Auto Detect lives in its ••• submenu — no standalone entry point.
mountMobileDrawing({layer:drawingLayer,chart,ui,isMobile:isMobileLayout,toast,openPicker:()=>document.querySelector('#mobileActions [data-mobile-action="drawing"]')?.click(),openObjects:()=>mobile.openSidebar('objects'),toggleFocus:()=>document.querySelector('#mobileActions [data-mobile-action="focus"]')?.click(),
 autoDetect:{settings:()=>autoFiboSettings,htfNote:()=>autoFiboHtf.note,onSettings:setAutoFiboSettings,setMaster:setDrawingAutoDetect}});
let signalHistory=[];
let signalSeen=new Set();
let lastEngineBarTime=0;
let pinnedSignal=null; // Riwayat card tap: signal pinned on the active chart overlay
let pendingSnapshotScroll=null; // {time} — focus once the requested symbol/TF has loaded
let lastSeedKey='',seedRun=0;
async function refreshSignalHistory(){try{signalHistory=(await hybrid.listSignals()).slice().sort((a,b)=>(b.time??0)-(a.time??0))}catch{signalHistory=[]}return signalHistory}
function showSignalPopup(sig){
 const old=document.querySelector('.signal-popup');old?.remove();
 const el=document.createElement('div');el.className='signal-popup';
 const badge=sig.backtest?esc(wrBadge(sig.backtest).text):'';
 el.innerHTML=`<h4><span class="dir ${sig.side>0?'long':'short'}">${sig.side>0?'▲ LONG':'▼ SHORT'}</span> ${esc(sig.symbol)} · ${esc(sig.tf)}</h4><div class="sig-meta">${esc(SIGNAL_LABEL[sig.method]||sig.method)} · ${badge} · Entry ${esc(displayNum(sig.entry,sig.symbol))}</div><div class="sig-actions"><button type="button" class="primary" data-act="plot">Plot</button><button type="button" data-act="dismiss">Tutup</button></div>`;
 el.querySelector('[data-act="plot"]').onclick=()=>{el.remove();focusSignal(sig,{pin:true})};
 el.querySelector('[data-act="dismiss"]').onclick=()=>el.remove();
 document.body.appendChild(el);
 setTimeout(()=>el.remove(),7000);
}
async function updateSignalOutcomes(closed){
 const rows=await refreshSignalHistory();
 for(const row of rows){
  if(row.status&&row.status!=='open')continue;
  if(!Number.isFinite(row.entry)||!Number.isFinite(row.sl)||!Number.isFinite(row.tp))continue;
  const out=evaluateOutcome(row,closed);
  if(out.status==='open')continue;
  try{await hybrid.saveSignal({...row,status:out.status,outcomeAt:Date.now(),outcomeBar:out.bar,outcomeTime:out.time})}catch{}
  // Auto-drawn signal that just hit TP/SL/Invalid → off the chart (only Aktif signals are auto-drawn);
  // a signal the user tapped in Riwayat / pinned stays and shows its outcome.
  if(signalOverlay.signal?.id===row.id){if(overlayUserChosen||pinnedSignal?.id===row.id)signalOverlay.setSignal({...signalOverlay.signal,status:out.status,outcomeTime:out.time});else signalOverlay.clear()}
 }
 await refreshSignalHistory();
}
async function runSignalEngineNow(){
 if(!signalMasterOn())return; // master OFF: jeda pemindaian live + update outcome
 const closed=closedCandles(state.candles);
 const lastClosed=closed.at(-1);if(!lastClosed)return;
 if(lastClosed.time===lastEngineBarTime){signalOverlay.render();return}
 lastEngineBarTime=lastClosed.time;
 await updateSignalOutcomes(closed);
 const ctx={symbol:state.symbol,tf:state.tf,smcSettings:state.smcSettings,snd:sndOpts(),sensitivity:autoFiboSettings.sensitivity};
 const result=runSignalEngine(state.candles,{...signalSettings,...ctx},ctx);
 // runSignalEngine mengembalikan array (dulu dibaca sebagai result.signals → crash). Hanya sinyal pada
 // 2 candle tertutup terakhir yang dianggap baru (popup + simpan); sinyal historis cukup ditandai terlihat.
 const found=Array.isArray(result)?result:(Array.isArray(result?.signals)?result.signals:[]);
 const freshFrom=closed.length-2;
 for(const sig of found){
  if(signalSeen.has(sig.id))continue;signalSeen.add(sig.id);
  if(!(sig.bar>=freshFrom))continue;
  sig.symbol=sig.symbol||state.symbol;sig.tf=sig.tf||state.tf;
  const back=microBacktest(state.candles,sig.method,signalSettings,{symbol:state.symbol,tf:state.tf,smcSettings:state.smcSettings,snd:sndOpts(),sensitivity:autoFiboSettings.sensitivity});
  sig.backtest={wr:back.winRate,total:back.total,wins:back.wins,rr:signalSettings.rr,lowSample:back.total<10};
  try{await hybrid.saveSignal({id:sig.id,symbol:sig.symbol,tf:sig.tf,time:sig.time,engine:'signal',side:sig.side,method:sig.method,entry:sig.entry,sl:sig.sl,tp:sig.tp,invalid:sig.invalid,bar:sig.bar,reason:sig.reason,backtest:sig.backtest,status:'open',snapshot:false})}catch{}
  refreshSignalHistory();showSignalPopup(sig);
  if(!pinnedSignal&&anySignalMethodOn()){overlayUserChosen=false;signalOverlay.setSignal({...sig,status:'open'})}
 }
 signalOverlay.render();
}
// ---- signalOverlayLayer: signals drawn straight on the active chart (no separate layout) ----
// S&D zones for the Signal Engine come from the S&D indicator's own options (single source of truth).
function sndOpts(){return sndOptionsFromIndicators(state.indicators,state.customScripts)}
let overlayUserChosen=false; // true when the overlay shows a signal the user tapped/pinned (may be Hit TP/SL)
function anySignalMethodOn(){return Object.values(signalSettings.methods).some(Boolean)}
function signalMasterOn(){return signalSettings.master!==false}
// Master switch header Signal. OFF: jeda pemindaian (live + seeding), overlay sinyal langsung
// dibersihkan (termasuk sematan Riwayat; gambar manual pengguna tidak disentuh), pilihan metode/
// Mode Confluence/RR dipertahankan. ON: sematan dilepas lalu pindai ulang + gambar Aktif terbaru.
function setSignalMaster(on){
 signalSettings=normalizeSignalSettings({...signalSettings,master:!!on});saveSignalSettings();
 pinnedSignal=null;overlayUserChosen=false;lastSeedKey='';lastEngineBarTime=0;
 if(!on){seedRun++;signalOverlay.clear();return signalSettings}
 void seedSignalsNow({force:true});
 return signalSettings;
}
function signalOverlayAllowed(){return isTimeBased(state.type)&&!isSyntheticTf(state.tf)}
// Seed RIWAYAT SINYAL from the loaded candles when a method turns ON or the symbol/TF changes while ON.
async function seedSignalsNow({force=false}={}){
 if(!signalMasterOn())return []; // master OFF: jangan pindai, jangan sentuh overlay (kartu Riwayat boleh dilihat manual)
 if(!anySignalMethodOn()){signalOverlay.clear();lastSeedKey='';return []}
 if(state.loading||!state.candles.length||!signalOverlayAllowed())return [];
 const key=seedKey({symbol:state.symbol,tf:state.tf,settings:signalSettings,snd:sndOpts(),sensitivity:autoFiboSettings.sensitivity});
 if(!force&&key===lastSeedKey)return [];
 lastSeedKey=key;const run=++seedRun,symbol=state.symbol,tf=state.tf;
 await new Promise(r=>setTimeout(r,0)); // let the UI paint first
 if(run!==seedRun||symbol!==state.symbol||tf!==state.tf)return [];
 const ctx={symbol,tf,smcSettings:state.smcSettings,snd:sndOpts(),sensitivity:autoFiboSettings.sensitivity};
 let seeded=[];try{seeded=seedRecentSignals(state.candles,signalSettings,ctx)}catch(e){console.warn('Signal seed:',e.message);return []}
 const stored=await refreshSignalHistory();
 for(const row of seedWrites(seeded.map(s=>({id:s.id,symbol,tf,time:s.time,engine:'signal',side:s.side,method:s.method,methods:s.methods,entry:s.entry,sl:s.sl,tp:s.tp,invalid:s.invalid,bar:s.bar,reason:s.reason,status:s.status,outcomeBar:s.outcomeBar,outcomeTime:s.outcomeTime,seeded:true,snapshot:false})),stored)){try{await hybrid.saveSignal(row)}catch{}}
 for(const s of seeded)signalSeen.add(s.id);
 await refreshSignalHistory();
 if(run!==seedRun)return seeded;
 if(!pinnedSignal||pinnedSignal.symbol!==symbol||pinnedSignal.tf!==tf){const pick=pickOverlaySignal(seeded);overlayUserChosen=false;signalOverlay.setSignal(pick?{...pick,symbol,tf}:null)}
 window.dispatchEvent(new CustomEvent('tw:signals-seeded',{detail:{count:seeded.length}}));
 return seeded;
}
// Focus the active chart on a signal (Riwayat card tap / popup Plot): switch symbol/TF if needed, scroll to its
// candle, draw zone + R:R box. pin=true keeps it on the overlay until another card/master switch replaces it.
function focusSignal(row,{pin=false}={}){
 if(!row)return;
 if(pin)pinnedSignal=row;
 overlayUserChosen=true;
 const sameSymbol=!row.symbol||row.symbol===state.symbol,sameTf=!row.tf||row.tf===state.tf;
 signalOverlay.setSignal(row);
 if(!sameSymbol||!sameTf){pendingSnapshotScroll={time:row.time};if(!sameSymbol)updateSymbol(row.symbol);if(!sameTf)updateTF(row.tf);return}
 scrollToSignal(row.time);
}
function scrollToSignal(time){
 const i=state.candles.findIndex(c=>c.time===time);
 if(i<0){toast('Candle sinyal belum dimuat — geser chart ke kiri untuk memuat data lama');return}
 try{chart.showLast(Math.max(40,state.candles.length-i+30))}catch{}
}
// Layout Signal (separate read-only layout) removed 2026-12-10: signals draw on the active chart instead.
// Leftover 'Layout Signal (Baca Saja)' files from older versions are deleted at boot; personal layout files stay.
function purgeLegacySignalLayouts(){try{for(const l of layoutStore.list())if(l.name===SIGNAL_LAYOUT_NAME||l.readOnly)layoutStore.remove(l.id)}catch{}}
// Tahap 2 — Floating mini-toolbar alat gambar favorit: bisa digeser di atas chart,
// posisi tersimpan (rasio) di hybrid light store Tahap 1 (widgetPositions).
const floatingBar=mountFloatingFavorites({stage:$('chartStage'),
 getTools:()=>ui.exportPrefs().favorites.tools.filter(id=>TOOL_CATALOG[id]),
 getVisible:()=>ui.exportPrefs().showDrawingFavorites,
 onPick:id=>drawingLayer.setTool(id),
 onOpenAll:()=>ui.drawingToolsModal(),
 onHide:()=>ui.setDrawingFavoritesVisible(false),
 loadPosition:()=>{try{return hybrid.light.get('widgetPositions','drawingFavorites',null)}catch{return null}},
 savePosition:pos=>{try{hybrid.light.set('widgetPositions','drawingFavorites',pos)}catch{}}});
window.addEventListener('tw:ui-render',()=>floatingBar.render());
// Floating zoom / scroll / reset pill at the bottom centre of the chart (desktop, shows on hover).
mountChartNav({stage:$('chartStage'),chart});
// Economic news badges: High/Medium /api/calendar events of the active pair's currencies, one badge per bar.
const econBadges=mountEconBadges({stage:$('chartStage'),chart,futureOnly:()=>currentChartSettings().events.futureOnly,getUntil:()=>replay?.until(),getSymbol:()=>state.symbol,getCandles:()=>state.candles,periodSec:()=>tfSeconds(state.tf)||60,openCalendar:()=>{if(isMobileLayout()){document.querySelector('[data-mobile-nav=explore]')?.click();setTimeout(()=>document.querySelector('[data-explore-tab=economy]')?.click(),60)}else setRight('calendar')}});
const csOverlay=mountChartSettingsOverlay({stage:$('chartStage'),chart,getSymbol:()=>state.symbol,getCandles:()=>state.candles,periodSec:()=>tfSeconds(state.tf)||60,
 getMonths:()=>{const t=parseTf(state.tf);return t?.kind==='month'?t.n:0},getIntervalLabel:()=>shortLabel(state.tf),getAlerts:()=>state.alerts,getPaper:()=>state.paper,
 getEconItems:()=>econBadges.items,onPlus:price=>newAlertModal(price),toast,openNews:url=>openNewsUrl(url),getUntil:()=>replay?.until()??null,getReplayAccount:()=>replay?.account?.()??null});
// Chart Settings saved or previewed → everything outside chart.applyOptions (legend, overlays, paper lines, badges).
window.addEventListener('tw:chart-settings',()=>{applyLegendSettings();drawingLayer?.render?.();replay?.render();econBadges.invalidate?.();csOverlay.settingsChanged();if(state.paper)renderPositions();if(state.candles?.length)showLegend(state.candles.at(-1));renderTradeControls()});
const typeMenu=mountChartTypeMenu({button:$('chartTypeBtn'),getType:()=>state.type,onSelect:type=>selectChartType(type),isMobile:isMobileLayout,openModal,closeModal});
{const setTool=drawingLayer.setTool.bind(drawingLayer);drawingLayer.setTool=(tool,...rest)=>{if(tool!=='pointer'&&isSyntheticTf(state.tf)){toast('Alat gambar tidak tersedia di timeframe tick/rentang (sumbu bukan waktu)');return setTool('pointer',...rest)}if(tool!=='pointer'&&!isTimeBased(state.type)){toast('Alat gambar butuh tipe chart berbasis waktu (mis. Candle)');return setTool('pointer',...rest)}return setTool(tool,...rest)}}
// Chart data source picker (Auto / Binance / Deriv / Biquote) on the existing header label + mobile badge.
const sourceMenu=mountSourceMenu({anchors:[$('legendExchange'),$('mobileMarketBadge')],
 getState:()=>({id:state.symbol,tf:state.tf,info:sym(),mode:ui.exportPrefs().dataSource||'auto',active:state.dataSource,note:state.sourceNotes||''}),
 onSelect:mode=>{if((ui.exportPrefs().dataSource||'auto')===mode)return;ui.setLayout('dataSource',mode);toast('Sumber data: '+({auto:'Auto (Real-Time)',binance:'Feed Crypto',deriv:'Feed Forex & Logam',biquote:'Feed Multi-Pasar'}[mode]||mode));loadMarket({fit:false})}});
// Close live sockets when leaving the page; reopen if the page comes back from the back/forward cache.
addEventListener('pagehide',()=>stopSocket());
addEventListener('pageshow',e=>{if(e.persisted)loadMarket({fit:false})});
chart.engine.onSize=()=>{drawingLayer.renderSoon();paperOverlay?.render();csOverlay.render();smcOverlay.render();sessionOverlay.render();signalOverlay.render();autoFiboOverlay.render();autoPatternOverlay.render();scanAiOverlay.render();econBadges.render();replay?.render()};
chart.engine.onVisible=range=>{drawingLayer.render();paperOverlay?.render();csOverlay.render();smcOverlay.render();sessionOverlay.render();signalOverlay.render();autoFiboOverlay.render();autoPatternOverlay.render();scanAiOverlay.render();econBadges.render();replay?.render();historyPager.onRange(range??chart.visibleLogicalRange())};
// Infinite historical scroll: older candles load when the chart is dragged near its left edge (Binance / Deriv).
const historyPager=createHistoryPager({
 getCandles:()=>state.candles,getRange:()=>chart.visibleLogicalRange(),isPaused:()=>state.replay||state.loading||!chart.isLW,maxBars:MAX_HISTORY_BARS,
 loadPage:({provider,id,tf,info,oldest,signal})=>fetchOlderCandles({provider,id,tf,info,oldest,signal}),
 apply:(older,ctx)=>{
  if(ctx.id!==state.symbol||ctx.tf!==state.tf||state.replay)return undefined;
  const {merged,added}=mergeOlderCandles(older,state.candles,{align:historyAlign(ctx.provider,ctx.tf)});
  if(added<=0&&merged===state.candles)return 0;
  const prev=state.candles.length;state.candles=merged;state.fullCandles=[...merged];
  const shift=merged.length-prev;
  if(state.compareSeries&&shift>0)state.compareSeries.values=[...Array(shift).fill(null),...state.compareSeries.values].slice(-merged.length);
  chart.prependCandles(merged,shift);applyIndicators();
  return Math.max(0,shift);
 }
});
// Bar Replay (src/replay-ui.js): one UTC cursor across timeframes, own replay-trading account (namespace 'replay').
replay=mountReplay({state,chart,stage:$('chartStage'),area:$('chartWindow'),button:$('replayBtn'),toast:(m,t,ms)=>toast(m,t,ms),setPanel:n=>setPanel(n),applyIndicators:()=>applyIndicators(),renderDetails:()=>renderDetails(),renderHeader:()=>renderHeader(),loadMarket:o=>loadMarket(o),sym:()=>sym(),formatPrice:v=>displayNum(v,state.symbol),round:v=>roundPrice(v,state.symbol,Number.isInteger(sym()?.digits)?sym().digits:undefined),
 fetchOlder:o=>fetchOlderCandles(o),mergeOlder:(older,current,provider,tf)=>mergeOlderCandles(older,current,{align:historyAlign(provider,tf)}).merged,canPage:(provider,tf)=>canPageHistory(provider,tf),dataProvider:()=>state.dataSource||sym().provider,isMulti:()=>Boolean(multi&&multi.layout!=='1')});
// Drawings belong to the symbol, not to symbol+timeframe, so they survive timeframe switches (old buckets are migrated on load).
function drawingKey(){return drawingStoreKey(state.symbol)}
function stopSocket(){if(state.cancelSocket){state.cancelSocket();state.cancelSocket=null}}
function stopReplay(){replay?.exit()}
function showLegend(bar){if(!bar)return;const time=$('drawingDataTime'),values=$('drawingDataValues');if(time&&values){time.textContent=new Date(bar.time*1000).toLocaleString();renderDataWindow(bar);values.textContent='O '+chart.formatPrice(bar.open)+'  ·  H '+chart.formatPrice(bar.high)+'  ·  L '+chart.formatPrice(bar.low)+'  ·  C '+chart.formatPrice(bar.close)+'  ·  Vol '+(Number.isFinite(bar.volume)?nf(bar.volume,2):'–')} const change=(bar.close/bar.open-1)*100,color=change>=0?'up':'down';$('oVal').textContent=chart.formatPrice(bar.open);$('hVal').textContent=chart.formatPrice(bar.high);$('lVal').textContent=chart.formatPrice(bar.low);$('cVal').textContent=chart.formatPrice(bar.close);$('chgVal').textContent=`${pct(change)}`;for(const id of ['oVal','hVal','lVal','cVal','chgVal'])$(id).className=color;
 const vol=$('volVal');if(vol)vol.textContent=Number.isFinite(bar.volume)?compactVolume(bar.volume):'–';
 const lc=$('legendChange');if(lc){const d=bar.close-bar.open;lc.textContent=(d>=0?'+':'')+chart.formatPrice(d)+' · '+Math.abs(change).toFixed(2)+'%';lc.className='legend-change '+(change>=0?'up':'down')}const dc=$('dayChgVal');if(dc){const v=dayChangePercent(state.candles,getChartTimezone(),tfSeconds(state.tf)||60);dc.textContent=v===null?'':'Hari ini '+pct(v);dc.className='cs-daychg '+(v===null?'':v>=0?'up':'down')}}
// Baris status toggles → classes on #chartLegend (CSS hides parts), title symbol vs description, logo letter.
function applyLegendSettings(){const leg=$('chartLegend');if(!leg)return;const st=currentChartSettings().statusLine,meta=sym();
 const flags={logo:st.logo,title:st.title,status:st.marketStatus,ohlc:st.ohlc,chg:st.barChange,vol:st.volume,daychg:st.dayChange,indtitle:st.indTitle,indinputs:st.indInputs,indvalues:st.indValues,bg:st.bg};
 for(const [k,v] of Object.entries(flags))leg.classList.toggle('cs-no-'+k,!v);leg.style.setProperty('--cs-legend-bg-pct',st.bgOpacity+'%');
 $('legendTitle').textContent=(meta.symbol||state.symbol)+' '+(meta.name&&meta.name!==meta.symbol?meta.name:'');
 const logo=$('legendLogo');if(logo){logo.textContent=meta.icon||(meta.symbol||'?').slice(0,1);logo.style.background=meta.provider==='BINANCE'?'#dda743':'#8e85da'}
 const cur=$('priceCurrency');if(cur)cur.classList.toggle('hidden',currentChartSettings().scales.currencyUnit==='hidden')}
function renderDataWindow(bar){const root=$('dataWindowTable');if(!root)return;const rows=dataWindowRows(bar,chart.lines||[],{formatPrice:v=>chart.formatPrice(v),formatVolume:v=>compactVolume(v)});const next=rows.map(r=>'<div class="dw-row'+(r.group?' dw-ind':'')+'" role="row"><span role="cell">'+(r.color?'<i style="background:'+esc(r.color)+'"></i>':'')+esc(r.label)+'</span><b role="cell" class="'+esc(r.tone||'')+'">'+esc(r.value)+'</b></div>').join('');if(root.dataset.markup!==next){root.dataset.markup=next;root.innerHTML=next}}
function renderHeader(){
 const meta=sym(),provider=meta.provider,display=meta.symbol||state.symbol;
 $('currentSymbol').textContent=display;$('legendTitle').textContent=display+' '+(meta.name&&meta.name!==display?meta.name:'');if(csOverlay.lastSymbol!==state.symbol){csOverlay.lastSymbol=state.symbol;csOverlay.symbolChanged()}$('legendInterval').textContent=state.tf.toUpperCase();renderSourceLabel();
 $('priceCurrency').textContent=mobile.currencyLabel()||meta.quoteAsset||'QUOTE';$('detailSymbol').textContent=display;$('detailName').textContent=meta.name;$('detailMarket').textContent=meta.market;
 $('detailTF').textContent=shortLabel(state.tf);$('detailLogo').textContent=meta.icon;$('detailLogo').style.background=provider==='BINANCE'?'#dda743':'#8e85da';
 document.title=`${display} ${shortLabel(state.tf)} | LUMAVUN Supercharts`;
 applyLegendSettings();ui.render();document.querySelectorAll('#tfGroup .tf').forEach(x=>{x.classList.toggle('active',x.dataset.tf===state.tf);const a=tfAvail(x.dataset.tf);x.disabled=!a.ok;x.title=a.ok?fullLabel(x.dataset.tf):a.reason});renderStreamBadge();
 const src=state.dataSource||provider,badge=$('dataBadge'),closed=['BIQUOTE','DERIV'].includes(src)&&(['closed','halted'].includes(state.marketState)||state.wsStatus==='closed'),stream=state.wsStatus==='connected';
 badge.className='status-pill '+(stream&&!closed?'live':'');badge.style.display=stream&&!closed&&provider!=='CTRADER'?'none':'';badge.textContent=state.source==='error'?'✕ OFFLINE':state.source==='loading'?'Loading':closed?'MARKET CLOSED':stream?'● STREAM':state.wsStatus==='reconnecting'?'↻ RECONNECT':state.source==='rest'?'REST OHLC':'NO DATA';
 if(provider==='CTRADER'&&state.source!=='loading'){badge.textContent=state.source==='error'?'✕ OFFLINE':'REST · 60S';$('detailSource').textContent=state.source==='error'?'cTrader unavailable':'cTrader broker · REST refresh 60s';$('connectionText').textContent=state.source==='error'?state.marketNote:'CTRADER · authenticated read-only · 60s refresh';return;}
 $('detailSource').textContent=state.source==='rest'?`REST + ${stream?'live':closed?'pasar tutup':state.wsStatus}${state.aggregated?' · '+shortLabel(state.tf)+' dari '+shortLabel(state.aggBase||'1d'):''}`:state.source==='error'?'Data tidak tersedia':'Memuat…';
 const dot=$('connectionDot');dot.className='connection-dot '+(stream&&!closed?'live':'');
 $('connectionText').textContent=state.source==='error'?state.marketNote:closed?'Pasar tutup · OHLC terakhir':state.source==='loading'?'Memuat candle…':`${stream?'Live · terhubung':state.wsStatus==='error'?'Koneksi error':state.wsStatus==='reconnecting'?'Menghubungkan ulang…':'Data diterima · '+state.wsStatus}${state.aggregated?' · '+shortLabel(state.tf)+' dari '+shortLabel(state.aggBase||'1d'):''}`;
 $('engineLabel').textContent=chart.isLW?'TradingView Lightweight Charts':'Built-in Canvas';
}
function renderSourceLabel(){
 const el=$('legendExchange'),provider=sym().provider;if(!el)return;
 if(provider==='CTRADER'){el.textContent='CTRADER';el.classList.remove('source-anchor-on');return}
 const l=sourceLabel({source:state.dataSource||(state.loading?'':provider),status:state.wsStatus,marketState:state.marketState,loading:state.source==='loading',error:state.source==='error'});
 el.innerHTML='<i class="src-dot'+(l.live?' live':l.closed?' closed':l.state==='error'?' error':'')+'" aria-hidden="true"></i><span>'+esc(l.text)+'</span><svg class="source-caret" viewBox="0 0 10 10" width="8" height="8" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>';
 el.dataset.state=l.state;el.title='Sumber data · '+l.text+(state.sourceNotes?' · '+state.sourceNotes:'')+' · klik untuk ganti';
 sourceMenu?.render();
}
function renderDetails(){const last=state.candles.at(-1),first=state.candles.at(-2);if(!last)return;$('detailPrice').textContent=chart.formatPrice(last.close);const change=first?(last.close/first.close-1)*100:0;$('detailChange').className='detail-change '+(change>=0?'up':'down');$('detailChange').textContent=`${pct(change)}  ${state.marketState==='closed'?'· MARKET CLOSED':'· Last candle'}`;showLegend(last)}
// Indicators: every instance runs its script (cached per instance + bars) → chart lines / overlays / legend rows.
let indEntries=[],indLiveTimer=0,indLastLive=0,lastSmcSignalKey='';
function applyIndicators(){econBadges.render();csOverlay.render();updateAutoFibo();
 const entries=[];
 for(const inst of state.indicators){const def=getDefinition(inst.indicatorId,state.customScripts);if(!def||def.adapter)continue;const result=runInstance(inst,def,state.candles);let label=def.name;try{label=legendLabel(def,scriptSchema(def.source),inst.inputs)}catch{}entries.push({inst,def,result,label})}
 indEntries=entries;const model=chartModel(entries,state.candles);
 if(state.compareSeries){const cs=state.candles,v=state.compareSeries.values;model.lines.push({key:'compare',name:state.compareSeries.name,color:state.compareSeries.color,pane:'main',kind:'line',lineWidth:2,values:v.map((x,i)=>Number.isFinite(x)&&cs[i]?{time:cs[i].time,value:x}:null).filter(Boolean)})}
 chart.setLines(model.lines,model.overlays);
 const smcOn=state.indicators.some(x=>x.indicatorId===SMC_ID&&!x.hidden);
 if(smcOn){
  const last=state.candles.at(-1),seconds=tfSeconds(state.tf)||60;
  const excludeLast=Boolean(last&&(last.isOpen||last.time+seconds>Math.floor(Date.now()/1000)));
  const result=computeSMC(state.candles,state.smcSettings,state.tf,{excludeLast});
  smcOverlay.setData(result,state.smcSettings);
  // Hybrid storage: riwayat Signal Engine — simpan snapshot JSON (koordinat entry/SL/TP + zona)
  // hanya saat daftar pending berubah, supaya live tick tidak membanjiri IndexedDB.
  const pending=result.pending||[];
  const sigKey=pending.map(p=>[p.model,p.side,p.entry,p.sl,p.tp].join(':')).join('|');
  if(sigKey&&sigKey!==lastSmcSignalKey){lastSmcSignalKey=sigKey;try{void hybrid.saveSignal({symbol:state.symbol,tf:state.tf,time:state.candles.at(-1)?.time??null,engine:'smc',snapshot:{pending:pending.map(p=>({...p})),zones:(result.zones||[]).slice(-5),stats:result.stats}})}catch{}}
  // Stats badge removed on request (2026-12-05); only real SMC warnings are still shown.
  $('smcNotice').textContent=result.warning||'';
  $('smcNotice').classList.toggle('hidden',!result.warning);$('smcNotice').classList.toggle('smc-warning',!!result.warning);
 }else{smcOverlay.clear();$('smcNotice').classList.add('hidden');}
 // Tahap 4 — Signal Engine (strict on-bar-close): hanya jalan saat bar tutup baru muncul.
 runSignalEngineNow();
 if(pendingSnapshotScroll!=null&&!state.loading){const t=pendingSnapshotScroll.time;pendingSnapshotScroll=null;scrollToSignal(t)}
 void seedSignalsNow();
 // Tahap 2 — Sesi Market (adapter, seperti SMC): arsiran vertikal per sesi dalam
 // waktu lokal perangkat. Toggle mata di legend sudah ditangani applyLegendAction.
 const sessionInst=state.indicators.find(x=>x.indicatorId===SESSION_ID&&!x.hidden);
 if(sessionInst){const settings=sessionSettings(sessionInst.inputs);sessionOverlay.setData(sessionRanges(state.candles,settings,{timeZone:getChartTimezone()}),settings)}
 else sessionOverlay.clear();
 renderChips();renderObjects();ui.render();drawingLayer.render();floatingBar.render();
}
// Live ticks: indicators recompute at most every 500 ms (trailing), candles keep their own 260 ms cadence.
function applyIndicatorsLive(){const wait=500-(Date.now()-indLastLive);if(wait<=0){indLastLive=Date.now();applyIndicators();return}if(!indLiveTimer)indLiveTimer=setTimeout(()=>{indLiveTimer=0;indLastLive=Date.now();applyIndicators()},wait)}
function syncEnabled(){state.enabled=enabledIds(state.indicators)}
function syncIndicatorCount(){const el=$('indicatorCount');if(el)el.textContent=indicatorCountLabel(state.indicators.length,MAX_INSTANCES)}
function indicatorsChanged(){syncEnabled();applyIndicators();persist();syncIndicatorCount();mobile?.render?.()}
function plotValueAtLast(p,n){const k=n-1-(p.offset||0);return k>=0&&k<p.values.length?p.values[k]:NaN}
function renderChips(){const n=state.candles.length;indUI.renderLegend(state.indicators.map(inst=>{const def=getDefinition(inst.indicatorId,state.customScripts);
  if(def?.adapter)return {instanceId:inst.instanceId,label:def.name,color:'#16c79d',hidden:inst.hidden,error:'',values:[]};
  const e=indEntries.find(x=>x.inst.instanceId===inst.instanceId),r=e?.result,plots=(r?.plots||[]).filter(p=>p.display!=='none');
  return {instanceId:inst.instanceId,title:def?.name||'',label:e?.label||def?.name||inst.indicatorId,color:plots[0]?.color||r?.segments?.[0]?.color||r?.boxes?.[0]?.textColor||'#787b86',hidden:inst.hidden,error:r?.error||'',values:plots.slice(0,3).map(p=>({v:plotValueAtLast(p,n),color:(p.colors&&p.colors[n-1])||p.color}))}}))}
function indicatorName(id){return getDefinition(LEGACY_IDS[id]?.indicatorId||id,state.customScripts)?.name||CATALOG.find(x=>x.id===id)?.name||id}
function addIndicator(id){
 if(state.indicators.length>=MAX_INSTANCES){toast('Maksimal '+MAX_INSTANCES+' indikator aktif','error');return null}
 const legacy=LEGACY_IDS[id];const inst=legacy&&legacy.indicatorId!==id?instanceFromLegacy(id):getDefinition(id,state.customScripts)?newInstance(id):null;
 if(!inst){toast('Indikator tidak dikenal: '+id,'error');return null}
 state.indicators=[...state.indicators,inst];indicatorsChanged();toast(indicatorName(id)+' ditambahkan','success');
 if(id===SMC_ID)smcSettingsModal();if(id===SESSION_ID)sessionSettingsModal();return inst;
}
// Legacy toggle API (favourites bar, mobile hub, object list, AI): removes every matching instance or adds one.
function toggleIndicator(id){const hits=findByAnyId(state.indicators,id);if(hits.length){state.indicators=state.indicators.filter(x=>!hits.includes(x));indicatorsChanged();toast(indicatorName(id)+': OFF')}else addIndicator(id)}
function indicatorAction(action,instanceId){
 const inst=state.indicators.find(x=>x.instanceId===instanceId);if(!inst)return;const def=getDefinition(inst.indicatorId,state.customScripts);
 if(action==='toggle'||action==='remove'){state.indicators=applyLegendAction(state.indicators,instanceId,action);indicatorsChanged();if(action==='remove')toast((def?.name||'Indikator')+' dihapus');return}
 if(action==='settings'){if(!def)return;if(def.adapter){if(inst.indicatorId===SESSION_ID)sessionSettingsModal();else smcSettingsModal();return}
  let base=null;try{base=runScript(def.source,state.candles,{inputs:inst.inputs})}catch{}
  indUI.openSettings(inst,def,{result:base,onApply:({inputs,styles})=>{state.indicators=applyLegendAction(state.indicators,instanceId,'settings',{inputs,styles});indicatorsChanged();toast('Pengaturan '+def.name+' diterapkan','success')}});return}
 if(action==='source')openInEditor(inst);
}
function removeCustomScript(id){const c=state.customScripts.find(x=>x.id===id);if(!c)return;if(!confirm('Hapus indikator kustom "'+c.name+'"? Instance-nya di chart ikut dihapus.'))return;state.customScripts=state.customScripts.filter(x=>x.id!==id);state.indicators=state.indicators.filter(x=>x.indicatorId!==id);if(state.editorTarget?.indicatorId===id)state.editorTarget=null;refreshCatalog();indicatorsChanged();toast('Indikator kustom dihapus')}
async function loadMarket({fit=true}={}){setUserPrecisionScope(state.symbol);
 stopSocket();const keepReplay=replay?replay.beforeLoad(state.symbol,state.tf):false;historyPager.reset(null);drawingLayer.setReady(false);state.custom=[];state.reqId++;const id=state.reqId;state.loading=true;state.source='loading';state.wsStatus='disconnected';state.marketState='unknown';state.marketNote='';state.dataSource='';state.sourceNotes='';state.stream=null;applyChartAxis();$('chartLoader').textContent=isStreamTf(state.tf)?'Mengumpulkan data real-time ('+fullLabel(state.tf)+')...':'Memuat market dari backend...';$('chartLoader').classList.remove('hidden');renderHeader();
 try{
  // Real tick size for fine-priced crypto (display precision only); re-applies the axis format when it arrives.
  {const sid=state.symbol;loadInstrumentTickSize(sid,sym()).then(t=>{if(t&&state.symbol===sid&&state.candles.length){chart.setCandles(state.candles,{fit:false});drawingLayer.render?.()}})}
  // Binance / Deriv straight from the browser, Biquote via the gateway as fallback (src/market-data-service.js).
  const feed=startMarketFeed({id:state.symbol,tf:state.tf,mode:ui.exportPrefs().dataSource||'auto',info:sym(),gateway:{getCandles,subscribeMarket}});
  state.cancelSocket=feed.stop;
  const result=await feed.ready;if(id!==state.reqId)return;
  state.dataSource=result.provider;state.sourceNotes=(result.notes||[]).join(' · ');if(result.marketState)state.marketState=result.marketState;
  if(result.notes?.length)logEvent({kind:'connection',level:result.fallback?'warn':'info',title:'Sumber data diperbarui',detail:`${sym().symbol} · ${state.sourceNotes}`});
  state.candles=result.candles;state.fullCandles=[...result.candles];state.source=result.source;state.aggBase=result.base||null;state.aggregated=result.aggregated;state.marketNote=result.note;state.loading=false;
  // Hybrid storage (write-through, fire-and-forget): candle yang baru dimuat dari provider
  // disimpan ke IndexedDB untuk cache lokal. Gagal menyimpan tidak mengubah apa pun di UI.
  try{void hybrid.putCandles(state.symbol,state.tf,result.candles)}catch{}
  cache[state.symbol]={...cache[state.symbol],last:result.candles.at(-1)?.close,prev:result.candles.at(-2)?.close,source:state.source};
  state.stream=result.stream||isStreamTf(state.tf)?{count:result.stream?(result.collected||0):null,bars:state.candles.length,closed:result.marketState==='closed'}:null;
  historyPager.reset({id:state.symbol,tf:state.tf,info:sym(),provider:result.provider,pageable:canPageHistory(result.provider,state.tf)});
  // Bar Replay across a timeframe switch: slice the new data at the replay cursor instead of showing it all.
  if(keepReplay&&state.replay){pendingLeftEdge=null;const r=await replay.afterLoad(result,()=>id===state.reqId);if(id!==state.reqId||r==='revert'||r==='stale')return}else{chart.setCandles(state.candles,{fit});restoreLeftEdge();applyIndicators()}
  // Drawings are anchored to real UTC times: never loaded (or saved) on a synthetic tick/range axis.
  if(!isSyntheticTf(state.tf))drawingLayer.load(state.drawings[drawingKey()]||[]);$('chartLoader').classList.add('hidden');renderHeader();renderDetails();renderWatchlist();persist();
  const update=bar=>{
   if(id!==state.reqId)return;if(state.replay){paperTick(bar.close);checkAlerts(bar.close);return}const last=state.candles.at(-1);if(last&&bar.time<last.time)return;
   const fresh=!last||bar.time>last.time;if(fresh)state.candles.push(bar);else state.candles[state.candles.length-1]=bar;
   if(state.stream){state.stream.bars=state.candles.length;if(fresh)renderStreamBadge()}
   if(!fresh)chart.updateLast();
   if(state.candles.length>MAX_HISTORY_BARS)state.candles.shift();if(state.compareSeries){state.compareSeries.values=state.compareSeries.values.slice(-state.candles.length);while(state.compareSeries.values.length<state.candles.length)state.compareSeries.values.push(null)}
   state.fullCandles=[...state.candles];cache[state.symbol]={...cache[state.symbol],last:bar.close,prev:state.candles.at(-2)?.close,source:'stream'};
   paperTick(bar.close);checkAlerts(bar.close);if(state.stream){scheduleStreamRender(id);return}if(!fresh&&Date.now()-state.lastRenderAt<260)return;state.lastRenderAt=Date.now();if(fresh||!chart.canUpdateLast)chart.setCandles(state.candles,{fit:false});applyIndicatorsLive();renderDetails();renderWatchlist();renderPositions();
  };
  feed.listen({candle:update,progress:p=>{if(id!==state.reqId||!state.stream)return;state.stream.count=p.count;renderStreamBadgeSoon()},status:(status,reason)=>{if(id!==state.reqId)return;if(state.stream)state.stream.closed=status==='closed';logEvent(connectionEvent(state.wsStatus,status,{provider:state.dataSource||sym().provider,symbol:sym().symbol,reason}));state.wsStatus=status;if(status==='closed')state.marketState='closed';if(reason)state.marketNote=reason;renderHeader()},tick:tick=>{
   if(id!==state.reqId)return;state.marketState=tick.marketState;cache[state.symbol]={...cache[state.symbol],last:tick.price,change:tick.change,marketState:tick.marketState,stale:tick.stale,source:'stream'};
   const last=state.candles.at(-1),newBar=tickToCandle(tick,last,state.tf);if(newBar)update(newBar);else{renderHeader();renderWatchlist()}
  }});
 }catch(error){if(id!==state.reqId||error?.aborted)return;state.candles=[];state.fullCandles=[];state.source='error';state.wsStatus='error';state.marketNote=error.message;logEvent({kind:'connection',level:'error',title:'Data pasar tidak tersedia',detail:`${sym().symbol} · ${error.message}`});state.loading=false;chart.setCandles([],{fit:false});smcOverlay.clear();sessionOverlay.clear();$('chartLoader').textContent='DATA TIDAK TERSEDIA · '+error.message;$('chartLoader').classList.remove('hidden');renderHeader();renderWatchlist();toast(error.message,'error')}
}
function updateSymbol(symbol){if(!/^(?:BINANCE:[A-Z0-9_.-]+|BIQUOTE:[A-Z0-9_.-]+|CTRADER:\d{1,20}:\d{1,20})$/.test(symbol)){toast('Simbol tidak valid','error');return}if(multi?.route('symbol',symbol))return;if(state.symbol===symbol)return;if(drawingLayer.ready)state.drawings[drawingKey()]=drawingLayer.drawings;state.symbol=symbol;state.compareSeries=null;state.compareSymbol=null;if(!tfAvail(state.tf).ok){toast(shortLabel(state.tf)+' tidak tersedia untuk simbol ini · kembali ke D');state.tf='1d'}loadMarket()}
// Skala waktu → "Pertahankan tepi kiri saat ganti interval": remember the time at the left edge, scroll back to it after loading.
let pendingLeftEdge=null;
function rememberLeftEdge(tf){pendingLeftEdge=null;if(!currentChartSettings().scales.keepLeftEdge||tf===state.tf||!chart.timeBased||!state.candles.length)return;const r=chart.visibleLogicalRange();if(!r)return;const i=Math.max(0,Math.min(state.candles.length-1,Math.ceil(r.from)));pendingLeftEdge={time:state.candles[i].time,bars:r.to-r.from}}
function restoreLeftEdge(){const p=pendingLeftEdge;pendingLeftEdge=null;if(!p||!state.candles.length||!chart.timeBased)return;let lo=0,hi=state.candles.length-1;while(lo<hi){const m=(lo+hi)>>1;if(state.candles[m].time<p.time)lo=m+1;else hi=m}const ts=chart.engine?.chart?.timeScale();if(!ts)return;const width=Math.max(20,Math.round(ts.width()/(ts.options().barSpacing||8)));try{ts.setVisibleLogicalRange({from:lo,to:lo+width})}catch{}}
// Trading → "Kontrol trading": floating Beli / Jual buttons on the chart (simulated orders, size from the order form).
// Floating Buy/Sell widget (Tahap 3) — menggantikan tombol JUAL/BELI lama (fixed, tanpa harga).
// Satu preferensi (Chart Settings → Trading → `controls`) dikontrol dari tiga tempat:
// Chart Settings, checkbox Panel Trading, dan menu ••• (Pusat Analisa); semuanya lewat
// ui.setTradingControls → 'tw:chart-settings' → renderTradeControls() di sini.
let workspaceState=(()=>{try{return normalizeWorkspaceState(JSON.parse(localStorage.getItem(WORKSPACE_KEY)||'null'))}catch{return normalizeWorkspaceState(null)}})();
function persistWorkspace(){try{localStorage.setItem(WORKSPACE_KEY,JSON.stringify(workspaceState))}catch{}}
function renderWorkspaceTabs(){
 const WS_ICON={grafik:'▦',trading:'⇄',strategi:'∿'};const html=allWorkspaces(workspaceState).map(w=>'<button type="button" class="workspace-tab'+(w.id===workspaceState.tab?' active':'')+'" data-workspace="'+esc(w.id)+'" aria-pressed="'+(w.id===workspaceState.tab)+'"><span class="ws-tab-icon" aria-hidden="true">'+(WS_ICON[w.id]||'▢')+'</span>'+esc(w.label)+'</button>').join('')
  +'<button type="button" class="workspace-add" data-workspace-add title="Buat ruang kerja" aria-label="Buat ruang kerja">+</button>';
 for(const id of ['workspaceTabs','mobileWorkspaceTabs']){const el=$(id);if(el)el.innerHTML=html}
 document.body.classList.toggle('wl-left',workspaceState.watchlistSide==='left');
 $('watchlistSideBtn')?.setAttribute('aria-pressed',String(workspaceState.watchlistSide==='left'));
}
function applyWorkspace(tab,{announce=true}={}){
 workspaceState=normalizeWorkspaceState({...workspaceState,tab});persistWorkspace();renderWorkspaceTabs();document.body.dataset.workspace=workspaceState.tab;
 const layout=workspaceLayout(workspaceState.tab);
 if(layout.bottomPanel)setPanel(layout.bottomPanel);else $('bottomPanel')?.classList.add('collapsed');
 if(layout.rightPanel&&!isMobileLayout()&&workspaceState.tab!=='strategi')setRight(layout.rightPanel,true);else if(workspaceState.tab==='strategi')setRight('signal',false);
 renderTradeControls();
 if(announce)toast('Ruang kerja: '+(allWorkspaces(workspaceState).find(w=>w.id===workspaceState.tab)?.label||workspaceState.tab));
}
function installWorkspaceShell(){
 renderWorkspaceTabs();
 document.addEventListener('click',e=>{
  const tab=e.target.closest?.('.workspace-tab[data-workspace]');if(tab){applyWorkspace(tab.dataset.workspace);return}
  if(e.target.closest?.('[data-workspace-add]')){
   const name=window.prompt('Nama ruang kerja baru:','Ruang saya');if(name===null)return;
   const next=addCustomWorkspace(workspaceState,name);
   if(!next){toast('Ruang kerja kustom sudah maksimal atau nama kosong','error');return}
   workspaceState=next;persistWorkspace();applyWorkspace(workspaceState.tab);return;
  }
 });
 $('watchlistSideBtn')?.addEventListener('click',()=>{
  workspaceState={...workspaceState,watchlistSide:workspaceState.watchlistSide==='left'?'right':'left'};
  persistWorkspace();renderWorkspaceTabs();
  toast('Panel watchlist di '+(workspaceState.watchlistSide==='left'?'kiri':'kanan'));
 });
 $('bottomAutoBtn')?.addEventListener('click',()=>{chart.autoScale();toast('Skala harga otomatis')});
}
const WIDGET_CATALOG=[
 {id:'watchlist',icon:'≡',title:'Watchlist',desc:'Daftar simbol, grup, harga dan perubahan persen.',chip:'Panel',act:()=>setRight('watchlist')},
 {id:'signal',icon:'◎',title:'Signal',desc:'Mesin sinyal 5 metode, confluence, dan riwayat.',chip:'Panel',act:()=>setRight('signal')},
 {id:'alerts',icon:'◔',title:'Alerts',desc:'Alert harga dan event SMC ke webhook.',chip:'Panel',act:()=>setRight('alerts')},
 {id:'calendar',icon:'▦',title:'Kalender Ekonomi',desc:'Jadwal rilis berdampak tinggi dan filter mata uang.',chip:'Panel',act:()=>setRight('calendar')},
 {id:'news',icon:'▤',title:'Berita Pasar',desc:'Headline pasar dari sumber publik.',chip:'Panel',act:()=>setRight('news')},
 {id:'copilot',icon:'✦',title:'AI Copilot',desc:'Agent chart dan penulis Chart Script, pakai key sendiri.',chip:'Panel',act:()=>setRight('copilot')},
 {id:'editor',icon:'</>',title:'Script Editor',desc:'Tulis indikator kustom dan terapkan ke chart.',chip:'Strategi',act:()=>applyWorkspace('strategi')},
 {id:'tester',icon:'∿',title:'Strategy Tester',desc:'Uji strategi di data historis chart ini.',chip:'Strategi',act:()=>{applyWorkspace('strategi');setPanel('tester')}},
 {id:'trade',icon:'⇄',title:'Trading Simulasi',desc:'Order, posisi, dan drag TP/SL langsung di chart.',chip:'Trading',act:()=>applyWorkspace('trading')},
 {id:'hotlists',icon:'♨',title:'Hotlists',desc:'Top gainers, losers, dan paling aktif 24 jam.',chip:'Panel',act:()=>setRight('hotlists')},
 {id:'objects',icon:'⧉',title:'Object Tree',desc:'Kelola drawing dan data window candle.',chip:'Panel',act:()=>setRight('objects')},
 {id:'screener',icon:'⌗',title:'Screener',desc:'Belum tersedia — belum ada sumber data screener gratis yang terhubung.',chip:'Belum tersedia',disabled:true},
];
function installWidgetCatalog(){
 const back=document.createElement('div');back.className='widget-drawer-backdrop';back.id='widgetDrawerBackdrop';
 const drawer=document.createElement('aside');drawer.className='widget-drawer';drawer.id='widgetDrawer';drawer.setAttribute('role','dialog');drawer.setAttribute('aria-label','Tambah widget');
 drawer.innerHTML='<div class="widget-drawer-head"><strong>Tambah Widget</strong><span>Panel & ruang kerja Tradingwise</span><button type="button" class="widget-drawer-close" id="widgetDrawerClose" aria-label="Tutup">×</button></div><div class="widget-grid">'
  +WIDGET_CATALOG.map(w=>'<button type="button" class="widget-card" data-widget="'+w.id+'"'+(w.disabled?' disabled':'')+'><span class="wc-icon" aria-hidden="true">'+esc(w.icon)+'</span><strong>'+esc(w.title)+'</strong><small>'+esc(w.desc)+'</small><span class="wc-chip">'+esc(w.chip)+'</span></button>').join('')+'</div>';
 document.body.append(back,drawer);
 const close=()=>{back.classList.remove('open');drawer.classList.remove('open')};
 const open=()=>{back.classList.add('open');drawer.classList.add('open')};
 $('widgetCatalogBtn')?.addEventListener('click',open);
 $('tradeCtaBtn')?.addEventListener('click',()=>applyWorkspace('trading'));
 back.addEventListener('click',close);
 drawer.querySelector('#widgetDrawerClose').addEventListener('click',close);
 drawer.addEventListener('click',e=>{const card=e.target.closest?.('[data-widget]');if(!card||card.disabled)return;const w=WIDGET_CATALOG.find(x=>x.id===card.dataset.widget);close();w?.act?.()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
}

// ---- Replika Charting v3 STRUKTURAL (27 Des 2026) ----
// Struktur TV dibongkar: topbar hanya logo+tab workspace+aksi global; kontrol
// chart pindah ke toolbar SEL grafik; watchlist jadi sel widget KIRI; rail
// kanan ikon saja (panel mengganti sel kiri); tab bawah + footer status hilang
// dari tampilan default. Node dipindah, id dipertahankan: semua wiring lama jalan.
function installChartingShellV3(){
 const $id=id=>document.getElementById(id);
 const chartWindow=$id('chartWindow'),workbench=document.querySelector('.workbench');
 if(!chartWindow||!workbench||$id('cellToolbar'))return;
 // Toolbar sel grafik 40px
 const bar=document.createElement('div');bar.className='cell-toolbar';bar.id='cellToolbar';
 bar.innerHTML='<span class="cell-grip" aria-hidden="true">⠿</span>';
 const overflow=document.createElement('div');overflow.className='cell-overflow hidden';overflow.id='cellOverflow';
 const overflowBtn=document.createElement('button');overflowBtn.type='button';overflowBtn.className='iconbtn cell-overflow-btn';overflowBtn.title='Lainnya';overflowBtn.setAttribute('aria-label','Menu sel grafik lainnya');overflowBtn.innerHTML='<svg aria-hidden="true"><use href="#i-more"/></svg>';
 overflowBtn.onclick=e=>{e.stopPropagation();overflow.classList.toggle('hidden')};
 document.addEventListener('click',e=>{if(!overflow.contains(e.target))overflow.classList.add('hidden')});
 const move=(id,parent)=>{const el=$id(id);if(el)parent.appendChild(el);return el};
 for(const id of ['symbolBtn','symbolFavoriteBtn','compareBtn'])move(id,bar);
 const sep=()=>{const x=document.createElement('span');x.className='vsep cell-sep';bar.appendChild(x)};
 sep();move('tfGroup',bar);move('tfMoreBtn',bar);sep();
 for(const id of ['chartTypeBtn','indicatorsBtn','layoutBtn','undoBtn','redoBtn','alertBtn','replayBtn','cameraBtn','chartSettingsBtn','fullscreenBtn'])move(id,bar);
 const drawBtn=document.createElement('button');drawBtn.type='button';drawBtn.className='iconbtn cell-draw-btn mobile-only';drawBtn.title='Alat gambar';drawBtn.setAttribute('aria-label','Alat gambar');drawBtn.innerHTML='<svg aria-hidden="true"><use href="#i-trend"/></svg>';
 drawBtn.onclick=()=>document.querySelector('#mobileActions [data-mobile-action="drawing"]')?.click();
 bar.appendChild(drawBtn);
 const analysisBtn=document.createElement('button');analysisBtn.type='button';analysisBtn.className='iconbtn cell-analysis-btn mobile-only';analysisBtn.title='Pusat analisa';analysisBtn.setAttribute('aria-label','Pusat analisa');analysisBtn.dataset.mobileAction='analysis';analysisBtn.innerHTML='<svg aria-hidden="true"><use href="#i-more"/></svg>';
 analysisBtn.onclick=()=>document.querySelector('#mobileActions [data-mobile-action="analysis"]')?.click();
 bar.appendChild(analysisBtn);bar.appendChild(overflowBtn);bar.appendChild(overflow);
 for(const id of ['saveBtn','watchlistSideBtn','exportWorkspace','importWorkspace'])move(id,overflow);
 chartWindow.insertBefore(bar,chartWindow.firstChild);
 // Drawing rail di DALAM sel + canvas wrap (legend overlay ikut wrap)
 const body=document.createElement('div');body.className='chart-cell-body';
 const wrap=document.createElement('div');wrap.className='chart-canvas-wrap';
 const leftbar=document.querySelector('.leftbar');
 chartWindow.appendChild(body);
 if(leftbar)body.appendChild(leftbar);
 body.appendChild(wrap);
 for(const id of ['chartLegend','chartStage'])move(id,wrap);
 const footer=chartWindow.querySelector('.chart-footer');if(footer)wrap.appendChild(footer);
 // Bottom sel: % / log / auto + jam UTC (footer existing sudah punya range+clock+Auto)
 if(footer&&!$id('scalePctBtn')){
  const mk=(id,label,title,mode)=>{const b=document.createElement('button');b.type='button';b.id=id;b.className='mini-btn scale-mode-btn';b.textContent=label;b.title=title;b.onclick=()=>{try{ui.setChartPreference('priceScale',mode)}catch{}toast(title)};return b};
  const auto=$id('resetChart');
  footer.insertBefore(mk('scalePctBtn','%','Skala persen','percentage'),auto);
  footer.insertBefore(mk('scaleLogBtn','log','Skala logaritmik','logarithmic'),auto);
 }
 // Sel panel KIRI + rail kanan ikon saja
 const rightbar=$id('rightbar'),middle=document.querySelector('.middle'),icons=document.querySelector('.right-icons');
 if(rightbar&&middle){workbench.insertBefore(rightbar,middle);rightbar.classList.add('panel-cell')}
 if(icons)workbench.appendChild(icons);
 // Topbar: Katalog + bell + bantuan + avatar (menu)
 const topRight=document.querySelector('.top-right');
 if(topRight&&!$id('katalogBtn')){
  const kat=document.createElement('button');kat.type='button';kat.id='katalogBtn';kat.className='widget-add-btn optional';kat.textContent='Katalog';kat.title='Katalog widget';
  kat.onclick=()=>$('widgetCatalogBtn')?.click();
  topRight.insertBefore(kat,topRight.firstChild);
  const bell=document.createElement('button');bell.type='button';bell.id='topBellBtn';bell.className='iconbtn optional';bell.title='Notifikasi';bell.setAttribute('aria-label','Notifikasi');bell.innerHTML='<svg aria-hidden="true"><use href="#i-bell"/></svg>';
  bell.onclick=()=>setRight('notifications');
  const trade=$id('tradeCtaBtn');topRight.insertBefore(bell,trade);
  move('infoBtn',topRight);const info=$id('infoBtn');if(info)topRight.insertBefore(info,trade);
  const menu=$id('menuBtn');if(menu){menu.classList.add('avatar-btn');menu.title='Menu & akun';topRight.appendChild(menu)}
 }
 const mTabs=$id('mobileWorkspaceTabs');
 if(mTabs&&!$id('mobileTopbar')){
  const mt=document.createElement('div');mt.className='mobile-topbar mobile-only';mt.id='mobileTopbar';
  mt.innerHTML='<span class="brand-mark" aria-hidden="true">◕</span>';
  chartWindow.insertBefore(mt,chartWindow.firstChild);
  mt.appendChild(mTabs);
  const mTrade=document.createElement('button');mTrade.type='button';mTrade.className='trade-cta mobile-trade';mTrade.textContent='Trade';
  mTrade.onclick=()=>applyWorkspace('trading');mt.appendChild(mTrade);
 }
 const drawMode=$id('mobileDrawModeBar');if(drawMode)chartWindow.appendChild(drawMode);
 document.body.classList.add('charting-v3');
}

// ---- Replika Charting v4: samakan struktur desktop screenshot user ----
// Chart full-bleed di bawah topbar tipis; TIDAK ada watchlist kiri permanen,
// right rail, kartu sel/gutter. Panel = overlay drawer kanan. Toolbar pill
// kecil melayang kiri atas canvas, legend ringkas + Buy/Sell, chip indikator,
// bar widget bawah hanya saat widget aktif, AI melayang kanan bawah.
function installChartingShellV4(){
 const $id=id=>document.getElementById(id);
 const chartWindow=$id('chartWindow');if(!chartWindow||$id('v4TradeRow'))return;
 document.body.classList.add('charting-v4');
 const topRight=document.querySelector('.top-right');
 if(topRight&&!$id('langPill')){
  const lang=document.createElement('button');lang.type='button';lang.id='langPill';lang.className='lang-pill optional';lang.textContent='ID';lang.title='Bahasa: Indonesia';
  lang.onclick=()=>toast('Bahasa antarmuka: Indonesia');
  const ctrl=document.createElement('span');ctrl.className='ctrl-chip optional';ctrl.textContent='Ctrl /';ctrl.title='Pintasan keyboard';
  const wl=document.createElement('button');wl.type='button';wl.id='watchlistToggleBtn';wl.className='iconbtn optional';wl.title='Watchlist';wl.setAttribute('aria-label','Buka watchlist');
  wl.innerHTML='<svg aria-hidden="true"><use href="#i-list"/></svg>';
  wl.onclick=()=>{const rb=$id('rightbar');if(rb&&!rb.classList.contains('shrunk')&&state.rightView==='watchlist'){rb.classList.add('shrunk');rb.classList.remove('expanded');syncRightToggle()}else setRight('watchlist')};
  topRight.insertBefore(lang,topRight.firstChild);
  const kat=$id('katalogBtn');if(kat)kat.after(ctrl);
  const widget=$id('widgetCatalogBtn');if(widget)widget.after(wl);
 }
 // Toolbar pill kecil: grip, TF ringkas+chevron, tipe, indikator n/30, VS,
 // layout, Scan AI, Replay, undo/redo, overflow. Simbol pindah ke legend.
 const bar=$id('cellToolbar'),overflow=$id('cellOverflow');
 if(bar){
  const scan=document.createElement('button');scan.type='button';scan.id='scanAiBtn';scan.className='header-action scan-ai-btn';scan.title='Scan AI — saran pola di chart';
  scan.innerHTML='<svg aria-hidden="true"><use href="#i-sparkle"/></svg><span>Scan AI</span>';
  scan.classList.toggle('on',scanAiState.on);scan.setAttribute('aria-pressed',String(scanAiState.on));scan.onclick=()=>{setScanAi(!scanAiState.on);toast(scanAiState.on?'Scan AI aktif — saran pola di chart':'Scan AI nonaktif')};
  const replay=$id('replayBtn');if(replay)bar.insertBefore(scan,replay);else bar.appendChild(scan);
  const cmp=$id('compareBtn');if(cmp){cmp.classList.add('vs-btn');cmp.innerHTML='<span>VS</span>'}
  if(overflow)for(const id of ['alertBtn','cameraBtn','chartSettingsBtn','fullscreenBtn','watchlistSideBtn']){const el=$id(id);if(el)overflow.appendChild(el)}
  // Katalog drawing (ikon grid) keluar dari bawah rail (user 27 Des):
  // fungsinya pindah ke overflow toolbar sel grafik sebagai baris teks.
  const dt=$id('drawingToolsBtn');
  if(dt&&overflow){dt.classList.remove('tool','draw-catalog-trigger');dt.classList.add('overflow-text-btn');dt.innerHTML='<span>Semua drawing tools</span>';overflow.insertBefore(dt,overflow.firstChild)}
  for(const id of ['tfGroup','tfMoreBtn','chartTypeBtn','indicatorsBtn','compareBtn','layoutBtn','scanAiBtn','replayBtn','undoBtn','redoBtn']){const el=$id(id);if(el)bar.appendChild(el)}
  const ob=bar.querySelector('.cell-overflow-btn');if(ob)bar.appendChild(ob);if(overflow)bar.appendChild(overflow);
 }
 // Legend ringkas: klik judul = cari simbol; pill perubahan; Buy/Sell row.
 const legend=$id('chartLegend');
 if(legend){
  const title=$id('legendTitle');
  if(title){title.classList.add('legend-title-click');title.title='Cari simbol';title.onclick=()=>$('symbolBtn')?.click()}
  const line=legend.querySelector('.symbol-line');
  if(line&&!$id('legendChange')){const ch=document.createElement('span');ch.id='legendChange';ch.className='legend-change';ch.textContent='–';line.appendChild(ch)}
  const row=document.createElement('div');row.className='v4-trade-row';row.id='v4TradeRow';
  row.innerHTML='<button type="button" class="v4-buy" id="v4BuyBtn">Buy</button><button type="button" class="v4-sell" id="v4SellBtn">Sell</button><button type="button" class="v4-connect" id="v4ConnectBtn">Connect Account</button><span class="v4-sim-chip" title="Order di Tradingwise adalah simulasi lokal">SIMULASI</span>';
  const chips=$id('indicatorChips');
  if(chips)legend.insertBefore(row,chips);else legend.appendChild(row);
  const openTrade=side=>{applyWorkspace('trading');setPanel('trade');const sel=$('paperSide');if(sel){sel.value=side;sel.dispatchEvent(new Event('input',{bubbles:true}))}};
  row.querySelector('#v4BuyBtn').onclick=()=>openTrade('buy');
  row.querySelector('#v4SellBtn').onclick=()=>openTrade('sell');
  row.querySelector('#v4ConnectBtn').onclick=()=>window.dispatchEvent(new Event('tw:open-login'));
 }
 // Bar widget bawah HANYA ada saat widget aktif (user 27 Des): tanpa widget
 // aktif tidak ada bar/tab melayang sama sekali, chart full sampai bawah.
 // Membuka editor/tester/trading menampilkan panel dengan bar tab + × tutup;
 // menutupnya menyembunyikan bar lagi. Akses via + Widget/Katalog/Strategi.
 const pc=$id('panelCollapse');
 if(pc){pc.innerHTML='×';pc.title='Tutup widget';pc.setAttribute('aria-label','Tutup widget')}
 // AI melayang kanan bawah
 const fab=document.createElement('button');fab.type='button';fab.id='v4AiFab';fab.className='v4-ai-fab';fab.title='AI Copilot';fab.setAttribute('aria-label','Buka AI Copilot');
 fab.innerHTML='<svg aria-hidden="true"><use href="#i-sparkle"/></svg>';
 fab.onclick=()=>setRight('copilot');
 chartWindow.appendChild(fab);
 // Panel overlay: tombol tutup di header panel + Esc
 const sideHead=document.querySelector('.side-header');
 if(sideHead&&!$id('panelCloseBtn')){
  const x=document.createElement('button');x.type='button';x.id='panelCloseBtn';x.className='iconbtn panel-close-btn';x.title='Tutup panel';x.setAttribute('aria-label','Tutup panel');x.textContent='×';
  x.onclick=()=>{const rb=$id('rightbar');rb?.classList.add('shrunk');rb?.classList.remove('expanded');syncRightToggle()};
  sideHead.appendChild(x);
 }
 document.addEventListener('keydown',e=>{
  if(e.key!=='Escape')return;
  const rb=$id('rightbar');
  if(rb&&!rb.classList.contains('shrunk')&&!isMobileLayout()){rb.classList.add('shrunk');rb.classList.remove('expanded');syncRightToggle()}
 });
}

// ---- Replika Charting v5 MOBILE (screenshot user 27 Des 2026) ----
// Chart full-bleed; legend kiri atas; toolbar bawah chart (simbol|TF roda +
// tombol lingkaran); bar paling bawah layout/workspace/panel/menu. Tanpa top
// bar workspace dan tanpa bottom nav 5 menu. Desktop v4 tidak disentuh:
// semua elemen baru mobile-only dan CSS v5 hanya di <=760px.
function installChartingShellV5(){
 const $id=id=>document.getElementById(id);
 const chartWindow=$id('chartWindow'),bottom=$id('mobileBottom');
 if(!chartWindow||!bottom||$id('v5MobileBar'))return;
 document.body.classList.add('charting-v5');
 const clickId=id=>$id(id)?.click();
 const navClick=name=>document.querySelector('[data-mobile-nav="'+name+'"]')?.click();
 const actionClick=name=>document.querySelector('#mobileActions [data-mobile-action="'+name+'"]')?.click();
 // Legend mobile: "Gold / US Dollar · 5m" + chip hitungan indikator.
 const legend=$id('chartLegend');
 if(legend&&!$id('v5LegendTitle')){
  const t=document.createElement('div');t.className='v5-legend-title mobile-only';t.id='v5LegendTitle';
  legend.insertBefore(t,legend.firstChild);
  const count=document.createElement('button');count.type='button';count.className='v5-ind-count mobile-only';count.id='v5IndCount';
  count.title='Indikator aktif';count.setAttribute('aria-label','Tampilkan/sembunyikan indikator');
  count.onclick=()=>{$id('indicatorChips')?.querySelector('[data-ind-list-toggle]')?.click();syncV5()};
  legend.appendChild(count);
 }
 // Fullscreen lingkaran kanan atas.
 if(!$id('v5FullscreenBtn')){
  const fs=document.createElement('button');fs.type='button';fs.id='v5FullscreenBtn';fs.className='v5-circle v5-fullscreen mobile-only';
  fs.title='Fullscreen';fs.setAttribute('aria-label','Fullscreen');
  fs.innerHTML='<svg aria-hidden="true"><use href="#i-max"/></svg>';
  fs.onclick=()=>actionClick('focus');
  chartWindow.appendChild(fs);
 }
 // Toolbar bawah chart: roda simbol|TF existing + tombol lingkaran.
 const toolbar=$id('mobileChartToolbar');
 if(toolbar&&!$id('v5SymbolIcon')){const ic=document.createElement('span');ic.id='v5SymbolIcon';ic.className='v5-symbol-icon mobile-only';ic.setAttribute('aria-hidden','true');ic.textContent='Au';toolbar.insertBefore(ic,toolbar.firstChild)}
 if(toolbar&&!$id('v5CircleRow')){
  const row=document.createElement('div');row.className='v5-circle-row mobile-only';row.id='v5CircleRow';
  const mk=(id,label,icon,fn,text)=>{const b=document.createElement('button');b.type='button';b.id=id;b.className='v5-circle';b.title=label;b.setAttribute('aria-label',label);b.innerHTML=text||'<svg aria-hidden="true"><use href="#'+icon+'"/></svg>';b.onclick=fn;row.appendChild(b);return b};
  mk('v5ChartTypeBtn','Tipe grafik','i-candles',()=>clickId('chartTypeBtn'));
  mk('v5IndicatorsBtn','Indikator','',()=>clickId('indicatorsBtn'),'<span class="v5-fx" aria-hidden="true">fx+</span>');
  mk('v5DrawingBtn','Alat gambar','i-pencil',()=>actionClick('drawing'));
  mk('v5AlertBtn','Alert','i-bell',()=>clickId('alertBtn'));
  mk('v5OverflowBtn','Lainnya','i-more',()=>toggleSheet('overflow'));
  toolbar.appendChild(row);
 }
 // Bar paling bawah: layout | workspace pill | panel + hamburger.
 const bar=document.createElement('div');bar.className='v5-mobile-bar mobile-only';bar.id='v5MobileBar';
 bar.innerHTML='<button type="button" class="v5-layout-pill" id="v5LayoutBtn" title="Widget & layout" aria-label="Widget dan layout"><svg aria-hidden="true"><use href="#i-grid"/></svg><svg class="v5-chev" aria-hidden="true"><use href="#i-chevron"/></svg></button>'
  +'<div class="v5-widget-tabs" id="v5WidgetTabs" role="tablist" aria-label="Tab widget aktif"></div>'
  +'<button type="button" class="v5-circle" id="v5PanelBtn" title="Bilah trading" aria-label="Tampilkan/sembunyikan bilah trading" aria-pressed="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="3"/><line x1="4" y1="15" x2="20" y2="15"/></svg></button>'
  +'<button type="button" class="v5-circle v5-menu-btn" id="v5MenuBtn" title="Menu" aria-label="Menu utama" aria-haspopup="menu"><svg aria-hidden="true"><use href="#i-menu"/></svg><span class="v5-menu-dot" aria-hidden="true"></span></button>';
 const nav=bottom.querySelector('.mobile-nav');
 bottom.insertBefore(bar,nav||null);
 // Bilah trading mobile gaya Charting: Jual | nominal USD | Beli di atas bar bawah.
 const tradeBar=document.createElement('div');tradeBar.className='v5-trade-bar mobile-only hidden';tradeBar.id='v5TradeBar';
 tradeBar.innerHTML='<button type="button" class="v5-trade-side sell" id="v5TradeSell"><span class="v5-trade-price" id="v5BidPrice">–</span><span class="v5-trade-label" id="v5SellLabel">Jual</span></button>'
  +'<button type="button" class="v5-trade-nominal" id="v5TradeNominal" aria-label="Atur nominal USD"><span id="v5NominalVal">—</span><small>USD</small></button>'
  +'<button type="button" class="v5-trade-side buy" id="v5TradeBuy"><span class="v5-trade-price" id="v5AskPrice">–</span><span class="v5-trade-label" id="v5BuyLabel">Beli</span></button>';
 bottom.insertBefore(tradeBar,bar);
 // Sheet menu (workspace / hamburger / overflow) gaya Charting.
 const backdrop=document.createElement('div');backdrop.className='v5-sheet-backdrop mobile-only hidden';backdrop.id='v5SheetBackdrop';
 const sheet=document.createElement('div');sheet.className='v5-sheet mobile-only hidden';sheet.id='v5Sheet';sheet.setAttribute('role','menu');
 document.body.append(backdrop,sheet);
 let sheetKind=null;
 const closeSheet=()=>{sheetKind=null;sheet.classList.add('hidden');backdrop.classList.add('hidden')};
 backdrop.onclick=closeSheet;
 const item=(act,label,sub='')=>'<button type="button" class="v5-sheet-item" data-v5-act="'+act+'"><span>'+esc(label)+'</span>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</button>';

 let ruangEditId=null,ruangAddId=null,ruangSort=false,widgetSort=false;
 const WIDGET_META={grafik:{icon:'▦',title:'Grafik'},watchlist:{icon:'≡',title:'Watchlist'},signal:{icon:'◎',title:'Signal'},alerts:{icon:'◔',title:'Alerts'},calendar:{icon:'▦',title:'Kalender Ekonomi'},news:{icon:'▤',title:'Berita Pasar'},copilot:{icon:'✦',title:'AI Copilot'},editor:{icon:'</>',title:'IDE'},tester:{icon:'🤖',title:'Backtest'},trade:{icon:'⇄',title:'Trading Simulasi'},hotlists:{icon:'♨',title:'Hotlists'},objects:{icon:'⧉',title:'Object Tree'},keuangan:{icon:'◍',title:'Keuangan'},catatan:{icon:'▦',title:'Catatan'},screener:{icon:'▽',title:'Screener'},transaksi:{icon:'◷',title:'Transaksi'},feed:{icon:'▤',title:'Feed'},akun:{icon:'▭',title:'Akun'},order:{icon:'⇅',title:'Order'}};
 // Urutan katalog persis screenshot Charting user; marketdepth jujur nonaktif.
 const RUANG_CATALOG=['grafik','watchlist','editor','keuangan','catatan','screener','tester','marketdepth','transaksi','feed','akun','order'];
 const RUANG_EXTRA=['signal','alerts','calendar','copilot','hotlists','objects','trade'];
 function openWorkspaceWidget(wsId,widget){
  const next=focusWorkspaceWidget(workspaceState,wsId,widget);
  if(next){workspaceState=next;persistWorkspace()}
  navClick('chart');applyWorkspace(wsId,{announce:false});syncV5();
  const panel=name=>setTimeout(()=>setRight(name),30);
  if(widget==='grafik'){$('bottomPanel')?.classList.add('collapsed');document.body.classList.remove('ide-full')}
  else if(widget==='editor'){setPanel('pine');syncV5()}
  else if(widget==='tester')setPanel('tester');
  else if(widget==='trade'||widget==='order')setPanel('trade');
  else if(widget==='keuangan')symbolDetailModal();
  else if(widget==='catatan')openCatatanWidget();
  else if(widget==='screener')panel('hotlists');
  else if(widget==='transaksi')actionClick('paper');
  else if(widget==='feed')panel('news');
  else if(widget==='akun'){if(window.__twAuth?.user)actionClick('paper');else window.dispatchEvent(new Event('tw:open-login'))}
  else panel(widget);
 }
 function openCatatanWidget(){
  const key='tradingwise-catatan-v1';let all={};try{all=JSON.parse(localStorage.getItem(key)||'{}')}catch{}
  const symId=state.symbol;
  openModal('Catatan · '+ruangSymbolLabel(),'<div class="catatan-widget"><textarea id="catatanText" rows="8" placeholder="Tulis catatan untuk simbol ini…">'+esc(all[symId]||'')+'</textarea><p class="settings-note">Tersimpan lokal di perangkat ini, per simbol.</p><button type="button" class="pg-wide-btn" id="catatanSave">Simpan catatan</button></div>',root=>{
   root.querySelector('#catatanSave').onclick=()=>{all[symId]=root.querySelector('#catatanText').value;try{localStorage.setItem(key,JSON.stringify(all))}catch{}toast('Catatan disimpan');closeModal()};
  });
 }
 function ruangSymbolLabel(){
  const bare=String(state.symbol||'').split(':').pop().toUpperCase();
  const m=bare.match(/^(.+?)(USDT|USDC|USD|JPY|EUR|GBP|IDR)$/);
  return m?m[1]+'/'+m[2]:bare;
 }
 function ruangWidgetName(id){
  if(id==='grafik')return ruangSymbolLabel();
  return WIDGET_META[id]?.title||id;
 }
 function ruangSheetHtml(){
  if(ruangAddId){
   const have=workspaceWidgets(workspaceState,ruangAddId);
   const ws=allWorkspaces(workspaceState).find(w=>w.id===ruangAddId);
   const row=id=>{
    if(id==='marketdepth')return '<div class="ruang-add-item disabled"><span class="ruang-w-icon" aria-hidden="true">▥</span><span class="ruang-add-name">Market Depth<small>Belum tersedia — tidak ada data DOM</small></span><span class="ruang-plus" aria-hidden="true">+</span></div>';
    const m=WIDGET_META[id],has=have.includes(id);
    return '<button type="button" class="ruang-add-item" data-ruang="add:'+ruangAddId+':'+id+'"'+(has?' disabled':'')+'><span class="ruang-w-icon" aria-hidden="true">'+esc(m.icon)+'</span><span class="ruang-add-name">'+esc(m.title)+'</span><span class="ruang-plus" aria-hidden="true">'+(has?'✓':'+')+'</span></button>';
   };
   return '<div class="ruang-handle" aria-hidden="true"></div><div class="ruang-head"><strong>Tambah widget</strong><span class="ruang-head-spacer"></span><button type="button" class="ruang-icon-btn" data-ruang="close" aria-label="Tutup">×</button></div>'
    +'<div class="ruang-add-card">'+RUANG_CATALOG.map(row).join('')+'</div>'
    +'<div class="tt-section">Widget Tradingwise</div><div class="ruang-add-card">'+RUANG_EXTRA.map(row).join('')+'</div>';
  }
  const all=allWorkspaces(workspaceState);
  const active=all.find(w=>w.id===workspaceState.tab)||all[0];
  const others=all.filter(w=>w.id!==active.id);
  const widgets=workspaceWidgets(workspaceState,active.id);
  const focused=workspaceState.focus?.[active.id]||widgets[0];
  const editing=ruangEditId===active.id;
  const rows=widgets.map((id,i)=>{
   const m=WIDGET_META[id]||{icon:'▢',title:id};
   const icon=id==='grafik'?'<span class="ruang-sym-icon" aria-hidden="true">'+esc(ruangSymbolLabel().split('/')[0].slice(0,4))+'</span>':'<span class="ruang-w-icon" aria-hidden="true">'+esc(m.icon)+'</span>';
   const main=icon+'<span class="ruang-w-text"><span class="ruang-w-name">'+esc(ruangWidgetName(id))+'</span><span class="ruang-w-sub">'+esc(m.title)+'</span></span>';
   if(editing)return '<div class="ruang-widget-row edit">'+main
    +'<button type="button" class="ruang-mini" data-ruang="up:'+active.id+':'+id+'" aria-label="Naikkan '+esc(m.title)+'"'+(i===0?' disabled':'')+'>↑</button>'
    +'<button type="button" class="ruang-mini" data-ruang="down:'+active.id+':'+id+'" aria-label="Turunkan '+esc(m.title)+'"'+(i===widgets.length-1?' disabled':'')+'>↓</button>'
    +(id==='grafik'?'<span class="ruang-mini ruang-mini-off" aria-hidden="true">×</span>':'<button type="button" class="ruang-mini" data-ruang="delw:'+active.id+':'+id+'" aria-label="Hapus '+esc(m.title)+'">×</button>')+'</div>';
   return '<button type="button" class="ruang-widget-row'+(id===focused?' active':'')+'" data-ruang="open:'+active.id+':'+id+'">'+main+(id===focused?'<span class="ruang-check" aria-label="Aktif">✓</span>':'')+'</button>';
  }).join('');
  const activeCard='<section class="ruang-card current">'
   +'<div class="ruang-card-head"><span class="ruang-card-title">'+esc(active.label)+'</span>'
   +'<button type="button" class="ruang-icon-btn" data-ruang="rename:'+active.id+'" aria-label="Ubah nama '+esc(active.label)+'" title="Ubah nama">✎</button>'
   +'<button type="button" class="ruang-icon-btn" data-ruang="dup:'+active.id+'" aria-label="Duplikat '+esc(active.label)+'" title="Duplikat">⧉</button>'
   +'<button type="button" class="ruang-icon-btn ruang-del-btn" data-ruang="del:'+active.id+'" aria-label="Hapus '+esc(active.label)+'" title="'+(all.length<=1?'Ruang kerja terakhir tidak bisa dihapus':'Hapus')+'"'+(all.length<=1?' disabled':'')+'>🗑</button>'
   +'</div><div class="ruang-widgets">'+rows+'</div>'
   +'<div class="ruang-card-foot"><button type="button" class="ruang-add-widget" data-ruang="addmenu:'+active.id+'">+ Tambah widget</button>'
   +'<button type="button" class="ruang-edit" data-ruang="edit:'+active.id+'" aria-pressed="'+editing+'">'+(editing?'Selesai':'Ubah')+'</button></div></section>';
  const otherRows=others.map((w,i)=>{
   const ws=workspaceWidgets(workspaceState,w.id);
   const sub=ws.map(id=>WIDGET_META[id]?.title||id).join(' · ');
   const icon=ws.length>1?'▥':(WIDGET_META[ws[0]]?.icon||'▦');
   const main='<span class="ruang-w-icon ruang-other-icon" aria-hidden="true">'+esc(icon)+'</span><span class="ruang-w-text"><span class="ruang-w-name">'+esc(w.label)+'</span><span class="ruang-w-sub">'+esc(sub)+'</span></span>';
   if(ruangSort)return '<div class="ruang-other-row sort">'+main
    +'<button type="button" class="ruang-mini" data-ruang="wsup:'+w.id+'" aria-label="Naikkan '+esc(w.label)+'"'+(i===0?' disabled':'')+'>↑</button>'
    +'<button type="button" class="ruang-mini" data-ruang="wsdown:'+w.id+'" aria-label="Turunkan '+esc(w.label)+'"'+(i===others.length-1?' disabled':'')+'>↓</button></div>';
   return '<button type="button" class="ruang-other-row" data-ruang="switch:'+w.id+'">'+main
    +'<span class="ruang-other-end" aria-hidden="true">›</span></button>';
  }).join('');
  const othersHtml=others.length?'<div class="ruang-others-head"><span>Ruang kerja lain</span><button type="button" class="ruang-sort-btn" data-ruang="sort" aria-pressed="'+ruangSort+'">'+(ruangSort?'Selesai':'Urutkan')+'</button></div>'
   +'<div class="ruang-others">'+otherRows
   +'<button type="button" class="ruang-other-row ruang-new-row" data-ruang="new"><span class="ruang-w-icon ruang-other-icon" aria-hidden="true">+</span><span class="ruang-w-text"><span class="ruang-w-name">Ruang kerja baru</span></span></button></div>'
   :'<button type="button" class="ruang-new" data-ruang="new"><span class="ruang-new-plus" aria-hidden="true">+</span>Ruang kerja baru</button>';
  return '<div class="ruang-handle" aria-hidden="true"></div><div class="ruang-head"><strong>Ruang kerja</strong><span class="ruang-head-spacer"></span><button type="button" class="ruang-icon-btn ruang-head-add" data-ruang="new" aria-label="Ruang kerja baru">+</button><button type="button" class="ruang-icon-btn" data-ruang="close" aria-label="Tutup">×</button></div>'
   +activeCard+othersHtml;
 }
 function widgetSheetHtml(){
  if(ruangAddId)return ruangSheetHtml();
  const active=allWorkspaces(workspaceState).find(w=>w.id===workspaceState.tab);
  const widgets=workspaceWidgets(workspaceState,active.id);
  const focused=workspaceState.focus?.[active.id]||widgets[0];
  const rows=widgets.map((id,i)=>{
   const m=WIDGET_META[id]||{icon:'▢',title:id};
   const icon=id==='grafik'?'<span class="ruang-sym-icon" aria-hidden="true">'+esc(ruangSymbolLabel().split('/')[0].slice(0,4))+'</span>':'<span class="ruang-w-icon" aria-hidden="true">'+esc(m.icon)+'</span>';
   const main=icon+'<span class="ruang-w-text"><span class="ruang-w-name">'+esc(ruangWidgetName(id))+'</span><span class="ruang-w-sub">'+esc(m.title)+'</span></span>';
   if(widgetSort)return '<div class="ruang-widget-row edit">'+main
    +'<button type="button" class="ruang-mini" data-ruang="up:'+active.id+':'+id+'" aria-label="Naikkan '+esc(m.title)+'"'+(i===0?' disabled':'')+'>↑</button>'
    +'<button type="button" class="ruang-mini" data-ruang="down:'+active.id+':'+id+'" aria-label="Turunkan '+esc(m.title)+'"'+(i===widgets.length-1?' disabled':'')+'>↓</button></div>';
   return '<button type="button" class="ruang-widget-row'+(id===focused?' active':'')+'" data-ruang="open:'+active.id+':'+id+'">'+main+(id===focused?'<span class="ruang-check" aria-label="Aktif">✓</span>':'')+'</button>';
  }).join('');
  return '<div class="ruang-handle" aria-hidden="true"></div><div class="ruang-head"><strong>Widget</strong><span class="ruang-head-spacer"></span>'
   +'<button type="button" class="ruang-sort-btn" data-ruang="wsort" aria-pressed="'+widgetSort+'">'+(widgetSort?'Selesai':'Urutkan')+'</button>'
   +'<button type="button" class="ruang-icon-btn" data-ruang="close" aria-label="Tutup">×</button></div>'
   +'<section class="ruang-card current"><div class="ruang-widgets">'+rows
   +'<button type="button" class="ruang-widget-row ruang-add-row" data-ruang="addmenu:'+active.id+'"><span class="ruang-w-icon" aria-hidden="true">+</span><span class="ruang-w-text"><span class="ruang-w-name">Tambah widget</span></span></button>'
   +'</div></section>';
 }
 function overflowSheetHtml(){
  const cs=currentChartSettings();
  const grid=(act,icon,label)=>'<button type="button" class="tt-grid-card" data-v5-act="'+act+'"><svg aria-hidden="true"><use href="#'+icon+'"/></svg><span>'+label+'</span></button>';
  const tog=(key,on,disabled=false)=>'<button type="button" class="tt-toggle'+(on?' on':'')+'" data-tt-toggle="'+key+'" role="switch" aria-checked="'+!!on+'"'+(disabled?' disabled aria-disabled="true"':'')+'><span></span></button>';
  const row=(icon,title,sub,extra,cls='')=>'<div class="tt-row '+cls+'"><span class="tt-row-icon" aria-hidden="true"><svg><use href="#'+icon+'"/></svg></span><span class="tt-row-text"><span class="tt-row-title">'+title+'</span>'+(sub?'<span class="tt-row-sub">'+sub+'</span>':'')+'</span>'+extra+'</div>';
  const actRow=(act,icon,title,cls='')=>'<button type="button" class="tt-row tt-row-btn '+cls+'" data-v5-act="'+act+'"><span class="tt-row-icon" aria-hidden="true"><svg><use href="#'+icon+'"/></svg></span><span class="tt-row-text"><span class="tt-row-title">'+title+'</span></span></button>';
  const undoOff=!(drawingLayer.undoStack?.length),redoOff=!(drawingLayer.redoStack?.length);
  return '<div class="ruang-handle" aria-hidden="true"></div>'
   +'<div class="tt-head"><strong>'+esc(ruangSymbolLabel())+'</strong><button type="button" class="ruang-icon-btn" data-tt-close aria-label="Tutup">×</button></div>'
   +'<div class="tt-grid">'
   +grid('ai','i-sparkle','AI')+grid('alert','i-alarm','Alert')+grid('watchlist','i-bookmark','Watchlist')
   +'<button type="button" class="tt-grid-card" data-v5-act="compare"><span class="tt-vs" aria-hidden="true">VS</span><span>Bandingkan</span></button>'
   +grid('fullscreen','i-max','Layar penuh')+grid('replay','i-rewind','Replay')
   +'<button type="button" class="tt-grid-card tt-scanai'+(scanAiState.on?' on':'')+'" data-v5-act="scanai" aria-pressed="'+scanAiState.on+'" aria-label="Scan AI"><svg aria-hidden="true"><use href="#i-signal"/></svg><span>Scan AI</span></button>'
   +grid('settings','i-settings','Pengaturan')
   +'</div>'
   +'<div class="tt-section">DATA PASAR</div><div class="tt-card">'
   +row('i-grid','Heatmap','Tidak tersedia untuk simbol ini',tog('heatmap',false,true),'disabled')
   +row('i-layers','Order Book Profile','Tidak tersedia untuk simbol ini',tog('orderbook',false,true),'disabled')
   +row('i-alarm','Sesi diperpanjang','',tog('session',cs.symbol.session==='eth'))
   +row('i-calendar','Dividen dan pemecahan saham','Data peristiwa saham belum tersedia',tog('dividend',false,true),'disabled')
   +'</div>'
   +'<div class="tt-section">DATA ANDA</div><div class="tt-card">'
   +row('i-bell','Alert di grafik','',tog('alertlines',cs.alerts.lines))
   +row('i-eye','Gambar','',tog('drawings',!drawingLayer.hidden))
   +'</div>'
   +'<div class="tt-card tt-gap">'
   +'<button type="button" class="tt-row tt-row-btn" data-v5-act="display"><span class="tt-row-icon" aria-hidden="true"><svg><use href="#i-candles"/></svg></span><span class="tt-row-text"><span class="tt-row-title">Tampilan grafik</span></span><span class="tt-chev" aria-hidden="true">›</span></button>'
   +actRow('account','i-settings','Akun dan pengaturan trading')
   +'</div>'
   +'<div class="tt-undo-row"><button type="button" class="tt-undo" data-v5-act="undo"'+(undoOff?' disabled':'')+'><svg aria-hidden="true"><use href="#i-undo"/></svg>Urungkan</button>'
   +'<button type="button" class="tt-undo" data-v5-act="redo"'+(redoOff?' disabled':'')+'><svg aria-hidden="true"><use href="#i-redo"/></svg>Ulangi</button></div>'
   +'<div class="tt-card">'
   +actRow('duplicate','i-copy','Duplikat')
   +actRow('share','i-upload','Bagikan')
   +actRow('resetview','i-rewind','Atur ulang tampilan')
   +actRow('cleardraw','i-trash','Hapus gambar','danger')
   +actRow('clearind','i-trash','Hapus indikator','danger')
   +actRow('clearchart','i-trash','Hapus Grafik','danger')
   +'</div>';
 }

 // Sheet hamburger = Pengaturan gaya Charting (29 Des): profil, paket, posisi,
 // bilah trading, tema, platform, akun, bahasa, keluar. Sub-halaman di sheet sama.
 let pgSub=null;
 function pgRow(act,icon,title,extra='<span class="tt-chev" aria-hidden="true">›</span>'){
  return '<button type="button" class="tt-row tt-row-btn" data-pg-act="'+act+'"><span class="tt-row-icon" aria-hidden="true"><svg><use href="#'+icon+'"/></svg></span><span class="tt-row-text"><span class="tt-row-title">'+title+'</span></span>'+extra+'</button>';
 }
 function pgBack(title,body){
  return '<div class="ruang-handle" aria-hidden="true"></div>'
   +'<div class="tt-head"><button type="button" class="ruang-icon-btn" data-pg-act="back" aria-label="Kembali">‹</button><strong>'+title+'</strong><button type="button" class="ruang-icon-btn" data-tt-close aria-label="Tutup">×</button></div>'
   +body;
 }
 function pgSubHtml(kind){
  const user=window.__twAuth?.user;
  const note=t=>'<div class="tt-card pg-note-card"><p class="pg-note">'+t+'</p></div>';
  if(kind==='cashback')return pgBack('Cashback & hadiah',note('Cashback & hadiah belum tersedia di Tradingwise.'));
  if(kind==='profile')return pgBack('Info pribadi',user?note('Nama: '+esc(user.name||'—')+'<br>Email: '+esc(user.email||'—')):note('Kamu memakai mode Tamu. Masuk untuk menyimpan identitas akunmu.')+(user?'':'<button type="button" class="pg-wide-btn" data-pg-act="login">Masuk / Daftar</button>'));
  if(kind==='security')return pgBack('Login & keamanan',user?note('Masuk sebagai '+esc(user.email||'')+'. Sesi tersimpan di perangkat ini; data lokal tidak ikut terhapus saat keluar.')+'<button type="button" class="pg-wide-btn" data-pg-act="logout">Keluar dari akun</button>':note('Kamu belum masuk. Tanpa login pun semua fitur tetap bisa dipakai sebagai Tamu.')+'<button type="button" class="pg-wide-btn" data-pg-act="login">Masuk / Daftar</button>');
  if(kind==='connected')return pgBack('Akun terhubung',note('Akun Tradingwise: '+(user?esc(user.email||'terhubung'):'belum terhubung (Tamu)')+'<br>Broker: trading simulasi lokal, order tidak dikirim ke broker mana pun.'));
  if(kind==='language'){
   const cur=readAppSettings(localStorage).language;
   return pgBack('Bahasa','<div class="tt-card">'
    +'<button type="button" class="tt-row tt-row-btn" data-pg-lang="id"><span class="pg-flag" aria-hidden="true">🇮🇩</span><span class="tt-row-text"><span class="tt-row-title">Indonesia</span><span class="tt-row-sub">Diterjemahkan penuh</span></span>'+(cur==='id'?'<span class="ruang-check">✓</span>':'')+'</button>'
    +'<button type="button" class="tt-row tt-row-btn" data-pg-lang="en"><span class="pg-flag" aria-hidden="true">🇬🇧</span><span class="tt-row-text"><span class="tt-row-title">English</span><span class="tt-row-sub">Sebagian — sebagian string masih Bahasa Indonesia</span></span>'+(cur==='en'?'<span class="ruang-check">✓</span>':'')+'</button></div>');
  }
  if(kind==='notifications'){
   const n=readAppSettings(localStorage).notifications;
   const tog=(key,on)=>'<button type="button" class="tt-toggle'+(on?' on':'')+'" data-pg-notif="'+key+'" role="switch" aria-checked="'+!!on+'"><span></span></button>';
   const row=(key,title)=>'<div class="tt-row"><span class="tt-row-icon" aria-hidden="true"><svg><use href="#i-bell"/></svg></span><span class="tt-row-text"><span class="tt-row-title">'+title+'</span></span>'+tog(key,n[key])+'</div>';
   return pgBack('Notifikasi','<p class="pg-note pg-note-top">Notifikasi hanya lokal/in-app di perangkat ini.</p><div class="tt-card">'
    +row('liveSignals','Sinyal Live')+row('priceAlerts','Garis Peringatan Harga')+row('highImpactNews','Berita High Impact')+row('roomInvites','Undangan & @mention Room')+'</div>');
  }
  if(kind==='customtheme'){
   const cs=currentChartSettings();const violet=cs.symbol.bodyUp==='#b79cff';
   const opt=(id,name,up,down,on)=>'<button type="button" class="tt-row tt-row-btn" data-pg-candle="'+id+'"><span class="pg-swatch" aria-hidden="true"><i style="background:'+up+'"></i><i style="background:'+down+'"></i></span><span class="tt-row-text"><span class="tt-row-title">'+name+'</span></span>'+(on?'<span class="ruang-check">✓</span>':'')+'</button>';
   return pgBack('Tema kustom','<div class="tt-section">WARNA CANDLE</div><div class="tt-card">'
    +opt('violet','Violet Charting','#b79cff','#6d4fc2',violet)
    +opt('classic','Klasik hijau / merah','#089981','#f23645',!violet)+'</div>');
  }
  return menuSheetHtml();
 }
 function menuSheetHtml(){
  if(pgSub)return pgSubHtml(pgSub);
  const user=window.__twAuth?.user;
  const name=user?(user.name||user.email||'Akun'):'Tamu';
  const sub=user?(user.email||''):'Semua fitur tetap terbuka tanpa login';
  const theme=readAppSettings(localStorage).theme;
  const bilah=getTradingDisplayPrefs().controls==='buysell';
  const seg=(id,icon,label)=>'<button type="button" class="pg-seg-btn'+(theme===id?' on':'')+'" data-pg-theme="'+id+'" aria-pressed="'+(theme===id)+'"><svg aria-hidden="true"><use href="#'+icon+'"/></svg><span>'+label+'</span></button>';
  const chip=(act,label)=>'<button type="button" class="pg-chip" data-v5-act="'+act+'">'+label+'</button>';
  return '<div class="ruang-handle" aria-hidden="true"></div>'
   +'<div class="tt-head"><strong>Pengaturan</strong><button type="button" class="ruang-icon-btn" data-tt-close aria-label="Tutup">×</button></div>'
   +'<div class="tt-card pg-profile"><div class="pg-profile-top"><span class="pg-avatar" aria-hidden="true">'+(user?.avatar?'<img class="pg-avatar-img" alt="" src="'+esc(user.avatar)+'">':esc((name.trim()[0]||'T').toUpperCase()))+'</span>'
   +'<span class="tt-row-text"><span class="pg-name">'+esc(name)+'</span><span class="tt-row-sub">'+esc(sub)+'</span></span>'
   +(user?'':'<button type="button" class="pg-pill-btn" data-pg-act="login">Masuk</button>')+'</div>'
   +'</div>'
   +'<div class="tt-card tt-gap">'
   +pgRow('positions','i-paper','Posisi dan order')
   +'<div class="tt-row"><span class="tt-row-icon" aria-hidden="true"><svg><use href="#i-horizontal"/></svg></span><span class="tt-row-text"><span class="tt-row-title">Bilah trading</span></span>'
   +'<button type="button" class="tt-toggle'+(bilah?' on':'')+'" data-pg-toggle="bilah" role="switch" aria-checked="'+bilah+'" aria-label="Bilah trading"><span></span></button></div></div>'
   +'<div class="tt-section">Tema</div><div class="pg-seg">'+seg('system','i-eye','Otomatis')+seg('dark','i-moon','Gelap')+seg('light','i-sparkle','Terang')+'</div>'
   +'<div class="tt-card tt-gap">'
   +pgRow('platform','i-settings','Pengaturan platform')
   +pgRow('customtheme','i-moon','Tema kustom')
   +pgRow('help','i-info','Bantuan','<span class="pg-dot" aria-hidden="true"></span><span class="tt-chev" aria-hidden="true">›</span>')
   +'</div>'
   +'<div class="tt-card tt-gap">'
   +pgRow('profile','i-pointer','Info pribadi')
   +pgRow('security','i-lock','Login & keamanan')
   +pgRow('notifications','i-bell','Notifikasi')
   +'</div>'
   +'<div class="tt-card tt-gap">'
   +pgRow('connected','i-layers','Akun terhubung')
   +pgRow('language','i-compass','Bahasa','<span class="pg-flag" aria-hidden="true">'+(readAppSettings(localStorage).language==='en'?'🇬🇧':'🇮🇩')+'</span><span class="tt-chev" aria-hidden="true">›</span>')
   +'</div>'
   +'<div class="tt-card tt-gap">'+pgRow('cashback','i-star','Cashback & hadiah')+'</div>'
   +'<div class="tt-section">Jelajahi</div><div class="pg-chips">'
   +chip('watchlist','Watchlist')+chip('signal','Signal')+chip('calendar','Kalender')+chip('news','Berita')+chip('explore','Jelajahi')+chip('community','Komunitas')+chip('copilot','AI Copilot')
   +'</div>'
   +(user?'<button type="button" class="pg-wide-btn" data-pg-act="logout">⎋ Keluar</button>'
         :'<button type="button" class="pg-wide-btn" data-pg-act="login">Masuk / Daftar</button>');
 }
 function openSheet(kind){
  sheetKind=kind;
  sheet.classList.toggle('ruang-sheet',true);
  if(kind==='workspace'){
   sheet.innerHTML=ruangSheetHtml();
  }else if(kind==='widget'){
   widgetSort=false;ruangAddId=null;
   sheet.innerHTML=widgetSheetHtml();
  }else if(kind==='overflow'){
   sheet.innerHTML=overflowSheetHtml();
  }else{
   pgSub=null;
   sheet.innerHTML=menuSheetHtml();
  }
  sheet.classList.remove('hidden');backdrop.classList.remove('hidden');
 }
 function toggleSheet(kind){if(sheetKind===kind)closeSheet();else openSheet(kind)}
 sheet.addEventListener('click',e=>{
  if(e.target.closest?.('[data-tt-close]')){closeSheet();return}
  const tg=e.target.closest?.('[data-tt-toggle]');
  if(tg&&!tg.disabled){
   const key=tg.dataset.ttToggle,cs=currentChartSettings();
   if(key==='session')ui.patchChartSettings('symbol',{session:cs.symbol.session==='eth'?'rth':'eth'});
   else if(key==='alertlines')ui.patchChartSettings('alerts',{lines:!cs.alerts.lines});
   else if(key==='drawings'){drawingLayer.hidden=!drawingLayer.hidden;drawingLayer.syncControls();drawingLayer.render()}
   sheet.innerHTML=overflowSheetHtml();return;
  }

  const pgTheme=e.target.closest?.('[data-pg-theme]');
  if(pgTheme){setAppThemePreference(pgTheme.dataset.pgTheme);sheet.innerHTML=menuSheetHtml();return}
  const pgTog=e.target.closest?.('[data-pg-toggle]');
  if(pgTog){setBuySellVisible(getTradingDisplayPrefs().controls!=='buysell');sheet.innerHTML=menuSheetHtml();return}
  const pgLang=e.target.closest?.('[data-pg-lang]');
  if(pgLang){const st=readAppSettings(localStorage);st.language=pgLang.dataset.pgLang;writeAppSettings(localStorage,st);if(st.language!=='id')toast('English baru sebagian diterjemahkan — sebagian string masih Bahasa Indonesia');sheet.innerHTML=menuSheetHtml();return}
  const pgNotif=e.target.closest?.('[data-pg-notif]');
  if(pgNotif){const st=readAppSettings(localStorage);st.notifications[pgNotif.dataset.pgNotif]=!st.notifications[pgNotif.dataset.pgNotif];writeAppSettings(localStorage,st);sheet.innerHTML=menuSheetHtml();return}
  const pgCandle=e.target.closest?.('[data-pg-candle]');
  if(pgCandle){
   const violet=pgCandle.dataset.pgCandle==='violet';
   ui.patchChartSettings('symbol',violet?{bodyUp:'#b79cff',bodyDown:'#6d4fc2',borderUp:'#b79cff',borderDown:'#6d4fc2',wickUp:'#b79cff',wickDown:'#6d4fc2'}:{bodyUp:'#089981',bodyDown:'#f23645',borderUp:'#089981',borderDown:'#f23645',wickUp:'#089981',wickDown:'#f23645'});
   sheet.innerHTML=menuSheetHtml();return;
  }
  const pg=e.target.closest?.('[data-pg-act]');
  if(pg){
   const act=pg.dataset.pgAct;
   if(act==='back'){pgSub=null;sheet.innerHTML=menuSheetHtml();return}
   if(['cashback','profile','security','connected','language','notifications','customtheme'].includes(act)){pgSub=act;sheet.innerHTML=menuSheetHtml();sheet.scrollTop=0;return}
   closeSheet();
   if(act==='login')window.dispatchEvent(new Event('tw:open-login'));
   else if(act==='logout'){document.dispatchEvent(new Event('tw:auth-logout'));toast('Keluar — kembali ke mode Tamu. Data lokalmu tetap aman.')}
   else if(act==='positions')actionClick('paper');
   else if(act==='platform'){navClick('menu');setTimeout(()=>document.querySelector('[data-mobile-menu-action="appSettings"]')?.click(),60)}
   else if(act==='help'){navClick('menu');setTimeout(()=>document.querySelector('[data-mobile-menu-action="helpCenter"]')?.click(),60)}
   return;
  }
  const rb=e.target.closest?.('[data-ruang]');
  if(rb){
   const [act,wsId,arg]=rb.dataset.ruang.split(':');
   const rerender=()=>{sheet.innerHTML=sheetKind==='widget'?widgetSheetHtml():ruangSheetHtml()};
   const save=next=>{if(!next){toast('Tidak bisa dilakukan','error');return false}workspaceState=next;persistWorkspace();renderWorkspaceTabs();syncV5();return true};
   if(act==='close'){closeSheet();return}
   if(act==='back'){ruangAddId=null;rerender();return}
   if(act==='new'){
    const name=window.prompt('Nama ruang kerja baru:','Ruang Kerja '+(allWorkspaces(workspaceState).length+1));
    if(name===null)return;
    if(save(addCustomWorkspace(workspaceState,name))){ruangAddId=null;ruangEditId=null;ruangSort=false;applyWorkspace(workspaceState.tab,{announce:false});rerender();toast('Ruang kerja dibuat')}
    return;
   }
   if(act==='rename'){
    const cur=allWorkspaces(workspaceState).find(w=>w.id===wsId);
    const name=window.prompt('Nama ruang kerja:',cur?.label||'');
    if(name!==null&&save(renameWorkspace(workspaceState,wsId,name)))rerender();
    return;
   }
   if(act==='dup'){if(save(duplicateWorkspace(workspaceState,wsId))){ruangSort=false;applyWorkspace(workspaceState.tab,{announce:false});rerender();toast('Ruang kerja diduplikat')}return}
   if(act==='del'){
    const cur=allWorkspaces(workspaceState).find(w=>w.id===wsId);
    if(allWorkspaces(workspaceState).length<=1){toast('Ruang kerja terakhir tidak bisa dihapus','error');return}
    if(!window.confirm('Hapus ruang kerja "'+(cur?.label||'')+'"?'))return;
    if(save(deleteWorkspace(workspaceState,wsId))){ruangEditId=null;applyWorkspace(workspaceState.tab,{announce:false});rerender();toast('Ruang kerja dihapus')}
    return;
   }
   if(act==='sort'){ruangSort=!ruangSort;rerender();return}
   if(act==='wsort'){widgetSort=!widgetSort;rerender();return}
   if(act==='wsup'||act==='wsdown'){if(save(moveWorkspace(workspaceState,wsId,act==='wsup'?-1:1)))rerender();return}
   if(act==='switch'){ruangSort=false;ruangEditId=null;const f=workspaceState.focus?.[wsId]||workspaceWidgets(workspaceState,wsId)[0];closeSheet();openWorkspaceWidget(wsId,f);return}
   if(act==='edit'){ruangEditId=ruangEditId===wsId?null:wsId;rerender();return}
   if(act==='addmenu'){ruangAddId=wsId;rerender();return}
   if(act==='add'){if(save(addWorkspaceWidget(workspaceState,wsId,arg))){ruangAddId=null;closeSheet();openWorkspaceWidget(wsId,arg)}return}
   if(act==='delw'){if(save(removeWorkspaceWidget(workspaceState,wsId,arg)))rerender();return}
   if(act==='up'||act==='down'){if(save(moveWorkspaceWidget(workspaceState,wsId,arg,act==='up'?-1:1)))rerender();return}
   if(act==='open'){closeSheet();openWorkspaceWidget(wsId,arg);return}
   return;
  }
  const b=e.target.closest?.('[data-v5-act]');if(!b)return;
  const act=b.dataset.v5Act;
  // Scan AI = toggle saran pola (state sendiri, terpisah dari master Signal):
  // aktif kartu lavender + toolbar Saran di chart; sheet tetap terbuka agar
  // perubahan warnanya terlihat.
  if(act==='scanai'){
   const on=!scanAiState.on;setScanAi(on);
   b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));
   toast(on?'Scan AI aktif — saran pola di chart':'Scan AI nonaktif');
   return;
  }
  closeSheet();
  if(act.startsWith('ws:')){navClick('chart');applyWorkspace(act.slice(3));syncV5();return}
  if(act==='ws-add'){document.querySelector('[data-workspace-add]')?.click();return}
  const panel=name=>{navClick('chart');setTimeout(()=>setRight(name),30)};
  const acts={
   watchlist:()=>navClick('watchlist'),explore:()=>navClick('explore'),community:()=>navClick('community'),menu:()=>navClick('menu'),
   signal:()=>panel('signal'),calendar:()=>panel('calendar'),news:()=>panel('news'),copilot:()=>panel('copilot'),
   buy:()=>clickId('v4BuyBtn'),sell:()=>clickId('v4SellBtn'),
   connect:()=>window.dispatchEvent(new Event('tw:open-login')),
   login:()=>clickId('authBtn'),
   analysis:()=>document.querySelector('.cell-analysis-btn')?.click(),
   paper:()=>actionClick('paper'),replay:()=>clickId('replayBtn'),
   undo:()=>clickId('undoBtn'),redo:()=>clickId('redoBtn'),snapshot:()=>clickId('cameraBtn'),
   settings:()=>clickId('chartSettingsBtn'),
   ai:()=>panel('copilot'),alert:()=>newAlertModal(),compare:()=>clickId('compareBtn'),
   fullscreen:()=>actionClick('focus'),scanai:()=>panel('signal'),
   display:()=>ui.chartSettingsModal('canvas'),
   account:()=>window.__twAuth?.user?actionClick('paper'):window.dispatchEvent(new Event('tw:open-login')),
   duplicate:()=>{const next=duplicateWorkspace(workspaceState,workspaceState.tab);if(next){workspaceState=next;persistWorkspace();renderWorkspaceTabs();applyWorkspace(workspaceState.tab,{announce:false});syncV5();toast('Ruang kerja diduplikat')}else toast('Tidak bisa menduplikat','error')},
   share:()=>clickId('cameraBtn'),
   resetview:()=>{chart.fit();toast('Tampilan diatur ulang')},
   cleardraw:()=>{if(confirm('Hapus semua gambar pada chart ini?')){drawingLayer.clear();toast('Gambar dihapus')}},
   clearind:()=>{if(!state.indicators.length)return toast('Tidak ada indikator aktif');if(confirm('Hapus semua indikator dari grafik?')){state.indicators=[];indicatorsChanged();toast('Indikator dihapus')}},
   clearchart:()=>{if(confirm('Atur ulang grafik ke bawaan? Simbol, watchlist, alert, dan gambar tetap disimpan.')){state.type='candles';state.compareSeries=null;state.compareSymbol=null;applyChartType();chart.fit();persist();toast('Grafik diatur ulang ke bawaan')}},
  };
  acts[act]?.();
 });
 bar.querySelector('#v5LayoutBtn').onclick=()=>toggleSheet('workspace');
 bar.querySelector('#v5PanelBtn').onclick=()=>{setBuySellVisible(getTradingDisplayPrefs().controls!=='buysell');syncV5()};
 // Nominal USD bilah trading (persist lokal); tap lingkaran tengah atur nominal.
 let tradeNominal=Number(localStorage.getItem('tradingwise-trade-nominal'))||0;
 const setNominal=v=>{tradeNominal=Math.max(0,Math.round(v));try{localStorage.setItem('tradingwise-trade-nominal',String(tradeNominal))}catch{}syncV5()};
 $id('v5TradeNominal').onclick=()=>{
  sheetKind='nominal';sheet.classList.add('ruang-sheet');
  const presets=[10,50,100,500,1000];
  sheet.innerHTML='<div class="ruang-handle" aria-hidden="true"></div><div class="tt-head"><strong>Nominal order</strong><button type="button" class="ruang-icon-btn" data-tt-close aria-label="Tutup">×</button></div>'
   +'<div class="tt-card pg-note-card"><p class="pg-note">Nominal simulasi dalam USD untuk '+esc(ruangSymbolLabel())+'. Qty dihitung dari harga live.</p>'
   +'<div class="nominal-stepper"><button type="button" data-nominal-step="-10" aria-label="Kurangi 10 USD">−</button><strong id="nominalNow">'+(tradeNominal?tradeNominal:'—')+' USD</strong><button type="button" data-nominal-step="10" aria-label="Tambah 10 USD">+</button></div>'
   +'<div class="pg-chips">'+presets.map(v=>'<button type="button" class="pg-chip" data-nominal-preset="'+v+'">$'+v+'</button>').join('')+'</div></div>';
  sheet.classList.remove('hidden');backdrop.classList.remove('hidden');
  sheet.querySelectorAll('[data-nominal-step]').forEach(b=>b.onclick=()=>{setNominal(tradeNominal+Number(b.dataset.nominalStep));sheet.querySelector('#nominalNow').textContent=(tradeNominal?tradeNominal:'—')+' USD'});
  sheet.querySelectorAll('[data-nominal-preset]').forEach(b=>b.onclick=()=>{setNominal(Number(b.dataset.nominalPreset));closeSheet()});
 };
 const confirmTrade=side=>{
  const price=paperPrice(state.symbol);
  if(!price)return toast('Harga live belum tersedia','error');
  if(!tradeNominal)return toast('Atur nominal USD dulu di lingkaran tengah','error');
  const qty=tradeNominal/price;
  sheetKind='confirm';sheet.classList.add('ruang-sheet');
  sheet.innerHTML='<div class="ruang-handle" aria-hidden="true"></div><div class="tt-head"><strong>Konfirmasi order simulasi</strong><button type="button" class="ruang-icon-btn" data-tt-close aria-label="Tutup">×</button></div>'
   +'<div class="tt-card pg-note-card"><p class="pg-note">'+(side==='buy'?'Beli':'Jual')+' '+esc(ruangSymbolLabel())+'<br>Nominal: $'+tradeNominal+' USD<br>Qty: '+qty.toFixed(6)+' unit<br>Harga: '+esc(displayNum(price,state.symbol))+'<br>Simulasi — bukan uang sungguhan.</p>'
   +'<button type="button" class="pg-wide-btn" id="v5ConfirmTrade">Konfirmasi '+(side==='buy'?'Beli':'Jual')+'</button>'
   +'<button type="button" class="pg-wide-btn pg-ghost-btn" data-tt-close>Batal</button></div>';
  sheet.classList.remove('hidden');backdrop.classList.remove('hidden');
  sheet.querySelector('#v5ConfirmTrade').onclick=()=>{closeSheet();try{paperOpen({side,qty,leverage:1,confirmed:true});setPanel('trade')}catch(err){toast(err.message,'error')}};
 };
 $id('v5TradeSell').onclick=()=>confirmTrade('sell');
 $id('v5TradeBuy').onclick=()=>confirmTrade('buy');
 bar.querySelector('#v5MenuBtn').onclick=()=>toggleSheet('menu');
 document.addEventListener('keydown',e=>{if(e.key==='Escape')closeSheet()});
 // Geser tab widget: tab yang berhenti di snap tengah langsung aktif
 // (debounce settle, bukan aktivasi beruntun saat scroll cepat).
 let tabScrollTimer=null,tabProgrammaticUntil=0,tabScrollKeepLeft=null;
 function centerWidgetTab(tabsEl,behavior='auto'){
  const act=tabsEl.querySelector('.v5-widget-tab.active');if(!act)return;
  tabProgrammaticUntil=Date.now()+450;
  const c=act.getBoundingClientRect().left-tabsEl.getBoundingClientRect().left+tabsEl.scrollLeft+act.offsetWidth/2;
  tabsEl.scrollTo({left:c-tabsEl.clientWidth/2,behavior});
 }
 function syncV5(){
  const meta=sym(),display=meta.symbol||state.symbol;
  const title=$id('v5LegendTitle');
  if(title)title.textContent=(meta.name&&meta.name!==display?meta.name:display)+' · '+shortLabel(state.tf);
  const count=$id('v5IndCount');
  if(count){const n=state.indicators?state.indicators.length:state.enabled.length;const hidden=$id('indicatorChips')?.classList.contains('ind-list-collapsed');count.textContent=(hidden?'∨ ':'∧ ')+n}
  document.querySelectorAll('#mobilePairWheel button').forEach(b=>{const t=b.textContent.trim();if(/^[A-Z]{6,7}$/.test(t))b.textContent=t.endsWith('USDT')?t.slice(0,-4)+'/USDT':t.slice(0,-3)+'/'+t.slice(-3)});
  const focusedWidget=workspaceState.focus?.[workspaceState.tab]||workspaceWidgets(workspaceState,workspaceState.tab)[0]||'grafik';
  const sic=$id('v5SymbolIcon');if(sic)sic.textContent=meta.icon||'•';
  // Tab widget bawah gaya Charting: deretan tab widget aktif bisa digeser,
  // tap pindah widget, tap tab aktif (chevron) membuka sheet Widget.
  // IDE mobile full halaman: editor memenuhi layar, tidak terbagi chart.
  const ideFull=window.matchMedia('(max-width:760px)').matches&&focusedWidget==='editor'&&!$('bottomPanel')?.classList.contains('collapsed');
  document.body.classList.toggle('ide-full',ideFull);
  if(ideFull){
   const run=$id('runPine');if(run&&run.dataset.ideLabel!=='1'){run.dataset.ideLabel='1';run.textContent='Tambahkan ke grafik'}
   const lab=document.querySelector('.editor-label');if(lab&&/untitled/i.test(lab.textContent))lab.textContent='Skrip belum disimpan';
  }
  const tabsEl=$id('v5WidgetTabs');
  if(tabsEl){
   const widgets=workspaceWidgets(workspaceState,workspaceState.tab);
   if(!tabsEl.dataset.scrollBound){
    tabsEl.dataset.scrollBound='1';
    tabsEl.addEventListener('scroll',()=>{
     if(Date.now()<tabProgrammaticUntil)return;
     clearTimeout(tabScrollTimer);
     tabScrollTimer=setTimeout(()=>{
      const center=tabsEl.scrollLeft+tabsEl.clientWidth/2;
      let best=null,bestDist=Infinity;
      tabsEl.querySelectorAll('[data-widget-tab]').forEach(b=>{
       const bc=b.getBoundingClientRect().left-tabsEl.getBoundingClientRect().left+tabsEl.scrollLeft+b.offsetWidth/2;
       const d=Math.abs(bc-center);
       if(d<bestDist){bestDist=d;best=b}
      });
      const id=best?.dataset.widgetTab;
      const cur=workspaceState.focus?.[workspaceState.tab]||workspaceWidgets(workspaceState,workspaceState.tab)[0];
      if(id&&id!==cur){tabScrollKeepLeft=tabsEl.scrollLeft;openWorkspaceWidget(workspaceState.tab,id)}
     },160);
    },{passive:true});
   }
   const sig=workspaceState.tab+'|'+widgets.join(',')+'|'+focusedWidget+'|'+(meta.icon||'');
   if(tabsEl.dataset.sig!==sig){
    tabsEl.dataset.sig=sig;
    const keepLeft=tabScrollKeepLeft;tabScrollKeepLeft=null;
    tabsEl.innerHTML=widgets.map(id=>{const m=WIDGET_META[id]||{icon:'•',title:id};const active=id===focusedWidget;
     return '<button type="button" role="tab" aria-selected="'+active+'" class="v5-widget-tab'+(active?' active':'')+'" data-widget-tab="'+id+'"><span class="v5-ws-icon" aria-hidden="true">'+esc(id==='grafik'?(meta.icon||'•'):m.icon)+'</span><span>'+esc(m.title)+'</span>'+(active?'<svg class="v5-chev" aria-hidden="true"><use href="#i-chevron"/></svg>':'')+'</button>'}).join('');
    tabsEl.querySelectorAll('[data-widget-tab]').forEach(b=>b.onclick=()=>{
     const id=b.dataset.widgetTab;
     if(id===(workspaceState.focus?.[workspaceState.tab]||widgets[0]))toggleSheet('widget');
     else openWorkspaceWidget(workspaceState.tab,id);
    });
    if(keepLeft!=null){tabsEl.scrollLeft=keepLeft;centerWidgetTab(tabsEl,'smooth')}
    else centerWidgetTab(tabsEl);
   }
  }
  const tb=$id('v5TradeBar'),bilah=getTradingDisplayPrefs().controls==='buysell';
  if(tb){tb.classList.toggle('hidden',!bilah);
   const last=paperPrice(state.symbol),half=last?Math.max(last*0.00005,0.005):0;
   const base=ruangSymbolLabel().split('/')[0];
   if($id('v5BidPrice'))$id('v5BidPrice').textContent=last?displayNum(last-half,state.symbol):'–';
   if($id('v5AskPrice'))$id('v5AskPrice').textContent=last?displayNum(last+half,state.symbol):'–';
   if($id('v5SellLabel'))$id('v5SellLabel').textContent='Jual '+base;
   if($id('v5BuyLabel'))$id('v5BuyLabel').textContent='Beli '+base;
   const nom=Number(localStorage.getItem('tradingwise-trade-nominal'))||0;
   if($id('v5NominalVal'))$id('v5NominalVal').textContent=nom?String(nom):'—';
  }
  const pb=$id('v5PanelBtn');if(pb)pb.setAttribute('aria-pressed',String(bilah));
 }
 window.addEventListener('tw:ui-render',syncV5);
 window.addEventListener('tw:auth-changed',syncV5);
 setInterval(syncV5,700);
 syncV5();
}

let buySellWidget=null;
function renderTradeControls(){
 const on=getTradingDisplayPrefs().controls==='buysell';
 const old=$('csTradeControls');if(old)old.remove(); // tombol lama (fixed) tidak lagi dipakai
 if(!buySellWidget){
  buySellWidget=mountBuySellWidget({
   stage:$('chartStage'),
   getVisible:()=>getTradingDisplayPrefs().controls==='buysell'||workspaceState.tab==='trading',
   getPrice:()=>paperPrice(state.symbol),
   getLot:()=>Number($('paperQty')?.value)||0.01,
   setLot:v=>{const q=$('paperQty');if(q)q.value=v},
   onBuy:lot=>{try{paperOpen({side:'buy',qty:lot,leverage:1});setPanel('trade')}catch(err){toast(err.message,'error')}},
   onSell:lot=>{try{paperOpen({side:'sell',qty:lot,leverage:1});setPanel('trade')}catch(err){toast(err.message,'error')}},
   formatPrice:v=>displayNum(v,state.symbol),
   loadPosition:()=>{try{return hybridStorage().light.getCategory('widgetPositions',{}).buySell||null}catch{return null}},
   savePosition:pos=>{try{const all=hybridStorage().light.getCategory('widgetPositions',{});hybridStorage().light.setCategory('widgetPositions',{...all,buySell:pos})}catch{}}
  });
 }
 buySellWidget.render();
 buySellWidget.updatePrice(paperPrice(state.symbol));
 syncBuySellToggles();
}
function syncBuySellToggles(){
 const on=getTradingDisplayPrefs().controls==='buysell';
 const cb=$('paperBuySellToggle');if(cb)cb.checked=on;
 document.querySelectorAll('[data-buysell-toggle]').forEach(el=>{el.checked=on});
}
function setBuySellVisible(on){ui.setTradingControls?.(on?'buysell':'hidden');syncBuySellToggles()}
function updateTF(input){const tf=normalizeTf(input);if(!tf)return;rememberLeftEdge(tf);if(!tfAvail(tf).ok&&!(multi&&multi.layout!=='1'&&multi.active>0))return toast(shortLabel(tf)+': '+tfAvail(tf).reason,'error');if(multi?.route('interval',tf)||state.tf===tf)return;if(drawingLayer.ready)state.drawings[drawingKey()]=drawingLayer.drawings;state.tf=tf;state.compareSeries=null;state.compareSymbol=null;loadMarket()}
async function refreshTickers(){try{const tickers=await fetchTickers(state.watchlist);for(const row of tickers){cache[row.symbol]={...cache[row.symbol],last:row.last,change:row.change,marketState:row.marketState,stale:row.stale,source:row.source};if(row.symbol===state.symbol&&state.marketState!==row.marketState){state.marketState=row.marketState;renderHeader();renderDetails()}}renderWatchlist()}catch(e){console.warn('Watchlist provider:',e.message)}}
function priceDecimals(v,id){const t=displayNum(v,id),dot=t.indexOf('.');return dot<0?0:t.length-dot-1}
// Tahap 5 — grup watchlist lipat (disimpan lokal).
const WATCH_GROUPS_KEY='tradingwise-watchlist-groups-v1';
let collapsedGroups=(()=>{try{return normalizeCollapsedGroups(JSON.parse(localStorage.getItem(WATCH_GROUPS_KEY)||'[]'))}catch{return []}})();
function saveCollapsedGroups(){try{localStorage.setItem(WATCH_GROUPS_KEY,JSON.stringify(collapsedGroups))}catch{}}
function renderWatchlist(){
 const root=$('watchRows'),active=ui.orderWatchlist(state.watchlist,cache),old=new Map([...root.querySelectorAll('[data-symbol]')].map(x=>[x.dataset.symbol,x]));
 // Header grup Tahap 5 dihapus dulu agar diff baris berbasis indeks tetap benar.
 root.querySelectorAll('.watch-group-header').forEach(h=>h.remove());
 const groupOf=id=>groupWatchlist([id],marketInfo)[0]?.id||'other';
 for(let i=0;i<active.length;i++){
  const id=active[i],info=marketInfo(id),p=cache[id]||{},change=Number.isFinite(p.change)?p.change:null,closed=p.marketState==='closed',stale=p.stale,pinned=ui.hasFavorite('symbols',id);
  let row=old.get(id);if(!row){row=document.createElement('div');row.dataset.symbol=id;row.setAttribute('role','button');row.tabIndex=0;row.innerHTML='<div class="sym"><span class="wl-flag" title=""></span><button class="favorite-inline" type="button" aria-label="Favorit" title="Favorit"></button><span class="sym-coin"></span><span class="sym-text"><span class="watch-symbol-name"></span><small></small></span></div><span class="right watch-price"></span><span class="right chg-abs"></span><span class="right chg"></span>';row.querySelector('button').dataset.watchStar=id}
  old.delete(id);row.className='watch-row'+(id===state.symbol?' selected':'');row.style.display='';row.dataset.provider=info.provider;row.dataset.favorite=String(pinned);row.dataset.watchGroup=groupOf(id);row.title=(info.market||'Pasar')+(closed?' · TUTUP':stale?' · STALE':'');
  const group=WATCHLIST_GROUP_MAP[row.dataset.watchGroup]||WATCHLIST_GROUP_MAP.other;
  const flag=row.querySelector('.wl-flag');flag.style.setProperty('--flag',group.flag);flag.title='Grup '+group.label;
  const star=row.querySelector('.favorite-inline');star.classList.toggle('is-favorite',pinned);star.textContent=pinned?'★':'☆';star.setAttribute('aria-pressed',String(pinned));
  row.querySelector('.sym-coin').textContent=info.icon||'•';row.querySelector('.watch-symbol-name').textContent=info.symbol||id;row.querySelector('.sym-text small').textContent=(info.name&&info.name!==info.symbol?info.name+' · ':'')+(info.market||'Pasar')+(closed?' · TUTUP':stale?' · STALE':'');
  row.querySelector('.watch-price').innerHTML=Number.isFinite(p.last)?esc(displayNum(p.last,id))+'<span class="watch-pip" title="Harga real-time · presisi Tahap 1">◐</span>':'–';const chg=row.querySelector('.chg');chg.className='right chg '+(change===null||closed?'':change>=0?'up':'down');chg.textContent=change===null||closed?'–':pct(change);
  let chgAbs=row.querySelector('.chg-abs');if(!chgAbs){chgAbs=document.createElement('span');chg.before(chgAbs)}const absChange=change!==null&&!closed&&Number.isFinite(p.last)&&change>-100?p.last-p.last/(1+change/100):null;chgAbs.className='right chg-abs '+(absChange===null?'':absChange>=0?'up':'down');chgAbs.textContent=absChange===null?'–':(absChange>0?'+':absChange<0?'−':'')+Math.abs(absChange).toLocaleString('en-US',{minimumFractionDigits:priceDecimals(p.last,id),maximumFractionDigits:priceDecimals(p.last,id)});
  if(root.children[i]!==row)root.insertBefore(row,root.children[i]||null);
 }
 for(const row of old.values())row.remove();
 // Header grup lipat Tahap 5 (Commodity / Crypto / FX / Lainnya).
 for(const group of groupWatchlist(active,marketInfo)){
  const firstId=group.items[0],firstRow=root.querySelector('[data-symbol="'+CSS.escape(firstId)+'"]');
  if(!firstRow)continue;
  const collapsed=collapsedGroups.includes(group.id);
  const header=document.createElement('div');
  header.className='watch-group-header';header.dataset.watchGroup=group.id;header.setAttribute('role','button');header.tabIndex=0;
  header.setAttribute('aria-expanded',String(!collapsed));
  header.innerHTML='<span class="wl-flag" style="--flag:'+group.flag+'"></span><strong>'+esc(group.label)+'</strong><span class="wl-group-count">'+group.items.length+'</span><span class="wl-caret">'+(collapsed?'▸':'▾')+'</span>';
  firstRow.before(header);
  if(collapsed)for(const id of group.items){const r=root.querySelector('[data-symbol="'+CSS.escape(id)+'"]');if(r)r.style.display='none'}
 }
 root.onclick=e=>{const gh=e.target.closest('[data-watch-group]:not([data-symbol])');if(gh){collapsedGroups=toggleCollapsedGroup(collapsedGroups,gh.dataset.watchGroup);saveCollapsedGroups();renderWatchlist();return}const row=e.target.closest('.watch-row');if(!row)return;const star=e.target.closest('[data-watch-star]');if(star){ui.toggleFavorite('symbols',star.dataset.watchStar);return}updateSymbol(row.dataset.symbol);if(isMobileLayout())mobile.showChart()};
 root.onkeydown=e=>{if(e.target.matches('.watch-row')&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.target.click()}};
 mobile.updateWatchCount();
}
function renderObjects(){
 const root=$('objectList');if(!root)return;
 const icon=id=>'<svg aria-hidden="true"><use href="#i-'+id+'"/></svg>';
 const btn=(d,action,ic,label,active=false)=>'<button type="button" class="drawing-object-action'+(active?' active':'')+'" data-object-action="'+action+'" data-object-id="'+esc(d.id)+'" title="'+label+'" aria-label="'+label+'">'+icon(ic)+'</button>';
 const drawings=drawingLayer.drawings.map(d=>'<div class="drawing-object-row'+(d.id===drawingLayer.selected?' selected':'')+(d.hidden?' is-hidden':'')+'"><button type="button" class="drawing-object-label" data-object-action="select" data-object-id="'+esc(d.id)+'"><span class="drawing-object-name">'+esc(TOOL_CATALOG[d.type]?.label||d.type)+'</span><small>'+esc(d.text||'Drawing')+'</small></button>'+btn(d,'edit','settings','Pengaturan')+btn(d,'lock','lock','Kunci / lepas',d.locked)+btn(d,'hide','eye','Sembunyikan / tampilkan',d.hidden)+btn(d,'duplicate','copy','Duplikat')+btn(d,'delete','trash','Hapus')+'</div>').join('');
 const indicators=state.indicators.map(inst=>{const e=indEntries.find(x=>x.inst.instanceId===inst.instanceId);return '<div class="object-item'+(inst.hidden?' is-hidden':'')+'"><div><strong>'+esc(e?.label||indicatorName(inst.indicatorId))+'</strong><small>Indikator'+(inst.hidden?' · tersembunyi':'')+'</small></div><button class="delete-x" data-object-indicator="'+esc(inst.instanceId)+'" aria-label="Hapus indikator">×</button></div>'}).join('');
 const next='<div class="drawing-object-heading">DRAWINGS · '+drawingLayer.drawings.length+'</div>'+(drawings||'<div class="side-info">Belum ada drawing.</div>')+'<div class="drawing-object-heading">INDICATORS · '+state.indicators.length+'</div>'+indicators;
 // Do not replace DOM on each market tick when the contents did not change.
 if(root.dataset.markup===next)return;root.dataset.markup=next;root.innerHTML=next;
 root.onclick=e=>{const indicator=e.target.closest('[data-object-indicator]');if(indicator){indicatorAction('remove',indicator.dataset.objectIndicator);return}
  const b=e.target.closest('[data-object-action]');if(!b)return;const id=b.dataset.objectId,action=b.dataset.objectAction;
  if(action==='select'){drawingLayer.setTool('pointer');drawingLayer.select(id);if(isMobileLayout())mobile.showChart()}
  if(action==='edit')drawingLayer.onEdit(id);
  if(action==='lock')drawingLayer.toggleFlag(id,'locked');
  if(action==='hide')drawingLayer.toggleFlag(id,'hidden');
  if(action==='duplicate')drawingLayer.duplicate(id);
  if(action==='delete')drawingLayer.remove(id);
 };
}
// Desktop Signal drawer: same shared pane as mobile Pusat analisa (src/signal-panel.js), same facade.
function renderSignalDrawer(){const root=$('signalDrawer');if(!root)return;root.innerHTML=signalPaneHtml({signals:signalFacade,candleCount:state.candles.length,idPrefix:'desk'});void refreshSignalPane(root,{signals:signalFacade,marketInfo,formatPrice:(n,sym)=>displayNum(n,sym),candleCount:state.candles.length})}
function signalDrawerEvent(e){const root=$('signalDrawer');if(!root||state.rightView!=='signal')return;handleSignalPaneEvent(root,e,{signals:signalFacade,onFocus:row=>{signalFacade.focus(row);renderSignalDrawer()},refresh:()=>renderSignalDrawer()})}
window.addEventListener('tw:signals-seeded',()=>{if(state.rightView==='signal'&&!$('rightbar')?.classList.contains('shrunk'))renderSignalDrawer()});
function setRight(view,open=true,remember=open){view=normalizeRightPanel(view);state.rightView=view;document.querySelectorAll('.rail[data-right]').forEach(b=>{const on=b.dataset.right===view;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on))});for(const id of RIGHT_PANEL_IDS)$(rightViewId(id))?.classList.toggle('hidden',id!==view);$('rightTitle').textContent=rightPanel(view).title;const extra=['hotlists','calendar','news','notifications','signal','copilot'].includes(view);$('aiKeyBtn')?.classList.toggle('hidden',view!=='copilot');if(view==='copilot')copilot?.render();$('addSymbolBtn').classList.toggle('hidden',extra);$('rightMoreBtn').classList.toggle('hidden',extra);if(view==='alerts'){renderAlerts();void loadServerAlerts({interactive:false});}if(view==='objects')renderObjects();if(view==='hotlists')void loadHotlists();if(view==='calendar')void loadCalendarPanel();if(view==='news')void loadNewsPanel();if(view==='signal')renderSignalDrawer();if(view==='notifications'){renderNotifications();notifications.markAllRead();updateNotifBadge()}if(remember)ui.setLayout('rightPanel',view);if(open){$('rightbar').classList.add('expanded');$('rightbar').classList.remove('shrunk');ui.setLayout('sidebarCollapsed',false)}syncRightToggle()}
function syncRightToggle(){const b=$('rightToggle');if(b)b.setAttribute('aria-expanded',String(!$('rightbar').classList.contains('shrunk')))}
// ---- Notifications (session log of real app events) ----
const notifications=createNotificationLog();let notifFilter='all';
function logEvent(entry){if(!entry)return;const item=notifications.push(entry);if(!item)return;if(state.rightView==='notifications'&&!$('rightbar').classList.contains('shrunk')&&!$('notificationsView').classList.contains('hidden')){notifications.markAllRead();renderNotifications()}updateNotifBadge()}
function updateNotifBadge(){const b=$('notifBadge');if(!b)return;const n=notifications.unread;b.textContent=n>99?'99+':String(n);b.classList.toggle('hidden',!n)}
function renderNotifications(){const root=$('notifList');if(!root)return;document.querySelectorAll('[data-notif-filter]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.notifFilter===notifFilter)));const items=notifications.list(notifFilter);root.innerHTML=items.map(n=>'<div class="notif-item '+n.level+'"><span class="notif-dot" aria-hidden="true"></span><div><strong>'+esc(n.title)+'</strong>'+(n.detail?'<small>'+esc(n.detail)+'</small>':'')+'</div><time>'+esc(new Date(n.time).toLocaleTimeString('en-GB',{hour12:false}))+'</time></div>').join('')||'<div class="side-info">Belum ada notifikasi di sesi ini. Trigger alert, event SMC server dan perubahan koneksi akan muncul di sini.</div>'}
// ---- Hotlists (Binance Spot 24h statistics) ----
const hotlist={kind:'gainers',quote:'USDT',data:null,loading:false,timer:null,error:''};
// Desktop calendar panel: same /api/calendar data as mobile Jelajahi, rendered with the existing hotlist row styles.
const econ={data:null,loading:false,error:'',status:0,at:0,timer:null};
async function loadCalendarPanel(force=false){if(econ.loading)return;if(!force&&econ.data&&Date.now()-econ.at<60000){renderCalendarPanel();return}econ.loading=true;econ.error='';renderCalendarPanel();try{econ.data=await fetchCalendar({refresh:force});econ.status=200;econ.at=Date.now()}catch(e){econ.error=e.message||'Kalender tidak tersedia';econ.status=Number(e.status)||0}finally{econ.loading=false;renderCalendarPanel()}clearTimeout(econ.timer);econ.timer=setTimeout(()=>{if(state.rightView==='calendar'&&!$('rightbar').classList.contains('shrunk'))void loadCalendarPanel()},300000)}
function renderCalendarPanel(){const root=$('calendarRows'),meta=$('calendarMeta');if(!root)return;const d=econ.data,off=!d&&(econ.status===503||econ.status===404);$('calendarEmpty').classList.toggle('hidden',!off);root.classList.toggle('hidden',off);meta.textContent=econ.loading&&!d?'Memuat…':d?('Update '+new Date(d.updatedAt*1000).toLocaleTimeString('en-GB',{hour12:false,hour:'2-digit',minute:'2-digit'})+(d.stale?' · cache lama':'')):'–';$('calendarFoot').textContent='Kalender ekonomi · waktu di zona waktu perangkat';if(off)return;if(econ.error&&!d){root.innerHTML='<div class="side-info">Kalender tidak tersedia: '+esc(econ.error)+'</div>';return}if(!d){root.innerHTML='<div class="side-info">Memuat kalender ekonomi…</div>';return}const filters=calendarFilters(),all=Array.isArray(d.items)?d.items:[],items=filterCalendarEvents(all,filters),nowSec=Date.now()/1000;let first=null;if(!all.length){root.innerHTML='<div class="side-info">Tidak ada event minggu ini.</div>';return}if(!items.length){root.innerHTML='<div class="cal-empty"><strong>Tidak ada event yang cocok</strong><p>'+all.length+' event minggu ini tersembunyi oleh filter.</p><button type="button" class="cal-pill" data-cal-reset>Tampilkan semua</button></div>';return}root.innerHTML=calendarDays(items).map(day=>'<div class="drawing-object-heading cal-day">'+esc(day.label.toUpperCase())+'</div>'+day.events.map(e=>{const id=first===null&&e.time>=nowSec-3600?(first='calNext'):'';return calendarCard(e,id,nowSec)}).join('')).join('');const next=$('calNext');if(next)root.scrollTop=Math.max(0,next.offsetTop-root.offsetTop-30)}
function calendarFilters(){return normalizeCalendarFilters(ui.exportPrefs().calendarFilters)}
function syncCalendarFilters(){const f=calendarFilters();document.querySelectorAll('[data-cal-impact]').forEach(b=>{const on=b.dataset.calImpact===f.impact;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on))});document.querySelectorAll('[data-cal-currency]').forEach(b=>{const on=b.dataset.calCurrency===f.currency;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on))})}
function setCalendarFilters(patch){ui.setLayout('calendarFilters',{...calendarFilters(),...patch});syncCalendarFilters();renderCalendarPanel()}
// One event card — Tahap 5: layout padat 3 baris tanpa header kolom berulang.
// Baris 1: jam + strip warna impact + kode mata uang + badge status dinamis.
// Baris 2: judul event tebal. Baris 3: Akt • Prak • Sblm sejajar 1 baris.
// Badge Good/Bad hanya bila aktual benar-benar ada (lihat calendar-mobile-model).
// One event card — Tahap 5: layout padat 3 baris tanpa header kolom berulang.
// Baris 1: jam + strip warna impact + kode mata uang + badge status dinamis.
// Baris 2: judul event tebal. Baris 3: Akt • Prak • Sblm sejajar 1 baris.
// Badge Good/Bad hanya bila aktual benar-benar ada (lihat calendar-mobile-model).
function calendarCard(e,id,nowSec){const tier=impactTier(e.impact),c=compactCalendarCard(e,nowSec),badge=c.badge,toneCls=badge.kind==='good'?'cal-better':badge.kind==='bad'?'cal-worse':'';return '<div class="cal-card cal-'+tier+(c.past?' cal-past':'')+'"'+(id?' id="'+id+'"':'')+' title="'+esc(e.title)+'">'+'<div class="cal-row1"><span class="cal-time">'+esc(e.tentative?'Tentatif':c.time)+'</span><span class="cal-strip" aria-hidden="true"></span><span class="cal-cur">'+esc(c.currency)+'</span><span class="cal-badge cal-badge-'+badge.kind+'">'+esc(badge.label)+'</span></div>'+'<div class="cal-title">'+esc(c.title)+'</div>'+'<div class="cal-row3"><span>Akt: <b class="'+toneCls+'">'+esc(c.actual)+'</b></span><span>Prak: <b>'+esc(c.forecast)+'</b></span><span>Sblm: <b>'+esc(c.previous)+'</b></span></div></div>'}
// Desktop news panel: same /api/news data as mobile Jelajahi, rendered with the existing calendar/object row styles.
const newsPanel={data:null,loading:false,error:'',status:0,at:0,timer:null};
let newsWatchlistOnly=false,lastNewsItems=[];
// Tahap 5 — In-App Reader: klik berita membuka artikel di dalam aplikasi.
const newsReader=mountNewsReader({openModal,closeModal,toast,onOpenSymbol:code=>openSymbolFromCode(code)});
async function openSymbolFromCode(code){
 const clean=String(code||'').toUpperCase().replace(/[^A-Z]/g,'');
 const fromWatchlist=state.watchlist.find(x=>String(marketInfo(x).symbol||'').toUpperCase().replace(/[^A-Z]/g,'').startsWith(clean));
 if(fromWatchlist){updateSymbol(fromWatchlist);return}
 try{
  const data=await searchSymbols({provider:'ALL',q:clean,limit:5});
  const hit=(data.items||[]).find(x=>String(x.symbol||'').toUpperCase().includes(clean));
  if(hit){updateSymbol(hit.id);return}
 }catch{}
 toast('Simbol '+clean+' tidak ditemukan di katalog','error');
}
async function loadNewsPanel(force=false){if(newsPanel.loading)return;if(!force&&newsPanel.data&&Date.now()-newsPanel.at<60000){renderNewsPanel();return}newsPanel.loading=true;newsPanel.error='';renderNewsPanel();try{newsPanel.data=await fetchNews({limit:60,refresh:force});newsPanel.status=200;newsPanel.at=Date.now()}catch(e){newsPanel.error=e.message||'Berita tidak tersedia';newsPanel.status=Number(e.status)||0}finally{newsPanel.loading=false;renderNewsPanel()}clearTimeout(newsPanel.timer);newsPanel.timer=setTimeout(()=>{if(state.rightView==='news'&&!$('rightbar').classList.contains('shrunk'))void loadNewsPanel()},300000)}
function renderNewsPanel(){const root=$('newsRows'),meta=$('newsMeta');if(!root)return;const d=newsPanel.data,off=!d&&(newsPanel.status===503||newsPanel.status===404);$('newsEmpty').classList.toggle('hidden',!off);root.classList.toggle('hidden',off);meta.textContent=newsPanel.loading&&!d?'Memuat…':d?('Update '+new Date(d.updatedAt*1000).toLocaleTimeString('en-GB',{hour12:false,hour:'2-digit',minute:'2-digit'})+(d.stale?' · cache lama':'')):'–';if(off)return;if(newsPanel.error&&!d){root.innerHTML='<div class="side-info">Berita tidak tersedia: '+esc(newsPanel.error)+'</div>';return}if(!d){root.innerHTML='<div class="side-info">Memuat berita pasar…</div>';return}
 // Tahap 5 — "Berita berdasarkan daftar pantau": filter feed nyata ke simbol watchlist.
 const codes=watchlistBaseCodes(state.watchlist,marketInfo);
 const items=newsWatchlistOnly?filterNewsItems(d.items||[],{category:'watchlist',watchlistCodes:codes}):(d.items||[]);
 lastNewsItems=items;
 root.innerHTML=(newsWatchlistOnly?'<button type="button" class="news-filter-chip" data-news-clear-filter>🔍 Daftar Pantau ('+codes.join(', ')+') · klik untuk hapus filter</button>':'')
  +items.map((n,i)=>{return '<div class="object-item" role="link" tabindex="0" data-news-index="'+i+'" title="'+esc(n.summary||n.title)+'"><div><strong>'+esc(n.title)+'</strong><small>'+esc(formatNewsMeta(n.published,n.source,{category:n.category}))+'</small></div></div>'}).join('')||'<div class="side-info">Belum ada berita dari sumber RSS.</div>'}
function openNewsUrl(url){if(/^https?:\/\//i.test(url||''))window.open(url,'_blank','noopener,noreferrer')}
async function loadHotlists(force=false){if(hotlist.loading)return;if(!force&&hotlist.data&&hotlist.data.quote===hotlist.quote&&Date.now()/1000-hotlist.data.updatedAt<55){renderHotlists();return}hotlist.loading=true;hotlist.error='';renderHotlists();try{hotlist.data=await fetchHotlists({quote:hotlist.quote,limit:25})}catch(e){hotlist.error=e.message||'Hotlist tidak tersedia'}finally{hotlist.loading=false;renderHotlists()}clearTimeout(hotlist.timer);hotlist.timer=setTimeout(()=>{if(state.rightView==='hotlists'&&!$('rightbar').classList.contains('shrunk'))void loadHotlists(true)},60000)}
function renderHotlists(){const root=$('hotlistRows'),meta=$('hotlistMeta');if(!root)return;document.querySelectorAll('[data-hotlist]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.hotlist===hotlist.kind)));const d=hotlist.data&&hotlist.data.quote===hotlist.quote?hotlist.data:null;meta.textContent=hotlist.loading&&!d?'Memuat…':d?('Update '+new Date(d.updatedAt*1000).toLocaleTimeString('en-GB',{hour12:false,hour:'2-digit',minute:'2-digit'})+(d.stale?' · cache lama':'')):'–';if(hotlist.error&&!d){root.innerHTML='<div class="side-info">Hotlist tidak tersedia: '+esc(hotlist.error)+'</div>';return}if(!d){root.innerHTML='<div class="side-info">Memuat statistik 24 jam…</div>';return}const rows=d[hotlist.kind]||[];root.innerHTML=rows.map((x,i)=>'<div class="hotlist-row'+(x.id===state.symbol?' active':'')+'" role="button" tabindex="0" data-hot-symbol="'+esc(x.id)+'" title="Buka '+esc(x.symbol)+'"><div class="hot-sym"><span class="hot-rank">'+(i+1)+'</span><span class="hot-base">'+esc(x.base)+'</span></div><span class="num">'+esc(displayNum(x.last,x.id))+'</span><span class="num '+(x.change>=0?'up':'down')+'">'+esc(pct(x.change))+'</span><span class="num muted">'+esc(compactVolume(x.quoteVolume))+'</span></div>').join('')||'<div class="side-info">Tidak ada pasangan yang memenuhi syarat untuk '+esc(hotlist.quote)+'.</div>'}
function openHotSymbol(id){if(!id)return;hydrateMarketInfo([id]).then(()=>{renderHeader()}).catch(()=>{});updateSymbol(id)}
function setPanel(name){state.panel=name;document.querySelectorAll('[data-panel]').forEach(x=>x.classList.toggle('active',x.dataset.panel===name));for(const id of ['pine','tester','trade'])$('pane'+id[0].toUpperCase()+id.slice(1)).classList.toggle('hidden',id!==name);$('bottomPanel').classList.remove('collapsed');ui.setLayout('panelCollapsed',false)}
// setup(body) may return a function: it runs once when the modal closes by any route (×, backdrop, Esc, Android back,
// another modal opening) — drawing settings use it so Batal / dismiss reverts the live preview.
let modalCleanup=null;
const runModalCleanup=()=>{const f=modalCleanup;modalCleanup=null;if(typeof f==='function'){try{f()}catch(e){console.warn('modal cleanup',e)}}};
function openModal(title,html,setup){runModalCleanup();const body=$('modalBody'),back=$('modalBackdrop');body.onclick=null;body.onchange=null;body.innerHTML=html;$('modalTitle').textContent=title;back.dataset.sheet=body.querySelector('#drawingPaletteV2')?'drawing-grid':body.querySelector('#symbolSearch,#indicatorSearch')?'search':body.querySelector('#analysisHub,#paperSheet')?'hub':body.querySelector('#drawingToolSearch')?'tools':'default';back.classList.remove('hidden');body.scrollTop=0;$('modalBackdrop').querySelector('.modal').style.transform='';sheetHistoryOpen();const cleanup=setup?.(body);if(typeof cleanup==='function')modalCleanup=cleanup;}
// Android back button closes a mobile sheet: one history entry per open sheet, reused if still current.
// Android back closes a mobile sheet via one history entry. Closing the sheet any other way (×, backdrop, submit)
// must drop that entry too, or the next back press is swallowed by a stale entry.
let sheetInHistory=false,sheetPopPending=false;
function sheetHistoryOpen(){if(!isMobileLayout()||sheetInHistory||sheetPopPending)return;try{if(!history.state?.twSheet)history.pushState({...(history.state||{}),twSheet:true},'');sheetInHistory=true}catch{}}
window.twHistoryPending=()=>sheetPopPending;
window.addEventListener('popstate',()=>{if(sheetPopPending){setTimeout(()=>{sheetPopPending=false;if(!$('modalBackdrop').classList.contains('hidden'))sheetHistoryOpen()},0);return}if(!sheetInHistory)return;if(!$('modalBackdrop').classList.contains('hidden')&&window.twSheetBack?.())return;sheetInHistory=false;if(!$('modalBackdrop').classList.contains('hidden'))closeModal()});
function closeModal(){runModalCleanup();const body=$('modalBody');if(sheetInHistory&&history.state?.twSheet){sheetPopPending=true;const depth=history.state.twSheetDepth===2?2:1;try{history.go(-depth)}catch{sheetPopPending=false}}sheetInHistory=false;$('modalBackdrop').classList.add('hidden');body.onclick=null;body.onchange=null;body.innerHTML=''}
function searchModal(mode='select'){
 openModal(mode==='add'?'Add to Watchlist':mode==='compare'?'Compare Symbol':'Symbol Search',`<div class="market-search-filters"><select id="symbolProvider"><option value="ALL">Semua pasar</option><option value="BINANCE">Crypto</option><option value="BIQUOTE">Pasar</option><option value="CTRADER">cTrader (OAuth)</option><option value="FAVORITES">★ Favorit saya</option></select><input id="symbolSearch" class="modal-search" placeholder="Cari BTCUSDT, XAUUSD, nama..." autofocus></div><button type="button" class="mini-btn" id="ctraderConnect">Connect cTrader (read-only)</button><div class="market-search-info" id="symbolCount">Mengambil katalog simbol...</div><div id="symbolResults" class="modal-list"></div>`,()=>{
 const field=$('symbolSearch'),list=$('symbolResults'),filter=$('symbolProvider'),count=$('symbolCount');
 $('ctraderConnect').onclick=()=>connectBroker(()=>{filter.value='CTRADER';search()});let request=0,abort=null,timer=null,offset=0,total=0;
 const search=async(append=false)=>{
  const current=++request;abort?.abort();abort=new AbortController();if(!append)offset=0;
  const provider=filter.value,q=field.value.trim();if(!append){list.innerHTML='<div class="side-info">Mencari katalog simbol...</div>';count.textContent='Loading...'}
  try{const result=provider==='FAVORITES'?ui.favoriteCatalog(q):await searchSymbols({q,provider,offset,limit:70,signal:abort.signal});if(current!==request||!list.isConnected||$('modalBackdrop').classList.contains('hidden'))return;
   total=result.total;offset+=result.items.length;const warning=Object.values(result.errors||{}).join(' | ');
   count.textContent=`${offset} / ${total.toLocaleString()} simbol${warning?' · '+warning:''}`;
   const markup=result.items.map(m=>`<div class="market-result"><button class="modal-symbol" data-select-symbol="${esc(m.id)}"><span><strong>${esc(m.symbol)}</strong><small>${esc(m.name)} · ${esc(m.market||'')} · ${esc(m.status)}</small></span><span class="right-tag">${esc(m.market||'Pasar')}</span></button><button class="favorite-toggle ${ui.hasFavorite('symbols',m.id)?'is-favorite':''}" data-fav-market="${esc(m.id)}" title="Simpan ke favorit" aria-label="Favorit simbol">${ui.hasFavorite('symbols',m.id)?'★':'☆'}</button></div>`).join('');
   if(!append)list.innerHTML=markup||`<div class="side-info">${warning?'Katalog tidak tersedia':'Simbol tidak ditemukan di katalog.'}</div>`;
   else list.querySelector('[data-load-more]')?.remove(),list.insertAdjacentHTML('beforeend',markup);
   list.querySelectorAll('[data-fav-market]').forEach(b=>b.onclick=()=>{ui.toggleFavorite('symbols',b.dataset.favMarket);if(provider==='FAVORITES')search();else{b.classList.toggle('is-favorite');b.textContent=ui.hasFavorite('symbols',b.dataset.favMarket)?'★':'☆'}});
   list.querySelectorAll('[data-select-symbol]').forEach(b=>b.onclick=()=>{const id=b.dataset.selectSymbol;
    if(mode==='add'){if(!state.watchlist.includes(id)){if(state.watchlist.length>=60)return toast('Maksimal 60 simbol watchlist','error');state.watchlist.push(id);renderWatchlist();persist();toast(`${id.split(':').at(-1)} masuk watchlist`)} }
    else if(mode==='compare'){closeModal();loadComparison(id);return}
    else {updateSymbol(id);if(isMobileLayout())mobile.showChart()}closeModal();
   });
   if(provider!=='FAVORITES'&&offset<total){list.insertAdjacentHTML('beforeend','<button class="outlined-full" data-load-more>Load more symbols</button>');list.querySelector('[data-load-more]').onclick=()=>search(true)}
  }catch(e){if(e.name==='AbortError')return;if(current!==request)return;count.textContent='Gagal memuat katalog';list.innerHTML=`<div class="side-info">${esc(e.message)}. Periksa koneksi.</div>`}
 };
 const schedule=()=>{clearTimeout(timer);timer=setTimeout(()=>search(),240)};
 filter.onchange=schedule;field.oninput=schedule;search();if(!isMobileLayout())field.focus();
 });
}
function smcSettingsModal(){
 const value=state.smcSettings;
 const groupHtml=SMC_GROUPS.map(([group,items],index)=>`<details class="smc-group" ${index===0||index===2?'open':''}><summary>${esc(group)}</summary><div class="smc-fields">${items.map(([id,label,type,a,b])=>`<label class="smc-field"><span>${esc(label)}</span>${type==='bool'?`<input type="checkbox" data-smc-field="${id}" ${value[id]?'checked':''}>`:type==='select'?`<select data-smc-field="${id}">${a.map(v=>`<option ${value[id]===v?'selected':''} value="${esc(v)}">${esc(v)}</option>`).join('')}</select>`:`<input data-smc-field="${id}" type="number" value="${value[id]}" step="${type==='int'?1:'any'}" min="${a}" max="${b}">`}</label>`).join('')}</div></details>`).join('');
 openModal('SMC Entry Models PRO v5 · Settings',`<div class="modal-help">Adaptasi JavaScript dari file indikator asli. M1 Sweep, M2 OB, M3 FVG, quality score, pending entry, SL/TP dan bias HTF. Tidak menjalankan Pine v6 asli; perbedaan data/pivot mungkin terjadi. Sinyal hanya dihitung dari candle tertutup.</div><div class="smc-settings-groups">${groupHtml}</div><div class="modal-actions"><button class="mini-btn" id="smcResetSettings">Reset default</button><button class="primary-tiny" id="smcApplySettings">Apply settings</button></div>`,()=>{
  $('smcResetSettings').onclick=()=>{state.smcSettings=smcSettings(SMC_DEFAULTS);closeModal();applyIndicators();persist();toast('SMC settings reset')};
  $('smcApplySettings').onclick=()=>{
   const values={...state.smcSettings};for(const el of document.querySelectorAll('[data-smc-field]')){const id=el.dataset.smcField;values[id]=el.type==='checkbox'?el.checked:el.type==='number'?Number(el.value):el.value;}
   state.smcSettings=smcSettings(values);closeModal();applyIndicators();persist();toast('SMC settings diperbarui','success');
  };
 });
}
function sessionSettingsModal(){
 const inst=state.indicators.find(x=>x.indicatorId===SESSION_ID);if(!inst){toast('Tambahkan dulu indikator Sesi Market','error');return}
 const value=normalizeSessionSettings(inst.inputs);
 const tz=getChartTimezone();
 const rowHtml=SESSION_KEYS.map(key=>{const s=value[key];return `<div class="modal-row"><label><input type="checkbox" data-session-enabled="${key}" ${s.enabled?'checked':''}> ${esc(s.name)}</label><span><input type="time" data-session-start="${key}" value="${minutesToHHMM(s.startMin)}" aria-label="Mulai ${esc(s.name)}"> – <input type="time" data-session-end="${key}" value="${minutesToHHMM(s.endMin)}" aria-label="Selesai ${esc(s.name)}"></span><input type="color" data-session-color="${key}" value="${esc(s.color)}" aria-label="Warna ${esc(s.name)}"></div>`}).join('');
 openModal('Sesi Market · Pengaturan',`<div class="modal-help">Jam acuan dalam WIB (Asia 07:00–12:00, London 14:00–18:00, New York 19:00–23:00). Label jam di chart memakai zona waktu perangkat${tz?' ('+esc(tz)+')':''}, jadi di WITA tampil 1 jam lebih larut dari WIB. Arsiran tipis, hanya penanda waktu — bukan sinyal trading.</div>${rowHtml}<div class="modal-row"><label><input type="checkbox" data-session-labels ${value.showLabels?'checked':''}> Tampilkan label nama sesi</label></div><div class="modal-actions"><button class="mini-btn" id="sessionResetSettings">Reset default</button><button class="primary-tiny" id="sessionApplySettings">Terapkan</button></div>`,()=>{
  $('sessionResetSettings').onclick=()=>{state.indicators=applyLegendAction(state.indicators,inst.instanceId,'settings',{inputs:{}});indicatorsChanged();closeModal();toast('Pengaturan sesi direset')};
  $('sessionApplySettings').onclick=()=>{
   const inputs={showLabels:document.querySelector('[data-session-labels]')?.checked!==false};
   for(const key of SESSION_KEYS){
    const start=hhmmToMinutes(document.querySelector('[data-session-start="'+key+'"]')?.value),end=hhmmToMinutes(document.querySelector('[data-session-end="'+key+'"]')?.value);
    if(start===null||end===null||end<=start){toast('Jam sesi '+key+' tidak valid','error');return}
    inputs[key]={startMin:start,endMin:end,color:document.querySelector('[data-session-color="'+key+'"]')?.value||value[key].color,enabled:document.querySelector('[data-session-enabled="'+key+'"]')?.checked!==false};
   }
   state.indicators=applyLegendAction(state.indicators,inst.instanceId,'settings',{inputs});indicatorsChanged();closeModal();toast('Pengaturan sesi diperbarui','success');
  };
 });
}
function indicatorsModal(){indUI.openCatalog({onAdd:id=>addIndicator(id),onRemoveCustom:removeCustomScript})}
function compareModal(){openModal('Compare Symbol',`<div class="modal-help">Perbandingan memakai candle riil dan dinormalisasi terhadap harga awal.</div><div class="modal-list"><button class="modal-symbol" id="compareClear"><strong>Remove comparison</strong></button><button class="modal-symbol" id="compareChoose"><strong>Cari simbol...</strong></button></div>`,()=>{$('compareClear').onclick=()=>{state.compareSeries=null;state.compareSymbol=null;applyIndicators();closeModal();toast('Comparison removed')};$('compareChoose').onclick=()=>searchModal('compare')})}
async function loadComparison(symbol){toast(`Memuat perbandingan ${symbol.split(':').at(-1)}...`);const currentSymbol=state.symbol,currentTf=state.tf;let data;try{data=await getCandles(symbol,currentTf)}catch(e){return toast(`Compare failed: ${e.message}`,'error')}if(state.symbol!==currentSymbol||state.tf!==currentTf)return;const lookup=new Map(data.candles.map(c=>[c.time,c.close]));const matching=state.candles.filter(c=>lookup.has(c.time));if(!matching.length)return toast('Tidak ada waktu candle yang sama untuk dibandingkan','error');const a=matching[0].close,b=lookup.get(matching[0].time);state.compareSymbol=symbol;state.compareSeries={key:'compare',name:`${symbol.split(':').at(-1)} (rebased)`,color:'#e690dd',pane:'main',values:state.candles.map(c=>lookup.has(c.time)?a*lookup.get(c.time)/b:null)};applyIndicators();toast(`Compare ${symbol.split(':').at(-1)}: ${data.note} (rebased)`,'success')}
// Chart type switch (header menu / Pusat analisa). Brick types (Renko, Kagi, …) have no time axis that matches the
// candles, so drawing tools fall back to the pointer there; indicators, SMC and drawings come back on time-based types.
function selectChartType(type){state.type=type;applyChartType();if(isSyntheticTf(state.tf)&&effectiveChartType(type,true)!==type)toast('Di timeframe '+shortLabel(state.tf)+' tipe ini ditampilkan sebagai Candle');if(!chart.timeBased)drawingLayer.setTool('pointer');applyIndicators();persist();typeMenu?.sync();toast('Tipe chart: '+(CHART_TYPE_LABEL[state.type]||state.type))}
// Alert API requires a per-session admin token; it is never persisted with the workspace.
const serverAlertState={rules:[],events:[],status:null};
const ALERT_TYPES=[['SMC_ZONE_INVALIDATED','Zona invalidated'],['SMC_NEW_BUY_PLAN','New BUY plan'],['SMC_NEW_SELL_PLAN','New SELL plan'],['SMC_ENTRY_BUY','ENTRY BUY'],['SMC_ENTRY_SELL','ENTRY SELL'],['SMC_TAKE_PROFIT','TAKE PROFIT'],['SMC_STOP_LOSS','STOP LOSS']];
function authToken(){let token=sessionStorage.getItem('lumavun-alert-token');if(!token){token=prompt('Masukkan ALERT_ADMIN_TOKEN dari konfigurasi server (hanya disimpan sampai tab ditutup):')?.trim();if(token)sessionStorage.setItem('lumavun-alert-token',token)}return token}
async function alertAPI(path,{method='GET',body}={}){
 const cloudMode=/\.vercel\.app$/i.test(location.hostname);
 const token=authToken();if(!token)throw Error('Token admin diperlukan untuk mengelola webhook');
 const endpoint=(cloudMode?'https://tradingwise-alerts.nexoraz.workers.dev':'')+'/api/alerts/'+path;
 const res=await fetch(endpoint,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,cache:'no-store'});
 const data=await res.json().catch(()=>({}));if(!res.ok){if(res.status===401)sessionStorage.removeItem('lumavun-alert-token');throw Error(data.error||'Alert API HTTP '+res.status)}return data;
}
async function loadServerAlerts({interactive=true}={}){
 const root=$('serverAlertList');if(!root)return;
 // Opening the sidebar must not pop a token prompt; only an explicit click asks for the admin token.
 let saved='';try{saved=sessionStorage.getItem('lumavun-alert-token')||''}catch{}
 if(!interactive&&!saved){root.innerHTML='<div class="side-info">Alert SMC server butuh ALERT_ADMIN_TOKEN (hanya disimpan selama tab terbuka).</div><button class="outlined-full" id="retryServerAlert">Hubungkan alert server</button>';root.querySelector('#retryServerAlert').onclick=()=>loadServerAlerts();return}
 root.textContent='Memuat aturan server...';
 try{const stat=await alertAPI('status');const [rules,events]=await Promise.all([alertAPI('rules'),alertAPI('events')]);
  Object.assign(serverAlertState,{status:stat,rules:rules.items||[],events:events.items||[]});for(const ev of [...serverAlertState.events].slice(0,30).reverse())logEvent({kind:'server',level:'info',title:`${ev.event||'SMC event'} · ${ev.symbol||''}`,detail:[ev.timeframe,ev.price!==undefined?'harga '+ev.price:''].filter(Boolean).join(' · '),key:'server-'+(ev.id||JSON.stringify(ev).slice(0,80)),time:Date.parse(ev.time||ev.createdAt||'')||undefined});
  root.innerHTML=`<div class="side-info">${stat.scheduled?'Cloudflare D1 · Cron setiap 5 menit':'Node server · '+stat.subscriptions+' stream'} · Webhook ${stat.webhookConfigured?'TERKONFIGURASI':'BELUM DIATUR'} · ${stat.pending} menunggu pengiriman</div>`+
   serverAlertState.rules.map(r=>`<div class="alert-item"><div><strong>${esc(r.symbol)} ${esc(r.interval)}</strong><small>${r.types.map(t=>esc(t.replace('SMC_',''))).join(', ')} · candle close</small></div><button class="delete-x" data-delete-server-rule="${esc(r.id)}" title="Hapus rule server">×</button></div>`).join('')+
   `<div class="side-info">Event terakhir: ${serverAlertState.events.slice(0,4).map(e=>`<div>${esc(e.event)} · ${esc(e.symbol)} · ${esc(e.timeframe)}</div>`).join('')||'Belum ada sinyal'}</div>`;
  root.querySelectorAll('[data-delete-server-rule]').forEach(b=>b.onclick=async()=>{if(!confirm('Hapus alert server ini?'))return;try{await alertAPI('rules/'+b.dataset.deleteServerRule,{method:'DELETE'});toast('Aturan server dihapus','success');await loadServerAlerts()}catch(e){toast(e.message,'error')}});
 }catch(e){root.innerHTML=`<div class="side-info">${esc(e.message)}</div><button class="outlined-full" id="retryServerAlert">Hubungkan alert server</button>`;root.querySelector('#retryServerAlert').onclick=()=>loadServerAlerts();}
}
function smcWebhookModal(){
 openModal('SMC v5 · Server Webhook Alert',`<div class="modal-help"><p>${/\.vercel\.app$/i.test(location.hostname)?'Alert SMC server berjalan setiap 5 menit untuk simbol pasar dan timeframe 5m/15m/30m/1h/4h/1d. Maksimal 3 aturan. Webhook perlu secret dan URL penerima.':'Aturan akan aktif melalui server ketika aplikasi ditutup, selama server hidup.'} Sinyal hanya dari candle yang sudah close.</p></div><div class="modal-row"><label>Symbol</label><strong>${esc(state.symbol.split(':').at(-1))}</strong></div><div class="modal-row"><label>Timeframe</label><strong>${esc(state.tf)}</strong></div><div class="modal-help"><strong>Jenis sinyal</strong></div><div class="alert-type-options">${ALERT_TYPES.map(([key,label])=>`<label><input type="checkbox" data-smc-type="${key}" ${['SMC_ENTRY_BUY','SMC_ENTRY_SELL','SMC_TAKE_PROFIT','SMC_STOP_LOSS'].includes(key)?'checked':''}> ${label}</label>`).join('')}</div><div class="modal-actions"><button class="mini-btn" id="smcWebhookCancel">Cancel</button><button class="primary-tiny" id="smcWebhookCreate">Create server alert</button></div>`,()=>{
  $('smcWebhookCancel').onclick=closeModal;
  $('smcWebhookCreate').onclick=async()=>{const types=[...document.querySelectorAll('[data-smc-type]:checked')].map(e=>e.dataset.smcType);if(!types.length)return toast('Pilih minimal satu event','error');const btn=$('smcWebhookCreate');btn.disabled=true;
   try{await alertAPI('rules',{method:'POST',body:{symbol:state.symbol,interval:state.tf,types,settings:state.smcSettings,active:true}});closeModal();setRight('alerts');toast('Alert SMC server aktif','success');await loadServerAlerts();}
   catch(e){toast(e.message,'error')}finally{btn.disabled=false}
  };
 });
}
function newAlertModal(atPrice){if(!state.candles.length)return toast('Belum ada candle untuk membuat alert','error');const last=state.candles.at(-1).close,current=typeof atPrice==='number'&&Number.isFinite(atPrice)?Number(atPrice.toPrecision(10)):last;openModal('Create Price Alert',`<div class="modal-row"><label>Symbol</label><strong>${esc(state.symbol.split(':').at(-1))}</strong></div><div class="modal-row"><label>Condition</label><select id="alertCondition"><option value="above"${current<last?'':' selected'}>Crossing above</option><option value="below"${current<last?' selected':''}>Crossing below</option></select></div><div class="modal-row"><label>Price</label><input id="alertPrice" type="number" step="any" value="${inputPrice(current,state.symbol)}"></div><p class="modal-warning">Alert hanya diperiksa saat tab terbuka dan data live diterima. Tidak mengirim email/push.</p><div class="modal-actions"><button class="mini-btn" id="alertCancel">Cancel</button><button class="mini-btn" id="alertServerSMC">SMC Webhook · Server</button><button class="primary-tiny" id="alertCreate">Create lokal</button></div>`,()=>{$('alertCancel').onclick=closeModal;$('alertServerSMC').onclick=smcWebhookModal;$('alertCreate').onclick=()=>{const price=+$('alertPrice').value;if(!(price>0))return toast('Harga harus di atas 0','error');state.alerts.push({id:Date.now().toString(36),symbol:state.symbol,side:$('alertCondition').value,price,triggered:false});persist();renderAlerts();closeModal();toast('Alert lokal dibuat','success')}})}
function renderAlerts(){csOverlay.render();const root=$('alertList');root.innerHTML=state.alerts.map(a=>`<div class="alert-item"><div><strong>${esc(a.symbol.split(':').at(-1))} ${a.side==='above'?'≥':'≤'} ${displayNum(a.price,a.symbol)}</strong><small>${a.triggered?'Triggered':'Active · local only'}</small></div><button class="delete-x" data-remove-alert="${esc(a.id)}">×</button></div>`).join('')||'<div class="side-info">Belum ada alert.</div>';root.querySelectorAll('[data-remove-alert]').forEach(b=>b.onclick=()=>{state.alerts=state.alerts.filter(a=>a.id!==b.dataset.removeAlert);persist();renderAlerts()})}
function checkAlerts(price){let updated=false;for(const a of state.alerts){if(a.symbol!==state.symbol||a.triggered)continue;if((a.side==='above'&&price>=a.price)||(a.side==='below'&&price<=a.price)){a.triggered=true;updated=true;logEvent({kind:'alert',level:'success',title:`Price alert: ${a.symbol.split(':').at(-1)} ${a.side==='above'?'≥':'≤'} ${displayNum(a.price,a.symbol)}`,detail:`Harga ${displayNum(price,a.symbol)} · alert lokal`,key:'local-'+a.id});toast(`Price alert: ${a.symbol.split(':').at(-1)} ${a.side} ${displayNum(a.price,a.symbol)}`,'success')}}if(updated){renderAlerts();persist()}}
function setTool(name){drawingLayer.setTool(name);}
function renderCodeLines(){const field=$('pineCode');$('lineNumbers').textContent=field.value.split('\n').map((_,i)=>i+1).join('\n')}
// Script Editor ↔ indicators. Built-ins are read-only: running / saving their code creates a NEW custom indicator.
function renderEditorLabel(){const el=document.querySelector('#panePine .editor-label');if(!el)return;const t=state.editorTarget;const def=t&&getDefinition(t.indicatorId,state.customScripts);el.textContent=def?def.name+(def.builtin?' · bawaan (read-only)':' · kustom'):'Untitled script'}
function pineStatus(text,kind=''){const st=$('pineStatus');st.className='editor-status'+(kind?' '+kind:'');st.textContent=text}
function openInEditor(inst){const def=getDefinition(inst.indicatorId,state.customScripts);if(!def)return;let src=def.source;try{src=substituteDefaults(def.source,scriptSchema(def.source),inst.inputs)}catch{}
 $('pineCode').value=src;state.pineCode=src;renderCodeLines();state.editorTarget={indicatorId:def.id,custom:!!def.custom,name:def.name};renderEditorLabel();setPanel('pine');
 pineStatus(def.adapter?'Adapter JavaScript: pengaturan lewat tombol gerigi. Contoh skrip SMC ringan di bawah bisa dijalankan sebagai indikator kustom.':def.builtin?'Kode sumber '+def.name+' (bawaan, read-only). Nilai input saat ini ditulis sebagai default. Ubah lalu klik "Simpan sebagai indikator baru" — indikator bawaan tidak pernah ditimpa.':'Indikator kustom: "Terapkan ke chart" memperbarui indikator ini & semua instance-nya.');
 persist();setTimeout(()=>{try{$('pineCode').focus({preventScroll:true})}catch{}},50)}
function validateScript(code){const r=runScript(code,state.candles);return r}
function saveScriptAsNew(){const code=$('pineCode').value;state.pineCode=code;try{const r=validateScript(code);if(state.customScripts.length>=MAX_CUSTOM)throw Error('Maksimal '+MAX_CUSTOM+' indikator kustom');const t=state.editorTarget;const rec=makeCustomScript(code,{name:(r.title||'Indikator')+' (kustom)',from:t?.name||''});state.customScripts=[...state.customScripts,rec];refreshCatalog();const inst=newInstance(rec.id);state.indicators=[...state.indicators,inst].slice(0,MAX_INSTANCES);state.editorTarget={indicatorId:rec.id,custom:true,name:rec.name};renderEditorLabel();indicatorsChanged();pineStatus('✓ Disimpan sebagai indikator baru "'+rec.name+'" ('+r.plots.length+' plot) dan ditambahkan ke chart. Ada di katalog Indikator → Kustom.','success');toast('Indikator kustom "'+rec.name+'" disimpan','success')}catch(e){pineStatus('✕ '+e.message,'error');toast(e.message,'error')}}
function executePine(){const code=$('pineCode').value;state.pineCode=code;const t=state.editorTarget,cur=t?.custom&&state.customScripts.find(c=>c.id===t.indicatorId);
 if(!cur)return saveScriptAsNew();
 try{const r=validateScript(code);state.customScripts=state.customScripts.map(c=>c.id===cur.id?{...c,source:code,name:c.name}:c);refreshCatalog();if(!state.indicators.some(x=>x.indicatorId===cur.id))state.indicators=[...state.indicators,newInstance(cur.id)].slice(0,MAX_INSTANCES);indicatorsChanged();pineStatus('✓ '+cur.name+' diperbarui · '+r.plots.length+' plot pada '+state.candles.length+' candle.','success');toast(cur.name+' diperbarui','success')}
 catch(e){pineStatus('✕ '+e.message,'error');toast(e.message,'error')}}
function runBacktest(){const fast=+$('fastEMA').value,slow=+$('slowEMA').value,capital=+$('btCapital').value,feePercent=+$('btFee').value;try{
 if(state.source==='error'||!state.fullCandles.length)throw Error('Tidak ada data OHLC riil untuk backtest');const r=emaBacktest(state.replay?state.candles:state.fullCandles,{fast,slow,capital,feePercent});const stats=[['Net equity',`$${nf(r.equity)}`],['Total return',pct(r.returnPct)],['Closed trades',r.closedTrades],['Win rate',nf(r.winRate)+'%'],['Max drawdown',nf(r.maxDD)+'%']];$('testerResults').innerHTML=`<div class="results-grid">${stats.map(s=>`<div class="result-stat"><span>${esc(s[0])}</span><b class="${String(s[1]).startsWith('-')?'down':''}">${esc(s[1])}</b></div>`).join('')}</div><div class="result-foot">${state.source==='error'?'DATA UNAVAILABLE · ':''}Long-only EMA crossover · next-bar open execution · closed trades: ${r.closedTrades} · fees paid: $${nf(r.fees)} · open position: ${r.openPosition?'yes (marked to market)':'no'} · no spread, slippage, funding, or stop-out.</div><div style="margin-top:12px;overflow:auto"><table style="width:100%;border-collapse:collapse;text-align:left"><thead><tr><th>Entry (UTC)</th><th>Exit (UTC)</th><th>Entry price</th><th>Exit price</th><th>P&L</th></tr></thead><tbody>${r.trades.slice(-15).reverse().map(t=>`<tr style="border-top:1px solid var(--border)"><td>${new Date(t.entryTime*1000).toISOString().slice(0,16).replace('T',' ')}</td><td>${new Date(t.exitTime*1000).toISOString().slice(0,16).replace('T',' ')}</td><td>${esc(displayNum(t.entry,state.symbol))}</td><td>${esc(displayNum(t.exit,state.symbol))}</td><td style="color:${t.pnl>=0?'var(--up)':'var(--down)'}">$${nf(t.pnl)}</td></tr>`).join('')||'<tr><td colspan="5">Belum ada trade tertutup.</td></tr>'}</tbody></table></div>`;toast('Backtest selesai. Lihat asumsi biaya di bawah hasil.','success')
 }catch(e){toast(e.message,'error')}}
function paperPrice(symbol){if(symbol===state.symbol){if(state.source==='error')return null;const c=state.candles.at(-1)?.close;return Number.isFinite(c)&&c>0?c:null}const last=Number(cache[symbol]?.last);return Number.isFinite(last)&&last>0?last:null}
const usd=n=>{const v=Math.abs(n)<0.005?0:n;return (v<0?'-$':'$')+nf(Math.abs(v))};
const PENCIL='<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="M14 7l3 3"/></svg>';
const editBtn=(kind,id)=>`<button type="button" class="paper-edit-btn" data-paper-edit="${kind}:${esc(id)}" title="Edit TP/SL" aria-label="Edit">${PENCIL}</button>`;
// Edit Posisi spec shared by the desktop modal and the mobile sheet sub-page.
function paperEditSpec(kind,id){
 const it=kind==='order'?state.paper.orders.find(x=>x.id===id):state.paper.positions.find(x=>x.id===id);if(!it)return null;
 const mark=paperPrice(it.symbol),ref=Number.isFinite(mark)?mark:(kind==='order'?it.price:it.entry);
 return {item:{kind,id,symbol:it.symbol,side:it.side,qty:it.qty,entry:kind==='order'?it.price:it.entry,tp:it.tp,sl:it.sl,label:marketInfo(it.symbol).symbol||it.symbol.split(':').at(-1),typeLabel:kind==='order'?it.type.replace('_',' ').toUpperCase():null},
  mark,tick:positionTick(it.symbol,ref).tick,format:v=>displayNum(v,it.symbol),step:(v,dir)=>stepLevel(v,it.symbol,dir),toast,
  save:patch=>{if(kind==='order')modifyPendingOrder(state.paper,id,patch,paperPrice);else modifyPositionLevels(state.paper,id,{tp:patch.tp,sl:patch.sl});paperChanged();tradeToast(kind==='order'?'Order diperbarui':'TP/SL posisi disimpan','success')}};
}
function editPaperModal(kind,id){
 const spec=paperEditSpec(kind,id);if(!spec)return toast('Posisi tidak ditemukan','error');
 openModal('Edit Posisi',positionEditHtml(spec),root=>bindPositionEdit(root,{...spec,onSave:patch=>{spec.save(patch);closeModal()},onCancel:()=>closeModal()}));
}
// Interactive chart overlay for live paper positions (badge [TP][SL] handles, TP/SL labels, drag).
let paperOverlay=null,paperMarkers=[];
function paperOverlayOn(){return !!paperOverlay&&!state.replay&&getTradingDisplayPrefs().positions!==false}
function paperSnap(price){const {tick}=positionTick(state.symbol,price);return Number((Math.round(price/tick)*tick).toFixed(Math.max(0,Math.min(10,Math.ceil(-Math.log10(tick)-1e-9)))))}
function installPaperOverlay(){
 const dec=()=>{const mark=paperPrice(state.symbol);return chart.precisionOverride??(Number.isFinite(mark)?priceDecimals(mark,state.symbol):2)};
 paperOverlay=mountPaperOverlay({stage:$('chartStage'),chart,
  getItems:()=>overlayItems(paperMarkers,state.paper.positions.filter(p=>p.symbol===state.symbol)),
  isEnabled:()=>paperOverlayOn(),align:()=>getTradingDisplayPrefs().align,format:v=>displayNum(v,state.symbol),snap:paperSnap,
  sideError:(item,kind,price)=>levelSideError(item.side,item.entry,kind,price),
  pnlFor:(item,price)=>pnlText(item,price,getTradingDisplayPrefs().pnlBracket||'money',{tickSize:tickSizeFor(dec()),decimals:dec()}),
  onSetLevel:(id,kind,price)=>{modifyPositionLevels(state.paper,id,{[kind]:price});paperChanged();tradeToast((kind==='tp'?'TP':'SL')+' '+displayNum(price,state.symbol)+' disimpan','success')},
  onClearLevel:(id,kind)=>{try{modifyPositionLevels(state.paper,id,{[kind]:null});paperChanged()}catch(e){toast(e.message,'error')}},
  onClosePosition:id=>paperClose(id),toast,
  scaleWidth:()=>{try{return chart.engine?.chart?.priceScale('right').width()||60}catch{return 60}}});
}
function paperChanged(){persist();renderPositions()}
function renderPositions(){const root=$('paperPositions');root.innerHTML=state.paper.positions.map(p=>{const mark=paperPrice(p.symbol);const pnl=mark?unrealizedPnl(p,mark):null;return `<div class="object-item paper-pos-row"><div><strong>${esc(p.symbol)} ${p.side==='buy'?'LONG':'SHORT'} ${nf(p.qty,5)}</strong><small>Entry: ${displayNum(p.entry,p.symbol)}${p.tp?' · TP '+displayNum(p.tp,p.symbol):''}${p.sl?' · SL '+displayNum(p.sl,p.symbol):''} · DEMO</small></div><div class="paper-row-actions">${getTradingDisplayPrefs().reverseButton?`<button class="mini-btn cs-reverse" data-reverse-position="${esc(p.id)}" title="Balik posisi">⇅</button>`:''}<b class="paper-row-pnl ${pnl===null?'':pnl>=0?'up':'down'}">${pnl===null?'–':usd(pnl)}</b>${editBtn('position',p.id)}<button type="button" class="paper-close-btn" data-close-position="${esc(p.id)}" title="Tutup posisi (mark-to-market)">Tutup</button></div></div>`}).join('')||'Belum ada posisi.';root.querySelectorAll('[data-close-position]').forEach(b=>b.onclick=()=>paperClose(b.dataset.closePosition));root.querySelectorAll('[data-reverse-position]').forEach(b=>b.onclick=()=>paperReverse(b.dataset.reversePosition));root.querySelectorAll('[data-paper-edit]').forEach(b=>b.onclick=()=>{const [kind,id]=b.dataset.paperEdit.split(':');editPaperModal(kind,id)});
 // Order tertunda (Limit/Stop) yang masih menunggu harga.
 const pend=$('paperPending');
 if(pend){pend.innerHTML=state.paper.orders.map(o=>`<div class="object-item paper-pos-row"><div><strong>${esc(o.symbol)} ${esc(o.type.replace('_',' ').toUpperCase())} ${nf(o.qty,5)}</strong><small>Harga: ${displayNum(o.price,o.symbol)}${o.tp?' · TP '+displayNum(o.tp,o.symbol):''}${o.sl?' · SL '+displayNum(o.sl,o.symbol):''}</small></div><div class="paper-row-actions"><b class="paper-row-pnl muted">menunggu</b>${editBtn('order',o.id)}<button type="button" class="paper-close-btn" data-cancel-order="${esc(o.id)}" title="Batalkan order">Batal</button></div></div>`).join('');
  pend.querySelectorAll('[data-paper-edit]').forEach(b=>b.onclick=()=>{const [kind,id]=b.dataset.paperEdit.split(':');editPaperModal(kind,id)});
  pend.querySelectorAll('[data-cancel-order]').forEach(b=>b.onclick=()=>{cancelPendingOrder(state.paper,b.dataset.cancelOrder);paperChanged()})}
 updatePaperEst();
 buySellWidget?.updatePrice(paperPrice(state.symbol));
 // Trading display prefs (Chart Settings) → entry / SL / TP lines with P&L in money, ticks or %.
 {const mark=paperPrice(state.symbol),dec=chart.precisionOverride??(Number.isFinite(mark)?priceDecimals(mark,state.symbol):2);const markers=styledChartMarkers(state.paper,state.symbol,mark,getTradingDisplayPrefs(),(pos,m,mode)=>pnlText(pos,m,mode,{tickSize:tickSizeFor(dec),decimals:dec}));
  // Interactive overlay on (live chart): it carries the texts, the LWC lines keep colour + axis price only.
  paperMarkers=markers;chart.setPriceMarkers(paperOverlayOn()?markers.map(m=>({...m,title:'',label:''})):markers);paperOverlay?.render()}csOverlay.render();window.dispatchEvent(new CustomEvent('tw:paper'))}
// Estimasi jarak poin + $ untuk TP/SL yang sedang diisi di Panel Trading.
function updatePaperEst(){
 const el=$('paperEst');if(!el)return;
 const last=paperPrice(state.symbol),qty=+$('paperQty')?.value||0;
 const tp=numOrNull($('paperTp')),sl=numOrNull($('paperSl'));
 if(!Number.isFinite(last)||!(qty>0)){el.textContent='';return}
 const {tick}=positionTick(state.symbol,last),side=$('paperSide')?.value||'buy',parts=[];
 if(Number.isFinite(tp)){const pts=ticksBetween(last,tp,tick),pnl=unrealizedPnl({side,qty,entry:last,leverage:1},tp);parts.push(`TP ${side==='buy'?'+':'−'}${pts} poin · ${pnl>=0?'+':''}$${nf(pnl)}`)}
 if(Number.isFinite(sl)){const pts=ticksBetween(last,sl,tick),pnl=unrealizedPnl({side,qty,entry:last,leverage:1},sl);parts.push(`SL ${side==='buy'?'−':'+'}${pts} poin · ${pnl>=0?'+':''}$${nf(pnl)}`)}
 el.textContent=parts.join('  ·  ')||'Isi TP/SL untuk melihat jarak poin & estimasi $';
}
// Tab Jurnal & WR di Panel Trading: statistik dihitung dari entri jurnal tersimpan
// (IndexedDB + riwayat akun), bukan angka contoh. Kosong → 0 / '–' dengan jujur.
let journalFilter='all';
async function renderJournal(){
 const statsEl=$('journalStats'),listEl=$('journalList');
 if(!statsEl||!listEl)return;
 let entries=[];
 try{const idb=await hybridStorage().listJournal();entries=mergeJournalEntries(idb,state.paper.history||[],[])}
 catch{entries=mergeJournalEntries([],state.paper.history||[],[])}
 const shown=filterJournal(entries,journalFilter),st=journalStats(shown);
 statsEl.innerHTML=[
  ['Win Rate',st.total?st.winRate.toFixed(1)+'%':'–'],
  ['Net PnL','$'+nf(st.net)],
  ['Profit Factor',st.profitFactor===Infinity?'∞':st.total?st.profitFactor.toFixed(2):'–'],
  ['Total Trade',String(st.total)],
  ['Rata-rata RR',st.avgRR===null?'–':st.avgRR.toFixed(2)]
 ].map(([k,v])=>`<div class="result-stat"><span>${k}</span><b>${v}</b></div>`).join('');
 listEl.innerHTML=shown.slice().reverse().map(e=>`<div class="journal-row"><div><strong>${esc(e.symbol)} ${e.side==='buy'?'LONG':'SHORT'}</strong><small>Entry ${displayNum(e.entry,e.symbol)} → Exit ${displayNum(e.exit,e.symbol)} · ${esc(e.reasonLabel||e.reason)} · ${e.session==='replay'?'Bar Replay':'Live/Paper'} · ${new Date(e.closedAt).toLocaleString('id-ID')}</small></div><div class="journal-pnl ${e.pnl>=0?'up':'down'}">${e.pnl>=0?'+':''}$${nf(e.pnl)}</div><input type="text" class="journal-note" data-journal-note="${esc(e.id)}" placeholder="Catatan setup..." value="${esc(e.note||'')}"></div>`).join('')||'Belum ada trade.';
 listEl.querySelectorAll('[data-journal-note]').forEach(inp=>inp.addEventListener('change',async()=>{
  try{const base=entries.find(x=>x.id===inp.dataset.journalNote);if(base)await hybridStorage().saveJournal({...base,note:inp.value})}
  catch(e){toast('Gagal menyimpan catatan: '+e.message,'error')}
 }));
}
// Geser garis TP/SL posisi live langsung di chart (Tahap 3).
// Pointerdown (capture) di #chartStage: bila dekat garis TP/SL posisi live, kunci pan/scroll
// chart selama drag, snap harga ke tick, dan jaga sisi vs entry (tidak boleh melewati entry).
function installLevelDrag(){
 const stage=$('chartStage');if(!stage)return;
 const lockPan=on=>{try{chart.engine?.chart?.applyOptions({handleScroll:!on,handleScale:!on})}catch{}};
 let drag=null;
 const finish=()=>{if(!drag)return;drag.chip.remove();drag=null;lockPan(false);paperChanged()};
 stage.addEventListener('pointerdown',e=>{
  if(e.button!==0||state.replay||!state.paper.positions.length)return;
  if(e.target.closest('button,input,select,textarea,a,[data-drawing-id],.replay-lines,.replay-bar,.replay-trade,.cs-trade-controls,.buysell-widget,.floating-favorites-bar,#drawingOverlay,.paper-ov .po-el'))return;
  const r=stage.getBoundingClientRect(),y=e.clientY-r.top,price=chart.coordinateToPrice(y);
  if(!Number.isFinite(price))return;
  const up=chart.coordinateToPrice(Math.max(0,y-12)),down=chart.coordinateToPrice(y+12);
  const tol=Number.isFinite(up)&&Number.isFinite(down)?Math.abs(up-down):Math.abs(price)*0.002;
  const hit=nearestLevel(state.paper,state.symbol,price,tol);
  if(!hit)return;
  e.preventDefault();e.stopPropagation();lockPan(true);
  const chip=document.createElement('div');chip.className='level-drag-chip'+(paperOverlayOn()?' hidden':'');
  chip.innerHTML='<span></span><button type="button" aria-label="Hapus '+(hit.kind==='tp'?'TP':'SL')+'">×</button>';
  chip.querySelector('button').addEventListener('click',ev=>{ev.stopPropagation();try{modifyPositionLevels(state.paper,hit.position.id,{[hit.kind]:null});paperChanged()}catch(err){toast(err.message,'error')}finish()});
  stage.appendChild(chip);
  drag={...hit,chip,stageRect:r};
  const update=ev=>{
   if(!drag)return;
   const raw=chart.coordinateToPrice(ev.clientY-drag.stageRect.top);
   if(!Number.isFinite(raw))return;
   const {tick}=positionTick(state.symbol,raw);
   let snapped=Number((Math.round(raw/tick)*tick).toPrecision(12));
   // Jaga sisi vs entry: TP/SL tidak boleh melewati entry (minimal 1 tick dari entry).
   const entry=drag.position.entry,dir=drag.position.side==='buy'?1:-1;
   if(drag.kind==='tp'){const min=stepLevel(entry,state.symbol,dir);if(dir>0?snapped<min:snapped>min)snapped=min}
   else{const max=stepLevel(entry,state.symbol,-dir);if(dir>0?snapped>max:snapped<max)snapped=max}
   try{modifyPositionLevels(state.paper,drag.position.id,{[drag.kind]:snapped})}catch{return}
   drag.chip.querySelector('span').textContent=(drag.kind==='tp'?'TP ':'SL ')+displayNum(snapped,state.symbol);
   drag.chip.style.top=Math.max(4,Math.min(drag.stageRect.height-30,ev.clientY-drag.stageRect.top-13))+'px';
   renderPositions();
  };
  update(e);
  const move=ev=>update(ev);
  const up2=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up2);finish()};
  window.addEventListener('pointermove',move);window.addEventListener('pointerup',up2);
 },true);
}
function paperOpen(order){const price=paperPrice(state.symbol);
 // Trading → "Trading sekali klik" off: confirm each simulated order first.
 if(!getTradingDisplayPrefs().oneTap&&!order.confirmed&&!window.confirm(`Konfirmasi order simulasi ${order.side==='buy'?'BUY':'SELL'} ${order.qty} ${sym().symbol||state.symbol} @ ${displayNum(price,state.symbol)}?`))return null;const position=openPosition(state.paper,{...order,symbol:state.symbol,price,time:Date.now()},paperPrice);paperChanged();tradeToast(`Simulasi ${position.side==='buy'?'BUY':'SELL'} ${sym().symbol||state.symbol} @ ${displayNum(price,state.symbol)}`,'success');return position}
// Setiap trade live/paper yang selesai dicatat ke Jurnal (IndexedDB, sesi 'live').
// id entri deterministik (sesi:id posisi:waktu tutup) → penulisan ulang tidak menduplikasi.
function journalTradesLive(trades){for(const t of trades||[]){try{const e=journalEntryFromTrade(t,'live');if(e)void hybridStorage().saveJournal(e)}catch{}}}
const numOrNull=el=>{const v=Number(el?.value);return Number.isFinite(v)?v:null};
function paperClose(id){const p=state.paper.positions.find(x=>x.id===id);if(!p)return;const price=paperPrice(p.symbol);if(!price)return toast('Harga live '+p.symbol+' belum tersedia, posisi belum ditutup','error');const r=closePosition(state.paper,id,price,{reason:'manual'});journalTradesLive([r]);paperChanged();renderJournal();tradeToast(`Posisi simulasi ditutup · P&L ${usd(r.pnl)}`,r.pnl>=0?'success':'')}
// Trading → "Tombol balik posisi": close at market and open the opposite side with the same size.
function paperReverse(id){const p=state.paper.positions.find(x=>x.id===id);if(!p)return;const price=paperPrice(p.symbol);if(!price)return toast('Harga live '+p.symbol+' belum tersedia','error');if(!getTradingDisplayPrefs().oneTap&&!window.confirm('Balik posisi '+p.symbol+' '+(p.side==='buy'?'LONG → SHORT':'SHORT → LONG')+' '+p.qty+'?'))return;const r=closePosition(state.paper,id,price,{reason:'reverse'});journalTradesLive([r]);const position=openPosition(state.paper,{side:p.side==='buy'?'sell':'buy',qty:p.qty,leverage:p.leverage||1,symbol:p.symbol,price,time:Date.now(),sl:null,tp:null},paperPrice);paperChanged();renderJournal();tradeToast(`Posisi dibalik → ${position.side==='buy'?'LONG':'SHORT'} ${p.qty} @ ${displayNum(price,p.symbol)}`,'success')}
function paperTick(price){if(state.source==='error'||(!state.paper.positions.length&&!state.paper.orders?.length))return;
 const fills=checkPending(state.paper,state.symbol,price);
 for(const f of fills)tradeToast(`Order tertunda terisi @ ${displayNum(f.position.entry,f.symbol)}`,'success',2500);
 const hits=checkStops(state.paper,state.symbol,price);
 if(!hits.length&&!fills.length)return;
 if(hits.length){journalTradesLive(hits);for(const h of hits){const label=h.reason==='sl'?'Stop loss':'Take profit';tradeToast(`${label} simulasi kena · ${h.symbol} · P&L ${usd(h.pnl)}`,h.pnl>=0?'success':'error');logEvent({kind:'alert',level:h.pnl>=0?'success':'warning',title:`Simulasi ${label}: ${h.symbol}`,detail:`Tutup @ ${displayNum(h.exit,h.symbol)} · P&L ${usd(h.pnl)} · bukan uang sungguhan`})}}
 persist();renderPositions();renderJournal()}
function paperReset(){resetAccount(state.paper);paperChanged();toast('Akun simulasi direset','success')}
function paperOrder(){const qty=+$('paperQty').value;if(!(qty>0)||!paperPrice(state.symbol))return toast('Quantity tidak valid / candle belum ada','error');
 const sl=numOrNull($('paperSl')),tp=numOrNull($('paperTp')),type=$('paperOrderType')?.value||'market';
 try{
  if(type==='market'){paperOpen({side:$('paperSide').value,qty,leverage:1,sl,tp})}
  else{
   const price=numOrNull($('paperOrderPrice'));if(!Number.isFinite(price))return toast('Isi harga order tertunda','error');
   const order=placePendingOrder(state.paper,{symbol:state.symbol,type,qty,price,sl,tp,leverage:1},paperPrice);
   paperChanged();tradeToast(`Order ${order.type.replace('_',' ')} dibuat @ ${displayNum(price,state.symbol)}`,'success');
  }
 }catch(e){toast(e.message,'error')}}
async function snapshot(){try{const data=await composeChartSnapshot(chart,[$('smcOverlay'),$('drawingOverlay')]);const a=document.createElement('a');a.download='TRADINGWISE-'+state.symbol.replace(/:/g,'-')+'-'+state.tf+'.png';a.href=data;a.click();toast('Snapshot chart + drawing disiapkan','success')}catch(e){toast('Snapshot gagal: '+e.message,'error')}}
async function connectBroker(onSelected){try{const accounts=await ctraderAccounts();if(accounts.length){const choices=accounts.map((a,i)=>`${i+1}: ${a.brokerTitle||'Broker'} ${a.isLive?'LIVE':'DEMO'} (${a.accountId})`).join('\n');const choice=accounts.length===1?'1':prompt('Pilih akun cTrader:\n'+choices,'1');const selected=accounts[Number(choice)-1];if(selected){selectCtraderAccount(selected.accountId);onSelected?.();toast('cTrader account selected','success')}return}}catch{}startCtraderLogin().catch(e=>toast(e.message,'error'))}
// Mobile "Pusat analisa" info sheets. Real loaded data only.
function symbolDetailModal(){const m=sym(),cs=state.candles,last=cs.at(-1),prev=cs.at(-2);const hi=cs.length?Math.max(...cs.map(c=>c.high)):null,lo=cs.length?Math.min(...cs.map(c=>c.low)):null;const change=last&&prev?(last.close/prev.close-1)*100:null;const rows=[['Simbol',m.symbol||state.symbol.split(':').pop()],['Nama',m.name||'–'],['Market',m.market||'–'],['Quote',m.quoteAsset||'–'],['Status',m.status||'–'],['Harga terakhir',last&&state.source!=='error'?chart.formatPrice(last.close):'–'],['Perubahan vs candle sebelumnya',change===null?'–':pct(change)],['High / Low data termuat',hi===null?'–':chart.formatPrice(hi)+' / '+chart.formatPrice(lo)],['Candle termuat',String(cs.length)+' × '+state.tf],['Feed',$('detailSource')?.textContent||state.source]];openModal('Detail simbol',`<div class="mobile-kv" id="symbolDetailSheet">${rows.map(([k,v])=>`<div><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join('')}</div><p class="settings-note">Data pasar yang sedang dipakai chart. Bukan rekomendasi keuangan.</p>`)}
function technicalModal(){const cs=state.candles;if(state.source==='error'||cs.length<30){openModal('Teknikal','<p class="settings-note">Data candle belum cukup untuk ringkasan teknikal.</p>');return}const closes=cs.map(c=>c.close),last=closes.at(-1);const e=n=>emaSeries(closes,n).at(-1);const rows=[[9,e(9)],[21,e(21)],[50,cs.length>=50?e(50):null],[200,cs.length>=200?e(200):null]].filter(r=>Number.isFinite(r[1]));const above=rows.filter(r=>last>r[1]).length;const bias=!rows.length?'–':above===rows.length?'Di atas semua EMA':above===0?'Di bawah semua EMA':'Campuran';const smc=aiSmcSummary();const side=v=>v>0?'Buy':v<0?'Sell':'–';const smcHtml=!state.enabled.includes(SMC_ID)?`<p class="settings-note">Aktifkan indikator SMC untuk melihat struktur dan plan entry.</p><button type="button" class="mobile-hub-indicator" id="techEnableSmc"><span>Aktifkan SMC</span><strong>+ Tambah</strong></button>`:smc?.warning?`<p class="settings-note">${esc(smc.warning)}</p>`:`<div class="mobile-kv">${Object.entries(smc?.stats||{}).map(([k,v])=>`<div><span>${esc({buyPlans:'Plan buy',sellPlans:'Plan sell',entries:'Entry',tp:'Kena TP',sl:'Kena SL'}[k]||k)}</span><strong>${esc(v)}</strong></div>`).join('')}</div><div class="mobile-hub-heading">Struktur terakhir</div><div class="mobile-kv">${(smc?.structures||[]).slice(-4).reverse().map(x=>`<div><span>${esc(x.label||'')} ${esc(side(x.side))}</span><strong>${esc(x.price!==undefined?chart.formatPrice(x.price):'–')}</strong></div>`).join('')||'<div><span>Belum ada</span><strong>–</strong></div>'}</div><div class="mobile-hub-heading">Plan menunggu</div><div class="mobile-kv">${(smc?.pending||[]).slice(-3).reverse().map(x=>`<div><span>${esc(x.model||'')} ${esc(side(x.side))}</span><strong>E ${esc(chart.formatPrice(x.entry))} · SL ${esc(chart.formatPrice(x.sl))} · TP ${esc(chart.formatPrice(x.tp))}</strong></div>`).join('')||'<div><span>Belum ada</span><strong>–</strong></div>'}</div>`;openModal('Teknikal',`<div id="technicalSheet"><div class="mobile-hub-heading">Tren EMA · ${esc(state.tf)}</div><div class="mobile-kv"><div><span>Harga terakhir</span><strong>${esc(chart.formatPrice(last))}</strong></div>${rows.map(([n,v])=>`<div><span>EMA ${n}</span><strong class="${last>v?'up':'down'}">${esc(chart.formatPrice(v))} · ${last>v?'harga di atas':'harga di bawah'}</strong></div>`).join('')}<div><span>Ringkasan</span><strong>${esc(bias)}</strong></div></div><div class="mobile-hub-heading">Smart Money Concepts</div>${smcHtml}<p class="settings-note">Dihitung dari candle yang termuat di chart. Bukan nasihat keuangan.</p></div>`,root=>{const b=root.querySelector('#techEnableSmc');if(b)b.onclick=()=>{toggleIndicator(SMC_ID);technicalModal()}})}
function infoModal(){openModal('About Tradingwise · LUMAVUN',`<div class="modal-help"><p><strong>Tradingwise by LUMAVUN</strong> — workspace charting mandiri untuk analisis pasar, indikator, sinyal, dan trading simulasi.</p><p>Chart memakai TradingView Lightweight Charts™ (Apache License 2.0). © TradingView untuk Lightweight Charts. <a href="https://www.tradingview.com" target="_blank" rel="noopener" style="color:#90b6ff">TradingView</a>.</p><p>Aplikasi ini untuk edukasi dan simulasi. Bukan nasihat keuangan, tidak terhubung ke broker, dan tidak mengirim order nyata. Keputusan trading sepenuhnya tanggung jawab pengguna.</p></div><div class="modal-actions"><button class="primary-tiny" id="aboutOK">Close</button></div>`,()=>$('aboutOK').onclick=closeModal)}
function menuModal(){openModal('Workspace',`<div class="modal-list"><button class="modal-symbol" id="menuSymbols"><strong>Search markets</strong><span class="right-tag">Ctrl+K</span></button><button class="modal-symbol" id="menuIndicators"><strong>Indicators</strong></button><button class="modal-symbol" id="menuFavorites"><strong>Kelola Favorit</strong></button><button class="modal-symbol" id="menuChartSettings"><strong>Chart Settings</strong><span class="right-tag">Ctrl+,</span></button><button class="modal-symbol" id="menuAlerts"><strong>Price alerts</strong></button><button class="modal-symbol" id="menuExport"><strong>Export JSON workspace</strong></button><button class="modal-symbol" id="menuImport"><strong>Import JSON workspace</strong></button><button class="modal-symbol" id="menuAbout"><strong>About & limitations</strong></button></div>`,()=>{const act=(id,fn)=>$(id).onclick=()=>{closeModal();fn()};act('menuSymbols',()=>searchModal());act('menuIndicators',indicatorsModal);act('menuFavorites',ui.favoritesModal);act('menuChartSettings',ui.chartSettingsModal);act('menuAlerts',newAlertModal);act('menuExport',exportWorkspace);act('menuImport',()=>$('workspaceFile').click());act('menuAbout',infoModal)})}
function exportWorkspace(){if(drawingLayer.ready)state.drawings[drawingKey()]=drawingLayer.drawings;download(JSON.stringify(exportState(),null,2),'lumavun-workspace.json','application/json');toast('Workspace diekspor','success')}
async function importWorkspace(file){try{if(file.size>2_000_000)throw Error('File JSON terlalu besar');const data=JSON.parse(await file.text());if(!data||data.version!==1)throw Error('Format workspace tidak dikenal');state.symbol=legacyId(data.symbol)||'BINANCE:BTCUSDT';state.tf=normalizeTf(data.tf)||'1h';state.type=CHART_TYPES.includes(data.type)?data.type:'candles';state.theme=data.theme==='light'?'light':'dark';state.watchlist=Array.isArray(data.watchlist)?data.watchlist.map(legacyId).filter(Boolean).slice(0,60):defaultWatchlist;{const m=migrateIndicatorState(data,{defaults:[]});state.indicators=m.instances;state.customScripts=m.customScripts;state.editorTarget=null;refreshCatalog();syncEnabled()}state.smcSettings=smcSettings(data.smcSettings);state.pineCode=typeof data.pineCode==='string'?data.pineCode.slice(0,100000):EXAMPLE;state.drawings=migrateDrawingStore(data.drawings&&typeof data.drawings==='object'?data.drawings:{}).store;state.alerts=Array.isArray(data.alerts)?data.alerts.slice(0,100):[];state.paper=normalizeAccount(data.paper,data.positions);if(data.uiPrefs)ui.importPrefs(data.uiPrefs);
 document.body.dataset.theme=state.theme;chart.setTheme(state.theme);applyChartType();ui.apply();$('pineCode').value=state.pineCode;renderCodeLines();persist();await loadMarket();toast('Workspace JSON berhasil dimuat','success')
 }catch(e){toast('Import gagal: '+e.message,'error')}}
// Previous #layoutBtn behaviour (collapse / expand the right sidebar); now a row in the layout dropdown.
function toggleRightSidebar(){const sidebar=$('rightbar');sidebar.classList.toggle('shrunk');sidebar.classList.toggle('expanded',!sidebar.classList.contains('shrunk'));ui.setLayout('sidebarCollapsed',sidebar.classList.contains('shrunk'));toast('Layout sidebar diubah')}
function installEvents(){
 $('menuBtn').onclick=menuModal;$('infoBtn').onclick=infoModal;$('symbolBtn').onclick=()=>searchModal();$('addSymbolBtn').onclick=()=>state.rightView==='alerts'?newAlertModal():searchModal('add');$('compareBtn').onclick=compareModal;
 $('tfGroup').addEventListener('click',e=>{const b=e.target.closest('[data-tf]');if(b)updateTF(b.dataset.tf)});$('indicatorsBtn').onclick=indicatorsModal;$('alertBtn').onclick=newAlertModal;$('sideNewAlert').onclick=newAlertModal;$('sideTestWebhook').onclick=async()=>{try{await alertAPI('test',{method:'POST',body:{}});toast('Test webhook diterima destination','success');await loadServerAlerts()}catch(e){toast('Test gagal: '+e.message,'error')}};$('replayBtn').onclick=()=>replay.toggleMenu();
 $('undoBtn').onclick=()=>drawingLayer.undo();$('redoBtn').onclick=()=>drawingLayer.redo();$('themeBtn').onclick=()=>{setAppThemePreference(state.theme==='dark'?'light':'dark');drawingLayer.render();persist()};
 $('fullscreenBtn').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else $('app').requestFullscreen?.().catch(()=>toast('Fullscreen tidak tersedia'))};$('cameraBtn').onclick=snapshot;$('saveBtn').onclick=toastSave;
 document.querySelectorAll('.tool[data-tool]').forEach(b=>b.onclick=()=>setTool(b.dataset.tool));$('magnetBtn').onclick=()=>drawingLayer.cycleMagnet();$('keepDrawingBtn').onclick=()=>{drawingLayer.keepDrawing=!drawingLayer.keepDrawing;drawingLayer.syncControls();toast('Keep drawing: '+(drawingLayer.keepDrawing?'ON':'OFF'))};$('lockDrawingsBtn').onclick=()=>{drawingLayer.lockAll=!drawingLayer.lockAll;drawingLayer.syncControls();drawingLayer.render();toast('Lock all: '+(drawingLayer.lockAll?'ON':'OFF'))};$('hideDrawingsBtn').onclick=()=>{drawingLayer.hidden=!drawingLayer.hidden;drawingLayer.syncControls();drawingLayer.render()};$('clearDrawingsBtn').onclick=()=>{if(confirm('Hapus semua drawing pada chart ini?')){drawingLayer.clear();toast('Drawing dihapus')}};
 $('signalDrawer')?.addEventListener('click',signalDrawerEvent);$('signalDrawer')?.addEventListener('change',signalDrawerEvent);document.querySelectorAll('.rail[data-right]').forEach(b=>b.onclick=()=>{const sidebar=$('rightbar'),next=railClick({current:state.rightView,target:b.dataset.right,collapsed:sidebar.classList.contains('shrunk')||!sidebar.classList.contains('expanded')});if(next.collapsed){sidebar.classList.add('shrunk');sidebar.classList.remove('expanded');ui.setLayout('sidebarCollapsed',true);syncRightToggle();return}setRight(next.panel)});
 document.querySelector('.right-icons')?.addEventListener('keydown',e=>{const rails=[...document.querySelectorAll('.right-icons .rail')];const i=rails.indexOf(document.activeElement);if(i<0)return;let k=null;if(e.key==='ArrowDown')k=(i+1)%rails.length;if(e.key==='ArrowUp')k=(i-1+rails.length)%rails.length;if(e.key==='Home')k=0;if(e.key==='End')k=rails.length-1;if(k===null)return;e.preventDefault();rails[k].focus()});
 document.querySelectorAll('[data-hotlist]').forEach(b=>b.onclick=()=>{hotlist.kind=b.dataset.hotlist;renderHotlists()});$('hotlistQuote').onchange=e=>{hotlist.quote=e.target.value;void loadHotlists(true)};$('calendarFilters')?.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.calImpact)setCalendarFilters({impact:b.dataset.calImpact});else if(b.dataset.calCurrency)setCalendarFilters({currency:b.dataset.calCurrency})});$('calendarRows')?.addEventListener('click',e=>{if(e.target.closest('[data-cal-reset]'))setCalendarFilters({impact:'all',currency:'all'})});syncCalendarFilters();$('hotlistRefresh').onclick=()=>loadHotlists(true);$('calendarRefresh').onclick=()=>loadCalendarPanel(true);$('newsRefresh').onclick=()=>loadNewsPanel(true);$('newsRows').onclick=e=>{const clear=e.target.closest('[data-news-clear-filter]');if(clear){newsWatchlistOnly=false;renderNewsPanel();return}const r=e.target.closest('[data-news-index]');if(r)newsReader.openReader(lastNewsItems,Number(r.dataset.newsIndex))};$('newsRows').onkeydown=e=>{const r=e.target.closest('[data-news-index]');if(r&&(e.key==='Enter'||e.key===' ')){e.preventDefault();newsReader.openReader(lastNewsItems,Number(r.dataset.newsIndex))}};
 $('hotlistRows').onclick=e=>{const row=e.target.closest('[data-hot-symbol]');if(row)openHotSymbol(row.dataset.hotSymbol)};$('hotlistRows').onkeydown=e=>{const row=e.target.closest('[data-hot-symbol]');if(row&&(e.key==='Enter'||e.key===' ')){e.preventDefault();openHotSymbol(row.dataset.hotSymbol)}};
 document.querySelectorAll('[data-notif-filter]').forEach(b=>b.onclick=()=>{notifFilter=b.dataset.notifFilter;renderNotifications()});$('notifReadAll').onclick=()=>{notifications.markAllRead();updateNotifBadge();renderNotifications()};$('notifClear').onclick=()=>{notifications.clear();updateNotifBadge();renderNotifications()};
 $('rightToggle').onclick=()=>{const sidebar=$('rightbar');sidebar.classList.toggle('shrunk');sidebar.classList.toggle('expanded',!sidebar.classList.contains('shrunk'));ui.setLayout('sidebarCollapsed',sidebar.classList.contains('shrunk'));syncRightToggle();if(!sidebar.classList.contains('shrunk')&&state.rightView==='hotlists')void loadHotlists()};$('rightMoreBtn').onclick=ui.watchlistSettings;
 document.querySelectorAll('[data-panel]').forEach(b=>b.onclick=()=>setPanel(b.dataset.panel));$('panelCollapse').onclick=()=>{const panel=$('bottomPanel');panel.classList.add('collapsed');ui.setLayout('panelCollapsed',true)};let resizing=null;$('panelResizer').addEventListener('pointerdown',e=>{if(e.button!==0)return;resizing={y:e.clientY,height:$('bottomPanel').getBoundingClientRect().height};$('panelResizer').setPointerCapture(e.pointerId);e.preventDefault()});$('panelResizer').addEventListener('pointermove',e=>{if(!resizing)return;const h=Math.max(100,Math.min(innerHeight-190,resizing.height+resizing.y-e.clientY));$('bottomPanel').style.height=h+'px';$('bottomPanel').classList.remove('collapsed');ui.setLayout('panelCollapsed',false)});$('panelResizer').addEventListener('pointerup',()=>resizing=null);$('panelResizer').addEventListener('pointercancel',()=>resizing=null);$('pineCode').value=state.pineCode;renderCodeLines();$('pineCode').oninput=()=>{state.pineCode=$('pineCode').value;renderCodeLines()};$('pineCode').onscroll=e=>{$('lineNumbers').style.transform=`translateY(-${e.target.scrollTop}px)`};$('pineCode').onkeydown=e=>{if(e.key==='Tab'){e.preventDefault();const t=e.target,pos=t.selectionStart;t.setRangeText('    ',t.selectionStart,t.selectionEnd,'end');renderCodeLines()}if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();executePine()}};$('runPine').onclick=executePine;const ideHist=c=>{const t=$('pineCode');t.focus({preventScroll:true});document.execCommand(c);state.pineCode=t.value;renderCodeLines()};$('ideUndo').onclick=()=>ideHist('undo');$('ideRedo').onclick=()=>ideHist('redo');$('savePineNew').onclick=saveScriptAsNew;renderEditorLabel();$('loadExample').onclick=()=>{$('pineCode').value=EXAMPLE;state.pineCode=EXAMPLE;state.editorTarget=null;renderEditorLabel();renderCodeLines();toast('Example script loaded')};$('exportPine').onclick=()=>download($('pineCode').value,`${state.symbol}-study.pine`);
 $('runBacktest').onclick=runBacktest;$('paperSubmit').onclick=paperOrder;
 $('paperOrderType').onchange=()=>{const pending=$('paperOrderType').value!=='market';$('paperPriceWrap').classList.toggle('hidden',!pending);if(pending&&!$('paperOrderPrice').value){const last=paperPrice(state.symbol);if(last)$('paperOrderPrice').value=last}};
 $('paperCloseAll').onclick=()=>{if(!state.paper.positions.length)return toast('Tidak ada posisi','');const last=paperPrice(state.symbol);if(!last)return toast('Harga belum tersedia','error');const closed=closeAllPositions(state.paper,state.symbol,last,{reason:'manual'});journalTradesLive(closed);paperChanged();renderJournal();tradeToast('Tutup semua: '+closed.length+' posisi ditutup','success')};
 $('paperBuySellToggle').onchange=e=>setBuySellVisible(e.target.checked);
 $('journalFilter').onchange=e=>{journalFilter=e.target.value;renderJournal()};
 document.querySelectorAll('[data-trade-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-trade-tab]').forEach(x=>x.classList.toggle('active',x===b));$('tradeTabTrade').classList.toggle('hidden',b.dataset.tradeTab!=='trade');$('tradeTabJournal').classList.toggle('hidden',b.dataset.tradeTab!=='journal');if(b.dataset.tradeTab==='journal')renderJournal()});
 // Stepper TP/SL per tick (±1 tick dari nilai yang terisi, atau harga terakhir bila kosong).
 document.querySelectorAll('[data-step-tp],[data-step-sl]').forEach(btn=>btn.onclick=()=>{
  const kind=btn.dataset.stepTp!==undefined?'tp':'sl',dir=Number(btn.dataset.stepTp??btn.dataset.stepSl);
  const input=$(kind==='tp'?'paperTp':'paperSl'),base=Number(input.value)||paperPrice(state.symbol);
  if(!Number.isFinite(base))return;input.value=stepLevel(base,state.symbol,dir);updatePaperEst();
 });
 ['paperTp','paperSl','paperQty','paperSide'].forEach(id=>$(id)?.addEventListener('input',updatePaperEst));
 renderJournal();
 
 document.querySelectorAll('[data-range]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-range]').forEach(x=>x.classList.toggle('active',x===b));const hours={'1d':24,'5d':120,'1m':720,'3m':2160,'6m':4320,'1y':8760,'5y':43800};
 const last=state.candles.at(-1)?.time||Math.floor(Date.now()/1000);
 const yearStart=Date.UTC(new Date(last*1000).getUTCFullYear(),0,1)/1000;
 const seconds=b.dataset.range==='ytd'?Math.max(86400,last-yearStart):hours[b.dataset.range]*3600;
 const baseSeconds=tfSeconds(state.tf)||1;
 const bars=b.dataset.range==='all'?state.candles.length:Math.max(8,Math.ceil(seconds/baseSeconds));
 chart.showLast(Math.min(state.candles.length,bars))});$('resetChart').onclick=()=>chart.fit();
 $('modalClose').onclick=closeModal;$('modalBackdrop').onclick=e=>{if(e.target===$('modalBackdrop'))closeModal()};document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeModal();$('contextMenu').classList.add('hidden')}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();searchModal()}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();toastSave()}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!['INPUT','TEXTAREA'].includes(document.activeElement?.tagName)){e.preventDefault();if(e.shiftKey)drawingLayer.redo();else drawingLayer.undo()}});
 $('chartStage').addEventListener('contextmenu',e=>{e.preventDefault();
  // Tahap 1: di layar sentuh, long-press TIDAK memunculkan apa pun (bukan menu browser,
  // bukan menu kustom) supaya crosshair bersih. Menu kustom hanya untuk klik kanan mouse.
  if(window.matchMedia('(pointer: coarse)').matches)return;
  const id=e.target.closest('[data-drawing-id]')?.dataset.drawingId;if(id){drawingLayer.select(id);drawingLayer.onEdit(id);return}const cm=$('contextMenu');cm.style.left=Math.min(innerWidth-200,e.clientX)+'px';cm.style.top=Math.min(innerHeight-120,e.clientY)+'px';cm.classList.remove('hidden')});document.addEventListener('click',e=>{if(!e.target.closest('#contextMenu'))$('contextMenu').classList.add('hidden')});$('contextReset').onclick=()=>{chart.fit();$('contextMenu').classList.add('hidden')};$('contextScreenshot').onclick=snapshot;$('contextClear').onclick=()=>{drawingLayer.clear();$('contextMenu').classList.add('hidden')};
 $('exportWorkspace').onclick=exportWorkspace;$('importWorkspace').onclick=()=>$('workspaceFile').click();$('workspaceFile').onchange=e=>{if(e.target.files[0])importWorkspace(e.target.files[0]);e.target.value=''};
 setInterval(refreshTickers,15000);setInterval(()=>{let t='';try{t=sessionStorage.getItem('lumavun-alert-token')||''}catch{}if(t)void loadServerAlerts({interactive:false})},60000);setInterval(()=>{const date=new Date();$('localTime').textContent=date.toLocaleTimeString('en-GB',{hour12:false})+' local';{const c=clockLabels(date);if($('utcClock'))$('utcClock').textContent=c.utc;if($('witaClock'))$('witaClock').textContent=c.wita;if($('visibleRangeLabel'))$('visibleRangeLabel').textContent=visibleRangeLabel(state.candles,chart.visibleLogicalRange?.()||{from:0,to:state.candles.length-1})}{const tz=getChartTimezone(),sec=date.getTime()/1000;$('chartClock').textContent=formatClock(zonedParts(sec,tz),currentChartSettings().scales.timeFormat,true)+' ('+offsetLabel(sec,tz)+')'}},1000);
 installLevelDrag();installPaperOverlay();renderPositions();
}
// Tahap 5 — Tema aplikasi (Gelap/Terang/Sistem) dari Pengaturan.
function applyAppTheme(){
 const resolved=resolveTheme(readAppSettings(localStorage),window.matchMedia('(prefers-color-scheme: dark)').matches);
 state.theme=resolved;document.body.dataset.theme=resolved;chart.setTheme(resolved);
}
function setAppThemePreference(themeId){
 writeAppSettings(localStorage,{...readAppSettings(localStorage),theme:themeId});
 applyAppTheme();
}
function boot(){searchSymbols({provider:'ALL',q:'',limit:100}).then(data=>{storeMarketInfo(data.items);renderHeader();renderWatchlist()}).catch(e=>console.warn('Catalog initial load:',e.message)).then(()=>hydrateMarketInfo([state.symbol,...state.watchlist])).then(found=>{if(found){renderHeader();renderWatchlist()}}).catch(e=>console.warn('Watchlist metadata:',e.message));installChartingShellV3();installChartingShellV4();installChartingShellV5();installEvents();mobile.install();ui.install();installWorkspaceShell();installWidgetCatalog();mountAuth({toast});syncIndicatorCount();applyAppTheme();window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change',()=>{if(readAppSettings(localStorage).theme==='system')applyAppTheme()});applyChartType();ui.apply();multi=mountMultiChart({stage:$('chartStage'),chart,getMain:()=>({symbol:state.symbol,tf:state.tf,type:state.type,theme:state.theme,candles:state.candles}),marketInfo,getPrefs:()=>ui.exportPrefs(),savePref:(k,v)=>ui.setLayout(k,v),dataMode:()=>ui.exportPrefs().dataSource||'auto',isMobile:isMobileLayout,toast,button:$('layoutBtn'),onSidebarToggle:toggleRightSidebar});renderHeader();renderWatchlist();setRight('watchlist',false);if(!isMobileLayout()){try{const migrated='tradingwise-desktop-shell-v1';if(localStorage.getItem(migrated)!=='1'){ui.setLayout('sidebarCollapsed',false);localStorage.setItem(migrated,'1')}}catch{}}$('rightbar').classList.toggle('shrunk',isMobileLayout()?ui.sidebarCollapsed:true);$('rightbar').classList.toggle('expanded',isMobileLayout()?!ui.sidebarCollapsed:false);if(!isMobileLayout()){setRight('watchlist',false);$('rightbar').classList.add('shrunk');$('rightbar').classList.remove('expanded')}syncRightToggle();$('bottomPanel').classList.toggle('collapsed',ui.panelCollapsed);if(isMobileLayout())mobile.showChart(false);renderPositions();renderAlerts();loadMarket();refreshTickers();applyWorkspace(workspaceState.tab,{announce:false});
 // Tahap 4 — Cooldown Auto-Purge Layout Signal: tiap 60 detik hapus layout signal yang
 // sinyalnya sudah berstatus Hit TP/SL/Invalid > 30 menit lalu (ditunda bila snapshot sedang dibuka).
 purgeLegacySignalLayouts();document.body.classList.remove('signal-snapshot');
 // Jangan tampilkan ulang popup untuk sinyal yang sudah tersimpan dari sesi sebelumnya.
 refreshSignalHistory().then(rows=>rows.forEach(r=>r.id&&signalSeen.add(r.id)));}

// ---- AI Copilot (BYOK) wiring: every agent tool maps onto an existing app action ----
let copilot=null;
function waitLoaded(timeout=20000){return new Promise(resolve=>{const t0=Date.now();const tick=()=>{if(!state.loading||Date.now()-t0>timeout)return resolve(!state.loading);setTimeout(tick,120)};setTimeout(tick,60)})}
function aiDisplaySymbol(){const m=sym();if(m.provider==='CTRADER')return 'CTRADER:'+(m.symbol||'instrument');return (m.provider||state.symbol.split(':')[0])+':'+(m.symbol||state.symbol.split(':').pop())}
function aiVisibleRange(){try{const r=chart.engine.chart?.timeScale().getVisibleLogicalRange();if(!r||!state.candles.length)return null;const f=t=>new Date(t*1000).toISOString().slice(0,16).replace('T',' ');return {from:f(timeAt(state.candles,Math.max(0,r.from))),to:f(timeAt(state.candles,Math.min(state.candles.length-1,r.to)))}}catch{return null}}
function aiSmcSummary(){if(!state.enabled.includes(SMC_ID)||!state.candles.length)return null;const last=state.candles.at(-1),seconds=tfSeconds(state.tf)||60;const excludeLast=Boolean(last&&(last.isOpen||last.time+seconds>Math.floor(Date.now()/1000)));const res=computeSMC(state.candles,state.smcSettings,state.tf,{excludeLast});const cs=state.candles;const iso=i=>cs[i]?new Date(cs[i].time*1000).toISOString().slice(0,16).replace('T',' '):null;
 const slim=o=>{const out={};for(const [k,v] of Object.entries(o||{})){if(typeof v==='number'&&Number.isFinite(v)){out[k]=['born','i','index','left','start','end','entryIndex','exitIndex','bar'].includes(k)&&Number.isInteger(v)?iso(v):+v.toPrecision(8)}else if(typeof v==='string'||typeof v==='boolean')out[k]=v}return out};
 return {warning:res.warning||'',stats:res.stats,pending:(res.pending||[]).slice(-5).map(slim),trades:(res.trades||[]).slice(-5).map(slim),events:(res.events||[]).slice(-8).map(slim),structures:(res.structures||[]).slice(-6).map(slim)}}
function aiElementPoint(el){if(!el)return null;const r=el.getBoundingClientRect();if(!r.width&&!r.height)return null;return {x:r.left+r.width/2,y:r.top+r.height/2}}
function aiChartPoint(time,price){const svg=$('drawingOverlay'),box=(svg||$('chartStage')).getBoundingClientRect();const p=drawingLayer.point({time,price});return p?{x:box.left+p.x,y:box.top+p.y}:aiElementPoint($('chartStage'))}
const aiActions={
 getState:()=>({symbol:state.symbol,display:aiDisplaySymbol(),tf:state.tf,candles:state.candles,enabled:[...state.enabled],lines:chart.lines||[],drawings:drawingLayer.drawings||[],visible:aiVisibleRange()}),
 resolveSymbol:async text=>{const t=String(text||'').trim().toUpperCase();if(/^(BINANCE|BIQUOTE):[A-Z0-9_.-]+$/.test(t))return t;const q=t.replace(/[^A-Z0-9]/g,'');if(!q)return null;try{const data=await searchSymbols({provider:'ALL',q,limit:30});storeMarketInfo(data.items||[]);const items=data.items||[];const cur=sym().provider;const exact=items.filter(i=>String(i.symbol).toUpperCase()===q);return (exact.find(i=>i.provider===cur)||exact[0]||null)?.id||null}catch{return null}},
 setSymbol:async id=>{updateSymbol(id);await waitLoaded()},
 setTimeframe:async input=>{const tf=normalizeTf(input);if(!tf)throw Error('Timeframe tidak valid: '+input);if(state.tf===tf)return;const a=tfAvail(tf);if(!a.ok)throw Error('Timeframe '+shortLabel(tf)+' tidak tersedia: '+a.reason);updateTF(tf);await waitLoaded()},
 setIndicator:(id,on)=>{if(!LEGACY_IDS[id]&&!getDefinition(id,state.customScripts))throw Error('Indikator tidak dikenal');if((findByAnyId(state.indicators,id).length>0)!==on)toggleIndicator(id)},
 addDrawing:({type,points,text})=>{if(!drawingLayer.ready)throw Error('Chart belum siap untuk drawing');const cs=state.candles;const pts=points.map(p=>drawAnchor(cs,logicalAt(cs,p.time),p.price));const item=drawingLayer.make(type,pts);if(text)item.text=String(text).slice(0,60);return drawingLayer.add(item)},
 listDrawings:()=>(drawingLayer.drawings||[]).map(d=>({id:d.id,type:d.type,label:TOOL_CATALOG[d.type]?.label||d.type,text:d.text||'',locked:!!d.locked,hidden:!!d.hidden,points:[d.a,d.b].filter(Boolean).map(p=>({time:Math.round(p.time),price:+Number(p.price).toPrecision(8)}))})),
 selectDrawing:id=>{if(!drawingLayer.drawings.some(d=>d.id===id))return false;drawingLayer.select(id);drawingLayer.render();renderObjects();return true},
 deleteDrawing:id=>{if(!drawingLayer.drawings.some(d=>d.id===id))return false;drawingLayer.remove(id);return true},
 smcSignals:aiSmcSummary,
 createAlert:({price,condition})=>{const a={id:Date.now().toString(36),symbol:state.symbol,side:condition==='below'?'below':'above',price:+price,triggered:false};state.alerts.push(a);persist();renderAlerts();toast('Alert lokal dibuat oleh Copilot','success');return a.id},
 locate:(name,a={})=>{switch(name){
  case 'set_symbol':return [aiElementPoint($('currentSymbol'))];
  case 'set_timeframe':return [aiElementPoint(document.querySelector('.tf[data-tf="'+a.timeframe+'"]')||$('tfGroup'))];
  case 'add_indicator':case 'remove_indicator':return [aiElementPoint($('indicatorsBtn'))];
  case 'create_price_alert':return [aiElementPoint($('alertBtn')),aiChartPoint(state.candles.at(-1)?.time,a.price)];
  case 'draw_trendline':case 'draw_fibonacci':return [aiChartPoint(a.time1,a.price1),aiChartPoint(a.time2,a.price2)];
  case 'draw_horizontal_line':return [aiChartPoint(state.candles.at(-1)?.time,a.price)];
  case 'select_drawing':case 'delete_drawing':{const d=drawingLayer.drawings.find(x=>x.id===a.id);return [d?aiChartPoint(d.a.time,d.a.price):null]}
  default:return [];
 }}
};
copilot=mountCopilot({actions:aiActions,openModal,closeModal,toast,getCandles:()=>state.candles,getPineCode:()=>$('pineCode').value,setPineCode:code=>{$('pineCode').value=code;state.pineCode=code;renderCodeLines();persist()},runPine:()=>executePine(),showPinePanel:()=>{setPanel('pine');$('bottomPanel').classList.remove('collapsed')}});
boot();
