// Edit Posisi (live paper trading): exact TP / SL (and the order price for pending orders) with
// -/+ tick steppers, a real-time $ estimate per level, quick clear buttons and Simpan.
// Pure helpers (editEstimate / readEditForm) are unit tested; the DOM part only renders + binds.
import {levelSideError,pnlAtLevel} from './paper-trading.js';

const esc=t=>String(t??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const parse=v=>{if(v===''||v===null||v===undefined)return null;const n=Number(v);return finite(n)?n:NaN};
const money=n=>(n<0?'-$':'+$')+Math.abs(Math.abs(n)<0.005?0:n).toFixed(2);

// Estimate for one level: {state:'empty'|'error'|'ok', text, pnl}. `item` = {side, qty, entry}.
export function editEstimate(item,kind,value,{tick=null}={}){
 const n=parse(value);
 if(n===null)return {state:'empty',text:'Belum diatur',pnl:null};
 if(Number.isNaN(n))return {state:'error',text:(kind==='tp'?'Take profit':'Stop loss')+' tidak valid',pnl:null};
 const err=levelSideError(item.side,Number(item.entry),kind,n);
 if(err)return {state:'error',text:err,pnl:null};
 const pnl=pnlAtLevel(item,n);
 const ticks=tick>0?Math.round(Math.abs(n-Number(item.entry))/tick):null;
 return {state:'ok',pnl,text:'Estimasi '+money(pnl)+(ticks!==null?' · '+ticks+' tick':'')};
}
// Values of the form → patch for modifyPositionLevels / modifyPendingOrder. Throws the first validation error.
export function readEditForm(item,{tp,sl,price}={}){
 const entry=price!==undefined&&price!==''&&price!==null?Number(price):Number(item.entry);
 const base={...item,entry};
 for(const [kind,v] of [['tp',tp],['sl',sl]]){const e=editEstimate(base,kind,v);if(e.state==='error')throw Error(e.text)}
 const patch={tp:parse(tp),sl:parse(sl)};
 if(item.kind==='order')patch.price=entry;
 return patch;
}

// opts: {item:{kind:'position'|'order', id, symbol, side, qty, entry, tp, sl, label}, format(price), mark,
//  tick, step(value,dir) → next value, onSave(patch) (throws on invalid), onCancel(), toast(msg,type)}
export function positionEditHtml(o){
 const it=o.item,fmtIn=v=>v===null||v===undefined?'':String(v);
 const row=(kind,label,value,cls)=>'<div class="pe-row '+cls+'" data-pe-row="'+kind+'"><div class="pe-row-head"><span class="pe-label">'+label+'</span>'+(kind==='price'?'':'<button type="button" class="pe-clear" data-pe-clear="'+kind+'" aria-label="Hapus '+label+'">Hapus</button>')+'</div>'
  +'<span class="stepper pe-stepper"><button type="button" class="step-btn" data-pe-step="'+kind+'" data-dir="-1" aria-label="'+label+' turun 1 tick">−</button>'
  +'<input type="number" inputmode="decimal" step="any" id="peInput-'+kind+'" data-pe-input="'+kind+'" placeholder="'+(kind==='price'?'Harga':'Opsional')+'" aria-label="'+label+'" value="'+esc(fmtIn(value))+'">'
  +'<button type="button" class="step-btn" data-pe-step="'+kind+'" data-dir="1" aria-label="'+label+' naik 1 tick">+</button></span>'
  +(kind==='price'?'':'<div class="pe-est" data-pe-est="'+kind+'"></div>')+'</div>';
 const side=it.side==='buy'?'LONG':'SHORT';
 return '<div id="positionEdit" class="position-edit" data-pe-id="'+esc(it.id)+'" data-pe-kind="'+esc(it.kind)+'">'
  +'<div class="pe-head"><strong>'+esc(it.label||'')+' <em class="'+(it.side==='buy'?'up':'down')+'">'+(it.kind==='order'?esc(it.typeLabel||side):side)+'</em> '+esc(it.qty)+'</strong>'
  +'<div class="pe-meta"><span>'+(it.kind==='order'?'Harga order':'Entry')+' <b data-pe-entry>'+esc(o.format(it.entry))+'</b></span><span>Harga sekarang <b>'+(finite(o.mark)?esc(o.format(o.mark)):'–')+'</b></span></div></div>'
  +(it.kind==='order'?row('price','Harga order',it.entry,'pe-price'):'')
  +row('tp','Take Profit (TP)',it.tp,'pe-tp')+row('sl','Stop Loss (SL)',it.sl,'pe-sl')
  +'<div class="pe-error hidden" role="alert"></div>'
  +'<div class="pe-actions"><button type="button" class="hub-btn" data-pe-cancel>Batal</button><button type="button" class="hub-btn primary" data-pe-save>Simpan</button></div></div>';
}
export function bindPositionEdit(root,o){
 const el=root.querySelector('#positionEdit');if(!el)return;
 const it=o.item,input=k=>el.querySelector('[data-pe-input="'+k+'"]');
 const current=()=>{const p=input('price');return {...it,entry:p&&p.value!==''?Number(p.value):it.entry}};
 const refresh=()=>{
  const base=current();
  const ent=el.querySelector('[data-pe-entry]');if(ent&&it.kind==='order'&&finite(base.entry))ent.textContent=o.format(base.entry);
  for(const k of ['tp','sl']){const est=editEstimate(base,k,input(k).value,{tick:o.tick});const box=el.querySelector('[data-pe-est="'+k+'"]');
   box.textContent=est.text;box.dataset.state=est.state;box.classList.toggle('up',est.state==='ok'&&est.pnl>=0);box.classList.toggle('down',est.state==='ok'&&est.pnl<0);
   el.querySelector('[data-pe-clear="'+k+'"]').disabled=input(k).value===''}
  el.querySelector('.pe-error').classList.add('hidden');
 };
 el.addEventListener('input',refresh);
 el.addEventListener('click',e=>{
  const step=e.target.closest('[data-pe-step]');
  if(step){const k=step.dataset.peStep,dir=Number(step.dataset.dir),inp=input(k),base=inp.value!==''?Number(inp.value):Number(current().entry);
   if(finite(base)){inp.value=String(o.step(base,dir))}refresh();return}
  const clear=e.target.closest('[data-pe-clear]');if(clear){input(clear.dataset.peClear).value='';refresh();return}
  if(e.target.closest('[data-pe-cancel]')){o.onCancel?.();return}
  if(e.target.closest('[data-pe-save]')){
   try{const patch=readEditForm(it,{tp:input('tp').value,sl:input('sl').value,price:input('price')?.value});o.onSave(patch)}
   catch(err){const box=el.querySelector('.pe-error');box.textContent=err.message;box.classList.remove('hidden');o.toast?.(err.message,'error')}
  }
 });
 refresh();
}
