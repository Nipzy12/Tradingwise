// Floating mini-toolbar alat gambar favorit (Tahap 2) — bisa digeser di atas chart.
// Posisi disimpan sebagai rasio 0..1 (tahan rotasi/resize) di hybrid light store
// Tahap 1 (kategori widgetPositions, key 'drawingFavorites'). Tidak mengubah tool
// atau favorit yang sudah ada; hanya menampilkan alat favorit yang sudah disematkan.
import {paletteIcon} from './drawing-palette.js';
import {normalizeBarPosition,clampBar,barRatio,barFromRatio} from './mobile-drawing-model.js';
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
export const FLOAT_DEFAULT={x:0.02,y:0.72};
export function normalizeFloatPosition(v){return normalizeBarPosition(v)||{...FLOAT_DEFAULT}}
export function mountFloatingFavorites({stage,getTools,getVisible,onPick,onOpenAll,onHide,loadPosition,savePosition}={}){
  if(!stage)throw new Error('FloatingFavorites butuh stage chart');
  const bar=document.createElement('div');
  bar.className='floating-favorites-bar hidden';
  bar.setAttribute('role','toolbar');bar.setAttribute('aria-label','Alat gambar favorit');
  stage.appendChild(bar);
  let pos=normalizeFloatPosition(loadPosition?.());
  let drag=null;
  const place=()=>{
    const s=stage.getBoundingClientRect(),b=bar.getBoundingClientRect();
    const p=barFromRatio(pos,{w:s.width,h:s.height},{w:b.width||160,h:b.height||40});
    bar.style.left=p.left+'px';bar.style.top=p.top+'px';
  };
  const render=()=>{
    const tools=(getTools?.()||[]).filter(Boolean),visible=Boolean(getVisible?.())&&tools.length>0;
    document.body.classList.toggle('has-floating-favorites',visible);
    bar.classList.toggle('hidden',!visible);
    if(!visible)return;
    const cur=bar.dataset.tools||'';
    const next=tools.join(',');
    if(cur!==next){
      bar.dataset.tools=next;
      bar.innerHTML='<button type="button" class="ff-grip" data-ff-grip aria-label="Geser toolbar" title="Geser posisi toolbar">⋮⋮</button>'
        +tools.map(id=>'<button type="button" class="ff-tool" data-ff-tool="'+esc(id)+'" aria-label="'+esc(id)+'" title="'+esc(id)+'">'+paletteIcon(id)+'</button>').join('')
        +'<button type="button" class="ff-tool ff-all" data-ff-all aria-label="Semua alat gambar" title="Semua alat gambar">▦</button>'
        +'<button type="button" class="ff-tool ff-hide" data-ff-hide aria-label="Sembunyikan toolbar favorit" title="Sembunyikan">×</button>';
    }
    place();
  };
  bar.addEventListener('click',e=>{
    const tool=e.target.closest('[data-ff-tool]');
    if(tool){onPick?.(tool.dataset.ffTool);return}
    if(e.target.closest('[data-ff-all]')){onOpenAll?.();return}
    if(e.target.closest('[data-ff-hide]')){onHide?.();return}
  });
  bar.addEventListener('pointerdown',e=>{
    if(!e.target.closest('[data-ff-grip]')||e.button!==0)return;
    e.preventDefault();
    const s=stage.getBoundingClientRect(),b=bar.getBoundingClientRect();
    drag={dx:e.clientX-b.left,dy:e.clientY-b.top,stage:s,bar:{w:b.width,h:b.height}};
    try{bar.setPointerCapture(e.pointerId)}catch{}
  });
  bar.addEventListener('pointermove',e=>{
    if(!drag)return;
    const p=clampBar(e.clientX-drag.stage.left-drag.dx,e.clientY-drag.stage.top-drag.dy,drag.stage,drag.bar);
    bar.style.left=p.left+'px';bar.style.top=p.top+'px';
  });
  const endDrag=e=>{
    if(!drag)return;
    const s=stage.getBoundingClientRect(),b=bar.getBoundingClientRect();
    pos=barRatio({left:b.left-s.left,top:b.top-s.top},{w:s.width,h:s.height},{w:b.width,h:b.height});
    savePosition?.({...pos});drag=null;
  };
  bar.addEventListener('pointerup',endDrag);
  bar.addEventListener('pointercancel',endDrag);
  window.addEventListener('resize',()=>{if(!bar.classList.contains('hidden'))place()});
  return {render,place,el:bar,get position(){return {...pos}},destroy(){bar.remove();document.body.classList.remove('has-floating-favorites')}};
}
