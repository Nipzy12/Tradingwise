// LM Chart Engine — canvas chart engine buatan sendiri (LUMAVUN), zero dependencies.
// Menggantikan peran library chart eksternal di balik abstraksi ChartEngine (src/chart.js).
// API permukaan sengaja mirip kebutuhan app: createChart, addSeries, timeScale, priceScale,
// panes, primitives (paneViews), series markers, price lines, crosshair subscribe.
// Render hanya bar yang terlihat; koordinat logis = indeks bar, x(i) = (i - from) * barSpacing.
export const CandlestickSeries='candlestick',BarSeries='bar',LineSeries='line',AreaSeries='area',
 BaselineSeries='baseline',HistogramSeries='histogram';
export const CrosshairMode={Normal:0,Magnet:1,MagnetOHLC:2};
// Snap magnet crosshair (sistem LWC): Magnet=close bar, MagnetOHLC=OHLC terdekat harga kursor.
export function magnetSnapPrice(mode,bar,price){
 if(!bar||mode===0)return price;
 if(mode===1)return Number.isFinite(bar.close)?bar.close:(bar.value??price);
 const c=[bar.open,bar.high,bar.low,bar.close,bar.value].filter(Number.isFinite);
 if(!c.length)return price;
 return c.reduce((a,v)=>Math.abs(v-price)<Math.abs(a-price)?v:a,c[0]);
}
// Decay kinetic scroll murni (diuji): kecepatan px/frame menyusut geometris.
export function kineticStep(v,decay=.92){return Math.abs(v)<.4?0:v*decay}
// Label sumbu mode persen/indeks dari basis.
export function scaleModeLabel(mode,value,base,format){
 if(mode===2&&base)return ((value/base-1)*100).toFixed(2)+'%';
 if(mode===3&&base)return (value/base*100).toFixed(2);
 return formatAxisValue(value,format);
}
// Format tanggal localization (token yyyy/MM/dd/MMM), bulan Indonesia.
export function formatDateToken(t,format){
 const d=new Date(t*1000);if(!Number.isFinite(d.getTime()))return '';
 const MON=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
 return String(format||'dd MMM yyyy').replace('yyyy',d.getUTCFullYear())
  .replace('MMM',MON[d.getUTCMonth()]).replace('MM',two(d.getUTCMonth()+1))
  .replace('dd',two(d.getUTCDate())).replace('yy',two(d.getUTCFullYear()%100));
}
export const PriceScaleMode={Normal:0,Logarithmic:1,Percentage:2,IndexedTo100:3};
export const LineType={Simple:0,WithSteps:1,Curved:2};
export const LineStyle={Solid:0,Dotted:1,Dashed:2,LargeDashed:3,SparseDotted:4};
const DASH={0:[],1:[2,3],2:[6,4],3:[10,5],4:[2,6]};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=v=>Number.isFinite(v);
function merge(base,patch){if(!patch||typeof patch!=='object')return base;for(const k of Object.keys(patch)){const v=patch[k];
 if(v&&typeof v==='object'&&!Array.isArray(v)&&base[k]&&typeof base[k]==='object'&&!Array.isArray(base[k]))merge(base[k],v);else base[k]=v}return base}
const clone=o=>JSON.parse(JSON.stringify(o??{}));
// Nice axis ticks: langkah 1/2/2.5/5 x 10^n mencakup [min,max] dengan ~target garis.
export function niceTicks(min,max,target=6){
 if(!finite(min)||!finite(max)||!(max>min))return [min];
 const raw=(max-min)/Math.max(2,target),mag=10**Math.floor(Math.log10(raw)),norm=raw/mag;
 const step=(norm<=1?1:norm<=2?2:norm<=2.5?2.5:norm<=5?5:10)*mag,out=[];
 for(let v=Math.ceil(min/step)*step;v<=max+step*1e-9;v+=step)out.push(Number(v.toPrecision(12)));
 return out.length?out:[min];
}
// Konversi skala harga murni (diuji unit): mode 0 normal, 1 log, 2 persen dari basis.
export function priceTransform(mode,base=1){
 if(mode===1)return {fwd:v=>v>0?Math.log(v):NaN,inv:v=>Math.exp(v)};
 if(mode===2||mode===3)return {fwd:v=>base?(v/base-1)*100:NaN,inv:v=>base*(1+v/100)};
 return {fwd:v=>v,inv:v=>v};
}
export function formatAxisValue(v,format,locale){
 if(!finite(v))return '';
 if(format?.type==='custom'&&format.formatter)return format.formatter(v);
 if(format?.type==='volume'){const a=Math.abs(v);return a>=1e9?(v/1e9).toFixed(2)+'B':a>=1e6?(v/1e6).toFixed(2)+'M':a>=1e3?(v/1e3).toFixed(1)+'K':v.toFixed(0)}
 const p=format?.precision??2;
 return v.toLocaleString(locale||'en-US',{minimumFractionDigits:p,maximumFractionDigits:p});
}
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const two=n=>String(n).padStart(2,'0');
// TickMarkType ala LWC: 0 tahun, 1 bulan, 2 hari, 3 jam, 4 jam+detik (batas kalender UTC).
export function tickMarkType(t,prevT,secondsVisible){
 const d=new Date(t*1000),p=prevT?new Date(prevT*1000):null;
 if(!p)return secondsVisible?4:3;
 if(d.getUTCFullYear()!==p.getUTCFullYear())return 0;
 if(d.getUTCMonth()!==p.getUTCMonth())return 1;
 if(d.getUTCDate()!==p.getUTCDate())return 2;
 return secondsVisible?4:3}
