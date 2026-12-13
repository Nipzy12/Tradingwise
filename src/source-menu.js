// Chart data-source label + dropdown (neutral feed labels, provider names hidden). Text-only UI on the existing
// header label (desktop #legendExchange) and mobile market badge (#mobileMarketBadge).
import {SOURCE_MODES,MODE_LABELS,sourceSupport,planSources} from './market-data-service.js';
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

// Label model shared by desktop and mobile: {text, live, closed, title}
// Provider names are never shown ("rahasia dapur"): the badge only carries market status.
export function sourceLabel({source,status,marketState,loading,error}){
 if(loading)return {text:'…',live:false,closed:false,state:'loading'};
 if(error)return {text:'• OFFLINE',live:false,closed:false,state:'error'};
 const closed=['closed','halted'].includes(marketState)||status==='closed';
 if(closed)return {text:'• TUTUP',live:false,closed:true,state:'closed'};
 if(status==='connected')return {text:'• LIVE',live:true,closed:false,state:'live'};
 if(status==='reconnecting'||status==='connecting')return {text:'• ↻',live:false,closed:false,state:'reconnecting'};
 return {text:'• LIVE',live:false,closed:false,state:'idle'};
}
export function menuOptions({id,tf,info,mode,active}){
 if(String(id).startsWith('CTRADER:'))return [];
 const plan=planSources({id,tf,mode:'auto',info});
 return SOURCE_MODES.map(m=>{
  if(m==='auto')return {mode:m,label:MODE_LABELS[m],ok:true,detail:'→ '+(MODE_LABELS[String(plan.chain[0]||'').toLowerCase()]||'—'),selected:mode==='auto'};
  const s=sourceSupport(m.toUpperCase(),id,tf,info);
  return {mode:m,label:MODE_LABELS[m],ok:s.ok,detail:s.ok?(active===m.toUpperCase()?'aktif':''):s.reason,selected:mode===m};
 });
}

export function mountSourceMenu({anchors,getState,onSelect}){
 const menu=document.createElement('div');menu.id='sourceMenu';menu.className='source-menu hidden';menu.setAttribute('role','menu');menu.setAttribute('aria-label','Sumber data chart');
 document.body.appendChild(menu);
 let openFor=null;
 function render(){
  const st=getState(),opts=menuOptions(st);
  menu.innerHTML='<div class="source-menu-title">Sumber data</div>'+opts.map(o=>'<button type="button" role="menuitemradio" aria-checked="'+o.selected+'" data-source-mode="'+o.mode+'"'+(o.ok?'':' disabled')+'><span class="source-menu-check">'+(o.selected?'✓':'')+'</span><span class="source-menu-label">'+esc(o.label)+'</span><small>'+esc(o.detail)+'</small></button>').join('')+
   (st.note?'<div class="source-menu-note">'+esc(st.note)+'</div>':'');
 }
 function place(anchor){
  const r=anchor.getBoundingClientRect(),w=menu.offsetWidth||220,h=menu.offsetHeight||180;
  let left=Math.max(6,Math.min(innerWidth-w-6,r.left)),top=r.bottom+6;if(top+h>innerHeight-6)top=Math.max(6,r.top-h-6);
  menu.style.left=Math.round(left)+'px';menu.style.top=Math.round(top)+'px';
 }
 function open(anchor){if(String(getState().id).startsWith('CTRADER:'))return;openFor=anchor;render();menu.classList.remove('hidden');place(anchor);anchor.setAttribute('aria-expanded','true');menu.querySelector('[aria-checked=true]:not([disabled]),button:not([disabled])')?.focus({preventScroll:true})}
 function close(){if(!openFor)return;openFor.setAttribute('aria-expanded','false');openFor=null;menu.classList.add('hidden')}
 for(const a of anchors.filter(Boolean)){
  a.classList.add('source-anchor');a.setAttribute('role','button');a.setAttribute('tabindex','0');a.setAttribute('aria-haspopup','menu');a.setAttribute('aria-expanded','false');a.title='Pilih sumber data';
  const toggle=e=>{e.preventDefault();e.stopPropagation();openFor===a?close():open(a)};
  a.addEventListener('click',toggle);
  a.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')toggle(e)});
  a.addEventListener('pointerdown',e=>e.stopPropagation());
 }
 menu.addEventListener('pointerdown',e=>e.stopPropagation());
 menu.addEventListener('click',e=>{const b=e.target.closest('[data-source-mode]');if(!b||b.disabled)return;close();onSelect(b.dataset.sourceMode)});
 document.addEventListener('pointerdown',e=>{if(openFor&&!menu.contains(e.target))close()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
 addEventListener('resize',close);
 return {open,close,render:()=>{if(openFor){render();place(openFor)}},get isOpen(){return Boolean(openFor)}};
}
