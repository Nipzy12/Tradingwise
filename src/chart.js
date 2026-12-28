import {lwPriceFormat} from './price-format.js';
import {displayNum} from './market.js';
import {displayCandles,toSeriesData} from './chart-display.js';
import {normalizeChartType,isTimeBased,deriveParams,seriesData,derivedItems,withAlpha} from './chart-types.js';
import {OverlayPrimitive,hlcBandDrawer,kagiDrawer,pnfDrawer,footprintDrawer,svpDrawer,tpoDrawer} from './chart-primitives.js';
import {initialVisibleBars} from './mobile-shell-model.js';
import {StudyRenderer} from './indicator-chart.js';
import {chartOptionsFromSettings,candleOptionsFromSettings,precisionDecimals,priceFormatFor,formatFixed,formatCrosshair,formatTickMark,normalizeChartSettings} from './chart-settings-model.js';
const $=id=>document.getElementById(id);
const themes={dark:{background:'#0e121b',grid:'#1c2230',minor:'#141926',text:'#9aa3b5',up:'#b79cff',down:'#6d4fc2',line:'#7c5cff',cursor:'#6e7688',border:'#262c3b',label:'#2a3042'},light:{background:'#ffffff',grid:'#eef0f7',minor:'#f5f6fb',text:'#4c5468',up:'#089981',down:'#f23645',line:'#7c5cff',cursor:'#7a8199',border:'#d8dbe8',label:'#1c2130'}};
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const two=n=>String(n).padStart(2,'0');
// Crosshair time label, same layout as the Lightweight Charts default ("07 Dec '26 10:15"), plus seconds when needed.
function crossLabel(t,seconds,cs){
 if(cs)return formatCrosshair(t,cs,{seconds});
 if(typeof t!=='number'||!Number.isFinite(t))return '—';const d=new Date(t*1000);
 return two(d.getUTCDate())+' '+MONTHS[d.getUTCMonth()]+" '"+two(d.getUTCFullYear()%100)+' '+two(d.getUTCHours())+':'+two(d.getUTCMinutes())+(seconds?':'+two(d.getUTCSeconds()):'');
}
// Axis tick label for synthetic (tick / range) axes from the bar's real time.
function tickLabel(t,type,cs){
 if(cs)return formatTickMark(t,4,cs);
 if(typeof t!=='number'||!Number.isFinite(t))return '';const d=new Date(t*1000);
 // LWC picks the tick type from the synthetic time (2001…), so it is meaningless here: always show the real clock time.
 return two(d.getUTCHours())+':'+two(d.getUTCMinutes())+':'+two(d.getUTCSeconds());
}
export class ChartEngine{
 constructor(stage,{getSymbol,onMove,host,canvas,tfSeconds,notice}={}){
  this.stage=stage;this.getSymbol=getSymbol;this.onMove=onMove;this.hostEl=host||null;this.canvasEl=canvas||null;this.tfSeconds=tfSeconds||null;this.noticeEl=notice||null;this.candles=[];this.lines=[];this.priceDisplay=null;this.type='candles';this.theme='dark';this.preferences={grid:true,crosshair:true,lastPrice:true,barSpacing:8,rightOffset:7,priceScale:'normal',upColor:'#b79cff',downColor:'#6d4fc2'};this.isLW=!!window.LightweightCharts?.createChart;
  this.engine=this.isLW?new LWChart(stage,this):new CanvasChart(stage,this);
  this.engine.init();
 }
 setCandles(candles,{fit=true}={}){this.candles=candles;this.engine.setCandles(candles,fit);}
 // Older bars were prepended (infinite scroll): redraw without moving the user's view or zoom.
 prependCandles(candles,added){this.candles=candles;if(this.engine.prependCandles)this.engine.prependCandles(candles,added);else this.engine.setCandles(candles,false)}
 visibleLogicalRange(){try{return this.engine.chart?.timeScale().getVisibleLogicalRange()??null}catch{return null}}
 // Live tick on the forming candle: series.update() instead of a full setData.
 get canUpdateLast(){return typeof this.engine.updateLast==='function'}
 updateLast(){this.engine.updateLast?.()}
 // lines: indicator plots (hidden ones are kept so their series can be toggled); overlays: per-indicator drawings
 // (hlines, fills, boxes, segments, markers) from src/indicator-registry.js chartModel(). `this.lines` = visible only.
 setLines(lines,overlays=[]){this.studyLines=Array.isArray(lines)?lines:[];this.studyOverlays=Array.isArray(overlays)?overlays:[];this.lines=this.studyLines.filter(l=>!l.hidden);this.engine.setLines(this.studyLines)}
 setType(type){this.type=normalizeChartType(type);this.stage.classList.toggle('chart-nontime',!isTimeBased(this.type)||Boolean(this.syntheticAxis));this.setNotice('');this.engine.setType(this.type);if(this.priceDisplay)this.engine.setPriceDisplay?.()}
 get timeBased(){return isTimeBased(this.type)&&!this.syntheticAxis}
 // Tick / range timeframes put bars on sequential synthetic times; axis labels show each bar's real time instead.
 // Time-anchored overlays (drawings, SMC zones, news badges, multi-chart time sync) are hidden like brick types.
 setTimeAxis({synthetic=false,seconds=false}={}){
  this.syntheticAxis=Boolean(synthetic);this.secondsAxis=Boolean(seconds);
  this.stage.classList.toggle('chart-nontime',!isTimeBased(this.type)||this.syntheticAxis);
  this.engine.setTimeAxis?.();
 }
 // Real time for a bar time (synthetic axes map through the loaded candles).
 realTimeOf(time){
  if(!this.syntheticAxis)return time;const c=this.candles;let lo=0,hi=c.length-1;
  while(lo<=hi){const m=(lo+hi)>>1;if(c[m].time===time)return c[m].realTime??null;if(c[m].time<time)lo=m+1;else hi=m-1}
  return null;
 }
 // Small status line for derived / estimated chart types (box size, "perkiraan").
 setNotice(text){let el=this.noticeEl;if(!el&&text){el=this.noticeEl=document.createElement('div');el.className='chart-type-notice';el.setAttribute('role','status');this.stage.appendChild(el)}if(!el)return;el.textContent=text||'';el.classList.toggle('hidden',!text)}
 setPriceDisplay(display){this.priceDisplay=display;this.engine.setPriceDisplay?.();}
 // Chart Settings → Presisi overrides the instrument precision everywhere chart.formatPrice is used.
 get precisionOverride(){return this.preferences.cs?precisionDecimals(this.preferences.cs):null}
 formatPrice(value){const n=Number(value);if(!Number.isFinite(n))return '–';const d=this.precisionOverride;if(d!==null)return formatFixed(n,d);return this.priceDisplay?this.priceDisplay.format(n):displayNum(n,this.getSymbol())}
 autoScale(){this.engine.autoScale?.();}
 // Paper-trading entry / SL / TP levels. Lightweight Charts only; the offline canvas fallback skips them.
 setPriceMarkers(markers){this.markers=Array.isArray(markers)?markers:[];this.engine.setPriceMarkers?.(this.markers)}

