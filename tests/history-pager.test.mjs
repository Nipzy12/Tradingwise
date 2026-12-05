import test from 'node:test';
import assert from 'node:assert/strict';
import {createHistoryPager} from '../src/history-pager.js';
import {historyRequest,mergeOlderCandles,fetchOlderCandles,canPageHistory,MAX_HISTORY_BARS,_resetEndpointMemo} from '../src/market-data-service.js';

const bar=(time,close=100)=>({time,open:close,high:close+1,low:close-1,close,volume:1});
const series=(from,n,step=60)=>Array.from({length:n},(_,i)=>bar(from+i*step));
function fakeTimers(){const q=new Map();let id=0;return {setTimeout:(fn,ms)=>{q.set(++id,{fn,ms});return id},clearTimeout:x=>q.delete(x),run(){const all=[...q.entries()];q.clear();for(const [,t] of all)t.fn()},get size(){return q.size}}}
const tick=()=>new Promise(r=>setImmediate(r));

test('request params per provider use the oldest candle time', () => {
 assert.deepEqual(historyRequest('BINANCE',{id:'BINANCE:BTCUSDT',tf:'1h',oldest:1700000000}),{symbol:'BTCUSDT',interval:'1h',endTime:'1699999999999',limit:'1000'});
 const d=historyRequest('DERIV',{id:'BIQUOTE:XAUUSD',tf:'4h',oldest:1700000000});
 assert.deepEqual(d,{ticks_history:'frxXAUUSD',style:'candles',granularity:14400,count:1000,end:1699999999});
 assert.equal('subscribe' in d,false);
 assert.equal(historyRequest('BIQUOTE',{id:'BIQUOTE:XAUUSD',tf:'1h',oldest:1700000000}),null);
 assert.equal(historyRequest('DERIV',{id:'BIQUOTE:XAUUSD',tf:'1w',oldest:1700000000}),null);
 assert.equal(canPageHistory('BINANCE')&&canPageHistory('DERIV'),true);
 assert.equal(canPageHistory('BIQUOTE')||canPageHistory('CTRADER'),false);
 assert.equal(MAX_HISTORY_BARS,10000);
});

test('merge prepends only older bars, dedupes by time and stays ascending', () => {
 const current=series(6000,5);
 const older=[bar(5940),bar(5880),bar(5940,7),bar(6000,1),bar(6060,2),bar(5820)];
 const {merged,added}=mergeOlderCandles(older,current);
 assert.equal(added,3);
 assert.deepEqual(merged.map(b=>b.time),[5820,5880,5940,6000,6060,6120,6180,6240]);
 assert.equal(merged[3],current[0]); // current copy wins, live bar untouched
 assert.equal(mergeOlderCandles([bar(7000)],current).merged,current); // Deriv out-of-range reply: nothing older
});

test('Deriv alignment drops partial bars and replaces a partial leading bar', () => {
 const current=[bar(3600*10+900),...series(3600*11,3,3600)];
 const older=[bar(3600*7+1299),bar(3600*8),bar(3600*9),bar(3600*10)];
 const {merged,added}=mergeOlderCandles(older,current,{align:3600});
 assert.deepEqual(merged.map(b=>b.time),[3600*8,3600*9,3600*10,3600*11,3600*12,3600*13]);
 assert.equal(added,2);
});

function pager(opts={}){
 const timers=fakeTimers();let candles=opts.candles||series(100000,500);const calls=[];const applied=[];
 const p=createHistoryPager({timers,getCandles:()=>candles,getRange:()=>opts.range??{from:3,to:80},maxBars:opts.maxBars,
  loadPage:async ctx=>{calls.push(ctx);return opts.page?opts.page(ctx):series(ctx.oldest-60*1000,1000)},
  apply:older=>{applied.push(older.length);candles=mergeOlderCandles(older,candles).merged}});
 return {p,timers,calls,applied,get candles(){return candles},set candles(v){candles=v}};
}

test('debounce collapses a fast drag into one request and the guard blocks overlap', async () => {
 const t=pager();t.p.reset({id:'BINANCE:BTCUSDT',tf:'1m',provider:'BINANCE'});
 for(let i=0;i<10;i++)t.p.onRange({from:20-i,to:100});
 t.p.onRange({from:80,to:150}); // not near the left edge
 assert.equal(t.timers.size,1);
 t.timers.run();assert.equal(t.p.state.isFetchingHistory,true);
 assert.equal(await t.p.loadMoreHistoricalData(),false); // already fetching
 await tick();
 assert.equal(t.calls.length,1);assert.equal(t.calls[0].oldest,100000);
 assert.equal(t.p.state.isFetchingHistory,false);assert.equal(t.candles.length,1500);
 t.p.onRange(null);t.p.onRange({from:30,to:90});assert.equal(t.timers.size,0);
});

test('an empty or not-older page ends history for this symbol/timeframe', async () => {
 const t=pager({page:()=>[bar(999999999)]});t.p.reset({id:'BINANCE:BTCUSDT',tf:'1m',provider:'BINANCE'});
 assert.equal(await t.p.loadMoreHistoricalData(),false);
 assert.equal(t.p.state.hasMoreHistory,false);
 t.p.onRange({from:1,to:50});assert.equal(t.timers.size,0);
 t.p.reset({id:'BINANCE:ETHUSDT',tf:'1m',provider:'BINANCE'});assert.equal(t.p.state.hasMoreHistory,true);
});

