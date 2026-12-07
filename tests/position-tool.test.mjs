import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {anchor,normalizeDrawing,positionStats,seedPosition,dragPosition,TOOL_CATALOG,shiftDrawing} from '../src/drawing-model.js';
import {normalizeRisk,positionMetrics,positionTick,priceFromTicks,ticksBetween,contractSize,qtyDecimals,quoteOf,usdFactor,currencyLabel,positionBadges,normalizePositionStyle,displayedRisk} from '../src/position-model.js';
import {setSymbolTickSize} from '../src/price-format.js';
const candles=Array.from({length:40},(_,i)=>({time:1700000000+i*3600,open:100+i,high:104+i,low:98+i,close:103+i}));
const p=(i,price)=>anchor(candles,i,price);
const pos=(type,entry,tp,sl,risk={},extra={})=>normalizeDrawing({type,a:p(5,entry),b:p(25,tp),c:p(25,sl),risk,...extra},candles);
const ART=/\d\.\d{7,}|e-\d|NaN|undefined|Infinity/;
test('labels in the catalog are Indonesian',()=>{assert.equal(TOOL_CATALOG.long.label,'Posisi Pembelian');assert.equal(TOOL_CATALOG.short.label,'Posisi Penjualan')});
test('tick = instrument tick when known, else one unit of display precision',()=>{
 assert.deepEqual(positionTick('BIQUOTE:XAUUSD',4000),{tick:.01,source:'precision'});
 assert.equal(positionTick('BIQUOTE:USDJPY',150).tick,.001);assert.equal(positionTick('BIQUOTE:EURUSD',1.1).tick,.00001);assert.equal(positionTick('BIQUOTE:US500',7000).tick,.01);
 setSymbolTickSize('BINANCE:DOGEUSDT',.00001);assert.deepEqual(positionTick('BINANCE:DOGEUSDT',.2),{tick:.00001,source:'instrument'});
 setSymbolTickSize('BINANCE:BTCUSDT',.01);assert.equal(positionTick('BINANCE:BTCUSDT',63000).source,'instrument');
});
test('tick ↔ price sync both directions for long and short',()=>{
 for(const [sym,entry,tick] of [['BIQUOTE:XAUUSD',4000,.01],['BIQUOTE:EURUSD',1.1,.00001],['BIQUOTE:USDJPY',150.123,.001]]){
  const tpL=priceFromTicks(entry,250,tick,{type:'long',side:'tp',symbol:sym}),slL=priceFromTicks(entry,100,tick,{type:'long',side:'sl',symbol:sym});
  const tpS=priceFromTicks(entry,250,tick,{type:'short',side:'tp',symbol:sym}),slS=priceFromTicks(entry,100,tick,{type:'short',side:'sl',symbol:sym});
  assert.ok(tpL>entry&&slL<entry&&tpS<entry&&slS>entry,sym);
  for(const [px,n] of [[tpL,250],[slL,100],[tpS,250],[slS,100]])assert.equal(ticksBetween(entry,px,tick),n,sym+' '+px);
  assert.ok(!ART.test(String(tpL))&&!ART.test(String(slS)),'no float artefacts '+tpL+' '+slS);
 }
 assert.equal(priceFromTicks(4000,250,.01,{type:'long',side:'tp',symbol:'XAUUSD'}),4002.5);
 assert.equal(priceFromTicks(1.1,30,.00001,{type:'short',side:'sl',symbol:'EURUSD'}),1.1003);
 assert.equal(ticksBetween(4000,4002.37,.01),237);
});
test('R/R and risk in % and USD size the lot from the stop distance',()=>{
 const d=pos('long',4000,4023.8,3990,{account:1000,riskValue:1,riskUnit:'%',sizing:'risk'});
 const m=positionStats(d,{symbol:'BIQUOTE:XAUUSD'});assert.equal(Number(m.rr.toFixed(2)),2.38);
 // 1% of 1000 = 10 USD; stop 10 USD/oz × 100 oz/lot = 1000 USD per lot -> 0.01 lot
 assert.equal(m.budget,10);assert.equal(m.lots,.01);assert.equal(m.units,1);assert.equal(m.stopPnL,-10);assert.equal(m.targetPnL,23.8);
 const usd=positionStats({...d,risk:{account:1000,riskValue:25,riskUnit:'USD',sizing:'risk'}},{symbol:'XAUUSD'});assert.equal(usd.lots,.02);assert.equal(usd.stopPnL,-20);// floored: 0.025 -> 0.02
 const lot=positionStats({...d,risk:{account:1000,lot:.05,sizing:'lot'}},{symbol:'XAUUSD'});assert.equal(lot.lots,.05);assert.equal(lot.actualRisk,50);assert.equal(displayedRisk({...lot,cfg:{...lot.cfg,riskUnit:'%'}}),5);
 const short=pos('short',1.1,1.098,1.101,{account:1000,riskValue:1,riskUnit:'%',sizing:'risk'});const s=positionStats(short,{symbol:'EURUSD'});
 assert.equal(Number(s.rr.toFixed(4)),2);assert.equal(s.lots,.1);assert.equal(Number(s.stopPnL.toFixed(2)),-10);assert.equal(Number(s.targetPnL.toFixed(2)),20);
 assert.equal(Number(s.margin.toFixed(2)),110);// 0.1 lot × 100k × 1.1 / 100
});
test('quantity precision options: Bawaan, 0, 1, 2',()=>{
 const base=pos('long',100,110,99,{account:10000,riskValue:1.234,riskUnit:'%',sizing:'risk'});// 123.4 USD / (1 × 1 coin) = 123.4 lots
 const lots=qp=>positionStats({...base,risk:{...base.risk,qtyPrecision:qp}},{symbol:'BINANCE:ETHUSDT'}).lots;
 assert.equal(lots(0),123);assert.equal(lots(1),123.4);assert.equal(lots(2),123.4);assert.equal(lots('default'),123.4);
 assert.equal(qtyDecimals('default','BINANCE:BTCUSDT'),3);assert.equal(qtyDecimals('default','XAUUSD'),2);assert.equal(qtyDecimals(1,'XAUUSD'),1);
 assert.equal(normalizeRisk({qtyPrecision:'1'}).qtyPrecision,1);assert.equal(normalizeRisk({qtyPrecision:'x'}).qtyPrecision,'default');
});
test('contract size per class and quote currency handling',()=>{
 assert.equal(contractSize('EURUSD'),100000);assert.equal(contractSize('USDJPY'),100000);assert.equal(contractSize('XAUUSD'),100);assert.equal(contractSize('XAGUSD'),5000);
 assert.equal(contractSize('US500'),1);assert.equal(contractSize('BINANCE:BTCUSDT'),1);
 assert.deepEqual(quoteOf('BIQUOTE:USDJPY'),{base:'USD',quote:'JPY'});assert.equal(usdFactor('USDJPY',150),1/150);assert.equal(usdFactor('EURGBP',.85),null);
 assert.equal(currencyLabel('BINANCE:BTCUSDT'),'USD');assert.equal(currencyLabel('EURGBP'),'≈ GBP');assert.equal(currencyLabel('GER40'),'≈ EUR');
 // USDJPY: 1 lot, 100 pips (1.000 JPY) stop -> 100k JPY = 666.67 USD at 150
 const j=positionStats(pos('long',150,152,149,{lot:1,sizing:'lot'}),{symbol:'USDJPY',rate:150});assert.equal(Number(j.stopPnL.toFixed(2)),-666.67);assert.equal(j.converted,true);
 const g=positionStats(pos('long',.85,.86,.849,{lot:1,sizing:'lot'}),{symbol:'EURGBP'});assert.equal(g.converted,false);assert.equal(g.currency,'≈ GBP');
});
test('migration of the old {balance,percent,contract} risk object is lossless',()=>{
 const old={balance:2500,percent:2,contract:10};const r=normalizeRisk(old);
 assert.deepEqual(r,{account:2500,lot:.01,riskValue:2,riskUnit:'%',leverage:100,qtyPrecision:'default',sizing:'risk',contract:10});
 assert.deepEqual(normalizeRisk(r),r,'idempotent');
 const d=normalizeDrawing({type:'long',a:p(2,100),b:p(7,110),c:p(7,96),risk:old},candles),m=positionStats(d);
 assert.equal(m.budget,50);assert.equal(m.qty,1.25);assert.equal(m.targetPnL,125);// same numbers as the old formula budget/(risk×contract)
 assert.deepEqual(normalizeRisk({}),{account:1000,lot:.01,riskValue:1,riskUnit:'%',leverage:100,qtyPrecision:'default',sizing:'lot'});
 assert.deepEqual(normalizeRisk({balance:1000,percent:1,contract:1}).contract,1);
 const legacyDrawing=normalizeDrawing({id:'x',type:'short',a:p(2,100),b:p(7,90),c:p(7,105),risk:{balance:1000,percent:1,contract:1}},candles);
 assert.equal(legacyDrawing.risk.account,1000);assert.ok(legacyDrawing.pos&&legacyDrawing.pos.alwaysStats===false);
 const again=normalizeDrawing(JSON.parse(JSON.stringify(legacyDrawing)),candles);assert.deepEqual(again,legacyDrawing,'survives save + reload');
});
test('handles drag independently; end handle only changes the box end time',()=>{
 const d=pos('long',100,110,95);
 const tp=dragPosition(d,'b',{...p(30,120)},candles,.01);assert.equal(tp.b.price,120);assert.equal(tp.b.time,d.b.time);assert.equal(tp.c.price,95);assert.equal(tp.a.price,100);
 const sl=dragPosition(d,'c',p(1,90),candles,.01);assert.equal(sl.c.price,90);assert.equal(sl.c.time,d.c.time);assert.equal(sl.b.price,110);
 const en=dragPosition(d,'a',p(30,103),candles,.01);assert.equal(en.a.price,103);assert.equal(en.a.time,d.a.time);
 assert.equal(dragPosition(d,'a',p(5,200),candles,.01).a.price,109.99,'entry stays below TP');
 assert.equal(dragPosition(d,'b',p(5,50),candles,.01).b.price,100.01,'TP stays above entry');
 const end=dragPosition(d,'end',p(35,1),candles);assert.equal(end.b.time,candles[35].time);assert.equal(end.c.time,candles[35].time);assert.equal(end.b.price,110);assert.equal(end.a.time,d.a.time);
 assert.equal(dragPosition(d,'end',p(2,1),candles).b.time,candles[6].time,'end at least one bar after entry');
 const moved=shiftDrawing(d,candles,2,5);assert.equal(moved.a.price,105);assert.equal(moved.b.price,115);assert.equal(moved.c.price,100);
 const seeded=seedPosition('long',p(5,100),p(5,101),candles);assert.equal(seeded.b.time,candles[25].time,'tap gets default width');
});
test('badges: stats selection, compact mode and no formatting artefacts',()=>{
 const d=pos('long',4000,4023.8,3990,{account:1000,riskValue:1,riskUnit:'%',sizing:'risk'});const m=positionMetrics(d,{symbol:'XAUUSD'});
 const price=v=>Number(v).toFixed(2);
 const full=positionBadges(m,{},{price});
 assert.equal(full.tp[0],'Target: 23.80 (0.60%) 2380 tick, Jumlah: +23.80 USD');
 assert.equal(full.sl[0],'Stop: 10.00 (0.25%) 1000 tick, Jumlah: -10.00 USD');
 assert.deepEqual(full.entry,['Lot 0.01 · 2380 / 1000 tick','Rasio Risiko/Imbalan: 2.38']);
 const compact=positionBadges(m,{compact:true},{price});assert.equal(compact.tp.length,1);assert.equal(compact.entry[0],'R/R 2.38 · 0.01 lot · 2380/1000');
 const none=positionBadges(m,{stats:{offset:false,percent:false,ticks:false,amount:false,rr:false}},{price});assert.deepEqual(none.tp,[]);assert.deepEqual(none.entry,['Lot 0.01']);
 for(const line of [...full.tp,...full.sl,...full.entry,...compact.tp])assert.ok(!ART.test(line),line);
 const fx=positionMetrics(pos('short',1.08,1.07763,1.08123,{lot:.1}),{symbol:'EURUSD'});const b=positionBadges(fx,{},{price:v=>Number(v).toFixed(5)});
 assert.equal(b.tp[0],'Target: 0.00237 (0.22%) 237 tick, Jumlah: +23.70 USD');assert.ok(!ART.test(b.sl[0]),b.sl[0]);
 assert.deepEqual(normalizePositionStyle({fontSize:99,targetColor:'red'}).fontSize,24);
});
test('modal and render wiring',()=>{
 const src=readFileSync(new URL('../src/position-settings.js',import.meta.url),'utf8');
 for(const s of ['Ukuran akun','Ukuran lot','Risiko','Harga entri','Leverage','Level profit','Level stop','Kuantitas presisi','Warna stop','Warna target','Label harga','Mode statistik ringkas','Selalu tampilkan statistik','Atur ulang','Simpan default','Visibilitas'])assert.ok(src.includes(s),s);
 assert.match(src,/return \(\)=>\{if\(committed\)return/);
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');assert.ok(html.indexOf('position-settings.css')>html.indexOf('drawing-settings.css'));
 const dr=readFileSync(new URL('../src/drawings.js',import.meta.url),'utf8');assert.ok(dr.includes('renderPosition(')&&dr.includes('dragPosition('));
});
