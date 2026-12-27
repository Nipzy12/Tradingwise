// Canvas overlays for chart types Lightweight Charts has no built-in series for
// (Area HLC band, Kagi, Point & Figure, footprint / TPO / session volume profile estimates).
// Attached as a series primitive; draws in media (CSS pixel) coordinates.
import {footprintBar,groupSessions,sessionProfile,tpoProfile,withAlpha} from './chart-types.js';

export class OverlayPrimitive{
 constructor(drawer){this.drawer=drawer;this.series=null;this.chart=null;this.request=null;const self=this;
  this.view={zOrder:()=>drawer.zOrder||'normal',renderer:()=>({draw:target=>target.useMediaCoordinateSpace(({context,mediaSize})=>self.paint(context,mediaSize))})};}
 attached({chart,series,requestUpdate}){this.chart=chart;this.series=series;this.request=requestUpdate}
 detached(){this.chart=null;this.series=null;this.request=null}
 updateAllViews(){}
 paneViews(){return [this.view]}
 update(){this.request?.()}
 paint(ctx,size){
  if(!this.chart||!this.series)return;
  const ts=this.chart.timeScale(),r=ts.getVisibleLogicalRange();if(!r)return;
  const x=i=>ts.logicalToCoordinate(i),y=p=>this.series.priceToCoordinate(p);
  const a=x(Math.floor(r.from)),b=x(Math.floor(r.from)+1),spacing=a!==null&&b!==null?Math.max(1,b-a):6;
  const from=Math.max(0,Math.floor(r.from)-1),to=Math.ceil(r.to)+1;
  ctx.save();try{this.drawer.draw(ctx,{width:size.width,height:size.height,x,y,from,to,spacing})}catch(e){console.warn('Chart overlay:',e)}ctx.restore();
 }
}

const visibleItems=(items,env,fn)=>{const last=Math.min(items.length-1,env.to);for(let i=Math.max(0,env.from);i<=last;i++){const px=env.x(i);if(px===null)continue;fn(items[i],i,px)}};

// High→close (up colour) and close→low (down colour) bands with thin high / low edges. The close line is the series.
export function hlcBandDrawer(getItems,getColors){
 return {zOrder:'bottom',draw(ctx,env){
  const items=getItems(),{up,down}=getColors(),pts=[];
  visibleItems(items,env,(c,i,px)=>{const h=env.y(c.high),l=env.y(c.low),cl=env.y(c.close);if(h===null||l===null||cl===null)return;pts.push({x:px,h,l,c:cl})});
  if(pts.length<2)return;
  const band=(top,bottom,color)=>{ctx.beginPath();pts.forEach((p,k)=>k?ctx.lineTo(p.x,p[top]):ctx.moveTo(p.x,p[top]));for(let k=pts.length-1;k>=0;k--)ctx.lineTo(pts[k].x,pts[k][bottom]);ctx.closePath();ctx.fillStyle=color;ctx.fill()};
  band('h','c',withAlpha(up,.22));band('c','l',withAlpha(down,.22));
  const edge=(key,color)=>{ctx.beginPath();pts.forEach((p,k)=>k?ctx.lineTo(p.x,p[key]):ctx.moveTo(p.x,p[key]));ctx.strokeStyle=color;ctx.lineWidth=1;ctx.stroke()};
  edge('h',withAlpha(up,.7));edge('l',withAlpha(down,.7));
 }};
}

// Kagi: vertical line per item, horizontal shoulder/waist to the next column. Yang thick, yin thin.
export function kagiDrawer(getItems,getColors){
 return {draw(ctx,env){
  const items=getItems(),{up,down}=getColors();ctx.lineCap='square';
  visibleItems(items,env,(line,i,px)=>{
   for(const s of line.segments){const a=env.y(s.from),b=env.y(s.to);if(a===null||b===null)continue;ctx.beginPath();ctx.moveTo(px,a);ctx.lineTo(px,b);ctx.lineWidth=s.thick?3:1.2;ctx.strokeStyle=s.thick?up:down;ctx.stroke()}
   const next=i+1<items.length?env.x(i+1):null,yy=env.y(line.to),thick=line.segments.at(-1)?.thick;
   if(next!==null&&yy!==null){ctx.beginPath();ctx.moveTo(px,yy);ctx.lineTo(next,yy);ctx.lineWidth=thick?3:1.2;ctx.strokeStyle=thick?up:down;ctx.stroke()}
  });
 }};
}

// Point & Figure: X (rising) / O (falling) marks, one per box.
export function pnfDrawer(getItems,getColors){
 return {draw(ctx,env){
  const items=getItems(),{up,down}=getColors();
  visibleItems(items,env,(col,i,px)=>{
   const y0=env.y(col.bottom),y1=env.y(col.bottom+col.box);if(y0===null||y1===null)return;
   const cell=Math.max(2,Math.min(env.spacing*.8,Math.abs(y0-y1)*.9,40)),r=cell/2;
   ctx.lineWidth=Math.max(1,Math.min(2,cell/8));ctx.strokeStyle=col.dir===1?up:down;
   for(let k=0;k<col.boxes;k++){const yy=env.y(col.bottom+k*col.box);if(yy===null||yy<-cell||yy>env.height+cell)continue;
    ctx.beginPath();if(col.dir===1){ctx.moveTo(px-r,yy-r);ctx.lineTo(px+r,yy+r);ctx.moveTo(px+r,yy-r);ctx.lineTo(px-r,yy+r)}else ctx.arc(px,yy,r*.85,0,Math.PI*2);ctx.stroke()}
  });
 }};
}

