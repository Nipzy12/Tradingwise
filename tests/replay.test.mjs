import test from 'node:test';
import assert from 'node:assert/strict';
import {barEnd,revealCount,sliceAt,nextCursor,cursorForIndex,cursorForTime,randomIndex,segmentsBetween,intrabarTf,lowerBars,stepDelay,REPLAY_SPEEDS} from '../src/replay-model.js';
import {contractSpec,pnlUsd,createReplayAccount,placeMarket,placePending,processSegments,closeAt,modifyLevels,replayStats,flatten,pendingTypeFor,normalizeReplayAccount,floatingPnl} from '../src/replay-trading.js';
import {resampleCandles} from '../src/tf-aggregate.js';
import {ema} from '../src/indicators.js';

const T0=Date.UTC(2026,11,7,9,0)/1000; // 09:00 UTC
const at=(h,m)=>Date.UTC(2026,11,7,h,m)/1000;
// 5m bars 09:00 .. 11:55 with a deterministic walk.
const m5=Array.from({length:36},(_,i)=>{const o=100+i,c=o+(i%2?-0.5:0.8);return {time:T0+i*300,open:o,high:Math.max(o,c)+0.4,low:Math.min(o,c)-0.3,close:c,volume:10+i}});
const m15=resampleCandles(m5,'15m');

test('barEnd: fixed widths, weeks and calendar months',()=>{
 assert.equal(barEnd(at(10,15),'15m'),at(10,30));
 assert.equal(barEnd(at(10,0),'4h'),at(14,0));
 assert.equal(barEnd(Date.UTC(2026,0,1)/1000,'1mo'),Date.UTC(2026,1,1)/1000);
 assert.equal(barEnd(Date.UTC(2026,10,1)/1000,'3mo'),Date.UTC(2027,1,1)/1000);
 assert.equal(barEnd(Date.UTC(2026,11,7)/1000,'1w'),Date.UTC(2026,11,14)/1000);
});

test('cursor is a UTC epoch: 15m → 5m → 15m keeps the moment (spec sequence)',()=>{
 // Stopped at 10:15 on 15m: bars 09:00 … 10:00 revealed, nothing running.
 let cursor=at(10,15);
 let v=sliceAt(m15,'15m',cursor);
 assert.equal(v.bars.at(-1).time,at(10,0));assert.equal(v.partial,'none');
 // Switch to 5m at the same cursor: last revealed 5m bar is 10:10 (ends 10:15) — no jump, no reset.
 v=sliceAt(m5,'5m',cursor);assert.equal(v.bars.at(-1).time,at(10,10));
 // Maju 1 Bar three times on 5m: cursor 10:20, 10:25, 10:30.
 const seen=[];for(let i=0;i<3;i++){cursor=nextCursor(m5,'5m',cursor);seen.push(cursor)}
 assert.deepEqual(seen,[at(10,20),at(10,25),at(10,30)]);
 // Back to 15m at 10:30: the 10:15 bar is complete and equals the aggregate of 5m 10:15/10:20/10:25.
 v=sliceAt(m15,'15m',cursor,[{tf:'5m',candles:m5}]);
 const last=v.bars.at(-1);assert.equal(last.time,at(10,15));assert.equal(v.partial,'none');
 const ref=m5.filter(b=>b.time>=at(10,15)&&b.time<at(10,30));
 assert.equal(last.open,ref[0].open);assert.equal(last.close,ref.at(-1).close);
 assert.equal(last.high,Math.max(...ref.map(b=>b.high)));assert.equal(last.low,Math.min(...ref.map(b=>b.low)));
});

