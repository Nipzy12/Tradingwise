// Bar Replay UI + controller: start menu, "Pilih bar" cut line, bottom player toolbar, floating replay-trading
// panel, Entry/TP/SL lines on the chart and the history/stats block in the Trading Panel tab.
// State that matters across timeframes is ONE cursor in UTC seconds (session.cursor = exclusive end of the revealed
// period, see src/replay-model.js). The live data socket stays open during replay; app.js only routes live bars to
// the live paper account / alerts while state.replay is on.
import {REPLAY_SPEEDS,normalizeSpeed,stepDelay,sliceAt,nextCursor,cursorForIndex,cursorForTime,randomIndex,segmentsBetween,intrabarTf,mergeByTime,revealCount,cursorAfterStep,stepSecondsFor,normalizeStepInterval,STEP_INTERVALS} from './replay-model.js';
import {journalEntryFromTrade} from './trading-journal.js';
import {contractSpec,pnlUsd,createReplayAccount,normalizeReplayAccount,placeMarket,placePending,cancelOrder,closeAt,modifyLevels,processSegments,flatten,floatingPnl,replayStats,resetReplayAccount,bidAsk,pendingTypeFor,replayPnlText,replayToastAllowed,ORDER_LABELS,REPLAY_DEFAULT_BALANCE} from './replay-trading.js';
import {isStreamTf,isSyntheticTf,tfSeconds,shortLabel} from './timeframes.js';
import {currentChartSettings,getChartTimezone,getTradingDisplayPrefs} from './chart-settings-store.js';
import {pricePrecision,symbolTickSize} from './price-format.js';
import {zonedParts,formatDatePart,formatClock,zonedInputValue,parseZonedInput} from './chart-settings-model.js';
import {hybridStorage} from './hybrid-storage.js';

