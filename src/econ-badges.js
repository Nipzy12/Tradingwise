// Economic news badges above the time axis + "Peristiwa ekonomi" popover. Data: existing /api/calendar via fetchCalendar.
import {fetchCalendar} from './market.js';
import {impactTier,impactLabel,actualTone,actualText,valueText} from './calendar-panel-model.js';
import {formatCalendarWhen} from './explore-model.js';
import {symbolCurrencies,badgeEvents,bucketEvents} from './econ-badges-model.js';
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const CACHE_MS=300000;let cache={at:0,data:null,pending:null};
async function calendarItems(){
 if(cache.data&&Date.now()-cache.at<CACHE_MS)return cache.data;
 if(!cache.pending)cache.pending=fetchCalendar().then(d=>{cache={at:Date.now(),data:Array.isArray(d?.items)?d.items:[],pending:null};return cache.data}).catch(()=>{cache.pending=null;return cache.data||[]});
 return cache.pending;
}
function eventHtml(e,nowSec){
 const tier=impactTier(e.impact),when=formatCalendarWhen(e.time),act=actualText(e,nowSec),tone=actualTone(e);
 const cls=act==='Segera'||act==='–'?'pending':tone==='better'?'better':tone==='worse'?'worse':'';
 return '<div class="econ-ev econ-'+tier+'"><div class="econ-ev-meta"><span>'+esc(e.tentative?'Tentatif':when.date+' · '+when.time)+'</span><span class="econ-cur">'+esc(String(e.currency||e.country||'').toUpperCase())+'</span><span class="econ-sig" title="Dampak '+esc(impactLabel(e.impact))+'"><i></i><i></i><i></i></span></div>'+
  '<div class="econ-ev-title">'+esc(e.title)+'</div><div class="econ-grid"><div><span>Aktual</span><b class="'+cls+'">'+esc(act)+'</b></div><div><span>Prakiraan</span><b>'+esc(valueText(e.forecast))+'</b></div><div><span>Sebelumnya</span><b>'+esc(valueText(e.previous))+'</b></div></div></div>';
}
export function mountEconBadges({stage,chart,getSymbol,getCandles,periodSec,openCalendar,getUntil=()=>null,futureOnly=()=>false}){
 const layer=document.createElement('div');layer.className='econ-badges';layer.id='econBadges';stage.appendChild(layer);
 const pop=document.createElement('div');pop.className='econ-pop hidden';pop.id='econPopover';pop.setAttribute('role','dialog');pop.setAttribute('aria-label','Peristiwa ekonomi');stage.appendChild(pop);
 let items=[],buckets=[],key='',raf=0,openIdx=null;
 const lw=()=>chart.engine?.chart;
 function rebucket(){
  // Chart Settings → Peristiwa → "Perlihatkan hanya peristiwa di masa mendatang" (re-checked each minute).
  // Bar Replay: getUntil() = replay cursor; nothing at/after the cursor is revealed, and "now" becomes the cursor.
  const until=getUntil(),future=Boolean(futureOnly()),minute=Math.floor((until?until*1000:Date.now())/60000);
  const cs=getCandles(),k=getSymbol()+'|'+periodSec()+'|'+cs.length+'|'+(cs[0]?.time||0)+'|'+(cs.at(-1)?.time||0)+'|'+items.length+'|'+(until||'')+'|'+(future?'f'+minute:'');
  if(k===key)return;if(key&&k.split('|')[0]!==key.split('|')[0])hide();key=k;
  let list=until?items.filter(e=>e.time<until):items;if(future&&!until)list=list.filter(e=>Number(e.time)>=minute*60);
  buckets=bucketEvents(badgeEvents(list,symbolCurrencies(getSymbol())),cs,periodSec());
 }
 function place(){
  raf=0;const c=lw();if(!c||!chart.timeBased){layer.innerHTML='';hide();return}
  rebucket();
  const ts=c.timeScale(),axis=ts.height(),plotW=stage.clientWidth-(c.priceScale('right').width()||0);
  layer.style.bottom=(axis+4)+'px';
  const html=[];
  for(const b of buckets){const x=ts.logicalToCoordinate(b.index);if(x===null||x<8||x>plotW-8)continue;
   html.push('<button type="button" class="econ-badge econ-'+b.impact+(b.future?' econ-future':'')+'" data-econ="'+b.index+'" style="left:'+Math.round(x)+'px" title="'+b.events.length+' peristiwa ekonomi">'+b.events.length+'</button>')}
  layer.innerHTML=html.join('');
  if(openIdx!==null)positionPop();
 }
 const render=()=>{if(!raf)raf=requestAnimationFrame(place)};
 function hide(){openIdx=null;pop.classList.add('hidden')}
 function positionPop(){
  const btn=layer.querySelector('[data-econ="'+openIdx+'"]');if(!btn){pop.classList.add('hidden');return}
  pop.classList.remove('hidden');const sw=stage.clientWidth,w=Math.min(320,sw-16);pop.style.width=w+'px';
  const x=btn.offsetLeft;pop.style.left=Math.round(Math.max(8,Math.min(sw-w-8,x-w/2)))+'px';
  pop.style.bottom=(parseFloat(layer.style.bottom)+26)+'px';
 }
 function show(idx){
  const b=buckets.find(x=>x.index===idx);if(!b)return hide();openIdx=idx;const now=Date.now()/1000;
  pop.innerHTML='<div class="econ-pop-head"><b>Peristiwa ekonomi</b><button type="button" class="econ-x" aria-label="Tutup">×</button></div><div class="econ-pop-list">'+b.events.map(e=>eventHtml(e,now)).join('')+'</div><button type="button" class="econ-all">Lihat seluruh peristiwa ekonomi</button>';
  positionPop();
 }
 layer.addEventListener('pointerdown',e=>e.stopPropagation());pop.addEventListener('pointerdown',e=>e.stopPropagation());
 layer.addEventListener('click',e=>{const b=e.target.closest('[data-econ]');if(!b)return;const i=Number(b.dataset.econ);openIdx===i?hide():show(i)});
 pop.addEventListener('click',e=>{if(e.target.closest('.econ-x'))hide();else if(e.target.closest('.econ-all')){hide();openCalendar?.()}});
 document.addEventListener('pointerdown',e=>{if(openIdx!==null&&!pop.contains(e.target))hide()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')hide()});
 new ResizeObserver(render).observe(stage);
 async function refresh(){items=await calendarItems();key='';render()}
 refresh();setInterval(refresh,CACHE_MS);
 return {render,refresh,hide,get buckets(){return buckets},get items(){return items},invalidate(){key='';render()}};
}