test('running higher-timeframe bar is built intra-bar from 5m, never from future bars',()=>{
 // Cursor 10:25 on 15m: 10:15 bar runs, built from 5m 10:15 + 10:20 only.
 const cursor=at(10,25);
 const v=sliceAt(m15,'15m',cursor,[{tf:'5m',candles:m5}]);
 assert.equal(v.partial,'built');const run=v.bars.at(-1);
 assert.equal(run.time,at(10,15));assert.ok(run.isOpen&&run.replayPartial);
 const sub=m5.filter(b=>b.time>=at(10,15)&&b.time<at(10,25));
 assert.equal(sub.length,2);assert.equal(run.close,sub.at(-1).close);assert.equal(run.high,Math.max(...sub.map(b=>b.high)));
 assert.notEqual(run.close,m15.find(b=>b.time===at(10,15)).close); // the full 15m close (10:25 bar) is not leaked
 // Without lower data the running bar is hidden, not taken from the full candle.
 const none=sliceAt(m15,'15m',cursor);assert.equal(none.partial,'missing');assert.equal(none.bars.at(-1).time,at(10,0));
 // Stepping on 15m from 10:25 goes to the bar end 10:30.
 assert.equal(nextCursor(m15,'15m',cursor),at(10,30));
});

test('no look-ahead: indicators recomputed on the slice equal a run on truncated data',()=>{
 const cursor=at(10,40);const v=sliceAt(m5,'5m',cursor);
 const truncated=m5.filter(b=>b.time+300<=cursor);
 assert.deepEqual(v.bars.map(b=>b.close),truncated.map(b=>b.close));
 assert.deepEqual(ema(v.bars.map(b=>b.close),9),ema(truncated.map(b=>b.close),9));
 assert.ok(v.bars.every(b=>b.time+300<=cursor));
});

test('cursor helpers: index, date, random start, end of data',()=>{
 assert.equal(cursorForIndex(m5,'5m',4),at(9,25));
 assert.equal(cursorForTime(m5,'5m',at(9,12)),at(9,15)); // bar 09:10 contains 09:12 → its end
 assert.equal(cursorForTime(m5,'5m',at(8,0)),null);
 assert.equal(nextCursor(m5,'5m',barEnd(m5.at(-1).time,'5m')),null);
 assert.equal(revealCount(m5,'5m',at(9,0)),0);
 for(const r of [0,0.5,0.999]){const i=randomIndex(200,()=>r);assert.ok(i>=30&&i<=159,String(i))}
 assert.equal(randomIndex(10),null);
 assert.deepEqual(REPLAY_SPEEDS,[0.5,1,2,3,5,10]);assert.equal(stepDelay(1),1000);assert.equal(stepDelay(10),100);assert.equal(stepDelay(0.5),2000);
});

test('intrabar timeframe choice and lower-bar tiling',()=>{
 assert.equal(intrabarTf('15m',at(10,15),at(10,25)),'5m');
 assert.equal(intrabarTf('1h',at(10,0),at(10,30)),'30m');
 assert.equal(intrabarTf('4h',at(8,0),at(9,0)),'1h');
 assert.equal(intrabarTf('1d',Date.UTC(2026,11,7)/1000,Date.UTC(2026,11,7,4)/1000),'4h');
 assert.equal(intrabarTf('15m',at(10,15),at(10,15)),null);
 assert.equal(lowerBars([{tf:'5m',candles:m5}],at(10,15),at(10,27)),null); // does not tile exactly
});

test('segmentsBetween: whole bars, mid-bar resume uses lower bars, else approx',()=>{
 const lower=[{tf:'5m',candles:m5}];
 const bars=sliceAt(m15,'15m',at(10,45),lower).bars;
 let r=segmentsBetween({prev:at(10,15),next:at(10,45),bars,tf:'15m',lower});
 assert.deepEqual(r.segments.map(s=>s.time),[at(10,15),at(10,30)]);assert.equal(r.approx,false);
 r=segmentsBetween({prev:at(10,25),next:at(10,30),bars:sliceAt(m15,'15m',at(10,30),lower).bars,tf:'15m',lower});
 assert.deepEqual(r.segments.map(s=>s.time),[at(10,25)]);assert.equal(r.approx,false);
 r=segmentsBetween({prev:at(10,25),next:at(10,30),bars:sliceAt(m15,'15m',at(10,30)).bars,tf:'15m'});
 assert.equal(r.approx,true);assert.equal(r.segments.length,1);
});