export function defaultTickLabel(t,spanSec,secondsVisible){
 const d=new Date(t*1000);if(!finite(d.getTime()))return '';
 if(spanSec>86400*400)return String(d.getUTCFullYear());
 if(spanSec>86400*60)return MONTHS[d.getUTCMonth()]+" '"+two(d.getUTCFullYear()%100);
 if(spanSec>86400*2)return two(d.getUTCDate())+' '+MONTHS[d.getUTCMonth()];
 if(spanSec>3600*20)return two(d.getUTCDate())+' '+MONTHS[d.getUTCMonth()]+' '+two(d.getUTCHours())+':'+two(d.getUTCMinutes());
 return two(d.getUTCHours())+':'+two(d.getUTCMinutes())+(secondsVisible?':'+two(d.getUTCSeconds()):'');
}
class PriceScale{
 constructor(chart,id){this.chart=chart;this.id=id;this.opts={visible:true,borderColor:'#262c3b',borderVisible:true,mode:0,scaleMargins:{top:.1,bottom:.06},autoScale:true,
  invertScale:false,alignLabels:true,entireTextOnly:false,ticksVisible:false,minimumWidth:0};
  this.range=null;this.manual=null;this.base=null}
 applyOptions(o={}){merge(this.opts,o);if(o.autoScale)this.manual=null;this.chart.requestDraw()}
 options(){return this.opts}
 width(){return this.opts.visible===false?0:this.chart.axisWidth}
 getVisibleRange(){return this.range?{from:this.range.min,to:this.range.max}:null}
 setVisibleRange(r){if(r&&finite(r.from)&&finite(r.to)&&r.to>r.from){this.manual={min:r.from,max:r.to};this.opts.autoScale=false;this.chart.requestDraw()}}
}
class Series{
 constructor(chart,kind,opts,pane){this.chart=chart;this.kind=kind;this.opts=merge({visible:true,priceLineVisible:false,lastValueVisible:false,
  crosshairMarkerVisible:true,crosshairMarkerRadius:4,priceScaleId:pane===0?'right':'',lineWidth:2,
  priceLineStyle:3,priceLineWidth:1,lineStyle:0,baseLineVisible:true,baseLineColor:'#6e7688',baseLineWidth:1,baseLineStyle:1},clone(opts));this.paneIndex=pane;
  this._data=[];this.priceLines=[];this.primitives=[];this.markers=[]}
 setData(data){this._data=Array.isArray(data)?data.filter(d=>d&&finite(d.time)):[];this.chart.masterDirty=true;this.chart.requestDraw()}
 update(point){if(!point||!finite(point.time))return;const d=this._data,last=d.at(-1),oldLen=d.length;
  if(last&&point.time===last.time)d[d.length-1]=point;
  else if(!last||point.time>last.time){d.push(point);this.chart.onNewBar?.(oldLen,this,d.length)}

  else{const i=d.findIndex(p=>p.time>=point.time);if(i>=0&&d[i].time===point.time)d[i]=point;else if(i>=0)d.splice(i,0,point)}
  this.chart.masterDirty=true;this.chart.requestDraw()}
 data(){return this._data}
 seriesType(){return {candlestick:'Candlestick',bar:'Bar',line:'Line',area:'Area',baseline:'Baseline',histogram:'Histogram'}[this.kind]||this.kind}
 applyOptions(o={}){merge(this.opts,o);this.chart.requestDraw()}
 options(){return this.opts}
 priceScale(){return this.chart.priceScale(this.opts.priceScaleId||('pane'+this.paneIndex))}
 createPriceLine(o){const line={...o};this.priceLines.push(line);this.chart.requestDraw();return line}
 removePriceLine(line){this.priceLines=this.priceLines.filter(l=>l!==line);this.chart.requestDraw()}
 attachPrimitive(p){if(!this.primitives.includes(p)){this.primitives.push(p);p.attached?.({chart:this.chart,series:this,requestUpdate:()=>this.chart.requestDraw()})}this.chart.requestDraw()}
 detachPrimitive(p){this.primitives=this.primitives.filter(x=>x!==p);p.detached?.();this.chart.requestDraw()}
 priceToCoordinate(price){const r=this.chart.paneRect(this.paneIndex);if(!r)return null;return this.chart.priceToY(this,price,r)}
 coordinateToPrice(y){const r=this.chart.paneRect(this.paneIndex);if(!r)return null;return this.chart.yToPrice(this,y,r)}
 lastPoint(){for(let i=this._data.length-1;i>=0;i--){const d=this._data[i];const v=d.close??d.value;if(finite(v))return d}return null}
}
export function createSeriesMarkers(series,markers=[]){series.markers=markers||[];series.chart.requestDraw();
 return {setMarkers(m){series.markers=m||[];series.chart.requestDraw()},markers:()=>series.markers}}
class TimeScale{
 constructor(chart){this.chart=chart;this.opts={barSpacing:8,rightOffset:7,minBarSpacing:.5,maxBarSpacing:80,borderColor:'#262c3b',borderVisible:true,
  timeVisible:true,secondsVisible:false,fixLeftEdge:false,fixRightEdge:false,lockVisibleTimeRangeOnResize:false,
  shiftVisibleRangeOnNewBar:true,rightBarStaysOnScroll:false};
  this.rangeSubs=new Set();this.sizeSubs=new Set()}
 applyOptions(o={}){const prev=this.opts.barSpacing;merge(this.opts,o);
  if(finite(o.barSpacing)&&o.barSpacing>0&&o.barSpacing!==prev)this.chart.setSpacing(o.barSpacing,true);
  this.chart.requestDraw()}
 options(){return {...this.opts,barSpacing:this.chart.spacing}}
 width(){return this.chart.plotWidth()}
 height(){return this.chart.timeAxisH}
 getVisibleLogicalRange(){return this.chart.visibleRange()}
 getVisibleRange(){const r=this.chart.visibleRange(),t=this.chart.master();
  if(!t.length)return null;const a=t[Math.max(0,Math.floor(r.from))],b=t[Math.min(t.length-1,Math.ceil(r.to))];
  return {from:a,to:b}}
 setVisibleLogicalRange(r){this.chart.setVisibleRange(r)}
 logicalToCoordinate(i){return finite(i)?this.chart.logicalToX(i):null}
 coordinateToLogical(x){return finite(x)?this.chart.xToLogical(x):null}
 timeToCoordinate(t){const i=this.chart.timeToLogical(t);return i===null?null:this.chart.logicalToX(i)}
 subscribeVisibleLogicalRangeChange(fn){this.rangeSubs.add(fn)}
 unsubscribeVisibleLogicalRangeChange(fn){this.rangeSubs.delete(fn)}
 subscribeSizeChange(fn){this.sizeSubs.add(fn)}
 fitContent(){this.chart.fitContent()}
 scrollToRealTime(){this.chart.scrollToRealTime()}
 scrollToPosition(position){this.chart.scrollToPosition(position)}
 coordinateToTime(x){return this.chart.coordinateToTime(x)}
 setVisibleRange(r){this.chart.setVisibleTimeRange(r)}
 getVisibleLogicalRange2(){return this.getVisibleLogicalRange()}
}
// Normalisasi handleScroll/handleScale ala LWC (boolean atau objek per-gesture).
export function normalizeHandleScroll(v){
 if(v===false)return {mouseWheel:false,pressedMouseMove:false,horzTouchDrag:false,vertTouchDrag:false};
 if(v&&typeof v==='object')return {mouseWheel:v.mouseWheel!==false,pressedMouseMove:v.pressedMouseMove!==false,
  horzTouchDrag:v.horzTouchDrag!==false,vertTouchDrag:v.vertTouchDrag!==false};
 return {mouseWheel:true,pressedMouseMove:true,horzTouchDrag:true,vertTouchDrag:true}}
export function normalizeHandleScale(v){
 if(v===false)return {axisPressedMouseMove:{time:false,price:false},mouseWheel:false,pinch:false};
 if(v&&typeof v==='object'){const a=v.axisPressedMouseMove;
  return {axisPressedMouseMove:a===false?{time:false,price:false}
   :{time:a?.time!==false,price:a?.price!==false},
   mouseWheel:v.mouseWheel!==false,pinch:v.pinch!==false}}
 return {axisPressedMouseMove:{time:true,price:true},mouseWheel:true,pinch:true}}
