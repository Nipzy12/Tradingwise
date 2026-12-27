// Paritas sistem Lightweight Charts di LM Chart Engine (implementasi sendiri).
import test from 'node:test';
import assert from 'node:assert/strict';
import {magnetSnapPrice,kineticStep,scaleModeLabel,formatDateToken,defaultTickLabel,
 normalizeHandleScroll,normalizeHandleScale,priceTransform,tickMarkType} from '../src/lm-chart-engine.js';
import {awayFromRealtime} from '../src/chart-nav.js';

const bar={open:100,high:110,low:90,close:105};
test('magnet snap: normal bebas, magnet ke close, magnetOHLC ke terdekat',()=>{
 assert.equal(magnetSnapPrice(0,bar,97),97);
 assert.equal(magnetSnapPrice(1,bar,97),105);
 assert.equal(magnetSnapPrice(2,bar,108),110);
 assert.equal(magnetSnapPrice(2,bar,92),90);
 assert.equal(magnetSnapPrice(2,bar,101),100);
});
test('kinetic decay menyusut dan berhenti',()=>{
 let v=20;for(let i=0;i<200&&v;i++)v=kineticStep(v);
 assert.equal(v,0);
 assert.ok(kineticStep(10)<10&&kineticStep(10)>9);
 assert.equal(kineticStep(.3),0);
});
test('label persen vs indeks100 dari basis sama',()=>{
 assert.equal(scaleModeLabel(2,110,100),'10.00%');
 assert.equal(scaleModeLabel(3,110,100),'110.00');
 assert.equal(scaleModeLabel(3,90,100),'90.00');
 const t=priceTransform(3,100);
 assert.ok(Math.abs(t.inv(t.fwd(110))-110)<1e-9);
});
test('tick formatter: detik hanya bila secondsVisible, tanggal localization',()=>{
 const t=Date.UTC(2026,11,27,10,15,30)/1000;
 assert.equal(defaultTickLabel(t,3600,false),'10:15');
 assert.equal(defaultTickLabel(t,3600,true),'10:15:30');
 assert.equal(formatDateToken(t,'dd MMM yyyy'),'27 Des 2026');
 assert.equal(formatDateToken(t,"dd MMM 'yy"),"27 Des '26");
 assert.equal(formatDateToken(t,'yyyy-MM-dd'),'2026-12-27');
});
test('tickMarkType batas tahun/bulan/hari/jam/detik',()=>{
 const t=(y,m,d,h=0)=>Date.UTC(y,m,d,h)/1000;
 assert.equal(tickMarkType(t(2027,0,1),t(2026,11,31)),0);
 assert.equal(tickMarkType(t(2026,11,1),t(2026,10,30)),1);
 assert.equal(tickMarkType(t(2026,11,27),t(2026,11,26)),2);
 assert.equal(tickMarkType(t(2026,11,27,10),t(2026,11,27,9)),3);
 assert.equal(tickMarkType(t(2026,11,27,10),t(2026,11,27,9),true),4);
});
test('handleScroll/handleScale boolean dan objek',()=>{
 assert.deepEqual(normalizeHandleScroll(false),
  {mouseWheel:false,pressedMouseMove:false,horzTouchDrag:false,vertTouchDrag:false});
 assert.equal(normalizeHandleScroll({mouseWheel:false}).pressedMouseMove,true);
 assert.equal(normalizeHandleScale({pinch:false}).pinch,false);
 assert.equal(normalizeHandleScale({axisPressedMouseMove:{price:false}}).axisPressedMouseMove.time,true);
 assert.equal(normalizeHandleScale(false).mouseWheel,false);
});
test('awayFromRealtime hanya saat pan jauh dari ujung',()=>{
 assert.equal(awayFromRealtime({from:0,to:100},500,7),true);
 assert.equal(awayFromRealtime({from:400,to:506},500,7),false);
 assert.equal(awayFromRealtime(null,500),false);
});

