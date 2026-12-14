// AutoPatternOverlay (2026-12-14, Stage 2): detected patterns on the ACTIVE chart,
// read-only SVG layer under the drawing layer — never reads/writes user drawings.
// Same render discipline as Signal/AutoFibo overlays: X bound to bar coordinates
// (logicalToCoordinate), full viewport culling (element fully left of plot or right of
// plot width skipped with its texts), clip to plot area, texts at element startX+6.
const esc=t=>String(t??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const ok=Number.isFinite;
const C={bullish:'#089981',bearish:'#f23645',neutral:'#8b93a7',target:'#b388ff',zone:'#e0b34a'};

export class AutoPatternOverlay{
 // opts: {format(price)→text, isVisible()→bool, scaleWidth()→px}
 constructor(chart,root,opts={}){this.chart=chart;this.root=root;this.opts=opts;this.data=null;this.renderCount=0;if(root)root.dataset.layer='autoPatternLayer'}
 setData(data){this.data=data||null;this.render()}
 clear(){this.data=null;this.render()}
 plotWidth(w){const sw=Number(this.opts.scaleWidth?.());return Math.max(0,w-(Number.isFinite(sw)&&sw>=0?sw:60))}
 render(){
  const {root,chart,data}=this;if(!root)return;
  const w=root.parentElement?.clientWidth||0,h=root.parentElement?.clientHeight||0;
  const candles=chart.candles||chart.outer?.candles||[];
  const events=data?.events||[];
  if(!data||!events.length||!candles.length||w<20||h<20||this.opts.isVisible?.()===false){
   root.innerHTML='';root.dataset.patterns='0';root.dataset.culled='';return;
  }
  root.setAttribute('viewBox',`0 0 ${w} ${h}`);root.setAttribute('width',w);root.setAttribute('height',h);
  const plotW=this.plotWidth(w);
  const px=i=>chart.logicalToCoordinate(i),py=p=>chart.priceToCoordinate(p);
  const cap=n=>Math.max(-20000,Math.min(20000,n));
  const fmt=p=>this.opts.format?this.opts.format(p):Number(p).toLocaleString('en-US',{maximumFractionDigits:p<10?5:2});
  const preset=data.preset||'ringkas';
  const visible=(xa,xb)=>{const s0=Math.min(xa,xb),e0=Math.max(xa,xb);return !(e0<0||s0>plotW)};
  let drawn=0,culled=0;
  const parts=[`<defs><clipPath id="autoPatternPlotClip"><rect x="0" y="0" width="${plotW}" height="${h}"/></clipPath></defs><g pointer-events="none" clip-path="url(#autoPatternPlotClip)">`];
  const text=(x,y,color,label,opacity=1)=>`<text x="${cap(x)}" y="${cap(y)}" text-anchor="start" fill="${color}" fill-opacity="${opacity}" font-size="10" font-weight="700" paint-order="stroke" stroke="var(--tw-bg,#131722)" stroke-width="3" data-ap-text="1">${esc(label)}</text>`;
  // Newest event per category full opacity, older ones dimmed (Riwayat Struktur).
  const newestByCat=new Map();
  for(const ev of events)newestByCat.set(ev.category,Math.max(newestByCat.get(ev.category)??-1,ev.endIndex));
  for(const ev of events){
   const showScore=ev.showScore===true; // per-tool score toggle, set by app
   const color=C[ev.direction]||C.neutral;
   const dim=ev.endIndex>=newestByCat.get(ev.category)?1:.45;
   const xa=px(ev.startIndex),xb=px(ev.endIndex+8);
   if(![xa,xb].every(ok))continue;
   if(!visible(xa,xb)){culled++;continue}
   drawn++;
   // Zones first (PRZ / FVG boxes) — the only geometry in Zona Blok besides markers/labels.
   for(const z of ev.zones||[]){
    const zx0=px(z.fromIndex),zx1=px(z.toIndex),zy0=py(z.top),zy1=py(z.bottom);
    if(![zx0,zx1,zy0,zy1].every(ok)||!visible(zx0,zx1))continue;
    parts.push(`<rect data-ap-scope="${esc(ev.scope||'')}" x="${cap(Math.min(zx0,zx1))}" y="${cap(Math.min(zy0,zy1))}" width="${Math.max(1,Math.abs(zx1-zx0))}" height="${Math.max(1,Math.abs(zy1-zy0))}" fill="${color}" fill-opacity="${.14*dim}" stroke="${color}" stroke-opacity="${.5*dim}"/>`);
   }
   if(preset!=='zona'){
    if(ev.points?.length>1){
     const pts=ev.points.map(p=>[px(p.index),py(p.price)]).filter(([x,y])=>ok(x)&&ok(y));
     if(pts.length>1)parts.push(`<polyline data-ap-scope="${esc(ev.scope||'')}" points="${pts.map(([x,y])=>cap(x)+','+cap(y)).join(' ')}" fill="none" stroke="${color}" stroke-opacity="${.85*dim}" stroke-width="1.4"/>`);
     for(const [x,y] of pts)parts.push(`<circle cx="${cap(x)}" cy="${cap(y)}" r="2.4" fill="${color}" fill-opacity="${dim}"/>`);
    }
    for(const l of ev.lines||[]){
     const x1=px(l.from.index),y1=py(l.from.price),x2=px(l.to.index),y2=py(l.to.price);
     if(![x1,y1,x2,y2].every(ok)||!visible(x1,x2))continue;
     parts.push(`<line data-ap-scope="${esc(ev.scope||'')}" x1="${cap(x1)}" y1="${cap(y1)}" x2="${cap(x2)}" y2="${cap(y2)}" stroke="${color}" stroke-opacity="${.7*dim}" stroke-width="1.2" ${l.dash?`stroke-dasharray="${l.dash}"`:''}/>`);
    }
   }
   // Direction arrows at markers (candlestick / sweep / breakout).
   for(const m of ev.markers||[]){
    const x=px(m.index),y=py(m.price);if(![x,y].every(ok)||x<0||x>plotW)continue;
    const s=m.dir==='down'?1:-1,yy=y+s*10;
    parts.push(`<polygon points="${cap(x)},${cap(y+s*3)} ${cap(x-5)},${cap(yy)} ${cap(x+5)},${cap(yy)}" fill="${color}" fill-opacity="${dim}"/>`);
   }
   // Target projection (score category): dashed line from pattern end, labelled.
   if(showScore&&preset!=='zona'&&ok(ev.target)){
    const tx0=px(ev.endIndex),tx1=px(ev.endIndex+8),ty=py(ev.target);
    if([tx0,tx1,ty].every(ok)&&visible(tx0,tx1))
     parts.push(`<line data-ap-scope="${esc(ev.scope||'')}" x1="${cap(tx0)}" y1="${cap(ty)}" x2="${cap(tx1)}" y2="${cap(ty)}" stroke="${C.target}" stroke-opacity="${.8*dim}" stroke-width="1.2" stroke-dasharray="6 4"/>`
      +text(tx0+6,ty-4,C.target,'Target '+fmt(ev.target),dim));
   }
   // Label bound to the pattern's own start X + 6 (never clamped to the screen edge).
   const anchor=ev.points?.[0]||ev.markers?.[0]||{index:ev.startIndex,price:ev.zone?.top};
   const lx=px(anchor.index),ly=ok(anchor.price)?py(anchor.price):null;
   if(ok(lx)&&ok(ly)){
    let label=ev.label;
    if(showScore)label+=' ★ '+ev.quality+'%';
    if(preset==='lengkap'&&ok(ev.target))label+=' · Target '+fmt(ev.target);
    if(preset==='lengkap'&&ok(ev.neckline))label+=' · Neckline '+fmt(ev.neckline);
    parts.push(text(lx+6,ly-6,color,label,dim));
   }
  }
  parts.push('</g>');
  root.innerHTML=drawn?parts.join(''):'';
  root.dataset.patterns=String(drawn);
  root.dataset.culled=String(culled);
  this.renderCount++;
 }
}
