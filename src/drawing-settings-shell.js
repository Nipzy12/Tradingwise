// Shared shell for tabbed drawing settings modals (Fibonacci: Corak / Koordinat / Visibilitas;
// Long/Short position: Input / Corak / Visibilitas). Pure HTML builders + one tab wiring helper, no app state.
import {VISIBILITY_GROUPS,visibilityGroupState,visibilityFromGroups} from './drawing-model.js';
export const escHtml=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
// tabs: [{id,label,html}] ; footerMenu: [{id,label}] shown under the ••• footer button.
export function tabbedModalHtml({id,tabs,footerMenu=[],okLabel='Ok',cancelLabel='Batal'}){
 return '<div class="dset" id="'+escHtml(id)+'"><div class="dset-tabs" role="tablist">'+tabs.map((t,i)=>'<button type="button" role="tab" class="dset-tab'+(i?'':' active')+'" data-dset-tab="'+escHtml(t.id)+'" aria-selected="'+(i?'false':'true')+'">'+escHtml(t.label)+'</button>').join('')+'</div>'
  +'<div class="dset-body">'+tabs.map((t,i)=>'<section class="dset-panel'+(i?' hidden':'')+'" data-dset-panel="'+escHtml(t.id)+'">'+t.html+'</section>').join('')+'</div>'
  +'<div class="dset-footer">'+(footerMenu.length?'<div class="dset-more"><button type="button" class="dset-more-btn" data-dset-more aria-label="Opsi lainnya">•••</button><div class="dset-more-menu hidden">'+footerMenu.map(m=>'<button type="button" data-dset-action="'+escHtml(m.id)+'">'+escHtml(m.label)+'</button>').join('')+'</div></div>':'<span></span>')
  +'<div class="dset-footer-actions"><button type="button" class="mini-btn" data-dset-cancel>'+escHtml(cancelLabel)+'</button><button type="button" class="primary-tiny" data-dset-ok>'+escHtml(okLabel)+'</button></div></div></div>';
}
// Wires tab switching and the ••• footer menu. Returns {root}. onAction(id) for footer menu items.
export function wireTabbedModal(body,{onAction}={}){
 const root=body.querySelector('.dset');if(!root)return null;
 root.querySelectorAll('[data-dset-tab]').forEach(btn=>btn.addEventListener('click',()=>{
  const id=btn.dataset.dsetTab;root.querySelectorAll('[data-dset-tab]').forEach(b=>{const on=b===btn;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on))});
  root.querySelectorAll('[data-dset-panel]').forEach(p=>p.classList.toggle('hidden',p.dataset.dsetPanel!==id));
 }));
 const more=root.querySelector('[data-dset-more]'),menu=root.querySelector('.dset-more-menu');
 if(more&&menu){more.addEventListener('click',e=>{e.stopPropagation();menu.classList.toggle('hidden')});root.addEventListener('click',e=>{if(!e.target.closest('.dset-more'))menu.classList.add('hidden')});
  menu.querySelectorAll('[data-dset-action]').forEach(b=>b.addEventListener('click',()=>{menu.classList.add('hidden');onAction?.(b.dataset.dsetAction)}))}
 return {root};
}
// Visibilitas tab: one checkbox per timeframe group, mapped onto drawing.visibleTimeframes ('all' | ['g:minute', …] | ['1h']).
export function visibilityTabHtml(visibleTimeframes){
 const st=visibilityGroupState(visibleTimeframes),only=Array.isArray(visibleTimeframes)&&visibleTimeframes.some(x=>!String(x).startsWith('g:'));
 return '<div class="dset-vis">'+VISIBILITY_GROUPS.map(g=>'<label class="dset-check"><input type="checkbox" data-vis-group="'+g.id+'" '+(st[g.id]?'checked':'')+'><span>'+escHtml(g.label)+'</span></label>').join('')+'</div>'
  +(only?'<p class="settings-note">Saat ini hanya tampil di timeframe tertentu ('+escHtml(visibleTimeframes.filter(x=>!String(x).startsWith('g:')).join(', '))+'). Mencentang grup akan menggantikannya.</p>':'');
}
// Reads the Visibilitas tab. Returns undefined when untouched (keeps the drawing's current value), null when nothing is checked.
export function readVisibilityTab(root,original){
 const boxes=[...root.querySelectorAll('[data-vis-group]')];if(!boxes.length)return undefined;
 const st={};for(const b of boxes)st[b.dataset.visGroup]=b.checked;
 const before=visibilityGroupState(original);if(boxes.every(b=>before[b.dataset.visGroup]===b.checked))return undefined;
 return visibilityFromGroups(st);
}
