// Overlay alasan sinyal (Tahap 4): gambar reason teknikal sinyal di chart dalam mode
// Read-Only — SVG pointer-events:none, tanpa handler edit/hapus. Pola sama seperti
// SMCOverlay (src/smc-overlay.js): garis BSL/SSL sweep, label CHoCH/BOS, kotak
// Supply/Demand/FVG, serta garis Entry/SL/TP.
const esc=t=>String(t??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const colors={buy:'#12c69a',sell:'#f25c77',tp:'#22c55e',sl:'#ef4444',zone:'#e0b34a',fvg:'#7dd3fc'};
export class SignalOverlay{
 constructor(chart,root){this.chart=chart;this.root=root;this.signal=null;this.renderCount=0}
 setSignal(signal){this.signal=signal||null;this.render()}
 clear(){this.signal=null;this.render()}
 render(){
  const {root,chart,signal}=this;if(!root)return;
  const w=root.parentElement?.clientWidth||0,h=root.parentElement?.clientHeight||0;
  if(!signal||!chart.candles?.length||w<20||h<20){root.innerHTML='';return}
  root.setAttribute('viewBox',`0 0 ${w} ${h}`);root.setAttribute('width',w);root.setAttribute('height',h);
  const px=i=>chart.logicalToCoordinate(i),py=p=>chart.priceToCoordinate(p);
  const cap=n=>Math.max(-20000,Math.min(20000,n));
  const num=p=>Number(p).toLocaleString('en-US',{maximumFractionDigits:p<10?5:2});
  const col=signal.side===1?colors.buy:colors.sell;
  const r=signal.reason||{},bar=signal.bar,left=Math.max(0,bar-6),right=Math.min(chart.candles.length-1,bar+30);
  const parts=[`<g pointer-events="none">`];
  const line=(price,color,label,dash)=>{
   const y=py(price);if(!Number.isFinite(y))return;
   const x1=px(left),x2=px(right);if(![x1,x2].every(Number.isFinite))return;
   parts.push(`<line x1="${cap(x1)}" y1="${cap(y)}" x2="${cap(x2)}" y2="${cap(y)}" stroke="${color}" stroke-width="1.5" ${dash?`stroke-dasharray="${dash}"`:''}/>`+
    `<text x="${cap((x1+x2)/2)}" y="${cap(y-4)}" text-anchor="middle" fill="${color}" font-size="10" font-weight="600" paint-order="stroke" stroke="#0e1219" stroke-width="3">${esc(label)}</text>`);
  };
  const rect=(top,bottom,fill,label)=>{
   if(![top,bottom].every(Number.isFinite))return;
   const x1=px(left),x2=px(right),a=py(top),b=py(bottom);
   if(![x1,x2,a,b].every(Number.isFinite))return;
   parts.push(`<rect x="${cap(Math.min(x1,x2))}" y="${cap(Math.min(a,b))}" width="${Math.max(1,Math.abs(x2-x1))}" height="${Math.max(1,Math.abs(b-a))}" fill="${fill}" fill-opacity=".12" stroke="${fill}" stroke-opacity=".6"/>`+
    `<text x="${cap(x1+4)}" y="${cap(Math.min(a,b)+12)}" fill="${fill}" font-size="10" font-weight="600" paint-order="stroke" stroke="#0e1219" stroke-width="3">${esc(label)}</text>`);
  };
  if(ok(r.sweepPrice))line(r.sweepPrice,col,`Sweep ${signal.method==='smc-sweep'?'BSL/SSL':''} ${num(r.sweepPrice)}`,'5 4');
  if(ok(r.structurePrice))line(r.structurePrice,col,`${r.structureLabel||'CHoCH/BOS'} ${num(r.structurePrice)}`,'5 4');
  if(ok(r.zoneTop)&&ok(r.zoneBottom))rect(r.zoneTop,r.zoneBottom,colors.zone,`${r.pattern||'Zona'} ${r.kind==='zone'?'Supply/Demand':''}`);
  if(ok(r.fvgTop)&&ok(r.fvgBottom))rect(r.fvgTop,r.fvgBottom,colors.fvg,'FVG');
  if(ok(r.level))line(r.level,col,`Level ${num(r.level)}`,'2 3');
  line(signal.entry,col,`Entry ${num(signal.entry)}`);
  line(signal.tp,colors.tp,`TP ${num(signal.tp)}`);
  line(signal.sl,colors.sl,`SL ${num(signal.sl)}`);
  const bx=px(bar),by=py(signal.entry);
  if([bx,by].every(Number.isFinite))parts.push(`<circle cx="${cap(bx)}" cy="${cap(by)}" r="4" fill="${col}" stroke="#0e1219" stroke-width="1.5"/>`);
  parts.push('</g>');root.innerHTML=parts.join('');this.renderCount++;
 }
}
const ok=Number.isFinite;