test('contract sizes and USD conversion',()=>{
 assert.equal(contractSpec('BIQUOTE:EURUSD').size,100000);assert.equal(contractSpec('BIQUOTE:XAUUSD').size,100);
 assert.equal(contractSpec('BIQUOTE:XAGUSD').size,5000);assert.equal(contractSpec('BINANCE:BTCUSDT').size,1);
 assert.equal(contractSpec('BIQUOTE:US30').kind,'index');assert.equal(contractSpec('BIQUOTE:US30').size,1);
 const eur=contractSpec('BIQUOTE:EURUSD');assert.equal(pnlUsd('buy',0.01,eur,1.085,1.0865).usd,1.5);assert.equal(pnlUsd('buy',1,eur,1.085,1.0865).usd,150);
 const xau=contractSpec('BIQUOTE:XAUUSD');assert.equal(pnlUsd('sell',0.01,xau,4000,3990).usd,10);
 const btc=contractSpec('BINANCE:BTCUSDT');assert.equal(pnlUsd('buy',0.5,btc,40000,40100).usd,50);
 const jpy=contractSpec('BIQUOTE:USDJPY');const r=pnlUsd('buy',1,jpy,150,151);assert.equal(r.usd,Math.round(100000*1/151*100)/100);assert.equal(r.approx,false);
 const gj=pnlUsd('buy',1,contractSpec('BIQUOTE:GBPJPY'),190,190.5);assert.equal(gj.approx,true);
});

const seg=(o,h,l,c,t=1)=>({time:t,end:t+300,open:o,high:h,low:l,close:c});
test('market BUY hits TP on a later bar → realised P&L + history row',()=>{
 const acc=createReplayAccount(10000);const spec=contractSpec('BINANCE:BTCUSDT');
 const p=placeMarket(acc,{symbol:'BINANCE:BTCUSDT',spec,side:'buy',lots:1,mid:100,tp:110,sl:95,time:1});
 assert.equal(p.entry,100);
 let ev=processSegments(acc,'BINANCE:BTCUSDT',[seg(100,105,98,104)]);assert.equal(ev.length,0);
 ev=processSegments(acc,'BINANCE:BTCUSDT',[seg(104,111,103,109,2)]);
 assert.equal(ev[0].kind,'tp');assert.equal(acc.positions.length,0);assert.equal(acc.history.length,1);
 assert.equal(acc.history[0].pnl,10);assert.equal(acc.balance,10010);
 const st=replayStats(acc);assert.equal(st.total,1);assert.equal(st.winRate,100);assert.equal(st.net,10);
});

test('TP and SL in the same bar → SL first; gaps close at the open',()=>{
 const spec=contractSpec('BINANCE:BTCUSDT');
 let acc=createReplayAccount();placeMarket(acc,{symbol:'X',spec,side:'buy',lots:1,mid:100,tp:110,sl:95,time:1});
 processSegments(acc,'X',[seg(100,112,94,108)]);assert.equal(acc.history[0].reason,'sl');assert.equal(acc.history[0].exit,95);
 acc=createReplayAccount();placeMarket(acc,{symbol:'X',spec,side:'sell',lots:1,mid:100,tp:90,sl:105,time:1});
 processSegments(acc,'X',[seg(108,109,101,102)]);assert.equal(acc.history[0].reason,'sl');assert.equal(acc.history[0].exit,108);
 acc=createReplayAccount();placeMarket(acc,{symbol:'X',spec,side:'buy',lots:1,mid:100,tp:110,time:1});
 processSegments(acc,'X',[seg(115,116,112,114)]);assert.equal(acc.history[0].reason,'tp');assert.equal(acc.history[0].exit,115);
});