// Engine DOM stub: shift on new bar, fixRightEdge, invert, scrollToPosition, coordinateToTime.
function fakeCtx(){return new Proxy({measureText:()=>({width:40}),
 createLinearGradient:()=>({addColorStop(){}}),canvas:null},
 {get:(o,k)=>k in o?o[k]:()=>{},set:()=>true})}
test('engine: shiftVisibleRangeOnNewBar, fixRightEdge, invertScale, posisi',async()=>{
 const canvas={style:{},className:'',width:0,height:0,getContext:()=>fakeCtx(),
  addEventListener(){},setPointerCapture(){},remove(){}};
 const host={clientWidth:1000,clientHeight:600,style:{},appendChild(){}};
 globalThis.document={createElement:()=>canvas};
 globalThis.window={devicePixelRatio:1};
 globalThis.getComputedStyle=()=>({position:'relative'});
 globalThis.ResizeObserver=class{observe(){}disconnect(){}};
 globalThis.requestAnimationFrame=fn=>setTimeout(fn,0);
 globalThis.cancelAnimationFrame=clearTimeout;
 const {createChart,CandlestickSeries}=await import('../src/lm-chart-engine.js?parity=1');
 const chart=createChart(host,{timeScale:{rightOffset:7,barSpacing:8}});
 const main=chart.addSeries(CandlestickSeries,{upColor:'#b79cff',downColor:'#6d4fc2'});
 const t0=Date.UTC(2026,11,20)/1000,candles=[];
 for(let i=0;i<300;i++){const c=3600+i;candles.push({time:t0+i*300,open:c,high:c+3,low:c-3,close:c+1})}
 main.setData(candles);chart.scrollToRealTime();chart.initialized=true;
 const before=chart.visibleRange();
 main.update({time:t0+300*300,open:3900,high:3903,low:3897,close:3901});
 const after=chart.visibleRange();
 assert.ok(Math.abs((after.from-before.from)-1)<1e-9,'view bergeser 1 bar mengikuti bar baru');
 // Pan jauh ke masa lalu: bar baru tidak menggeser view.
 chart.setVisibleRange({from:0,to:100});
 main.update({time:t0+301*300,open:3901,high:3904,low:3898,close:3902});
 assert.equal(chart.visibleRange().from,0);
 // fixRightEdge menahan scroll melewati ujung+rightOffset.
 chart.ts.applyOptions({fixRightEdge:true});
 chart.setVisibleRange({from:10000,to:10100});chart.clampFrom();
 assert.ok(chart.visibleRange().to<=301+7+1e-9);
 chart.ts.applyOptions({fixRightEdge:false});
 // scrollToPosition: bar terakhir tepat position bar dari tepi kanan.
 chart.scrollToPosition(7);
 assert.ok(Math.abs(chart.visibleRange().to-(301+7))<1e-6);
 // coordinateToTime bolak-balik dengan timeToCoordinate.
 const x=chart.ts.timeToCoordinate(t0+150*300);
 assert.ok(Math.abs(chart.ts.coordinateToTime(x)-(t0+150*300))<1);
 // invertScale: harga tinggi di bawah, roundtrip tetap.
 const rect=chart.paneRect(0);
 chart.priceScale('right').applyOptions({invertScale:true});
 const yHi=chart.priceToY(main,3850,rect),yLo=chart.priceToY(main,3650,rect);
 assert.ok(yHi>yLo,'invert: harga tinggi lebih ke bawah');
 assert.ok(Math.abs(chart.yToPrice(main,yHi,rect)-3850)<1e-6);
 chart.priceScale('right').applyOptions({invertScale:false});
 // Crosshair magnet menempel close.
 chart.applyOptions({crosshair:{mode:1}});
 chart.updateCrosshair({offsetX:chart.logicalToX(200),offsetY:10},false);
 assert.equal(chart.crosshair.price,candles[200].close);
 chart.applyOptions({crosshair:{mode:2}});
 chart.updateCrosshair({offsetX:chart.logicalToX(200),
  offsetY:rect.top+chart.priceToY(main,candles[200].high-0.1,rect)},false);
 assert.equal(chart.crosshair.price,candles[200].high);
});
