import test from 'node:test';
import assert from 'node:assert/strict';
import {cursorAfterStep,normalizeStepInterval,stepSecondsFor,STEP_INTERVALS,nextCursor} from '../src/replay-model.js';
import {createAccount,openPosition,closePosition,placePendingOrder,cancelPendingOrder,checkPending,closeAllPositions,modifyPositionLevels,nearestLevel,PENDING_TYPES} from '../src/paper-trading.js';
import {stepLevel} from '../src/position-model.js';
import {journalEntryFromTrade,journalStats,filterJournal,mergeJournalEntries} from '../src/trading-journal.js';
import {widgetPrices,spreadLabel,normalizeBuySellPosition} from '../src/buy-sell-widget.js';

const T0=Date.UTC(2026,11,7,9,0)/1000;
const at=(h,m)=>Date.UTC(2026,11,7,h,m)/1000;
const m5=Array.from({length:36},(_,i)=>{const o=100+i,c=o+0.5;return {time:T0+i*300,open:o,high:c+0.4,low:o-0.3,close:c,volume:10}});
const priceOf=()=>100;

// ---------- replay step interval ----------
test('step interval: 5m step advances the epoch cursor by 5 minutes',()=>{
 assert.deepEqual(STEP_INTERVALS,['1m','5m','15m','1h']);
 assert.equal(stepSecondsFor('5m'),300);
 assert.equal(normalizeStepInterval('9m'),'1m');
 // Cursor 10:15 (end of the 10:10 5m bar). +5m → end of the 10:15 bar (10:20).
 assert.equal(cursorAfterStep(m5,'5m',at(10,15),300),at(10,20));
 // +15m → end of the 10:25 bar (10:30).
 assert.equal(cursorAfterStep(m5,'5m',at(10,15),900),at(10,30));
 // Step smaller than one bar falls back to the next bar end (never stalls).
 assert.equal(cursorAfterStep(m5,'5m',at(10,15),60),nextCursor(m5,'5m',at(10,15)));
 // A step that overshoots the data lands on the last bar end (12:00); the next step is null.
 assert.equal(cursorAfterStep(m5,'5m',at(11,55),3600),at(12,0));
 assert.equal(cursorAfterStep(m5,'5m',at(12,0),3600),null);
});

// ---------- live pending orders ----------
test('live pending: Buy Limit fills below, Buy Stop fills above, cancel works',()=>{
 const acc=createAccount(10000);
 const o=placePendingOrder(acc,{symbol:'BINANCE:BTCUSDT',type:'buy_limit',qty:0.01,price:99,sl:null,tp:null},priceOf);
 assert.equal(o.type,'buy_limit');
 assert.equal(checkPending(acc,'BINANCE:BTCUSDT',100).length,0); // not yet
 const fills=checkPending(acc,'BINANCE:BTCUSDT',99);
 assert.equal(fills.length,1);assert.equal(fills[0].position.entry,99);
 assert.equal(acc.orders.length,0);assert.equal(acc.positions.length,1);
 const o2=placePendingOrder(acc,{symbol:'BINANCE:BTCUSDT',type:'buy_stop',qty:0.01,price:110,sl:null,tp:null},priceOf);
 assert.equal(checkPending(acc,'BINANCE:BTCUSDT',105).length,0);
 assert.equal(checkPending(acc,'BINANCE:BTCUSDT',110).length,1);
 assert.equal(cancelPendingOrder(acc,'nope'),null);
 const o3=placePendingOrder(acc,{symbol:'BINANCE:BTCUSDT',type:'sell_limit',qty:0.01,price:120,sl:null,tp:null},priceOf);
 assert.equal(cancelPendingOrder(acc,o3.id).id,o3.id);assert.equal(acc.orders.length,0);
});
test('live pending: validation rejects wrong-side levels and prices',()=>{
 const acc=createAccount(10000);
 assert.throws(()=>placePendingOrder(acc,{symbol:'BINANCE:BTCUSDT',type:'buy_limit',qty:0.01,price:101,sl:null,tp:null},priceOf),/di bawah/);
 assert.throws(()=>placePendingOrder(acc,{symbol:'BINANCE:BTCUSDT',type:'buy_stop',qty:0.01,price:99,sl:null,tp:null},priceOf),/di atas/);
 assert.throws(()=>placePendingOrder(acc,{symbol:'BINANCE:BTCUSDT',type:'buy_limit',qty:0.01,price:99,sl:100,tp:null},priceOf),/Stop loss/);
 assert.deepEqual(PENDING_TYPES,['buy_limit','sell_limit','buy_stop','sell_stop']);
});
test('live paper: close-all, modify levels, nearest level for drag',()=>{
 const acc=createAccount(10000);
 openPosition(acc,{symbol:'BINANCE:BTCUSDT',side:'buy',qty:0.1,price:100,sl:95,tp:110},priceOf);
 openPosition(acc,{symbol:'BINANCE:BTCUSDT',side:'sell',qty:0.1,price:100,sl:105,tp:90},priceOf);
 const p=acc.positions[0];
 assert.equal(modifyPositionLevels(acc,p.id,{tp:112}).tp,112);
 assert.throws(()=>modifyPositionLevels(acc,p.id,{sl:101}),/Stop loss/);
 // Nearest level to 111.5 within 2 price units is the buy TP at 112.
 const near=nearestLevel(acc,'BINANCE:BTCUSDT',111.5,2);
 assert.equal(near.kind,'tp');assert.equal(near.position.id,p.id);
 assert.equal(nearestLevel(acc,'BINANCE:BTCUSDT',50,2),null);
 const recs=closeAllPositions(acc,()=>100);
 assert.equal(recs.length,2);assert.equal(acc.positions.length,0);
 assert.equal(recs[0].reason,'manual');
});

