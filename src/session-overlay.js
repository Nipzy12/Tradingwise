// Overlay arsiran Sesi Market (Tahap 2). Pola yang sama dengan SMCOverlay:
// SVG di dalam #chartStage, digambar ulang saat ukuran / rentang terlihat berubah.
// Arsiran tipis (fill-opacity 0.07) supaya candle tetap terbaca; label nama sesi +
// jam lokal di tepi atas blok. Hanya overlay waktu — tidak mengubah data chart.
const escapeXml=text=>String(text??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
export class SessionOverlay{
  constructor(chart,root){this.chart=chart;this.root=root;this.ranges=[];this.settings=null;this.renderCount=0;}
  setData(ranges,settings){this.ranges=Array.isArray(ranges)?ranges:[];this.settings=settings||null;this.render();}
  clear(){this.ranges=[];this.render();}
  // x untuk detik UTC: pakai timeToCoordinate bila tersedia, kalau tidak interpolasi
  // indeks logis dari candle (fallback canvas engine tidak punya timeToCoordinate).
  xFor(time){
    const {chart}=this;
    try{const x=chart.timeToCoordinate?.(time);if(Number.isFinite(x))return x}catch{}
    const cs=chart.candles||[];if(!cs.length)return null;
    let lo=0,hi=cs.length-1;
    if(time<=cs[0].time)return chart.logicalToCoordinate(0);
    if(time>=cs[hi].time)return chart.logicalToCoordinate(hi);
    while(lo<hi-1){const mid=(lo+hi)>>1;if(cs[mid].time<=time)lo=mid;else hi=mid}
    const span=cs[hi].time-cs[lo].time||1,frac=(time-cs[lo].time)/span;
    return chart.logicalToCoordinate(lo+frac);
  }
  render(){
    const {root,chart,ranges,settings}=this;if(!root)return;
    const w=root.parentElement.clientWidth,h=root.parentElement.clientHeight;
    if(!ranges.length||!settings||!chart.candles.length||w<20||h<20){root.innerHTML='';return}
    root.setAttribute('viewBox',`0 0 ${w} ${h}`);root.setAttribute('width',w);root.setAttribute('height',h);
    const cap=n=>Math.max(-20000,Math.min(20000,n));
    const plotH=Math.max(0,h-27),plotW=Math.max(0,w-66);
    const parts=[`<defs><clipPath id="sessionPlotClip"><rect x="0" y="0" width="${plotW}" height="${plotH}"/></clipPath></defs><g clip-path="url(#sessionPlotClip)" pointer-events="none">`];
    for(const r of ranges){
      const x1=this.xFor(r.start),x2=this.xFor(r.end);
      if(!Number.isFinite(x1)||!Number.isFinite(x2))continue;
      const x=cap(Math.min(x1,x2)),width=Math.max(1,Math.min(40000,Math.abs(x2-x1)));
      if(x>plotW||x+width<0)continue;
      parts.push(`<rect x="${x}" y="0" width="${width}" height="${plotH}" fill="${r.color}" fill-opacity="0.07"/>`);
      if(settings.showLabels!==false&&width>=34){
        parts.push(`<text x="${cap(x+4)}" y="12" fill="${r.color}" font-size="10" font-weight="600" paint-order="stroke" stroke="#0e1219" stroke-width="3">${escapeXml(r.label)}</text>`);
      }
    }
    parts.push('</g>');root.innerHTML=parts.join('');this.renderCount++;
  }
}
