// ScanAiOverlay (2026-12-30, koreksi observasi langsung Charting.com):
// Scan AI aktif memunculkan toolbar "Saran" (sparkle, Mendalam/Normal,
// "Saran · N", "Terima semua (N)") + ikon saran pill gelap di dekat pola
// dengan pratinjau garis PUTUS-PUTUS tipis. KLIK ikon = "Tambahkan ke
// grafik": saran jadi drawing SOLID permanen (callback onAccept di app),
// ikon hilang diganti saran berikutnya dari antrean, total tetap.
// HOVER/long-press ikon = kartu penjelasan (nama, badge arah, harga+persen
// dari harga kini, alasan, tren TF) + tombol Tambahkan ke grafik & Tanya AI.
// Klik area kosong tidak menutup apa pun. Matikan Scan AI: toolbar+ikon
// hilang, drawing yang sudah ditambahkan tetap (milik sistem drawing).
// Data dari mesin pola existing (swing pivots + detectPatterns).
const esc=t=>String(t??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const ok=Number.isFinite;
export const SCAN_FIB_RATIOS=Object.freeze([0,0.236,0.382,0.5,0.618,1]);
export const SCAN_SLOTS=Object.freeze({normal:6,mendalam:10});
const VIOLET='#a78bfa',LAV='#d8ccff';
const DIR_LABEL={bullish:'Bullish',bearish:'Bearish',neutral:'Netral'};
const REASON={
 candlestick:'Pola candlestick terkonfirmasi pada candle tertutup di area ini.',
 classic:'Struktur pola klasik terdeteksi dari swing pivot terakhir.',
 harmonic:'Rasio harmonik XABCD mendekati zona reversal potensial.',
 liquidity:'Jejak sapuan likuiditas terdeteksi di sekitar level ini.',
 gap:'Celah harga (imbalance) belum terisi penuh di zona ini.',
 compression:'Harga terkompresi dalam rentang sempit, rawan breakout.',
 trendline:'Garis tren dengan sentuhan berulang menopang/menahan harga.',
 fib:'Level retracement Fibonacci dari kaki swing A-B-C terakhir.'};

// Bangun antrean saran dari candle tertutup: saran Fibonacci A/B/C +
// event pola terkonfirmasi (semua kategori mesin existing), terbaru dulu
// dalam antrean tampil; sisanya menunggu sebagai pengganti.
export function buildScanAiData(candles,{pivots=[],events=[],maxQueue=30}={}){
 const cs=Array.isArray(candles)?candles:[];
 const suggestions=[];
 const pv=(pivots||[]).filter(p=>ok(p?.index)&&ok(p?.price));
 let fib=null;
 if(pv.length>=3&&cs.length){
  const [a,b,c]=pv.slice(-3);
  fib={a,b,c,levels:SCAN_FIB_RATIOS.map(r=>({ratio:r,price:b.price+(a.price-b.price)*r}))};
  suggestions.push({scanId:'fib-'+a.index+'-'+b.index+'-'+c.index,kind:'fib',category:'fib',
   label:'Fibonacci Retracement',direction:b.price>a.price?'bullish':'bearish',
   startIndex:a.index,endIndex:c.index,fib,price:c.price,quality:null,
   anchor:{index:c.index,price:c.price},reason:REASON.fib});
 }
 const evs=(events||[]).filter(ev=>ev&&ok(ev.startIndex)&&ok(ev.endIndex))
  .slice().sort((x,y)=>y.endIndex-x.endIndex).slice(0,maxQueue)
  .map((ev,i)=>({...ev,scanId:ev.kind+'-'+ev.endIndex+'-'+i,
   price:ev.neckline??ev.zone?.top??ev.points?.at(-1)?.price??ev.markers?.at(-1)?.price,
   reason:ev.reason||REASON[ev.category]||'Pola terdeteksi mesin Auto-Detect di area ini.'}));
 suggestions.push(...evs);
 return {fib,suggestions,events:evs,lastIndex:Math.max(0,cs.length-1)};
}

// Glif ikon saran gaya Charting (gambar sendiri, garis putih tipis):
// support/resistance garis+titik, fibo lingkaran diagonal, harmonik M/W,
// FVG kotak, kanal/tren diagonal, candlestick dua lilin.
export function scanGlyph(ev){
 const s='fill="none" stroke="#e6e9f0" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"';
 const wrap=inner=>`<svg viewBox="0 0 24 16" width="19" height="13" aria-hidden="true">${inner}</svg>`;
 if(ev.kind==='fib')return wrap(`<g ${s}><circle cx="6" cy="11" r="3.2"/><circle cx="12" cy="8" r="3.2"/><circle cx="18" cy="5" r="3.2"/></g>`);
 if(ev.category==='harmonic')return wrap(`<polyline ${s} points="2,12 6,4 10,10 14,4 18,10 22,5"/>`);
 if(ev.category==='gap'||/fvg/i.test(ev.kind||''))return wrap(`<g ${s}><rect x="4" y="3" width="16" height="10" rx="1"/><line x1="4" y1="8" x2="20" y2="8" stroke-dasharray="2.5 2"/></g>`);
 if(ev.category==='trendline'||ev.category==='compression')return wrap(`<g ${s}><line x1="3" y1="13" x2="21" y2="4"/><line x1="3" y1="9" x2="21" y2="1" opacity=".55"/></g>`);
 if(ev.category==='candlestick')return wrap(`<g ${s}><line x1="8" y1="2" x2="8" y2="14"/><rect x="5.5" y="5" width="5" height="6"/><line x1="16" y1="1" x2="16" y2="13"/><rect x="13.5" y="3" width="5" height="7"/></g>`);
 if(ev.category==='liquidity')return wrap(`<g ${s}><line x1="2" y1="6" x2="22" y2="6"/><polyline points="9,6 12,12 15,6"/></g>`);
 // klasik / support-resistance: garis + titik sentuh
 return wrap(`<g ${s}><line x1="2" y1="11" x2="22" y2="11"/><circle cx="7" cy="11" r="1.6" fill="#e6e9f0"/><circle cx="17" cy="11" r="1.6" fill="#e6e9f0"/><polyline points="4,4 7,11 12,5 17,11 20,5"/></g>`);
}

export class ScanAiOverlay{
 // opts: {format(price), isVisible(), scaleWidth(), mode, currentPrice(),
 //        trendText(), onAccept(ev), onAcceptAll(list), onMode(mode), onAskAi(ev), onClose()}
 constructor(chart,root,iconsRoot,barRoot,cardRoot,opts={}){
  this.chart=chart;this.root=root;this.iconsRoot=iconsRoot;this.barRoot=barRoot;this.cardRoot=cardRoot;this.opts=opts;
  this.data=null;this.queue=[];this.accepted=new Set();this.mode=opts.mode==='mendalam'?'mendalam':'normal';
  this.cardId=null;this.longPressFired=false;
  if(root)root.dataset.layer='scanAiLayer';
  iconsRoot?.addEventListener?.('click',e=>{
   const btn=e.target.closest?.('[data-scan-pattern]');if(!btn)return;
   e.stopPropagation();
   if(this.longPressFired){this.longPressFired=false;return}
   const ev=this.visible().find(x=>x.scanId===btn.dataset.scanPattern);
   if(ev)this.opts.onAccept?.(ev);
  });
  iconsRoot?.addEventListener?.('pointerover',e=>{
   if(e.pointerType&&e.pointerType!=='mouse')return;
   const btn=e.target.closest?.('[data-scan-pattern]');if(!btn)return;
   const ev=this.visible().find(x=>x.scanId===btn.dataset.scanPattern);
   if(ev)this.showCard(ev,btn);
  });
  iconsRoot?.addEventListener?.('pointerdown',e=>{
   const btn=e.target.closest?.('[data-scan-pattern]');if(!btn||e.pointerType==='mouse')return;
   const ev=this.visible().find(x=>x.scanId===btn.dataset.scanPattern);if(!ev)return;
   clearTimeout(this.pressTimer);
   this.pressTimer=setTimeout(()=>{this.longPressFired=true;this.showCard(ev,btn)},450);
  });
  for(const t of ['pointerup','pointercancel','pointerleave'])
   iconsRoot?.addEventListener?.(t,()=>clearTimeout(this.pressTimer));
  barRoot?.addEventListener?.('click',e=>{
   const modeBtn=e.target.closest?.('[data-scan-mode]');
   if(modeBtn){if(modeBtn.dataset.scanMode!==this.mode)this.opts.onMode?.(modeBtn.dataset.scanMode);return}
   if(e.target.closest?.('[data-scan-close]')){this.opts.onClose?.();return}
   if(e.target.closest?.('[data-scan-accept-all]'))this.opts.onAcceptAll?.(this.visible());
  });
  cardRoot?.addEventListener?.('click',e=>{
   const ev=this.queue.find(x=>x.scanId===this.cardId);if(!ev)return;
   if(e.target.closest?.('[data-scan-add]')){this.hideCard();this.opts.onAccept?.(ev)}
   else if(e.target.closest?.('[data-scan-ask]')){this.hideCard();this.opts.onAskAi?.(ev)}
  });
  cardRoot?.addEventListener?.('pointerleave',e=>{if(!e.pointerType||e.pointerType==='mouse')this.hideCard()});
 }
 slots(){return SCAN_SLOTS[this.mode]||SCAN_SLOTS.normal}
 visible(){return this.queue.slice(0,this.slots())}
 setMode(mode){this.mode=mode==='mendalam'?'mendalam':'normal';this.render()}
 resetAccepted(){this.accepted.clear()}
 // Saran diterima: keluar antrean, saran berikutnya mengisi slot (total tetap).
 accept(id){
  const ev=this.queue.find(x=>x.scanId===id)||null;
  if(ev){this.accepted.add(id);this.queue=this.queue.filter(x=>x.scanId!==id);if(this.cardId===id)this.hideCard();this.render()}
  return ev;
 }
 acceptAllVisible(){
  const list=this.visible();
  for(const ev of list)this.accepted.add(ev.scanId);
  this.queue=this.queue.slice(list.length);this.hideCard();this.render();
  return list;
 }
 setData(data){
  this.data=data||null;
  this.queue=(data?.suggestions||[]).filter(ev=>!this.accepted.has(ev.scanId));
  if(this.cardId&&!this.queue.some(e=>e.scanId===this.cardId))this.hideCard();
  this.render();
 }
 clear(){this.data=null;this.queue=[];this.hideCard();this.render()}
 plotWidth(w){const sw=Number(this.opts.scaleWidth?.());return Math.max(0,w-(Number.isFinite(sw)&&sw>=0?sw:60))}
 showCard(ev,btn){
  const card=this.cardRoot;if(!card)return;
  this.cardId=ev.scanId;
  const fmt=p=>this.opts.format?this.opts.format(p):String(p);
  const cur=Number(this.opts.currentPrice?.());
  const pct=ok(ev.price)&&ok(cur)&&cur?((ev.price-cur)/Math.abs(cur)*100):null;
  const trend=this.opts.trendText?.()||'';
  card.innerHTML=
   `<div class="scan-card-head"><strong>${esc(ev.label)}</strong>`+
   `<span class="scan-card-badge ${esc(ev.direction||'neutral')}">${esc(DIR_LABEL[ev.direction]||'Netral')}</span></div>`+
   (ok(ev.price)?`<div class="scan-card-price">${esc(fmt(ev.price))}${pct!==null?` <span class="${pct>=0?'up':'down'}">${pct>=0?'+':''}${pct.toFixed(2)}%</span>`:''}</div>`:'')+
   `<p class="scan-card-reason">${esc(ev.reason||'')}</p>`+
   (trend?`<div class="scan-card-trend">${esc(trend)}</div>`:'')+
   `<div class="scan-card-actions"><button type="button" data-scan-add>Tambahkan ke grafik</button>`+
   `<button type="button" data-scan-ask>Tanya AI</button></div>`;
  card.classList.remove('hidden');
  // Posisikan dekat ikon, tetap di dalam stage.
  const stage=card.parentElement,sw=stage?.clientWidth||390,sh=stage?.clientHeight||600;
  const bx=parseFloat(btn?.style?.left)||sw/2,by=parseFloat(btn?.style?.top)||sh/2;
  card.style.left=Math.max(8,Math.min(bx+16,sw-252))+'px';
  card.style.top=Math.max(8,Math.min(by-20,sh-210))+'px';
 }
 hideCard(){this.cardId=null;if(this.cardRoot){this.cardRoot.classList.add('hidden');this.cardRoot.innerHTML=''}}
 renderToolbar(count){
  const bar=this.barRoot;if(!bar)return;
  if(!this.data){bar.classList.add('hidden');bar.innerHTML='';return}
  bar.classList.remove('hidden');
  bar.innerHTML=
   `<span class="scan-bar-spark" aria-hidden="true">✦</span>`+
   `<span class="scan-bar-seg" role="group" aria-label="Kedalaman Scan AI">`+
   `<button type="button" data-scan-mode="mendalam" class="${this.mode==='mendalam'?'on':''}" aria-pressed="${this.mode==='mendalam'}">Mendalam</button>`+
   `<button type="button" data-scan-mode="normal" class="${this.mode==='normal'?'on':''}" aria-pressed="${this.mode==='normal'}">Normal</button></span>`+
   `<span class="scan-bar-count">Saran · ${count}</span>`+
   `<button type="button" class="scan-bar-accept" data-scan-accept-all ${count?'':'disabled'}>Terima semua (${count})</button>`+
   `<button type="button" class="scan-bar-close" data-scan-close aria-label="Tutup Scan AI" title="Tutup Scan AI">×</button>`;
 }
 render(){
  const {root,iconsRoot,chart,data}=this;if(!root)return;
  const vis=this.visible();
  this.renderToolbar(data?vis.length:0);
  const w=root.parentElement?.clientWidth||0,h=root.parentElement?.clientHeight||0;
  const candles=chart.candles||chart.outer?.candles||[];
  if(!data||!vis.length||!candles.length||w<20||h<20||this.opts.isVisible?.()===false){
   root.innerHTML='';root.dataset.scanPatterns='0';
   if(iconsRoot)iconsRoot.innerHTML='';
   return;
  }
  root.setAttribute('viewBox',`0 0 ${w} ${h}`);root.setAttribute('width',w);root.setAttribute('height',h);
  const plotW=this.plotWidth(w);
  const px=i=>chart.logicalToCoordinate(i),py=p=>chart.priceToCoordinate(p);
  const cap=n=>Math.max(-20000,Math.min(20000,n));
  const visibleX=(xa,xb)=>!(Math.max(xa,xb)<0||Math.min(xa,xb)>plotW);
  const parts=[`<defs><clipPath id="scanAiPlotClip"><rect x="0" y="0" width="${plotW}" height="${h}"/></clipPath></defs><g pointer-events="none" clip-path="url(#scanAiPlotClip)">`];
  const iconHtml=[];let drawn=0;
  for(const ev of vis){
   const xa=px(ev.startIndex),xb=px(ev.endIndex+8);
   if(![xa,xb].every(ok)||!visibleX(xa,xb))continue;
   drawn++;
   if(ev.kind==='fib'&&ev.fib){
    const {a,b,c,levels}=ev.fib,x0=px(a.index),x1=Math.min(px(Math.max(c.index,data.lastIndex)+10),plotW);
    if([x0,x1].every(ok)){
     for(const lv of levels){
      const y=py(lv.price);if(!ok(y))continue;
      parts.push(`<line data-scan-fib="${lv.ratio}" x1="${cap(Math.max(0,x0))}" y1="${cap(y)}" x2="${cap(x1)}" y2="${cap(y)}" stroke="${VIOLET}" stroke-opacity=".6" stroke-width="1" stroke-dasharray="5 4"/>`);
     }
     const pts=[[a],[b],[c]].map(([p])=>[px(p.index),py(p.price)]);
     if(pts.every(([x,y])=>ok(x)&&ok(y)))
      parts.push(`<polyline data-scan-fib-leg="1" points="${pts.map(([x,y])=>cap(x)+','+cap(y)).join(' ')}" fill="none" stroke="${VIOLET}" stroke-opacity=".8" stroke-width="1.1" stroke-dasharray="6 4"/>`);
    }
   }else{
    const zone=ev.zone||(ev.zones?.[0]?{top:ev.zones[0].top,bottom:ev.zones[0].bottom}:null);
    if(zone&&ok(zone.top)&&ok(zone.bottom)){
     const zy0=py(zone.top),zy1=py(zone.bottom);
     if([zy0,zy1].every(ok))
      parts.push(`<rect data-scan-zone="${esc(ev.scanId)}" x="${cap(Math.max(0,xa))}" y="${cap(Math.min(zy0,zy1))}" width="${Math.max(1,Math.min(xb,plotW)-Math.max(0,xa))}" height="${Math.max(1,Math.abs(zy1-zy0))}" fill="${VIOLET}" fill-opacity=".07" stroke="${VIOLET}" stroke-opacity=".5" stroke-width="1" stroke-dasharray="5 4"/>`);
    }
    if(ev.points?.length>1){
     const pts=ev.points.map(p=>[px(p.index),py(p.price)]).filter(([x,y])=>ok(x)&&ok(y));
     if(pts.length>1)parts.push(`<polyline data-scan-points="${esc(ev.scanId)}" points="${pts.map(([x,y])=>cap(x)+','+cap(y)).join(' ')}" fill="none" stroke="${VIOLET}" stroke-opacity=".65" stroke-width="1.1" stroke-dasharray="6 4"/>`);
    }
    for(const l of ev.lines||[]){
     const x1=px(l.from.index),y1=py(l.from.price),x2=px(l.to.index),y2=py(l.to.price);
     if(![x1,y1,x2,y2].every(ok)||!visibleX(x1,x2))continue;
     parts.push(`<line data-scan-line="${esc(ev.scanId)}" x1="${cap(x1)}" y1="${cap(y1)}" x2="${cap(x2)}" y2="${cap(y2)}" stroke="${VIOLET}" stroke-opacity=".65" stroke-width="1.1" stroke-dasharray="6 4"/>`);
    }
    if(ok(ev.neckline)){
     const y=py(ev.neckline);
     if(ok(y))parts.push(`<line data-scan-neckline="${esc(ev.scanId)}" x1="${cap(Math.max(0,xa))}" y1="${cap(y)}" x2="${cap(Math.min(xb,plotW))}" y2="${cap(y)}" stroke="${LAV}" stroke-opacity=".55" stroke-width="1" stroke-dasharray="5 4"/>`);
    }
   }
   // Ikon saran pill di dekat pola: klik = tambahkan ke grafik.
   const anchor=ev.anchor||ev.markers?.at(-1)||ev.points?.at(-1)||{index:ev.endIndex,price:ev.price};
   const ix=px(anchor.index),iy=ok(anchor.price)?py(anchor.price):null;
   if(ok(ix)&&ok(iy)&&ix>=-20&&ix<=plotW)
    iconHtml.push(`<button type="button" class="scan-ai-icon" data-scan-pattern="${esc(ev.scanId)}" aria-label="Tambahkan saran ${esc(ev.label)} ke grafik" title="${esc(ev.label)} — klik untuk menambahkan" style="left:${cap(ix)}px;top:${cap(iy)}px">${scanGlyph(ev)}</button>`);
  }
  parts.push('</g>');
  root.innerHTML=parts.join('');
  root.dataset.scanPatterns=String(drawn);
  root.dataset.scanQueue=String(this.queue.length);
  if(iconsRoot)iconsRoot.innerHTML=iconHtml.join('');
 }
}
