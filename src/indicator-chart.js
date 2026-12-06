// Indicator rendering for the Lightweight Charts engine (v5 panes API).
// - One LWC series per plot; overlay=false indicators get their own pane below the main chart (dynamic indexes),
//   panes disappear when the indicator is removed or hidden.
// - Structural changes rebuild the series; otherwise only data changes are pushed (series.update() for the
//   forming / newly appended bar, setData() otherwise), so live ticks do not re-create every series.
// - A canvas primitive per pane draws fills (band between two plots / hlines), boxes (S&D, OB, FVG), line segments
//   (trendlines, S&R levels, ZigZag, BOS/CHoCH), hlines and the pane title. Markers use createSeriesMarkers.
const DASH={solid:[],dashed:[6,4],dotted:[2,3]};
const withAlpha=(c,a)=>{const m=/^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(String(c||''));if(!m)return c;return '#'+m[1]+Math.round(Math.max(0,Math.min(1,a))*255).toString(16).padStart(2,'0')};
function autoPrecision(values){let m=0;for(let i=Math.max(0,values.length-200);i<values.length;i++){const v=Math.abs(values[i].value);if(Number.isFinite(v)&&v>m)m=v}if(!m)return 2;if(m>=1000)return 2;if(m>=1)return 2;return Math.min(8,Math.max(2,Math.ceil(-Math.log10(m))+3))}
class StudyPrimitive{
 constructor(renderer){this.r=renderer;this.items=[];this.title=[];this.series=null;this.chart=null;this.request=null;const self=this;
  const view=z=>({zOrder:()=>z,renderer:()=>({draw:target=>target.useMediaCoordinateSpace(({context,mediaSize})=>self.paint(context,mediaSize,z))})});
  this.views=[view('bottom'),view('top')]}
 attached({chart,series,requestUpdate}){this.chart=chart;this.series=series;this.request=requestUpdate}
 detached(){this.chart=null;this.series=null;this.request=null}
 updateAllViews(){}
 paneViews(){return this.views}
 update(items,title,scaleHlines){this.items=items;this.title=title;this.scaleHlines=scaleHlines;this.request?.()}
 // Oscillator panes keep their hlines (e.g. RSI 70 / 30) inside the autoscaled range.
 autoscaleInfo(){if(!this.scaleHlines)return null;const ps=[];for(const o of this.items)for(const h of o.hlines)ps.push(h.price);if(!ps.length)return null;return {priceRange:{minValue:Math.min(...ps),maxValue:Math.max(...ps)}}}
 paint(ctx,size,z){
  if(!this.chart||!this.series)return;const ts=this.chart.timeScale(),r=ts.getVisibleLogicalRange();if(!r)return;
  const X=i=>ts.logicalToCoordinate(i),Y=p=>this.series.priceToCoordinate(p),W=size.width,from=Math.floor(r.from)-2,to=Math.ceil(r.to)+2;
  const theme=this.r.theme();ctx.save();
  try{
   for(const o of this.items){
    if(z==='bottom'){
     for(const f of o.fills)this.fill(ctx,f,X,Y,W,from,to);
     for(const b of o.boxes){if(b.right!==null&&b.right<from)continue;if(b.left>to)continue;const x1=X(b.left),x2=b.right===null?W:X(b.right),y1=Y(b.top),y2=Y(b.bottom);if([x1,x2,y1,y2].some(v=>v===null||!Number.isFinite(v)))continue;
      const x=Math.max(-10,Math.min(x1,x2)),w=Math.min(W+10,Math.max(x1,x2))-x,y=Math.min(y1,y2),h=Math.max(1,Math.abs(y2-y1));ctx.fillStyle=b.color;ctx.fillRect(x,y,w,h);ctx.strokeStyle=b.border;ctx.lineWidth=1;ctx.strokeRect(Math.round(x)+.5,Math.round(y)+.5,Math.round(w),Math.round(h))}
    }else{
     for(const h of o.hlines){const y=Y(h.price);if(y===null)continue;ctx.strokeStyle=h.color;ctx.lineWidth=h.linewidth||1;ctx.setLineDash(DASH[h.linestyle]||DASH.dashed);ctx.beginPath();ctx.moveTo(0,Math.round(y)+.5);ctx.lineTo(W,Math.round(y)+.5);ctx.stroke()}
     ctx.setLineDash([]);
     for(const s of o.segments)this.segment(ctx,s,X,Y,W,from,to,theme);
     ctx.font='600 10px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.textBaseline='middle';
     for(const b of o.boxes){if(!b.text||(b.right!==null&&b.right<from)||b.left>to)continue;const x1=X(b.left),y1=Y(b.top);if(x1===null||y1===null)continue;this.label(ctx,b.text,Math.max(4,x1+4),y1+8,b.textColor||theme.text,theme,'left')}
    }
   }
   if(z==='top'&&this.title.length){ctx.font='11px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.textBaseline='middle';let y=12;for(const t of this.title){ctx.fillStyle=theme.muted;ctx.fillText(t,8,y);y+=15}}
  }catch(e){console.warn('Indicator primitive:',e)}
  ctx.restore();
 }
 fill(ctx,f,X,Y,W,from,to){
  if(f.hline&&f.hline.every(Number.isFinite)){const a=Y(f.hline[0]),b=Y(f.hline[1]);if(a===null||b===null)return;ctx.fillStyle=f.color;ctx.fillRect(0,Math.min(a,b),W,Math.abs(b-a));return}
  const pts=f.points;if(pts.length<2)return;let lo=0,hi=pts.length-1;while(lo<hi){const m=(lo+hi)>>1;if(pts[m].i<from)lo=m+1;else hi=m}
  // Contiguous runs of the same colour become one polygon.
  let run=[];const flush=()=>{if(run.length>=2){ctx.beginPath();run.forEach((p,k)=>k?ctx.lineTo(p.x,p.ya):ctx.moveTo(p.x,p.ya));for(let k=run.length-1;k>=0;k--)ctx.lineTo(run[k].x,run[k].yb);ctx.closePath();ctx.fillStyle=run[0].c;ctx.fill()}};
  for(let k=Math.max(0,lo-1);k<pts.length&&pts[k].i<=to;k++){const p=pts[k],x=X(p.i),ya=Y(p.a),yb=Y(p.b);if(x===null||ya===null||yb===null){flush();run=[];continue}
   const prev=run.at(-1);if(prev&&(p.i!==prev.i+1)){flush();run=[]}
   const node={x,ya,yb,c:p.color,i:p.i};if(prev&&prev.c!==p.color){run.push({...node,c:prev.c});flush();run=[node]}else run.push(node)}
  flush();
 }
 segment(ctx,s,X,Y,W,from,to,theme){
  if(s.textOnly){if(s.i1<from||s.i1>to)return;const x=X(s.i1),y=Y(s.p1);if(x===null||y===null)return;ctx.font='600 10px -apple-system,Segoe UI,sans-serif';ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillStyle=s.color;ctx.fillText(s.text.trim(),x,y+(s.labelAt==='above'?-9:9));ctx.textAlign='left';return}
  if(s.extend!=='right'&&Math.max(s.i1,s.i2)<from)return;if(Math.min(s.i1,s.i2)>to)return;
  let x1=X(s.i1),x2=X(s.i2);const y1=Y(s.p1),y2=Y(s.p2);if([x1,x2,y1,y2].some(v=>v===null||!Number.isFinite(v)))return;
  let ex=x2,ey=y2;if(s.extend==='right'){if(x2!==x1){const k=(y2-y1)/(x2-x1);ex=W;ey=y1+k*(W-x1)}else{ex=W;ey=y2}}
  ctx.strokeStyle=s.color;ctx.lineWidth=s.width||1;ctx.setLineDash(DASH[s.style]||[]);ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(ex,ey);ctx.stroke();ctx.setLineDash([]);
  if(s.text){ctx.font='600 10px -apple-system,Segoe UI,sans-serif';ctx.textBaseline='middle';
   if(s.labelAt==='right')this.label(ctx,s.text,Math.min(W-8,Math.max(x2+40,W-70)),ey-9,s.color,theme,'right');
   else if(s.labelAt==='start')this.label(ctx,s.text,x1+4,y1+(s.color&&y2>y1?12:-10),s.color,theme,'left');
   else{const mx=(x1+x2)/2,my=(y1+y2)/2;ctx.textAlign='center';ctx.fillStyle=s.color;ctx.fillText(s.text,mx,my+(s.labelAt==='midBelow'?9:-8));ctx.textAlign='left'}}
 }
 label(ctx,text,x,y,color,theme,align){ctx.textAlign=align;ctx.lineWidth=3;ctx.strokeStyle=theme.bg;ctx.strokeText(text,x,y);ctx.fillStyle=color;ctx.fillText(text,x,y);ctx.textAlign='left'}
}
export class StudyRenderer{
 constructor(lw){this.lw=lw;this.entries=new Map();this.sig='';this.prims=new Map();this.markerApis=new Map();this.host0=null;this.paneOrder=['main']}
 theme(){const dark=this.lw.outer.theme!=='light';return {text:dark?'#d1d4dc':'#131722',muted:dark?'#b2b5be':'#4a4f5c',bg:dark?'#131722':'#ffffff'}}
 clear(){const chart=this.lw.chart;for(const [,e] of this.entries){try{chart.removeSeries(e.series)}catch{}}this.entries.clear();
  for(const [s,p] of this.prims){try{s.detachPrimitive(p)}catch{}}this.prims.clear();for(const [,m] of this.markerApis){try{m.setMarkers([])}catch{}}this.markerApis.clear();this.sig='';this.removeEmptyPanes(1)}
 removeEmptyPanes(keep){const chart=this.lw.chart;try{const panes=chart.panes();for(let i=panes.length-1;i>=keep;i--){if(!panes[i].getSeries().length)chart.removePane(i)}}catch{}}
 seriesFor(line){
  const L=window.LightweightCharts,base={priceLineVisible:false,lastValueVisible:line.pane!=='volume'&&!line.hidden,crosshairMarkerVisible:false,visible:!line.hidden};
  let def=L.LineSeries,opts={...base,color:line.color,lineWidth:line.lineWidth||2};
  if(line.kind==='stepline')opts.lineType=L.LineType?.WithSteps??1;
  if(line.kind==='circles'){opts.lineVisible=false;opts.pointMarkersVisible=true;opts.pointMarkersRadius=1.2+(line.lineWidth||1)*.5;opts.lastValueVisible=false}
  if(line.kind==='area'){def=L.AreaSeries;opts={...base,lineColor:line.color,topColor:withAlpha(line.color,.28),bottomColor:withAlpha(line.color,.02),lineWidth:line.lineWidth||2}}
  if(line.kind==='histogram'){def=L.HistogramSeries;opts={...base,color:line.color,base:0}}
  if(line.pane==='volume'){opts.priceScaleId='volume';opts.priceFormat={type:'volume'}}
  else if(line.format==='volume')opts.priceFormat={type:'volume'};
  else if(line.pane==='main'){if(this.lw.outer.priceDisplay)opts.priceFormat=this.lw.priceFormat()}
  else{const p=Number.isInteger(line.precision)?line.precision:autoPrecision(line.values);opts.priceFormat={type:'price',precision:p,minMove:10**-p}}
  return [def,opts];
 }
 render(lines,overlays,timeBased){
  const chart=this.lw.chart;
  if(!timeBased){this.clear();return}
  const isSep=p=>p!=='main'&&p!=='volume';
  const show=lines.filter(l=>!(l.hidden&&isSep(l.pane)));
  const order=['main'];for(const l of show)if(isSep(l.pane)&&!order.includes(l.pane))order.push(l.pane);
  for(const o of overlays)if(!o.hidden&&isSep(o.pane)&&!order.includes(o.pane)&&(o.hlines.length||o.boxes.length||o.segments.length))order.push(o.pane);
  const sig=show.map(l=>[l.key,l.pane,l.kind,l.color,l.lineWidth,l.hidden?1:0,l.precision??'',l.format||''].join('|')).join(';')+'#'+order.join(',');
  const hostChanged=this.host0!==this.lw.main;
  if(sig!==this.sig||hostChanged){
   this.clear();this.lw.priceSeries=[];this.host0=this.lw.main;this.paneOrder=order;
   for(const l of show){const p=l.pane==='volume'?0:order.indexOf(l.pane);try{const [def,opts]=this.seriesFor(l);const s=chart.addSeries(def,opts,p);
     if(l.pane==='volume')s.priceScale().applyOptions({scaleMargins:{top:.78,bottom:0},visible:false});
     s.setData(l.values);this.entries.set(l.key,{series:s,len:l.values.length,first:l.values[0]?.time,last:l.values.at(-1)?.time,pane:l.pane});if(l.pane==='main')this.lw.priceSeries.push(s)}catch(e){console.warn('Indicator render:',l.key,e)}}
   // Separate panes that only carry drawings (hlines) still need a host series.
   for(const pk of order.slice(1)){if([...this.entries.values()].some(e=>e.pane===pk))continue;try{const s=chart.addSeries(window.LightweightCharts.LineSeries,{visible:false,priceLineVisible:false,lastValueVisible:false},order.indexOf(pk));this.entries.set(pk+':host',{series:s,len:0,pane:pk})}catch{}}
   this.removeEmptyPanes(order.length);this.sig=sig;this.layoutPanes(order.length);
  }else{
   for(const l of show){const e=this.entries.get(l.key);if(!e)continue;const d=l.values,s=e.series;
    try{
     if(d.length&&d.length===e.len&&d[0].time===e.first&&d.at(-1).time===e.last)s.update(d.at(-1));
     else if(d.length>1&&d.length===e.len+1&&d[0].time===e.first&&d.at(-2).time===e.last){s.update(d.at(-2));s.update(d.at(-1))}
     else s.setData(d);
    }catch{try{s.setData(d)}catch{}}
    e.len=d.length;e.first=d[0]?.time;e.last=d.at(-1)?.time}
  }
  this.drawOverlays(overlays,order);
 }
 layoutPanes(count){if(count<2)return;try{const total=this.lw.host.clientHeight||600,n=count-1;let h=Math.max(70,Math.min(150,total*.2));if(n*h>total*.55)h=Math.max(48,total*.55/n);const panes=this.lw.chart.panes();
  // Stretch factors are relative weights, so every oscillator pane gets the same height regardless of order.
  if(typeof panes[0].setStretchFactor==='function'){panes[0].setStretchFactor(Math.max(h,total-n*h));for(let i=1;i<panes.length;i++)panes[i].setStretchFactor(h)}else for(let i=1;i<panes.length;i++)panes[i].setHeight(Math.round(h))}catch{}}
 hostFor(pane,order){if(pane==='main'||pane==='volume')return this.lw.main;for(const e of this.entries.values())if(e.pane===pane)return e.series;return null}
 drawOverlays(overlays,order){
  const byHost=new Map();
  const visible=overlays.filter(o=>!o.hidden);
  for(const pk of order){const host=this.hostFor(pk,order);if(!host)continue;byHost.set(host,{pane:pk,items:[],markers:[],title:[]})}
  for(const o of visible){const host=this.hostFor(o.pane,order);const g=host&&byHost.get(host);if(!g)continue;g.items.push(o);g.markers.push(...o.markers);if(o.pane!=='main'&&o.pane!=='volume'&&o.title)g.title.push(o.title+(o.error?' · error':''))}
  // Detach primitives whose host no longer exists in this layout.
  for(const [s,p] of this.prims)if(!byHost.has(s)){try{s.detachPrimitive(p)}catch{}this.prims.delete(s)}
  for(const [s,m] of this.markerApis)if(!byHost.has(s)){try{m.setMarkers([])}catch{}this.markerApis.delete(s)}
  const L=window.LightweightCharts;
  for(const [host,g] of byHost){
   let prim=this.prims.get(host);if(!prim&&(g.items.length||g.title.length)){prim=new StudyPrimitive(this);try{host.attachPrimitive(prim);this.prims.set(host,prim)}catch{prim=null}}
   prim?.update(g.items,g.title,g.pane!=='main'&&g.pane!=='volume');
   const ms=g.markers.slice().sort((a,b)=>a.time-b.time).slice(-600);
   let api=this.markerApis.get(host);if(!api&&ms.length&&L.createSeriesMarkers){try{api=L.createSeriesMarkers(host,[]);this.markerApis.set(host,api)}catch{api=null}}
   try{api?.setMarkers(ms)}catch{}
  }
 }
 refresh(){for(const p of this.prims.values())p.request?.()}
}
