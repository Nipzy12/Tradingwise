import test from 'node:test';
import assert from 'node:assert/strict';
import {niceTicks,priceTransform,formatAxisValue,defaultTickLabel} from '../src/lm-chart-engine.js';

test('niceTicks langkah rapi mencakup rentang',()=>{
 const t=niceTicks(3630.4,3655.9,6);
 assert.ok(t.length>=4&&t.length<=9);
 assert.ok(t[0]>=3630.4&&t.at(-1)<=3655.9);
 const steps=t.slice(1).map((v,i)=>v-t[i]);
 assert.ok(steps.every(s=>Math.abs(s-steps[0])<1e-9));
 assert.deepEqual(niceTicks(5,5),[5]);
});
test('priceTransform normal/log/persen bolak-balik',()=>{
 for(const [mode,base] of [[0,1],[1,1],[2,3600]]){
  const t=priceTransform(mode,base);
  for(const v of [0.5,42,3636.884])assert.ok(Math.abs(t.inv(t.fwd(v))-v)<1e-6,mode+' '+v);
 }
 assert.ok(Math.abs(priceTransform(2,3600).fwd(3636)-1)<1e-9);
});
test('formatAxisValue presisi, custom, volume',()=>{
 assert.equal(formatAxisValue(3636.884,{type:'price',precision:2}),'3,636.88');
 assert.equal(formatAxisValue(1.07041,{type:'price',precision:5}),'1.07041');
 assert.equal(formatAxisValue(1234567,{type:'volume'}),'1.23M');
 assert.equal(formatAxisValue(5,{type:'custom',formatter:v=>'X'+v}),'X5');
 assert.equal(formatAxisValue(NaN),'');
});
test('defaultTickLabel jam, tanggal, bulan, tahun',()=>{
 const t=Date.UTC(2026,11,27,10,15,30)/1000;
 assert.equal(defaultTickLabel(t,3600,false),'10:15');
 assert.equal(defaultTickLabel(t,3600,true),'10:15:30');
 assert.equal(defaultTickLabel(t,86400*10,false),'27 Dec');
 assert.equal(defaultTickLabel(t,86400*200,false),"Dec '26");
 assert.equal(defaultTickLabel(t,86400*900,false),'2026');
});

// --- Engine dengan DOM stub: konversi koordinat + visible range ---
function fakeCtx(){return new Proxy({measureText:()=>({width:40}),
 createLinearGradient:()=>({addColorStop(){}}),canvas:null},
 {get:(o,k)=>k in o?o[k]:()=>{},set:()=>true})}
function fakeHost(w=1000,h=600){
 const canvas={style:{},className:'',width:0,height:0,getContext:()=>fakeCtx(),
  addEventListener(){},setPointerCapture(){},remove(){}};
 return {clientWidth:w,clientHeight:h,style:{},appendChild(){},_canvas:canvas};
}
test('engine: koordinat logis/harga bolak-balik, range, update tick',async()=>{
 const host=fakeHost();
 globalThis.document={createElement:()=>host._canvas};
 globalThis.window={devicePixelRatio:1};
 globalThis.getComputedStyle=()=>({position:'relative'});
 globalThis.ResizeObserver=class{observe(){}disconnect(){}};
 globalThis.requestAnimationFrame=fn=>setTimeout(fn,0);
 globalThis.cancelAnimationFrame=clearTimeout;
 const {createChart,CandlestickSeries,LineSeries}=await import('../src/lm-chart-engine.js?stub=1');
 const chart=createChart(host,{});
 const main=chart.addSeries(CandlestickSeries,{upColor:'#b79cff',downColor:'#6d4fc2',
  priceFormat:{type:'price',precision:2}});
 const t0=Date.UTC(2026,11,20)/1000,candles=[];
 for(let i=0;i<500;i++){const c=3600+Math.sin(i/9)*20+i*.05;
  candles.push({time:t0+i*300,open:c,high:c+3,low:c-3,close:c+1})}
 main.setData(candles);
 chart.timeScale().setVisibleLogicalRange({from:400,to:500});
 const r=chart.timeScale().getVisibleLogicalRange();
 assert.ok(Math.abs(r.from-400)<2&&Math.abs(r.to-500)<2,JSON.stringify(r));
 // x <-> logical
 for(const i of [400,450.5,499]){
  const x=chart.timeScale().logicalToCoordinate(i);
  assert.ok(Math.abs(chart.timeScale().coordinateToLogical(x)-i)<1e-9)}
 // time -> x persis di bar
 assert.equal(chart.timeScale().timeToCoordinate(candles[450].time),
  chart.timeScale().logicalToCoordinate(450));
 chart.draw();
 // price <-> y (pane-local, pane utama top=0)
 for(const p of [3590,3620.5,3650]){
  const y=main.priceToCoordinate(p);
  assert.ok(Math.abs(main.coordinateToPrice(y)-p)<.05,p+' y='+y)}
 // urutan harga: lebih tinggi = y lebih kecil
 assert.ok(main.priceToCoordinate(3650)<main.priceToCoordinate(3590));
 // live tick update mengganti bar terakhir, bukan menambah
 main.update({...candles.at(-1),close:3700});
 assert.equal(main.data().length,500);
 assert.equal(main.data().at(-1).close,3700);
 main.update({time:t0+500*300,open:3700,high:3705,low:3695,close:3702});
 assert.equal(main.data().length,501);
 // pane osilator + seri garis
 const osc=chart.addSeries(LineSeries,{color:'#7c5cff'},1);
 osc.setData(candles.map((c,i)=>({time:c.time,value:50+Math.sin(i/5)*20})));
 assert.equal(chart.panes().length,2);
 assert.ok(chart.panes()[0].getHeight()>chart.panes()[1].getHeight());
 chart.draw();
 // price line + marker + primitive tidak meledak
 main.createPriceLine({price:3650,color:'#f23645',title:'SL'});
 chart.draw();chart.remove();
});
