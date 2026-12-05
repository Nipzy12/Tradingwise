// "Jenis chart" menu on the header button: 21 types in 5 groups with own mini icons.
// Desktop: dropdown under the button. Mobile (Pusat analisa → Tipe chart): the same list inside the sheet modal.
import {CHART_TYPE_GROUPS,CHART_TYPE_ICONS,CHART_TYPE_LABEL,ESTIMATED_TYPES,NON_TIME_TYPES} from './chart-types.js';
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
export function typeIcon(id,size=18){return '<svg class="type-icon" viewBox="0 0 18 18" width="'+size+'" height="'+size+'" aria-hidden="true">'+(CHART_TYPE_ICONS[id]||CHART_TYPE_ICONS.candles)+'</svg>'}
export function chartTypeListHtml(active){
 return '<div class="chart-type-list" role="menu" aria-label="Jenis chart">'+CHART_TYPE_GROUPS.map(group=>group.map(([id,label])=>{
  const tag=ESTIMATED_TYPES.includes(id)?'<small title="Perkiraan dari OHLC + volume, tanpa data tick">perkiraan</small>':NON_TIME_TYPES.includes(id)?'<small title="Tidak berbasis waktu">non-waktu</small>':'';
  return '<button type="button" role="menuitemradio" aria-checked="'+(id===active)+'" data-chart-type="'+id+'">'+typeIcon(id)+'<span>'+esc(label)+'</span>'+tag+'</button>'}).join('')).join('<hr>')+'</div>';
}
export function mountChartTypeMenu({button,getType,onSelect,isMobile=()=>false,openModal,closeModal}){
 const menu=document.createElement('div');menu.id='chartTypeMenu';menu.className='chart-type-menu hidden';document.body.appendChild(menu);
 let open=false;
 const close=()=>{if(!open)return;open=false;menu.classList.add('hidden');button?.setAttribute('aria-expanded','false')};
 const place=()=>{const r=button.getBoundingClientRect(),w=menu.offsetWidth||248;menu.style.left=Math.round(Math.max(6,Math.min(innerWidth-w-6,r.left)))+'px';menu.style.top=Math.round(r.bottom+6)+'px'};
 const pick=id=>{close();if(id!==getType())onSelect(id)};
 function show(){
  if(isMobile()||!button||!button.offsetParent){
   openModal?.('Tipe chart',chartTypeListHtml(getType()),root=>{(root||document).querySelectorAll('[data-chart-type]').forEach(b=>b.onclick=()=>{closeModal?.();if(b.dataset.chartType!==getType())onSelect(b.dataset.chartType)})});
   return;
  }
  menu.innerHTML=chartTypeListHtml(getType());menu.classList.remove('hidden');open=true;button.setAttribute('aria-expanded','true');place();
  menu.querySelector('[aria-checked=true]')?.focus({preventScroll:true});
 }
 if(button){button.setAttribute('aria-haspopup','menu');button.setAttribute('aria-expanded','false');
  button.onclick=e=>{e.preventDefault();e.stopPropagation();open?close():show()}}
 menu.addEventListener('click',e=>{const b=e.target.closest('[data-chart-type]');if(b)pick(b.dataset.chartType)});
 menu.addEventListener('pointerdown',e=>e.stopPropagation());
 document.addEventListener('pointerdown',e=>{if(open&&!button.contains(e.target))close()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
 addEventListener('resize',close);
 // Header button shows the active type's icon.
 function sync(){const first=button?.querySelector('svg');if(!first)return;const id=getType();const tmp=document.createElement('div');tmp.innerHTML=typeIcon(id);first.replaceWith(tmp.firstChild);button.title='Jenis chart · '+(CHART_TYPE_LABEL[id]||id)}
 sync();
 return {open:show,close,sync,element:menu};
}
