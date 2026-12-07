import test from 'node:test';
import assert from 'node:assert/strict';
import {formatSymbolPrice,displaySymbolPrice,pricePrecision,roundPrice,inputPrice,setSymbolTickSize,lwPriceFormat,instrumentClass,fmtNum} from '../src/price-format.js';
import {normalizeVisibleTimeframes,visibleOnTimeframe,visibilityGroupState,visibilityFromGroups,visibilityGroupOf} from '../src/drawing-model.js';

test('formatSymbolPrice: gold, crypto and indices use 2 decimals', ()=>{
 assert.equal(formatSymbolPrice(4000.0000000001,'BIQUOTE:XAUUSD'),'4000.00');
 assert.equal(formatSymbolPrice(46107.6912,'BINANCE:BTCUSDT'),'46107.69');
 assert.equal(formatSymbolPrice(1453.391,'BINANCE:ETHUSDT'),'1453.39');
 assert.equal(formatSymbolPrice(39000.5,'BIQUOTE:US30'),'39000.50');
 assert.equal(formatSymbolPrice(18000,'BIQUOTE:NAS100'),'18000.00');
 assert.equal(instrumentClass('BIQUOTE:DE40'),'index');
});
test('formatSymbolPrice: JPY pairs 3, other forex 5, silver 3', ()=>{
 assert.equal(formatSymbolPrice(150,'BIQUOTE:USDJPY'),'150.000');
 assert.equal(formatSymbolPrice(191.23456,'BIQUOTE:GBPJPY'),'191.235');
 assert.equal(formatSymbolPrice(1.085,'BIQUOTE:EURUSD'),'1.08500');
 assert.equal(formatSymbolPrice(1.2989312,'BIQUOTE:GBPUSD'),'1.29893');
 assert.equal(formatSymbolPrice(30.12345,'BIQUOTE:XAGUSD'),'30.123');
});
test('fine-tick crypto keeps its real precision instead of 2 decimals', ()=>{
 setSymbolTickSize('BINANCE:DOGEUSDT',0.00001);
 assert.equal(formatSymbolPrice(0.123456,'BINANCE:DOGEUSDT'),'0.12346');
 assert.equal(pricePrecision('BINANCE:PEPEUSDT',{price:0.0000123456})>=8,true);
 setSymbolTickSize('BINANCE:BTCUSDT',0.01);
 assert.equal(pricePrecision('BINANCE:BTCUSDT'),2);
 assert.deepEqual(lwPriceFormat('BIQUOTE:EURUSD',1.08),{type:'price',precision:5,minMove:0.00001});
});
test('float artefacts never reach the UI; override precision works', ()=>{
 assert.equal(formatSymbolPrice(0.1+0.2,'BIQUOTE:EURUSD'),'0.30000');
 assert.equal(roundPrice(4000.0000000001,'BIQUOTE:XAUUSD'),4000);
 assert.equal(inputPrice(1.0850000001,'BIQUOTE:EURUSD'),'1.08500');
 assert.equal(formatSymbolPrice(4000.123,'BIQUOTE:XAUUSD',0),'4000');
 assert.equal(formatSymbolPrice(-0.000001,'BIQUOTE:XAUUSD'),'0.00');
 assert.equal(displaySymbolPrice(46107.69,'BINANCE:BTCUSDT'),'46,107.69');
 assert.equal(formatSymbolPrice(NaN,'X'),'–');
 assert.equal(fmtNum(2.3800000001),'2.38');
});
test('visibility groups extend visibleTimeframes without breaking all / current-TF options', ()=>{
 assert.equal(normalizeVisibleTimeframes('all'),'all');
 assert.deepEqual(normalizeVisibleTimeframes(['1H']),['1h']);
 const d={visibleTimeframes:['g:minute','g:hour']};
 assert.equal(visibleOnTimeframe(d,'5m'),true);
 assert.equal(visibleOnTimeframe(d,'4h'),true);
 assert.equal(visibleOnTimeframe(d,'1d'),false);
 assert.equal(visibilityGroupOf('1w'),'week');assert.equal(visibilityGroupOf('3mo'),'month');assert.equal(visibilityGroupOf('1d'),'day');
 assert.equal(visibleOnTimeframe({visibleTimeframes:['g:week']},'1w'),true);
 assert.equal(visibleOnTimeframe({visibleTimeframes:['g:week']},'1d'),false);
 assert.equal(visibleOnTimeframe({visibleTimeframes:['1h']},'1h'),true);
 const st=visibilityGroupState('all');assert.equal(Object.values(st).every(Boolean),true);
 assert.equal(visibilityFromGroups(st),'all');
 assert.deepEqual(visibilityFromGroups({minute:true}),['g:minute']);
 assert.equal(visibilityFromGroups({}),null);
 assert.deepEqual(normalizeVisibleTimeframes(['g:bogus','g:hour']),['g:hour']);
});
