// Tradingwise mobile drawing (<=760px): crosshair-cursor placement, drawing-mode toolbar,
// floating settings toolbar for the selected drawing. Desktop (mouse) shares the floating settings toolbar,
// the selection axis highlights and a hover crosshair with price/time labels; cursor placement stays mobile-only.
import {TOOL_CATALOG,POINT_KEYS,isVariablePath,anchor,normalizeStyle,stepSeconds,visibleOnTimeframe} from './drawing-model.js';
import {normalizePositionStyle} from './position-model.js';
import {positionBox} from './position-render.js';
import {autoDetect,flipPatch,canFlip,NON_TIME_MESSAGE} from './auto-detect.js';
import {autoDetectSubmenuHtml} from './auto-fibo-panel.js';
import {normalizeTf,shortLabel,isSyntheticTf} from './timeframes.js';
import {placementPlan,placementStatus,moveCursor,isTap,snapToBar,selectionControls,moreMenu,LINE_WIDTHS,LINE_DASHES,SWATCHES,TAP_SLOP,normalizeBarPosition,barRatio,barFromRatio,defaultBarPosition,clampBar,formatAxisTime,EXTEND_LEFT_TOOLS} from './mobile-drawing-model.js';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const r1=x=>Number.isFinite(x)?Math.round(x*10)/10:0;
const icon=id=>'<svg aria-hidden="true"><use href="#'+esc(id)+'"/></svg>';
const dashArray=d=>d==='dashed'?'6 4':d==='dotted'?'1.5 3.5':'none';
const ACCENT='#2962ff';

