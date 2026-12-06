import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TOOL_CATALOG,TOOL_IDS,anchor} from '../src/drawing-model.js';
import {DrawingLayer} from '../src/drawings.js';
import {normalizeUiPreferences} from '../src/ui-preferences.js';
import {placementPlan,placementStatus,moveCursor,isTap,snapToBar,selectionControls,MORE_ACTIONS,clampBar,barRatio,barFromRatio,defaultBarPosition,normalizeBarPosition,formatAxisTime,SNAP_WEAK_PX,TAP_SLOP} from '../src/mobile-drawing-model.js';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const candles=Array.from({length:12},(_,i)=>({time:1700000000+i*60,open:100+i,high:104+i,low:98+i,close:103+i,volume:500+i}));
const p=(i,price)=>anchor(candles,i,price);

test('every tool gets a placement plan: two steps per anchor, freehand and open paths handled separately',()=>{
 for(const id of TOOL_IDS){
  const plan=placementPlan(id);
  if(id==='brush'||id==='highlighter'){assert.equal(plan.mode,'freehand',id);continue}
  if(id==='path'||id==='polyline'){assert.equal(plan.mode,'cursor');assert.equal(plan.variable,true);assert.equal(plan.steps,null);continue}
  assert.equal(plan.mode,'cursor',id);assert.equal(plan.points,TOOL_CATALOG[id].points,id);assert.equal(plan.steps,TOOL_CATALOG[id].points*2,id);
 }
 assert.equal(placementPlan('pointer').mode,'none');assert.equal(placementPlan('eraser').mode,'eraser');assert.equal(placementPlan('nope').mode,'none');
 assert.equal(placementPlan('trend').steps,4);assert.equal(placementPlan('horizontal').steps,2);assert.equal(placementPlan('channel').steps,6);assert.equal(placementPlan('xabcd').steps,10);assert.equal(placementPlan('headShoulders').steps,14);
});

test('banner follows the step counter and instructions for 1-, 2- and 3-point tools',()=>{
 const seq=[[0,false],[0,true],[1,false],[1,true]].map(([n,m])=>placementStatus('trend',n,m));
 assert.deepEqual(seq.map(s=>s.pill),['1 dari 4','2 dari 4','3 dari 4','4 dari 4']);
 assert.deepEqual(seq.map(s=>s.text),['Geser untuk memindahkan kursor','Ketuk untuk mengatur titik permulaan','Geser untuk memindahkan kursor','Ketuk untuk menyelesaikan']);
 assert.equal(placementStatus('horizontal',0,true).pill,'2 dari 2');assert.equal(placementStatus('horizontal',0,true).text,'Ketuk untuk menyelesaikan');
 assert.equal(placementStatus('channel',1,true).text,'Ketuk untuk mengatur titik ke-2');assert.equal(placementStatus('channel',2,true).pill,'6 dari 6');
 const path=placementStatus('path',2,false);assert.equal(path.canFinish,true);assert.equal(path.pill,'Titik 3');assert.equal(placementStatus('path',1,true).canFinish,false);
 assert.equal(placementStatus('eraser').text,'Ketuk objek untuk menghapus');assert.equal(placementStatus('brush').pill,'1 dari 1');assert.equal(placementStatus('pointer'),null);
});

test('cursor moves by the finger delta (never jumps under the finger) and stays inside the plot',()=>{
 const b={right:320,bottom:600};
 assert.deepEqual(moveCursor({x:160,y:300},{x:200,y:450},{x:120,y:560},b),{x:80,y:410});
 assert.deepEqual(moveCursor({x:10,y:10},{x:0,y:0},{x:-100,y:-100},b),{x:0,y:0});
 assert.deepEqual(moveCursor({x:300,y:590},{x:0,y:0},{x:100,y:100},b),{x:320,y:600});
 assert.equal(isTap({x:0,y:0},{x:TAP_SLOP,y:0},100),true);assert.equal(isTap({x:0,y:0},{x:TAP_SLOP+1,y:0},100),false);assert.equal(isTap({x:0,y:0},{x:0,y:0},2000),false);
});

