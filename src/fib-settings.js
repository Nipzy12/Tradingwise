// Fibonacci settings modal (tabs Corak / Koordinat / Visibilitas). Returns true when it handled the drawing type.
// Options are stored in d.fib (normalizeFib in drawing-model.js); style.extend / style.extendLeft, d.reverse and d.text stay
// where they were. Live preview via layer.previewEdit (no undo entry, not persisted); Batal / ×, backdrop, Android back
// revert through the modal cleanup hook; Ok commits once with layer.update (one undo step) and persists.
//
// Which options apply per type (FIB_SECTIONS):
//  fibo, fibExtension   : everything (trend line, level line, extend, level list + colours, one colour, background,
//                         reverse, price, value/percent, label position, text, font size, log scale)
//  fibChannel, fibFan   : level line, level list + colours, one colour, background, value/percent, font size
//  fibWedge             : level line, level list + colours, one colour, background
//  fibCircle, fibArc    : level line, level list + colours, one colour
//  fibTime, fibTrendTime: level line, multiplier list + colours, one colour, font size
//  fibSpiral, pitchfan  : line colour / style / width (no levels)
// Koordinat + Visibilitas apply to every type.
import {POINT_KEYS,TOOL_CATALOG,clone,normalizeStyle,normalizeFib,fibConfig,fibRowsFromLevels,FIB_TEXT_POS} from './drawing-model.js';
import {tabbedModalHtml,wireTabbedModal,visibilityTabHtml,readVisibilityTab,escHtml as esc} from './drawing-settings-shell.js';
import {inputPrice,priceStep} from './price-format.js';
import {getChartTimezone} from './chart-settings-store.js';
import {zonedInputValue,parseZonedInput} from './chart-settings-model.js';
const FULL='trend levelLine extend levels oneColor background reverse showPrice labelMode labelPos text fontSize log';
export const FIB_SECTIONS=Object.freeze({fibo:FULL,fibExtension:FULL,fibChannel:'levelLine levels oneColor background labelMode fontSize',fibFan:'levelLine levels oneColor background labelMode fontSize',fibWedge:'levelLine levels oneColor background',fibCircle:'levelLine levels oneColor',fibArc:'levelLine levels oneColor',fibTime:'levelLine levels oneColor fontSize',fibTrendTime:'levelLine levels oneColor fontSize',fibSpiral:'line',pitchfan:'line'});
export const FIB_SETTINGS_TYPES=new Set(Object.keys(FIB_SECTIONS));
export const fibSections=type=>new Set(String(FIB_SECTIONS[type]||'').split(' ').filter(Boolean));
const DASHES=[['solid','Solid'],['dashed','Putus-putus'],['dotted','Titik-titik']];
const EXTEND=[['none','Tidak ada'],['right','Perpanjang Garis ke Kanan'],['left','Perpanjang Garis ke Kiri'],['both','Perpanjang Keduanya']];
const H=[['left','Kiri'],['center','Tengah'],['right','Kanan']],V=[['top','Atas'],['middle','Tengah'],['bottom','Bawah']];
const TEXT_POS_LABEL={top:'Atas',middle:'Tengah',bottom:'Bawah',left:'kiri',center:'tengah',right:'kanan'};
// --- pure helpers (tested) -----------------------------------------------------------------------
const pad=x=>String(x).padStart(2,'0');
// <input type=datetime-local> value in the chart time zone (Chart Settings → Simbol → Zona waktu, default = device
// zone); drawings store UTC seconds.
export function localDateTimeInput(t,tz=getChartTimezone()){if(!Number.isFinite(t)||!Number.isFinite(new Date(t*1000).getTime()))return '';return zonedInputValue(t,tz,{seconds:true})}
export function parseLocalDateTime(s,tz=getChartTimezone()){return parseZonedInput(s,tz)}
// Untouched inputs keep the exact stored value (no rounding to display precision).
export function editedPrice(raw,original,symbol){return String(raw)===inputPrice(original,symbol)?original:(String(raw).trim()===''?NaN:Number(raw))}
export function editedTime(raw,original){return String(raw)===localDateTimeInput(original)?original:parseLocalDateTime(raw)}
export const extendMode=s=>s?.extend&&s?.extendLeft?'both':s?.extend?'right':s?.extendLeft?'left':'none';
export const extendStyle=m=>({extend:m==='right'||m==='both',extendLeft:m==='left'||m==='both'});
// Factory defaults for "Atur ulang": style, fib options and reverse as for a brand-new drawing without template.
export function factoryModel(type){return {style:normalizeStyle(type,{}),reverse:false,fib:normalizeFib({},type,undefined)}}
export function modelFromDrawing(d){return {style:normalizeStyle(d.type,d.style),reverse:d.reverse===true,text:d.text||'',fib:fibConfig(d)}}
// --- HTML ------------------------------------------------------------------------------------------
const opts=(list,value)=>list.map(([v,l])=>'<option value="'+v+'"'+(String(v)===String(value)?' selected':'')+'>'+esc(l)+'</option>').join('');
const row=(label,inner,cls='')=>'<div class="dset-row'+(cls?' '+cls:'')+'"><span class="dset-label">'+esc(label)+'</span>'+inner+'</div>';
const check=(key,on,text='')=>'<label class="dset-check"><input type="checkbox" data-f="'+key+'"'+(on?' checked':'')+'>'+(text?'<span>'+esc(text)+'</span>':'')+'</label>';
// data-init = value shown at open; reading an unchanged control keeps the stored raw value (null = follow drawing style).
const color=(key,value,init=value)=>'<input type="color" data-f="'+key+'" value="'+esc(value)+'" data-init="'+esc(init)+'" aria-label="Warna">';
const select=(key,list,value,label)=>'<select data-f="'+key+'" data-init="'+esc(value)+'" aria-label="'+esc(label||key)+'">'+opts(list,value)+'</select>';
export function corakHtml(type,m){
 const s=fibSections(type),f=m.fib,st=m.style,out=[],w4=Math.min(4,Math.max(1,Math.round(st.width))),widths=[1,2,3,4].map(w=>[w,w+'px']);
 if(s.has('line'))out.push(row('Garis',color('style.color',st.color)+select('style.dash',DASHES,st.dash,'Gaya garis')+select('style.width',widths,w4,'Ketebalan')));
 if(s.has('trend'))out.push(row('Garis tren',check('trend.show',f.trend.show)+color('trend.color',f.trend.color||st.color)+select('trend.dash',DASHES,f.trend.dash||st.dash,'Gaya garis tren')));
 if(s.has('levelLine'))out.push(row('Garis Level',select('levelLine.dash',DASHES,f.levelLine.dash||st.dash,'Gaya garis level')+select('levelLine.width',widths,f.levelLine.width||w4,'Ketebalan garis level')));
 if(s.has('extend'))out.push(row('Perpanjang',select('extend',EXTEND,extendMode(st),'Perpanjang')));
 if(s.has('levels')){
  const time=type==='fibTime'||type==='fibTrendTime',slots=time?10:15;
  out.push('<div class="dset-section">'+(time?'Daftar Pengali Waktu':'Daftar Rasio Level')+'</div><div class="fset-levels" data-levels>'+f.levels.map((r,i)=>'<div class="fset-level'+(i>=slots?' extra':'')+'" data-lv="'+i+'"'+(i>=slots?' title="Level tambahan dari drawing ini"':'')+'><input type="checkbox" data-lv-on'+(r.enabled?' checked':'')+' aria-label="Aktifkan level"><input type="number" step="any" min="-10" max="100" data-lv-val value="'+esc(String(r.value))+'" data-init="'+esc(String(r.value))+'" aria-label="Rasio level"><input type="color" data-lv-color value="'+esc(r.color)+'" aria-label="Warna level"></div>').join('')+'</div>');
 }
 if(s.has('oneColor'))out.push(row('Gunakan satu warna',check('oneColor',f.oneColor)+color('oneColorValue',f.oneColorValue||st.color)));
 if(s.has('background'))out.push(row('Latar',check('background',f.background)+'<input type="range" min="0" max="100" step="1" data-f="bgOpacity" value="'+Math.round(f.bgOpacity*100)+'" aria-label="Opasitas latar"><output data-bg-out>'+Math.round(f.bgOpacity*100)+'%</output>','fset-bg'));
 if(s.has('reverse'))out.push(row('Membalik',check('reverse',m.reverse)));
 if(s.has('showPrice'))out.push(row('Harga',check('showPrice',f.showPrice,'Tampilkan harga di label')));
 if(s.has('labelMode'))out.push(row('Level-Level',select('labelMode',[['value','Nilai'],['percent','Persen']],f.labelMode,'Format level')));
 if(s.has('labelPos'))out.push(row('Label',select('labelH',H,f.labelH,'Posisi horizontal')+select('labelV',V,f.labelV,'Posisi vertikal')));
 if(s.has('text'))out.push(row('Teks',check('showText',f.showText)+'<input type="text" data-f="text" maxlength="200" placeholder="Teks drawing" value="'+esc(m.text||'')+'">'+select('textPos',FIB_TEXT_POS.map(p=>{const [v,h]=p.split('-');return [p,TEXT_POS_LABEL[v]+' '+TEXT_POS_LABEL[h]]}),f.textPos,'Posisi teks'),'fset-text'));
 if(s.has('fontSize'))out.push(row('Ukuran Font',select('fontSize',Array.from({length:11},(_,i)=>[10+i,String(10+i)]),f.fontSize,'Ukuran font')));
 if(s.has('log'))out.push(row('Skala log',check('log',f.log,'Level Fib berbasis skala log')));
 return out.join('');
}
export function coordHtml(d,symbol){
 const n=TOOL_CATALOG[d.type]?.points||2,tz=getChartTimezone();
 return POINT_KEYS.slice(0,n).filter(k=>d[k]).map((k,i)=>row('Harga '+(i+1),'<input type="number" step="'+priceStep(symbol,d[k].price)+'" data-coord-price="'+k+'" value="'+esc(inputPrice(d[k].price,symbol))+'" aria-label="Harga '+(i+1)+'">')+row('Waktu '+(i+1),'<input type="datetime-local" step="1" data-coord-time="'+k+'" value="'+esc(localDateTimeInput(d[k].time))+'" aria-label="Waktu '+(i+1)+'">')).join('')
  +'<p class="settings-note">Waktu dalam zona waktu chart'+(tz?' ('+esc(tz)+')':'')+'. Kolom yang tidak diubah menyimpan nilai asli persis.</p>';
}
// --- read ------------------------------------------------------------------------------------------
const kept=(el,raw)=>el?(el.value===el.dataset.init?raw:el.value):raw;
// Reads the Corak panel into {style, reverse, text, fib}. base = the model the panel was rendered from.
export function readCorak(root,type,base,{strict=false}={}){
 const q=k=>root.querySelector('[data-f="'+k+'"]'),on=(k,dflt)=>{const el=q(k);return el?el.checked:dflt},val=(k,dflt)=>{const el=q(k);return el?el.value:dflt};
 const f=clone(base.fib),st={...base.style};
 if(q('style.color'))st.color=q('style.color').value;if(q('style.dash'))st.dash=q('style.dash').value;
 if(q('style.width')&&q('style.width').value!==q('style.width').dataset.init)st.width=Number(q('style.width').value);
 if(q('extend'))Object.assign(st,extendStyle(q('extend').value));
 f.trend={show:on('trend.show',f.trend.show),color:kept(q('trend.color'),f.trend.color),dash:kept(q('trend.dash'),f.trend.dash)};
 const lw=kept(q('levelLine.width'),f.levelLine.width);f.levelLine={dash:kept(q('levelLine.dash'),f.levelLine.dash),width:lw===null?null:Number(lw)};
 const rows=[...root.querySelectorAll('[data-lv]')];
 if(rows.length)f.levels=rows.map(r=>{const i=Number(r.dataset.lv),orig=base.fib.levels[i]||{},inp=r.querySelector('[data-lv-val]'),raw=inp.value.trim();let value=raw===inp.dataset.init&&Number.isFinite(orig.value)?orig.value:Number(raw);
  if(raw===''||!Number.isFinite(value)||value<-10||value>100){if(strict)throw Error('Rasio level tidak valid (−10 sampai 100)');value=Number.isFinite(orig.value)?orig.value:0}
  return {value,color:r.querySelector('[data-lv-color]').value,enabled:r.querySelector('[data-lv-on]').checked}});
 f.oneColor=on('oneColor',f.oneColor);f.oneColorValue=kept(q('oneColorValue'),f.oneColorValue);
 f.background=on('background',f.background);if(q('bgOpacity'))f.bgOpacity=Math.min(1,Math.max(0,Number(q('bgOpacity').value)/100));
 f.showPrice=on('showPrice',f.showPrice);f.labelMode=val('labelMode',f.labelMode);f.labelH=val('labelH',f.labelH);f.labelV=val('labelV',f.labelV);
 f.showText=on('showText',f.showText);f.textPos=val('textPos',f.textPos);if(q('fontSize'))f.fontSize=Number(q('fontSize').value);f.log=on('log',f.log);
 return {style:normalizeStyle(type,st),reverse:on('reverse',base.reverse),text:q('text')?q('text').value:base.text,fib:normalizeFib(f,type)};
}
export function readCoords(root,d,symbol,{strict=false}={}){
 const out={};
 for(const k of POINT_KEYS){const pi=root.querySelector('[data-coord-price="'+k+'"]'),ti=root.querySelector('[data-coord-time="'+k+'"]');if(!pi||!ti||!d[k])continue;
  const price=editedPrice(pi.value,d[k].price,symbol),time=editedTime(ti.value,d[k].time);
  if(!Number.isFinite(price)||!Number.isFinite(time)||time<=0){if(strict)throw Error('Koordinat harga/waktu tidak valid');continue}
  out[k]=price===d[k].price&&time===d[k].time?d[k]:{...d[k],price,time};
 }
 return out;
}
// --- modal -----------------------------------------------------------------------------------------
export function openFibSettings(layer,id,ctx){
 const live=layer.drawings.find(x=>x.id===id);if(!live||!FIB_SETTINGS_TYPES.has(live.type))return false;
 const {openModal,closeModal,toast}=ctx,original=clone(live),type=original.type,sym=layer.chart?.getSymbol?.();
 let base=modelFromDrawing(original),committed=false,previewed=false,frame=null;
 const html=tabbedModalHtml({id:'fibSettings',tabs:[{id:'corak',label:'Corak',html:'<div data-corak>'+corakHtml(type,base)+'</div>'},{id:'koordinat',label:'Koordinat',html:coordHtml(original,sym)},{id:'visibilitas',label:'Visibilitas',html:visibilityTabHtml(original.visibleTimeframes)}],footerMenu:[{id:'reset',label:'Atur ulang'},{id:'saveDefault',label:'Simpan default'}]});
 openModal(TOOL_CATALOG[type]?.label||'Fibonacci',html,body=>{
  const root=body.querySelector('.dset');
  const build=(strict=false)=>{
   const m=readCorak(root,type,base,{strict}),vis=readVisibilityTab(root,original.visibleTimeframes);
   if(vis===null&&strict)throw Error('Pilih minimal satu grup timeframe di Visibilitas');
   const next={...clone(original),...readCoords(root,original,sym,{strict}),style:m.style,text:m.text,fib:m.fib};
   if(['fibo','fibExtension'].includes(type)){next.reverse=m.reverse;const on=m.fib.levels.filter(r=>r.enabled).map(r=>r.value);if(on.length)next.levels=on}
   if(vis!==undefined&&vis!==null)next.visibleTimeframes=vis;
   return next;
  };
  const cancelFrame=()=>{if(frame){(globalThis.cancelAnimationFrame||clearTimeout)(frame);frame=null}};
  const preview=()=>{frame=null;try{if(layer.previewEdit(id,build()))previewed=true}catch{}};
  const schedule=()=>{const out=root.querySelector('[data-bg-out]'),r=root.querySelector('[data-f="bgOpacity"]');if(out&&r)out.textContent=r.value+'%';if(frame)return;frame=(globalThis.requestAnimationFrame||(f=>setTimeout(f,16)))(preview)};
  root.addEventListener('input',schedule);root.addEventListener('change',schedule);
  wireTabbedModal(body,{onAction:a=>{
   if(a==='reset'){base={...factoryModel(type),text:base.text};root.querySelector('[data-corak]').innerHTML=corakHtml(type,base);schedule();toast?.('Corak diatur ulang ke bawaan')}
   if(a==='saveDefault'){try{layer.saveTemplate(build(true));toast?.('Default disimpan untuk drawing '+(TOOL_CATALOG[type]?.label||type)+' baru','success')}catch(e){toast?.(e.message,'error')}}
  }});
  root.querySelector('[data-dset-cancel]').addEventListener('click',()=>closeModal());
  root.querySelector('[data-dset-ok]').addEventListener('click',()=>{
   let next;try{next=build(true)}catch(e){toast?.(e.message,'error');return}
   cancelFrame();layer.restoreEdit(original);
   if(!layer.update(id,next)){toast?.('Pengaturan tidak valid','error');return}
   committed=true;closeModal();toast?.('Fibonacci diperbarui','success');
  });
  return ()=>{cancelFrame();if(!committed&&previewed){layer.restoreEdit(original);layer.onChange?.()}};
 });
 return true;
}
export {fibRowsFromLevels};
