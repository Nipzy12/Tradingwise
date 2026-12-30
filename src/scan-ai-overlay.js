// ScanAiOverlay (2026-12-30): overlay pola otomatis gaya Charting saat Scan AI aktif.
// Data dari mesin Auto-Detect existing (swing pivots + detectPatterns) — modul ini
// hanya menggambar: garis Fibonacci putus-putus violet (A/B/C), garis tren/channel/
// neckline pola, zona pola, dan ikon penanda pola kecil yang bisa DITEKAN.
// Ikon = tombol HTML di atas SVG; tap ikon memunculkan GAMBAR ZONA pola itu langsung
// di chart gaya oranye (blok zona, Support/Resistance berlabel, garis tren berlabel,
// pita fibo berwarna) — BUKAN kartu detail. Tap ikon sama/di luar: zona hilang.
const esc=t=>String(t??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const ok=Number.isFinite;
export const SCAN_FIB_RATIOS=Object.freeze([0,0.236,0.382,0.5,0.618,1]);
const VIOLET='#a78bfa',LAV='#d8ccff',ORANGE='#f5a623';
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
  // --- Pita zona fibo berwarna (hijau/merah/cokelat) saat pola dipilih, gaya Charting
  if(this.selectedId&&data.fib){
   const {a,b,c,levels}=data.fib,fx0=px(a.index),fx1=px(c.index);
   const bandColors=['#26a69a','#f23645','#8a6d1f','#26a69a','#f23645'];
   if([fx0,fx1].every(ok)&&visible(fx0,fx1)){
    for(let i=0;i<levels.length-1;i++){
     const y0=py(levels[i].price),y1=py(levels[i+1].price);if(![y0,y1].every(ok))continue;
     const bx=Math.max(0,Math.min(fx0,fx1)),bw=Math.max(1,Math.min(Math.max(fx0,fx1),plotW)-bx);
     parts.push(`<rect data-scan-fib-band="${levels[i].ratio}" x="${cap(bx)}" y="${cap(Math.min(y0,y1))}" width="${cap(bw)}" height="${Math.max(1,Math.abs(y1-y0))}" fill="${bandColors[i%bandColors.length]}" fill-opacity=".16"/>`);
     const pct=b.price?((levels[i].price-b.price)/Math.abs(b.price)*100):0;
     parts.push(text(bx+4,Math.min(y0,y1)+13,ORANGE,(pct>0?'+':'')+pct.toFixed(2)+'%',9.5));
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
   let zone=ev.zone||(ev.zones?.[0]?{top:ev.zones[0].top,bottom:ev.zones[0].bottom}:null);
   // Zona terpilih = struktur pola penuh (titik pola + neckline), bukan hanya
   // zona sempit candlestick — gaya gambar zona Charting.
   if(sel&&(zone||ev.points?.length)){
    const prices=[zone?.top,zone?.bottom,ev.neckline,...(ev.points||[]).map(pt=>pt.price)].filter(ok);
    if(prices.length)zone={top:Math.max(...prices),bottom:Math.min(...prices)};
   }
   if(zone&&ok(zone.top)&&ok(zone.bottom)){
    const zy0=py(zone.top),zy1=py(zone.bottom);
    if([zy0,zy1].every(ok)){
     if(sel){
      // Gambar zona oranye memanjang ke kanan: blok transparan + garis
      // Resistance (atas) / Support (bawah) berlabel harga, gaya Charting.
      const zx=Math.max(0,xa);
      parts.push(`<rect data-scan-zone="${esc(ev.scanId)}" data-scan-zone-orange="1" x="${cap(zx)}" y="${cap(Math.min(zy0,zy1))}" width="${Math.max(1,plotW-zx)}" height="${Math.max(1,Math.abs(zy1-zy0))}" fill="${ORANGE}" fill-opacity=".13"/>`);
      parts.push(`<line data-scan-resistance="1" x1="${cap(zx)}" y1="${cap(zy0)}" x2="${cap(plotW)}" y2="${cap(zy0)}" stroke="${ORANGE}" stroke-width="2"/>`+text(plotW-4,zy0-5,ORANGE,'Resistance '+fmt(zone.top),10.5,'end'));
      parts.push(`<line data-scan-support="1" x1="${cap(zx)}" y1="${cap(zy1)}" x2="${cap(plotW)}" y2="${cap(zy1)}" stroke="${ORANGE}" stroke-width="2"/>`+text(plotW-4,zy1-5,ORANGE,'Support '+fmt(zone.bottom),10.5,'end'));
     }else{
      parts.push(`<rect data-scan-zone="${esc(ev.scanId)}" x="${cap(Math.max(0,xa))}" y="${cap(Math.min(zy0,zy1))}" width="${Math.max(1,Math.min(xb,plotW)-Math.max(0,xa))}" height="${Math.max(1,Math.abs(zy1-zy0))}" fill="${color}" fill-opacity=".1" stroke="${color}" stroke-opacity=".45" stroke-width="1" stroke-dasharray="5 4"/>`);
     }
    }
   }
   if(ev.points?.length>1){
    const pts=ev.points.map(p=>[px(p.index),py(p.price)]).filter(([x,y])=>ok(x)&&ok(y));
    if(pts.length>1)parts.push(`<polyline data-scan-points="${esc(ev.scanId)}" points="${pts.map(([x,y])=>cap(x)+','+cap(y)).join(' ')}" fill="none" stroke="${sel?ORANGE:VIOLET}" stroke-opacity="${sel?1:.65}" stroke-width="${sel?2:1.2}" ${sel?'':'stroke-dasharray="6 4"'}/>`);
   }
   for(const l of ev.lines||[]){
    const x1=px(l.from.index),y1=py(l.from.price),x2=px(l.to.index),y2=py(l.to.price);
    if(![x1,y1,x2,y2].every(ok)||!visible(x1,x2))continue;
    if(sel){
     const slope=x2!==x1?(y2-y1)/(x2-x1):0,ex=plotW,ey=y2+slope*(ex-x2);
     const ang=Math.atan2(ey-y1,ex-x1)*180/Math.PI;
     const rising=l.to.price>l.from.price;
     parts.push(`<line data-scan-line="${esc(ev.scanId)}" data-scan-trendline="1" x1="${cap(x1)}" y1="${cap(y1)}" x2="${cap(ex)}" y2="${cap(ey)}" stroke="${ORANGE}" stroke-width="1.8"/>`);
     parts.push(`<text data-scan-trendlabel="1" x="${cap((x1+Math.min(ex,x2+80))/2)}" y="${cap((y1+y2)/2-6)}" fill="${ORANGE}" font-size="10.5" font-weight="700" text-anchor="middle" transform="rotate(${ang.toFixed(1)} ${cap((x1+x2)/2)} ${cap((y1+y2)/2)})" paint-order="stroke" stroke="var(--tw-bg,#131722)" stroke-width="3">${rising?'Garis tren resistance':'Garis tren support'}</text>`);
    }else{
     parts.push(`<line data-scan-line="${esc(ev.scanId)}" x1="${cap(x1)}" y1="${cap(y1)}" x2="${cap(x2)}" y2="${cap(y2)}" stroke="${VIOLET}" stroke-opacity=".7" stroke-width="1.2" stroke-dasharray="6 4"/>`);
    }
   }
   if(sel&&ok(ev.neckline)){
    const y=py(ev.neckline);
    if(ok(y))parts.push(`<line data-scan-neckline="1" x1="${cap(Math.max(0,xa))}" y1="${cap(y)}" x2="${cap(plotW)}" y2="${cap(y)}" stroke="${ORANGE}" stroke-width="2"/>`+text(plotW-4,y-5,ORANGE,(ev.direction==='bearish'?'Support ':'Resistance ')+fmt(ev.neckline),10.5,'end'));
   }
   if(sel&&ok(ev.target)){
    const y=py(ev.target);
    if(ok(y))parts.push(`<line data-scan-target="1" x1="${cap(Math.max(0,xa))}" y1="${cap(y)}" x2="${cap(plotW)}" y2="${cap(y)}" stroke="${ORANGE}" stroke-width="1.6" stroke-dasharray="6 4"/>`+text(plotW-4,y-5,ORANGE,'Target '+fmt(ev.target),10.5,'end'));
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