test('magnet snaps the cursor to the nearest OHLC value (weak within threshold, strong always, off never)',()=>{
 const v=[{price:110,y:100},{price:105,y:150},{price:100,y:200}];
 assert.equal(snapToBar(140,v,'weak').price,105);assert.equal(snapToBar(150-SNAP_WEAK_PX-1,v,'weak'),null);
 assert.equal(snapToBar(10,v,'strong').price,110);assert.equal(snapToBar(150,v,'off'),null);assert.equal(snapToBar(150,[{price:NaN,y:1}],'strong'),null);
});

test('floating toolbar controls match what each drawing supports',()=>{
 const trend=selectionControls('trend');
 assert.deepEqual(trend,['grip','template','lineColor','width','dash','delete','more']);
 const rect=selectionControls('rectangle');for(const k of ['fillColor','text','extend'])assert.ok(rect.includes(k),k);
 assert.ok(selectionControls('fibo').includes('extend'));assert.ok(!selectionControls('fibo').includes('fillColor'));
 const text=selectionControls('text');assert.ok(text.includes('text'));assert.ok(!text.includes('width'));assert.ok(!text.includes('dash'));
 for(const id of TOOL_IDS){const c=selectionControls(id);assert.equal(c[0],'grip',id);assert.ok(c.includes('delete')&&c.at(-1)==='more',id)}
 assert.deepEqual(selectionControls('pointer'),[]);
 assert.deepEqual(MORE_ACTIONS.map(x=>x[0]),['autoDetect','flip','front','back','tfAll','tfCurrent','duplicate','copy','settings','lock','hide']);
 for(const id of TOOL_IDS){const c=selectionControls(id);assert.equal(c.indexOf('more'),c.indexOf('delete')+1,id+': ••• right after Hapus')}
});

test('floating toolbar drag is clamped to the chart area and the saved position round-trips',()=>{
 const stage={w:393,h:661},bar={w:268,h:48};
 assert.deepEqual(clampBar(-50,-50,stage,bar),{left:4,top:4});assert.deepEqual(clampBar(999,999,stage,bar),{left:121,top:609});
 const pos={left:60,top:300},r=barRatio(pos,stage,bar),back=barFromRatio(r,stage,bar);
 assert.ok(Math.abs(back.left-60)<1e-9&&Math.abs(back.top-300)<1e-9);
 // a narrower bar on a later drawing still lands inside the stage
 const other=barFromRatio({x:1,y:1},stage,{w:385,h:48});assert.ok(other.left+385<=stage.w-4+1e-9&&other.top+48<=stage.h-4+1e-9);
 assert.deepEqual(defaultBarPosition({left:80,right:210,top:320,bottom:460},stage,bar),{left:11,top:256});
 assert.equal(defaultBarPosition({left:80,right:210,top:30,bottom:100},stage,bar).top,116);
 assert.equal(normalizeBarPosition({x:2,y:-1}).x,1);assert.equal(normalizeBarPosition({x:'a'}),null);
 const prefs=normalizeUiPreferences({mobileDrawBar:{x:.25,y:.9}});assert.deepEqual(prefs.mobileDrawBar,{x:.25,y:.9});
 assert.equal(normalizeUiPreferences({}).mobileDrawBar,null);assert.equal(normalizeUiPreferences({mobileDrawBar:{x:NaN,y:1}}).mobileDrawBar,null);
 assert.deepEqual(normalizeUiPreferences({mobileDrawBar:{x:5,y:-3}}).mobileDrawBar,{x:1,y:0});
});

test('axis time label is Indonesian UTC',()=>{
 assert.equal(formatAxisTime(Date.UTC(2026,11,5,3,20)/1000),"Sab 05 Des '26 03:20");
 assert.equal(formatAxisTime(Date.UTC(2026,11,7,7,5)/1000,false),"Sen 07 Des '26");
 assert.equal(formatAxisTime(NaN),'');
});

