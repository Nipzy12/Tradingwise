import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {drawingStoreKey,migrateDrawingStore,normalizeVisibleTimeframes,visibleOnTimeframe,resolveCoordinateX,resolveLogical,logicalToX,normalizeDrawing,shiftDrawing,MAX_DRAWINGS} from '../src/drawing-model.js';

const bars=(start,step,n)=>Array.from({length:n},(_,i)=>({time:start+i*step,open:100,high:101,low:99,close:100}));
// Fake time scale like Lightweight Charts v5: whole logical indexes only (fractional -> 0), 10px per bar, bar 0 at x=100.
const scaleFor=candles=>({
 logicalToCoordinate:i=>Number.isInteger(i)?100+i*10:0,
 timeToCoordinate:t=>{const i=candles.findIndex(c=>c.time===t);return i<0?null:100+i*10}
});
const T0=1_800_000_000-1_800_000_000%3600; // aligned to the hour

test('drawings are stored per symbol only',()=>{
 assert.equal(drawingStoreKey('BINANCE:BTCUSDT'),'BINANCE:BTCUSDT');
 const src=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
 assert.match(src,/function drawingKey\(\)\{return drawingStoreKey\(state\.symbol\)\}/);
 assert.doesNotMatch(src,/state\.drawings\[`?\$\{?state\.symbol\}?:\$\{state\.tf\}/);
 assert.doesNotMatch(src,/chartKey\(\)/,'no drawing access through the old symbol:timeframe key');
 assert.match(src,/migrateDrawingStore\(/);
});

test('migration merges old symbol:timeframe buckets losslessly',()=>{
 const a={id:'a',type:'trend',a:{time:T0,price:1},b:{time:T0+300,price:2}};
 const b={id:'b',type:'horizontal',a:{time:T0,price:5},b:{time:T0,price:5}};
 const a2={...a,b:{time:T0+900,price:3}}; // same id, different content
 const ct={id:'c',type:'trend',a:{time:T0,price:1},b:{time:T0+60,price:2}};
 const {store,migrated,moved}=migrateDrawingStore({
  'BINANCE:BTCUSDT:1h':[a2],'BINANCE:BTCUSDT:5m':[a,b],'BINANCE:BTCUSDT:15m':[a,b], // duplicates across TFs
  'BINANCE:BTCUSDT':[],'CTRADER:123:456':[ct],'CTRADER:123:456:4h':[{...ct,id:'d'}],'BINANCE:ETHUSDT:1d':[]});
 assert.equal(migrated,true);
 assert.deepEqual(Object.keys(store).sort(),['BINANCE:BTCUSDT','CTRADER:123:456']);
 const btc=store['BINANCE:BTCUSDT'];
 assert.deepEqual(btc.map(d=>d.id),['a','b','a-2'],'5m first (lower TF), duplicate 15m copies dropped, conflicting 1h copy kept under a new id');
 assert.deepEqual(btc[2].b,{time:T0+900,price:3});
 assert.deepEqual(store['CTRADER:123:456'].map(d=>d.id),['c','d'],'cTrader ids with numeric parts are not mistaken for timeframes');
 assert.equal(moved,4);
 // idempotent
 const again=migrateDrawingStore(store);assert.equal(again.migrated,false);assert.deepEqual(again.store,store);
 assert.deepEqual(migrateDrawingStore(null).store,{});
 assert.ok(MAX_DRAWINGS>=1000);
});

test('visibleTimeframes defaults to all and filters per timeframe',()=>{
 assert.equal(normalizeVisibleTimeframes(undefined),'all');
 assert.equal(normalizeVisibleTimeframes('x'),'all');
 assert.equal(normalizeVisibleTimeframes([]),'all');
 assert.deepEqual(normalizeVisibleTimeframes(['1h','bogus','1h','4h']),['1h','4h']);
 const d=normalizeDrawing({id:'z',type:'trend',a:{time:T0,price:1},b:{time:T0+3600,price:2}},bars(T0,3600,5));
 assert.equal(d.visibleTimeframes,'all');assert.equal(visibleOnTimeframe(d,'5m'),true);
 const only=normalizeDrawing({...d,visibleTimeframes:['1h']},bars(T0,3600,5));
 assert.equal(visibleOnTimeframe(only,'1h'),true);assert.equal(visibleOnTimeframe(only,'5m'),false);
});

test('anchors keep their exact UTC time; time-only anchors are accepted',()=>{
 const m15=bars(T0,900,8);
 const d=normalizeDrawing({id:'t',type:'trend',a:{time:T0+300,price:10},b:{time:T0+2*900+600,price:20}},m15);
 assert.equal(d.a.time,T0+300);assert.ok(Math.abs(d.a.logical-1/3)<1e-9);
 assert.equal(d.b.time,T0+2*900+600);
 // moving only the price on a higher timeframe must not rewrite the precise times
 const moved=shiftDrawing(d,m15,0,5);assert.equal(moved.a.time,T0+300);assert.equal(moved.b.time,T0+2*900+600);assert.equal(moved.a.price,15);
});

test('resolveCoordinateX: exact bar, inside a bar, future, before first bar, empty',()=>{
 const m15=bars(T0,900,10),s=scaleFor(m15);
 assert.equal(resolveCoordinateX(T0+900,m15,s),110,'exact bar uses timeToCoordinate');
 // 10:05 on M15 -> 1/3 of the way from the 10:00 bar to the 10:15 bar
 assert.ok(Math.abs(resolveCoordinateX(T0+300,m15,s)-(100+10/3))<1e-9);
 assert.ok(Math.abs(resolveLogical(T0+300,m15)-1/3)<1e-9);
 // future: last bar index 9 at x=190, 1.5 bars later
 assert.ok(Math.abs(resolveCoordinateX(T0+9*900+1350,m15,s)-205)<1e-9);
 // before the first loaded bar: negative logical extrapolated with bar spacing
 assert.ok(Math.abs(resolveCoordinateX(T0-2*900-450,m15,s)-75)<1e-9);
 assert.equal(resolveCoordinateX(T0,[],s),null);
 assert.equal(resolveCoordinateX(NaN,m15,s),null);
 assert.equal(logicalToX(2.5,s),125,'fractional logical interpolates between whole indexes');
 assert.equal(logicalToX(3,s),130);
});

test('same 5m drawing lands inside the matching bar on 15m, 1h and 4h',()=>{
 const t=T0+3600*5+5*60; // 05:05
 for(const step of [300,900,3600,14400]){
  const cs=bars(T0,step,200),s=scaleFor(cs),x=resolveCoordinateX(t,cs,s);
  const bar=Math.floor((t-T0)/step),x0=100+bar*10;
  assert.ok(x>=x0&&x<x0+10,`step ${step}: x ${x} inside bar ${bar}`);
 }
});

test('drawing layer re-renders after data, range and size changes',()=>{
 const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8'),chart=readFileSync(new URL('../src/chart.js',import.meta.url),'utf8'),layer=readFileSync(new URL('../src/drawings.js',import.meta.url),'utf8');
 assert.match(chart,/subscribeSizeChange\(\(\)=>this\.onSize\?\.\(\)\)/);
 assert.match(chart,/subscribeVisibleLogicalRangeChange/);
 assert.match(app,/chart\.engine\.onSize=\(\)=>\{drawingLayer\.renderSoon\(\)/);
 assert.match(app,/chart\.engine\.onVisible=range=>\{drawingLayer\.render\(\)/);
 assert.match(layer,/this\.changed\(\);this\.renderSoon\(\)\}/,'load() renders now and once more after the chart applied the new data');
 assert.match(layer,/visibleOnTimeframe\(d,this\.getTimeframe\?\.\(\)\)/);
});