const compact=v=>{const a=Math.abs(v);return a>=1e9?(v/1e9).toFixed(1)+'B':a>=1e6?(v/1e6).toFixed(1)+'M':a>=1e3?(v/1e3).toFixed(1)+'K':a>=10?v.toFixed(0):v.toFixed(1)};

// Footprint estimate: per bar, sell volume grows left and buy volume grows right of the bar centre.
export function footprintDrawer(getItems,getColors){
 return {draw(ctx,env){
  if(env.spacing<6)return;
  const items=getItems(),{up,down,text}=getColors();
  visibleItems(items,env,(c,i,px)=>{
   const top=env.y(c.high),bottom=env.y(c.low);if(top===null||bottom===null)return;
   const h=Math.abs(bottom-top),rows=Math.max(2,Math.min(12,Math.round(h/9)));const bins=footprintBar(c,rows);
   const max=Math.max(...bins.map(b=>Math.max(b.buy,b.sell)),0);if(!(max>0))return;
   const half=env.spacing*.46,rowH=h/rows;let poc=0;bins.forEach((b,k)=>{if(b.buy+b.sell>bins[poc].buy+bins[poc].sell)poc=k});
   bins.forEach((b,k)=>{const yb=bottom-(k+1)*rowH;
    ctx.fillStyle=withAlpha(down,.55);ctx.fillRect(px-half*b.sell/max,yb+.5,half*b.sell/max,Math.max(1,rowH-1));
    ctx.fillStyle=withAlpha(up,.55);ctx.fillRect(px,yb+.5,half*b.buy/max,Math.max(1,rowH-1));
    if(env.spacing>=64&&rowH>=11){ctx.fillStyle=text;ctx.font='10px -apple-system,Segoe UI,Arial';ctx.textBaseline='middle';ctx.textAlign='right';ctx.fillText(compact(b.sell),px-3,yb+rowH/2);ctx.textAlign='left';ctx.fillText(compact(b.buy),px+3,yb+rowH/2)}
    if(k===poc){ctx.strokeStyle=text;ctx.lineWidth=1;ctx.strokeRect(px-half,yb+.5,half*2,Math.max(1,rowH-1))}
   });
  });
 }};
}

function sessionCache(getItems,getTf,build){
 let key='',value=[];
 return ()=>{const items=getItems(),tf=getTf(),k=items.length+':'+(items[0]?.time||0)+':'+(items.at(-1)?.time||0)+':'+(items.at(-1)?.close||0)+':'+tf;
  if(k!==key){key=k;value=groupSessions(items,tf).map(s=>build(items,s,tf)).filter(Boolean)}return value};
}

// Session volume profile estimate: horizontal histogram from each session's first bar, value area stronger, POC line.
export function svpDrawer(getItems,getTf,getColors){
 const sessions=sessionCache(getItems,getTf,(items,s)=>sessionProfile(items,s.startIndex,s.endIndex,24));
 return {zOrder:'bottom',draw(ctx,env){
  const {accent,poc:pocColor}=getColors();
  for(const p of sessions()){
   if(p.endIndex<env.from||p.startIndex>env.to)continue;
   const xa=env.x(p.startIndex),xb=env.x(p.endIndex);if(xa===null||xb===null)continue;
   const x0=xa-env.spacing/2,width=Math.max(8,xb-xa+env.spacing),max=Math.max(...p.bins);if(!(max>0))continue;
   p.bins.forEach((v,k)=>{const y1=env.y(p.low+k*p.size),y2=env.y(p.low+(k+1)*p.size);if(y1===null||y2===null)return;
    const inVA=k>=p.valLow&&k<=p.valHigh;ctx.fillStyle=withAlpha(accent,inVA?.38:.16);ctx.fillRect(x0,Math.min(y1,y2)+.5,width*.62*v/max,Math.max(1,Math.abs(y1-y2)-1))});
   const yp=env.y(p.low+(p.poc+.5)*p.size);if(yp!==null){ctx.strokeStyle=pocColor;ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x0,yp);ctx.lineTo(x0+width,yp);ctx.stroke()}
  }
 }};
}

// TPO estimate: period letters per price row from each session's first bar; POC row highlighted.
export function tpoDrawer(getItems,getTf,getColors){
 const sessions=sessionCache(getItems,getTf,(items,s,tf)=>tpoProfile(items,s.startIndex,s.endIndex,tf,24));
 return {draw(ctx,env){
  const {accent,poc:pocColor,text}=getColors();
  for(const p of sessions()){
   if(p.endIndex<env.from||p.startIndex>env.to)continue;
   const xa=env.x(p.startIndex),xb=env.x(p.endIndex);if(xa===null||xb===null)continue;
   const x0=xa-env.spacing/2,width=Math.max(8,xb-xa+env.spacing),most=Math.max(...p.letters.map(l=>l.length),1),cell=Math.max(1.5,Math.min(9,width/most));
   p.letters.forEach((row,k)=>{const y1=env.y(p.low+k*p.size),y2=env.y(p.low+(k+1)*p.size);if(y1===null||y2===null)return;const rh=Math.abs(y1-y2),top=Math.min(y1,y2);
    row.forEach((letter,j)=>{const cx=x0+j*cell;
     if(cell>=7&&rh>=9){ctx.fillStyle=k===p.poc?pocColor:text;ctx.font=Math.min(11,rh-1)+'px "JetBrains Mono",monospace';ctx.textBaseline='middle';ctx.textAlign='left';ctx.fillText(letter,cx,top+rh/2)}
     else{ctx.fillStyle=withAlpha(k===p.poc?pocColor:accent,.55);ctx.fillRect(cx,top+.5,Math.max(1,cell-.5),Math.max(1,rh-1))}
    })});
  }
 }};
}
