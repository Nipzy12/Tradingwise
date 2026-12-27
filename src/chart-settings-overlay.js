// Chart Settings overlays on the main chart stage: session breaks, event breaks, extended-hours background,
// countdown to bar close, "+" alert button on the price scale, latest-news flags + notifications, execution marks,
// watermark text, and the price lines (previous-day close, high/low, alerts). Pure maths lives in chart-settings-model.js.
import {currentChartSettings} from './chart-settings-store.js';
import {sessionBreakTimes,sessionFor,extendedRuns,formatCountdown,barCloseRemaining,previousDayClose,lineStyleCode,
 newsKeywordsFor,newsMatches,newsOnBars,formatCrosshair,resolveTimezone} from './chart-settings-model.js';
import {fetchNews} from './market.js';
const SVG='http://www.w3.org/2000/svg';
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const DASH={solid:'',dashed:'6 4',dotted:'2 3'};
const NEWS_MS=300000;
// Bar Replay: getUntil() = replay cursor (UTC s) or null; getReplayAccount() = replay simulator account. While replaying
// nothing at/after the cursor is drawn (event breaks, news flags) and execution marks come from the replay account.
export function mountChartSettingsOverlay({stage,chart,getSymbol,getCandles,periodSec,getIntervalLabel,getAlerts,getPaper,onPlus,toast,getEconItems,openNews,getMonths,getUntil=()=>null,getReplayAccount=()=>null}){
 const svg=document.createElementNS(SVG,'svg');svg.classList.add('cs-overlay');svg.setAttribute('aria-hidden','true');stage.appendChild(svg);
 const cd=document.createElement('div');cd.className='cs-countdown hidden';cd.id='csCountdown';stage.appendChild(cd);
 const plus=document.createElement('button');plus.type='button';plus.className='cs-plus hidden';plus.id='csPlus';plus.title='Tambah peringatan di harga ini';
 plus.innerHTML='<svg viewBox="0 0 16 16" width="12" height="12"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';stage.appendChild(plus);
 const flags=document.createElement('div');flags.className='cs-news-flags';flags.id='csNewsFlags';stage.appendChild(flags);
 const pop=document.createElement('div');pop.className='cs-news-pop hidden';stage.appendChild(pop);
 let raf=0,plusPrice=null,plusTimer=0,news=[],newsAt=0,newsSeen=null,newsSymbol='',lines=new Map(),lineHost=null;
 const lw=()=>chart.engine?.chart||null,main=()=>chart.engine?.main||null;
 const render=()=>{if(!raf)raf=requestAnimationFrame(place)};
 const lineAttrs=(x1,y1,x2,y2,color,style,w=1,op=.85)=>{const l=document.createElementNS(SVG,'line');for(const [k,v] of Object.entries({x1,y1,x2,y2,stroke:color,'stroke-width':w,'stroke-dasharray':DASH[style]??'', 'stroke-opacity':op,'shape-rendering':'crispEdges'}))l.setAttribute(k,v);return l};
 function geometry(){
  const c=lw();if(!c)return null;let paneH=0;try{paneH=c.panes()[0].getHeight()}catch{}
  const side=currentChartSettings().scales.placement==='left'?'left':'right';let scaleW=0;try{scaleW=c.priceScale(side).width()||0}catch{}
  const ts=c.timeScale();return {c,ts,paneH:paneH||stage.clientHeight-ts.height(),plotW:stage.clientWidth-scaleW,scaleW,axisH:ts.height()};
 }
 // ---------------- price lines (previous-day close, high/low, alerts)
 function syncLines(want){
  const m=main();if(!m)return;if(lineHost!==m){lines=new Map();lineHost=m}
  for(const [k,l] of lines)if(!want.has(k)){try{m.removePriceLine(l.api)}catch{}lines.delete(k)}
  for(const [k,o] of want){const cur=lines.get(k),sig=JSON.stringify(o);if(cur?.sig===sig)continue;if(cur)try{m.removePriceLine(cur.api)}catch{}
   try{lines.set(k,{api:m.createPriceLine(o),sig})}catch{}}
 }
 function wantedLines(cs,candles,geo){
  const want=new Map(),sc=cs.scales,tz=resolveTimezone(cs.symbol.timezone),per=periodSec();
  if(!chart.timeBased||!candles.length)return want;
  if(sc.prevClose){const p=previousDayClose(candles,tz,per);if(Number.isFinite(p))want.set('prev',{price:p,color:sc.prevCloseColor,lineWidth:1,lineStyle:2,axisLabelVisible:true,title:'Tutup kemarin'})}
  if(sc.highLow&&geo){const r=geo.ts.getVisibleLogicalRange();if(r){const a=Math.max(0,Math.floor(r.from)),b=Math.min(candles.length-1,Math.ceil(r.to));let hi=-Infinity,lo=Infinity;for(let i=a;i<=b;i++){hi=Math.max(hi,candles[i].high);lo=Math.min(lo,candles[i].low)}
   if(Number.isFinite(hi)){want.set('hi',{price:hi,color:sc.highLowColor,lineWidth:1,lineStyle:1,axisLabelVisible:true,title:'Tertinggi'});want.set('lo',{price:lo,color:sc.highLowColor,lineWidth:1,lineStyle:1,axisLabelVisible:true,title:'Terendah'})}}}
  const al=cs.alerts;if(al.lines){for(const a of getAlerts?.()||[]){if(a.symbol!==getSymbol()||!Number.isFinite(a.price))continue;if(al.activeOnly&&a.triggered)continue;
   want.set('al:'+a.id,{price:a.price,color:a.triggered?'#787b86':al.color,lineWidth:1,lineStyle:a.triggered?1:0,axisLabelVisible:true,title:(a.side==='above'?'↑ ':'↓ ')+'Peringatan'})}}
  return want;
 }
 // ---------------- main draw
 function place(){
  raf=0;const cs=currentChartSettings(),geo=geometry(),candles=getCandles()||[];
  watermark(cs);panelClasses(cs);
  svg.replaceChildren();
  if(!geo||!chart.timeBased||!candles.length){cd.classList.add('hidden');flags.innerHTML='';syncLines(new Map());return}
  syncLines(wantedLines(cs,candles,geo));
  const {ts,paneH,plotW}=geo,range=ts.getVisibleLogicalRange()||{from:0,to:candles.length},per=periodSec(),tz=resolveTimezone(cs.symbol.timezone);
  svg.setAttribute('width',stage.clientWidth);svg.setAttribute('height',stage.clientHeight);
  const xOf=i=>ts.logicalToCoordinate(i),half=Math.max(1,(ts.options().barSpacing||8)/2);
  // Extended-hours background (Simbol → Sesi) for instruments with a regular session.
  const session=per<86400?sessionFor(getSymbol()):null;
  if(session){for(const [a,b] of extendedRuns(candles,session,range)){const x1=xOf(a),x2=xOf(b);if(x1===null||x2===null)continue;const r=document.createElementNS(SVG,'rect');
   const left=Math.max(0,x1-half),right=Math.min(plotW,x2+half);if(right<=left)continue;
   r.setAttribute('x',left);r.setAttribute('y',0);r.setAttribute('width',right-left);r.setAttribute('height',paneH);
   if(cs.symbol.session==='eth'){r.setAttribute('fill',cs.symbol.ethBg);r.setAttribute('fill-opacity','.10')}else{r.setAttribute('fill',bgColor(cs));r.setAttribute('fill-opacity','.72')}
   r.classList.add('cs-eth');svg.appendChild(r)}}
  // Session breaks (Peristiwa) at local-day boundaries in the chosen time zone.
  const ev=cs.events;
  if(ev.sessionBreaks)for(const b of sessionBreakTimes(candles,tz,per,range)){const x=xOf(b.index);if(x===null||x<0||x>plotW)continue;const xx=Math.round(x-half)+.5;svg.appendChild(lineAttrs(xx,0,xx,paneH,ev.sessionColor,ev.sessionStyle)).classList.add('cs-break')}
  // Event breaks: vertical lines at high-impact economic events for this symbol.
  if(ev.eventBreaks){const items=getEconItems?.()||[];const first=candles[0].time,last=candles.at(-1).time+per;
   const until=getUntil?.()||null;
   for(const e of items){const t=Number(e.time);if(!Number.isFinite(t)||String(e.impact).toLowerCase()!=='high'||t<first)continue;if(until&&t>=until)continue;if(ev.futureOnly&&!until&&t<Date.now()/1000)continue;
    if(!econMatches(e))continue;let x;if(t<last){const i=indexAt(candles,t);x=xOf(i)}else x=xOf(candles.length-1+(t-candles.at(-1).time)/per);
    if(x===null||x<0||x>plotW)continue;const l=lineAttrs(Math.round(x)+.5,0,Math.round(x)+.5,paneH,'#f7a600','dashed',1,.7);l.classList.add('cs-event-break');svg.appendChild(l)}}
  // Execution marks of simulated trades (Trading → Tanda eksekusi).
  const tr=cs.trading;if(tr.execMarks)execMarks(cs,candles,xOf,plotW,geo);
  positionDecor(candles,xOf,plotW);
  countdown(cs,candles,geo);
  newsFlags(cs,candles,xOf,plotW,geo);
 }
 function bgColor(cs){return cs.canvas.bg1||getComputedStyle(stage).getPropertyValue('--tw-bg').trim()||(chart.theme==='light'?'#ffffff':'#131722')}
 let econCcy=[];
 function econMatches(e){const c=String(e.currency||e.country||'').toUpperCase();return !econCcy.length||econCcy.includes(c)}
 const indexAt=(candles,t)=>{let lo=0,hi=candles.length-1;while(lo<hi){const m=(lo+hi+1)>>1;if(candles[m].time<=t)lo=m;else hi=m-1}return lo};
 function execMarks(cs,candles,xOf,plotW,geo){
  const m=main();if(!m)return;const until=getUntil?.()||null,sym=getSymbol(),first=candles[0].time,marks=[];
  // Replay: marks of the replay account (times in UTC s, size in lots); live: paper account (times in ms, qty).
  const paper=until?(getReplayAccount?.()||{}):(getPaper?.()||{}),div=until?1:1000,size=x=>until?x.lots:x.qty;
  for(const p of paper.positions||[])if(p.symbol===sym)marks.push({t:p.openedAt/div,price:p.entry,buy:p.side==='buy',label:(p.side==='buy'?'Beli ':'Jual ')+size(p)});
  for(const h of (paper.history||[]).slice(-200))if(h.symbol===sym){marks.push({t:h.openedAt/div,price:h.entry,buy:h.side==='buy',label:(h.side==='buy'?'Beli ':'Jual ')+size(h)});marks.push({t:h.closedAt/div,price:h.exit,buy:h.side!=='buy',label:'Tutup '+size(h)})}
  for(const k of marks){if(!Number.isFinite(k.t)||k.t<first||(until&&k.t>until))continue;const x=xOf(indexAt(candles,k.t)),y=m.priceToCoordinate(k.price);if(x===null||y===null||x<0||x>plotW)continue;
   const g=document.createElementNS(SVG,'g');g.classList.add('cs-exec');const s=6,yy=k.buy?y+4:y-4;
   const tri=document.createElementNS(SVG,'path');tri.setAttribute('d',k.buy?`M${x} ${yy} l${-s} ${s+3} h${2*s} z`:`M${x} ${yy} l${-s} ${-s-3} h${2*s} z`);tri.setAttribute('fill',k.buy?'#2962ff':'#f23645');g.appendChild(tri);
   if(cs.trading.execLabels){const tx=document.createElementNS(SVG,'text');tx.setAttribute('x',x);tx.setAttribute('y',k.buy?yy+s+14:yy-s-8);tx.setAttribute('text-anchor','middle');tx.setAttribute('font-size','10');tx.setAttribute('fill',k.buy?'#2962ff':'#f23645');tx.textContent=k.label;g.appendChild(tx)}
   svg.appendChild(g)}
 }
 // Position lines that do not extend left start at the entry bar; left-aligned labels are drawn here (LWC titles sit right).
 const KIND_COLOR={entry:'#2962ff',sl:'#f23645',tp:'#089981'};
 function positionDecor(candles,xOf,plotW){
  const m=main();if(!m)return;
  for(const k of chart.markers||[]){if(!k.label&&k.lineVisible!==false)continue;const y=m.priceToCoordinate(k.price);if(y===null)continue;const color=KIND_COLOR[k.kind]||'#787b86';
   if(k.lineVisible===false){let x=0;const t=Number(k.openedAt)/1000;if(Number.isFinite(t)&&t>=candles[0].time)x=xOf(indexAt(candles,t))??0;x=Math.max(0,Math.min(plotW,x));
    const l=lineAttrs(x,Math.round(y)+.5,plotW,Math.round(y)+.5,color,k.kind==='entry'?'dashed':'dotted',1,.95);l.classList.add('cs-pos-line');svg.appendChild(l)}
   if(k.align==='left'&&k.label){const g=document.createElementNS(SVG,'g');g.classList.add('cs-pos-label');const tx=document.createElementNS(SVG,'text');tx.setAttribute('x',12);tx.setAttribute('y',Math.round(y)-4);tx.setAttribute('font-size','11');tx.setAttribute('fill',color);tx.textContent=k.label;g.appendChild(tx);svg.appendChild(g)}}
 }
 function countdown(cs,candles,geo){
  const m=main(),last=candles.at(-1);if(!cs.scales.countdown||!cs.scales.symbolLine||!m||!last){cd.classList.add('hidden');return}
  const tf=periodSec(),month=getMonths?.()||0;const left=barCloseRemaining(last.time,tf,Date.now()/1000,{month});const y=m.priceToCoordinate(last.close);
  if(left===null||y===null||y<0||y>geo.paneH){cd.classList.add('hidden');return}
  cd.textContent=formatCountdown(left);cd.classList.remove('hidden');
  const up=last.close>=last.open,s=cs.symbol;cd.style.background=up?s.bodyUp:s.bodyDown;
  const leftSide=cs.scales.placement==='left';cd.style.width=Math.max(40,geo.scaleW)+'px';cd.style.left=(leftSide?0:geo.plotW)+'px';
  // Di bawah price tag (tinggi 17, tengah di y); bila mepet bawah pane, pindah ke atas tag.
  const cdH=16;let top=y+10;if(top+cdH>geo.paneH)top=y-10-cdH;
  cd.style.top=Math.round(Math.max(0,Math.min(geo.paneH-cdH,top)))+'px';
 }
 function watermark(cs){
  const wm=stage.querySelector('.chart-watermark');if(!wm)return;const mode=cs.canvas.watermark;
  wm.classList.toggle('hidden',mode==='hidden');wm.style.color=cs.canvas.watermarkColor;
  const html=mode==='ticker'?'<strong>'+esc(String(getSymbol()).split(':').pop()+' · '+(getIntervalLabel?.()||''))+'</strong>':'<span>◕</span><strong>LUMAVUN</strong>';if(wm.innerHTML!==html)wm.innerHTML=html;
  wm.classList.toggle('cs-wm-ticker',mode==='ticker');
 }
 function panelClasses(cs){stage.dataset.navButtons=cs.canvas.navButtons;stage.dataset.paneButtons=cs.canvas.paneButtons;
  const leg=document.getElementById('chartLegend');if(leg)leg.dataset.paneButtons=cs.canvas.paneButtons}
 // ---------------- "+" button on the price scale
 function crosshair(param){
  const cs=currentChartSettings(),m=main(),geo=geometry();
  if(!cs.scales.plusButton||!m||!geo||!param?.point||param.point.y>geo.paneH){clearTimeout(plusTimer);plusTimer=setTimeout(()=>plus.classList.add('hidden'),900);return}
  const price=m.coordinateToPrice(param.point.y);if(!Number.isFinite(price))return;clearTimeout(plusTimer);plusPrice=price;
  plus.classList.remove('hidden');const leftSide=cs.scales.placement==='left';plus.style.left=(leftSide?geo.scaleW+2:geo.plotW-20)+'px';plus.style.top=Math.round(param.point.y-9)+'px';
 }
 plus.addEventListener('pointerdown',e=>{e.stopPropagation();e.preventDefault()});
 plus.addEventListener('pointerenter',()=>clearTimeout(plusTimer));
 plus.addEventListener('click',e=>{e.stopPropagation();if(plusPrice!==null)onPlus?.(plusPrice);plus.classList.add('hidden')});
 // ---------------- latest news
 function newsFlags(cs,candles,xOf,plotW,geo){
  if(!cs.events.latestNews){flags.innerHTML='';return}
  const until=getUntil?.()||null,kw=newsKeywordsFor(getSymbol()),mine=news.filter(n=>newsMatches(n,kw)&&(!until||Number(n.published)<until));
  flags.style.bottom=(geo.axisH+30)+'px';
  flags.innerHTML=newsOnBars(mine,candles,periodSec()).map(b=>{const x=xOf(indexAt(candles,b.time));if(x===null||x<8||x>plotW-8)return '';return '<button type="button" class="cs-news-flag" data-news="'+b.time+'" style="left:'+Math.round(x)+'px" title="'+esc(b.items[0].title)+'">N</button>'}).join('');
 }
 flags.addEventListener('pointerdown',e=>e.stopPropagation());pop.addEventListener('pointerdown',e=>e.stopPropagation());
 flags.addEventListener('click',e=>{const b=e.target.closest('[data-news]');if(!b)return;const t=Number(b.dataset.news),kw=newsKeywordsFor(getSymbol());
  const until=getUntil?.()||null;const bucket=newsOnBars(news.filter(n=>newsMatches(n,kw)&&(!until||Number(n.published)<until)),getCandles(),periodSec()).find(x=>x.time===t);if(!bucket)return;const cs=currentChartSettings();
  pop.innerHTML='<div class="cs-news-head"><b>Berita terbaru</b><button type="button" class="cs-news-x" aria-label="Tutup">×</button></div>'+bucket.items.slice(0,6).map(n=>'<a class="cs-news-item" href="'+esc(n.url)+'" target="_blank" rel="noopener noreferrer"><span>'+esc(n.source||'')+' · '+esc(formatCrosshair(n.published,cs))+'</span><b>'+esc(n.title)+'</b></a>').join('');
  pop.classList.remove('hidden');const sw=stage.clientWidth,w=Math.min(320,sw-16);pop.style.width=w+'px';pop.style.left=Math.round(Math.max(8,Math.min(sw-w-8,b.offsetLeft-w/2)))+'px';pop.style.bottom=(parseFloat(flags.style.bottom)+26)+'px'});
 pop.addEventListener('click',e=>{if(e.target.closest('.cs-news-x'))pop.classList.add('hidden')});
 document.addEventListener('pointerdown',e=>{if(!pop.contains(e.target))pop.classList.add('hidden')});
 async function pollNews(force=false){
  const ev=currentChartSettings().events;if(!ev.latestNews&&!ev.newsNotify)return;
  if(!force&&Date.now()-newsAt<NEWS_MS-1000&&newsSymbol===getSymbol())return;newsAt=Date.now();
  try{const d=await fetchNews({limit:60});news=Array.isArray(d?.items)?d.items:Array.isArray(d)?d:[]}catch{return}
  const sym=getSymbol(),kw=newsKeywordsFor(sym),mine=news.filter(n=>newsMatches(n,kw));
  // First poll for a symbol only seeds the "seen" set; later polls toast genuinely new headlines.
  if(newsSymbol!==sym||!newsSeen){newsSeen=new Set(mine.map(n=>n.id||n.url));newsSymbol=sym}
  else{const fresh=mine.filter(n=>!newsSeen.has(n.id||n.url));for(const n of fresh)newsSeen.add(n.id||n.url);
   if(currentChartSettings().events.newsNotify&&!getUntil?.())for(const n of fresh.slice(0,3))toast?.('Berita '+sym.split(':').pop()+': '+n.title,'info',8000,()=>openNews?.(n.url))}
  render();
 }
 setInterval(()=>pollNews(),60000);
 // ---------------- wiring
 const tick=()=>{const cs=currentChartSettings();if(cs.scales.countdown){const geo=geometry(),c=getCandles()||[];if(geo&&chart.timeBased&&c.length)countdown(cs,c,geo)}};
 setInterval(tick,1000);
 new ResizeObserver(render).observe(stage);
 let subscribed=null;function subscribe(){const c=lw();if(!c||subscribed===c)return;subscribed=c;try{c.subscribeCrosshairMove(crosshair)}catch{}}
 subscribe();
 return {
  render(){subscribe();render()},
  settingsChanged(){econCcy=[];subscribe();render();pollNews()},
  symbolChanged(){pop.classList.add('hidden');newsSeen=null;pollNews(true);render()},
  setEconCurrencies(list){econCcy=Array.isArray(list)?list:[];render()},
  get newsItems(){return news}
 };
}