const STORE='tw-replay-v1';
const MAX_PAGES=10;
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const money=v=>(v<0?'-$':'$')+Math.abs(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const signed=v=>(v>0?'+':'')+money(v);
const icon=id=>'<svg aria-hidden="true"><use href="#i-'+id+'"/></svg>';
const narrow=()=>matchMedia('(max-width:760px)').matches;

function loadStore(){try{const raw=JSON.parse(localStorage.getItem(STORE)||'null')||{};return {account:normalizeReplayAccount(raw.account),ui:{showTrading:raw.ui?.showTrading!==false,speed:normalizeSpeed(raw.ui?.speed),pos:raw.ui?.pos||null,collapsed:!!raw.ui?.collapsed,pendingOpen:!!raw.ui?.pendingOpen,stepInterval:normalizeStepInterval(raw.ui?.stepInterval,'1m'),stepChosen:!!raw.ui?.stepInterval,lastStartMode:['bar','date','first','random'].includes(raw.ui?.lastStartMode)?raw.ui?.lastStartMode:'bar'}}}catch{return {account:createReplayAccount(),ui:{showTrading:true,speed:1,pos:null,collapsed:false,pendingOpen:false,stepInterval:'1m',stepChosen:false,lastStartMode:'bar'}}}}

export function mountReplay(d){
 // d: {state, chart, stage, area, button, toast, setPanel, applyIndicators, renderDetails, renderHeader, loadMarket,
 //     sym, formatPrice, fetchOlder({provider,id,tf,info,oldest}), mergeOlder(older,current,provider,tf),
 //     canPage(provider,tf), dataProvider(), isMulti()}
 const {state,chart,stage}=d;
 const store=loadStore();const acc=store.account;const ui=store.ui;
 let session=null,timer=0,lineTimer=0,selecting=null,placing=null,drag=null,busy=false;
 // localStorage tetap sumber utama replay (tw-replay-v1, tidak diubah); dataset yang sama juga
 // dicerminkan ke IndexedDB (store 'replay') secara fire-and-forget — gagal IDB tidak mengganggu.
 const save=()=>{try{localStorage.setItem(STORE,JSON.stringify({account:acc,ui}))}catch{};try{void hybridStorage().saveReplay('default',{account:acc,ui})}catch{}};
 const fp=v=>d.formatPrice(v);
 // Replay price = last revealed close, rounded to the instrument's displayed precision when the app supplies d.round
 // (so the Bid/Ask the user sees is exactly the fill price).
 const mid=()=>{const c=state.candles.at(-1)?.close;return Number.isFinite(c)&&d.round?d.round(c):c};
 const symbol=()=>state.symbol;

 // ---------- DOM ----------
 const menu=document.createElement('div');menu.id='replayMenu';menu.className='replay-menu hidden';menu.setAttribute('role','menu');menu.setAttribute('aria-label','Mulai Bar Replay');
 menu.innerHTML='<div class="replay-menu-head"><b>Bar Replay</b><button type="button" class="replay-x" data-replay-menu-close aria-label="Tutup">'+icon('close')+'</button></div>'+
  '<button type="button" role="menuitemradio" aria-checked="false" data-replay-start="bar">'+icon('vertical')+'<span>Pilih bar</span></button>'+
  '<button type="button" role="menuitemradio" aria-checked="false" data-replay-start="date">'+icon('calendar')+'<span>Pilih tanggal...</span></button>'+
  '<div class="replay-date hidden" id="replayDateRow"><input type="datetime-local" id="replayDate" aria-label="Tanggal dan jam mulai (zona waktu chart)"><button type="button" class="replay-go" id="replayDateGo">Mulai</button><small id="replayDateTz">Zona waktu chart</small></div>'+
  '<button type="button" role="menuitemradio" aria-checked="false" data-replay-start="first">'+icon('undo')+'<span>Pilih tanggal pertama yang tersedia</span></button>'+
  '<button type="button" role="menuitemradio" aria-checked="false" data-replay-start="random">'+icon('sparkle')+'<span>Bar acak</span></button>'+
  '<label class="replay-check"><input type="checkbox" id="replayShowTrading"> <span>Tampilkan tombol trading</span></label>'+
  '<button type="button" class="replay-exit-item hidden" data-replay-start="exit">'+icon('close')+'<span>Keluar dari replay</span></button>';
 document.body.appendChild(menu);
 const showTradingBox=menu.querySelector('#replayShowTrading');showTradingBox.checked=ui.showTrading;

 const cut=document.createElement('div');cut.id='replayCut';cut.className='replay-cut hidden';
 cut.innerHTML='<div class="replay-cut-shade"></div><div class="replay-cut-line"></div><div class="replay-cut-tag"></div><div class="replay-cut-hint">Klik untuk memotong bar · <button type="button" data-replay-cut-cancel>Batal</button></div>';
 stage.appendChild(cut);
 const lines=document.createElement('div');lines.id='replayLines';lines.className='replay-lines';stage.appendChild(lines);
 const placeHint=document.createElement('div');placeHint.className='replay-place-hint hidden';stage.appendChild(placeHint);

 const bar=document.createElement('div');bar.id='replayBar';bar.className='replay-bar hidden';bar.setAttribute('role','toolbar');bar.setAttribute('aria-label','Kontrol Bar Replay');
 bar.innerHTML='<button type="button" id="replayReselect" class="rb-btn rb-wide" title="Pilih Bar Ulang">'+icon('vertical')+'<span class="rb-txt">Pilih Bar Ulang</span></button>'+
  '<button type="button" id="replayPlay" class="rb-btn" title="Play" aria-label="Play">'+icon('play')+'</button>'+
  '<button type="button" id="replayForward" class="rb-btn" title="Maju (Shift+→)" aria-label="Maju 1 langkah"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l7 5-7 5z" fill="currentColor"/><rect x="11" y="3" width="2" height="10" fill="currentColor"/></svg></button>'+
  '<select id="replaySpeed" class="rb-speed" title="Kecepatan (1x = 1 bar/detik)" aria-label="Kecepatan replay">'+REPLAY_SPEEDS.map(s=>'<option value="'+s+'">'+s+'x</option>').join('')+'</select>'+
  '<select id="replayStepInterval" class="rb-speed" title="Interval langkah: seberapa jauh 1 kali Maju" aria-label="Interval langkah">'+STEP_INTERVALS.map(s=>'<option value="'+s+'">'+s+'</option>').join('')+'</select>'+
  '<span id="replayTf" class="rb-tf" title="Timeframe aktif"></span><span id="replayClock" class="rb-clock" title="Posisi replay (akhir bar terakhir yang terbuka)"></span>'+
  '<button type="button" id="replayJump" class="rb-btn" title="Lompat ke Real-Time (ujung data)" aria-label="Lompat ke Real-Time">⏭</button>'+
  '<button type="button" id="replayGear" class="rb-btn" title="Pengaturan Bar Replay" aria-label="Pengaturan Bar Replay">'+icon('settings')+'</button>'+
  '<button type="button" id="replayTradeToggle" class="rb-btn" title="Panel trading replay" aria-label="Panel trading replay">$</button>'+
  '<button type="button" id="replayExit" class="rb-btn rb-exit" title="Keluar dari replay" aria-label="Keluar dari replay">'+icon('close')+'</button>';
 (d.area||stage).appendChild(bar);
 const speedSel=bar.querySelector('#replaySpeed');speedSel.value=String(ui.speed);
 const stepSel=bar.querySelector('#replayStepInterval');stepSel.value=ui.stepInterval;

 const panel=document.createElement('div');panel.id='replayTrade';panel.className='replay-trade hidden';panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Replay trading');
 panel.innerHTML='<div class="rt-head" id="replayTradeHead">'+icon('grip')+'<b>Replay Trading</b><span class="rt-bal" id="replayBal"></span><button type="button" class="replay-x" id="replayTradeMin" aria-label="Ciutkan">'+icon('chevron')+'</button><button type="button" class="replay-x" id="replayTradeClose" aria-label="Sembunyikan panel">'+icon('close')+'</button></div>'+
  '<div class="rt-body"><div class="rt-row rt-main"><button type="button" class="rt-sell" id="replaySell"><span>SELL</span><b id="replayBid">–</b></button><label class="rt-lot"><span>Lot</span><input type="number" id="replayLot" min="0.01" max="1000" step="0.01" value="0.01" inputmode="decimal"></label><button type="button" class="rt-buy" id="replayBuy"><span>BUY</span><b id="replayAsk">–</b></button></div>'+
  '<div class="rt-row rt-levels"><label>TP <input type="number" id="replayTp" step="any" placeholder="opsional" inputmode="decimal"></label><label>SL <input type="number" id="replaySl" step="any" placeholder="opsional" inputmode="decimal"></label></div>'+
  '<button type="button" class="rt-flatten" id="replayFlatten" title="Tutup semua posisi replay di simbol ini (dan batalkan order tertundanya)">Ratakan</button>'+
  '<button type="button" class="rt-toggle" id="replayPendingToggle" aria-expanded="false">Order tertunda '+icon('chevron')+'</button>'+
  '<div class="rt-pending hidden" id="replayPendingBox"><div class="rt-row"><select id="replayOrderType" aria-label="Tipe order">'+Object.entries(ORDER_LABELS).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select><input type="number" id="replayOrderPrice" step="any" placeholder="Harga" aria-label="Harga order" inputmode="decimal"></div>'+
  '<div class="rt-row"><button type="button" class="rt-place" id="replayPlace">Pasang order</button><button type="button" class="rt-click" id="replayClickBuy" title="Klik di chart untuk menaruh order Buy (Limit di bawah harga, Stop di atas)">Klik chart: Buy</button><button type="button" class="rt-click" id="replayClickSell" title="Klik di chart untuk menaruh order Sell (Limit di atas harga, Stop di bawah)">Sell</button></div></div>'+
  '<div class="rt-foot" id="replayFoot"></div></div>';
 document.body.appendChild(panel);

 // Stats / history block at the top of the Trading Panel tab (live paper trading below stays untouched).
 const statsRoot=document.createElement('div');statsRoot.id='replayStats';statsRoot.className='replay-stats';
 const tradeInner=document.querySelector('#paneTrade .trade-panel-inner');if(tradeInner)tradeInner.prepend(statsRoot);

 // ---------- helpers ----------
 const toast=(m,t,ms)=>d.toast(m,t,ms);
 // Trading notifications honour Chart Settings → Trading → "Hanya tampilkan notifikasi penolakan".
 const tradeToast=(m,t,ms)=>{if(replayToastAllowed(getTradingDisplayPrefs(),t))d.toast(m,t,ms)};
 // Setiap trade replay yang selesai dicatat ke Jurnal (IndexedDB, sesi 'replay').
 // id entri deterministik (sesi:id posisi:waktu tutup) sehingga penulisan ulang tidak menduplikasi.
 function journalTrades(trades){for(const t of trades||[]){try{const e=journalEntryFromTrade(t,'replay');if(e)void hybridStorage().saveJournal(e)}catch{}}}
 // One-tap trading off → confirm each order (same rule as live paper trading).
 const confirmOrder=text=>getTradingDisplayPrefs().oneTap||window.confirm('Konfirmasi order replay '+text+'?');
 const spec=()=>contractSpec(state.symbol,d.sym());
 const active=()=>!!session;
 const until=()=>session?session.cursor:null;
 function unsupported(tf=state.tf){
  if(isStreamTf(tf))return 'Bar Replay tidak tersedia untuk mode tick / range / detik: bar-bar itu dibangun dari stream live tanpa riwayat yang bisa diputar ulang. Pilih timeframe menit/jam/hari.';
  if(isSyntheticTf(tf))return 'Bar Replay butuh sumbu waktu nyata.';
  return '';
 }
 function lowerSources(tf){const s=tfSeconds(tf);return Object.entries(session?.full||{}).filter(([k])=>tfSeconds(k)&&tfSeconds(k)<s).map(([k,v])=>({tf:k,candles:v}))}
 // Times follow Chart Settings → Simbol → Zona waktu (+ date/time format), same as the axis and crosshair.
 const fmtTime=(t,short=false)=>{if(!Number.isFinite(t))return '–';const cs=currentChartSettings(),p=zonedParts(t,cs.symbol.timezone),sc=cs.scales;
  return (short?String(p.d).padStart(2,'0')+' '+formatDatePart(p,"dd MMM 'yy").split(' ')[1]:formatDatePart(p,sc.dateFormat))+' '+formatClock(p,sc.timeFormat)};
 const toLocalInput=t=>zonedInputValue(t,getChartTimezone());
 // Points / ticks use the instrument's precision and tick, never the display-only Chart Settings "Presisi".
 const instTick=ref=>{const t=Number(symbolTickSize(state.symbol));if(t>0)return t;const p=pricePrecision(state.symbol,{price:ref});return 10**-p};
 const snap=v=>d.round?d.round(v):v;

 // ---------- start menu ----------
 function placeMenu(){
  if(narrow()){menu.classList.add('sheet');menu.style.left=menu.style.top='';return}
  menu.classList.remove('sheet');const r=(d.button&&d.button.offsetParent?d.button:stage).getBoundingClientRect();
  const w=Math.min(300,innerWidth-16);menu.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left))+'px';menu.style.top=Math.min(innerHeight-340,r.bottom+6)+'px';
 }
 function openMenu(){
  const why=unsupported();if(why){toast(why,'error',6000);return}
  if(state.loading||!state.candles.length){toast('Data chart belum siap untuk replay','error');return}
  if(!session&&state.candles.length<20){toast('Data kurang untuk replay (min. 20 bar)','error');return}
  if(d.isMulti?.())toast('Multi-chart: Bar Replay berjalan di panel 1 saja; panel lain tetap live.','',5000);
  menu.querySelector('#replayDateRow').classList.add('hidden');
  menu.querySelector('.replay-exit-item').classList.toggle('hidden',!session);
  menu.querySelector('[data-replay-start="bar"]').disabled=!chart.isLW||!chart.timeBased;
  for(const b of menu.querySelectorAll('[data-replay-start]')){if(b.dataset.replayStart!=='exit')b.setAttribute('aria-checked',String(b.dataset.replayStart===ui.lastStartMode))}
  menu.classList.remove('hidden');placeMenu();
 }
 const closeMenu=()=>menu.classList.add('hidden');
 function toggleMenu(){menu.classList.contains('hidden')?openMenu():closeMenu()}
 menu.addEventListener('click',async e=>{
  if(e.target.closest('[data-replay-menu-close]'))return closeMenu();
  const b=e.target.closest('[data-replay-start]');if(!b)return;const kind=b.dataset.replayStart;
  if(kind==='exit'){closeMenu();return exit()}
  if(kind==='date'){const row=menu.querySelector('#replayDateRow');row.classList.remove('hidden');menu.querySelector('#replayDateTz').textContent='Zona waktu chart: '+getChartTimezone();const inp=menu.querySelector('#replayDate');const full=fullData();if(!inp.value&&full.length)inp.value=toLocalInput(session?session.cursor:full[Math.max(0,full.length-100)].time);inp.focus();return}
  ui.lastStartMode=kind;save();closeMenu();
  if(kind==='bar')return startSelect();
  const full=fullData();
  if(kind==='first')return begin(cursorForIndex(full,state.tf,0),{note:'Mulai dari bar pertama yang dimuat ('+fmtTime(full[0].time)+'). Geser chart ke kiri sebelum replay untuk memuat riwayat lebih lama.'});
  if(kind==='random'){const i=randomIndex(full.length);if(i===null)return toast('Data kurang untuk bar acak','error');return begin(cursorForIndex(full,state.tf,i),{note:'Bar acak dipilih dari '+full.length+' bar yang dimuat.'})}
 });
 menu.querySelector('#replayDateGo').addEventListener('click',async()=>{
  const v=menu.querySelector('#replayDate').value;const t=v?Math.floor(parseZonedInput(v,getChartTimezone())):NaN;if(!Number.isFinite(t))return toast('Pilih tanggal dan jam dulu','error');
  closeMenu();await startAtTime(t);
 });
 showTradingBox.addEventListener('change',()=>{ui.showTrading=showTradingBox.checked;save();syncPanel()});
 document.addEventListener('pointerdown',e=>{if(!menu.classList.contains('hidden')&&!menu.contains(e.target)&&!(d.button&&d.button.contains(e.target)))closeMenu()},true);

 function fullData(){return session?(session.full[state.tf]||state.fullCandles):state.fullCandles}
 async function startAtTime(t){
  let full=fullData();
  if(t>=barEndOf(full.at(-1)))return toast('Tanggal itu belum ada di data · pilih waktu sebelum bar terakhir','error');
  if(t<full[0].time){
   full=await pageBack(full,state.tf,t);
   if(t<full[0].time){toast('Data paling lama yang tersedia: '+fmtTime(full[0].time)+' · replay dimulai dari sana','',5000);t=full[0].time}
   state.fullCandles=full;
  }
  begin(cursorForTime(full,state.tf,t),{full});
 }
 const barEndOf=b=>b?cursorForIndex([b],state.tf,0):0;
 async function pageBack(full,tf,target){
  const provider=d.dataProvider();if(!d.canPage(provider,tf))return full;
  busy=true;setBusy(true);
  try{for(let i=0;i<MAX_PAGES&&full[0].time>target&&full.length<10000;i++){const older=await d.fetchOlder({provider,id:state.symbol,tf,info:d.sym(),oldest:full[0].time});if(!older?.length)break;const merged=d.mergeOlder(older,full,provider,tf);if(merged.length===full.length)break;full=merged}}
  catch(e){toast('Riwayat lama gagal dimuat: '+(e?.message||e),'error')}
  finally{busy=false;setBusy(false)}
  return full;
 }
 function setBusy(on){bar.classList.toggle('busy',on);stage.classList.toggle('replay-busy',on)}

 // ---------- "Pilih bar": blue cut line ----------
 function startSelect(){
  if(!chart.isLW||!chart.timeBased)return toast('Pilih bar butuh chart candle berbasis waktu','error');
  pause();
  if(session){finishTrades('reselect');}
  const full=fullData();state.candles=full;chart.setCandles(full,{fit:false});d.applyIndicators();
  selecting={full};cut.classList.remove('hidden');bar.classList.add('selecting');document.body.classList.add('replay-selecting');lines.innerHTML='';
  cut.querySelector('.replay-cut-line').style.left='-10px';cut.querySelector('.replay-cut-tag').textContent='';
 }
 function cancelSelect(){
  if(!selecting)return;selecting=null;cut.classList.add('hidden');bar.classList.remove('selecting');document.body.classList.remove('replay-selecting');
  if(session)render({fit:false});else{state.candles=[...state.fullCandles];chart.setCandles(state.candles,{fit:false});d.applyIndicators()}
 }
 function cutIndex(clientX){const r=stage.getBoundingClientRect();const lg=chart.coordinateToLogical(clientX-r.left);if(lg===null||!Number.isFinite(lg))return null;return Math.max(0,Math.min(selecting.full.length-1,Math.round(lg)))}
 cut.addEventListener('pointermove',e=>{if(!selecting)return;const i=cutIndex(e.clientX);const r=stage.getBoundingClientRect();
  const x=i===null?e.clientX-r.left:(chart.logicalToCoordinate(i+0.5)??(e.clientX-r.left));
  const line=cut.querySelector('.replay-cut-line');line.style.left=x+'px';cut.querySelector('.replay-cut-shade').style.left=x+'px';
  const tag=cut.querySelector('.replay-cut-tag');tag.style.left=x+'px';tag.textContent=i===null?'':fmtTime(selecting.full[i].time);});
 // Mouse: the line follows the pointer and a click cuts. Touch: drag the line with a finger, lift to cut.
 const doCut=e=>{if(!selecting||e.target.closest('[data-replay-cut-cancel]'))return;const i=cutIndex(e.clientX);if(i===null)return;
  const full=selecting.full;selecting=null;cut.classList.add('hidden');bar.classList.remove('selecting');document.body.classList.remove('replay-selecting');
  begin(cursorForIndex(full,state.tf,i),{full,keepView:true});};
 cut.addEventListener('click',doCut);cut.addEventListener('pointerup',e=>{if(e.pointerType==='touch')doCut(e)});
 cut.querySelector('[data-replay-cut-cancel]').addEventListener('click',e=>{e.stopPropagation();cancelSelect()});

 // ---------- session ----------
 function begin(cursor,{full=fullData(),note='',keepView=false,blind=false}={}){
  if(!Number.isFinite(cursor))return toast('Posisi replay tidak valid','error');
  pause();
  if(!session){session={symbol:state.symbol,tf:state.tf,cursor,full:{},provider:d.dataProvider()};}
  if(session.symbol!==state.symbol){finishTrades('exit');session={symbol:state.symbol,tf:state.tf,cursor,full:{},provider:d.dataProvider()}}
  session.full[state.tf]=full;session.tf=state.tf;session.cursor=cursor;session.blind=blind;
  state.replay=true;document.body.classList.add('replay-on');bar.classList.remove('hidden');d.button?.classList.add('active');
  render({fit:!keepView});syncPanel();renderStats();
  if(note)toast(note,'',4500);
 }
 function render({fit=false}={}){
  if(!session)return;const tf=state.tf,full=session.full[tf]||[];
  const v=sliceAt(full,tf,session.cursor,lowerSources(tf));
  state.candles=v.bars;chart.setCandles(state.candles,{fit});d.applyIndicators();d.renderDetails();
  bar.dataset.last=String(state.candles.at(-1)?.time??'');bar.dataset.partial=v.partial;
  if(v.partial==='missing')fetchIntrabar(tf,v.running.time);
  updateBar();renderPanel();renderLines();
 }
 async function fetchIntrabar(tf,start){
  const provider=session.provider||d.dataProvider();const cur=session.cursor;
  const low=intrabarTf(tf,start,cur,c=>d.canPage(provider,c));if(!low||session.fetching===low+cur)return;
  session.fetching=low+cur;
  try{const rows=await d.fetchOlder({provider,id:session.symbol,tf:low,info:d.sym(),oldest:cur});if(!session||session.cursor!==cur||!rows?.length)return;
   session.full[low]=mergeByTime(session.full[low],rows);render();}
  catch{}finally{if(session)session.fetching=null}
 }
 function updateBar(){
  if(!session)return;bar.dataset.cursor=String(session.cursor);bar.dataset.tf=state.tf;bar.querySelector('#replayTf').textContent=shortLabel(state.tf);
  // Interval langkah mengikuti timeframe bila pengguna belum memilih sendiri.
  if(!ui.stepChosen){const d=normalizeStepInterval(state.tf,'1m');if(d!==ui.stepInterval){ui.stepInterval=d;save()}}
  stepSel.value=ui.stepInterval;
  bar.querySelector('#replayClock').textContent=fmtTime(session.cursor,narrow());
  bar.querySelector('#replayClock').title='Posisi replay: '+new Date(session.cursor*1000).toISOString().replace('T',' ').slice(0,16)+' UTC (akhir bar terakhir yang terbuka)';
  const playBtn=bar.querySelector('#replayPlay');playBtn.innerHTML=icon(timer?'pause':'play');playBtn.title=playBtn.ariaLabel=timer?'Pause':'Play';
  bar.querySelector('#replayTradeToggle').classList.toggle('on',ui.showTrading);
  bar.querySelector('#replayReselect').disabled=!chart.isLW||!chart.timeBased;
 }
 function step(){
  if(!session||busy)return false;const tf=state.tf,full=session.full[tf]||[];
  // Satu langkah = interval langkah yang dipilih (1m/5m/15m/1h) pada cursor epoch global;
  // cursorAfterStep jatuh kembali ke 1 bar bila interval lebih kecil dari lebar bar.
  const next=cursorAfterStep(full,tf,session.cursor,stepSecondsFor(ui.stepInterval));
  if(next===null){pause();toast('Akhir data replay · tekan X untuk kembali ke chart live');return false}
  const prev=session.cursor;session.cursor=next;session.blind=false;
  render();
  const {segments}=segmentsBetween({prev,next,bars:state.candles,tf,lower:lowerSources(tf)});
  runTrading(segments);
  return true;
 }
 function play(){if(!session)return;if(timer)return pause();const tick=()=>{timer=0;if(step()){timer=setTimeout(tick,stepDelay(ui.speed))}updateBar()};timer=setTimeout(tick,0);updateBar()}
 function pause(){if(timer){clearTimeout(timer);timer=0}updateBar()}
 // ⏭ Lompat ke Real-Time: kursor ke ujung data yang dimuat (tetap di mode replay, dijeda).
 // Berbeda dengan ✕ Keluar yang mengakhiri replay dan kembali ke chart live.
 function jumpToLive(){
  if(!session)return;pause();const full=session.full[state.tf]||[];if(!full.length)return;
  const last=cursorForIndex(full,state.tf,full.length-1);
  if(last!==null&&last!==session.cursor){session.cursor=last;render()}
  toast('Sudah di ujung data (real-time) · tekan ✕ untuk keluar dari replay','',3500);
 }
 function finishTrades(reason){const m=mid();if(!session||!Number.isFinite(m))return;const r=flatten(acc,session.symbol,m,{reason,time:session.cursor});if(r.closed.length||r.cancelled.length){journalTrades(r.closed);save();toast('Replay: '+r.closed.length+' posisi ditutup, '+r.cancelled.length+' order dibatalkan','',4000)}renderStats()}
 function endSession(reason='exit'){
  pause();cancelSelect();stopPlacing();finishTrades(reason);session=null;state.replay=false;
  document.body.classList.remove('replay-on');bar.classList.add('hidden');panel.classList.add('hidden');lines.innerHTML='';d.button?.classList.remove('active');renderStats();
 }
 function exit(){if(!session&&!selecting)return;endSession('exit');d.loadMarket({fit:false})}

 // Called by loadMarket before it fetches. true = keep the session across this (timeframe) reload.
 function beforeLoad(sym,tf){
  if(!session){if(selecting)cancelSelect();return false}
  if(sym!==session.symbol){endSession('exit');toast('Simbol diganti · Bar Replay selesai');return false}
  const why=unsupported(tf);if(why){endSession('exit');toast(why,'error',6000);return false}
  pause();session.prevTf=session.tf;return true;
 }
 // Called by loadMarket with the freshly loaded (full) candles of the new timeframe. Returns 'ok' or 'revert'.
 async function afterLoad(result,isCurrent){
  if(!session)return 'ok';const tf=state.tf;let full=result.candles||[];
  // Make sure the new timeframe covers the cursor with some warm-up history for indicators (pages back like the infinite-history pager).
  if(full.length&&revealCount(full,tf,session.cursor)<100&&d.canPage(result.provider,tf))full=await pageBack(full,tf,session.cursor-(tfSeconds(tf)||60)*150);
  if(!isCurrent()||!session)return 'stale';
  if(!full.length||full[0].time>=session.cursor){
   const back=session.prevTf;toast(shortLabel(tf)+': data tidak mencakup posisi replay ('+fmtTime(session.cursor)+') · kembali ke '+shortLabel(back),'error',6000);
   if(back&&back!==tf){state.tf=back;setTimeout(()=>d.loadMarket({fit:false}),0);return 'revert'}
   endSession('exit');return 'ok';
  }
  session.provider=result.provider;session.full[tf]=mergeByTime(session.full[tf],full);session.tf=tf;state.fullCandles=session.full[tf];
  render({fit:true});return 'ok';
 }

 // ---------- trading ----------
 function runTrading(segments){
  if(!segments.length)return;const ev=processSegments(acc,session.symbol,segments);
  for(const e of ev){if(e.kind==='fill')tradeToast(ORDER_LABELS[e.order.type]+' terisi @ '+fp(e.position.entry),'success',2500);else tradeToast((e.kind==='tp'?'TP':'SL')+' tercapai · '+signed(e.trade.pnl),e.trade.pnl>=0?'success':'error',3000)}
  if(ev.length){journalTrades(ev.filter(e=>e.trade).map(e=>e.trade));save();renderStats()}renderPanel();renderLines();
 }
 const num=id=>{const v=panel.querySelector(id).value.trim();return v===''?null:Number(v)};
 function market(side){
  if(!session)return toast('Mulai replay dulu','error');
  if(!confirmOrder((side==='buy'?'BUY ':'SELL ')+num('#replayLot')+' lot @ '+fp(side==='buy'?bidAsk(mid(),acc.spread).ask:bidAsk(mid(),acc.spread).bid)))return;
  try{placeMarket(acc,{symbol:session.symbol,spec:spec(),side,lots:num('#replayLot'),mid:mid(),tp:num('#replayTp'),sl:num('#replaySl'),time:session.cursor});save();tradeToast((side==='buy'?'BUY':'SELL')+' '+num('#replayLot')+' lot @ '+fp(acc.positions.at(-1).entry),'success',2200);renderAll()}
  catch(e){toast(e.message,'error')}
 }
 function pending(type,price){
  if(!session)return toast('Mulai replay dulu','error');
  if(!confirmOrder(ORDER_LABELS[type]+' '+num('#replayLot')+' lot @ '+fp(price)))return;
  try{placePending(acc,{symbol:session.symbol,spec:spec(),type,lots:num('#replayLot'),price,mid:mid(),tp:num('#replayTp'),sl:num('#replaySl'),time:session.cursor});save();tradeToast(ORDER_LABELS[type]+' @ '+fp(price)+' dipasang','success',2200);renderAll()}
  catch(e){toast(e.message,'error')}
 }
 function startPlacing(side){if(!session)return;placing={side};stage.classList.add('replay-placing');placeHint.classList.remove('hidden');placeHint.textContent='Klik harga di chart untuk order '+(side==='buy'?'Buy':'Sell')+' (Limit/Stop otomatis) · Esc batal'}
 function stopPlacing(){placing=null;stage.classList.remove('replay-placing');placeHint.classList.add('hidden')}
 document.addEventListener('click',e=>{if(!placing||!session)return;const sr=stage.getBoundingClientRect();if(e.clientX<sr.left||e.clientX>sr.right||e.clientY<sr.top||e.clientY>sr.bottom||panel.contains(e.target)||bar.contains(e.target))return;e.preventDefault();e.stopPropagation();const r=stage.getBoundingClientRect();const price=chart.coordinateToPrice(e.clientY-r.top);const side=placing.side;stopPlacing();if(!Number.isFinite(price))return;const type=pendingTypeFor(side,price,mid(),acc.spread);pending(type,Number(fp(price).replace(/,/g,''))||price)},true);
 addEventListener('keydown',e=>{if(e.key==='Escape'){if(placing)stopPlacing();if(selecting)cancelSelect();closeMenu()}else if(session&&e.shiftKey&&e.key==='ArrowRight'&&!/input|select|textarea/i.test(document.activeElement?.tagName||'')){e.preventDefault();pause();step()}});

 function syncPanel(){
  const show=!!session&&ui.showTrading;panel.classList.toggle('hidden',!show);showTradingBox.checked=ui.showTrading;updateBar();
  if(show){panel.classList.toggle('collapsed',ui.collapsed);positionPanel();renderPanel()}
 }
 function positionPanel(){
  const w=panel.offsetWidth||260,h=panel.offsetHeight||150;let p=ui.pos;const r=stage.getBoundingClientRect();
  // Default: bottom-left of the chart on desktop, top of the chart on phones (keeps the player toolbar free).
  if(!p)p=narrow()?{x:r.left+6,y:r.top+6}:{x:r.left+10,y:Math.max(60,r.bottom-h-60)};
  let x=Math.max(4,Math.min(innerWidth-w-4,p.x)),y=Math.max(4,Math.min(innerHeight-Math.min(h,60)-4,p.y));
  const b=bar.classList.contains('hidden')?null:bar.getBoundingClientRect();
  if(b&&b.width&&x<b.right&&x+w>b.left&&y<b.bottom&&y+h>b.top)y=Math.max(4,b.top-h-6>=r.top?b.top-h-6:r.top+6);
  panel.style.left=x+'px';panel.style.top=y+'px';
 }
 function renderPanel(){
  if(panel.classList.contains('hidden')||!session)return;const m=mid();
  const {bid,ask}=Number.isFinite(m)?bidAsk(m,acc.spread):{bid:NaN,ask:NaN};
  panel.querySelector('#replayBid').textContent=fp(bid);panel.querySelector('#replayAsk').textContent=fp(ask);
  let float=0;for(const p of acc.positions)if(p.symbol===session.symbol){const f=floatingPnl(p,m,acc.spread);if(f)float+=f.usd}
  panel.querySelector('#replayBal').textContent=money(acc.balance);
  const n=acc.positions.filter(p=>p.symbol===session.symbol).length,o=acc.orders.filter(x=>x.symbol===session.symbol).length;
  panel.querySelector('#replayFoot').innerHTML='<span>Ekuitas <b>'+money(acc.balance+float)+'</b></span><span class="'+(float>=0?'up':'down')+'">'+signed(Math.round(float*100)/100)+'</span><span>'+n+' posisi · '+o+' order</span>';
 }
 // Drag the panel by its header (persisted).
 panel.querySelector('#replayTradeHead').addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;const r=panel.getBoundingClientRect();const off={x:e.clientX-r.left,y:e.clientY-r.top};const head=e.currentTarget;head.setPointerCapture?.(e.pointerId);
  const mv=ev=>{ui.pos={x:ev.clientX-off.x,y:ev.clientY-off.y};positionPanel()};const up=()=>{head.removeEventListener('pointermove',mv);head.removeEventListener('pointerup',up);head.removeEventListener('pointercancel',up);save()};
  head.addEventListener('pointermove',mv);head.addEventListener('pointerup',up);head.addEventListener('pointercancel',up);});
 panel.querySelector('#replaySell').addEventListener('click',()=>market('sell'));
 panel.querySelector('#replayBuy').addEventListener('click',()=>market('buy'));
 panel.querySelector('#replayTradeMin').addEventListener('click',()=>{ui.collapsed=!ui.collapsed;panel.classList.toggle('collapsed',ui.collapsed);save();positionPanel()});
 panel.querySelector('#replayTradeClose').addEventListener('click',()=>{ui.showTrading=false;save();syncPanel()});
 panel.querySelector('#replayFlatten').addEventListener('click',()=>{
  if(!session)return;const m=mid();if(!Number.isFinite(m))return toast('Harga replay belum tersedia','error');
  const r=flatten(acc,session.symbol,m,{reason:'manual',time:session.cursor});
  if(!r.closed.length&&!r.cancelled.length)return toast('Tidak ada posisi/order replay di simbol ini','');
  journalTrades(r.closed);save();tradeToast('Ratakan: '+r.closed.length+' posisi ditutup'+(r.cancelled.length?' · '+r.cancelled.length+' order dibatalkan':''),'success',3000);renderAll();
 });
 const pendBox=panel.querySelector('#replayPendingBox'),pendToggle=panel.querySelector('#replayPendingToggle');
 const setPend=open=>{ui.pendingOpen=open;pendBox.classList.toggle('hidden',!open);pendToggle.setAttribute('aria-expanded',String(open));pendToggle.classList.toggle('open',open)};setPend(ui.pendingOpen);
 pendToggle.addEventListener('click',()=>{setPend(!ui.pendingOpen);save();positionPanel()});
 panel.querySelector('#replayPlace').addEventListener('click',()=>{const price=num('#replayOrderPrice');if(!(price>0))return toast('Isi harga order','error');pending(panel.querySelector('#replayOrderType').value,price)});
 panel.querySelector('#replayClickBuy').addEventListener('click',()=>startPlacing('buy'));
 panel.querySelector('#replayClickSell').addEventListener('click',()=>startPlacing('sell'));

 // ---------- chart lines (DOM overlay) ----------
 function lineItems(){
  if(!session)return [];const out=[],m=mid(),sym=session.symbol,tp=getTradingDisplayPrefs();
  // Chart Settings → Trading: P&L on/off + unit for the position (entry) label and for the TP/SL brackets.
  const pnl=(p,price,mode,entry)=>tp.pnl?' · '+replayPnlText(p,price,mode,{tickSize:instTick(p.entry),points:entry&&mode==='money'}):'';
  for(const p of acc.positions){if(p.symbol!==sym)continue;const f=floatingPnl(p,m,acc.spread);const exit=p.side==='buy'?bidAsk(m,acc.spread).bid:bidAsk(m,acc.spread).ask;
   out.push({id:p.id,kind:'entry',price:p.entry,side:p.side,openedAt:p.openedAt,text:(p.side==='buy'?'BUY ':'SELL ')+p.lots+pnl(p,exit,tp.pnlPosition,true),tone:f&&f.usd<0?'down':'up',close:'Tutup posisi',reverse:tp.reverseButton,add:{tp:p.tp===null,sl:p.sl===null}});
   if(p.tp!==null)out.push({id:p.id,kind:'tp',price:p.tp,drag:true,openedAt:p.openedAt,text:'TP '+fp(p.tp)+pnl(p,p.tp,tp.pnlBracket),close:'Hapus TP'});
   if(p.sl!==null)out.push({id:p.id,kind:'sl',price:p.sl,drag:true,openedAt:p.openedAt,text:'SL '+fp(p.sl)+pnl(p,p.sl,tp.pnlBracket),close:'Hapus SL'});}
  for(const o of acc.orders){if(o.symbol!==sym)continue;
   out.push({id:o.id,kind:'pending',price:o.price,drag:true,side:o.side,openedAt:o.time??o.placedAt??o.openedAt,text:ORDER_LABELS[o.type]+' '+o.lots+' @ '+fp(o.price),close:'Batalkan order',add:{tp:o.tp===null,sl:o.sl===null}});
   if(o.tp!==null)out.push({id:o.id,kind:'tp',price:o.tp,drag:true,openedAt:o.time??o.placedAt??o.openedAt,text:'TP '+fp(o.tp),close:'Hapus TP'});
   if(o.sl!==null)out.push({id:o.id,kind:'sl',price:o.sl,drag:true,openedAt:o.time??o.placedAt??o.openedAt,text:'SL '+fp(o.sl),close:'Hapus SL'});}
  return out;
 }
 // Trading → "Garis harga diperpanjang di seluruh lebar chart" off: a line starts at the bar where it was opened.
 function startX(t){
  const cs=state.candles;if(!Number.isFinite(t)||!cs.length)return 0;if(t<cs[0].time)return 0;
  let lo=0,hi=cs.length-1;while(lo<hi){const k=(lo+hi+1)>>1;if(cs[k].time<=t)lo=k;else hi=k-1}
  const x=chart.engine?.chart?.timeScale?.().logicalToCoordinate?.(lo);return Number.isFinite(x)?Math.max(0,x):0;
 }
 const levelPnl=(p,price)=>pnlUsd(p.side,p.lots,p.spec,p.entry,price).usd;
 function renderLines(){
  const tp=getTradingDisplayPrefs();
  // Trading → "Posisi dan order" off hides the replay lines (the account keeps running).
  if(!session||selecting||!tp.positions){lines.innerHTML='';lines._items=[];clearInterval(lineTimer);lineTimer=0;return}
  lines.classList.toggle('rl-align-left',tp.align==='left');
  const items=lineItems();const plotW=stage.clientWidth-((chart.engine?.chart?.priceScale?.('right')?.width?.())||60);const h=stage.clientHeight;
  lines.style.width=Math.max(0,plotW)+'px';
  lines.innerHTML=items.map((it,i)=>{const y=chart.priceToCoordinate(it.price);if(!Number.isFinite(y)||y<-10||y>h+10)return '';
   return '<div class="rl rl-'+it.kind+(it.side?' rl-'+it.side:'')+(it.drag?' rl-drag':'')+'" style="top:'+Math.round(y)+'px" data-rl="'+i+'"><div class="rl-line"'+(tp.extendLines?'':' style="left:'+Math.round(startX(it.openedAt))+'px"')+'></div><div class="rl-label '+(it.tone||'')+'" data-rl-grab="'+i+'"><span>'+esc(it.text)+'</span>'+
   (it.add?.tp?'<button type="button" data-rl-add="tp" data-rl-i="'+i+'" title="Tambah TP">+TP</button>':'')+(it.add?.sl?'<button type="button" data-rl-add="sl" data-rl-i="'+i+'" title="Tambah SL">+SL</button>':'')+
   (it.reverse?'<button type="button" data-rl-rev="'+i+'" title="Balikkan posisi" aria-label="Balikkan posisi">⇄</button>':'')+'<button type="button" class="rl-x" data-rl-x="'+i+'" aria-label="'+esc(it.close)+'" title="'+esc(it.close)+'">×</button></div></div>'}).join('');
  lines._items=items;
  clearInterval(lineTimer);lineTimer=items.length?setInterval(()=>{if(!drag)renderLinesPos()},200):0;
 }
 function renderLinesPos(){const items=lines._items||[];for(const el of lines.children){const it=items[Number(el.dataset.rl)];if(!it)continue;const y=chart.priceToCoordinate(it.price);if(Number.isFinite(y))el.style.top=Math.round(y)+'px'}}
 lines.addEventListener('click',e=>{
  const items=lines._items||[];const x=e.target.closest('[data-rl-x]');const add=e.target.closest('[data-rl-add]');const rev=e.target.closest('[data-rl-rev]');
  // Trading → "Tombol balikkan posisi": close at the current price and open the opposite side with the same lots / no TP-SL.
  if(rev){const it=items[Number(rev.dataset.rlRev)];const p=it&&acc.positions.find(q=>q.id===it.id);if(!p)return;const side=p.side==='buy'?'sell':'buy';
   if(!confirmOrder('balikkan '+(p.side==='buy'?'BUY':'SELL')+' '+p.lots+' lot → '+side.toUpperCase()))return;
   const h=closeAt(acc,p.id,mid(),{time:session.cursor});if(h)journalTrades([h]);try{placeMarket(acc,{symbol:session.symbol,spec:p.spec,side,lots:p.lots,mid:mid(),tp:null,sl:null,time:session.cursor});tradeToast('Posisi dibalik'+(h?' · '+signed(h.pnl):''),'success',2500)}catch(err){toast(err.message,'error')}
   save();renderAll();return}
  if(x){const it=items[Number(x.dataset.rlX)];if(!it)return;
   if(it.kind==='entry'){const h=closeAt(acc,it.id,mid(),{time:session.cursor});if(h){journalTrades([h]);tradeToast('Posisi ditutup · '+signed(h.pnl),h.pnl>=0?'success':'info',2500)}}
   else if(it.kind==='pending'){cancelOrder(acc,it.id);tradeToast('Order dibatalkan','',2000)}
   else {try{modifyLevels(acc,it.id,{[it.kind]:null},mid())}catch(err){toast(err.message,'error')}}
   save();renderAll();return}
  if(add){const it=items[Number(add.dataset.rlI)];if(!it)return;const kind=add.dataset.rlAdd;const ref=it.price;const dir=(it.side==='buy'?1:-1)*(kind==='tp'?1:-1);
   const v=state.candles.slice(-20);const range=v.length?Math.max(...v.map(b=>b.high))-Math.min(...v.map(b=>b.low)):ref*0.01;
   const lvl=snap(ref+dir*Math.max(range*0.3,ref*0.0005));
   try{modifyLevels(acc,it.id,{[kind]:lvl},mid());save();renderAll();tradeToast((kind==='tp'?'TP':'SL')+' ditambahkan · seret garisnya untuk mengubah','',2500)}catch(err){toast(err.message,'error')}}
 });
 lines.addEventListener('pointerdown',e=>{
  if(e.target.closest('button'))return;const g=e.target.closest('[data-rl-grab]');if(!g)return;const items=lines._items||[];const it=items[Number(g.dataset.rlGrab)];if(!it||!it.drag)return;
  e.preventDefault();const row=g.parentElement;const r=stage.getBoundingClientRect();drag={it,row,price:it.price};g.setPointerCapture?.(e.pointerId);row.classList.add('dragging');
  const mv=ev=>{const p=chart.coordinateToPrice(ev.clientY-r.top);if(!Number.isFinite(p))return;drag.price=snap(p);row.style.top=Math.round(ev.clientY-r.top)+'px';row.querySelector('span').textContent=(it.kind==='pending'?'Harga ':it.kind.toUpperCase()+' ')+fp(drag.price)};
  const up=()=>{g.removeEventListener('pointermove',mv);g.removeEventListener('pointerup',up);g.removeEventListener('pointercancel',up);const dd=drag;drag=null;
   try{modifyLevels(acc,dd.it.id,dd.it.kind==='pending'?{price:dd.price}:{[dd.it.kind]:dd.price},mid());save()}catch(err){toast(err.message,'error')}renderAll()};
  g.addEventListener('pointermove',mv);g.addEventListener('pointerup',up);g.addEventListener('pointercancel',up);
 });

 // ---------- stats / history (Trading Panel tab) ----------
 function renderStats(){
  if(!statsRoot.isConnected)return;
  // Statistik replay hanya saat sesi Bar Replay aktif; panel Trading live tidak boleh dibuka dengan blok ini.
  statsRoot.classList.toggle('hidden',!session);if(!session){statsRoot.innerHTML='';return}const st=replayStats(acc);
  const pf=st.profitFactor===Infinity?'∞':st.total?st.profitFactor.toFixed(2):'–';
  const rows=acc.history.slice(-50).reverse().map(h=>'<tr><td>'+esc(String(h.symbol).split(':').pop())+'</td><td class="'+(h.side==='buy'?'up':'down')+'">'+(h.side==='buy'?'BUY':'SELL')+'</td><td>'+h.lots+'</td><td>'+esc(fpFor(h.entry))+'</td><td>'+esc(fpFor(h.exit))+'</td><td>'+({tp:'TP',sl:'SL',manual:'Manual',exit:'Keluar',reselect:'Pilih ulang'}[h.reason]||esc(h.reason))+'</td><td class="'+(h.pnl>=0?'up':'down')+'">'+signed(h.pnl)+(h.approx?'*':'')+'</td><td>'+esc(fmtTime(h.closedAt))+'</td></tr>').join('');
  statsRoot.innerHTML='<div class="replay-stats-head"><b>Bar Replay · Riwayat & Statistik</b><span class="trade-note">Akun simulasi replay terpisah dari paper trade live.</span><div class="grow"></div>'+
   '<label>Spread <input type="number" id="replaySpread" min="0" step="any" value="'+(acc.spread||0)+'" title="Spread dalam satuan harga (default 0: data replay tidak punya bid/ask)"></label>'+
   '<label>Saldo awal <input type="number" id="replayInitial" min="100" step="100" value="'+acc.initial+'"></label><button type="button" class="mini-btn" id="replayReset">Reset akun</button></div>'+
   '<div class="results-grid replay-grid">'+[['Total Trade',st.total],['Win Rate',st.total?st.winRate.toFixed(1)+'%':'–'],['Net PnL',signed(st.net)],['Balance',money(st.balance)],['Max Drawdown',st.total?money(st.maxDrawdown)+' ('+st.maxDrawdownPct.toFixed(1)+'%)':'–'],['Profit Factor',pf]].map(([k,v])=>'<div class="result-stat"><span>'+k+'</span><b>'+v+'</b></div>').join('')+'</div>'+
   (rows?'<div class="replay-history-wrap"><table class="replay-history"><thead><tr><th>Simbol</th><th>Arah</th><th>Lot</th><th>Entry</th><th>Exit</th><th>Alasan</th><th>PnL</th><th>Tutup</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<div class="placeholder replay-empty">Belum ada trade replay. Mulai Bar Replay, centang "Tampilkan tombol trading", lalu BUY/SELL.</div>')+
   (st.approx?'<small class="replay-approx">* PnL dikonversi ke USD dengan kurs perkiraan (quote bukan USD).</small>':'');
 }
 const fpFor=v=>fp(v);
 statsRoot.addEventListener('change',e=>{
  if(e.target.id==='replaySpread'){const v=Number(e.target.value);acc.spread=v>=0&&Number.isFinite(v)?v:0;save();renderAll()}
  if(e.target.id==='replayInitial'){const v=Number(e.target.value);if(v>=100&&Number.isFinite(v)){if(!acc.history.length&&!acc.positions.length){acc.initial=v;acc.balance=v;save();renderAll()}else toast('Saldo awal berlaku setelah Reset akun','',3000)}}
 });
 statsRoot.addEventListener('click',e=>{if(e.target.id!=='replayReset')return;if(!confirm('Reset akun replay? Riwayat, posisi dan order replay dihapus.'))return;const v=Number(statsRoot.querySelector('#replayInitial')?.value);resetReplayAccount(acc,v>=100?v:REPLAY_DEFAULT_BALANCE);save();renderAll();toast('Akun replay direset','success')});
 function renderAll(){renderPanel();renderLines();renderStats()}

 // ---------- toolbar wiring ----------
 bar.querySelector('#replayReselect').addEventListener('click',startSelect);
 bar.querySelector('#replayPlay').addEventListener('click',play);
 bar.querySelector('#replayForward').addEventListener('click',()=>{pause();step()});
 speedSel.addEventListener('change',()=>{ui.speed=normalizeSpeed(speedSel.value);save();if(timer){pause();play()}});
 stepSel.addEventListener('change',()=>{ui.stepInterval=normalizeStepInterval(stepSel.value,'1m');ui.stepChosen=true;save();updateBar()});
 bar.querySelector('#replayJump').addEventListener('click',jumpToLive);
 bar.querySelector('#replayGear').addEventListener('click',toggleMenu);
 bar.querySelector('#replayTradeToggle').addEventListener('click',()=>{ui.showTrading=!ui.showTrading;save();syncPanel()});
 bar.querySelector('#replayExit').addEventListener('click',exit);
 addEventListener('resize',()=>{if(!panel.classList.contains('hidden'))positionPanel();if(!menu.classList.contains('hidden'))placeMenu()});
 renderStats();

 return {account:()=>acc,toggleMenu,openMenu,closeMenu,active,until,beforeLoad,afterLoad,exit,step,play,pause,render:()=>{if(session&&!drag)renderLines()},
  // test / QA hooks
  debug:()=>({active:!!session,cursor:session?.cursor??null,tf:session?.tf??null,bars:state.candles.length,last:state.candles.at(-1)||null,playing:!!timer,selecting:!!selecting,account:JSON.parse(JSON.stringify(acc)),stats:replayStats(acc),revealed:session?revealCount(session.full[state.tf]||[],state.tf,session.cursor):0}),
  startAt:(cursor)=>begin(cursor)};
}
