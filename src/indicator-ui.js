// Indicator UI: legend rows with 4 actions (hide/show, settings, open in Script Editor, remove), the settings modal
// generated from the script's input.* schema, and the catalog modal (search, categories, favourites).
import {CATEGORIES,catalogList,filterCatalog,favoriteIds,scriptSchema,effectiveInputs,LEGEND_ACTIONS} from './indicator-registry.js';
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const ICON={
 eye:'<svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true"><path d="M1.6 9S4.3 4.2 9 4.2 16.4 9 16.4 9 13.7 13.8 9 13.8 1.6 9 1.6 9z" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="9" cy="9" r="2.2" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>',
 eyeoff:'<svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true"><path d="M1.6 9S4.3 4.2 9 4.2 16.4 9 16.4 9 13.7 13.8 9 13.8 1.6 9 1.6 9z" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="9" cy="9" r="2.2" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M3 15 15 3" stroke="currentColor" stroke-width="1.4"/></svg>',
 gear:'<svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true"><circle cx="9" cy="9" r="4.4" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="9" cy="9" r="1.7" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M9 1.6v2.6M9 13.8v2.6M1.6 9h2.6M13.8 9h2.6M3.8 3.8l1.8 1.8M12.4 12.4l1.8 1.8M3.8 14.2l1.8-1.8M12.4 5.6l1.8-1.8" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
 code:'<svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true"><path d="M6.6 3.2c-1.5 0-2 .6-2 1.9v1.8c0 .9-.5 1.5-1.6 2.1 1.1.6 1.6 1.2 1.6 2.1v1.8c0 1.3.5 1.9 2 1.9M11.4 3.2c1.5 0 2 .6 2 1.9v1.8c0 .9.5 1.5 1.6 2.1-1.1.6-1.6 1.2-1.6 2.1v1.8c0 1.3-.5 1.9-2 1.9" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
 trash:'<svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true"><path d="M3.3 5h11.4M7 5V3.3h4V5M4.9 5l.7 9.7h6.8l.7-9.7M7.6 7.6v4.8M10.4 7.6v4.8" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
 star:'<svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true"><path d="m9 2.2 2 4.2 4.6.6-3.4 3.2.9 4.6L9 12.6l-4.1 2.2.9-4.6-3.4-3.2 4.6-.6z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
};
export const LEGEND_ICONS=ICON;
const fmt=v=>{const a=Math.abs(v);if(a>=1e9)return (v/1e9).toFixed(2)+'B';if(a>=1e6)return (v/1e6).toFixed(2)+'M';if(a>=100)return v.toFixed(2);if(a>=1)return v.toFixed(4).replace(/0{1,2}$/,'');return a===0?'0':v.toPrecision(4)};
export function mountIndicatorUI({root,getState,dispatch,openModal,closeModal,toast,prefs,toggleFavorite,isMobile=()=>false,formatPrice=null}){
 const open=new Set();let structure=null;
 // Daftar indikator aktif buka-tutup gaya Charting (user 28 Des): baris
 // indikator tampil, di bawahnya pill kecil "^ n" / "∨ n"; state tersimpan.
 // Kosong = tidak ada tombol (tidak ada yang dibuka).
 const LIST_KEY='tradingwise-indikator-list-open';
 let listOpen=true;try{listOpen=localStorage.getItem(LIST_KEY)!=='0'}catch{}
 root.addEventListener('click',e=>{
  if(e.target.closest('[data-ind-list-toggle]')){e.stopPropagation();listOpen=!listOpen;try{localStorage.setItem(LIST_KEY,listOpen?'1':'0')}catch{}applyListState();return}
  const btn=e.target.closest('[data-ind-action]');const row=e.target.closest('[data-ind-row]');if(!row)return;e.stopPropagation();
  if(btn){dispatch(btn.dataset.indAction,row.dataset.indRow);return}
  // Touch / click on the row reveals the 4 actions (they are also shown on hover with a mouse).
  const id=row.dataset.indRow;if(open.has(id))open.delete(id);else{open.clear();open.add(id)}renderOpenState();
 });
 function renderOpenState(){root.querySelectorAll('[data-ind-row]').forEach(r=>r.classList.toggle('show-actions',open.has(r.dataset.indRow)))}
 function applyListState(){root.classList.toggle('ind-list-collapsed',!listOpen);const h=root.querySelector('[data-ind-list-toggle]');if(h){h.setAttribute('aria-expanded',String(listOpen));const c=h.querySelector('.ind-list-chev');if(c)c.textContent=listOpen?'∧':'∨'}}
 // rows: [{instanceId,label,color,hidden,error,values:[{v,color}],adapter}]
 // Title (direct text) and inputs (span) split so Chart Settings → Baris status can hide either one.
 const nameHtml=r=>{const t=String(r.title||''),l=String(r.label||'');if(t&&l.startsWith(t)&&l.length>t.length)return esc(t)+'<span class="ind-inputs">'+esc(l.slice(t.length))+'</span>';return esc(l)};
 function renderLegend(rows){
  const key=rows.map(r=>[r.instanceId,r.title||'',r.label,r.color,r.hidden?1:0,r.error?1:0].join('|')).join(';');
  if(key!==structure){structure=key;
   root.innerHTML=rows.length?'<div class="ind-list-body">'+rows.map(r=>'<div class="ind-row indicator-chip'+(r.hidden?' is-hidden':'')+(r.error?' has-error':'')+'" data-ind-row="'+esc(r.instanceId)+'" role="group" aria-label="'+esc(r.label)+'">'+
    '<span class="chip-dot" style="background:'+esc(r.color)+'"></span><span class="ind-name" title="'+esc(r.error||r.label)+'">'+nameHtml(r)+'</span><span class="ind-values"></span>'+
    '<span class="ind-actions">'+LEGEND_ACTIONS.map(a=>'<button type="button" class="ind-act ind-act-'+a.id+'" data-ind-action="'+a.id+'" title="'+esc(a.id==='toggle'?(r.hidden?'Tampilkan':'Sembunyikan'):a.label)+'" aria-label="'+esc(a.id==='toggle'?(r.hidden?'Tampilkan':'Sembunyikan'):a.label)+'">'+(a.id==='toggle'?(r.hidden?ICON.eyeoff:ICON.eye):ICON[a.icon])+'</button>').join('')+'</span></div>').join('')+'</div><button type="button" class="ind-list-toggle" data-ind-list-toggle aria-expanded="'+listOpen+'" title="Buka/tutup daftar indikator aktif" aria-label="Buka/tutup daftar indikator aktif"><span class="ind-list-chev" aria-hidden="true">'+(listOpen?'∧':'∨')+'</span><span>'+rows.length+'</span></button>':'';
   applyListState();
   for(const id of [...open])if(!rows.some(r=>r.instanceId===id))open.delete(id);renderOpenState();
  }
  rows.forEach(r=>{const el=root.querySelector('[data-ind-row="'+CSS.escape(r.instanceId)+'"] .ind-values');if(!el)return;const html=r.hidden?'':(r.error?'<b class="ind-err">error</b>':(r.values||[]).filter(v=>Number.isFinite(v.v)).slice(0,3).map(v=>'<b style="color:'+esc(v.color)+'">'+esc(fmt(v.v))+'</b>').join(''));if(el.dataset.html!==html){el.dataset.html=html;el.innerHTML=html}});
 }
 // ---------------------------------------------------------------- settings modal
 function openSettings(inst,def,{onApply,result}){
  const schema=scriptSchema(def.source),vals=effectiveInputs(schema,inst.inputs);
  const field=spec=>{const v=vals[spec.key],id='indf-'+spec.key;const lab='<span>'+esc(spec.title)+'</span>';
   if(spec.type==='bool')return '<label class="ind-field ind-bool" for="'+id+'"><input type="checkbox" id="'+id+'" data-input-key="'+esc(spec.key)+'" '+(v?'checked':'')+'>'+lab+'</label>';
   if(spec.type==='color')return '<label class="ind-field" for="'+id+'">'+lab+'<span class="ind-color"><input type="color" id="'+id+'" data-input-key="'+esc(spec.key)+'" data-alpha="'+esc(String(v).slice(7))+'" value="'+esc(String(v).slice(0,7))+'"></span></label>';
   if(spec.options)return '<label class="ind-field" for="'+id+'">'+lab+'<select id="'+id+'" data-input-key="'+esc(spec.key)+'">'+spec.options.map(o=>'<option value="'+esc(o)+'" '+(String(o)===String(v)?'selected':'')+'>'+esc(o)+'</option>').join('')+'</select></label>';
   if(spec.type==='int'||spec.type==='float')return '<label class="ind-field" for="'+id+'">'+lab+'<input type="number" inputmode="decimal" id="'+id+'" data-input-key="'+esc(spec.key)+'" value="'+esc(v)+'" step="'+esc(spec.step??(spec.type==='int'?1:'any'))+'"'+(spec.minval!==undefined?' min="'+esc(spec.minval)+'"':'')+(spec.maxval!==undefined?' max="'+esc(spec.maxval)+'"':'')+'></label>';
   return '<label class="ind-field" for="'+id+'">'+lab+'<input type="text" id="'+id+'" data-input-key="'+esc(spec.key)+'" value="'+esc(v)+'" maxlength="200"></label>'};
  const inputs=schema.inputs.filter(s=>s.type!=='color'),colors=schema.inputs.filter(s=>s.type==='color');
  // `result` must be a run WITHOUT style overrides, so plot colours / widths are the script defaults.
  const plots=(result?.plots||[]);
  const styleRows=plots.map((p,k)=>{const st=inst.styles?.[k]||{};const per=!!p.colors;return '<div class="ind-style-row" data-style-idx="'+k+'"><label class="ind-bool"><input type="checkbox" data-style-visible '+(st.visible===false?'':'checked')+'><span>'+esc(p.title)+'</span></label>'+(per?'<small class="ind-muted">warna per bar</small>':'<input type="color" data-style-color value="'+esc((st.color||p.color||'#2962ff').slice(0,7))+'" aria-label="Warna '+esc(p.title)+'">')+'<select data-style-width aria-label="Ketebalan '+esc(p.title)+'">'+[1,2,3,4].map(w=>'<option value="'+w+'" '+((st.linewidth||p.linewidth)===w?'selected':'')+'>'+w+' px</option>').join('')+'</select></div>'}).join('');
  const html='<div class="ind-settings" id="indSettings" data-instance="'+esc(inst.instanceId)+'">'+
   '<div class="ind-tabs" role="tablist"><button type="button" class="active" data-ind-tab="inputs" role="tab">Input</button><button type="button" data-ind-tab="style" role="tab">Gaya</button></div>'+
   '<div class="ind-tab-body" data-ind-body="inputs">'+(inputs.length?inputs.map(field).join(''):'<p class="settings-note">Indikator ini tidak punya input angka/teks.</p>')+(colors.length?'<div class="ind-subhead">Warna</div>'+colors.map(field).join(''):'')+'</div>'+
   '<div class="ind-tab-body hidden" data-ind-body="style">'+(styleRows||'<p class="settings-note">Tidak ada plot garis untuk diatur.</p>')+'<p class="settings-note">Warna & ketebalan per plot. Zona / garis struktur memakai warna di tab Input.</p></div>'+
   '<div class="modal-actions ind-settings-actions"><button type="button" class="mini-btn" id="indSettingsReset">Reset Default</button><div class="grow"></div><button type="button" class="mini-btn" id="indSettingsCancel">Batal</button><button type="button" class="primary-tiny" id="indSettingsApply">Terapkan</button></div></div>';
  openModal(def.name+' · Pengaturan',html,body=>{
   body.querySelectorAll('[data-ind-tab]').forEach(b=>b.onclick=()=>{body.querySelectorAll('[data-ind-tab]').forEach(x=>x.classList.toggle('active',x===b));body.querySelectorAll('[data-ind-body]').forEach(x=>x.classList.toggle('hidden',x.dataset.indBody!==b.dataset.indTab))});
   body.querySelector('#indSettingsCancel').onclick=()=>closeModal();
   body.querySelector('#indSettingsReset').onclick=()=>{for(const spec of schema.inputs){const el=body.querySelector('[data-input-key="'+CSS.escape(spec.key)+'"]');if(!el)continue;if(spec.type==='bool')el.checked=!!spec.defval;else if(spec.type==='color'){el.value=String(spec.defval).slice(0,7);el.dataset.alpha=String(spec.defval).slice(7)}else el.value=spec.defval}
    body.querySelectorAll('[data-style-idx]').forEach(r=>{const p=plots[+r.dataset.styleIdx];r.querySelector('[data-style-visible]').checked=true;const c=r.querySelector('[data-style-color]');if(c)c.value=(p?.color||'#2962ff').slice(0,7);r.querySelector('[data-style-width]').value=String(p?.linewidth||2)})};
   body.querySelector('#indSettingsApply').onclick=()=>{
    const inputsOut={};for(const spec of schema.inputs){const el=body.querySelector('[data-input-key="'+CSS.escape(spec.key)+'"]');if(!el)continue;let v;
     if(spec.type==='bool')v=el.checked;else if(spec.type==='color')v=(el.value+(el.dataset.alpha||'')).toLowerCase();else if(spec.type==='int'||spec.type==='float')v=Number(el.value);else v=el.value;
     if(v!==spec.defval)inputsOut[spec.key]=v}
    const styles={};body.querySelectorAll('[data-style-idx]').forEach(r=>{const k=r.dataset.styleIdx,p=plots[+k];const st={};if(!r.querySelector('[data-style-visible]').checked)st.visible=false;const c=r.querySelector('[data-style-color]');if(c&&p&&c.value.toLowerCase()!==String(p.color).slice(0,7).toLowerCase())st.color=c.value.toLowerCase();const w=+r.querySelector('[data-style-width]').value;if(p&&w!==p.linewidth)st.linewidth=w;if(Object.keys(st).length)styles[k]=st});
    closeModal();onApply({inputs:inputsOut,styles});
   };
  });
 }
 // ---------------------------------------------------------------- catalog modal
 let lastCategory='all';
 function openCatalog({onAdd,onRemoveCustom}){
  const st=getState();const hasCustom=st.customScripts.length>0;
  const cats=[...CATEGORIES,{id:'favorites',label:'Favorit'},...(hasCustom?[{id:'custom',label:'Kustom'}]:[])];if(!cats.some(c=>c.id===lastCategory))lastCategory='all';
  const html='<input id="indicatorSearch" class="modal-search" placeholder="Cari indikator… (mis. super, rsi, order block)" autocomplete="off"><div class="ind-cats" role="tablist" aria-label="Kategori indikator">'+cats.map(c=>'<button type="button" role="tab" class="ind-cat'+(c.id===lastCategory?' active':'')+'" data-cat="'+c.id+'">'+(c.id==='favorites'?ICON.star+' ':'')+esc(c.label)+'</button>').join('')+'</div><div class="modal-list ind-list" id="indicatorResults"></div>';
  openModal('Indikator, Metrik & Strategi',html,body=>{
   const f=body.querySelector('#indicatorSearch'),list=body.querySelector('#indicatorResults');
   const catLabel=id=>(CATEGORIES.find(c=>c.id===id)||{label:id==='custom'?'Kustom':id}).label;
   const render=()=>{const s=getState(),items=filterCatalog(catalogList(s.customScripts),{query:f.value,category:lastCategory,favorites:prefs().favorites.indicators});const fav=new Set(favoriteIds(prefs().favorites.indicators));
    list.innerHTML=(items.length?items.map(c=>{const count=s.indicators.filter(x=>x.indicatorId===c.id).length;return '<div class="market-result ind-item" data-ind-item="'+esc(c.id)+'"><button type="button" class="modal-symbol" data-indicator="'+esc(c.id)+'"><span><strong>'+esc(c.name)+(c.custom?' <em class="ind-badge">Kustom</em>':'')+'</strong><small>'+esc(catLabel(c.category))+' · '+esc(c.desc)+'</small></span><span class="right-tag">'+(count?'Aktif'+(count>1?' ×'+count:'')+' · ':'')+'Tambah +</span></button>'+(c.custom?'<button type="button" class="ind-del-custom" data-del-custom="'+esc(c.id)+'" title="Hapus indikator kustom" aria-label="Hapus indikator kustom">'+ICON.trash+'</button>':'')+'<button type="button" class="favorite-toggle ind-star '+(fav.has(c.id)?'is-favorite':'')+'" data-fav-indicator="'+esc(c.id)+'" aria-pressed="'+fav.has(c.id)+'" aria-label="Favorit '+esc(c.name)+'" title="Favorit">'+(fav.has(c.id)?'★':'☆')+'</button></div>'}).join(''):'<div class="side-info">Tidak ada indikator yang cocok.</div>')};
   body.querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>{lastCategory=b.dataset.cat;body.querySelectorAll('[data-cat]').forEach(x=>x.classList.toggle('active',x===b));render()});
   list.onclick=e=>{const fav=e.target.closest('[data-fav-indicator]');if(fav){toggleFavorite(fav.dataset.favIndicator);render();return}
    const del=e.target.closest('[data-del-custom]');if(del){onRemoveCustom(del.dataset.delCustom);render();return}
    const add=e.target.closest('[data-indicator]');if(add){onAdd(add.dataset.indicator);render()}};
   f.oninput=render;render();if(!isMobile())f.focus();
  });
 }
 return {renderLegend,openSettings,openCatalog,isOpen:id=>open.has(id)};
}
