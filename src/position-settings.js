// Long / Short position settings modal (tabs Corak / Koordinat / Visibilitas — sama
// seperti Fibonacci di Tahap 2; tab Koordinat berisi harga entri/TP/SL + kalkulator
// risiko (R:R, nominal risiko $, ukuran lot). Returns true when it handled the type.
// Live preview edits layer.drawings in place (no undo entry); Ok restores the original and commits ONE layer.update()
// (one undo step, persisted). Batal / × / backdrop / Android back run the modal cleanup, which reverts the preview.
import {tabbedModalHtml,wireTabbedModal,visibilityTabHtml,readVisibilityTab,escHtml as esc} from './drawing-settings-shell.js';
import {clone,normalizeDrawing,normalizeStyle,TOOL_CATALOG} from './drawing-model.js';
import {normalizeRisk,normalizePositionStyle,positionMetrics,positionTick,priceFromTicks,ticksBetween,contractNote,currencyLabel,quoteOf,qtyDecimals,displayedRisk,STAT_KEYS,RISK_DEFAULTS,POS_STYLE_DEFAULTS} from './position-model.js';
import {inputPrice,displaySymbolPrice,fmtNum,priceStep,instrumentClass,decimalsOf,formatStep} from './price-format.js';
export const POSITION_TYPES=new Set(['long','short']);
const row=(label,html,cls='')=>'<div class="dset-row'+(cls?' '+cls:'')+'"><span class="dset-label">'+esc(label)+'</span>'+html+'</div>';
const numIn=(key,extra='')=>'<input type="number" inputmode="decimal" step="any" data-pos="'+key+'" '+extra+'>';
const color=(attr,key,label)=>'<input type="color" '+attr+'="'+key+'" aria-label="'+esc(label)+'">';
const check=(attr,key,label)=>'<label class="dset-check"><input type="checkbox" '+attr+'="'+key+'"><span>'+esc(label)+'</span></label>';
const pair=side=>'<div class="pos-pair"><label><span>Tick</span>'+numIn(side+'Ticks','min="0" step="1"')+'</label><label><span>Harga</span>'+numIn(side+'Price')+'</label></div>';
const ticksTxt=v=>String(Math.round(Number(v)||0));
const unitsTxt=v=>Number(Number(v).toFixed(6)).toLocaleString('en-US',{maximumFractionDigits:6});
function inputTab(sym){
 return row('Ukuran akun',numIn('account','min="0"')+'<span class="pos-unit">USD</span>')
  +row('Ukuran lot',numIn('lot','min="0" step="0.01"')+'<span class="pos-unit">lot</span>')
  +row('Risiko',numIn('riskValue','min="0"')+'<select data-pos="riskUnit" aria-label="Satuan risiko"><option value="USD">USD</option><option value="%">%</option></select>')
  +row('Harga entri',numIn('entry','step="'+priceStep(sym)+'"'))
  +row('Leverage',numIn('leverage','min="1" max="5000" step="1"')+'<span class="pos-unit">: 1</span>')
  +'<div class="dset-section">Level profit</div>'+pair('tp')
  +'<div class="dset-section">Level stop</div>'+pair('sl')
  +row('Kuantitas presisi','<select data-pos="qtyPrecision"><option value="default">Bawaan ('+qtyDecimals('default',sym)+' desimal)</option><option value="0">0</option><option value="1">1</option><option value="2">2</option></select>')
  +'<div class="pos-summary" id="posSummary" aria-live="polite"></div><div id="posContract"></div><p class="settings-note pos-note" id="posNote"></p>';
}
function corakTab(){
 return row('Garis',color('data-sty','color','Warna garis')+'<select data-sty="width" aria-label="Ketebalan garis">'+[1,2,3,4].map(v=>'<option value="'+v+'">'+v+' px</option>').join('')+'</select>')
  +row('Warna stop',color('data-pst','stopColor','Warna stop'))+row('Warna target',color('data-pst','targetColor','Warna target'))
  +row('Teks',color('data-pst','textColor','Warna teks')+'<select data-pst="fontSize" aria-label="Ukuran font">'+[10,11,12,13,14,16,18,20].map(v=>'<option value="'+v+'">'+v+'</option>').join('')+'</select>')
  +row('',check('data-pst','priceLabels','Label harga'))
  +'<div class="dset-section">Statistik</div><div class="pos-stats" role="group" aria-label="Statistik">'+STAT_KEYS.map(([k,l])=>check('data-stat',k,l)).join('')+'</div>'
  +row('',check('data-pst','compact','Mode statistik ringkas'))+row('',check('data-pst','alwaysStats','Selalu tampilkan statistik'));
}
const invalidText=t=>t==='long'?'TP harus di atas dan SL di bawah harga entri.':'TP harus di bawah dan SL di atas harga entri.';
export function openPositionSettings(layer,id,ctx){
 const live=layer.drawings.find(x=>x.id===id);if(!live||!POSITION_TYPES.has(live.type))return false;
 const {openModal,closeModal,toast}=ctx,sym=layer.chart?.getSymbol?.(),t=live.type,original=live;
 const work=clone(live);let committed=false;work.risk=normalizeRisk(work.risk);work.pos=normalizePositionStyle(work.pos);
 const html=tabbedModalHtml({id:'positionSettings',tabs:[{id:'corak',label:'Corak',html:corakTab()},{id:'koordinat',label:'Koordinat',html:inputTab(sym)},{id:'visibility',label:'Visibilitas',html:visibilityTabHtml(live.visibleTimeframes)}],footerMenu:[{id:'reset',label:'Atur ulang'},{id:'saveDefault',label:'Simpan default'}]});
 openModal(TOOL_CATALOG[t]?.label||'Posisi',html,body=>{
  const root=body.querySelector('#positionSettings'),q=s=>root.querySelector(s),P=k=>q('[data-pos="'+k+'"]');
  const metrics=()=>positionMetrics(work,{symbol:sym,rate:layer.chart?.candles?.at?.(-1)?.close}),tickOf=()=>positionTick(sym,work.a.price);
  const setVal=(el,v,skip)=>{if(el&&el!==skip&&el.value!==String(v))el.value=String(v)};
  const preview=()=>{const fixed=normalizeDrawing(work,layer.chart.candles);if(!fixed)return false;layer.drawings=layer.drawings.map(x=>x.id===id?fixed:x);layer.render();return true};
  function refresh(skip){
   const m=metrics(),r=work.risk,{tick,source}=tickOf(),ccy=currencyLabel(sym),{quote}=quoteOf(sym);
   setVal(P('account'),r.account,skip);setVal(P('riskUnit'),r.riskUnit,skip);setVal(P('leverage'),r.leverage,skip);setVal(P('qtyPrecision'),String(r.qtyPrecision),skip);
   if(m){setVal(P('lot'),m.lots.toFixed(m.qtyDecimals),skip);setVal(P('riskValue'),fmtNum(displayedRisk(m),2),skip)}else{setVal(P('lot'),r.lot,skip);setVal(P('riskValue'),r.riskValue,skip)}
   setVal(P('tpTicks'),ticksTxt(ticksBetween(work.a.price,work.b.price,tick)),skip);setVal(P('slTicks'),ticksTxt(ticksBetween(work.a.price,work.c.price,tick)),skip);
   const sum=q('#posSummary');sum.classList.toggle('invalid',!m);
   if(!m)sum.textContent='Posisi tidak valid: '+invalidText(t);
   else{const money=v=>(v>0?'+':'')+fmtNum(v,2)+' '+ccy,cls=instrumentClass(sym),unit=cls==='forex'||cls==='jpy'?'unit':cls==='crypto'?'koin':['gold','silver','metal'].includes(cls)?'oz':'unit';
    sum.innerHTML='<div><span>Kuantitas</span><b data-pos-out="qty">'+esc(m.lots.toFixed(m.qtyDecimals))+' lot</b><small>'+esc(unitsTxt(m.units))+' '+unit+'</small></div><div><span>P/L di TP</span><b class="pos-up" data-pos-out="tp">'+esc(money(m.targetPnL))+'</b></div><div><span>P/L di SL</span><b class="pos-down" data-pos-out="sl">'+esc(money(m.stopPnL))+'</b></div><div><span>Risiko aktual</span><b>'+esc(fmtNum(m.actualRisk,2)+' '+ccy)+'</b><small>'+esc(fmtNum(m.actualRiskPercent,2))+'% akun</small></div><div><span>Rasio R/R</span><b data-pos-out="rr">'+esc(fmtNum(m.rr,2))+'</b></div><div><span>Margin</span><b data-pos-out="margin">'+esc(fmtNum(m.margin,2)+' '+ccy)+'</b><small>leverage 1:'+esc(fmtNum(m.leverage,0))+'</small></div>'+(m.lots<=0?'<p class="pos-warn">Lot di bawah presisi kuantitas: naikkan risiko atau presisi.</p>':'')}
   const legacy=work.risk.contract;
   q('#posContract').innerHTML=legacy!==undefined?'<p class="pos-warn">Ukuran kontrak dari versi lama: '+esc(unitsTxt(legacy))+' unit/lot (standar instrumen: '+esc(contractNote(sym))+'). <button type="button" class="mini-btn" data-pos-contract-reset>Pakai standar instrumen</button></p>':'';
   q('[data-pos-contract-reset]')?.addEventListener('click',()=>{delete work.risk.contract;refresh();preview()});
   const cur=ccy==='USD'?(quote==='JPY'?'P/L dalam USD (dikonversi dari JPY memakai harga pasangan saat ini).':'P/L dalam USD.'):'P/L '+esc(ccy)+' = dalam mata uang quote, tanpa konversi ke USD (ukuran akun & risiko USD dianggap mata uang itu).';
   q('#posNote').innerHTML='Tick = langkah harga minimum: <b data-pos-out="tick">'+esc(formatStep(tick,decimalsOf(tick)??undefined))+'</b> ('+(source==='instrument'?'tick instrumen':'presisi harga simbol')+'). Kontrak: '+esc(legacy!==undefined?unitsTxt(legacy)+' unit/lot (versi lama)':contractNote(sym))+'. '+cur+' Mengubah Risiko menghitung ulang ukuran lot dari jarak stop (dibulatkan ke bawah); mengubah Ukuran lot menghitung ulang risiko. Estimasi tanpa spread, komisi, swap, dan batas lot broker.';
  }
  function fill(){
   setVal(P('entry'),inputPrice(work.a.price,sym));setVal(P('tpPrice'),inputPrice(work.b.price,sym));setVal(P('slPrice'),inputPrice(work.c.price,sym));
   const s=normalizeStyle(t,work.style),p=work.pos;q('[data-sty="color"]').value=s.color;q('[data-sty="width"]').value=String(Math.max(1,Math.min(4,s.width)));
   for(const k of ['stopColor','targetColor','textColor'])q('[data-pst="'+k+'"]').value=p[k];q('[data-pst="fontSize"]').value=String(p.fontSize);
   for(const k of ['priceLabels','compact','alwaysStats'])q('[data-pst="'+k+'"]').checked=p[k];for(const [k] of STAT_KEYS)q('[data-stat="'+k+'"]').checked=p.stats[k];
   refresh();
  }
  function readStyle(){
   work.style=normalizeStyle(t,{...work.style,color:q('[data-sty="color"]').value,width:Number(q('[data-sty="width"]').value)});
   const p={...work.pos,stats:{}};for(const k of ['stopColor','targetColor','textColor'])p[k]=q('[data-pst="'+k+'"]').value;p.fontSize=Number(q('[data-pst="fontSize"]').value);
   for(const k of ['priceLabels','compact','alwaysStats'])p[k]=q('[data-pst="'+k+'"]').checked;for(const [k] of STAT_KEYS)p.stats[k]=q('[data-stat="'+k+'"]').checked;
   work.pos=normalizePositionStyle(p);preview();
  }
  const num=el=>{const v=Number(el.value);return el.value!==''&&Number.isFinite(v)?v:null};
  root.addEventListener('input',e=>{
   const el=e.target,k=el.dataset?.pos;
   if(!k){if(el.dataset?.sty||el.dataset?.pst||el.dataset?.stat)readStyle();return}
   if(k==='riskUnit'||k==='qtyPrecision')return; // selects: handled on change
   const v=num(el),r=work.risk;if(v===null)return;const {tick}=tickOf();
   if(k==='account')r.account=Math.max(0,v);
   else if(k==='lot'){r.lot=Math.max(0,v);r.sizing='lot'}
   else if(k==='riskValue'){r.riskValue=Math.max(0,v);r.sizing='risk'}
   else if(k==='leverage')r.leverage=Math.max(1,v);
   else if(k==='entry')work.a={...work.a,price:v};
   else if(k==='tpTicks'){work.b={...work.b,price:priceFromTicks(work.a.price,v,tick,{type:t,side:'tp',symbol:sym})};setVal(P('tpPrice'),inputPrice(work.b.price,sym))}
   else if(k==='slTicks'){work.c={...work.c,price:priceFromTicks(work.a.price,v,tick,{type:t,side:'sl',symbol:sym})};setVal(P('slPrice'),inputPrice(work.c.price,sym))}
   else if(k==='tpPrice')work.b={...work.b,price:v};
   else if(k==='slPrice')work.c={...work.c,price:v};
   work.risk=normalizeRisk(r);refresh(el);preview();
  });
  root.addEventListener('change',e=>{
   const el=e.target,k=el.dataset?.pos,r=work.risk;
   if(k==='riskUnit'){const m=metrics(),amount=r.sizing==='risk'?(r.riskUnit==='%'?r.account*r.riskValue/100:r.riskValue):m?.actualRisk;r.riskUnit=el.value==='USD'?'USD':'%';if(r.sizing==='risk'&&Number.isFinite(amount))r.riskValue=r.riskUnit==='%'?(r.account?amount/r.account*100:0):amount;work.risk=normalizeRisk(r);refresh();preview();return}
   if(k==='qtyPrecision'){r.qtyPrecision=el.value==='default'?'default':Number(el.value);work.risk=normalizeRisk(r);refresh();preview();return}
   if(k)refresh();else if(el.dataset?.sty||el.dataset?.pst||el.dataset?.stat)readStyle();
  });
  wireTabbedModal(body,{onAction:a=>{
   if(a==='reset'){const keep=work.risk.contract;work.risk=normalizeRisk({...RISK_DEFAULTS});if(keep!==undefined)work.risk.contract=keep;work.pos=normalizePositionStyle({...POS_STYLE_DEFAULTS,stats:{...POS_STYLE_DEFAULTS.stats}});work.style=normalizeStyle(t,{});fill();preview();toast?.('Pengaturan diatur ulang · tekan Ok untuk menyimpan')}
   if(a==='saveDefault'){const fixed=normalizeDrawing(work,layer.chart.candles);if(!fixed){toast?.('Posisi belum valid: '+invalidText(t),'error');return}const tpl={...fixed,risk:{...fixed.risk}};delete tpl.risk.contract;layer.saveTemplate(tpl);toast?.('Default '+(TOOL_CATALOG[t]?.label||'posisi')+' disimpan untuk posisi baru','success')}
  }});
  root.querySelector('[data-dset-cancel]').addEventListener('click',()=>closeModal());
  root.querySelector('[data-dset-ok]').addEventListener('click',()=>{
   const vis=readVisibilityTab(root,original.visibleTimeframes);if(vis===null){toast?.('Pilih minimal satu grup timeframe di Visibilitas','error');return}
   const next=normalizeDrawing({...work,visibleTimeframes:vis===undefined?original.visibleTimeframes:vis},layer.chart.candles);
   if(!next){toast?.('Posisi tidak valid: '+invalidText(t),'error');return}
   layer.drawings=layer.drawings.map(x=>x.id===id?original:x);committed=true;
   if(!layer.update(id,next)){committed=false;toast?.('Objek tidak tersedia','error');return}
   closeModal();toast?.('Posisi diperbarui','success');
  });
  fill();
  return ()=>{if(committed)return;if(layer.drawings.some(x=>x.id===id)){layer.drawings=layer.drawings.map(x=>x.id===id?original:x);layer.render()}};
 });
 return true;
}
