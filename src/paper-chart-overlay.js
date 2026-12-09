// Live paper-trading chart overlay (Trading simulasi): position badge with TP/SL drag handles,
// TP/SL labels with price + estimated P&L + ×, drag-to-create and drag-to-modify (touch + mouse).
// The LWC price lines (chart.setPriceMarkers) stay the source of the coloured lines + axis labels;
// this layer only adds the interactive HTML on top. Chart pan/zoom is locked while a drag runs.
const esc=t=>String(t??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

// Group styledChartMarkers() output (entry/tp/sl rows carrying the position id) into one item per position.
export function overlayItems(markers,positions){
 const byId=new Map(positions.map(p=>[p.id,p])),out=new Map();
 for(const m of markers||[]){const p=byId.get(m.id);if(!p)continue;
  const it=out.get(p.id)||{id:p.id,side:p.side,qty:p.qty,entry:p.entry,tp:p.tp,sl:p.sl,entryLabel:'',tpPnl:'',slPnl:''};
  if(m.kind==='entry')it.entryLabel=m.label;else if(m.kind==='tp')it.tpPnl=m.pnl||'';else if(m.kind==='sl')it.slPnl=m.pnl||'';
  out.set(p.id,it)}
 return [...out.values()];
}
// Level text on the chart: "TP 3,775.00 (+$10.78)".
export function levelText(kind,priceText,pnl){return (kind==='tp'?'TP ':'SL ')+priceText+(pnl?' ('+pnl+')':'')}

// opts: {stage, chart, getItems()→overlayItems, isEnabled(), align()→'left'|'right', format(price), snap(price),
//  sideError(item,kind,price)→string|null, pnlFor(item,price)→'+$1.23', onSetLevel(id,kind,price) (throws),
//  onClearLevel(id,kind), onClosePosition(id), toast(msg,type), scaleWidth()→px}
export function mountPaperOverlay(o){
 const layer=document.createElement('div');layer.className='paper-ov';layer.setAttribute('aria-label','Posisi simulasi di chart');
 o.stage.appendChild(layer);
 let drag=null;
 const lockPan=on=>{try{o.chart.engine?.chart?.applyOptions({handleScroll:!on,handleScale:!on})}catch{}o.stage.classList.toggle('po-dragging',on)};
 const y=p=>{const v=o.chart.priceToCoordinate(p);return Number.isFinite(v)?v:null};
 const paneH=()=>o.stage.clientHeight-28; // time axis
 function render(){
  if(drag)return; // keep the dragged element stable; re-rendered on release
  const items=o.isEnabled()?o.getItems():[];
  if(!items.length){layer.innerHTML='';layer.classList.add('hidden');return}
  layer.classList.remove('hidden');
  const align=o.align?.()==='left'?'left':'right',edge=align==='left'?'left:8px':'right:'+((o.scaleWidth?.()||60)+6)+'px',h=paneH();
  const pos=v=>v===null||v<4||v>h-4?null:Math.round(v);
  let html='';
  for(const it of items){
   const ey=pos(y(it.entry));
   if(ey!==null)html+='<div class="po-badge po-el '+(it.side==='buy'?'po-long':'po-short')+'" data-po-id="'+esc(it.id)+'" style="top:'+ey+'px;'+edge+'">'
    +(it.tp===null?'<button type="button" class="po-handle po-handle-tp" data-po-create="tp" aria-label="Tarik untuk pasang TP">TP</button>':'')
    +(it.sl===null?'<button type="button" class="po-handle po-handle-sl" data-po-create="sl" aria-label="Tarik untuk pasang SL">SL</button>':'')
    +'<span class="po-label">'+esc(it.entryLabel)+'</span><button type="button" class="po-x" data-po-close aria-label="Tutup posisi">×</button></div>';
   for(const kind of ['tp','sl']){const lv=it[kind];if(lv===null||lv===undefined)continue;const ly=pos(y(lv));if(ly===null)continue;
    html+='<div class="po-level po-el po-'+kind+'" data-po-id="'+esc(it.id)+'" data-po-level="'+kind+'" style="top:'+ly+'px;'+edge+'" role="slider" aria-label="Geser '+kind.toUpperCase()+'" aria-valuenow="'+lv+'">'
     +'<span class="po-label">'+esc(levelText(kind,o.format(lv),kind==='tp'?it.tpPnl:it.slPnl))+'</span><button type="button" class="po-x" data-po-clear="'+kind+'" aria-label="Hapus '+kind.toUpperCase()+'">×</button></div>'}
  }
  layer.innerHTML=html;lastSig=sig();
 }
 function itemOf(el){const id=el.closest('[data-po-id]')?.dataset.poId;return o.getItems().find(x=>x.id===id)||null}
 function startDrag(e,item,kind,mode,source){
  e.preventDefault();e.stopPropagation();
  const r=o.stage.getBoundingClientRect();
  const line=document.createElement('div');line.className='po-preview po-'+kind;
  const tip=document.createElement('div');tip.className='po-tip po-'+kind;
  layer.append(line,tip);
  drag={item,kind,mode,source,rect:r,line,tip,price:mode==='modify'?item[kind]:null,err:null,startY:e.clientY,moved:false,pointerId:e.pointerId};
  try{source.setPointerCapture(e.pointerId)}catch{}
  lockPan(true);source.classList.add('po-active');
  move(e);
 }
 function move(e){
  if(!drag||e.pointerId!==drag.pointerId)return;
  e.preventDefault();
  const yy=Math.max(0,Math.min(drag.rect.height-28,e.clientY-drag.rect.top));
  if(Math.abs(e.clientY-drag.startY)>3)drag.moved=true;
  if(drag.mode==='modify'&&!drag.moved){place(y(drag.price)??yy);return}
  const raw=o.chart.coordinateToPrice(yy);if(!Number.isFinite(raw))return;
  const price=o.snap(raw),err=o.sideError(drag.item,drag.kind,price);
  drag.price=price;drag.err=err;place(yy);
 }
 function place(yy){
  const {line,tip,kind,price,err,item}=drag;
  line.style.top=Math.round(yy)+'px';line.classList.toggle('po-invalid',!!err);
  tip.classList.toggle('po-invalid',!!err);
  tip.textContent=err?err:levelText(kind,o.format(price),o.pnlFor(item,price));
  tip.style.top=Math.round(yy)+'px';
  if(drag.mode==='modify'){drag.source.style.top=Math.round(yy)+'px';drag.source.querySelector('.po-label').textContent=tip.textContent}
 }
 function end(e,cancel=false){
  if(!drag||(e&&e.pointerId!==drag.pointerId))return;
  const d=drag;drag=null;
  try{d.source.releasePointerCapture(d.pointerId)}catch{}
  d.line.remove();d.tip.remove();d.source.classList.remove('po-active');lockPan(false);
  if(!cancel&&(d.mode==='create'||d.moved)){
   if(d.err)o.toast?.(d.err,'error');
   else if(Number.isFinite(d.price)){try{o.onSetLevel(d.item.id,d.kind,d.price)}catch(err){o.toast?.(err.message,'error')}}
  }
  render();
 }
 layer.addEventListener('pointerdown',e=>{
  if(e.button!==undefined&&e.button!==0)return;
  const create=e.target.closest('[data-po-create]'),level=e.target.closest('[data-po-level]');
  if(e.target.closest('.po-x'))return; // × handled on click
  if(create){const it=itemOf(create);if(it)startDrag(e,it,create.dataset.poCreate,'create',create);return}
  if(level){const it=itemOf(level);if(it)startDrag(e,it,level.dataset.poLevel,'modify',level)}
 });
 layer.addEventListener('pointermove',move);
 layer.addEventListener('pointerup',e=>end(e));
 layer.addEventListener('pointercancel',e=>end(e,true));
 layer.addEventListener('lostpointercapture',e=>{if(drag&&e.pointerId===drag.pointerId)end(e)});
 layer.addEventListener('click',e=>{
  const x=e.target.closest('.po-x');if(!x)return;e.stopPropagation();const it=itemOf(x);if(!it)return;
  if(x.dataset.poClear)o.onClearLevel(it.id,x.dataset.poClear);else if(x.hasAttribute('data-po-close'))o.onClosePosition(it.id);
 });
 // Keep touch gestures that start on the overlay from reaching the chart.
 for(const t of ['touchstart','touchmove'])layer.addEventListener(t,e=>{if(e.target.closest('.po-el'))e.stopPropagation()},{passive:true});
 // Price-scale drags / autoscale move the lines without a time-range event: follow them per frame (cheap check).
 let lastSig='';
 const sig=()=>{const it=layer.childElementCount?o.getItems()[0]:null;return it?[y(it.entry),y(it.tp??it.entry),o.stage.clientWidth,o.stage.clientHeight].join(','):''};
 const frame=()=>{if(!drag&&layer.childElementCount){const s2=sig();if(s2!==lastSig){lastSig=s2;render()}}requestAnimationFrame(frame)};
 if(typeof requestAnimationFrame==='function')requestAnimationFrame(frame);
 return {render,isDragging:()=>!!drag,element:layer,cancel:()=>{if(drag)end(null,true)}};
}
