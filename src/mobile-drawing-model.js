// Tradingwise mobile drawing model (pure, also used by node:test).
// Cursor-based placement, selection toolbar controls and floating-toolbar geometry for <=760px.
import {TOOL_CATALOG,isVariablePath,MAX_PATH_POINTS,normalizeVisibleTimeframes} from './drawing-model.js';
import {normalizeTf,shortLabel} from './timeframes.js';
import {canAutoDetect,canFlip} from './auto-detect.js';

export const FREEHAND_TOOLS=['brush','highlighter'];
export const TEXT_TOOLS=['text','liquidity','rectangle','obZone','fvgZone','note','priceNote','label','comment','signpost','flag','pin','idea','emoji','sticker','visualIcon'];
export const FILL_TOOLS=['rectangle','obZone','fvgZone','ellipse','triangle','channel','circle','rotatedRectangle','sector'];
export const EXTEND_RIGHT_TOOLS=['rectangle','obZone','fvgZone','fibo','fibExtension'];
export const EXTEND_LEFT_TOOLS=['fibo','fibExtension'];
export const NO_STROKE_TOOLS=['text','priceLabel','emoji','sticker','visualIcon'];
export const LINE_WIDTHS=[1,2,3,4];
export const LINE_DASHES=[['solid','Garis penuh'],['dashed','Garis putus'],['dotted','Titik-titik']];
export const SWATCHES=['#ffffff','#b2b5be','#787b86','#2a2e39','#f23645','#ff9800','#f7c948','#4caf50','#089981','#00bcd4','#2962ff','#7e57c2','#ab47bc','#ec407a'];
export const TAP_SLOP=8;          // px a finger may wander and still count as a tap
export const TAP_MAX_MS=450;
export const SNAP_WEAK_PX=13;     // same threshold as the desktop weak magnet

// How a tool is placed on mobile.
export function placementPlan(tool){
 const t=TOOL_CATALOG[tool];if(!t)return {mode:'none',points:0,steps:0};
 if(tool==='pointer')return {mode:'none',points:0,steps:0};
 if(tool==='eraser')return {mode:'eraser',points:0,steps:0};
 if(FREEHAND_TOOLS.includes(tool))return {mode:'freehand',points:0,steps:1};
 if(isVariablePath(tool))return {mode:'cursor',points:2,variable:true,max:MAX_PATH_POINTS,steps:null};
 return {mode:'cursor',points:t.points,variable:false,steps:t.points*2};
}

// Banner state. Each anchor is two steps: move the cursor, then tap to set it.
export function placementStatus(tool,placed=0,moved=false){
 const plan=placementPlan(tool);
 if(plan.mode==='eraser')return {pill:'',text:'Ketuk objek untuk menghapus',canFinish:false,step:null,total:null};
 if(plan.mode==='freehand')return {pill:'1 dari 1',text:'Geser jari untuk menggambar',canFinish:false,step:1,total:1};
 if(plan.mode!=='cursor')return null;
 if(plan.variable){
  const text=!moved?'Geser untuk memindahkan kursor':placed===0?'Ketuk untuk mengatur titik permulaan':'Ketuk untuk menambah titik '+(placed+1);
  return {pill:'Titik '+(placed+1),text:placed>=2&&!moved?'Ketuk Selesai atau tambah titik':text,canFinish:placed>=2,step:null,total:null};
 }
 const total=plan.steps,step=Math.min(total,placed*2+(moved?2:1));
 let text;
 if(!moved)text='Geser untuk memindahkan kursor';
 else if(placed>=plan.points-1)text='Ketuk untuk menyelesaikan';
 else if(placed===0)text='Ketuk untuk mengatur titik permulaan';
 else text='Ketuk untuk mengatur titik ke-'+(placed+1);
 return {pill:step+' dari '+total,text,canFinish:false,step,total};
}

const clampN=(v,min,max)=>Math.min(max,Math.max(min,v));
// Trackpad-style cursor: it moves by the finger's delta, so the finger never covers it.
export function moveCursor(start,fingerStart,finger,bounds){
 return {x:clampN(start.x+(finger.x-fingerStart.x),0,Math.max(0,bounds.right)),y:clampN(start.y+(finger.y-fingerStart.y),0,Math.max(0,bounds.bottom))};
}
export function isTap(start,end,ms){return Math.hypot(end.x-start.x,end.y-start.y)<=TAP_SLOP&&ms<=TAP_MAX_MS}
// values: [{price,y}] for the candle under the cursor. Returns the snapped value or null.
export function snapToBar(y,values,mode){
 if(mode!=='weak'&&mode!=='strong')return null;
 let best=null,dist=Infinity;
 for(const v of values||[]){if(!Number.isFinite(v?.y)||!Number.isFinite(v?.price))continue;const d=Math.abs(v.y-y);if(d<dist){dist=d;best=v}}
 if(!best)return null;
 return mode==='strong'||dist<=SNAP_WEAK_PX?best:null;
}

