import test from 'node:test';
import assert from 'node:assert/strict';
import {anchor,normalizeDrawing,fibPrices,fibLevels,fibConfig,fibLevelLabel,fibActiveLevels,normalizeFib,FIB_SLOTS,FIB_TYPES,DEFAULT_FIB} from '../src/drawing-model.js';
import {FIB_SETTINGS_TYPES,fibSections,editedPrice,editedTime,localDateTimeInput,parseLocalDateTime,extendMode,extendStyle,factoryModel,modelFromDrawing,corakHtml,coordHtml,openFibSettings} from '../src/fib-settings.js';
import {inputPrice} from '../src/price-format.js';
const candles=Array.from({length:12},(_,i)=>({time:1700000000+i*60,open:100+i,high:104+i,low:98+i,close:103+i,volume:500+i}));
const p=(i,price)=>anchor(candles,i,price);
const fibo=(extra={})=>normalizeDrawing({type:'fibo',a:p(1,100),b:p(5,200),...extra},candles);
const close=(x,y,eps=1e-9)=>assert.ok(Math.abs(x-y)<eps,x+' ≈ '+y);

test('old drawings without d.fib keep byte-identical storage and the same level prices',()=>{
 const old=fibo({levels:[0,.5,1]});
 assert.equal('fib' in old,false,'no fib object added to untouched drawings');
 assert.deepEqual(fibPrices(old),[{level:0,price:100},{level:.5,price:150},{level:1,price:200}]);
 const def=fibo();assert.deepEqual(fibPrices(def).map(x=>x.level),DEFAULT_FIB);
 // Same prices after the modal stores d.fib built from the old levels.
 const withFib=normalizeDrawing({...def,fib:{}},candles);
 assert.deepEqual(fibPrices(withFib),fibPrices(def));assert.deepEqual(withFib.levels,def.levels);
 // Default look: one colour = style.color, labels value + price, font 11.
 const cfg=fibConfig(def);assert.equal(cfg.oneColor,true);assert.equal(cfg.showPrice,true);assert.equal(cfg.labelMode,'value');assert.equal(cfg.fontSize,11);assert.equal(cfg.background,false);assert.equal(cfg.trend.show,true);
 assert.ok(fibActiveLevels(def).every(l=>l.color===def.style.color));
});

test('15 default slots, tool default set enabled, extra legacy level 0.705 preserved',()=>{
 assert.deepEqual([...FIB_SLOTS],[0,.236,.382,.5,.618,.786,1,1.618,2.618,3.618,4.236,1.272,1.414,2,3]);
 const rows=fibConfig(fibo()).levels;
 assert.equal(rows.length,16);assert.deepEqual(rows.slice(0,15).map(r=>r.value),[...FIB_SLOTS]);
 assert.deepEqual(rows.filter(r=>r.enabled).map(r=>r.value).sort((a,b)=>a-b),DEFAULT_FIB);
 assert.deepEqual(rows[15],{value:.705,color:rows[15].color,enabled:true});
 const ext=fibConfig(normalizeDrawing({type:'fibExtension',a:p(1,100),b:p(4,120),c:p(6,110)},candles)).levels.filter(r=>r.enabled).map(r=>r.value).sort((a,b)=>a-b);
 assert.deepEqual(ext,[0,.618,1,1.272,1.618,2,2.618]);
 // Unchecking a level removes it from the prices and from d.levels; colour per level when one colour is off.
 const d=fibo(),f=fibConfig(d);f.levels.find(r=>r.value===.5).enabled=false;f.oneColor=false;
 const n=normalizeDrawing({...d,fib:f},candles);assert.equal(fibPrices(n).some(x=>x.level===.5),false);assert.equal(n.levels.includes(.5),false);
 assert.equal(fibLevels(n).find(x=>x.level===.618).color,f.levels.find(r=>r.value===.618).color);
 // Unchecking everything shows no levels (not the defaults).
 const none=normalizeDrawing({...d,fib:{...f,levels:f.levels.map(r=>({...r,enabled:false}))}},candles);assert.deepEqual(fibPrices(none),[]);
});

test('reverse, log scale and extension levels',()=>{
 const r=fibo({levels:[0,.5,1],reverse:true});assert.deepEqual(fibPrices(r).map(x=>x.price),[200,150,100]);
 const log=normalizeDrawing({...fibo({levels:[0,.5,1]}),fib:{log:true}},candles);
 const lp=fibPrices(log).map(x=>x.price);close(lp[0],100);close(lp[1],Math.sqrt(100*200));close(lp[2],200);
 const logRev=normalizeDrawing({...log,reverse:true},candles);const lr=fibPrices(logRev).map(x=>x.price);close(lr[0],200);close(lr[1],Math.sqrt(100*200));close(lr[2],100);
 const ext=normalizeDrawing({type:'fibExtension',a:p(1,100),b:p(4,200),c:p(6,150),levels:[0,1,1.618],fib:{log:true}},candles);
 const ep=fibPrices(ext).map(x=>x.price);close(ep[0],150);close(ep[1],300);close(ep[2],150*Math.pow(2,1.618));
 // Non-positive prices: log falls back to linear.
 const neg=normalizeDrawing({type:'fibo',a:p(1,-10),b:p(5,10),levels:[0,.5,1],fib:{log:true}},candles);assert.deepEqual(fibPrices(neg).map(x=>x.price),[-10,0,10]);
});

