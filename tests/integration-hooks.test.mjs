import test from 'node:test';
import assert from 'node:assert/strict';
import {formatSymbolPrice,displaySymbolPrice,inputPrice,lwPriceFormat,setUserPrecisionScope,userPrecisionOverride,roundPrice} from '../src/price-format.js';
import {setCurrentChartSettings,getPricePrecisionOverride,getChartTimezone} from '../src/chart-settings-store.js';
import {defaultChartSettings,zonedInputValue,parseZonedInput} from '../src/chart-settings-model.js';
import {replayPnlText,replayToastAllowed,contractSpec} from '../src/replay-trading.js';
import {localDateTimeInput,parseLocalDateTime} from '../src/fib-settings.js';

const withSettings=patch=>{const cs=defaultChartSettings();for(const [sec,v] of Object.entries(patch))Object.assign(cs[sec],v);return setCurrentChartSettings(cs)};

test('Chart Settings "Presisi" drives formatSymbolPrice for the chart symbol only',()=>{
 setUserPrecisionScope('BINANCE:BTCUSDT');
 withSettings({symbol:{precision:'3'}});
 assert.equal(getPricePrecisionOverride(),3);
 assert.equal(formatSymbolPrice(46600.16789,'BINANCE:BTCUSDT'),'46600.168');
 assert.equal(displaySymbolPrice(46600.16789,'BTCUSDT'),'46,600.168','provider prefix ignored');
 assert.deepEqual(lwPriceFormat('BINANCE:BTCUSDT',46600),{type:'price',precision:3,minMove:0.001});
 assert.equal(formatSymbolPrice(1.1623471,'BIQUOTE:EURUSD'),'1.16235','other symbols (watchlist) keep their own precision');
 assert.equal(formatSymbolPrice(46600.16789,'BINANCE:BTCUSDT',5),'46600.168','user Presisi beats an explicit instrument override');
 withSettings({symbol:{precision:'0'}});
 assert.equal(formatSymbolPrice(46600.6,'BINANCE:BTCUSDT'),'46601');
 assert.equal(inputPrice(46600.16,'BINANCE:BTCUSDT'),'46600.16','inputs never get coarser than the instrument');
 assert.equal(roundPrice(46600.167,'BINANCE:BTCUSDT'),46600.17,'fills / tick math stay on instrument precision');
 withSettings({symbol:{precision:'default'}});
 assert.equal(userPrecisionOverride('BINANCE:BTCUSDT'),null);
 assert.equal(formatSymbolPrice(46600.16789,'BINANCE:BTCUSDT'),'46600.17');
});

test('replay P&L text honours the Trading P&L unit (Uang / Tick / %)',()=>{
 const p={side:'buy',lots:0.1,entry:4000,spec:contractSpec('BIQUOTE:XAUUSD')};
 assert.equal(replayPnlText(p,4012.5,'money'),'+$125.00','XAU 100 oz × 0.1 lot × 12.5');
 assert.equal(replayPnlText(p,4012.5,'money',{tickSize:0.01,points:true}),'+$125.00 · 1250 pts');
 assert.equal(replayPnlText(p,4012.5,'ticks',{tickSize:0.01}),'+1250 tick');
 assert.equal(replayPnlText(p,3960,'percent'),'-1.00%');
 assert.equal(replayPnlText({...p,side:'sell'},3960,'percent'),'+1.00%');
 assert.equal(replayPnlText(p,NaN,'money'),'–');
 assert.equal(replayToastAllowed({rejectOnly:true},'success'),false);
 assert.equal(replayToastAllowed({rejectOnly:true},'error'),true);
 assert.equal(replayToastAllowed({rejectOnly:false},'success'),true);
});

test('chart time zone drives replay date picker and Fib Koordinat times',()=>{
 const t=1765070100; // 2025-12-07 01:15 UTC
 assert.equal(zonedInputValue(t,'Asia/Makassar'),'2025-12-07T09:15');
 assert.equal(parseZonedInput('2025-12-07T09:15','Asia/Makassar'),t);
 assert.equal(parseZonedInput(zonedInputValue(t,'America/New_York',{seconds:true}),'America/New_York'),t);
 assert.ok(Number.isNaN(parseZonedInput('nope','UTC')));
 withSettings({symbol:{timezone:'Asia/Tokyo'}});
 assert.equal(getChartTimezone(),'Asia/Tokyo');
 assert.equal(localDateTimeInput(t),'2025-12-07T10:15:00');
 assert.equal(parseLocalDateTime('2025-12-07T10:15:00'),t);
 withSettings({symbol:{timezone:'browser'}});
});
