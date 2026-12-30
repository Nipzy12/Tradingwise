// ScanAiOverlay (2026-12-30): overlay pola otomatis gaya Charting saat Scan AI aktif.
// Data dari mesin Auto-Detect existing (swing pivots + detectPatterns) — modul ini
// hanya menggambar: garis Fibonacci putus-putus violet (A/B/C), garis tren/channel/
// neckline pola, zona pola, dan ikon penanda pola kecil yang bisa DITEKAN.
// Ikon = tombol HTML di atas SVG; tap memilih pola (sorotan zona/garis + kartu detail
// diurus app), tap ikon yang sama / × kartu melepas pilihan.
const esc=t=>String(t??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const ok=Number.isFinite;
export const SCAN_FIB_RATIOS=Object.freeze([0,0.236,0.382,0.5,0.618,1]);
const VIOLET='#a78bfa',LAV='#d8ccff';
const DIR_COLOR={bullish:'#26a69a',bearish:'#f23645',neutral:'#8b93a7'};

// Bangun data Scan AI dari candle tertutup: fibo dari 3 pivot terakhir (A-B-C)
// + event pola terkonfirmasi (semua kategori mesin existing, dibatasi terbaru).
export function buildScanAiData(candles,{pivots=[],events=[],maxIcons=10}={}){
 const cs=Array.isArray(candles)?candles:[];
 let fib=null;
 const pv=(pivots||[]).filter(p=>ok(p?.index)&&ok(p?.price));
 if(pv.length>=3&&cs.length){
  const [a,b,c]=pv.slice(-3);
  fib={a,b,c,levels:SCAN_FIB_RATIOS.map(r=>({ratio:r,price:b.price+(a.price-b.price)*r}))};
 }
 const evs=(events||[]).filter(ev=>ev&&ok(ev.startIndex)&&ok(ev.endIndex))
  .slice().sort((x,y)=>x.endIndex-y.endIndex).slice(-maxIcons)
  .map((ev,i)=>({...ev,scanId:ev.kind+'-'+ev.endIndex+'-'+i}));
 return {fib,events:evs,lastIndex:Math.max(0,cs.length-1)};
}

export class ScanAiOverlay{
 // opts: {format(price), isVisible(), scaleWidth(), onSelect(event|null)}
 constructor(chart,root,iconsRoot,opts={}){
  this.chart=chart;this.root=root;this.iconsRoot=iconsRoot;this.opts=opts;
  this.data=null;this.selectedId=null;
  if(root)root.dataset.layer='scanAiLayer';
  if(iconsRoot)iconsRoot.addEventListener('click',e=>{
   const btn=e.target.closest?.('[data-scan-pattern]');if(!btn)return;
   e.stopPropagation();
   const ev=(this.data?.events||[]).find(x=>x.scanId===btn.dataset.scanPattern)||null;
   this.select(ev&&this.selectedId!==ev.scanId?ev:null);
  });
 }
 select(ev){
  this.selectedId=ev?ev.scanId:null;
  this.render();
  this.opts.onSelect?.(ev);
 }
 setData(data){this.data=data||null;
  if(this.selectedId&&!(data?.events||[]).some(e=>e.scanId===this.selectedId))this.selectedId=null;
  this.render()}
 clear(){this.data=null;this.selectedId=null;this.render()}
 plotWidth(w){const sw=Number(this.opts.scaleWidth?.());return Math.max(0,w-(Number.isFinite(sw)&&sw>=0?sw:60))}
 render(){
  const {root,iconsRoot,chart,data}=this;if(!root)return;
  const w=root.parentElement?.clientWidth||0,h=root.parentElement?.clientHeight||0;
  const candles=chart.candles||chart.outer?.candles||[];
  if(!data||(!data.fib&&!data.events?.length)||!candles.length||w<20||h<20||this.opts.isVisible?.()===false){
   root.innerHTML='';root.dataset.scanPatterns='0';
   if(iconsRoot)iconsRoot.innerHTML='';
   return;
  }
  root.setAttribute('viewBox',`0 0 ${w} ${h}`);root.setAttribute('width',w);root.setAttribute('height',h);
  const plotW=this.plotWidth(w);
  const px=i=>chart.logicalToCoordinate(i),py=p=>chart.priceToCoordinate(p);
  const cap=n=>Math.max(-20000,Math.min(20000,n));
  const fmt=p=>this.opts.format?this.opts.format(p):String(p);
  const visible=(xa,xb)=>!(Math.max(xa,xb)<0||Math.min(xa,xb)>plotW);
  const text=(x,y,color,label,size=10,anchor='start')=>`<text x="${cap(x)}" y="${cap(y)}" text-anchor="${anchor}" fill="${color}" font-size="${size}" font-weight="700" paint-order="stroke" stroke="var(--tw-bg,#131722)" stroke-width="3">${esc(label)}</text>`;
  const parts=[`<defs><clipPath id="scanAiPlotClip"><rect x="0" y="0" width="${plotW}" height="${h}"/></clipPath></defs><g pointer-events="none" clip-path="url(#scanAiPlotClip)">`];
  const iconHtml=[];
  // --- Fibonacci A-B-C: garis putus-putus violet + label rasio/harga + penanda A/B/C
  if(data.fib){
   const {a,b,c,levels}=data.fib;
   const x0=px(a.index),x1=px(Math.max(c.index,data.lastIndex)+10);
   if([x0,x1].every(ok)&&visible(x0,x1)){
    for(const lv of levels){
     const y=py(lv.price);if(!ok(y))continue;
     parts.push(`<line data-scan-fib="${lv.ratio}" x1="${cap(x0)}" y1="${cap(y)}" x2="${cap(Math.min(x1,plotW))}" y2="${cap(y)}" stroke="${VIOLET}" stroke-opacity=".75" stroke-width="1.1" stroke-dasharray="5 4"/>`);
     parts.push(text(Math.max(2,x0)+4,y-4,LAV,lv.ratio+'  '+fmt(lv.price),9.5));
    }
    // Garis kaki A-B-C putus-putus.
    const pts=[[a,'A'],[b,'B'],[c,'C']].map(([p])=>[px(p.index),py(p.price)]);
    if(pts.every(([x,y])=>ok(x)&&ok(y))){
     parts.push(`<polyline data-scan-fib-leg="1" points="${pts.map(([x,y])=>cap(x)+','+cap(y)).join(' ')}" fill="none" stroke="${VIOLET}" stroke-opacity=".9" stroke-width="1.3" stroke-dasharray="6 4"/>`);
     [[a,'A'],[b,'B'],[c,'C']].forEach(([p,label],i)=>{
      const [x,y]=pts[i];
      parts.push(`<circle cx="${cap(x)}" cy="${cap(y)}" r="3" fill="${LAV}"/>`+text(Math.max(2,x+6),y-6,LAV,label,11));
     });
    }
   }
  }
  // --- Pola: zona, garis (tren/channel/neckline), titik pola, ikon tekan
  let drawn=0;
  for(const ev of data.events||[]){
   const sel=ev.scanId===this.selectedId;
   const color=DIR_COLOR[ev.direction]||DIR_COLOR.neutral;
   const xa=px(ev.startIndex),xb=px(ev.endIndex+8);
   if(![xa,xb].every(ok)||!visible(xa,xb))continue;
   drawn++;
   const zone=ev.zone||(ev.zones?.[0]?{top:ev.zones[0].top,bottom:ev.zones[0].bottom}:null);
   if(zone&&ok(zone.top)&&ok(zone.bottom)){
    const zy0=py(zone.top),zy1=py(zone.bottom);
    if([zy0,zy1].every(ok))parts.push(`<rect data-scan-zone="${esc(ev.scanId)}" x="${cap(Math.max(0,xa))}" y="${cap(Math.min(zy0,zy1))}" width="${Math.max(1,Math.min(xb,plotW)-Math.max(0,xa))}" height="${Math.max(1,Math.abs(zy1-zy0))}" fill="${color}" fill-opacity="${sel?.28:.1}" stroke="${color}" stroke-opacity="${sel?.95:.45}" stroke-width="${sel?1.6:1}" ${sel?'':'stroke-dasharray="5 4"'}/>`);
   }
   if(ev.points?.length>1){
    const pts=ev.points.map(p=>[px(p.index),py(p.price)]).filter(([x,y])=>ok(x)&&ok(y));
    if(pts.length>1)parts.push(`<polyline data-scan-points="${esc(ev.scanId)}" points="${pts.map(([x,y])=>cap(x)+','+cap(y)).join(' ')}" fill="none" stroke="${VIOLET}" stroke-opacity="${sel?1:.65}" stroke-width="${sel?1.8:1.2}" stroke-dasharray="6 4"/>`);
   }
   for(const l of ev.lines||[]){
    const x1=px(l.from.index),y1=py(l.from.price),x2=px(l.to.index),y2=py(l.to.price);
    if(![x1,y1,x2,y2].every(ok)||!visible(x1,x2))continue;
    parts.push(`<line data-scan-line="${esc(ev.scanId)}" x1="${cap(x1)}" y1="${cap(y1)}" x2="${cap(x2)}" y2="${cap(y2)}" stroke="${VIOLET}" stroke-opacity="${sel?1:.7}" stroke-width="${sel?1.8:1.2}" stroke-dasharray="6 4"/>`);
   }
   if(sel&&ok(ev.neckline)){
    const y=py(ev.neckline);
    if(ok(y))parts.push(`<line data-scan-neckline="1" x1="${cap(Math.max(0,xa))}" y1="${cap(y)}" x2="${cap(Math.min(xb,plotW))}" y2="${cap(y)}" stroke="${LAV}" stroke-width="1.4" stroke-dasharray="2 3"/>`+text(Math.max(0,xa)+4,y-4,LAV,'Neckline '+fmt(ev.neckline),9.5));
   }
   if(sel&&ok(ev.target)){
    const y=py(ev.target);
    if(ok(y))parts.push(`<line data-scan-target="1" x1="${cap(Math.max(0,xa))}" y1="${cap(y)}" x2="${cap(Math.min(xb,plotW))}" y2="${cap(y)}" stroke="${color}" stroke-width="1.4" stroke-dasharray="6 4"/>`+text(Math.max(0,xa)+4,y-4,color,'Target '+fmt(ev.target),9.5));
   }
   // Ikon penanda di titik akhir pola (atau marker pertama), bisa ditekan.
   const anchor=ev.markers?.at(-1)||ev.points?.at(-1)||{index:ev.endIndex,price:zone?.top};
   const ix=px(anchor.index),iy=ok(anchor.price)?py(anchor.price):null;
   if(ok(ix)&&ok(iy)&&ix>=-14&&ix<=plotW){
    const glyph=ev.direction==='bullish'?'▲':ev.direction==='bearish'?'▼':'◆';
    iconHtml.push(`<button type="button" class="scan-ai-icon${sel?' on':''}" data-scan-pattern="${esc(ev.scanId)}" aria-label="Pola ${esc(ev.label)}" aria-pressed="${sel}" title="${esc(ev.label)}" style="left:${cap(ix)}px;top:${cap(iy)}px;color:${sel?'#171321':color}">${glyph}</button>`);
   }
  }
  parts.push('</g>');
  root.innerHTML=parts.join('');
  root.dataset.scanPatterns=String(drawn);
  root.dataset.scanFib=data.fib?'1':'0';
  if(iconsRoot)iconsRoot.innerHTML=iconHtml.join('');
 }
}