// Floating settings toolbar controls for a drawing type (only what the engine supports).
export function selectionControls(type){
 if(!TOOL_CATALOG[type]||type==='pointer'||type==='eraser')return [];
 const out=['grip','template'];
 out.push('lineColor');
 if(FILL_TOOLS.includes(type))out.push('fillColor');
 if(TEXT_TOOLS.includes(type))out.push('text');
 if(!NO_STROKE_TOOLS.includes(type)){out.push('width','dash')}
 if(EXTEND_RIGHT_TOOLS.includes(type))out.push('extend');
 out.push('delete','more');
 return out;
}
// ••• menu of the floating toolbar (far right, after Hapus). Separators are {sep:true}; submenus carry `sub`.
// Auto Detect is listed for every tool but only enabled for Fibonacci & pattern tools on a time-based chart,
// where it opens a flyout submenu (master switch + visual controls + function toggles, badge highlighted
// while this drawing's master is ON); Balik Arah only for Fibonacci tools. Disabled rows stay tappable
// so the UI can explain why (toast).
export function moreMenu(d,{tf=null,timeBased=true}={}){
 const type=d?.type,vis=normalizeVisibleTimeframes(d?.visibleTimeframes),cur=normalizeTf(tf)||tf||null;
 const auto=canAutoDetect(type);
 return [
  {id:'autoDetect',icon:'✨',label:'Auto Detect',badge:'Smart',badgeOn:d?.autoDetect===true,submenu:auto&&timeBased?'autoDetect':null,enabled:auto&&timeBased,reason:!auto?'Auto Detect tersedia untuk alat Fibonacci, Pattern, Trendline & Channel':!timeBased?'nontime':''},
  {sep:true},
  {id:'flip',icon:'⇅',label:'Balik Arah',enabled:canFlip(type),reason:canFlip(type)?'':'Balik Arah hanya untuk alat Fibonacci'},
  {id:'order',label:'Urutan visual',sub:[{id:'front',label:'Bawa ke depan'},{id:'back',label:'Kirim ke belakang'}]},
  {id:'visibility',label:'Visibilitas interval',sub:[{id:'tfAll',label:'Semua timeframe',checked:vis==='all'},{id:'tfCurrent',label:'Timeframe aktif saja'+(cur?' ('+shortLabel(cur)+')':''),checked:vis!=='all'&&vis.length===1&&vis[0]===cur}]},
  {sep:true},
  {id:'duplicate',label:'Duplikat',hint:'Ctrl + Drag'},
  {id:'copy',label:'Salin',hint:'Ctrl + C'},
  {sep:true},
  {id:'settings',label:'Pengaturan'},
  {id:'lock',label:d?.locked?'Buka kunci':'Kunci'},
  {id:'hide',label:'Sembunyikan'}
 ];
}
// Every actionable id of the ••• menu, in menu order (submenu items included).
export const MORE_ACTIONS=moreMenu({type:'fibo'}).flatMap(x=>x.sep?[]:Array.isArray(x.sub)?x.sub.map(s=>[s.id,s.label]):[[x.id,x.label]]);

// Toolbar position is stored as a 0..1 ratio of the free space, so it survives rotation/resizes.
export function normalizeBarPosition(v){
 if(!v||typeof v!=='object')return null;
 const x=Number(v.x),y=Number(v.y);
 return Number.isFinite(x)&&Number.isFinite(y)?{x:clampN(x,0,1),y:clampN(y,0,1)}:null;
}
export function clampBar(left,top,stage,bar,margin=4){
 const maxL=Math.max(margin,stage.w-bar.w-margin),maxT=Math.max(margin,stage.h-bar.h-margin);
 return {left:clampN(left,margin,maxL),top:clampN(top,margin,maxT)};
}
export function barRatio(pos,stage,bar,margin=4){
 const fw=Math.max(1,stage.w-bar.w-2*margin),fh=Math.max(1,stage.h-bar.h-2*margin);
 return {x:clampN((pos.left-margin)/fw,0,1),y:clampN((pos.top-margin)/fh,0,1)};
}
export function barFromRatio(r,stage,bar,margin=4){
 const fw=Math.max(0,stage.w-bar.w-2*margin),fh=Math.max(0,stage.h-bar.h-2*margin);
 return clampBar(margin+r.x*fw,margin+r.y*fh,stage,bar,margin);
}
// First show: above the drawing if there is room, otherwise below it, centred on it.
export function defaultBarPosition(box,stage,bar,gap=16,margin=4){
 const cx=box?(box.left+box.right)/2:stage.w/2;let top;
 if(!box)top=margin+8;
 else if(box.top-gap-bar.h>=margin)top=box.top-gap-bar.h;
 else if(box.bottom+gap+bar.h<=stage.h-margin)top=box.bottom+gap;
 else top=margin+8;
 return clampBar(cx-bar.w/2,top,stage,bar,margin);
}

const DAYS=['Min','Sen','Sel','Rab','Kam','Jum','Sab'],MONTHS=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
// Axis label in UTC (the chart's time scale is UTC), e.g. "Sab 05 Des '26 03:20".
export function formatAxisTime(seconds,withClock=true){
 if(!Number.isFinite(seconds))return '';
 const d=new Date(seconds*1000);if(!Number.isFinite(d.getTime()))return '';
 const p=n=>String(n).padStart(2,'0');
 const base=DAYS[d.getUTCDay()]+' '+p(d.getUTCDate())+' '+MONTHS[d.getUTCMonth()]+" '"+String(d.getUTCFullYear()).slice(-2);
 return withClock?base+' '+p(d.getUTCHours())+':'+p(d.getUTCMinutes()):base;
}
