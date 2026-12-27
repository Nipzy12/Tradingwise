// Grouped timeframe menu (TICK / DETIK / MENIT / JAM / HARI / RENTANG) with collapsible headers, a star per item to
// pin it into the top toolbar, custom intervals ("Tambah interval kustom...") and per-source greyed items.
// Desktop: dropdown under the toolbar's "Pilih atau pin timeframe" button. Mobile: the same list in the sheet modal.
import {groupedTimeframes,fullLabel,shortLabel,sortTfs,validateCustom,normalizeTf} from './timeframes.js';
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const chevron='<svg class="tf-chevron" viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const star=on=>'<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M8 1.8l1.85 3.9 4.25.55-3.1 2.95.78 4.2L8 11.35 4.22 13.4 5 9.2 1.9 6.25l4.25-.55z" fill="'+(on?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>';

export function timeframeMenuHtml({active,pins=[],custom=[],collapsed=[],availability=()=>({ok:true}),error=''}){
 const groups=groupedTimeframes(custom);
 return '<div class="tf-menu-list" role="menu" aria-label="Timeframe">'+groups.map(g=>{
  const open=!collapsed.includes(g.id);
  return '<div class="tf-menu-group" data-group="'+g.id+'"><button type="button" class="tf-menu-head" data-tf-group="'+g.id+'" aria-expanded="'+open+'"><span>'+g.label+'</span>'+chevron+'</button>'+
   '<div class="tf-menu-items"'+(open?'':' hidden')+'>'+g.items.map(id=>{
    const a=availability(id)||{ok:true},pinned=pins.includes(id),isCustom=g.custom.includes(id);
    return '<div class="tf-menu-item'+(id===active?' active':'')+'"><button type="button" class="tf-menu-pick" data-tf-pick="'+id+'" role="menuitemradio" aria-checked="'+(id===active)+'"'+(a.ok?'':' disabled')+' title="'+esc(a.ok?fullLabel(id):a.reason)+'"><span>'+esc(fullLabel(id))+'</span>'+(a.ok?'':'<small>'+esc(a.reason)+'</small>')+'</button>'+
     (isCustom?'<button type="button" class="tf-menu-remove" data-tf-remove="'+id+'" title="Hapus interval kustom" aria-label="Hapus '+esc(fullLabel(id))+'">×</button>':'')+
     '<button type="button" class="tf-menu-star'+(pinned?' is-pinned':'')+'" data-tf-star="'+id+'" aria-pressed="'+pinned+'" title="'+(pinned?'Lepas dari toolbar':'Pin ke toolbar')+'" aria-label="'+(pinned?'Lepas ':'Pin ')+esc(fullLabel(id))+'">'+star(pinned)+'</button></div>';
   }).join('')+'</div></div>';
 }).join('')+
 '<div class="tf-menu-custom"><input type="text" data-tf-custom placeholder="Tambah interval kustom..." maxlength="8" autocomplete="off" spellcheck="false" aria-label="Tambah interval kustom, contoh 10m, 6h, 2d, 20s, 50T, 5R"><button type="button" data-tf-add>Tambah</button></div>'+
 '<div class="tf-menu-error" role="status">'+esc(error)+'</div></div>';
}
// Toolbar buttons: pinned intervals plus the active one (if not pinned), smallest first.
export function toolbarHtml({pins=[],active}){
 const list=sortTfs([...new Set([...pins,active].filter(Boolean))]);
 return list.map(id=>'<button class="tf'+(id===active?' active':'')+'" data-tf="'+id+'" title="'+esc(fullLabel(id))+'">'+esc({ '1d':'1D','1w':'1W','1mo':'1M','1h':'1h','4h':'4h'}[id]||shortLabel(id))+'</button>').join('');
}

