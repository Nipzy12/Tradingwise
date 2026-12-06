// Multi-chart layout (1–8 panels). Panel 0 is the existing main chart with every feature (indicators, SMC,
// drawings, badges, Copilot, Script Editor, history pager). Panels 1..7 are lighter charts: own symbol / interval,
// own market feed (Binance / Deriv / Biquote via startMarketFeed) and history pager, candles + volume, the active chart type.
import {ChartEngine} from './chart.js';
import {getCandles,subscribeMarket,tickToCandle} from './market.js';
import {tfSeconds,shortLabel,isSyntheticTf,tfKind} from './timeframes.js';
import {startMarketFeed,fetchOlderCandles,mergeOlderCandles,canPageHistory,historyAlign,MAX_HISTORY_BARS} from './market-data-service.js';
import {createHistoryPager} from './history-pager.js';
import {indicatorLines} from './indicators.js';
import {isTimeBased,effectiveChartType} from './chart-types.js';
import {CHART_LAYOUTS,LAYOUT_GROUPS,SYNC_KEYS,MAX_PANELS,layoutById,layoutPreviewRects,normalizeLayoutSync,syncedRange,barAtTime} from './chart-layouts.js';
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const short=id=>String(id||'').split(':').pop();
function previewSvg(layout){return '<svg class="layout-preview" viewBox="-1 -1 20 20" width="18" height="18" aria-hidden="true">'+layoutPreviewRects(layout).map(r=>'<rect x="'+r.x+'" y="'+r.y+'" width="'+r.w+'" height="'+r.h+'" rx="1"/>').join('')+'</svg>'}

