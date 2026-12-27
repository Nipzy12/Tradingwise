// Floating chart navigation pill (zoom out / zoom in / scroll left / scroll right / reset).
// Desktop only: the pill sits centred above the time axis and fades in while the mouse is over the chart.
// Mobile (<=760px) hides it via CSS; touch already pans/pinches and the mobile toolbar owns that area.
export const NAV_ZOOM_STEP=1.25;
export const NAV_SCROLL_FRACTION=0.2;

// Pure helpers (unit tested). Ranges are logical ranges {from,to}.
export function zoomRange(range,factor,{minSpan=5,maxSpan=3000}={}){
 if(!range||!(factor>0))return range;
 const span=Math.max(minSpan,Math.min(maxSpan,(range.to-range.from)/factor));
 return {from:range.to-span,to:range.to};
}
export function scrollRange(range,direction,fraction=NAV_SCROLL_FRACTION){
 if(!range)return range;
 const span=range.to-range.from,shift=Math.max(1,Math.round(span*fraction))*(direction<0?-1:1);
 return {from:range.from+shift,to:range.to+shift};
}

const ICONS={
 out:'<path d="M5 12h14"/>',
 in:'<path d="M5 12h14M12 5v14"/>',
 left:'<path d="m14.5 6-6 6 6 6"/>',
 right:'<path d="m9.5 6 6 6-6 6"/>',
 reset:'<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v3.2h3.2"/>'
};
const BUTTONS=[['out','Perkecil (zoom out)'],['in','Perbesar (zoom in)'],['left','Geser ke kiri'],['right','Geser ke kanan'],['realtime','Ke bar terbaru (realtime)'],['reset','Atur ulang skala']];
export function awayFromRealtime(range,barCount,rightOffset=7){return Boolean(range&&barCount>0&&range.to<barCount-1+rightOffset-1)}

export function mountChartNav({stage,chart,getChart=()=>chart}){
 if(!stage)return null;
 const pill=document.createElement('div');
 pill.id='chartNavPill';pill.className='chart-nav-pill';pill.setAttribute('role','toolbar');pill.setAttribute('aria-label','Navigasi chart');
 pill.innerHTML=BUTTONS.map(([id,label])=>`<button type="button" data-chart-nav="${id}" title="${label}" aria-label="${label}"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">${ICONS[id]}</svg></button>`).join('');
 stage.appendChild(pill);
 let hideTimer=0;
 const show=()=>{clearTimeout(hideTimer);pill.classList.add('visible')};
 const hide=()=>{clearTimeout(hideTimer);hideTimer=setTimeout(()=>pill.classList.remove('visible'),350)};
 stage.addEventListener('mouseenter',show);
 stage.addEventListener('mousemove',show);
 stage.addEventListener('mouseleave',hide);
 // Keep the pill from starting a chart drag or a drawing.
 for(const type of ['pointerdown','mousedown','touchstart','dblclick','wheel'])pill.addEventListener(type,e=>e.stopPropagation(),{passive:type!=='wheel'});
 pill.addEventListener('click',e=>{
  const b=e.target.closest('[data-chart-nav]');if(!b)return;e.preventDefault();e.stopPropagation();
  const c=getChart();if(!c)return;
  const scale=c.engine?.chart?.timeScale?.(),range=scale?.getVisibleLogicalRange?.();
  const act=b.dataset.chartNav;
  if(act==='realtime'){scale?.scrollToRealTime?.();return}
  // Reset: price scale back to auto, newest bars in view at the default zoom.
  if(act==='reset'){c.autoScale();c.fit();return}
  if(!scale||!range){if(act==='in')c.zoomBy(NAV_ZOOM_STEP);if(act==='out')c.zoomBy(1/NAV_ZOOM_STEP);return}
  if(act==='in')scale.setVisibleLogicalRange(zoomRange(range,NAV_ZOOM_STEP));
  else if(act==='out')scale.setVisibleLogicalRange(zoomRange(range,1/NAV_ZOOM_STEP));
  else scale.setVisibleLogicalRange(scrollRange(range,act==='left'?-1:1));
 });
 // Tombol realtime hanya tampil saat tampilan jauh dari bar terbaru.
  const rtBtn=pill.querySelector('[data-chart-nav="realtime"]');
  const syncRt=()=>{try{const c=getChart(),sc=c?.engine?.chart?.timeScale?.();
    const r=sc?.getVisibleLogicalRange?.(),n=c?.candles?.length||c?.engine?.main?.data?.().length||0;
    if(rtBtn)rtBtn.style.display=awayFromRealtime(r,n,sc?.options?.().rightOffset??7)?'':'none'}catch{}};
  try{getChart()?.engine?.chart?.timeScale?.().subscribeVisibleLogicalRangeChange?.(syncRt)}catch{}
  syncRt();const rtTimer=setInterval(syncRt,1500);
  return {element:pill,show,hide,syncRealtime:syncRt,destroy(){clearInterval(rtTimer)}};
}