// ---------- TP/SL stepper ----------
test('stepLevel: one tick up/down per instrument',()=>{
 assert.equal(stepLevel(3756.11,'BIQUOTE:XAUUSD',1),3756.12);
 assert.equal(stepLevel(3756.11,'BIQUOTE:XAUUSD',-1),3756.1);
 assert.equal(stepLevel(1.08532,'BIQUOTE:EURUSD',1),1.08533);
 assert.equal(stepLevel(150.123,'BIQUOTE:USDJPY',-1),150.122);
});

// ---------- journal ----------
const trade=(over={})=>({id:'P1-1000',symbol:'BIQUOTE:XAUUSD',side:'buy',qty:0.1,entry:100,exit:110,sl:95,tp:110,pnl:1,reason:'tp',openedAt:1000,closedAt:2000,type:'market',...over});
test('journal: entry normalizes reason + RR, stats are honest',()=>{
 const e=journalEntryFromTrade(trade(),'live');
 assert.equal(e.id,'live:P1-1000:2000');assert.equal(e.rr,2); // |110-100| / |100-95|
 assert.equal(journalEntryFromTrade(trade({reason:'sl',exit:95,pnl:-0.5}),'replay').session,'replay');
 const st=journalStats([
  journalEntryFromTrade(trade(),'live'),
  journalEntryFromTrade(trade({id:'P2-1000',exit:95,pnl:-0.5,reason:'sl'}),'live'),
  journalEntryFromTrade(trade({id:'P3-1000',exit:105,pnl:0.5,reason:'manual'}),'live'),
 ]);
 assert.equal(st.total,3);assert.equal(st.wins,2);assert.equal(st.losses,1);
 assert.equal(Math.round(st.winRate*10)/10,66.7);assert.equal(st.net,1);
 assert.equal(st.profitFactor,3);assert.equal(st.avgRR,2);
 const empty=journalStats([]);
 assert.deepEqual([empty.total,empty.winRate,empty.profitFactor,empty.avgRR],[0,0,0,null]);
});
test('journal: filter by session and merge dedupes by id (IDB note wins)',()=>{
 const live=journalEntryFromTrade(trade(),'live');
 const replay=journalEntryFromTrade(trade({id:'P9-1000'}),'replay');
 const noted={...live,note:'setup A'};
 const merged=mergeJournalEntries([noted],[trade(),trade({id:'P9-1000'})],[trade({id:'P9-1000'})]);
 assert.equal(merged.length,3); // id posisi sama di sesi berbeda = trade berbeda (id berisi sesi)
 assert.equal(merged.find(e=>e.id===live.id).note,'setup A');
 assert.equal(filterJournal(merged,'live').length,2);
 assert.equal(filterJournal(merged,'replay').length,1);
 assert.equal(filterJournal(merged,'all').length,3);
});

// ---------- buy/sell widget (honest prices) ----------
test('buy/sell widget: no bid/ask feed → SELL/BUY show last, spread is –',()=>{
 const p=widgetPrices(3756.11);
 assert.deepEqual([p.bid,p.ask,p.bidAskAvailable,p.spread],[3756.11,3756.11,false,null]);
 assert.equal(spreadLabel(),'–');
 assert.deepEqual(widgetPrices(null),{bid:null,ask:null,bidAskAvailable:false,spread:null});
 assert.deepEqual(normalizeBuySellPosition(null),{x:0.98,y:0.97});
 assert.deepEqual(normalizeBuySellPosition({x:0.5,y:0.5}),{x:0.5,y:0.5});
});