export function mountMultiChart({stage,chart,getMain,marketInfo,getPrefs,savePref,dataMode=()=>'auto',isMobile=()=>false,toast=()=>{},button,onSidebarToggle}){
 const grid=document.createElement('div');grid.id='chartGrid';grid.className='chart-grid';
 stage.parentNode.insertBefore(grid,stage);
 const mainCell=document.createElement('div');mainCell.className='chart-cell';mainCell.dataset.panel='0';mainCell.style.gridArea='p0';mainCell.appendChild(stage);grid.appendChild(mainCell);
 const panels=[];let layout=layoutById('1'),active=0,sync=normalizeLayoutSync(getPrefs().layoutSync),guard=false,rangeRaf=0,rangeSrc=null;
 const mainPanel={index:0,cell:mainCell,chart,get symbol(){return getMain().symbol},get tf(){return getMain().tf},get candles(){return getMain().candles},main:true};
 const all=()=>[mainPanel,...panels];
 const lw=p=>p.chart.engine?.chart;
 const series=p=>p.chart.engine?.main;
 const period=p=>tfSeconds(p.tf)||60;
 // Tick / range panels sit on synthetic times: never time-synced with other panels.
 const timeSyncable=()=>isTimeBased(getMain().type)&&!all().some(p=>isSyntheticTf(p.tf));

 // ---- extra panel lifecycle ----
 function createPanel(index,symbol,tf){
  const cell=document.createElement('div');cell.className='chart-cell';cell.dataset.panel=String(index);cell.style.gridArea='p'+index;
  const st=document.createElement('div');st.className='chart-panel-stage';const host=document.createElement('div');host.className='chart-panel-host';const canvas=document.createElement('canvas');canvas.style.display='none';
  const label=document.createElement('div');label.className='chart-panel-label';
  st.append(host,canvas,label);cell.appendChild(st);grid.appendChild(cell);
  const p={index,cell,stage:st,host,label,symbol,tf,candles:[],feed:null,req:0,status:'',lastVol:0};
  p.chart=new ChartEngine(st,{host,canvas,getSymbol:()=>p.symbol,tfSeconds:()=>period(p),onMove:()=>{}});
  const m=getMain();p.chart.setTheme(m.theme);p.chart.setPreferences(chart.preferences);p.chart.setTimeAxis({synthetic:isSyntheticTf(tf),seconds:tfKind(tf)==='second'});p.chart.setType(effectiveChartType(m.type,isSyntheticTf(tf)));
  p.pager=createHistoryPager({getCandles:()=>p.candles,getRange:()=>p.chart.visibleLogicalRange(),isPaused:()=>!p.candles.length,maxBars:MAX_HISTORY_BARS,
   loadPage:({provider,id,tf,info,oldest,signal})=>fetchOlderCandles({provider,id,tf,info,oldest,signal}),
   apply:(older,ctx)=>{if(ctx.id!==p.symbol||ctx.tf!==p.tf)return undefined;const {merged,added}=mergeOlderCandles(older,p.candles,{align:historyAlign(ctx.provider,ctx.tf)});if(added<=0&&merged===p.candles)return 0;const shift=merged.length-p.candles.length;p.candles=merged;p.chart.prependCandles(merged,shift);volume(p,true);return Math.max(0,shift)}});
  p.chart.engine.onVisible=range=>{p.pager.onRange(range??p.chart.visibleLogicalRange());onRange(p)};
  hookCrosshair(p);
  load(p);
  return p;
 }
 function volume(p,force=false){if(!force&&Date.now()-p.lastVol<1000)return;p.lastVol=Date.now();try{p.chart.setLines(indicatorLines(p.candles,['volume'],[]))}catch{}}
 function setLabel(p){p.label.innerHTML='<b>'+esc(short(p.symbol))+'</b> · '+esc(shortLabel(p.tf))+(p.status?' <span>'+esc(p.status)+'</span>':'')}
 async function load(p){
  try{p.feed?.stop()}catch{}p.feed=null;p.pager.reset(null);const req=++p.req;p.chart.setTimeAxis({synthetic:isSyntheticTf(p.tf),seconds:tfKind(p.tf)==='second'});p.chart.setType(effectiveChartType(getMain().type,isSyntheticTf(p.tf)));p.status='memuat…';p.candles=[];setLabel(p);
  try{
   const info=marketInfo(p.symbol);const feed=startMarketFeed({id:p.symbol,tf:p.tf,mode:dataMode(),info,gateway:{getCandles,subscribeMarket}});p.feed=feed;
   const result=await feed.ready;if(req!==p.req)return;
   p.candles=result.candles;p.status=result.provider||'';setLabel(p);
   p.chart.setCandles(p.candles,{fit:true});volume(p,true);
   p.pager.reset({id:p.symbol,tf:p.tf,info,provider:result.provider,pageable:canPageHistory(result.provider,p.tf)});
   const update=bar=>{if(req!==p.req)return;const last=p.candles.at(-1);if(last&&bar.time<last.time)return;const fresh=!last||bar.time>last.time;
    if(fresh){p.candles.push(bar);if(p.candles.length>MAX_HISTORY_BARS)p.candles.shift();p.chart.setCandles(p.candles,{fit:false});volume(p,true)}
    else{p.candles[p.candles.length-1]=bar;if(p.chart.canUpdateLast)p.chart.updateLast();else p.chart.setCandles(p.candles,{fit:false});volume(p)}};
   feed.listen({candle:update,status:status=>{if(req!==p.req)return;p.status=(result.provider||'')+(status==='live'?' • LIVE':status==='closed'?' • tutup':'');setLabel(p)},tick:tick=>{if(req!==p.req)return;const nb=tickToCandle(tick,p.candles.at(-1),p.tf);if(nb)update(nb)}});
  }catch(e){if(req!==p.req)return;p.status='gagal: '+(e?.message||'data tidak tersedia');setLabel(p)}
 }
 function destroyPanel(p){p.req++;try{p.feed?.stop()}catch{}p.feed=null;try{p.pager.reset(null)}catch{}try{p.chart.destroy()}catch{}p.cell.remove()}

 // ---- layout ----
 function applyLayout(id,{save=true}={}){
  const want=isMobile()?layoutById('1'):layoutById(id);
  if(save)savePref('chartLayout',layoutById(id).id);
  layout=want;grid.style.gridTemplateColumns=want.cols;grid.style.gridTemplateRows=want.rows;grid.style.gridTemplateAreas=want.areas.map(a=>'"'+a+'"').join(' ');
  grid.classList.toggle('multi',want.n>1);
  const need=Math.min(MAX_PANELS,want.n)-1,m=getMain();
  while(panels.length>need)destroyPanel(panels.pop());
  while(panels.length<need)panels.push(createPanel(panels.length+1,m.symbol,m.tf));
  if(active>=want.n)setActive(0);else setActive(active);
  requestAnimationFrame(()=>{for(const p of all())try{p.chart.resize()}catch{}});
  menu.render?.();
 }
 function setActive(i){active=i;for(const p of all())p.cell.classList.toggle('active',layout.n>1&&p.index===i)}
 grid.addEventListener('pointerdown',e=>{const cell=e.target.closest('.chart-cell');if(!cell||layout.n<2)return;const i=Number(cell.dataset.panel);if(i!==active){setActive(i);if(i>0){const p=panels[i-1];toast('Panel '+(i+1)+' aktif · '+short(p.symbol)+' · '+shortLabel(p.tf))}}},true);

 // Symbol / interval routing from the header, watchlist and search. Returns true when the main chart should not change.
 function route(kind,value){
  if(layout.n<2)return false;
  const synced=kind==='symbol'?sync.symbol:sync.interval;
  if(synced){for(const p of panels){if(kind==='symbol'){if(p.symbol!==value){p.symbol=value;load(p)}}else if(p.tf!==value){p.tf=value;load(p)}}return false}
  if(active===0)return false;
  const p=panels[active-1];if(!p)return false;
  if(kind==='symbol'){if(p.symbol===value)return true;p.symbol=value}else{if(p.tf===value)return true;p.tf=value}
  load(p);return true;
 }

 // ---- sync: crosshair by time, Waktu (right edge) / Rentang tanggal (both edges) ----
 function hookCrosshair(p){
  lw(p)?.subscribeCrosshairMove(param=>{
   if(guard||layout.n<2||!sync.crosshair)return;
   if(param?.sourceEvent===undefined&&param?.point!==undefined&&param?.time!==undefined)return; // our own setCrosshairPosition echo
   guard=true;
   try{for(const q of all()){if(q===p||!lw(q))continue;
    if(!param?.time||!timeSyncable()){lw(q).clearCrosshairPosition();continue}
    const bar=barAtTime(q.candles,param.time);if(bar&&series(q))lw(q).setCrosshairPosition(bar.close,bar.time,series(q));else lw(q).clearCrosshairPosition()}}
   finally{guard=false}
  });
 }
 hookCrosshair(mainPanel);
 function onRange(p){const cur=p.chart.visibleLogicalRange();if(p.syncedTo&&cur&&Math.abs(cur.from-p.syncedTo.from)<.05&&Math.abs(cur.to-p.syncedTo.to)<.05)return;p.syncedTo=null;if(guard||layout.n<2||(!sync.time&&!sync.range)||!timeSyncable())return;rangeSrc=p;if(!rangeRaf)rangeRaf=requestAnimationFrame(runRange)}
 function runRange(){
  rangeRaf=0;const p=rangeSrc;if(!p)return;const src=p.chart.visibleLogicalRange();if(!src)return;
  guard=true;
  try{for(const q of all()){if(q===p||!q.candles.length)continue;
   const r=syncedRange({src,srcTimes:p.candles.map(c=>c.time),srcPeriod:period(p),dstTimes:q.candles.map(c=>c.time),dstPeriod:period(q),dstRange:q.chart.visibleLogicalRange(),mode:sync.range?'range':'time'});
   if(r){q.syncedTo=r;lw(q)?.timeScale().setVisibleLogicalRange(r)}}}
  finally{guard=false}
 }
 const prevVisible=chart.engine.onVisible;
 Object.defineProperty(chart.engine,'onVisible',{configurable:true,get:()=>wrapped,set:fn=>{inner=fn}});
 let inner=prevVisible;const wrapped=range=>{inner?.(range);onRange(mainPanel)};

 // Theme, preferences and chart type follow the main chart.
 for(const name of ['setTheme','setPreferences','setType']){const orig=chart[name].bind(chart);chart[name]=(...a)=>{const r=orig(...a);for(const p of panels){try{if(name==='setType')p.chart.setType(effectiveChartType(getMain().type,isSyntheticTf(p.tf)));else p.chart[name](...a)}catch(e){console.warn('Panel '+name,e)}}return r}}

 // ---- dropdown on the header grid button ----
 const menu={};
 const el=document.createElement('div');el.id='layoutMenu';el.className='chart-type-menu layout-menu hidden';document.body.appendChild(el);
 let open=false;
 menu.render=()=>{if(!open)return;
  el.innerHTML='<div class="layout-section">TATA LETAK</div>'+LAYOUT_GROUPS.map(g=>'<div class="layout-row"><span class="layout-n">'+layoutById(g[0]).n+'</span>'+g.map(id=>{const l=layoutById(id);return '<button type="button" class="layout-opt'+(l.id===getPrefs().chartLayout?' active':'')+'" data-layout="'+l.id+'" title="'+esc(l.label||'1 chart')+'" aria-pressed="'+(l.id===getPrefs().chartLayout)+'">'+previewSvg(l)+'</button>'}).join('')+'</div>').join('')+
   '<hr><div class="layout-section">SINKRONISASI PADA LAYOUT</div>'+SYNC_KEYS.map(([k,label])=>'<label class="layout-sync"><span>'+label+'</span><input type="checkbox" role="switch" data-sync="'+k+'"'+(sync[k]?' checked':'')+'><i></i></label>').join('')+
   '<hr><button type="button" class="layout-sidebar" data-layout-sidebar>Ciutkan / buka sidebar kanan</button>'+
   (layout.n>1?'<p class="layout-note">Panel '+(active+1)+' aktif. Klik panel untuk memilihnya; simbol & interval mengikuti panel aktif.</p>':'');
 };
 const place=()=>{const r=button.getBoundingClientRect(),w=el.offsetWidth||260;el.style.left=Math.round(Math.max(6,Math.min(innerWidth-w-6,r.right-w)))+'px';el.style.top=Math.round(r.bottom+6)+'px'};
 const close=()=>{if(!open)return;open=false;el.classList.add('hidden');button?.setAttribute('aria-expanded','false')};
 const show=()=>{if(isMobile()){toast('Multi-chart hanya di desktop (layar lebih lebar dari 760px)');return}open=true;el.classList.remove('hidden');menu.render();place();button.setAttribute('aria-expanded','true')};
 if(button){button.setAttribute('aria-haspopup','menu');button.title='Tata letak multi-chart';button.onclick=e=>{e.preventDefault();e.stopPropagation();open?close():show()}}
 el.addEventListener('pointerdown',e=>e.stopPropagation());
 el.addEventListener('click',e=>{const b=e.target.closest('[data-layout]');if(b){applyLayout(b.dataset.layout);menu.render();return}if(e.target.closest('[data-layout-sidebar]')){close();onSidebarToggle?.()}});
 el.addEventListener('change',e=>{const k=e.target.dataset.sync;if(!k)return;sync={...sync,[k]:e.target.checked};savePref('layoutSync',sync);if(k==='crosshair'&&!sync.crosshair)for(const q of all())try{lw(q)?.clearCrosshairPosition()}catch{}if(k==='range'||k==='time')onRange(all()[active]||mainPanel)});
 document.addEventListener('pointerdown',e=>{if(open&&!button.contains(e.target))close()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
 // ≤760px forces one chart without overwriting the saved layout.
 const mq=window.matchMedia('(max-width:760px)');mq.addEventListener?.('change',()=>applyLayout(getPrefs().chartLayout,{save:false}));
 applyLayout(getPrefs().chartLayout,{save:false});
 return {route,applyLayout,get layout(){return layout.id},get panels(){return panels},get active(){return active},setActive,close,
  sockets:()=>panels.filter(p=>p.feed).length};
}