export function mountMobileDrawing({layer,chart,ui,isMobile,openPicker,openObjects,toggleFocus,toast,autoDetect:autoCtl=null}){
 const stage=$('chartStage'),cur=$('mobileDrawCursor'),banner=$('mobileDrawBanner'),bar=$('mobileDrawBar'),pop=$('mobileDrawPop'),modeBar=$('mobileDrawModeBar'),app=$('app');
 if(!stage||!cur||!banner||!bar||!pop||!modeBar)return null;
 const st={hover:null,hoverFrame:0,active:false,tool:null,placed:[],cursor:null,moved:false,pointers:new Map(),touch:null,pinch:null,hadPinch:false,lastTool:'trend',popKind:null,barKey:'',barFor:null,drag:null,history:null,token:0};
 const mobile=()=>Boolean(isMobile());
 const selected=()=>layer.tool==='pointer'?layer.drawings.find(d=>d.id===layer.selected)||null:null;
 const drawMode=()=>mobile()&&(st.active||Boolean(selected())||layer.tool==='eraser'||placementPlan(layer.tool).mode==='freehand');

 // ---------- cursor -> chart anchor (with magnet) ----------
 function cursorAnchor(){
  if(!st.cursor||!layer.ready||!chart.candles.length)return null;
  let {x,y}=st.cursor,logical=chart.coordinateToLogical(x),price=chart.coordinateToPrice(y);
  if(logical===null||price===null||!Number.isFinite(logical)||!Number.isFinite(price))return null;
  if(layer.magnet){
   const i=Math.round(logical),c=chart.candles[i];
   if(c){const hit=snapToBar(y,[c.open,c.high,c.low,c.close].filter(Number.isFinite).map(p=>({price:p,y:chart.priceToCoordinate(p)})),layer.magnetMode);
    if(hit){logical=i;price=hit.price;const sx=chart.logicalToCoordinate(i);if(Number.isFinite(sx))x=sx;y=hit.y}}
  }
  return {anchor:anchor(chart.candles,logical,price),x,y,price};
 }
 function preview(){
  if(!st.active){layer.preview=null;return}
  const c=cursorAnchor(),plan=placementPlan(st.tool);if(!c){layer.preview=null;return}
  let pts=[...st.placed,c.anchor];if(!plan.variable)pts=pts.slice(0,plan.points);
  layer.preview=(plan.points>1||plan.variable)&&!st.placed.length?null:layer.make(st.tool,pts);
 }
 function refresh(){preview();layer.render()}
 const placing=()=>!mobile()&&layer.tool!=='pointer'&&placementPlan(layer.tool).mode==='cursor';
 // Desktop: the mouse is the cursor. Show a crosshair with price/time labels (same magnet snap as placement).
 layer.svg.addEventListener('pointermove',e=>{
  if(mobile()||e.pointerType!=='mouse'||!placing()){if(st.hover){st.hover=null;overlay()}return}
  const a=layer.fromEvent(e),q=a&&layer.point(a);st.hover=a&&q?{anchor:a,x:q.x,y:q.y}:null;
  if(!st.hoverFrame)st.hoverFrame=requestAnimationFrame(()=>{st.hoverFrame=0;overlay()});
 });
 layer.svg.addEventListener('pointerleave',()=>{if(st.hover){st.hover=null;overlay()}});

 // ---------- placement lifecycle ----------
 function start(tool){
  st.active=true;st.tool=tool;st.lastTool=tool;st.placed=[];st.moved=false;st.pointers.clear();st.touch=null;st.pinch=null;
  const b=layer.bounds();st.cursor={x:r1(b.right*.5),y:r1(b.bottom*.45)};closePop();refresh();
 }
 function end(){if(!st.active)return;st.active=false;st.placed=[];st.pointers.clear();st.touch=null;st.pinch=null;layer.preview=null}
 function place(){
  const c=cursorAnchor();if(!c){toast?.('Kursor di luar area chart');return}
  const plan=placementPlan(st.tool);
  if(plan.variable){
   const last=st.placed.at(-1),q=last&&layer.point(last);
   if(q&&Math.hypot(q.x-c.x,q.y-c.y)<=TAP_SLOP)return;
   st.placed.push(c.anchor);st.moved=false;if(st.placed.length>=plan.max){commit();return}refresh();return;
  }
  st.placed.push(c.anchor);st.moved=false;
  if(st.placed.length>=plan.points)commit();else refresh();
 }
 function commit(){
  const tool=st.tool,points=[...st.placed];if(!points.length)return;
  st.placed=[];st.moved=false;layer.preview=null;
  layer.commitPlacement(points);
  if(layer.tool===tool&&st.active){st.placed=[];refresh()}
 }
 function onTool(){
  layer.touchUi=mobile();
  if(!mobile()){end();if(!placing())st.hover=null;overlay();sync();return}
  const plan=placementPlan(layer.tool);
  if(plan.mode==='cursor'){if(!st.active||st.tool!==layer.tool)start(layer.tool)}
  else end();
  if(plan.mode==='freehand')st.lastTool=layer.tool;
  overlay();sync();
 }

 // ---------- touch handling while placing (called by DrawingLayer before its own handlers) ----------
 const dist=()=>{const [a,b]=[...st.pointers.values()];return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0};
 layer.interceptor=(e,phase)=>{
  if(!st.active||!mobile())return false;
  if(phase==='down'){
   if(e.pointerType==='mouse'&&e.button!==0)return true;
   e.preventDefault();e.stopPropagation();try{layer.svg.setPointerCapture(e.pointerId)}catch{}
   st.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
   if(st.pointers.size>=2){st.touch=null;st.hadPinch=true;st.pinch={d:dist()};return true}
   st.touch={id:e.pointerId,fx:e.clientX,fy:e.clientY,cx:st.cursor.x,cy:st.cursor.y,t:performance.now(),moved:false};return true;
  }
  if(phase==='move'){
   if(!st.pointers.has(e.pointerId))return true;
   e.preventDefault();st.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
   if(st.pinch&&st.pointers.size>=2){const d=dist();if(st.pinch.d>0&&d>0){const f=d/st.pinch.d;if(Math.abs(f-1)>.03){chart.zoomBy(f);st.pinch.d=d;refresh()}}return true}
   const t=st.touch;if(!t||t.id!==e.pointerId)return true;
   if(!t.moved&&Math.hypot(e.clientX-t.fx,e.clientY-t.fy)>TAP_SLOP)t.moved=true;
   if(t.moved){st.cursor=moveCursor({x:t.cx,y:t.cy},{x:t.fx,y:t.fy},{x:e.clientX,y:e.clientY},layer.bounds());st.moved=true;refresh()}
   return true;
  }
  const t=st.touch;st.pointers.delete(e.pointerId);try{layer.svg.releasePointerCapture(e.pointerId)}catch{}
  if(phase==='up'&&t&&t.id===e.pointerId&&!t.moved&&!st.hadPinch&&isTap({x:t.fx,y:t.fy},{x:e.clientX,y:e.clientY},performance.now()-t.t))place();
  if(t&&t.id===e.pointerId)st.touch=null;
  if(st.pointers.size<2)st.pinch=null;
  if(!st.pointers.size)st.hadPinch=false;
  if(phase==='up'||phase==='cancel'){e.preventDefault?.();e.stopPropagation?.()}
  return true;
 };

 // ---------- overlay: cursor crosshair + axis labels, selection ranges ----------
 function axisPrice(parts,y,text,{right,w},fill,fg){parts.push('<rect x="'+r1(right)+'" y="'+r1(y-10)+'" width="'+r1(Math.max(0,w-right))+'" height="20" rx="2" fill="'+fill+'"/><text x="'+r1(right+5)+'" y="'+r1(y+4)+'" font-size="11" font-family="-apple-system,Roboto,Arial,sans-serif" fill="'+fg+'">'+esc(text)+'</text>')}
 function axisTime(parts,x,text,{right,bottom,h},fill,fg){const tw=text.length*6.1+12,th=Math.max(18,Math.min(24,h-bottom-2)),left=Math.max(0,Math.min(right-tw,x-tw/2));parts.push('<rect x="'+r1(left)+'" y="'+r1(bottom+1)+'" width="'+r1(tw)+'" height="'+r1(th)+'" rx="2" fill="'+fill+'"/><text x="'+r1(left+6)+'" y="'+r1(bottom+1+th/2+4)+'" font-size="11" font-family="-apple-system,Roboto,Arial,sans-serif" fill="'+fg+'">'+esc(text)+'</text>')}
 function anchorsOf(d){
  if(!d)return [];
  const list=isVariablePath(d.type)||d.type==='brush'||d.type==='highlighter'?(d.points||[]):TOOL_CATALOG[d.type]?.points===1?[d.a]:POINT_KEYS.map(k=>d[k]).filter(Boolean);
  return list.map(p=>({p,q:layer.point(p)})).filter(x=>x.q);
 }
 const clock=()=>stepSeconds(chart.candles)<86400; // daily+ bars: date only
 function overlay(){
  const b=layer.bounds();cur.setAttribute('viewBox','0 0 '+b.w+' '+b.h);cur.setAttribute('width',b.w);cur.setAttribute('height',b.h);
  const parts=[];
  if(mobile()&&st.active&&!layer.hidden){
   const c=cursorAnchor();
   if(c){
    parts.push('<g stroke="'+ACCENT+'" stroke-width="1" stroke-dasharray="5 4" opacity=".95"><line x1="'+r1(c.x)+'" y1="0" x2="'+r1(c.x)+'" y2="'+r1(b.bottom)+'"/><line x1="0" y1="'+r1(c.y)+'" x2="'+r1(b.right)+'" y2="'+r1(c.y)+'"/></g>');
    parts.push('<circle cx="'+r1(c.x)+'" cy="'+r1(c.y)+'" r="5" fill="'+ACCENT+'" stroke="#fff" stroke-width="1.5"/>');
    axisPrice(parts,c.y,chart.formatPrice(c.price),b,'#363a45','#ffffff');
    axisTime(parts,c.x,formatAxisTime(c.anchor.time,clock()),b,'#363a45','#ffffff');
   }
   for(const p of st.placed){const q=layer.point(p);if(q)parts.push('<circle cx="'+r1(q.x)+'" cy="'+r1(q.y)+'" r="4" fill="'+ACCENT+'"/>')}
  }else if(!mobile()&&st.hover&&placing()&&!layer.hidden){
   const c=st.hover;
   parts.push('<g stroke="'+ACCENT+'" stroke-width="1" stroke-dasharray="5 4" opacity=".9"><line x1="'+r1(c.x)+'" y1="0" x2="'+r1(c.x)+'" y2="'+r1(b.bottom)+'"/><line x1="0" y1="'+r1(c.y)+'" x2="'+r1(b.right)+'" y2="'+r1(c.y)+'"/></g>');
   parts.push('<circle cx="'+r1(c.x)+'" cy="'+r1(c.y)+'" r="3.5" fill="'+ACCENT+'" stroke="#fff" stroke-width="1"/>');
   axisPrice(parts,c.y,chart.formatPrice(c.anchor.price),b,'#363a45','#ffffff');
   axisTime(parts,c.x,formatAxisTime(c.anchor.time,clock()),b,'#363a45','#ffffff');
   for(const p of layer.pending?.anchors||[]){const q=layer.point(p);if(q)parts.push('<circle cx="'+r1(q.x)+'" cy="'+r1(q.y)+'" r="4" fill="'+ACCENT+'"/>')}
  }else if(!layer.hidden){
   const hov=layer.tool==='pointer'&&layer.hover?layer.drawings.find(x=>x.id===layer.hover&&(x.type==='long'||x.type==='short')):null,d=selected()||hov;
   if(d&&!d.hidden&&(d.type==='long'||d.type==='short')){
    // Position: TP (target colour), entry (grey) and SL (stop colour) price labels + tinted zones on the price axis.
    const pos=normalizePositionStyle(d.pos),qa=layer.point(d.a),qb=layer.point(d.b),qc=layer.point(d.c);
    if(qa&&qb&&qc&&visibleOnTimeframe(d,layer.getTimeframe?.())){
     const {start,end}=positionBox(qa,qb),clip=y=>Math.max(0,Math.min(b.bottom,y));
     if(pos.priceLabels){
      for(const [q,fill] of [[qb,pos.targetColor],[qc,pos.stopColor]]){const y0=clip(Math.min(qa.y,q.y)),y1=clip(Math.max(qa.y,q.y));if(y1-y0>1)parts.push('<rect data-pos-axis-zone x="'+r1(b.right)+'" y="'+r1(y0)+'" width="'+r1(b.w-b.right)+'" height="'+r1(y1-y0)+'" fill="'+fill+'" fill-opacity=".22"/>')}
      for(const [q,price,fill,kind] of [[qb,d.b.price,pos.targetColor,'tp'],[qa,d.a.price,'#787b86','entry'],[qc,d.c.price,pos.stopColor,'sl']])if(q.y>=0&&q.y<=b.bottom){parts.push('<g data-pos-axis="'+kind+'">');axisPrice(parts,q.y,chart.formatPrice(price),b,fill,'#ffffff');parts.push('</g>')}
     }
     const x0=Math.max(0,start),x1=Math.min(b.right,end);if(x1-x0>1)parts.push('<rect x="'+r1(x0)+'" y="'+r1(b.bottom)+'" width="'+r1(x1-x0)+'" height="'+r1(b.h-b.bottom)+'" fill="'+ACCENT+'" fill-opacity=".28"/>');
     if(selected()===d)for(const [x,t] of [[start,d.a.time],[end,d.b.time]])if(x>=0&&x<=b.right)axisTime(parts,x,formatAxisTime(t,clock()),b,ACCENT,'#ffffff');
    }
   }else if(d&&!d.hidden){
    const pts=anchorsOf(d);
    if(pts.length){
     const ys=pts.map(x=>x.q.y),xs=pts.map(x=>x.q.x),y0=Math.min(...ys),y1=Math.max(...ys),x0=Math.min(...xs),x1=Math.max(...xs);
     if(y1-y0>1)parts.push('<rect x="'+r1(b.right)+'" y="'+r1(y0)+'" width="'+r1(b.w-b.right)+'" height="'+r1(y1-y0)+'" fill="'+ACCENT+'" fill-opacity=".28"/>');
     if(x1-x0>1)parts.push('<rect x="'+r1(Math.max(0,x0))+'" y="'+r1(b.bottom)+'" width="'+r1(Math.min(b.right,x1)-Math.max(0,x0))+'" height="'+r1(b.h-b.bottom)+'" fill="'+ACCENT+'" fill-opacity=".28"/>');
     const seen=new Set();
     for(const {p,q} of pts){const k=Math.round(q.y);if(seen.has(k))continue;seen.add(k);if(q.y>=0&&q.y<=b.bottom)axisPrice(parts,q.y,chart.formatPrice(p.price),b,ACCENT,'#ffffff')}
     const byX=[...pts].sort((m,n)=>m.q.x-n.q.x),ends=byX.length>1&&x1-x0>1?[byX[0],byX.at(-1)]:[byX[0]];
     if(!['horizontal','horizontalRay','liquidity'].includes(d.type))for(const {p,q} of ends)if(q.x>=0&&q.x<=b.right)axisTime(parts,q.x,formatAxisTime(p.time,clock()),b,ACCENT,'#ffffff');
    }
   }
  }
  cur.innerHTML=parts.join('');
 }

 // ---------- banner ----------
 function syncBanner(){
  const show=mobile()&&layer.tool!=='pointer';banner.classList.toggle('hidden',!show);if(!show)return;
  const s=st.active?placementStatus(st.tool,st.placed.length,st.moved):placementStatus(layer.tool);
  $('mobileDrawStep').textContent=s?.pill||'';$('mobileDrawStep').classList.toggle('hidden',!s?.pill);
  $('mobileDrawText').textContent=s?.text||'';
  $('mobileDrawFinish').classList.toggle('hidden',!s?.canFinish);
 }
 banner.addEventListener('pointerdown',e=>e.stopPropagation());
 $('mobileDrawCancel').onclick=()=>{layer.setTool('pointer')};
 $('mobileDrawFinish').onclick=()=>{if(st.active&&placementPlan(st.tool).variable&&st.placed.length>=2)commit()};

 // ---------- drawing-mode bottom toolbar ----------
 function syncModeBar(){
  const on=drawMode();app.classList.toggle('mobile-draw-active',on);
  if(!on)return;
  const d=selected(),tool=st.active?st.tool:layer.tool!=='pointer'?layer.tool:d?.type||st.lastTool,ic=TOOL_CATALOG[tool]?.icon||'i-trend';
  const tb=modeBar.querySelector('[data-draw-mode="tool"]');const use=tb.querySelector('use');if(use.getAttribute('href')!=='#'+ic)use.setAttribute('href','#'+ic);
  tb.title=(TOOL_CATALOG[tool]?.label||'Alat gambar')+' · ganti alat';tb.setAttribute('aria-label',tb.title);
  for(const [k,v] of [['magnet',layer.magnet],['lock',layer.lockAll],['hide',layer.hidden]]){const el=modeBar.querySelector('[data-draw-mode="'+k+'"]');el.classList.toggle('active',v);el.setAttribute('aria-pressed',String(v))}
  modeBar.querySelector('[data-draw-mode="magnet"]').title='Magnet: '+layer.magnetMode;
  const eye=modeBar.querySelector('[data-draw-mode="hide"] use');eye.setAttribute('href',layer.hidden?'#i-eye-off':'#i-eye');
 }
 modeBar.addEventListener('click',e=>{
  const k=e.target.closest('[data-draw-mode]')?.dataset.drawMode;if(!k)return;
  if(k==='tool'){closePop();openPicker?.()}
  else if(k==='magnet'){layer.cycleMagnet();refresh()}
  else if(k==='lock'){layer.lockAll=!layer.lockAll;layer.syncControls();toast?.(layer.lockAll?'Semua drawing dikunci':'Kunci drawing dibuka');layer.render()}
  else if(k==='hide'){layer.hidden=!layer.hidden;layer.syncControls();closePop();toast?.(layer.hidden?'Semua drawing disembunyikan':'Drawing ditampilkan');layer.render()}
  else if(k==='objects'){closePop();openObjects?.()}
  else if(k==='focus'){toggleFocus?.();setTimeout(()=>layer.render(),60)}
  sync();
 });

 // ---------- floating settings toolbar ----------
 const stageBox=()=>({w:stage.clientWidth,h:stage.clientHeight});
 const prefKey=()=>mobile()?'mobileDrawBar':'desktopDrawBar'; // separate remembered positions per layout
 const barBox=()=>({w:bar.offsetWidth||300,h:bar.offsetHeight||44});
 function boxOf(d){const pts=anchorsOf(d);if(!pts.length)return null;const xs=pts.map(x=>x.q.x),ys=pts.map(x=>x.q.y);const pad=d.type==='long'||d.type==='short'?normalizePositionStyle(d.pos).fontSize*1.35+16:0; // keep the toolbar clear of the TP / SL stat badges
 return {left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys)-pad,bottom:Math.max(...ys)+pad}}
 function placeBar(pos){bar.style.left=r1(pos.left)+'px';bar.style.top=r1(pos.top)+'px'}
 function controlMarkup(d){
  const s=normalizeStyle(d.type,d.style),dash=dashArray(s.dash);
  const m={
   grip:'<button type="button" class="mdb-grip" data-mdb="grip" title="Geser toolbar" aria-label="Geser toolbar">'+icon('i-grip')+'</button>',
   template:'<button type="button" data-mdb="template" title="Template gaya" aria-label="Template gaya">'+icon('i-template')+'</button>',
   lineColor:'<button type="button" class="mdb-color" data-mdb="lineColor" title="Warna garis" aria-label="Warna garis">'+icon('i-pencil')+'<i style="background:'+s.color+'"></i></button>',
   fillColor:'<button type="button" class="mdb-color" data-mdb="fillColor" title="Warna isi" aria-label="Warna isi">'+icon('i-fill')+'<i style="background:'+s.fill+'"></i></button>',
   text:'<button type="button" class="mdb-color" data-mdb="text" title="Teks" aria-label="Teks"><b class="mdb-t">T</b><i style="background:'+s.color+'"></i></button>',
   width:'<button type="button" class="mdb-txt" data-mdb="width" title="Ketebalan garis" aria-label="Ketebalan garis">'+s.width+'px</button>',
   dash:'<button type="button" data-mdb="dash" title="Gaya garis" aria-label="Gaya garis"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h18" stroke-dasharray="'+dash+'"/></svg></button>',
   extend:'<button type="button" data-mdb="extend" class="'+(s.extend||s.extendLeft?'active':'')+'" title="Perpanjang garis" aria-label="Perpanjang garis" aria-pressed="'+Boolean(s.extend||s.extendLeft)+'">'+icon('i-extend')+'</button>',
   delete:'<button type="button" data-mdb="delete" title="Hapus" aria-label="Hapus drawing">'+icon('i-trash')+'</button>',
   more:'<button type="button" data-mdb="more" title="Lainnya" aria-label="Opsi lainnya">'+icon('i-more')+'</button>'
  };
  return selectionControls(d.type).map(k=>m[k]||'').join('');
 }
 function syncBar(){
  const d=!st.active&&!layer.hidden?selected():null;
  if(!d||d.hidden||!visibleOnTimeframe(d,layer.getTimeframe?.())){if(!bar.classList.contains('hidden')){bar.classList.add('hidden');closePop()}st.barFor=null;return}
  const key=d.id+'|'+JSON.stringify(d.style)+'|'+d.locked+'|'+d.text+'|'+(d.autoDetect?'auto':'');
  if(key!==st.barKey){st.barKey=key;bar.innerHTML=controlMarkup(d);bar.classList.toggle('locked',d.locked===true)}
  const first=bar.classList.contains('hidden')||st.barFor!==d.id;bar.classList.remove('hidden');
  if(st.drag)return;
  const saved=normalizeBarPosition(ui?.exportPrefs?.()[prefKey()]);
  if(first){st.barFor=d.id;st.barShownAt=performance.now();closePop();placeBar(saved?barFromRatio(saved,stageBox(),barBox()):defaultBarPosition(boxOf(d),stageBox(),barBox()))}
  else placeBar(clampBar(parseFloat(bar.style.left)||0,parseFloat(bar.style.top)||0,stageBox(),barBox()));
 }
 // Drag the toolbar by its grip, anywhere inside the chart area; position remembered per browser.
 bar.addEventListener('pointerdown',e=>{
  e.stopPropagation();
  const g=e.target.closest('[data-mdb="grip"]');if(!g)return;
  e.preventDefault();closePop();try{g.setPointerCapture(e.pointerId)}catch{}
  st.drag={id:e.pointerId,sx:e.clientX,sy:e.clientY,left:parseFloat(bar.style.left)||0,top:parseFloat(bar.style.top)||0,moved:false};bar.classList.add('dragging');
 });
 bar.addEventListener('pointermove',e=>{const g=st.drag;if(!g||g.id!==e.pointerId)return;e.preventDefault();if(Math.hypot(e.clientX-g.sx,e.clientY-g.sy)>3)g.moved=true;placeBar(clampBar(g.left+e.clientX-g.sx,g.top+e.clientY-g.sy,stageBox(),barBox()))});
 const dragEnd=e=>{const g=st.drag;if(!g||g.id!==e.pointerId)return;st.drag=null;bar.classList.remove('dragging');
  if(g.moved){const ratio=barRatio({left:parseFloat(bar.style.left)||0,top:parseFloat(bar.style.top)||0},stageBox(),barBox());try{ui?.setLayout?.(prefKey(),ratio)}catch{}}};
 bar.addEventListener('pointerup',dragEnd);bar.addEventListener('pointercancel',dragEnd);
 bar.addEventListener('click',e=>{
  // The tap that finishes a drawing can land on the toolbar that appears under the finger; ignore that click.
  if(mobile()&&performance.now()-(st.barShownAt||0)<400)return; // touch only; a mouse click can't land there
  const k=e.target.closest('[data-mdb]')?.dataset.mdb,d=selected();if(!k||!d||k==='grip')return;
  if(k==='delete'){closePop();if(d.locked||layer.lockAll){toast?.('Objek dikunci.');return}layer.remove(d.id);sync();return}
  if(k==='text'){closePop();const txt=prompt('Teks drawing:',d.text||'');if(txt!==null)layer.update(d.id,{text:txt.slice(0,200)});sync();return}
  if(st.popKind===k){closePop();return}
  openPop(k,d);
 });

 // ---------- popovers ----------
 function closePop(){st.popKind=null;pop.classList.add('hidden');pop.classList.remove('more-menu');pop.innerHTML='';bar.querySelectorAll('[data-mdb].open').forEach(b=>b.classList.remove('open'))}
 function setStyle(d,patch){const style=normalizeStyle(d.type,{...d.style,...patch});layer.update(d.id,{style})}
 function openPop(kind,d){
  const s=normalizeStyle(d.type,d.style);let html='';
  if(kind==='lineColor'||kind==='fillColor'){
   const key=kind==='lineColor'?'color':'fill',value=s[key];
   html='<div class="mdp-title">'+(key==='color'?'Warna garis':'Warna isi')+'</div><div class="mdp-swatches">'+SWATCHES.map(c=>'<button type="button" data-pop-color="'+c+'" class="'+(c===value.toLowerCase()?'active':'')+'" style="background:'+c+'" aria-label="Warna '+c+'"></button>').join('')+'</div><label class="mdp-custom"><span>Kustom</span><input type="color" data-pop-custom="'+key+'" value="'+value+'"></label>';
   if(key==='fill')html+='<label class="mdp-custom"><span>Opacity</span><input type="range" min="0" max="1" step="0.05" data-pop-opacity value="'+s.opacity+'"></label>';
   pop.dataset.key=key;
  }else if(kind==='width'){
   const list=[...new Set([...LINE_WIDTHS,s.width])].sort((a,b)=>a-b);
   html='<div class="mdp-title">Ketebalan</div>'+list.map(w=>'<button type="button" class="mdp-row'+(w===s.width?' active':'')+'" data-pop-width="'+w+'"><svg viewBox="0 0 60 12" aria-hidden="true"><path d="M2 6h56" stroke-width="'+w+'"/></svg><span>'+w+'px</span></button>').join('');
  }else if(kind==='dash'){
   html='<div class="mdp-title">Gaya garis</div>'+LINE_DASHES.map(([v,l])=>'<button type="button" class="mdp-row'+(v===s.dash?' active':'')+'" data-pop-dash="'+v+'"><svg viewBox="0 0 60 12" aria-hidden="true"><path d="M2 6h56" stroke-dasharray="'+dashArray(v)+'"/></svg><span>'+l+'</span></button>').join('');
  }else if(kind==='extend'){
   html='<div class="mdp-title">Perpanjang</div><button type="button" class="mdp-row'+(s.extend?' active':'')+'" data-pop-extend="extend" aria-pressed="'+s.extend+'"><span>Perpanjang ke kanan</span></button>'+(EXTEND_LEFT_TOOLS.includes(d.type)?'<button type="button" class="mdp-row'+(s.extendLeft?' active':'')+'" data-pop-extend="extendLeft" aria-pressed="'+s.extendLeft+'"><span>Perpanjang ke kiri</span></button>':'');
  }else if(kind==='template'){
   const has=Boolean(layer.templates?.[d.type]);
   html='<div class="mdp-title">Template '+esc(TOOL_CATALOG[d.type]?.label||'')+'</div><button type="button" class="mdp-row" data-pop-template="save"><span>Simpan gaya sebagai default</span></button><button type="button" class="mdp-row" data-pop-template="apply" '+(has?'':'disabled')+'><span>Terapkan default tersimpan</span></button><button type="button" class="mdp-row" data-pop-template="reset"><span>Reset ke gaya bawaan</span></button>';
  }else if(kind==='more')html=moreMarkup(d);
  if(!html)return;
  st.popKind=kind;pop.innerHTML=html;pop.classList.remove('hidden');pop.classList.toggle('more-menu',kind==='more');
  bar.querySelectorAll('[data-mdb]').forEach(b=>b.classList.toggle('open',b.dataset.mdb===kind));
  positionPop(kind);
 }
 function positionPop(kind){
  const S=stageBox(),bl=parseFloat(bar.style.left)||0,bt=parseFloat(bar.style.top)||0,bh=bar.offsetHeight,btn=bar.querySelector('[data-mdb="'+kind+'"]'),pw=pop.offsetWidth,ph=pop.offsetHeight;
  const bx=btn?bl+btn.offsetLeft:bl;let top=bt+bh+6;if(top+ph>S.h-4)top=Math.max(4,bt-ph-6);
  const left=Math.max(4,Math.min(S.w-pw-4,bx));pop.style.left=r1(left)+'px';pop.style.top=r1(top)+'px';
  // Desktop flyouts open to the right of the menu, or to the left when there is no room.
  const flyW=pop.querySelector('.mdp-flyout-auto')?340:190;
  pop.classList.toggle('flyout-left',left+pw+flyW>S.w);
 }
 // ---------- ••• menu: Auto Detect, Balik Arah, order, interval visibility, duplicate/copy, hide ----------
 function moreMarkup(d){
  const row=(item,extra='')=>'<span class="mdp-ic" aria-hidden="true">'+esc(item.icon||'')+'</span><span class="mdp-label">'+esc(item.label)+'</span>'+(item.badge?'<span class="mdp-badge'+(item.badgeOn?' on':'')+'">'+esc(item.badge)+'</span>':'')+(item.hint?'<kbd class="mdp-hint">'+esc(item.hint)+'</kbd>':'')+extra;
  return moreMenu(d,{tf:layer.getTimeframe?.(),timeBased:timeAxis()}).map(item=>{
   if(item.sep)return '<div class="mdp-sep" role="separator"></div>';
   if(item.submenu&&autoCtl)return '<div class="mdp-sub mdp-sub-auto" data-pop-sub="'+item.id+'"><button type="button" class="mdp-row mdp-subhead mdp-auto" data-pop-subtoggle="'+item.id+'" aria-haspopup="menu" aria-expanded="false">'+row(item,'<span class="mdp-chev" aria-hidden="true">›</span>')+'</button><div class="mdp-flyout mdp-flyout-auto" role="menu">'+autoDetectSubmenuHtml({type:d.type,on:d.autoDetect===true,settings:autoCtl.settings(),htfNote:autoCtl.htfNote?.()||''})+'</div></div>';
   if(item.sub)return '<div class="mdp-sub" data-pop-sub="'+item.id+'"><button type="button" class="mdp-row mdp-subhead" data-pop-subtoggle="'+item.id+'" aria-haspopup="menu" aria-expanded="false">'+row(item,'<span class="mdp-chev" aria-hidden="true">›</span>')+'</button><div class="mdp-flyout" role="menu">'+item.sub.map(x=>'<button type="button" class="mdp-row'+(x.checked?' checked':'')+'" data-pop-more="'+x.id+'" role="menuitemradio" aria-checked="'+Boolean(x.checked)+'"><span class="mdp-check" aria-hidden="true">'+(x.checked?'✓':'')+'</span><span class="mdp-label">'+esc(x.label)+'</span></button>').join('')+'</div></div>';
   const off=item.enabled===false;
   return '<button type="button" class="mdp-row'+(item.id==='autoDetect'?' mdp-auto':'')+(off?' is-disabled':'')+'" data-pop-more="'+item.id+'"'+(off?' aria-disabled="true" data-reason="'+esc(item.reason==='nontime'?NON_TIME_MESSAGE:item.reason||'')+'"':'')+'>'+row(item)+'</button>';
  }).join('');
 }
 const timeAxis=()=>chart.timeBased!==false&&!isSyntheticTf(layer.getTimeframe?.());
 function runAutoDetect(d){
  if(!timeAxis()||!layer.ready||!chart.candles.length){toast?.(NON_TIME_MESSAGE,'',3000);return}
  if(d.locked||layer.lockAll){toast?.('Objek dikunci.');return}
  const r=autoDetect(d.type,chart.candles,chart.visibleLogicalRange?.());
  if(!r.ok){toast?.(r.message,'',3000);return}
  if(!layer.update(d.id,r.patch)){toast?.('✨ Auto Detect: titik pivot tidak valid untuk alat ini','',3000);return}
  toast?.(r.message,'success',3000);
 }
 // Re-render the ••• menu in place (badge/master state changed) keeping the Auto Detect submenu open.
 function refreshMore(){
  const d=selected();if(!d||st.popKind!=='more')return;
  const fly=pop.querySelector('.mdp-flyout-auto');const wasOpen=pop.querySelector('.mdp-sub-auto.open')!==null||(fly&&getComputedStyle(fly).display!=='none');
  pop.innerHTML=moreMarkup(d);
  if(wasOpen){const sub=pop.querySelector('.mdp-sub-auto');sub?.classList.add('open');sub?.querySelector('[data-pop-subtoggle]')?.setAttribute('aria-expanded','true')}
  positionPop('more');
 }
 pop.addEventListener('pointerdown',e=>e.stopPropagation());
 // Auto Detect submenu controls: master is per drawing, the rest are shared global prefs.
 pop.addEventListener('change',e=>{
  const d=selected();if(!d||!autoCtl)return;
  if(e.target.matches('[data-af-master]')){autoCtl.setMaster(d,e.target.checked);refreshMore();sync();return}
  const t=e.target.closest('[data-af-toggle]');if(!t)return;
  const next=structuredClone(autoCtl.settings()),key=t.dataset.afToggle;
  if(key.startsWith('tool:')){const[,scope,id]=key.split(':');next.tools=next.tools||{};next.tools[scope]={...(next.tools[scope]||{}),[id]:t.checked}}
  else if(key.startsWith('feature:'))next.features[key.slice(8)]=t.checked;
  else if(key.startsWith('pattern:cat:')){next.pattern=next.pattern||{};next.pattern.categories={...(next.pattern.categories||{}),[key.slice(12)]:t.checked}}
  else if(key.startsWith('pattern:')){next.pattern=next.pattern||{};next.pattern[key.slice(8)]=t.checked}
  else next[key]=t.checked;
  autoCtl.onSettings(next);refreshMore();
 });
 pop.addEventListener('click',e=>{
  const d=selected();if(!d){closePop();return}
  const segBtn=e.target.closest('[data-af-seg]');
  if(segBtn&&autoCtl){const next=structuredClone(autoCtl.settings()),name=segBtn.dataset.afSeg;
   if(name.startsWith('pattern.')){next.pattern=next.pattern||{};next.pattern[name.slice(8)]=segBtn.dataset.afValue}
   else next[name]=name==='history'||name==='alertLevel'?Number(segBtn.dataset.afValue):segBtn.dataset.afValue;
   autoCtl.onSettings(next);refreshMore();return}
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.popColor){setStyle(d,{[pop.dataset.key]:b.dataset.popColor});closePop();sync();return}
  if(b.dataset.popWidth){setStyle(d,{width:Number(b.dataset.popWidth)});closePop();sync();return}
  if(b.dataset.popDash){setStyle(d,{dash:b.dataset.popDash});closePop();sync();return}
  if(b.dataset.popExtend){const k=b.dataset.popExtend,s=normalizeStyle(d.type,d.style);setStyle(d,{[k]:!s[k]});openPop('extend',selected());sync();return}
  if(b.dataset.popTemplate){const a=b.dataset.popTemplate;
   if(a==='save'){layer.saveTemplate(d);toast?.('Gaya disimpan sebagai default '+(TOOL_CATALOG[d.type]?.label||''),'success')}
   else if(a==='apply'&&layer.templates?.[d.type]){layer.update(d.id,{style:normalizeStyle(d.type,layer.templates[d.type].style)})}
   else if(a==='reset')layer.update(d.id,{style:normalizeStyle(d.type,{})});
   closePop();sync();return}
  if(b.dataset.popSubtoggle){const sub=b.closest('.mdp-sub'),open=!sub.classList.contains('open');pop.querySelectorAll('.mdp-sub.open').forEach(x=>{x.classList.remove('open');x.querySelector('[data-pop-subtoggle]')?.setAttribute('aria-expanded','false')});sub.classList.toggle('open',open);b.setAttribute('aria-expanded',String(open));positionPop('more');return}
  if(b.dataset.popMore){const a=b.dataset.popMore;
   if(b.getAttribute('aria-disabled')==='true'){if(b.dataset.reason)toast?.(b.dataset.reason,'',3000);return}
   closePop();
   if(a==='autoDetect')runAutoDetect(d);
   else if(a==='flip'){if(!canFlip(d.type))toast?.('Balik Arah hanya untuk alat Fibonacci');else if(d.locked||layer.lockAll)toast?.('Objek dikunci.');else if(layer.update(d.id,flipPatch(d)))toast?.('⇅ Arah Fibonacci dibalik')}
   else if(a==='tfAll'){layer.update(d.id,{visibleTimeframes:'all'});toast?.('Tampil di semua timeframe')}
   else if(a==='tfCurrent'){const tf=normalizeTf(layer.getTimeframe?.());if(tf){layer.update(d.id,{visibleTimeframes:[tf]});toast?.('Hanya tampil di timeframe '+shortLabel(tf))}}
   else if(a==='copy')layer.copy(d.id);
   else if(a==='settings')layer.onEdit?.(d.id);
   else if(a==='duplicate')layer.duplicate(d.id);
   else if(a==='lock')layer.toggleFlag(d.id,'locked');
   else if(a==='hide'){layer.toggleFlag(d.id,'hidden');layer.select(null);toast?.('Drawing disembunyikan · tampilkan lagi lewat Pohon Objek')}
   else if(a==='front'||a==='back'){if(!layer.reorder(d.id,a))toast?.(a==='front'?'Sudah paling depan':'Sudah paling belakang')}
   sync();return}
 });
 pop.addEventListener('input',e=>{const d=selected();if(!d)return;
  if(e.target.dataset.popCustom)setStyle(d,{[e.target.dataset.popCustom]:e.target.value});
  if(e.target.hasAttribute('data-pop-opacity'))setStyle(d,{opacity:Number(e.target.value)});
  syncBar();
 });
 // Tap elsewhere on the chart closes an open popover.
 stage.addEventListener('pointerdown',e=>{if(st.popKind&&!e.target.closest('#mobileDrawPop,#mobileDrawBar'))closePop()},true);

 // ---------- Android back: cancel placement, then deselect ----------
 // Leaving draw mode is deferred one tick: finishing a drawing passes through "no tool, nothing selected"
 // for an instant before the new drawing is selected, and that must not pop the history entry.
 function syncHistory(){
  const on=drawMode();
  if(on){clearTimeout(st.dropTimer);st.dropTimer=null;if(!st.history){
   // A sheet that just closed is still popping its own history entry; push ours only after that lands.
   if(window.twHistoryPending?.()){clearTimeout(st.pushRetry);st.pushRetry=setTimeout(syncHistory,30);return}
   try{const token=++st.token;history.pushState({...(history.state||{}),twSheet:false,twDraw:token},'');st.history={token}}catch{}}return}
  clearTimeout(st.pushRetry);
  if(st.history&&!st.dropTimer)st.dropTimer=setTimeout(()=>{st.dropTimer=null;if(drawMode()||!st.history)return;if(window.twHistoryPending?.()){syncHistory();return}const token=st.history.token;st.history=null;try{if(history.state?.twDraw===token&&!history.state?.twSheet){st.ignorePop=true;history.back()}}catch{}},0);
 }
 window.addEventListener('popstate',()=>{
  if(window.twHistoryPending?.())return; // that pop is a closed sheet dropping its entry, not a back press
  if(st.ignorePop){st.ignorePop=false;return}
  if(!st.history||history.state?.twDraw===st.history.token)return;
  st.history=null;
  const openSub=pop.querySelector('.mdp-sub.open');
  if(st.popKind&&openSub){openSub.classList.remove('open');openSub.querySelector('[data-pop-subtoggle]')?.setAttribute('aria-expanded','false');sync();return}
  if(st.popKind){closePop();sync();return}
  if(layer.tool!=='pointer')layer.setTool('pointer');
  else if(layer.selected)layer.select(null);
  sync();
 });

 function sync(){
  layer.touchUi=mobile();
  if(!mobile()){app.classList.remove('mobile-draw-active');banner.classList.add('hidden');if(st.history){st.history=null}syncBar();return}
  syncBanner();syncModeBar();syncBar();syncHistory();
 }
 layer.onRender=()=>{overlay();sync()};
 const prevSelect=layer.onSelect;
 layer.onSelect=(...a)=>{prevSelect?.(...a);sync()};
 window.addEventListener('tw:draw-tool',onTool);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&st.popKind)closePop()});
 const mq=window.matchMedia('(max-width: 760px)');mq.addEventListener?.('change',()=>{onTool();layer.render()});
 onTool();
 return {state:st,sync,onTool,cursorAnchor,place,commit,overlay};
}