export class LMChart{
 constructor(host,options={}){
  this.host=host;this.opts=merge({layout:{background:{type:'solid',color:'#0e121b'},textColor:'#9aa3b5',fontSize:12,
   fontFamily:"-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Ubuntu,sans-serif"},
   grid:{vertLines:{visible:true,color:'#1c2230'},horzLines:{visible:true,color:'#1c2230'}},
   crosshair:{mode:0,vertLine:{visible:true,color:'#6e7688',width:1,style:3,labelBackgroundColor:'#2a3042'},
    horzLine:{visible:true,color:'#6e7688',width:1,style:3,labelBackgroundColor:'#2a3042'}},
   rightPriceScale:{visible:true},leftPriceScale:{visible:false},
   localization:{},handleScroll:true,handleScale:true,trackingMode:false,
   kineticScroll:{mouse:true,touch:true},
   watermark:{visible:false,text:'',color:'rgba(169,147,255,.08)',fontSize:48,
    fontFamily:'sans-serif',horzAlign:'center',vertAlign:'center'},
   layoutPanes:{separatorColor:'#262c3b',separatorHoverColor:'#2a3042',enableResize:true}},clone(options));
  this.autoSize=options.autoSize!==false;
  if(!this.autoSize){this.fixedW=options.width||600;this.fixedH=options.height||400}
  this.canvas=document.createElement('canvas');this.canvas.className='lm-chart-canvas';
  this.canvas.style.cssText='position:absolute;inset:0;display:block;touch-action:none;cursor:crosshair';
  if(getComputedStyle(host).position==='static')host.style.position='relative';
  host.appendChild(this.canvas);this.ctx=this.canvas.getContext('2d');
  this.series=[];this._panes=[{stretch:1}];this.scales=new Map();
  this.spacing=clamp(this.opts.timeScale?.barSpacing||8,1,60);this.from=0;this.initialized=false;
  this.crosshair=null;this.crossSubs=new Set();this.pointers=new Map();this.drag=null;this.kinetic=0;
  this.axisWidth=64;this.timeAxisH=26;this.masterTimes=[];this.masterDirty=true;this.raf=0;this.destroyed=false;
  this.ts=new TimeScale(this);if(options.timeScale)merge(this.ts.opts,clone(options.timeScale));
  if(options.rightPriceScale)this.priceScale('right').applyOptions(options.rightPriceScale);
  if(options.leftPriceScale)this.priceScale('left').applyOptions(options.leftPriceScale);
  this.resize();this.install();
  this.ro=new ResizeObserver(()=>this.resize());this.ro.observe(host);
 }
 // ---------- API ----------
 applyOptions(o={}){merge(this.opts,clone(o));
  if(o.rightPriceScale)this.priceScale('right').applyOptions(o.rightPriceScale);
  if(o.leftPriceScale)this.priceScale('left').applyOptions(o.leftPriceScale);
  if(o.timeScale)this.ts.applyOptions(o.timeScale);
  this.requestDraw()}
 options(){return {...this.opts,timeScale:this.ts.options()}}
 timeScale(){return this.ts}
 priceScale(id='right'){if(!this.scales.has(id))this.scales.set(id,new PriceScale(this,id));return this.scales.get(id)}
 addSeries(kind,opts={},paneIndex=0){while(this._panes.length<=paneIndex)this._panes.push({stretch:.25});
  const s=new Series(this,kind,opts,paneIndex);this.series.push(s);this.requestDraw();return s}
 removeSeries(s){this.series=this.series.filter(x=>x!==s);for(const p of s.primitives)p.detached?.();this.masterDirty=true;this.requestDraw()}
 panes(){return this._panes.map((p,i)=>({getSeries:()=>this.series.filter(s=>s.paneIndex===i),
  getHeight:()=>this.paneRect(i)?.height||0,setHeight:h=>{p.fixedHeight=h;this.requestDraw()},
  setStretchFactor:f=>{p.stretch=Math.max(.01,f);p.fixedHeight=null;this.requestDraw()}}))}
 removePane(i){if(i<=0||i>=this._panes.length)return;this.series=this.series.filter(s=>s.paneIndex!==i);
  for(const s of this.series)if(s.paneIndex>i)s.paneIndex--;this._panes.splice(i,1);this.masterDirty=true;this.requestDraw()}
 subscribeCrosshairMove(fn){this.crossSubs.add(fn)}
 unsubscribeCrosshairMove(fn){this.crossSubs.delete(fn)}
 setCrosshairPosition(price,time,series){const i=this.timeToLogical(time);if(i===null)return;
  const pane=series?.paneIndex||0,r=this.paneRect(pane);const y=series?this.priceToY(series,price,r):0;
  this.crosshair={x:this.logicalToX(i),y:(r?.top||0)+(y||0),logical:Math.round(i),time,price,pane,synthetic:true};
  this.emitCrosshair(undefined);this.requestDraw()}
 clearCrosshairPosition(){if(this.crosshair){this.crosshair=null;this.emitCrosshair(undefined);this.requestDraw()}}
 takeScreenshot(){this.draw();return this.canvas}
 remove(){this.destroyed=true;cancelAnimationFrame(this.raf);this.ro?.disconnect();this.canvas.remove()}
 resize(w,h){if(finite(w)&&finite(h)){this.fixedW=w;this.fixedH=h;this.autoSize=false}
  w=this.autoSize?(this.host.clientWidth||300):(this.fixedW||600);
  h=this.autoSize?(this.host.clientHeight||200):(this.fixedH||400);
  if(w===this.w&&h===this.h&&this.canvas.width)return;
  const prevRange=this.w?this.visibleRange():null,prevPlot=this.w?this.plotWidth():0;
  this.w=w;this.h=h;this.dpr=clamp(window.devicePixelRatio||1,1,2);
  this.canvas.width=Math.round(w*this.dpr);this.canvas.height=Math.round(h*this.dpr);
  this.canvas.style.width=w+'px';this.canvas.style.height=h+'px';
  if(prevRange&&this.ts.opts.lockVisibleTimeRangeOnResize&&prevPlot>0){
   const span=prevRange.to-prevRange.from;
   this.spacing=clamp(this.plotWidth()/span,this.ts.opts.minBarSpacing||.2,this.ts.opts.maxBarSpacing||80);
   this.from=prevRange.from}
  for(const fn of this.ts.sizeSubs)try{fn({width:w,height:h})}catch{}
  this.requestDraw();this.emitRange()}
 // ---------- geometry ----------
 leftAxisW(){return this.priceScale('left').opts.visible?this.axisWidth:0}
 rightAxisW(){return this.priceScale('right').opts.visible===false?0:this.axisWidth}
 plotWidth(){return Math.max(40,(this.w||300)-this.leftAxisW()-this.rightAxisW())}
 plotLeft(){return this.leftAxisW()}
 paneRects(){const total=Math.max(60,(this.h||200)-this.timeAxisH),weights=this._panes.map(p=>p.fixedHeight?0:p.stretch);
  const fixed=this._panes.reduce((a,p)=>a+(p.fixedHeight||0),0),rest=Math.max(40,total-fixed),wsum=weights.reduce((a,b)=>a+b,0)||1;
  let top=0;return this._panes.map((p,i)=>{const height=p.fixedHeight||rest*weights[i]/wsum;
   const r={top,height,bottom:top+height,index:i};top+=height;return r})}
 paneRect(i){return this.paneRects()[i]||null}
 visibleRange(){const span=this.plotWidth()/this.spacing;return {from:this.from,to:this.from+span}}
 setVisibleRange(r){if(!r||!finite(r.from)||!finite(r.to)||r.to<=r.from)return;
  const span=clamp(r.to-r.from,3,20000);this.spacing=clamp(this.plotWidth()/span,this.ts.opts.minBarSpacing||.2,this.ts.opts.maxBarSpacing||80);
  this.from=r.from;this.requestDraw();this.emitRange()}
 setSpacing(sp,keepRight=false){const before=this.visibleRange();this.spacing=clamp(sp,this.ts.opts.minBarSpacing||.2,this.ts.opts.maxBarSpacing||80);
  if(keepRight&&this.initialized)this.from=before.to-this.plotWidth()/this.spacing;this.requestDraw();this.emitRange()}
 logicalToX(i){return this.plotLeft()+(i-this.from)*this.spacing}
 xToLogical(x){return this.from+(x-this.plotLeft())/this.spacing}
 master(){if(this.masterDirty){let best=[];for(const s of this.series)if(s._data.length>best.length)best=s._data;
   this.masterTimes=best.map(d=>d.time);this.masterDirty=false}return this.masterTimes}
 timeToLogical(t){const times=this.master();if(!times.length||!finite(t))return null;
  let lo=0,hi=times.length-1;if(t<=times[0])return t===times[0]?0:null;if(t>=times[hi])return t===times[hi]?hi:null;
  while(lo<=hi){const m=(lo+hi)>>1;if(times[m]===t)return m;if(times[m]<t)lo=m+1;else hi=m-1}
  const a=times[hi],b=times[lo];return b>a?hi+(t-a)/(b-a):hi}
 fitContent(){const n=this.master().length;if(!n)return;this.spacing=clamp(this.plotWidth()/Math.max(n,10),.5,30);
  this.from=-(this.ts.opts.rightOffset||0);this.initialized=true;this.requestDraw();this.emitRange()}
 scrollToRealTime(){const n=this.master().length;if(!n)return;
  this.from=n-1+(this.ts.opts.rightOffset||7)-this.plotWidth()/this.spacing;this.clampFrom();this.requestDraw();this.emitRange()}
 scrollToPosition(position){const n=this.master().length;if(!n||!finite(position))return;
  this.from=n-1+position-this.plotWidth()/this.spacing;this.clampFrom();this.requestDraw();this.emitRange()}
 coordinateToTime(x){const i=this.xToLogical(x),times=this.master();if(!times.length)return null;
  if(i<=0)return times[0];if(i>=times.length-1)return times.at(-1);
  const lo=Math.floor(i),a=times[lo],b=times[lo+1];return a+(b-a)*(i-lo)}
 setVisibleTimeRange(r){if(!r)return;const a=this.timeToLogical(r.from),b=this.timeToLogical(r.to);
  if(a!==null&&b!==null&&b>a)this.setVisibleRange({from:a,to:b})}
 clampFrom(){const n=this.master().length,span=this.plotWidth()/this.spacing;
  if(this.ts.opts.fixLeftEdge)this.from=Math.max(0,this.from);
  if(this.ts.opts.fixRightEdge&&n)this.from=Math.min(this.from,n-1+(this.ts.opts.rightOffset||7)-span)}
 onNewBar(oldLen,series,newLen){const n=newLen||this.master().length;
  if(!this.initialized||n<=oldLen)return;
  if(series!==this.series.find(s=>s.paneIndex===0)&&series.paneIndex!==0)return;
  const r=this.visibleRange(),edge=oldLen-1+(this.ts.opts.rightOffset||7);
  if(this.ts.opts.shiftVisibleRangeOnNewBar&&r.to>=edge-.5){this.from+=n-oldLen;this.emitRange()}
  else if(this.ts.opts.rightBarStaysOnScroll&&r.to>=edge-.5){this.from+=n-oldLen;this.emitRange()}}
 emitRange(){const r=this.visibleRange();for(const fn of this.ts.rangeSubs)try{fn(r)}catch(e){console.warn(e)}}
 // ---------- price scale ----------
 scaleFor(s){return this.priceScale(s.opts.priceScaleId||('pane'+s.paneIndex))}
 computeScale(s,rect){
  const scale=this.scaleFor(s);
  if(scale._stamp===this.frameStamp&&scale._rectH===rect.height)return scale;
  scale._stamp=this.frameStamp;scale._rectH=rect.height;
  const mode=scale.opts.mode||0;
  if(scale.manual&&scale.opts.autoScale===false){scale.range={...scale.manual};scale.base=scale.manual.min;return scale}
  let lo=Infinity,hi=-Infinity;const r=this.visibleRange();
  const consider=v=>{if(finite(v)){if(v<lo)lo=v;if(v>hi)hi=v}};
  for(const x of this.series){if(this.scaleFor(x)!==scale||x.opts.visible===false)continue;
   if(x.opts.autoscaleInfoProvider){try{const info=x.opts.autoscaleInfoProvider();
     if(info?.priceRange){consider(info.priceRange.minValue);consider(info.priceRange.maxValue);continue}}catch{}}
   for(const d of x._data){const i=this.timeToLogical(d.time);if(i===null||i<r.from-1||i>r.to+1)continue;
    if(finite(d.low))consider(d.low);if(finite(d.high))consider(d.high);
    if(finite(d.value))consider(d.value);if(x.kind===HistogramSeries)consider(x.opts.base||0)}
   for(const p of x.primitives){try{const info=p.autoscaleInfo?.();
     if(info?.priceRange){consider(info.priceRange.minValue);consider(info.priceRange.maxValue)}}catch{}}}
  if(!finite(lo)){lo=0;hi=1}if(hi<=lo){hi=lo+Math.abs(lo)*.01+1}
  // Basis persen/indeks: nilai pertama yang terlihat dari seri pertama skala ini.
  scale.base=lo;
  outer:for(const x of this.series){if(this.scaleFor(x)!==scale||x.opts.visible===false)continue;
   for(const d of x._data){const i=this.timeToLogical(d.time);
    if(i!==null&&i>=r.from&&i<=r.to&&finite(d.close??d.value)){scale.base=d.close??d.value;break outer}}}
  const t=priceTransform(mode,scale.base);let tlo=t.fwd(lo),thi=t.fwd(hi);
  if(!finite(tlo)||!finite(thi)||thi<=tlo){tlo=lo;thi=hi}
  const m=scale.opts.scaleMargins||{top:.1,bottom:.06},span=thi-tlo;
  const top=m.top||0,bottom=m.bottom||0,total=span/Math.max(.1,1-top-bottom);
  thi+=total*top;tlo-=total*bottom;
  scale.range={min:t.inv(tlo),max:t.inv(thi)};scale._t={min:tlo,max:thi};
  return scale}
 priceToY(s,price,rect){if(!rect||!finite(price))return null;const scale=this.computeScale(s,rect);
  const t=priceTransform(scale.opts.mode||0,scale.base);const v=t.fwd(price);
  const {min,max}=scale._t||{min:scale.range.min,max:scale.range.max};
  if(!finite(v)||max<=min)return null;const f=(v-min)/(max-min);
  return (scale.opts.invertScale?f:1-f)*rect.height}
 yToPrice(s,y,rect){if(!rect||!finite(y))return null;const scale=this.computeScale(s,rect);
  const t=priceTransform(scale.opts.mode||0,scale.base);
  const {min,max}=scale._t||{min:scale.range.min,max:scale.range.max};
  const f=scale.opts.invertScale?y/rect.height:(rect.height-y)/rect.height;
  return t.inv(min+f*(max-min))}
 // ---------- interaction ----------
 install(){
  const c=this.canvas;
  c.addEventListener('pointerdown',e=>{c.setPointerCapture?.(e.pointerId);
   this.pointers.set(e.pointerId,{x:e.offsetX,y:e.offsetY});
   this.kinetic=0;
   if(this.pointers.size===2){const [a,b]=[...this.pointers.values()];
    this.drag={kind:'pinch',dist:Math.hypot(a.x-b.x,a.y-b.y),spacing:this.spacing,
     anchor:this.xToLogical((a.x+b.x)/2),midX:(a.x+b.x)/2};return}
   const inAxis=e.offsetX>this.plotLeft()+this.plotWidth()||e.offsetX<this.plotLeft();
   const inTime=e.offsetY>(this.h-this.timeAxisH);
   const hs=normalizeHandleScroll(this.opts.handleScroll),hk=normalizeHandleScale(this.opts.handleScale);
   const sep=this.opts.layoutPanes?.enableResize!==false&&this._panes.length>1
    ?this.paneRects().slice(0,-1).findIndex(r=>Math.abs(e.offsetY-r.bottom)<=4):-1;
   const tracking=this.opts.trackingMode&&e.pointerType==='touch'&&!inAxis&&!inTime;
   this.drag={kind:sep>=0?'separator':tracking?'tracking':inAxis?'price':inTime?'time':'pan',
    sep,x:e.offsetX,y:e.offsetY,from:this.from,spacing:this.spacing,
    heights:this.paneRects().map(r=>r.height),hs,hk,pointerType:e.pointerType,
    t:performance.now(),vx:0,moved:false,
    scale:this.mainScale(),range:this.mainScale()?.range?{...this.mainScale().range}:null};
   if(!inAxis&&!inTime)this.updateCrosshair(e,true)});
  c.addEventListener('pointermove',e=>{
   if(this.pointers.has(e.pointerId))this.pointers.set(e.pointerId,{x:e.offsetX,y:e.offsetY});
   const d=this.drag;
   if(d?.kind==='pinch'&&this.pointers.size===2){if(!normalizeHandleScale(this.opts.handleScale).pinch)return;const [a,b]=[...this.pointers.values()];
    const dist=Math.max(10,Math.hypot(a.x-b.x,a.y-b.y));
    this.spacing=clamp(d.spacing*dist/Math.max(10,d.dist),this.ts.opts.minBarSpacing||.2,this.ts.opts.maxBarSpacing||80);
    this.from=d.anchor-(d.midX-this.plotLeft())/this.spacing;
    this.requestDraw();this.emitRange();return}
   if(d&&this.pointers.size===1){const dx=e.offsetX-d.x,dy=e.offsetY-d.y;
    if(Math.abs(dx)+Math.abs(dy)>2)d.moved=true;
    if(d.kind==='separator'){const total=d.heights[d.sep]+d.heights[d.sep+1];
     const h1=clamp(d.heights[d.sep]+dy,40,total-40);
     this._panes[d.sep].fixedHeight=h1;this._panes[d.sep+1].fixedHeight=total-h1;
     this.requestDraw();return}
    if(d.kind==='tracking'){this.updateCrosshair(e,true);return}
    const canPan=d.pointerType==='touch'?(d.hs.horzTouchDrag||d.hs.vertTouchDrag):d.hs.pressedMouseMove;
    if(d.kind==='pan'&&canPan){const now=performance.now();
     d.vx=dx/Math.max(1,now-d.t)*16;d.t=now;d.x=e.offsetX;
     this.from-=dx/this.spacing;this.clampFrom();this.requestDraw();this.emitRange();this.updateCrosshair(e,true);return}
    if(d.kind==='price'&&d.hk.axisPressedMouseMove.price&&d.scale&&d.range){const rect=this.paneRect(0),f=Math.exp(dy/180);
     const mid=(d.range.min+d.range.max)/2,half=(d.range.max-d.range.min)/2*f;
     d.scale.manual={min:mid-half,max:mid+half};d.scale.opts.autoScale=false;this.requestDraw();return}
    if(d.kind==='time'&&d.hk.axisPressedMouseMove.time){
     this.spacing=clamp(d.spacing*Math.exp(dx/220),this.ts.opts.minBarSpacing||.2,this.ts.opts.maxBarSpacing||80);
     this.from=d.from;this.requestDraw();this.emitRange();return}}
   if(e.pointerType==='mouse')this.updateCrosshair(e,true)});
  const up=e=>{this.pointers.delete(e.pointerId);
   const kin=this.opts.kineticScroll;
   const kinOn=kin===false?false:this.drag?.pointerType==='touch'?kin?.touch!==false:kin?.mouse!==false;
   if(this.drag?.kind==='pan'&&kinOn&&Math.abs(this.drag.vx)>2)this.kinetic=this.drag.vx;
   if(!this.pointers.size){this.drag=null;if(this.kinetic)this.glide()}};
  c.addEventListener('pointerup',up);c.addEventListener('pointercancel',up);
  c.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'&&!this.drag){
   this.crosshair=null;this.emitCrosshair(null);this.requestDraw()}});
  c.addEventListener('wheel',e=>{e.preventDefault();const x=e.offsetX;
   const hs=normalizeHandleScroll(this.opts.handleScroll),hk=normalizeHandleScale(this.opts.handleScale);
   const zooming=e.ctrlKey||e.metaKey||Math.abs(e.deltaY)>=Math.abs(e.deltaX);
   if(zooming?!hk.mouseWheel:!hs.mouseWheel)return;
   if(e.ctrlKey||e.metaKey||Math.abs(e.deltaY)>=Math.abs(e.deltaX)){
    const anchor=this.xToLogical(x),f=Math.exp(-e.deltaY/240);
    this.spacing=clamp(this.spacing*f,this.ts.opts.minBarSpacing||.2,this.ts.opts.maxBarSpacing||80);
    this.from=anchor-(x-this.plotLeft())/this.spacing;
   }else this.from+=e.deltaX/this.spacing;
   this.clampFrom();
   this.requestDraw();this.emitRange();this.updateCrosshair(e,true)},{passive:false});
  c.addEventListener('dblclick',e=>{
   const inPrice=e.offsetX>this.plotLeft()+this.plotWidth()||e.offsetX<this.plotLeft();
   const inTime=e.offsetY>(this.h-this.timeAxisH);
   if(inPrice){const s=this.mainScale();if(s){s.manual=null;s.opts.autoScale=true}this.requestDraw()}
   else if(inTime)this.scrollToRealTime()});
 }
 mainScale(){const s=this.series.find(x=>x.paneIndex===0);return s?this.scaleFor(s):this.priceScale('right')}
 glide(){if(this.destroyed||!this.kinetic){this.kinetic=0;return}
  this.from-=this.kinetic/this.spacing;this.clampFrom();
  this.kinetic=kineticStep(this.kinetic);this.requestDraw();this.emitRange();
  requestAnimationFrame(()=>this.glide())}
 updateCrosshair(e,emit){
  const x=e.offsetX,y=e.offsetY,rects=this.paneRects();
  let pane=rects.findIndex(r=>y>=r.top&&y<r.bottom);if(pane<0)pane=0;
  const logical=Math.round(this.xToLogical(x)),times=this.master();
  const time=times[clamp(logical,0,times.length-1)]??null;
  const main=this.series.find(s=>s.paneIndex===pane)||this.series[0];
  let price=main?this.yToPrice(main,y-rects[pane].top,rects[pane]):null;
  const mode=this.opts.crosshair.mode||0;
  if(mode&&main&&time!==null){const bar=main._data.find(d=>d.time===time);
   const snapped=magnetSnapPrice(mode,bar,price);
   if(finite(snapped)){price=snapped;
    const sy=rects[pane].top+this.priceToY(main,snapped,rects[pane]);
    if(finite(sy))this._magnetY=sy}}
  this.crosshair={x:this.logicalToX(logical),y:mode&&finite(this._magnetY)?this._magnetY:y,
   logical,time,price,pane};this._magnetY=null;
  if(emit)this.emitCrosshair(e);
  this.requestDraw()}
 emitCrosshair(sourceEvent){const ch=this.crosshair;
  const seriesData=new Map();
  if(ch)for(const s of this.series){const d=s._data.find(p=>p.time===ch.time);
   if(d)seriesData.set(s,d)}
  const param=ch?{time:ch.time,point:{x:ch.x,y:ch.y},logical:ch.logical,seriesData,
   hoveredSeries:this.series.find(s=>s.paneIndex===ch.pane)||undefined,
   ...(sourceEvent?{sourceEvent}:{point:{x:ch.x,y:ch.y},time:ch.time})}:{time:undefined,point:undefined};
  for(const fn of this.crossSubs)try{fn(param)}catch(err){console.warn(err)}}
 requestDraw(){if(this.destroyed||this.raf)return;
  this.raf=requestAnimationFrame(()=>{this.raf=0;this.draw()})}
 // ---------- drawing ----------
 draw(){
  if(this.destroyed||!this.w)return;
  this.frameStamp=(this.frameStamp||0)+1;
  const ctx=this.ctx;ctx.setTransform(this.dpr,0,0,this.dpr,0,0);
  const o=this.opts,bg=o.layout.background;
  if(bg?.type==='gradient'){const g=ctx.createLinearGradient(0,0,0,this.h);
   g.addColorStop(0,bg.topColor||'#0e121b');g.addColorStop(1,bg.bottomColor||'#0e121b');ctx.fillStyle=g}
  else ctx.fillStyle=bg?.color||'#0e121b';
  ctx.fillRect(0,0,this.w,this.h);
  const rects=this.paneRects(),plotL=this.plotLeft(),plotW=this.plotWidth(),r=this.visibleRange();
  // Lebar axis mengikuti label terpanjang seri utama.
  const main=this.series.find(s=>s.paneIndex===0);
  if(main){const scale=this.computeScale(main,rects[0]);
   const label=formatAxisValue(scale.range.max,main.opts.priceFormat);
   ctx.font=(o.layout.fontSize||12)+'px '+o.layout.fontFamily;
   this.axisWidth=Math.max(this.priceScale('right').opts.minimumWidth||0,clamp(ctx.measureText(label).width+18,52,92))}
  const wm=o.watermark;
  if(wm?.visible&&wm.text){ctx.save();ctx.fillStyle=wm.color||'rgba(169,147,255,.08)';
   ctx.font='700 '+(wm.fontSize||48)+'px '+(wm.fontFamily||o.layout.fontFamily);
   ctx.textAlign=wm.horzAlign==='left'?'left':wm.horzAlign==='right'?'right':'center';
   ctx.textBaseline=wm.vertAlign==='top'?'top':wm.vertAlign==='bottom'?'bottom':'middle';
   const wx=wm.horzAlign==='left'?plotL+12:wm.horzAlign==='right'?plotL+plotW-12:plotL+plotW/2;
   const wy=wm.vertAlign==='top'?12:wm.vertAlign==='bottom'?this.h-this.timeAxisH-12:(this.h-this.timeAxisH)/2;
   ctx.fillText(wm.text,wx,wy);ctx.restore();ctx.textAlign='left';ctx.textBaseline='alphabetic'}
  for(const rect of rects)this.drawPane(rect,plotL,plotW,r);
  this.drawTimeAxis(plotL,plotW,r);
  this.drawCrosshair(rects,plotL,plotW);
 }
 drawPane(rect,plotL,plotW,r){
  const ctx=this.ctx,o=this.opts;
  ctx.save();ctx.beginPath();ctx.rect(plotL,rect.top,plotW,rect.height);ctx.clip();
  const inPane=this.series.filter(s=>s.paneIndex===rect.index&&s.opts.visible!==false);
  // Grid horizontal dari tick seri pertama pane.
  const ref=inPane[0];
  if(ref){const scale=this.computeScale(ref,rect);
   if(o.grid.horzLines.visible!==false){ctx.strokeStyle=o.grid.horzLines.color;ctx.lineWidth=1;
    for(const v of niceTicks(scale.range.min,scale.range.max,6)){const y=rect.top+this.priceToY(ref,v,rect);
     if(y<rect.top||y>rect.bottom)continue;ctx.beginPath();
     ctx.moveTo(plotL,Math.round(y)+.5);ctx.lineTo(plotL+plotW,Math.round(y)+.5);ctx.stroke()}}}
  if(o.grid.vertLines.visible!==false){ctx.strokeStyle=o.grid.vertLines.color;ctx.lineWidth=1;
   const stepBars=Math.max(1,Math.round(90/this.spacing));
   for(let i=Math.floor(r.from/stepBars)*stepBars;i<=r.to;i+=stepBars){const x=this.logicalToX(i);
    if(x<plotL||x>plotL+plotW)continue;ctx.beginPath();
    ctx.moveTo(Math.round(x)+.5,rect.top);ctx.lineTo(Math.round(x)+.5,rect.bottom);ctx.stroke()}}
  const prims=inPane.flatMap(s=>s.primitives.map(p=>({s,p})));
  const drawPrims=z=>{for(const {s,p} of prims)for(const view of p.paneViews?.()||[]){
   if((view.zOrder?.()||'normal')!==z)continue;
   ctx.save();ctx.translate(plotL,rect.top);
   try{view.renderer().draw({useMediaCoordinateSpace:fn=>fn({context:ctx,mediaSize:{width:plotW,height:rect.height}})})}
   catch(e){console.warn('LM primitive:',e)}ctx.restore()}};
  drawPrims('bottom');
  for(const s of inPane)this.drawSeries(s,rect,plotL,plotW,r);
  drawPrims('normal');drawPrims('top');
  // Price lines (entry/SL/TP paper trading).
  for(const s of inPane)for(const line of s.priceLines){if(line.lineVisible===false)continue;
   const y=rect.top+this.priceToY(s,line.price,rect);if(!finite(y))continue;
   ctx.strokeStyle=line.color||'#787b86';ctx.lineWidth=line.lineWidth||1;
   ctx.setLineDash(DASH[line.lineStyle]||[]);ctx.beginPath();
   ctx.moveTo(plotL,Math.round(y)+.5);ctx.lineTo(plotL+plotW,Math.round(y)+.5);ctx.stroke();ctx.setLineDash([])}
  ctx.restore();
  this.drawPriceAxis(rect,plotL,plotW,inPane);
  // Garis pemisah pane.
  ctx.strokeStyle=(rect.index<this._panes.length-1?o.layoutPanes?.separatorColor:null)||o.rightPriceScale?.borderColor||'#262c3b';ctx.lineWidth=1;ctx.beginPath();
  ctx.moveTo(0,Math.round(rect.bottom)+.5);ctx.lineTo(this.w,Math.round(rect.bottom)+.5);ctx.stroke();
 }
 pointsOf(s,r){const out=[];for(const d of s._data){const i=this.timeToLogical(d.time);
   if(i===null||i<r.from-2||i>r.to+2)continue;out.push({d,i,x:this.logicalToX(i)})}return out}
 drawSeries(s,rect,plotL,plotW,r){
  const ctx=this.ctx,pts=this.pointsOf(s,r);if(!pts.length)return;
  const Y=v=>rect.top+this.priceToY(s,v,rect),o=s.opts,sp=this.spacing;
  const bodyW=clamp(sp*.72,1,28);
  if(s.kind===CandlestickSeries||s.kind===BarSeries){
   for(const {d,x} of pts){if(x<plotL-sp||x>plotL+plotW+sp)continue;
    const up=d.close>=d.open;
    const wick=d.wickColor||(up?o.wickUpColor||o.upColor:o.wickDownColor||o.downColor);
    const body=d.color||(up?o.upColor:o.downColor);
    if(o.wickVisible!==false){ctx.strokeStyle=wick;ctx.lineWidth=clamp(sp*.12,1,1.6);
     ctx.beginPath();ctx.moveTo(x,Y(d.high));ctx.lineTo(x,Y(d.low));ctx.stroke()}
    if(s.kind===BarSeries){ctx.strokeStyle=body;ctx.lineWidth=clamp(sp*.16,1,2);ctx.beginPath();
     if(o.openVisible!==false){ctx.moveTo(x-bodyW/2,Y(d.open));ctx.lineTo(x,Y(d.open))}
     ctx.moveTo(x,Y(d.close));ctx.lineTo(x+bodyW/2,Y(d.close));ctx.stroke()}
    else{const top=Y(Math.max(d.open,d.close)),bot=Y(Math.min(d.open,d.close));
     ctx.fillStyle=body;ctx.fillRect(x-bodyW/2,top,bodyW,Math.max(1,bot-top));
     if(o.borderVisible){ctx.strokeStyle=d.borderColor||(up?o.borderUpColor:o.borderDownColor)||body;
      ctx.lineWidth=1;ctx.strokeRect(x-bodyW/2+.5,top+.5,bodyW-1,Math.max(1,bot-top-1))}}}}
  else if(s.kind===HistogramSeries){
   const base=o.base||0,yBase=Y(base);
   for(const {d,x} of pts){if(!finite(d.value))continue;const y=Y(d.value);
    ctx.fillStyle=d.color||o.color||'#7c5cff';
    ctx.fillRect(x-bodyW/2,Math.min(y,yBase),bodyW,Math.max(1,Math.abs(yBase-y)))}}
  else{ // line / area / baseline
   const val=d=>d.value??d.close;
   const path=()=>{ctx.beginPath();let started=false,prevI=null;
    for(const {d,i,x} of pts){const v=val(d);if(!finite(v)){started=false;prevI=null;continue}
     const y=Y(v);
     if(!started||(prevI!==null&&i-prevI>1.5)){ctx.moveTo(x,y);started=true}
     else if(o.lineType===1){ctx.lineTo(x,ctx._lastY??y);ctx.lineTo(x,y)}
     else ctx.lineTo(x,y);
     ctx._lastY=y;prevI=i}};
   if(s.kind===AreaSeries){path();const first=pts[0],last=pts.at(-1);
    ctx.lineTo(last.x,rect.bottom);ctx.lineTo(first.x,rect.bottom);ctx.closePath();
    const g=ctx.createLinearGradient(0,rect.top,0,rect.bottom);
    g.addColorStop(0,o.topColor||'rgba(124,92,255,.28)');g.addColorStop(1,o.bottomColor||'rgba(124,92,255,.02)');
    ctx.fillStyle=g;ctx.fill()}
   if(s.kind===BaselineSeries){const base=o.baseValue?.price??0,yBase=Y(base);
    const fill=(above,color1,color2)=>{path();ctx.lineTo(pts.at(-1).x,yBase);ctx.lineTo(pts[0].x,yBase);ctx.closePath();
     ctx.save();ctx.beginPath();ctx.rect(plotL,above?rect.top:yBase,plotW,above?yBase-rect.top:rect.bottom-yBase);ctx.clip();
     const g=ctx.createLinearGradient(0,rect.top,0,rect.bottom);
     g.addColorStop(0,color1);g.addColorStop(1,color2);ctx.fillStyle=g;ctx.fill();ctx.restore()};
    fill(true,o.topFillColor1||'rgba(183,156,255,.28)',o.topFillColor2||'rgba(183,156,255,.04)');
    fill(false,o.bottomFillColor1||'rgba(109,79,194,.04)',o.bottomFillColor2||'rgba(109,79,194,.28)')}
   if(s.kind===BaselineSeries&&o.baseLineVisible!==false){const yBase=Y(o.baseValue?.price??0);
    ctx.strokeStyle=o.baseLineColor||'#6e7688';ctx.lineWidth=o.baseLineWidth||1;
    ctx.setLineDash(DASH[o.baseLineStyle]||[2,3]);ctx.beginPath();
    ctx.moveTo(plotL,Math.round(yBase)+.5);ctx.lineTo(plotL+plotW,Math.round(yBase)+.5);ctx.stroke();ctx.setLineDash([])}
   if(o.lineVisible!==false){path();ctx.strokeStyle=o.color||o.lineColor||'#7c5cff';
    ctx.lineWidth=o.lineWidth||2;ctx.lineJoin='round';
    ctx.setLineDash(DASH[o.lineStyle]||[]);ctx.stroke();ctx.setLineDash([])}
   if(o.pointMarkersVisible){ctx.fillStyle=o.color||o.lineColor||'#7c5cff';
    for(const {d,x} of pts){const v=val(d);if(!finite(v))continue;
     ctx.beginPath();ctx.arc(x,Y(v),o.pointMarkersRadius||2.5,0,Math.PI*2);ctx.fill()}}}
  // Markers (sinyal indikator).
  for(const m of s.markers||[]){const i=this.timeToLogical(m.time);
   if(i===null||i<r.from-2||i>r.to+2)continue;const x=this.logicalToX(i);
   const d=s._data.find(p=>p.time===m.time);if(!d)continue;
   const above=m.position==='aboveBar',below=m.position==='belowBar',ms=m.size||1;
   const anchor=above?(d.high??d.value):below?(d.low??d.value):(d.close??d.value);
   if(!finite(anchor))continue;let y=Y(anchor)+(above?-10:below?10:0);
   ctx.fillStyle=m.color||'#7c5cff';ctx.strokeStyle=m.color||'#7c5cff';
   const shape=m.shape||'circle';
   ctx.beginPath();
   if(shape==='arrowUp'){ctx.moveTo(x,y-6*ms);ctx.lineTo(x-5*ms,y+4*ms);ctx.lineTo(x+5*ms,y+4*ms);ctx.closePath();ctx.fill()}
   else if(shape==='arrowDown'){ctx.moveTo(x,y+6*ms);ctx.lineTo(x-5*ms,y-4*ms);ctx.lineTo(x+5*ms,y-4*ms);ctx.closePath();ctx.fill()}
   else if(shape==='square'){ctx.fillRect(x-4*ms,y-4*ms,8*ms,8*ms)}
   else{ctx.arc(x,y,4*ms,0,Math.PI*2);ctx.fill()}
   if(m.text){ctx.font='600 10px '+this.opts.layout.fontFamily;ctx.textAlign='center';
    ctx.fillText(m.text,x,y+(above?-12:below?18:-10));ctx.textAlign='left'}}
  // Last price line + tag digambar di axis; garis putus-putus di plot.
  const last=s.lastPoint();
  if(last&&o.priceLineVisible){const v=last.close??last.value,y=Y(v);
   if(finite(y)&&y>=rect.top&&y<=rect.bottom){
    ctx.strokeStyle=o.priceLineColor||(s.kind===CandlestickSeries?(last.close>=last.open?o.upColor:o.downColor):o.color||o.lineColor||'#7c5cff');
    ctx.lineWidth=o.priceLineWidth||1;ctx.setLineDash(DASH[o.priceLineStyle]||[3,3]);ctx.beginPath();
    ctx.moveTo(plotL,Math.round(y)+.5);ctx.lineTo(plotL+plotW,Math.round(y)+.5);ctx.stroke();ctx.setLineDash([])}}
 }
 drawPriceAxis(rect,plotL,plotW,inPane){
  const ctx=this.ctx,o=this.opts,left=this.leftAxisW()>0;
  const axisX=left?0:plotL+plotW,axisW=this.axisWidth;
  const ref=inPane.find(s=>this.scaleFor(s).opts.visible!==false)||inPane[0];
  ctx.fillStyle=o.layout.background?.color||o.layout.background?.topColor||'#0e121b';
  ctx.fillRect(axisX,rect.top,axisW,rect.height);
  if(!ref)return;
  const scale=this.computeScale(ref,rect);
  ctx.font=(o.layout.fontSize||12)+'px '+o.layout.fontFamily;ctx.textBaseline='middle';
  ctx.fillStyle=scale.opts.textColor||o.layout.textColor;
  const mode=scale.opts.mode||0;
  for(const v of niceTicks(scale.range.min,scale.range.max,6)){
   const y=rect.top+this.priceToY(ref,v,rect);
   if(y<rect.top+7||y>rect.bottom-7)continue;
   if(scale.opts.entireTextOnly&&(y<rect.top+9||y>rect.bottom-9))continue;
   const label=scaleModeLabel(mode,v,scale.base,ref.opts.priceFormat);
   if(scale.opts.ticksVisible){ctx.strokeStyle=scale.opts.borderColor;ctx.beginPath();
    const tx=left?axisX+axisW-4:axisX;ctx.moveTo(tx,Math.round(y)+.5);
    ctx.lineTo(tx+4,Math.round(y)+.5);ctx.stroke();ctx.fillStyle=scale.opts.textColor||o.layout.textColor}
   ctx.textAlign=left?'right':'left';
   ctx.fillText(label,left?axisX+axisW-6:axisX+6,y)}
  ctx.textAlign='left';
  // Tag harga terakhir + price line tags.
  const tags=[];
  const tag=(y,text,color,textColor)=>{if(finite(y)&&y>=rect.top&&y<=rect.bottom)
   tags.push({y,text,color,textColor})};
  for(const s of inPane){const last=s.lastPoint();
   if(last&&s.opts.lastValueVisible){const v=last.close??last.value;
    const color=s.kind===CandlestickSeries?(last.close>=last.open?s.opts.upColor:s.opts.downColor)
     :s.opts.color||s.opts.lineColor||'#7c5cff';
    tag(rect.top+this.priceToY(s,v,rect),formatAxisValue(v,s.opts.priceFormat),color)}
   for(const line of s.priceLines){if(line.axisLabelVisible===false)continue;
    tag(rect.top+this.priceToY(s,line.price,rect),
     (line.title?line.title+' ':'')+formatAxisValue(line.price,s.opts.priceFormat),
     line.axisLabelColor||line.color||'#787b86',line.axisLabelTextColor)}}
  // alignLabels: tag tidak bertabrakan (geser berurutan, tetap dalam pane).
  if(scale.opts.alignLabels!==false){tags.sort((a,b)=>a.y-b.y);
   for(let i=1;i<tags.length;i++)if(tags[i].y-tags[i-1].y<18)tags[i].y=tags[i-1].y+18;
   for(let i=tags.length-2;i>=0;i--)if(tags[i+1].y-tags[i].y<18)tags[i].y=tags[i+1].y-18;
   for(const t of tags)t.y=clamp(t.y,rect.top+9,rect.bottom-9)}
  for(const t of tags){ctx.fillStyle=t.color;const h=17;
   ctx.beginPath();ctx.roundRect(axisX+1,t.y-h/2,axisW-2,h,4);ctx.fill();
   ctx.fillStyle=t.textColor||'#fff';ctx.font='600 11px '+o.layout.fontFamily;
   ctx.fillText(t.text,axisX+6,t.y+.5)}
  if(scale.opts.borderVisible!==false){ctx.strokeStyle=scale.opts.borderColor;ctx.lineWidth=1;
   ctx.beginPath();const bx=left?axisX+axisW-.5:axisX+.5;
   ctx.moveTo(bx,rect.top);ctx.lineTo(bx,rect.bottom);ctx.stroke()}
 }
 drawTimeAxis(plotL,plotW,r){
  const ctx=this.ctx,o=this.opts,top=this.h-this.timeAxisH;
  ctx.fillStyle=o.layout.background?.color||o.layout.background?.topColor||'#0e121b';
  ctx.fillRect(0,top,this.w,this.timeAxisH);
  ctx.strokeStyle=o.timeScale?.borderColor||'#262c3b';ctx.beginPath();
  ctx.moveTo(0,Math.round(top)+.5);ctx.lineTo(this.w,Math.round(top)+.5);ctx.stroke();
  const times=this.master();if(!times.length)return;
  const spanSec=Math.abs((times[clamp(Math.ceil(r.to),0,times.length-1)]||0)-
   (times[clamp(Math.floor(r.from),0,times.length-1)]||0));
  ctx.font=(o.layout.fontSize||12)+'px '+o.layout.fontFamily;
  ctx.fillStyle=o.layout.textColor;ctx.textBaseline='middle';ctx.textAlign='center';
  const stepBars=Math.max(1,Math.round(90/this.spacing));
  const fmt=this.ts.opts.tickMarkFormatter;
  for(let i=Math.floor(r.from/stepBars)*stepBars;i<=r.to;i+=stepBars){
   if(i<0||i>=times.length)continue;const x=this.logicalToX(i);
   if(x<plotL+20||x>plotL+plotW-20)continue;
   const prevT=times[Math.max(0,i-stepBars)];
   const label=fmt?fmt(times[i],tickMarkType(times[i],prevT,this.ts.opts.secondsVisible&&spanSec<3600))
    :defaultTickLabel(times[i],spanSec,this.ts.opts.secondsVisible&&spanSec<3600);
   if(label)ctx.fillText(label,x,top+this.timeAxisH/2)}
  ctx.textAlign='left';
 }
 drawCrosshair(rects,plotL,plotW){
  const ch=this.crosshair;if(!ch)return;const ctx=this.ctx,o=this.opts;
  const rect=rects[ch.pane]||rects[0];
  const v=o.crosshair.vertLine,h=o.crosshair.horzLine;
  ctx.lineWidth=1;
  if(v.visible!==false&&ch.x>=plotL&&ch.x<=plotL+plotW){
   ctx.strokeStyle=v.color;ctx.setLineDash(DASH[v.style]||[3,3]);ctx.beginPath();
   ctx.moveTo(Math.round(ch.x)+.5,0);ctx.lineTo(Math.round(ch.x)+.5,this.h-this.timeAxisH);ctx.stroke()}
  if(h.visible!==false&&ch.y>=rect.top&&ch.y<=rect.bottom){
   ctx.strokeStyle=h.color;ctx.setLineDash(DASH[h.style]||[3,3]);ctx.beginPath();
   ctx.moveTo(plotL,Math.round(ch.y)+.5);ctx.lineTo(plotL+plotW,Math.round(ch.y)+.5);ctx.stroke()}
  ctx.setLineDash([]);
  // Crosshair marker di seri pane aktif.
  const main=this.series.find(s=>s.paneIndex===ch.pane)||this.series[0];
  if(main&&main.opts.crosshairMarkerVisible!==false&&ch.time!==null){
   const d=main._data.find(p=>p.time===ch.time),v=d?(d.close??d.value):null;
   if(finite(v)){const my=rect.top+this.priceToY(main,v,rect);
    ctx.beginPath();ctx.arc(ch.x,my,main.opts.crosshairMarkerRadius||4,0,Math.PI*2);
    ctx.fillStyle=main.opts.crosshairMarkerBackgroundColor||main.opts.color||main.opts.upColor||'#7c5cff';
    ctx.fill();ctx.lineWidth=main.opts.crosshairMarkerBorderWidth||1.5;
    ctx.strokeStyle=main.opts.crosshairMarkerBorderColor||'#0e121b';ctx.stroke()}}
  // Label harga di axis + label waktu.
  if(main&&finite(ch.price)){const axisX=this.leftAxisW()>0?0:plotL+plotW;
   ctx.fillStyle=h.labelBackgroundColor||'#2a3042';
   ctx.beginPath();ctx.roundRect(axisX+1,ch.y-9,this.axisWidth-2,18,4);ctx.fill();
   ctx.fillStyle='#fff';ctx.font='11px '+o.layout.fontFamily;ctx.textBaseline='middle';
   ctx.fillText(o.localization?.priceFormatter?o.localization.priceFormatter(ch.price):formatAxisValue(ch.price,main.opts.priceFormat,o.localization?.locale),axisX+6,ch.y+.5)}
  if(ch.time){const fmt=o.localization?.timeFormatter;
   const times=this.master(),dt=times.length>1?Math.abs(times[1]-times[0]):3600;
   const label=fmt?fmt(ch.time):o.localization?.dateFormat&&dt>=86400
    ?formatDateToken(ch.time,o.localization.dateFormat)
    :defaultTickLabel(ch.time,dt*40,this.ts.opts.secondsVisible&&dt<60);
   if(label){ctx.font='11px '+o.layout.fontFamily;
    const w=ctx.measureText(label).width+14,x=clamp(ch.x-w/2,plotL,plotL+plotW-w);
    ctx.fillStyle=v.labelBackgroundColor||'#2a3042';
    ctx.beginPath();ctx.roundRect(x,this.h-this.timeAxisH+3,w,19,4);ctx.fill();
    ctx.fillStyle='#fff';ctx.textAlign='center';
    ctx.fillText(label,x+w/2,this.h-this.timeAxisH/2+.5);ctx.textAlign='left'}}
 }
}
export function createChart(host,options){const chart=new LMChart(host,options);
 // Hook diagnostik/smoke: daftar instance chart LM yang hidup.
 try{const w=globalThis.window;if(w){(w.__twCharts??=[]).push(chart);w.__twChart??=chart;
  const add=chart.addSeries.bind(chart);
  chart.addSeries=(...a)=>{const s=add(...a);(w.__twSeries??=[]).push(s);
   if(s.kind===CandlestickSeries||!w.__twMain)w.__twMain=s;return s};
  const rem=chart.removeSeries.bind(chart);
  chart.removeSeries=s=>{w.__twSeries=(w.__twSeries||[]).filter(x=>x!==s);return rem(s)}}}catch{}
 return chart}
