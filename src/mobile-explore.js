// Mobile Jelajahi (Explore) page: market overview with category tabs (original Tradingwise UI).
// Data: Biquote + Binance quotes/sparklines (/api/market/board), Binance hotlists, public RSS
// headlines (/api/market/news) and an economic calendar (/api/calendar: Biquote + Forex Factory).
// A section whose source is not connected shows "Belum tersedia"; nothing is ever filled in.
import {EXPLORE_TABS,SECTIONS,STOCK_MARKETS,UNAVAILABLE,sectionsFor,setItems,itemMeta,formatPrice,formatChange,changeClass,formatNewsMeta,formatCalendarWhen,rankMovers,orderBySet,sparkGeometry,sectionState,outcomeFromError,upcomingEvents,hueFor} from './explore-model.js';
import {fetchBoard,fetchHotlists,fetchNews,fetchCalendar} from './market.js';
import {normalizeCalendarMobileFilters,filterCalendarMobile,compactCalendarCard,CAL_TIME_RANGES,CAL_CURRENCIES} from './calendar-mobile-model.js';
import {filterNewsItems,NEWS_READER_CATEGORIES} from './news-reader-model.js';

const $=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const TTL=60000;

export function mountExplore({onOpenSymbol,onBroker,onAllSymbols,isActive=()=>true,onOpenNews=null,getWatchlistCodes=()=>[]}){ 
 const ui={tab:'overview',movers:{},ideas:'foryou',market:'us',view:'home',calFilters:normalizeCalendarMobileFilters({}),newsCategory:'all',newsQuery:''};
 const cache=new Map();
 let seq=0;

 // ---------- feeds (deduplicated + cached for TTL) ----------
 function feed(key,load){
  const hit=cache.get(key);if(hit&&(hit.pending||Date.now()-hit.at<TTL))return hit.pending||Promise.resolve(hit.outcome);
  const pending=load().then(o=>({status:'ok',...o}),e=>outcomeFromError(e)).then(outcome=>{cache.set(key,{at:Date.now(),outcome});return outcome});
  cache.set(key,{pending,at:0});return pending;
 }
 const peek=key=>{const hit=cache.get(key);return hit&&!hit.pending?hit.outcome:null};
 const boardKey=(set,spark)=>'board:'+set+':'+(spark?1:0);
 const loadBoard=(set,spark=true)=>feed(boardKey(set,spark),async()=>{const ids=setItems(set).map(x=>x.id);const data=await fetchBoard(ids,{spark});return {items:orderBySet(data.items,set),missing:data.missing||[],errors:data.errors||[]}});
 const loadSpark=ids=>feed('spark:'+ids.join(','),async()=>{const data=await fetchBoard(ids,{spark:true});return {items:data.items||[]}});
 const loadHot=()=>feed('hot',async()=>{const data=await fetchHotlists({quote:'USDT',limit:20});return {items:[...(data.gainers||[]),...(data.losers||[])],data}});
 const loadNews=()=>feed('news',async()=>{const refresh=newsRefresh;newsRefresh=false;const data=await fetchNews({limit:30,refresh});return {items:data.items||[],data}});
 let calRefresh=false;
 let newsRefresh=false;
 const loadCalendar=()=>feed('calendar',async()=>{const refresh=calRefresh;calRefresh=false;const data=await fetchCalendar({refresh});return {items:data.items||[],data}});

 // ---------- small renderers ----------
 const icon=(id,name)=>{const s=(itemMeta(id)?.name||name||id.split(':').at(-1)||'?').replace(/[^A-Za-z0-9]/g,'');return '<span class="ec-icon" style="--h:'+hueFor(id)+'" aria-hidden="true">'+esc((s[0]||'•').toUpperCase())+'</span>'};
 const changeNote=q=>q.provider==='BINANCE'?'24 jam':['closed','halted'].includes(q.marketState)?'tutup':'hari ini';
 function spark(points,cls){
  const g=sparkGeometry(points,100,34);if(!g)return '<span class="ec-spark ec-spark-none" aria-hidden="true"></span>';
  return '<svg class="ec-spark '+cls+'" viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true"><path class="ec-area" d="'+g.area+'" fill="url(#explore-grad-'+(cls==='up'?'up':'down')+')"/><path class="ec-line" d="'+g.line+'" vector-effect="non-scaling-stroke"/><circle class="ec-dot" cx="'+g.end.x+'" cy="'+g.end.y+'" r="2.4" vector-effect="non-scaling-stroke"/></svg>';
 }
 function card(q){
  const meta=itemMeta(q.id),name=meta?.name||q.name||q.base||q.id.split(':').at(-1),unit=meta?.unit||q.unit||q.quote||'',cls=changeClass(q.change),closed=['closed','halted'].includes(q.marketState),price=formatPrice(q.price??q.last,q.id);
  return '<button type="button" class="explore-card" data-explore-symbol="'+esc(q.id)+'" title="'+esc(name)+'"><span class="ec-head">'+icon(q.id,name)+'<span class="ec-name">'+esc(name)+'</span></span><span class="ec-price" title="'+esc(unit)+'">'+price+(unit&&price.length+unit.length<=11?' <small>'+esc(unit)+'</small>':'')+'</span><span class="ec-change '+cls+'">'+formatChange(q.change)+' <small'+(closed?' title="Pasar tutup: perubahan sesi terakhir"':'')+'>'+changeNote(q)+'</small></span>'+spark(q.spark,cls==='down'?'down':'up')+'</button>';
 }
 function row(q){
  const meta=itemMeta(q.id),name=meta?.name||q.name||q.base||q.id.split(':').at(-1),unit=meta?.unit||q.quote||'',cls=changeClass(q.change),closed=['closed','halted'].includes(q.marketState);
  return '<button type="button" class="explore-row" data-explore-symbol="'+esc(q.id)+'">'+icon(q.id,name)+'<span class="er-name"><strong>'+esc(name)+'</strong><small>'+esc(q.id.split(':')[1])+' · '+esc(q.provider==='BINANCE'?'Binance':'Biquote')+(closed?' · Tutup':'')+'</small></span><span class="er-price"><strong>'+formatPrice(q.price??q.last,q.id)+(unit?' <small>'+esc(unit)+'</small>':'')+'</strong><small class="'+cls+'">'+formatChange(q.change)+'</small></span></button>';
 }
 const unavailable=(note=UNAVAILABLE)=>'<div class="explore-empty" data-explore-state="unavailable"><strong>Belum tersedia</strong><small>'+esc(note.replace(/^Belum tersedia — /,''))+'</small></div>';
 const errorBox=(id,msg)=>'<div class="explore-empty error" data-explore-state="error"><strong>Gagal memuat</strong><small>'+esc(String(msg||'').slice(0,120))+'</small><button type="button" data-explore-retry="'+esc(id)+'">Coba lagi</button></div>';
 const emptyBox=text=>'<div class="explore-empty" data-explore-state="empty"><small>'+esc(text)+'</small></div>';
 const skeleton=kind=>kind==='cards'||kind==='movers'?'<div class="explore-cards skeleton" data-explore-state="loading">'+'<span class="explore-card sk"></span>'.repeat(6)+'</div>':'<div class="explore-skel-rows" data-explore-state="loading">'+'<span></span>'.repeat(3)+'</div>';
 const head=(s,more)=>s.title?'<h2 class="explore-h2">'+(more?'<button type="button" data-explore-open-view="'+esc(more)+'">'+esc(s.title)+'<svg aria-hidden="true"><use href="#i-chevron"/></svg></button>':esc(s.title))+'</h2>':'';
 const toggle=(sid,value,opts)=>'<div class="explore-toggle" role="group">'+opts.map(([v,l])=>'<button type="button" data-explore-toggle="'+esc(sid)+'" data-value="'+esc(v)+'" aria-pressed="'+(v===value)+'">'+esc(l)+'</button>').join('')+'</div>';

 // ---------- section bodies ----------
 function body(s){
  const market=STOCK_MARKETS.find(m=>m.id===ui.market)||STOCK_MARKETS[0];
  if(s.market&&!market.available)return unavailable(market.note);
  if(s.kind==='ideas')return toggle(s.id,ui.ideas,[['foryou','Untuk anda'],['editor','Pilihan editor']])+'<div class="explore-empty" data-explore-state="unavailable"><strong>Tidak terdapat Ide</strong><small>'+esc(UNAVAILABLE)+'</small></div>';
  if(s.kind==='unavailable')return unavailable();
  if(s.kind==='broker')return '<button type="button" class="explore-broker" data-explore-open-view="broker"><span class="eb-logo" aria-hidden="true">cT</span><span class="eb-text"><strong>cTrader</strong><small>Hubungkan akun broker · data akun baca saja, order nyata belum didukung</small></span><svg aria-hidden="true"><use href="#i-chevron"/></svg></button>';
  if(s.kind==='news'){const o=peek('news'),st=sectionState(s,o);if(st!=='ok')return stateBox(s,st,o);const list=ui.view==='news'?filterNewsItems(o.items,{category:ui.newsCategory,q:ui.newsQuery,watchlistCodes:getWatchlistCodes()}):o.items.slice(0,s.limit);if(ui.view==='news'&&!list.length)return emptyBox(ui.newsQuery||ui.newsCategory!=='all'?'Tidak ada berita yang cocok dengan filter.':'Belum ada berita.');return '<div class="explore-news">'+list.map(n=>{const idx=o.items.indexOf(n);return '<button type="button" class="explore-news-item" data-explore-news-idx="'+idx+'"><small>'+esc(formatNewsMeta(n.published,n.source,{category:n.category}))+'</small><strong>'+esc(n.title)+'</strong></button>'}).join('')+'</div>'}
  if(s.kind==='calendar'){const o=peek('calendar'),st=sectionState(s,o);if(st!=='ok')return stateBox(s,st,o);const list=ui.view==='calendar'?filterCalendarMobile(o.items,ui.calFilters):(s.limit>10?o.items:upcomingEvents(o.items,{limit:s.limit}));if(ui.view==='calendar'&&!list.length)return emptyBox('Tidak ada event yang cocok dengan filter.');return '<div class="explore-cal">'+list.map(calRow).join('')+'</div>'}
  if(s.kind==='movers'){
   const kind=ui.movers[s.id]||'gainers',tg=toggle(s.id,kind,[['gainers','Pelaba'],['losers','Perugi']]);
   const base=s.source==='hotlists'?peek('hot'):peek(boardKey(s.set,false)),st=sectionState(s,base);if(st!=='ok')return tg+stateBox(s,st,base);
   const list=s.source==='hotlists'?(kind==='losers'?base.data.losers:base.data.gainers).slice(0,s.limit).map(x=>({...x,price:x.last,provider:'BINANCE',name:x.base,unit:x.quote})):rankMovers(base.items,kind,s.limit);
   if(!list.length)return tg+emptyBox(kind==='losers'?'Tidak ada yang turun saat ini.':'Tidak ada yang naik saat ini.');
   const sp=peek('spark:'+list.map(x=>x.id).join(','));const sparks=new Map((sp?.items||[]).map(x=>[x.id,x.spark]));
   return tg+'<div class="explore-cards">'+list.map(x=>card({...x,spark:sparks.get(x.id)||x.spark})).join('')+'</div>';
  }
  if(s.source==='hotlists'){const o=peek('hot'),st=sectionState(s,o);if(st!=='ok')return stateBox(s,st,o);return '<div class="explore-rows">'+(o.data[s.list]||[]).slice(0,s.limit).map(x=>row({...x,price:x.last,provider:'BINANCE',name:x.base})).join('')+'</div>'}
  const o=peek(boardKey(s.set,true)),st=sectionState(s,o);if(st!=='ok')return stateBox(s,st,o);
  return s.kind==='cards'?'<div class="explore-cards'+(o.items.length<=3?' one-row':'')+'">'+o.items.map(card).join('')+'</div>':'<div class="explore-rows">'+o.items.map(row).join('')+'</div>';
 }
 function stateBox(s,st,o){return st==='loading'?skeleton(s.kind):st==='unavailable'?unavailable():st==='error'?errorBox(s.id,o?.error):emptyBox('Tidak ada data saat ini.')}
 function calRow(e){
  const c=compactCalendarCard(e),badge=c.badge;
  return '<div class="explore-cal-row impact-'+esc(String(e.impact).toLowerCase())+'"><div class="ecal-row1"><span class="ecal-time">'+esc(c.time)+'</span><span class="ecal-strip" aria-hidden="true"></span><span class="ecal-cc">'+esc(c.currency)+'</span><span class="ecal-badge ecal-badge-'+badge.kind+'">'+esc(badge.label)+'</span></div><strong class="ecal-title">'+esc(c.title)+'</strong><div class="ecal-vals"><span>Akt: <b>'+esc(c.actual)+'</b></span><span>Prak: <b>'+esc(c.forecast)+'</b></span><span>Sblm: <b>'+esc(c.previous)+'</b></span></div></div>';
 }
 function section(s){
  return '<section class="explore-section" id="explore-sec-'+esc(s.id)+'" data-explore-section="'+esc(s.id)+'">'+head(s,s.more)+'<div class="explore-sec-body">'+body(s)+'</div></section>';
 }
 function paintSection(id){const el=$('explore-sec-'+id),s=SECTIONS[id];if(el&&s)el.querySelector('.explore-sec-body').innerHTML=body(s)}

 // ---------- loading per section ----------
 async function loadSection(s,my){
  if(s.market&&!(STOCK_MARKETS.find(m=>m.id===ui.market)||{}).available)return;
  let p=null;
  if(s.kind==='news')p=loadNews();else if(s.kind==='calendar')p=loadCalendar();
  else if(s.source==='hotlists')p=loadHot();
  else if(s.kind==='movers')p=loadBoard(s.set,false);
  else if(s.source==='board')p=loadBoard(s.set,true);
  if(!p)return;
  await p;if(my!==seq)return;paintSection(s.id);
  if(s.kind==='movers')await loadMoverSparks(s,my);
 }
 async function loadMoverSparks(s,my){
  const kind=ui.movers[s.id]||'gainers',base=s.source==='hotlists'?peek('hot'):peek(boardKey(s.set,false));if(!base||base.status!=='ok')return;
  const list=s.source==='hotlists'?(kind==='losers'?base.data.losers:base.data.gainers).slice(0,s.limit):rankMovers(base.items,kind,s.limit);
  if(!list.length)return;await loadSpark(list.map(x=>x.id));if(my===seq)paintSection(s.id);
 }

 // ---------- views ----------
 function renderTabs(){$('exploreTabs').innerHTML=EXPLORE_TABS.map(t=>'<button type="button" role="tab" data-explore-tab="'+t.id+'" aria-selected="'+(t.id===ui.tab)+'">'+esc(t.label)+'</button>'+(t.id==='stocks'&&ui.tab==='stocks'?'<select id="exploreStockMarket" class="explore-market" aria-label="Pasar saham">'+STOCK_MARKETS.map(m=>'<option value="'+m.id+'"'+(m.id===ui.market?' selected':'')+'>'+esc(m.label)+'</option>').join('')+'</select>':'')).join('')}
 function renderBody(){
  const my=++seq,list=sectionsFor(ui.tab);
  $('exploreBody').innerHTML='<svg class="explore-defs" aria-hidden="true" width="0" height="0"><defs><linearGradient id="explore-grad-up" x1="0" y1="0" x2="0" y2="1"><stop offset="0"/><stop offset="1"/></linearGradient><linearGradient id="explore-grad-down" x1="0" y1="0" x2="0" y2="1"><stop offset="0"/><stop offset="1"/></linearGradient></defs></svg>'+(ui.tab==='stocks'?'<p class="explore-note">'+esc((STOCK_MARKETS.find(m=>m.id===ui.market)||{}).note||'')+'</p>':'')+list.map(section).join('');
  $('exploreFoot').innerHTML=footNote();
  for(const s of list)void loadSection(s,my);
 }
 function calFoot(){const d=peek('calendar')?.data,src=d?.source&&d.source!=='–'?d.source:'Biquote & Forex Factory';return 'Sumber: '+src+'. Waktu ditampilkan di zona waktu perangkat.'+(d?.stale?' Data dari cache terakhir; sumber sedang tidak merespons.':'')}
 function footNote(){return 'Data: Biquote, Binance Spot (publik)'+(sectionsFor(ui.tab).some(s=>s.kind==='news')?', berita RSS publik (FXStreet, investingLive, Cointelegraph, CoinDesk, MarketWatch, CNBC Indonesia, ANTARA)':'')+(sectionsFor(ui.tab).some(s=>s.kind==='calendar')?', kalender Biquote & Forex Factory':'')+'. Ketuk instrumen untuk membuka chart.'}
 function setTab(tab){if(!EXPLORE_TABS.some(t=>t.id===tab))return;ui.tab=tab;renderTabs();renderBody();$('exploreScroll').scrollTop=0;$('exploreTabs').querySelector('[aria-selected=true]')?.scrollIntoView?.({block:'nearest',inline:'nearest'})}
 // Tahap 5 — Sticky filter bar kalender mobile + tab kategori & pencarian berita.
 function calFilterBar(){
  const f=ui.calFilters;
  return '<div class="explore-cal-filter" role="group" aria-label="Filter kalender"><div class="explore-cal-ranges">'+CAL_TIME_RANGES.map(r=>'<button type="button" data-cal-range="'+r.id+'" aria-pressed="'+(f.range===r.id)+'">'+esc(r.label)+'</button>').join('')+'</div><div class="explore-cal-pills"><button type="button" data-cal-impact-toggle aria-pressed="'+(f.impact==='high-medium')+'">🔥 Tinggi &amp; Sedang</button>'+CAL_CURRENCIES.map(c=>'<button type="button" data-cal-currency="'+c+'" aria-pressed="'+(f.currency===c)+'">'+(c==='all'?'Semua':esc(c))+'</button>').join('')+'</div></div>';
 }
 function newsFilterBar(){
  return '<div class="explore-news-filter" role="group" aria-label="Filter berita"><div class="explore-news-cats">'+NEWS_READER_CATEGORIES.map(c=>'<button type="button" data-news-cat="'+c.id+'" aria-pressed="'+(ui.newsCategory===c.id)+'">'+esc(c.label)+'</button>').join('')+'</div><input type="search" id="exploreNewsSearch" placeholder="Cari berita…" value="'+esc(ui.newsQuery)+'" aria-label="Cari berita"></div>';
 }
 // Sub-views (Berita, Kalender, Semua simbol) get one history entry so Android back returns to the overview.
 let inHistory=false,popPending=false;
 function pushSub(){if(inHistory||window.twHistoryPending?.())return;try{history.pushState({...(history.state||{}),twSheet:false,twExplore:true},'');inHistory=true}catch{}}
 function dropSub(){if(!inHistory)return;inHistory=false;try{if(history.state?.twExplore){popPending=true;history.back()}}catch{popPending=false}}
 window.addEventListener('popstate',()=>{if(popPending){popPending=false;return}if(!inHistory||history.state?.twExplore)return;inHistory=false;if(ui.view!=='home'){show('home',false);if(isActive())renderBody()}});
 function show(view,track=true){
  if(track){if(view==='home')dropSub();else pushSub()}
  ui.view=view;$('exploreHome').classList.toggle('hidden',view!=='home');$('exploreSub').classList.toggle('hidden',!['news','calendar'].includes(view));$('exploreAll').classList.toggle('hidden',view!=='all');
  if(view==='news'||view==='calendar'){
   $('exploreSubTitle').textContent=view==='news'?'Berita':'Kalender Ekonomi';
   const s=view==='news'?{...SECTIONS.news,id:'subNews',limit:30,title:''}:{...SECTIONS.calendarFull,id:'subCal',title:''};
   const paint=()=>{$('exploreSubBody').innerHTML=(view==='news'?newsFilterBar():view==='calendar'?calFilterBar():'')+'<section class="explore-section" data-explore-section="'+s.id+'"><div class="explore-sec-body" id="exploreSubSecBody">'+body(s)+'</div></section><p class="explore-foot">'+(view==='news'?'Judul dan tautan dari RSS publik FXStreet, investingLive, Cointelegraph, CoinDesk, MarketWatch, CNBC Indonesia dan ANTARA. Ketuk berita untuk membaca di dalam aplikasi.':calFoot())+'</p>'};
   const repaintSec=()=>{const el=$('exploreSubSecBody');if(el)el.innerHTML=body(s)};
   paint();const my=seq;(view==='news'?loadNews():loadCalendar()).then(()=>{if(ui.view===view&&my===seq)paint()});
  }
 }
 function open(){if(ui.view==='all'){onAllSymbols?.(true);return}if(!$('exploreTabs').children.length)renderTabs();if(!['news','calendar'].includes(ui.view))show('home');renderBody()}
 function back(){if(ui.view==='home')return false;show('home');return true}
 function leave(){dropSub();if(ui.view!=='home')show('home',false)}

 // ---------- events ----------
 const page=$('mobileExplorePage');
 page.addEventListener('click',e=>{
  const sym=e.target.closest('[data-explore-symbol]');if(sym){onOpenSymbol(sym.dataset.exploreSymbol);return}
  const tab=e.target.closest('[data-explore-tab]');if(tab){setTab(tab.dataset.exploreTab);return}
  const v=e.target.closest('[data-explore-open-view]');if(v){const id=v.dataset.exploreOpenView;if(id==='broker')onBroker();else show(id);return}
  const t=e.target.closest('[data-explore-toggle]');if(t){const sid=t.dataset.exploreToggle,s=SECTIONS[sid];if(s?.kind==='ideas')ui.ideas=t.dataset.value;else{ui.movers[sid]=t.dataset.value;void loadMoverSparks(s,seq)}paintSection(sid);return}
  const newsBtn=e.target.closest('[data-explore-news-idx]');if(newsBtn){const o=peek('news');if(o?.items?.length&&onOpenNews)onOpenNews(o.items,Number(newsBtn.dataset.exploreNewsIdx));return}
  const cr=e.target.closest('[data-cal-range]');if(cr){ui.calFilters={...ui.calFilters,range:cr.dataset.calRange};show('calendar');return}
  const ci=e.target.closest('[data-cal-impact-toggle]');if(ci){ui.calFilters={...ui.calFilters,impact:ui.calFilters.impact==='high-medium'?'all':'high-medium'};show('calendar');return}
  const cc=e.target.closest('[data-cal-currency]');if(cc){ui.calFilters={...ui.calFilters,currency:cc.dataset.calCurrency};show('calendar');return}
  const nc=e.target.closest('[data-news-cat]');if(nc){ui.newsCategory=nc.dataset.newsCat;show('news');return}
  const r=e.target.closest('[data-explore-retry]');if(r){const s=SECTIONS[r.dataset.exploreRetry]||null;for(const k of [...cache.keys()])if(cache.get(k)?.outcome?.status==='error'){if(k==='calendar')calRefresh=true;if(k==='news')newsRefresh=true;cache.delete(k)}if(s){paintSection(s.id);void loadSection(s,seq)}else renderBody();return}
 });
 page.addEventListener('change',e=>{if(e.target.id==='exploreStockMarket'){ui.market=e.target.value;renderBody()}});
 page.addEventListener('input',e=>{if(e.target.id==='exploreNewsSearch'){ui.newsQuery=e.target.value;const el=$('exploreSubSecBody');if(el&&ui.view==='news')el.innerHTML=body({...SECTIONS.news,id:'subNews',limit:30,title:''})}});
 $('exploreSearchBtn').onclick=()=>{show('all');onAllSymbols?.(true)};
 $('exploreAllBack').onclick=()=>{show('home');renderBody()};
 $('exploreSubBack').onclick=()=>{show('home')};
 return {open,back,leave,setTab,show,state:()=>({...ui})};
}