test('label formatting: value vs percent, never long decimals',()=>{
 assert.equal(fibLevelLabel(.618,'value'),'0.618');assert.equal(fibLevelLabel(.618,'percent'),'61.8%');
 assert.equal(fibLevelLabel(0,'percent'),'0%');assert.equal(fibLevelLabel(1.618,'percent'),'161.8%');assert.equal(fibLevelLabel(.236,'percent'),'23.6%');
 assert.equal(fibLevelLabel(1,'value'),'1');assert.equal(fibLevelLabel(.1234567891,'value'),'0.1235');assert.equal(fibLevelLabel(1/3,'percent'),'33.33%');
});

test('extend modes map onto style.extend / extendLeft',()=>{
 for(const m of ['none','right','left','both'])assert.equal(extendMode(extendStyle(m)),m);
 assert.deepEqual(extendStyle('both'),{extend:true,extendLeft:true});assert.equal(extendMode({extend:false,extendLeft:true}),'left');
});

test('normalizeFib clamps, validates and keeps unknown-safe values',()=>{
 const f=normalizeFib({levels:[{value:'x'},{value:.5,color:'red',enabled:false},{value:500}],fontSize:99,bgOpacity:7,labelMode:'weird',labelH:'center',levelLine:{width:9,dash:'dotted'},trend:{color:'#112233',show:false},textPos:'bottom-right'},'fibo');
 assert.deepEqual(f.levels.map(r=>[r.value,r.enabled]),[[.5,false]]);assert.match(f.levels[0].color,/^#[0-9a-f]{6}$/i);
 assert.equal(f.fontSize,20);assert.equal(f.bgOpacity,1);assert.equal(f.labelMode,'value');assert.equal(f.labelH,'center');assert.equal(f.levelLine.width,null);assert.equal(f.levelLine.dash,'dotted');
 assert.deepEqual(f.trend,{show:false,color:'#112233',dash:null});assert.equal(f.textPos,'bottom-right');
 // Persisted through normalizeDrawing (round trip = workspace export / import / reload).
 const d=normalizeDrawing({...fibo(),fib:{background:true,labelMode:'percent'}},candles);const again=normalizeDrawing(JSON.parse(JSON.stringify(d)),candles);
 assert.deepEqual(again.fib,d.fib);assert.equal(again.fib.background,true);assert.equal(again.fib.labelMode,'percent');
 // Fib object only for Fibonacci tools.
 assert.equal('fib' in normalizeDrawing({type:'trend',a:p(1,1),b:p(2,2),fib:{log:true}},candles),false);
});

test('untouched coordinates keep the exact stored price and time',()=>{
 const sym='BINANCE:BTCUSDT',price=63123.456789;
 assert.equal(editedPrice(inputPrice(price,sym),price,sym),price,'untouched price is not rounded');
 assert.equal(editedPrice('63200.5',price,sym),63200.5);assert.ok(Number.isNaN(editedPrice('',price,sym)));
 const t=1700000123;assert.equal(editedTime(localDateTimeInput(t),t),t);
 assert.equal(parseLocalDateTime(localDateTimeInput(t)),t,'local datetime round trip');
 const s=localDateTimeInput(t);const moved=s.slice(0,-2)+String((Number(s.slice(-2))+1)%60).padStart(2,'0');assert.notEqual(editedTime(moved,t),t);
 assert.ok(Number.isNaN(parseLocalDateTime('nope')));
});

test('modal HTML: sections per type, 3 coordinates for 3-point fibs, dispatcher only for Fib tools',()=>{
 for(const t of FIB_TYPES)assert.ok(FIB_SETTINGS_TYPES.has(t),t);
 const d=fibo(),h=corakHtml('fibo',modelFromDrawing(d));
 for(const k of ['trend.show','levelLine.width','extend','oneColor','background','reverse','showPrice','labelMode','labelH','labelV','showText','textPos','fontSize','log'])assert.ok(h.includes('data-f="'+k+'"'),k);
 assert.equal((h.match(/data-lv="/g)||[]).length,16);
 assert.ok(!corakHtml('fibCircle',modelFromDrawing(normalizeDrawing({type:'fibCircle',a:p(1,1),b:p(2,2)},candles))).includes('data-f="log"'));
 assert.ok(fibSections('fibSpiral').has('line'));
 const ext=normalizeDrawing({type:'fibExtension',a:p(1,100),b:p(4,120),c:p(6,110)},candles);
 assert.equal((coordHtml(ext,'BINANCE:BTCUSDT').match(/data-coord-price/g)||[]).length,3);
 assert.deepEqual(factoryModel('fibo').fib.levels.filter(r=>r.enabled).map(r=>r.value).sort((a,b)=>a-b),DEFAULT_FIB);
 const layer={drawings:[normalizeDrawing({type:'trend',a:p(1,1),b:p(2,2)},candles)]};
 assert.equal(openFibSettings(layer,layer.drawings[0].id,{}),false,'non-Fib tools use the generic form');
});