 setTheme(theme){this.theme=theme;this.engine.setTheme(theme);this.engine.setPreferences?.(this.preferences)}
 setPreferences(prefs){this.preferences={...this.preferences,...prefs};this.engine.setPreferences?.(this.preferences)}
 coordinateToLogical(x){return this.engine.coordinateToLogical(x)}
 logicalToCoordinate(i){return this.engine.logicalToCoordinate(i)}
 timeToCoordinate(t){return this.engine.timeToCoordinate?.(t)??null}
 coordinateToPrice(y){return this.engine.coordinateToPrice(y)}
 priceToCoordinate(p){return this.engine.priceToCoordinate(p)}
 fit(){this.engine.fit()}
 zoomBy(factor){if(!Number.isFinite(factor)||factor<=0)return;const scale=this.engine.chart?.timeScale();if(scale){const r=scale.getVisibleLogicalRange();if(r){const span=Math.max(5,Math.min(3000,(r.to-r.from)/factor));scale.setVisibleLogicalRange({from:r.to-span,to:r.to})}}else{const e=this.engine;e.step=Math.max(3,Math.min(38,e.step*factor));e.render()}}
 showLast(count){this.engine.showLast(count)}
 resize(){this.engine.resize()}
 screenshot(){return this.engine.screenshot()}
 destroy(){this.engine.destroy()}
}
class LWChart{
 constructor(stage,outer){this.stage=stage;this.outer=outer;this.host=outer.hostEl||$('lightweightHost');this.container=outer.canvasEl||$('fallbackCanvas');this.series=[];this.params={};this.paramsKey='';this.overlay=null;this.rangeTimer=0;this.derivedTimer=0;}
 init(){
  const L=window.LightweightCharts,t=themes[this.outer.theme];if(this.container)this.container.style.display='none';this.host.style.display='block';
  this.chart=L.createChart(this.host,{autoSize:true,layout:{attributionLogo:false,background:{type:'solid',color:t.background},textColor:t.text,fontFamily:"-apple-system,BlinkMacSystemFont,'Trebuchet MS',Roboto,Ubuntu,sans-serif",fontSize:(typeof innerWidth!=='undefined'&&innerWidth<=760?13:12)},grid:{vertLines:{color:t.grid},horzLines:{color:t.grid}},rightPriceScale:{borderColor:t.border,scaleMargins:{top:.10,bottom:.06}},timeScale:{borderColor:t.border,timeVisible:true,secondsVisible:false,rightOffset:7,barSpacing:8},crosshair:{mode:L.CrosshairMode?.Normal??0,vertLine:{color:t.cursor,width:1,style:3,labelBackgroundColor:t.label},horzLine:{color:t.cursor,width:1,style:3,labelBackgroundColor:t.label}},handleScroll:true,handleScale:true});
  this.setTimeAxis();
  this.main=this.chart.addSeries(L.CandlestickSeries,{upColor:t.up,downColor:t.down,borderVisible:false,wickUpColor:t.up,wickDownColor:t.down,priceLineVisible:true});
  this.chart.subscribeCrosshairMove(p=>{if(!p?.time){this.outer.onMove?.(null);return}const bar=this.outer.candles.find(c=>c.time===p.time);this.outer.onMove?.(bar||null)});
  this.chart.timeScale().subscribeVisibleLogicalRangeChange(range=>{this.onRangeType(range);this.lockRatio(range);this.onVisible?.(range)});
  this.chart.timeScale().subscribeSizeChange(()=>this.onSize?.());
 }
 setTimeAxis(){
  const o=this.outer;
  const cs=()=>o.preferences.cs||null;
  this.chart?.applyOptions({timeScale:{secondsVisible:Boolean(o.secondsAxis||o.syntheticAxis),tickMarkFormatter:(t,type)=>o.syntheticAxis?tickLabel(o.realTimeOf(t),type,cs()):cs()?formatTickMark(t,type,cs()):null},localization:{timeFormatter:t=>crossLabel(o.syntheticAxis?o.realTimeOf(t):t,Boolean(o.secondsAxis||o.syntheticAxis),cs())}});
 }
 colors(){const p=this.outer.preferences,t=themes[this.outer.theme],c=p.cs?.symbol;return {up:c?c.bodyUp:p.upColor||t.up,down:c?c.bodyDown:p.downColor||t.down,text:t.text,accent:'#2962ff',poc:'#f7a600'}}
 // Box / range size for derived types: fixed per symbol+interval+type so live ticks do not rebuild every brick.
 ensureParams(candles,force=false){
  const type=this.outer.type;if(isTimeBased(type)){this.params={};this.paramsKey='';this.outer.setNotice?.(typeNotice(type));return}
  const key=type+'|'+this.outer.getSymbol?.()+'|'+(this.outer.tfSeconds?.()||'');
  if(force||key!==this.paramsKey||!Object.keys(this.params).length){this.params=deriveParams(candles,type);this.paramsKey=key}
  this.outer.setNotice?.(typeNotice(type,this.params,v=>this.outer.formatPrice(v)));
 }
 data(candles){const c=this.colors();return seriesData(candles,this.outer.type,{params:this.params,upColor:c.up,downColor:c.down})}
 refreshItems(candles){const type=this.outer.type;this.items=['kagi','pnf'].includes(type)?derivedItems(candles,type,this.params):candles}
 setCandles(candles,fit){
  this.ensureParams(candles,fit);this.refreshItems(candles);
  this.main.setData(this.data(candles));this.onRangeType(null,true);this.overlay?.update();
  // Per-instrument precision (2 / 3 / 5 decimals or tick-derived) on the price axis; only re-applied when it changes.
  if(!this.outer.priceDisplay){const f=this.priceFormat(),key=f.precision+':'+f.minMove;if(key!==this.priceFormatKey){this.priceFormatKey=key;this.setPriceDisplay()}}
  if(fit)this.fit();
 }
 prependCandles(candles,added){
  const scale=this.chart.timeScale(),before=scale.getVisibleLogicalRange(),oldLen=this.main.data().length;
  this.setCandles(candles,false);
  if(!before||!added)return;
  // Keep the same bars on screen: logical indexes moved right by the number of new points (bricks for derived types).
  const shift=isTimeBased(this.outer.type)?added:this.main.data().length-oldLen;
  const after=scale.getVisibleLogicalRange();
  if(shift>0&&(!after||Math.abs(after.from-before.from)<.5))scale.setVisibleLogicalRange({from:before.from+shift,to:before.to+shift});
 }
 updateLast(){
  const type=this.outer.type,candles=this.outer.candles;
  // Derived bricks can change more than the last point: rebuild, at most every 250 ms.
  if(!isTimeBased(type)){if(this.derivedTimer)return;this.derivedTimer=setTimeout(()=>{this.derivedTimer=0;this.refreshItems(this.outer.candles);try{this.main.setData(this.data(this.outer.candles))}catch{}this.overlay?.update()},250);return}
  let d;
  if(type==='heikin'||type==='volcandles')d=this.data(candles).at(-1);
  else d=this.data(candles.slice(-2)).at(-1);
  if(!d)return;
  try{this.main.update(d)}catch{this.setCandles(candles,false)}
  this.overlay?.update();
 }
 setLines(){
  // Indicators are computed on time bars; derived brick charts have no matching time axis, so they are not drawn there.
  if(!this.studies)this.studies=new StudyRenderer(this);
  this.priceSeries=this.priceSeries||[];
  this.studies.render(this.outer.studyLines||[],this.outer.studyOverlays||[],isTimeBased(this.outer.type));
  this.applyStudyScale();
 }
 setPriceMarkers(markers){
  for(const line of this.markerLines||[]){try{this.main.removePriceLine(line)}catch{}}
  const colors={entry:'#2962ff',sl:'#f23645',tp:'#089981'};
  this.markerLines=(markers||[]).filter(m=>Number.isFinite(m.price)).map(m=>{try{return this.main.createPriceLine({price:m.price,color:colors[m.kind]||'#787b86',lineWidth:1,lineStyle:m.kind==='entry'?2:1,lineVisible:m.lineVisible!==false,axisLabelVisible:true,title:m.title||''})}catch{return null}}).filter(Boolean);
 }
 // Autoscale for carrier line series whose drawing (band / Kagi / P&F) extends beyond the plotted close value.
 autoscaleFromItems(){
  return ()=>{const r=this.chart?.timeScale().getVisibleLogicalRange(),items=this.items||[];if(!r||!items.length)return null;
   let lo=Infinity,hi=-Infinity;for(let i=Math.max(0,Math.floor(r.from));i<=Math.min(items.length-1,Math.ceil(r.to));i++){const it=items[i];lo=Math.min(lo,it.low);hi=Math.max(hi,it.high)}
   return Number.isFinite(lo)&&Number.isFinite(hi)?{priceRange:{minValue:lo,maxValue:hi}}:null};
 }
 seriesFor(type){
  const L=window.LightweightCharts,{up,down}=this.colors(),line='#2962ff';
  const cs=this.outer.preferences.cs,candle=cs?candleOptionsFromSettings(cs):{upColor:up,downColor:down,borderVisible:false,wickUpColor:up,wickDownColor:down};
  switch(type){
   case 'bars':return [L.BarSeries,{upColor:up,downColor:down,openVisible:true,thinBars:true}];
   case 'highlow':return [L.BarSeries,{upColor:up,downColor:down,openVisible:false,thinBars:false}];
   case 'hollow':return [L.CandlestickSeries,{upColor:'rgba(0,0,0,0)',downColor:down,borderVisible:true,borderUpColor:up,borderDownColor:down,wickUpColor:up,wickDownColor:down}];
   case 'volcandles':return [L.CandlestickSeries,{...candle,upColor:up,downColor:down,borderVisible:false}];
   case 'footprint':return [L.CandlestickSeries,{...candle,upColor:withAlpha(up,.28),downColor:withAlpha(down,.28),wickUpColor:withAlpha(up,.5),wickDownColor:withAlpha(down,.5)}];
   case 'tpo':return [L.CandlestickSeries,{...candle,upColor:withAlpha(up,.22),downColor:withAlpha(down,.22),wickUpColor:withAlpha(up,.35),wickDownColor:withAlpha(down,.35)}];
   case 'line':return [L.LineSeries,{color:line,lineWidth:2}];
   case 'linemarkers':return [L.LineSeries,{color:line,lineWidth:2,pointMarkersVisible:true,pointMarkersRadius:2.5}];
   case 'step':return [L.LineSeries,{color:line,lineWidth:2,lineType:L.LineType?.WithSteps??1}];
   case 'area':return [L.AreaSeries,{lineColor:line,topColor:'#2962ff47',bottomColor:'#2962ff05',lineWidth:2}];
   case 'hlcarea':return [L.LineSeries,{color:line,lineWidth:2,autoscaleInfoProvider:this.autoscaleFromItems()}];
   case 'baseline':return [L.BaselineSeries,{baseValue:{type:'price',price:this.outer.candles.at(-1)?.close||0},topLineColor:up,topFillColor1:withAlpha(up,.28),topFillColor2:withAlpha(up,.04),bottomLineColor:down,bottomFillColor1:withAlpha(down,.04),bottomFillColor2:withAlpha(down,.28),lineWidth:2}];
   case 'columns':return [L.HistogramSeries,{color:up,base:0,priceLineVisible:true}];
   case 'kagi':return [L.LineSeries,{color:up,lineVisible:false,pointMarkersVisible:false,crosshairMarkerVisible:false,autoscaleInfoProvider:this.autoscaleFromItems()}];
   case 'pnf':return [L.LineSeries,{color:up,lineVisible:false,crosshairMarkerVisible:false,autoscaleInfoProvider:this.autoscaleFromItems()}];
   default:return [L.CandlestickSeries,candle]; // candles, heikin, renko, linebreak, range, svp
  }
 }
 overlayFor(type){
  const items=()=>this.items||this.outer.candles,colors=()=>this.colors(),tf=()=>this.outer.tfSeconds?.()||3600;
  if(type==='hlcarea')return hlcBandDrawer(items,colors);
  if(type==='kagi')return kagiDrawer(items,colors);
  if(type==='pnf')return pnfDrawer(items,colors);
  if(type==='footprint')return footprintDrawer(items,colors);
  if(type==='svp')return svpDrawer(items,tf,colors);
  if(type==='tpo')return tpoDrawer(items,tf,colors);
  return null;
 }
 // Baseline follows the mean close of the visible bars; Columns sit on the visible low so they keep their shape.
 onRangeType(range,immediate=false){
  const type=this.outer.type;if(type!=='baseline'&&type!=='columns')return;
  const run=()=>{this.rangeTimer=0;const r=this.chart.timeScale().getVisibleLogicalRange(),cs=this.outer.candles;if(!r||!cs.length)return;
   const a=Math.max(0,Math.floor(r.from)),b=Math.min(cs.length-1,Math.ceil(r.to));if(b<a)return;
   let sum=0,lo=Infinity,hi=-Infinity;for(let i=a;i<=b;i++){sum+=cs[i].close;lo=Math.min(lo,cs[i].close);hi=Math.max(hi,cs[i].close)}
   try{if(type==='baseline')this.main.applyOptions({baseValue:{type:'price',price:sum/(b-a+1)}});else this.main.applyOptions({base:lo-(hi-lo)*.08})}catch{}};
  if(immediate)return run();
  if(!this.rangeTimer)this.rangeTimer=requestAnimationFrame(run);
 }
 setType(type){
  const p=this.outer.preferences;
  const range=this.chart.timeScale().getVisibleLogicalRange(),wasTime=this.lastTimeBased??true;
  if(this.overlay){try{this.main.detachPrimitive(this.overlay)}catch{}this.overlay=null}
  const [kind,options]=this.seriesFor(type);
  // Add before removing, so the time scale does not collapse mid-switch.
  const prior=this.main;const next=this.chart.addSeries(kind,options);this.main=next;
  this.paramsKey='';this.setCandles(this.outer.candles,false);try{this.chart.removeSeries(prior)}catch{}
  const drawer=this.overlayFor(type);if(drawer){this.overlay=new OverlayPrimitive(drawer);this.main.attachPrimitive(this.overlay)}
  this.markerLines=[];this.setPriceMarkers(this.outer.markers||[]);
  const timeBased=isTimeBased(type);this.lastTimeBased=timeBased;
  this.setLines();
  this.setPreferences(p);
  // After setPreferences (it re-applies bar spacing), so brick charts open fitted to their own item count.
  if(!timeBased||!wasTime)this.showLast(initialVisibleBars(this.stage.clientWidth,window.matchMedia('(max-width:760px)').matches),true);
  else if(range&&this.outer.candles.length)this.chart.timeScale().setVisibleLogicalRange(range);
  this.setPriceDisplay();
 }
 setTheme(theme){const t=themes[theme];this.chart.applyOptions({layout:{background:{type:'solid',color:t.background},textColor:t.text},grid:{vertLines:{color:t.grid},horzLines:{color:t.grid}},rightPriceScale:{borderColor:t.border},timeScale:{borderColor:t.border},crosshair:{vertLine:{color:t.cursor,labelBackgroundColor:t.label},horzLine:{color:t.cursor,labelBackgroundColor:t.label}}});this.overlay?.update();this.studies?.refresh();}
 setPreferences(p){const t=themes[this.outer.theme],L=window.LightweightCharts;if(p.cs)return this.applyChartSettings(p);this.chart.applyOptions({grid:{vertLines:{visible:p.grid,color:t.grid},horzLines:{visible:p.grid,color:t.grid}},crosshair:{vertLine:{visible:p.crosshair},horzLine:{visible:p.crosshair}},timeScale:{barSpacing:p.barSpacing,rightOffset:p.rightOffset},rightPriceScale:{mode:({normal:L.PriceScaleMode?.Normal??0,logarithmic:L.PriceScaleMode?.Logarithmic??1,percentage:L.PriceScaleMode?.Percentage??2})[p.priceScale]??0}});
  // Colour options of the active type follow the bullish / bearish preference; per-bar colours are rebuilt.
  const [,options]=this.seriesFor(this.outer.type),keep={};for(const k of Object.keys(options))if(/color/i.test(k))keep[k]=options[k];
  this.main.applyOptions({priceLineVisible:p.lastPrice,lastValueVisible:p.lastPrice,...keep});
  if(['volcandles','columns'].includes(this.outer.type)&&this.outer.candles.length)this.main.setData(this.data(this.outer.candles));
  this.overlay?.update();}
 // Full Chart Settings (src/chart-settings-model.js): layout, grid, crosshair, scales, candle parts, lines, placement.
 applyChartSettings(p){
  const cs=normalizeChartSettings(p.cs),theme=this.outer.theme;
  this.chart.applyOptions(chartOptionsFromSettings(cs,theme));
  const [,options]=this.seriesFor(this.outer.type),keep={};for(const k of Object.keys(options))if(/color|Visible$/i.test(k)&&k!=='priceLineVisible'&&k!=='lastValueVisible')keep[k]=options[k];
  const sc=cs.scales,line=sc.symbolLineColor?{priceLineColor:sc.symbolLineColor}:{priceLineColor:''};
  this.main.applyOptions({priceLineVisible:sc.symbolLine,lastValueVisible:sc.symbolLine,...line,...keep,priceScaleId:sc.placement==='left'?'left':'right'});
  this.applyStudyScale(cs);
  if(['volcandles','columns'].includes(this.outer.type)&&this.outer.candles.length)this.main.setData(this.data(this.outer.candles));
  this.setPriceDisplay();
  this.setTimeAxis();if(!cs.scales.lockRatio)this.lockRatio(null);else this.lockRatio(this.chart.timeScale().getVisibleLogicalRange());
 }
 // Skala harga → "Kunci rasio harga ke batang": price span per visible bar stays constant while zooming horizontally.
 lockRatio(range){
  const sc=this.outer.preferences.cs?.scales;if(!sc?.lockRatio||!range){if(this.ratio){this.ratio=null;try{this.chart.priceScale(this.priceScaleSide()).applyOptions({autoScale:true})}catch{}}return}
  const ps=this.chart.priceScale(this.priceScaleSide()),vr=ps.getVisibleRange?.(),bars=range.to-range.from;if(!vr||!(bars>0))return;
  if(!this.ratio||this.ratioMode!==sc.scaleMode){this.ratio=(vr.to-vr.from)/bars;this.ratioMode=sc.scaleMode;ps.applyOptions({autoScale:false});return}
  const span=this.ratio*bars,mid=(vr.from+vr.to)/2;if(Math.abs(span-(vr.to-vr.from))<1e-12)return;try{ps.setVisibleRange({from:mid-span/2,to:mid+span/2})}catch{}
 }
 // Indicator series follow the price-scale side and the "Indikator dan finansial" label toggle.
 applyStudyScale(cs=this.outer.preferences.cs){
  if(!cs||!this.studies?.entries)return;const n=normalizeChartSettings(cs),side=n.scales.placement==='left'?'left':'right';
  for(const e of this.studies.entries.values()){if(e.pane==='volume')continue;const s=e.series;try{if(s.__twLast===undefined)s.__twLast=s.options().lastValueVisible;s.applyOptions({priceScaleId:side,lastValueVisible:Boolean(s.__twLast)&&n.scales.indicatorLabels})}catch{}}
 }
 priceFormat(){const d=this.outer.precisionOverride;if(d!==null)return priceFormatFor(d);return this.outer.priceDisplay?{type:'custom',minMove:0.00000001,formatter:v=>this.outer.formatPrice(v)}:lwPriceFormat(this.outer.getSymbol?.(),this.outer.candles.at(-1)?.close)}
 setPriceDisplay(){const format=this.priceFormat();this.main.applyOptions({priceFormat:format});for(const s of this.priceSeries||[])s.applyOptions({priceFormat:format});}
 priceScaleSide(){return this.outer.preferences.cs?.scales?.placement==='left'?'left':'right'}
 autoScale(){this.chart.priceScale(this.priceScaleSide()).applyOptions({autoScale:true})}
 coordinateToLogical(x){return this.chart.timeScale().coordinateToLogical(x)}
 // v5 returns 0 for fractional logical indexes: interpolate between the neighbouring whole bars instead.
 logicalToCoordinate(i){const ts=this.chart.timeScale();if(!Number.isFinite(i)||Number.isInteger(i))return ts.logicalToCoordinate(i);const lo=Math.floor(i),x0=ts.logicalToCoordinate(lo),x1=ts.logicalToCoordinate(lo+1);return x0===null||x1===null?null:x0+(x1-x0)*(i-lo)}
 timeToCoordinate(t){try{return this.chart.timeScale().timeToCoordinate(t)}catch{return null}}
 coordinateToPrice(y){return this.main.coordinateToPrice(y)}
 priceToCoordinate(p){return this.main.priceToCoordinate(p)}
 fit(){this.showLast(initialVisibleBars(this.stage.clientWidth,window.matchMedia('(max-width:760px)').matches))}
 showLast(count,useSeries=false){const n=useSeries||!isTimeBased(this.outer.type)?this.main.data().length:this.outer.candles.length;if(!n)return;if(n<count&&(useSeries||!isTimeBased(this.outer.type))){const span=Math.max(n+4,14);this.chart.timeScale().setVisibleLogicalRange({from:n+3-span,to:n+3});return}this.chart.timeScale().setVisibleLogicalRange({from:Math.max(-5,n-count),to:n+5});}
 resize(){}screenshot(){return this.chart.takeScreenshot().toDataURL('image/png')}
 destroy(){clearTimeout(this.derivedTimer);if(this.rangeTimer)cancelAnimationFrame(this.rangeTimer);this.chart.remove()}
}
// Short status line shown on the chart for derived / estimated types.
export function typeNotice(type,params={},fmt=v=>String(v)){
 const hidden='indikator, SMC, sinyal, gambar & badge berita tidak ditampilkan';
 if(type==='renko')return 'Renko · kotak '+fmt(params.box)+' (ATR 14) · '+hidden;
 if(type==='linebreak')return 'Garis Jeda 3 garis · '+hidden;
 if(type==='kagi')return 'Kagi · pembalikan '+fmt(params.reversal)+' (ATR 14) · '+hidden;
 if(type==='pnf')return 'Poin & Figur · kotak '+fmt(params.box)+' (ATR 14), pembalikan 3 kotak · '+hidden;
 if(type==='range')return 'Rentang · '+fmt(params.range)+' per bar (ATR 14) · '+hidden;
 if(type==='footprint')return 'Jejak volume · perkiraan dari OHLC + volume (tanpa data tick)';
 if(type==='tpo')return 'TPO · perkiraan dari OHLC per periode (tanpa data tick)';
 if(type==='svp')return 'Profil volume sesi · perkiraan dari OHLC + volume (tanpa data tick)';
 return '';
}
class CanvasChart{
 constructor(stage,outer){this.stage=stage;this.outer=outer;this.canvas=$('fallbackCanvas');this.ctx=this.canvas.getContext('2d');this.first=0;this.step=8;this.dpr=1;this.marginLeft=4;this.marginRight=74;this.marginTop=70;this.marginBottom=26;this.mainHeight=0;this.scaleMin=0;this.scaleMax=1;this.dragging=null;this.mouse=null;this.pending=false;this.theme='dark'}
 init(){this.canvas.style.display='block';$('lightweightHost').style.display='none';this.resize();this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(this.stage);this.install();}
 install(){const c=this.canvas;
  c.addEventListener('mousemove',e=>{const p=this.pointer(e);this.mouse=p;if(this.dragging){this.first=Math.max(-1000,Math.min(this.outer.candles.length+100,this.dragging.first+(this.dragging.x-p.x)/this.step));}else{const idx=Math.round(this.coordinateToLogical(p.x));this.outer.onMove?.(this.outer.candles[idx]||null);}this.render()});
  c.addEventListener('mouseleave',()=>{this.mouse=null;this.outer.onMove?.(null);this.render()});
  c.addEventListener('mousedown',e=>{if(e.button!==0||this.stage.classList.contains('drawing-mode'))return;this.dragging={x:this.pointer(e).x,first:this.first};c.style.cursor='grabbing'});
  window.addEventListener('mouseup',()=>{this.dragging=null;c.style.cursor='crosshair'});
  c.addEventListener('wheel',e=>{e.preventDefault();const x=this.pointer(e).x,anchor=this.coordinateToLogical(x);if(e.ctrlKey||e.metaKey||Math.abs(e.deltaY)>Math.abs(e.deltaX)){const m=e.deltaY>0?.88:1.14;this.step=Math.max(3,Math.min(38,this.step*m));this.first=anchor-(x-this.marginLeft)/this.step;}else this.first+=e.deltaX/this.step;this.render()},{passive:false});
  c.addEventListener('dblclick',()=>this.fit());
 }
 pointer(e){const r=this.canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}}
 resize(){const r=this.stage.getBoundingClientRect();this.w=Math.max(100,r.width);this.h=Math.max(90,r.height);this.dpr=Math.min(devicePixelRatio||1,2);this.canvas.width=Math.round(this.w*this.dpr);this.canvas.height=Math.round(this.h*this.dpr);this.canvas.style.width=this.w+'px';this.canvas.style.height=this.h+'px';this.ctx.setTransform(this.dpr,0,0,this.dpr,0,0);this.render()}
 setCandles(candles,fit){if(fit)this.fit();else this.render()}
 updateLast(){this.render()}
 setLines(){this.render()}
 setType(){this.render()}
 setTheme(theme){this.theme=theme;this.render()}
 setPreferences(){this.render()}
 setPriceDisplay(){this.render()}
 autoScale(){this.render()}
 fit(){const n=this.outer.candles.length;const plotWidth=Math.max(50,this.w-this.marginRight-this.marginLeft);this.step=Math.max(3,Math.min(13,plotWidth/100));this.first=n-plotWidth/this.step+4;this.render()}
 showLast(count){const width=this.w-this.marginRight-this.marginLeft;this.step=Math.max(3,Math.min(30,width/count));this.first=this.outer.candles.length-count;this.render()}
 coordinateToLogical(x){return this.first+(x-this.marginLeft)/this.step-.5}
 logicalToCoordinate(i){return this.marginLeft+(i-this.first)*this.step+this.step*.5}
 coordinateToPrice(y){const h=Math.max(20,this.mainHeight-this.marginTop);return this.scaleMax-(y-this.marginTop)/h*(this.scaleMax-this.scaleMin)}
 priceToCoordinate(p){const h=Math.max(20,this.mainHeight-this.marginTop);return this.marginTop+(this.scaleMax-p)/(this.scaleMax-this.scaleMin)*h}
 render(){if(this.pending)return;this.pending=true;requestAnimationFrame(()=>{this.pending=false;this.draw();this.onVisible?.()})}
 draw(){const {w,h,ctx}=this; if(!w||!h)return;const type=['bars','heikin','line','area'].includes(this.outer.type)?this.outer.type:'candles';const t=themes[this.theme],cs=displayCandles(this.outer.candles,type),cols=Math.ceil((w-this.marginRight)/this.step)+3,start=Math.max(0,Math.floor(this.first)-2),end=Math.min(cs.length,start+cols+5);
  ctx.clearRect(0,0,w,h);ctx.fillStyle=t.background;ctx.fillRect(0,0,w,h);
  const panels=[];for(const l of this.outer.lines)if(l.pane!=='main'&&l.pane!=='volume'&&!panels.includes(l.pane))panels.push(l.pane);const subH=panels.length?Math.min(105,Math.max(66,(h-200)/panels.length)):0;
  this.mainHeight=h-this.marginBottom-subH*panels.length-6*panels.length;
  this.mainHeight=Math.max(105,this.mainHeight);
  const vals=cs.slice(start,end);let lo=Math.min(...vals.map(x=>x.low)),hi=Math.max(...vals.map(x=>x.high));if(!Number.isFinite(lo)){lo=0;hi=100}for(const line of this.outer.lines.filter(l=>l.pane==='main'))for(const p of line.values){if(p.time>=cs[start]?.time&&p.time<=cs[end-1]?.time){lo=Math.min(lo,p.value);hi=Math.max(hi,p.value)}}const margin=(hi-lo)*.12||hi*.008||1;this.scaleMin=lo-margin;this.scaleMax=hi+margin;
  ctx.lineWidth=1;ctx.font='11px -apple-system,Segoe UI,Arial';ctx.textBaseline='middle';
  for(let row=0;row<6;row++){const y=this.marginTop+(this.mainHeight-this.marginTop)*row/5;if(this.outer.preferences.grid){ctx.strokeStyle=t.grid;ctx.beginPath();ctx.moveTo(0,Math.round(y)+.5);ctx.lineTo(w-this.marginRight,y+.5);ctx.stroke()}const val=this.coordinateToPrice(y);ctx.fillStyle=t.text;ctx.fillText(this.outer.formatPrice(val),w-this.marginRight+7,y)}
  let ticks=Math.max(5,Math.ceil(105/this.step));for(let i=Math.floor(this.first/ticks)*ticks;i<end;i+=ticks){if(i<0)continue;const x=this.logicalToCoordinate(i);if(x<0||x>w-this.marginRight)continue;if(this.outer.preferences.grid){ctx.strokeStyle=t.minor;ctx.beginPath();ctx.moveTo(Math.round(x)+.5,this.marginTop);ctx.lineTo(x,h-this.marginBottom);ctx.stroke()}if(cs[i]){const d=new Date(cs[i].time*1000);ctx.fillStyle=t.text;ctx.textAlign='center';ctx.fillText(`${String(d.getUTCDate()).padStart(2,'0')} ${d.toLocaleString('en',{month:'short',timeZone:'UTC'})}`,x,h-12);ctx.textAlign='left'}}
  const volumeOn=this.outer.lines.some(l=>l.pane==='volume');if(volumeOn&&vals.length){const maxVol=Math.max(...vals.map(x=>x.volume||0),1);for(let i=start;i<end;i++){const d=cs[i];const x=this.logicalToCoordinate(i);if(x<0||x>w-this.marginRight)continue;const height=(d.volume||0)/maxVol*Math.min(90,this.mainHeight*.22);ctx.fillStyle=d.close>=d.open?'#a78bfa66':'#6d4fc266';ctx.fillRect(x-Math.max(1,this.step*.36),this.mainHeight-height,Math.max(1.5,this.step*.72),height)}}
  if(['candles','heikin','bars'].includes(type)){
   for(let i=start;i<end;i++){const d=cs[i],x=this.logicalToCoordinate(i);if(x<0||x>=w-this.marginRight)continue;const up=d.close>=d.open;ctx.strokeStyle=ctx.fillStyle=up?this.outer.preferences.upColor:this.outer.preferences.downColor;ctx.lineWidth=Math.max(1,Math.min(1.3,this.step*.12));const hy=this.priceToCoordinate(d.high),ly=this.priceToCoordinate(d.low),oy=this.priceToCoordinate(d.open),cy=this.priceToCoordinate(d.close);ctx.beginPath();ctx.moveTo(x,hy);ctx.lineTo(x,ly);ctx.stroke();const width=Math.max(1,Math.min(22,this.step*.72));if(type==='bars'){ctx.beginPath();ctx.moveTo(x-width/2,oy);ctx.lineTo(x,oy);ctx.moveTo(x,cy);ctx.lineTo(x+width/2,cy);ctx.stroke()}else ctx.fillRect(x-width/2,Math.min(oy,cy),width,Math.max(1.1,Math.abs(oy-cy)))}
  }else{
   ctx.strokeStyle=t.line;ctx.lineWidth=2;ctx.beginPath();let started=false;for(let i=start;i<end;i++){const d=cs[i],x=this.logicalToCoordinate(i),y=this.priceToCoordinate(d.close);if(!started){ctx.moveTo(x,y);started=true}else ctx.lineTo(x,y)}
   if(type==='area'){const firstX=this.logicalToCoordinate(start),lastX=this.logicalToCoordinate(end-1);const fill=ctx.createLinearGradient(0,this.marginTop,0,this.mainHeight);fill.addColorStop(0,'#527fff66');fill.addColorStop(1,'#527fff00');ctx.lineTo(lastX,this.mainHeight);ctx.lineTo(firstX,this.mainHeight);ctx.fillStyle=fill;ctx.fill();ctx.beginPath();for(let i=start;i<end;i++){const x=this.logicalToCoordinate(i),y=this.priceToCoordinate(cs[i].close);i===start?ctx.moveTo(x,y):ctx.lineTo(x,y)}}ctx.stroke()}
  const plotLine=(series,toY,color,width=2)=>{ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();let began=false;const timeToIdx=new Map();for(let i=start;i<end;i++)timeToIdx.set(cs[i].time,i);for(const pt of series){const idx=timeToIdx.get(pt.time);if(idx===undefined)continue;const x=this.logicalToCoordinate(idx),y=toY(pt.value);if(!Number.isFinite(y))continue;if(!began){ctx.moveTo(x,y);began=true}else ctx.lineTo(x,y)}if(began)ctx.stroke()};
  for(const line of this.outer.lines.filter(l=>l.pane==='main'&&l.values.length&&l.kind!=='histogram'))plotLine(line.values,v=>this.priceToCoordinate(v),line.color,Math.min(2,line.lineWidth||1.7));
  if(cs.length){const last=cs[Math.max(0,Math.min(cs.length-1,end-1))];const lastY=this.priceToCoordinate(last.close);if(this.outer.preferences.lastPrice&&lastY>=0&&lastY<this.mainHeight){ctx.setLineDash([3,3]);ctx.strokeStyle=last.close>=last.open?this.outer.preferences.upColor:this.outer.preferences.downColor;ctx.beginPath();ctx.moveTo(0,lastY);ctx.lineTo(w-this.marginRight,lastY);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle=last.close>=last.open?this.outer.preferences.upColor:this.outer.preferences.downColor;ctx.fillRect(w-this.marginRight,lastY-10,this.marginRight,20);ctx.fillStyle='#fff';ctx.font='bold 10px var(--mono),monospace';ctx.fillText(this.outer.formatPrice(last.close),w-this.marginRight+5,lastY)}}
  ctx.strokeStyle=t.grid;ctx.beginPath();ctx.moveTo(w-this.marginRight+.5,0);ctx.lineTo(w-this.marginRight+.5,h);ctx.moveTo(0,h-this.marginBottom+.5);ctx.lineTo(w,h-this.marginBottom+.5);ctx.stroke();
  panels.forEach((p,pidx)=>{const lines=this.outer.lines.filter(l=>l.pane===p);const y0=this.mainHeight+6+pidx*(subH+6),y1=Math.min(h-this.marginBottom,y0+subH);ctx.fillStyle=t.background;ctx.fillRect(0,y0,w,y1-y0);ctx.fillStyle=t.text;ctx.font='10px -apple-system,Segoe UI';const ov=(this.outer.studyOverlays||[]).find(o=>o.pane===p);ctx.fillText(ov?.title||String(p).replace(/^ind:/,'').toUpperCase(),8,y0+10);const points=lines.flatMap(l=>l.values.filter(x=>x.time>=cs[start]?.time&&x.time<=cs[end-1]?.time).map(v=>v.value));const hl=(ov?.hlines||[]).map(x=>x.price);let low=Math.min(...points,...hl),high=Math.max(...points,...hl);if(!points.length&&!hl.length){low=-1;high=1}if(!(high>low)){high=1;low=-1}const toY=v=>y0+12+(high-v)/(high-low)*(y1-y0-21);for(let g=1;g<=2;g++){const yy=y0+(y1-y0)*g/3;ctx.strokeStyle=t.grid;ctx.beginPath();ctx.moveTo(0,yy);ctx.lineTo(w-this.marginRight,yy);ctx.stroke()}for(const line of lines){if(line.kind==='histogram'){for(const pt of line.values){if(pt.time<cs[start]?.time||pt.time>cs[end-1]?.time)continue;let idx=cs.findIndex(c=>c.time===pt.time);if(idx<0)continue;const x=this.logicalToCoordinate(idx),top=toY(Math.max(pt.value,0)),base=toY(0),bottom=toY(Math.min(pt.value,0));ctx.fillStyle=pt.color||(pt.value>=0?'#309f8d':'#c85965');ctx.fillRect(x-this.step*.32,top,Math.max(1,this.step*.64),Math.max(1,bottom-top));}}else plotLine(line.values,toY,line.color,1.5)}for(const hv of ov?.hlines||[]){const yy=toY(hv.price);ctx.setLineDash([4,4]);ctx.strokeStyle=hv.color;ctx.beginPath();ctx.moveTo(0,yy);ctx.lineTo(w-this.marginRight,yy);ctx.stroke();ctx.setLineDash([])}ctx.strokeStyle=t.grid;ctx.beginPath();ctx.moveTo(0,y1+.5);ctx.lineTo(w,y1+.5);ctx.stroke()});
  if(this.mouse&&this.outer.preferences.crosshair){const{x,y}=this.mouse;if(x>=0&&x<w-this.marginRight&&y>=0&&y<h-this.marginBottom){ctx.setLineDash([3,3]);ctx.strokeStyle=t.cursor;ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h-this.marginBottom);if(y<this.mainHeight){ctx.moveTo(0,y);ctx.lineTo(w-this.marginRight,y)}ctx.stroke();ctx.setLineDash([]);if(y<this.mainHeight){ctx.fillStyle='#52627d';ctx.fillRect(w-this.marginRight,y-10,this.marginRight,20);ctx.fillStyle='#fff';ctx.font='10px monospace';ctx.fillText(this.outer.formatPrice(this.coordinateToPrice(y)),w-this.marginRight+3,y)}}}
 }
 screenshot(){return this.canvas.toDataURL('image/png')}
 destroy(){this.observer?.disconnect()}
}