test('cap trims the last page and stops at maxBars', async () => {
 const t=pager({maxBars:1200});t.p.reset({id:'BINANCE:BTCUSDT',tf:'1m',provider:'BINANCE'});
 await t.p.loadMoreHistoricalData();
 assert.equal(t.candles.length,1200);assert.equal(t.p.state.hasMoreHistory,false);
 assert.equal(await t.p.loadMoreHistoricalData(),false);assert.equal(t.calls.length,1);
});

test('reset aborts the pending request and ignores its late reply', async () => {
 let release;const t=pager({page:ctx=>new Promise(r=>{release=()=>r(series(ctx.oldest-60000,1000))})});
 t.p.reset({id:'BINANCE:BTCUSDT',tf:'1m',provider:'BINANCE'});
 const run=t.p.loadMoreHistoricalData();await tick();
 const signal=t.calls[0].signal;
 t.p.reset({id:'BINANCE:BTCUSDT',tf:'5m',provider:'BINANCE'});
 assert.equal(signal.aborted,true);assert.equal(t.p.state.isFetchingHistory,false);
 release();assert.equal(await run,false);assert.deepEqual(t.applied,[]);
 t.p.reset({id:'BIQUOTE:XAUUSD',tf:'1h',provider:'BIQUOTE',pageable:false});
 assert.equal(t.p.state.hasMoreHistory,false);assert.equal(await t.p.loadMoreHistoricalData(),false);
});

test('live bars that arrive during a fetch are kept (merge at apply time)', async () => {
 let release;const t=pager({page:ctx=>new Promise(r=>{release=()=>r(series(ctx.oldest-60000,1000))})});
 t.p.reset({id:'BINANCE:BTCUSDT',tf:'1m',provider:'BINANCE'});
 const run=t.p.loadMoreHistoricalData();await tick();
 t.candles=[...t.candles,bar(100000+500*60,123)]; // live tick opened a new bar meanwhile
 release();await run;
 assert.equal(t.candles.length,1501);assert.equal(t.candles.at(-1).close,123);
 assert.ok(t.candles.every((b,i,a)=>!i||a[i-1].time<b.time));
});

test('errors are retried up to three times, then history stops', async () => {
 const t=pager({page:()=>{throw Error('HTTP 500')}});t.p.reset({id:'BINANCE:BTCUSDT',tf:'1m',provider:'BINANCE'});
 for(let i=0;i<3;i++)await t.p.loadMoreHistoricalData();
 assert.equal(t.p.state.hasMoreHistory,false);assert.equal(t.p.state.isFetchingHistory,false);
});

test('Binance older page falls back to the next REST host with endTime', async () => {
 _resetEndpointMemo();const urls=[];
 const fetch=async u=>{urls.push(u);if(u.startsWith('https://api.binance.com'))return {ok:false,status:451};return {ok:true,json:async()=>[[1699996400000,'1','2','0.5','1.5','10'],[1699999200000,'1','2','0.5','1.5','10']]}};
 const out=await fetchOlderCandles({provider:'BINANCE',id:'BINANCE:BTCUSDT',tf:'1h',oldest:1700000000,deps:{fetch}});
 assert.equal(out.length,2);assert.equal(out[1].isOpen,false);
 assert.match(urls[1],/^https:\/\/data-api\.binance\.vision\/api\/v3\/klines\?symbol=BTCUSDT&interval=1h&endTime=1699999999999&limit=1000$/);
 _resetEndpointMemo();
});

test('Deriv older page uses a separate socket without subscribe and closes it', async () => {
 _resetEndpointMemo();const sockets=[];
 class WS{constructor(url){this.url=url;this.readyState=0;this.sent=[];this.closed=false;sockets.push(this);setImmediate(()=>{if(url.includes('app_id')){this.onclose?.()}else{this.readyState=1;this.onopen?.()}})}
  send(m){this.sent.push(JSON.parse(m));const r=JSON.parse(m);setImmediate(()=>this.onmessage?.({data:JSON.stringify({msg_type:'candles',req_id:r.req_id,candles:[{epoch:r.end-3599-7200,open:1,high:2,low:.5,close:1.5},{epoch:r.end+1-3600,open:1,high:2,low:.5,close:1.5}]})}))}
  close(){this.closed=true}}
 const timers={setTimeout:(f,ms)=>setTimeout(f,ms),clearTimeout:x=>clearTimeout(x)};
 const out=await fetchOlderCandles({provider:'DERIV',id:'BIQUOTE:XAUUSD',tf:'1h',oldest:1700002800,deps:{WebSocket:WS,...timers}});
 assert.equal(sockets.length,2);const msg=sockets[1].sent[0];
 assert.equal(msg.end,1700002799);assert.equal(msg.count,1000);assert.equal(msg.style,'candles');assert.equal(msg.granularity,3600);assert.equal('subscribe' in msg,false);
 assert.equal(sockets[1].closed,true);assert.equal(out.length,2);assert.ok(out.every(b=>b.isOpen===false));
 _resetEndpointMemo();
});

test('a page that adds nothing usable ends history (no endless retries)', async () => {
 const timers=fakeTimers();const candles=series(100000,10);let calls=0;
 const p=createHistoryPager({timers,getCandles:()=>candles,loadPage:async()=>{calls++;return [bar(50001)]},apply:()=>0});
 p.reset({id:'BIQUOTE:EURUSD',tf:'1d',provider:'DERIV'});
 assert.equal(await p.loadMoreHistoricalData(),false);assert.equal(p.state.hasMoreHistory,false);
 assert.equal(await p.loadMoreHistoricalData(),false);assert.equal(calls,1);
});