test('pending orders: limit/stop fills, gap fills at open, same-bar rule',()=>{
 const spec=contractSpec('BINANCE:BTCUSDT');
 assert.equal(pendingTypeFor('buy',95,100),'buy_limit');assert.equal(pendingTypeFor('buy',105,100),'buy_stop');
 assert.equal(pendingTypeFor('sell',105,100),'sell_limit');assert.equal(pendingTypeFor('sell',95,100),'sell_stop');
 const acc=createReplayAccount();
 assert.throws(()=>placePending(acc,{symbol:'X',spec,type:'buy_limit',lots:1,price:105,mid:100}),/Buy Limit/);
 placePending(acc,{symbol:'X',spec,type:'buy_limit',lots:1,price:95,mid:100,tp:105,sl:90});
 placePending(acc,{symbol:'X',spec,type:'sell_stop',lots:1,price:92,mid:100});
 placePending(acc,{symbol:'X',spec,type:'buy_stop',lots:1,price:103,mid:100});
 // Bar 1: dips to 96 → nothing; bar 2: gaps down to 94 → buy limit fills at the open 94 (better than 95).
 let ev=processSegments(acc,'X',[seg(99,101,96,97)]);assert.equal(ev.length,0);
 ev=processSegments(acc,'X',[seg(94,104,93,103,2)]);
 const fills=ev.filter(e=>e.kind==='fill');assert.equal(fills.length,2);
 assert.equal(acc.positions.find(p=>p.type==='buy_limit').entry,94);
 assert.equal(acc.positions.find(p=>p.type==='buy_stop').entry,103);
 // Same bar reached 104 (below TP 105) — and TP is never taken on the fill bar anyway; SL 90 not touched.
 assert.equal(acc.history.length,0);
 // Same-bar SL after fill is taken (pessimistic): sell stop 92 fills and SL 95 hit within one bar.
 const b=createReplayAccount();placePending(b,{symbol:'X',spec,type:'sell_stop',lots:1,price:92,mid:100,sl:95,tp:80});
 ev=processSegments(b,'X',[seg(93,96,79,94)]);assert.deepEqual(ev.map(e=>e.kind),['fill','sl']);assert.equal(b.history[0].pnl,-3);
});

test('drag edits, manual close, flatten, stats, normalize',()=>{
 const spec=contractSpec('BIQUOTE:EURUSD');const acc=createReplayAccount(1000);acc.spread=0.0002;
 const p=placeMarket(acc,{symbol:'E',spec,side:'buy',lots:0.1,mid:1.1,time:1});
 assert.equal(p.entry,1.1001);
 modifyLevels(acc,p.id,{tp:1.105,sl:1.095},1.1);assert.equal(p.tp,1.105);
 assert.throws(()=>modifyLevels(acc,p.id,{sl:1.2},1.1),/SL/);
 assert.equal(floatingPnl(p,1.1011,acc.spread).usd,9);
 const h=closeAt(acc,p.id,1.1011,{time:5});assert.equal(h.exit,1.101);assert.equal(h.pnl,9);
 placeMarket(acc,{symbol:'E',spec,side:'sell',lots:0.1,mid:1.1,time:6});placePending(acc,{symbol:'E',spec,type:'buy_limit',lots:0.1,price:1.09,mid:1.1});
 const f=flatten(acc,'E',1.1,{time:7});assert.equal(f.closed.length,1);assert.equal(f.cancelled.length,1);assert.equal(acc.orders.length,0);
 const st=replayStats(acc);assert.equal(st.total,2);assert.equal(st.wins,1);assert.equal(st.losses,1);assert.equal(st.winRate,50);
 assert.ok(st.maxDrawdown>0);assert.ok(st.profitFactor>1);
 const copy=normalizeReplayAccount(JSON.parse(JSON.stringify(acc)));assert.equal(copy.balance,acc.balance);assert.equal(copy.history.length,2);
 assert.equal(normalizeReplayAccount(null).balance,10000);
});
