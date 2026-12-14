// signalOverlayLayer (2026-12-10): the active signal drawn straight on the ACTIVE chart, read-only.
// Separate SVG layer (pointer-events:none) above the chart — it never reads, writes or deletes the
// user's drawings and is never persisted as a drawing. Draws the method's technical zone (Supply/
// Demand box, FVG box, BSL/SSL sweep line + BOS/CHoCH label, S/R level) plus a Long/Short R:R box
// at the entry candle with Entry / TP (green) / SL (red) lines and price labels.
const esc=t=>String(t??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const colors={buy:'#2962ff',sell:'#f23645',tp:'#089981',sl:'#f23645',zone:'#e0b34a',fvg:'#7dd3fc'};
const ok=Number.isFinite;
// Index of the candle with exactly this time (binary search), or -1.
export function barIndexByTime(candles,time){
 if(!Array.isArray(candles)||!ok(time))return -1;
 let lo=0,hi=candles.length-1;
 while(lo<=hi){const m=(lo+hi)>>1,t=candles[m].time;if(t===time)return m;if(t<time)lo=m+1;else hi=m-1}
 return -1;
}
// Geometry of the R:R box in bar indexes: from the entry candle to the outcome candle (or +20 bars).
export function rrBoxSpan(signal,candles){
 const i=barIndexByTime(candles,signal.time);if(i<0)return null;
 const out=ok(signal.outcomeTime)?barIndexByTime(candles,signal.outcomeTime):-1;
 const end=out>i?out:Math.min(candles.length-1+5,i+20);
 return {from:i,to:Math.max(i+3,end)};
}
export class SignalOverlay{
 // opts: {format(price)→text, isVisible()→bool, methodLabel(id)→text}
 constructor(chart,root,opts={}){this.chart=chart;this.root=root;this.opts=opts;this.signal=null;this.renderCount=0;if(root)root.dataset.layer='signalOverlayLayer'}
 setSignal(signal){this.signal=signal||null;this.render()}
 clear(){this.signal=null;this.render()}
 // Plot-area width = chart width minus the right price scale (signals never draw over the scale).
 plotWidth(w){const sw=Number(this.opts.scaleWidth?.());return Math.max(0,w-(Number.isFinite(sw)&&sw>=0?sw:60))}
 render(){
  const {root,chart,signal}=this;if(!root)return;
  const w=root.parentElement?.clientWidth||0,h=root.parentElement?.clientHeight||0;
  const candles=chart.candles||chart.outer?.candles||[];
  if(!signal||!candles.length||w<20||h<20||this.opts.isVisible?.()===false){root.innerHTML='';root.dataset.signalId='';root.dataset.culled='';return}
  const span=rrBoxSpan(signal,candles);
  if(!span){root.innerHTML='';root.dataset.signalId='';root.dataset.culled='';return} // candle not loaded (or beyond the replay cursor)
  root.setAttribute('viewBox',`0 0 ${w} ${h}`);root.setAttribute('width',w);root.setAttribute('height',h);
  const plotW=this.plotWidth(w);
  const px=i=>chart.logicalToCoordinate(i),py=p=>chart.priceToCoordinate(p);
  const cap=n=>Math.max(-20000,Math.min(20000,n));
  const fmt=p=>this.opts.format?this.opts.format(p):Number(p).toLocaleString('en-US',{maximumFractionDigits:p<10?5:2});
  const col=signal.side===1?colors.buy:colors.sell;
  const r=signal.reason||{},bar=span.from,zr=span.to;
  // Zone starts at its real base candle (same box as the S&D indicator) when known, else 6 bars back.
  const zoneBar=ok(r.zoneTime)?barIndexByTime(candles,r.zoneTime):-1,zl=zoneBar>=0&&zoneBar<=bar?zoneBar:Math.max(0,bar-6);
  const fvgBar=ok(r.fvgTime)?barIndexByTime(candles,r.fvgTime):-1;
  // Viewport culling: an element whose horizontal span is completely left of the plot (end < 0) or right
  // of it (start > plotW) is skipped together with its texts. Texts are bound to their element's start
  // X (+6) — no clamping to the screen edge, so nothing sticks to the edge while panning.
  const visible=(xa,xb)=>{const s0=Math.min(xa,xb),e0=Math.max(xa,xb);return !(e0<0||s0>plotW)};
  let drawn=0,culled=0;
  const parts=[`<defs><clipPath id="signalPlotClip"><rect x="0" y="0" width="${plotW}" height="${h}"/></clipPath></defs><g pointer-events="none" clip-path="url(#signalPlotClip)">`];
  const text=(x,y,color,label)=>`<text x="${cap(x)}" y="${cap(y)}" text-anchor="start" fill="${color}" font-size="10" font-weight="700" paint-order="stroke" stroke="var(--tw-bg,#131722)" stroke-width="3" data-sig-text="1">${esc(label)}</text>`;
  const hline=(price,color,label,dash,l=zl,rr=bar)=>{
   const y=py(price),x1=px(l),x2=px(rr);if(![y,x1,x2].every(ok))return;
   if(!visible(x1,x2)){culled++;return}drawn++;
   const xs=Math.min(x1,x2);
   parts.push(`<line x1="${cap(x1)}" y1="${cap(y)}" x2="${cap(x2)}" y2="${cap(y)}" stroke="${color}" stroke-width="1.5" ${dash?`stroke-dasharray="${dash}"`:''}/>`+text(xs+6,y-4,color,label));
  };
  const rect=(top,bottom,fill,label,l=zl,rr=zr,opacity=.12)=>{
   const x1=px(l),x2=px(rr),a=py(top),b=py(bottom);if(![x1,x2,a,b].every(ok))return;
   if(!visible(x1,x2)){culled++;return}drawn++;
   const xs=Math.min(x1,x2);
   parts.push(`<rect x="${cap(xs)}" y="${cap(Math.min(a,b))}" width="${Math.max(1,Math.abs(x2-x1))}" height="${Math.max(1,Math.abs(b-a))}" fill="${fill}" fill-opacity="${opacity}" stroke="${fill}" stroke-opacity=".55"/>`+(label?text(xs+6,Math.min(a,b)+12,fill,label):''));
  };
  // 1. Technical zone per method.
  if(ok(r.zoneTop)&&ok(r.zoneBottom))rect(r.zoneTop,r.zoneBottom,colors.zone,r.kind==='fibo-pattern'?'Golden Pocket 0.618–0.786':r.kind==='sweep'?'Zona SMC':(signal.side===1?'Demand':'Supply')+(r.pattern?' '+r.pattern:''),zl,bar);
  // Fibo+Pattern: marker pola di candle konfirmasi pola (segitiga arah + nama pola).
  if(r.kind==='fibo-pattern'&&ok(r.patternPrice)){
   const pb=ok(r.patternTime)?barIndexByTime(candles,r.patternTime):bar;
   const mx=px(pb>=0?pb:bar),my=py(r.patternPrice);
   if([mx,my].every(ok)&&visible(mx,mx)){drawn++;const up=signal.side===1,dy=up?10:-10;
    parts.push(`<path d="M ${cap(mx)} ${cap(my+dy)} L ${cap(mx-5)} ${cap(my+dy*2.2)} L ${cap(mx+5)} ${cap(my+dy*2.2)} Z" fill="${col}"/>`
     +text(mx+8,my+dy*2.2+3,col,(up?'▲ ':'▼ ')+(r.pattern||'Pola')))}
  }
  if(ok(r.fvgTop)&&ok(r.fvgBottom))rect(r.fvgTop,r.fvgBottom,colors.fvg,'FVG imbalance',fvgBar>=0&&fvgBar<=bar?fvgBar:zl,bar);
  if(ok(r.sweepPrice))hline(r.sweepPrice,col,`Sweep ${signal.side===1?'SSL':'BSL'} ${fmt(r.sweepPrice)}`,'5 4',zl,bar);
  if(ok(r.structurePrice))hline(r.structurePrice,col,`${r.structureLabel||'CHoCH/BOS'} ${fmt(r.structurePrice)}`,'5 4',zl,bar);
  if(ok(r.level))hline(r.level,col,`Level S/R ${fmt(r.level)}`,'2 3',Math.max(0,bar-12),bar);
  if(ok(r.pricePivot1)&&ok(r.pricePivot2))hline(r.pricePivot2,col,'Divergensi RSI','2 3',zl,bar);
  // 2. Long/Short R:R box at the entry candle — box + all its texts are culled as one unit.
  if(ok(signal.entry)&&ok(signal.tp)&&ok(signal.sl)){
   const boxStartX=px(bar),boxEndX=px(zr);
   if([boxStartX,boxEndX].every(ok)&&!(boxEndX<0||boxStartX>plotW)){
    drawn++;
    rect(signal.entry,signal.tp,colors.tp,'',bar,zr,.18);rect(signal.entry,signal.sl,colors.sl,'',bar,zr,.18);
    const tx=boxStartX+6;
    const row=(price,color,label)=>{const y=py(price);if(!ok(y))return;
     parts.push(`<line x1="${cap(boxStartX)}" y1="${cap(y)}" x2="${cap(boxEndX)}" y2="${cap(y)}" stroke="${color}" stroke-width="1.5"/>`+text(tx,y-4,color,label))};
    // Outcome only once its candle is on the chart (replay: no future outcome before the cursor reaches it).
    const known=signal.status&&signal.status!=='open'&&(!ok(signal.outcomeTime)||barIndexByTime(candles,signal.outcomeTime)>=0);
    const status=known?' · '+signal.status:' · Aktif';
    row(signal.entry,col,`${signal.side===1?'Long':'Short'} Entry ${fmt(signal.entry)}${status}`);
    row(signal.tp,colors.tp,`TP ${fmt(signal.tp)}`);
    row(signal.sl,colors.sl,`SL ${fmt(signal.sl)}`);
    const by=py(signal.entry);
    if(ok(by))parts.push(`<circle cx="${cap(boxStartX)}" cy="${cap(by)}" r="4" fill="${col}" stroke="#fff" stroke-width="1.5"/>`);
    const ml=(r.kind==='fibo-pattern'?'Fibo + Pattern · '+(r.pattern||'Pola'):this.opts.methodLabel?.(signal.method)||signal.method);const yTop=py(signal.side===1?signal.tp:signal.sl);
    if(ok(yTop))parts.push(text(tx,yTop-17,col,ml)); // one line above the TP/SL label (was 2 px apart → overlapped)
   }else culled++;
  }
  parts.push('</g>');root.innerHTML=drawn?parts.join(''):'';root.dataset.signalId=signal.id||'';root.dataset.culled=String(culled);this.renderCount++;
 }
}