function layer(){
 const l=Object.create(DrawingLayer.prototype);
 Object.assign(l,{chart:{candles},drawings:[],undoStack:[],redoStack:[],selected:null,templates:{},ready:true,tool:'trend',keepDrawing:false,preview:null,gesture:null,pending:null,render(){},syncControls(){},changed(){},capture(){},release(){},onToast(){},fromEvent(e){return e.point},setTool(t){this.tool=t;this.selected=null},select(id){this.selected=id}});
 return l;
}
test('cursor placement commits through the layer, selects the new drawing and returns to pointer',()=>{
 const l=layer();
 const id=l.commitPlacement([p(2,100),p(6,110)]);
 assert.ok(id);assert.equal(l.drawings.length,1);assert.equal(l.drawings[0].type,'trend');assert.equal(l.drawings[0].b.price,110);
 assert.equal(l.tool,'pointer');assert.equal(l.selected,id);assert.equal(l.preview,null);
 const k=layer();k.keepDrawing=true;k.tool='horizontal';k.commitPlacement([p(3,105)]);assert.equal(k.tool,'horizontal');assert.equal(k.drawings[0].a.price,105);
 assert.equal(layer().commitPlacement([]),null);
 const q=layer();q.tool='pointer';assert.equal(q.commitPlacement([p(1,1)]),null);
});
test('interceptor consumes events during mobile placement, desktop path untouched when it declines',()=>{
 const src=read('src/drawings.js');
 assert.match(src,/if\(this\.interceptor\?\.\(e,method\)\)return;this\[method\]\(e\)/);
 const l=layer(),ev=(i,price)=>({button:0,clientX:i*40,clientY:price,point:p(i,price),pointerType:'touch',target:{closest:()=>null},preventDefault(){},stopPropagation(){}});
 l.interceptor=()=>false;l.keepDrawing=true;
 // declined: normal two-tap placement still works
 let e=ev(2,100);if(!l.interceptor(e,'down'))l.down(e);if(!l.interceptor(e,'up'))l.up(e);e=ev(5,110);l.down(e);l.up(e);assert.equal(l.drawings.length,1);
});
test('reorder moves a drawing to front/back with undo; touch handles are larger only when touchUi is on',()=>{
 const l=layer();l.tool='pointer';const a=l.add({type:'trend',a:p(1,100),b:p(3,110)}),b=l.add({type:'trend',a:p(2,100),b:p(4,110)});
 assert.equal(l.reorder(a,'front'),true);assert.deepEqual(l.drawings.map(d=>d.id),[b,a]);assert.equal(l.reorder(a,'front'),false);
 assert.equal(l.reorder(a,'back'),true);assert.deepEqual(l.drawings.map(d=>d.id),[a,b]);l.undo();assert.deepEqual(l.drawings.map(d=>d.id),[b,a]);
 const saved=globalThis.document;globalThis.document={getElementById:()=>null};
 try{
  for(const touch of [false,true]){
   const r=layer();r.tool='pointer';r.touchUi=touch;const id=r.add({type:'trend',a:p(1,100),b:p(3,110)});r.selected=id;r.hidden=false;
   r.bounds=()=>({w:600,h:400,right:540,bottom:360});r.svg={innerHTML:'',setAttribute(){}};r.chart={candles,logicalToCoordinate:i=>20+i*35,priceToCoordinate:y=>350-y*2,formatPrice:String};
   let rendered=0;r.onRender=()=>rendered++;DrawingLayer.prototype.render.call(r);
   assert.equal(rendered,1);
   assert.equal((r.svg.innerHTML.match(/r="11"/g)||[]).length,touch?2:0);assert.equal((r.svg.innerHTML.match(/r="5" fill="#11141b"/g)||[]).length,touch?0:2);
  }
 }finally{if(saved===undefined)delete globalThis.document;else globalThis.document=saved}
});
test('live preview renders finite geometry for every cursor tool with partial anchors',()=>{
 const saved=globalThis.document;globalThis.document={getElementById:()=>null};
 try{
  for(const type of TOOL_IDS){
   const plan=placementPlan(type);if(plan.mode!=='cursor')continue;
   for(let placed=plan.points>1?1:0;placed<Math.max(1,plan.points);placed++){
    const l=layer();l.tool=type;const pts=Array.from({length:placed},(_,i)=>p(i+1,100+i*3));pts.push(p(placed+2,104+placed));
    l.preview=l.make(type,plan.variable?pts:pts.slice(0,plan.points));l.hidden=false;
    l.bounds=()=>({w:600,h:400,right:540,bottom:360});l.svg={innerHTML:'',setAttribute(){}};l.chart={candles,logicalToCoordinate:i=>20+i*35,priceToCoordinate:y=>350-y*2,formatPrice:String};
    assert.doesNotThrow(()=>DrawingLayer.prototype.render.call(l),type+' '+placed);
    assert.doesNotMatch(l.svg.innerHTML,/NaN|Infinity/,type+' preview finite');
   }
  }
 }finally{if(saved===undefined)delete globalThis.document;else globalThis.document=saved}
});
test('mobile drawing UI is wired, mobile-only and does not change desktop drawing',()=>{
 const html=read('index.html'),css=read('src/mobile-draw.css'),app=read('src/app.js'),ctl=read('src/mobile-drawing.js');
 for(const id of ['mobileDrawCursor','mobileDrawBanner','mobileDrawStep','mobileDrawText','mobileDrawCancel','mobileDrawFinish','mobileDrawBar','mobileDrawPop','mobileDrawModeBar'])assert.match(html,new RegExp('id="'+id+'"'),id);
 for(const k of ['tool','magnet','lock','hide','objects','focus'])assert.match(html,new RegExp('data-draw-mode="'+k+'"'),k);
 for(const s of ['i-grip','i-template','i-fill','i-extend','i-eye-off','i-lock-draw'])assert.match(html,new RegExp('<symbol id="'+s+'"'),s);
 assert.match(html,/href="\.\/src\/mobile-draw\.css"/);
 // only one rule outside the mobile media query: the drawing-mode bar is hidden everywhere by default
 const outside=css.split('@media (max-width:760px){')[0].replace(/\/\*[\s\S]*?\*\//g,'').trim();assert.equal(outside,'.mobile-draw-mode{display:none}');
 assert.match(css,/#drawingHint,#drawingQuickBar\{display:none!important\}/);
 assert.match(app,/mountMobileDrawing\(\{layer:drawingLayer,chart,ui,isMobile:isMobileLayout/);
 assert.match(ctl,/if\(!st\.active\|\|!mobile\(\)\)return false/);
 assert.doesNotMatch(ctl+css,/tradingview/i);
});
test('desktop shares the floating settings toolbar, axis highlights and hover crosshair',()=>{
 const css=read('src/mobile-draw.css'),ctl=read('src/mobile-drawing.js'),prefs=read('src/ui-preferences.js');
 const shared=css.split('/* Shared by desktop')[1]||'';
 assert.match(shared,/\.mobile-draw-bar\{position:absolute/);assert.match(shared,/#mobileDrawCursor\{/);
 assert.match(shared,/@media \(min-width:761px\)\{\s*#drawingQuickBar\{display:none!important\}/);
 assert.match(ctl,/const d=!st\.active&&!layer\.hidden\?selected\(\):null/);
 assert.match(ctl,/mobile\(\)\?'mobileDrawBar':'desktopDrawBar'/);
 assert.match(prefs,/desktopDrawBar:normalizeBarRatio\(raw\.desktopDrawBar\)/);
 // cursor-offset placement and Android back handling remain mobile-only
 assert.match(ctl,/if\(!st\.active\|\|!mobile\(\)\)return false/);
});