// prefs: {get(): uiPrefs, togglePin(id), addCustom(id), removeCustom(id), toggleGroup(group)}
export function mountTimeframeMenu({button,getActive,prefs,availability,onSelect,isMobile=()=>false,openModal,closeModal,toast=()=>{}}){
 const menu=document.createElement('div');menu.id='timeframeMenu';menu.className='tf-menu hidden';document.body.appendChild(menu);
 let open=false,mode=null,modalRoot=null,error='';
 const host=()=>mode==='modal'?(modalRoot?.querySelector('.tf-sheet')?modalRoot:null):menu;
 const html=()=>{const p=prefs.get();return timeframeMenuHtml({active:getActive(),pins:p.favorites.timeframes,custom:p.customTimeframes,collapsed:p.tfCollapsed,availability,error})};
 function paint(){const root=host();if(!root)return;const keep=root.querySelector('[data-tf-custom]')?.value||'';const scroll=root.querySelector('.tf-menu-list')?.scrollTop||0;
  const target=mode==='modal'?root.querySelector('.tf-sheet')||root:root;target.innerHTML=html();const list=target.querySelector('.tf-menu-list');if(list)list.scrollTop=scroll;const input=target.querySelector('[data-tf-custom]');if(input&&keep)input.value=keep}
 const place=()=>{const r=button.getBoundingClientRect(),w=menu.offsetWidth||260;menu.style.left=Math.round(Math.max(6,Math.min(innerWidth-w-6,r.left)))+'px';menu.style.top=Math.round(r.bottom+6)+'px';menu.style.maxHeight=Math.max(220,innerHeight-r.bottom-18)+'px'};
 function close(){if(!open)return;open=false;error='';if(mode==='modal'){if(host())closeModal?.()}else menu.classList.add('hidden');mode=null;modalRoot=null;button?.setAttribute('aria-expanded','false')}
 function show(){
  error='';
  if(isMobile()||!button||!button.offsetParent){
   mode='modal';open=true;
   openModal?.('Timeframe','<div class="tf-sheet"></div>',root=>{modalRoot=root||document.getElementById('modalBody');paint();if(modalRoot){modalRoot.onclick=onClick;modalRoot.onkeydown=onKey}});
   return;
  }
  mode='menu';open=true;paint();menu.classList.remove('hidden');button.setAttribute('aria-expanded','true');place();
  menu.querySelector('[aria-checked=true]')?.scrollIntoView?.({block:'nearest'});
 }
 function add(root){
  const input=root.querySelector('[data-tf-custom]');const v=validateCustom(input?.value||'',prefs.get().customTimeframes);
  if(!v.ok){error=v.error;paint();return}
  prefs.addCustom(v.id);error='';if(input)input.value='';
  const a=availability(v.id)||{ok:true};
  if(a.ok){close();onSelect(v.id);toast('Interval '+shortLabel(v.id)+' ditambahkan')}else{error=shortLabel(v.id)+' ditambahkan, tapi '+a.reason;paint()}
 }
 function onClick(e){
  const root=host();if(!root)return;
  const g=e.target.closest('[data-tf-group]');if(g){prefs.toggleGroup(g.dataset.tfGroup);paint();return}
  const s=e.target.closest('[data-tf-star]');if(s){prefs.togglePin(s.dataset.tfStar);paint();return}
  const r=e.target.closest('[data-tf-remove]');if(r){prefs.removeCustom(r.dataset.tfRemove);paint();return}
  if(e.target.closest('[data-tf-add]')){add(root);return}
  const p=e.target.closest('[data-tf-pick]');if(p&&!p.disabled){const id=p.dataset.tfPick;close();onSelect(id)}
 }
 function onKey(e){if(e.key==='Enter'&&e.target.matches?.('[data-tf-custom]')){e.preventDefault();add(host())}}
 menu.addEventListener('click',onClick);menu.addEventListener('keydown',onKey);
 menu.addEventListener('pointerdown',e=>e.stopPropagation());
 if(button){button.setAttribute('aria-haspopup','menu');button.setAttribute('aria-expanded','false');button.onclick=e=>{e.preventDefault();e.stopPropagation();open&&mode==='menu'?close():(open=false,show())}}
 document.addEventListener('pointerdown',e=>{if(open&&mode==='menu'&&!button.contains(e.target)&&!menu.contains(e.target))close()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&open&&mode==='menu')close()});
 addEventListener('resize',()=>{if(mode==='menu')close()});
 return {open:show,close,render:()=>{if(open)paint()},get isOpen(){return open},element:menu,normalize:normalizeTf};
}
