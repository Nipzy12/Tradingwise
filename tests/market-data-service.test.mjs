import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planSources,sourceSupport,binanceSymbolFor,derivSymbolFor,biquoteIdFor,DERIV_GRANULARITY,readConfig,normalizeSourceMode,
 binanceKlineRows,parseBinanceKline,derivCandleList,parseDerivOhlc,startMarketFeed,_resetEndpointMemo,DEFAULT_CONFIG} from '../src/market-data-service.js';
import {sourceLabel,menuOptions} from '../src/source-menu.js';
import {normalizeUiPreferences,DEFAULT_UI_PREFS} from '../src/ui-preferences.js';

// ---------- fakes ----------
function fakeClock(){
 let now=0,seq=0;const timers=new Map();
 const add=(fn,ms,every)=>{const id=++seq;timers.set(id,{at:now+ms,fn,every});return id};
 return {
  setTimeout:(fn,ms)=>add(fn,ms,0),clearTimeout:id=>timers.delete(id),setInterval:(fn,ms)=>add(fn,ms,ms),clearInterval:id=>timers.delete(id),
  async advance(ms){const end=now+ms;for(;;){const due=[...timers.entries()].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!due)break;const [id,t]=due;now=t.at;if(t.every)t.at+=t.every;else timers.delete(id);t.fn();await flush()}now=end},
  get pending(){return timers.size}
 };
}
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve()};
function fakeSocketFactory(){
 const sockets=[];
 class FakeWS{constructor(url){this.url=url;this.readyState=0;this.sent=[];this.closed=false;sockets.push(this)}
  send(s){if(this.readyState!==1)throw Error('not open');this.sent.push(JSON.parse(s))}
  close(){if(this.closed)return;this.closed=true;this.readyState=3;queueMicrotask(()=>this.onclose?.({code:1000}))}
  open(){this.readyState=1;this.onopen?.({})}
  msg(o){this.onmessage?.({data:JSON.stringify(o)})}
  drop(){this.readyState=3;this.onclose?.({code:1006})}
 }
 return {FakeWS,sockets};
}
const kline=(t,c,closed=false)=>[t*1000,String(c),String(c+2),String(c-2),String(c+1),'5'];
function fakeFetch(rowsByHost={}){
 const calls=[];
 const fn=async url=>{calls.push(url);const host=new URL(url).host;const rows=rowsByHost[host];if(rows instanceof Error)throw rows;if(rows===451)return {ok:false,status:451,json:async()=>({})};return {ok:true,status:200,json:async()=>rows||[]}};
 fn.calls=calls;return fn;
}
const noGateway={getCandles:async()=>{throw Error('gateway down')},subscribeMarket:()=>()=>{}};
const cfg=(o={})=>({...DEFAULT_CONFIG,...o});

// ---------- mapping & routing ----------
test('symbol mapping: Binance crypto, Deriv frx forex/metals, Biquote gateway ids',()=>{
 assert.equal(binanceSymbolFor('BINANCE:BTCUSDT'),'BTCUSDT');
 assert.equal(binanceSymbolFor('BIQUOTE:BTCUSDT',{market:'Crypto'}),'BTCUSDT');
 assert.equal(binanceSymbolFor('BIQUOTE:BTCUSD',{market:'Crypto'}),null);
 assert.equal(binanceSymbolFor('BIQUOTE:XAUUSD',{market:'Commodity'}),null);
 assert.equal(derivSymbolFor('BIQUOTE:XAUUSD'),'frxXAUUSD');
 assert.equal(derivSymbolFor('BIQUOTE:EURUSD'),'frxEURUSD');
 assert.equal(derivSymbolFor('BIQUOTE:USDJPY'),'frxUSDJPY');
 assert.equal(derivSymbolFor('BIQUOTE:US30'),null);
 assert.equal(derivSymbolFor('CTRADER:1:2'),null);
 assert.equal(biquoteIdFor('BINANCE:BTCUSDT'),'BIQUOTE:BTCUSDT');
 assert.deepEqual([DERIV_GRANULARITY['1m'],DERIV_GRANULARITY['5m'],DERIV_GRANULARITY['15m'],DERIV_GRANULARITY['1h'],DERIV_GRANULARITY['4h'],DERIV_GRANULARITY['1d'],DERIV_GRANULARITY['1w']],[60,300,900,3600,14400,86400,undefined]);
});
test('auto routing: crypto→Binance, forex/gold→Deriv, rest→Biquote; unsupported TF falls back with an honest note',()=>{
 assert.deepEqual(planSources({id:'BINANCE:BTCUSDT',tf:'1h'}).chain,['BINANCE','BIQUOTE']);
 assert.deepEqual(planSources({id:'BIQUOTE:XAUUSD',tf:'15m'}).chain,['DERIV','BIQUOTE']);
 assert.deepEqual(planSources({id:'BIQUOTE:US30',tf:'1h'}).chain,['BIQUOTE']);
 // 1W on Deriv is resampled from 1D; 3m on Biquote is resampled from 1m (timeframe menu, Update 18)
 assert.deepEqual(planSources({id:'BIQUOTE:XAUUSD',tf:'1w'}).chain,['DERIV','BIQUOTE']);
 assert.deepEqual(planSources({id:'BIQUOTE:EURUSD',tf:'3m'}).chain,['DERIV','BIQUOTE']);
 // tick data: Biquote cannot serve it, the note says why
 const t=planSources({id:'BIQUOTE:US30',tf:'100t'});assert.deepEqual(t.chain,[]);assert.match(t.notes[0],/feed ini tidak punya data tick/);
 assert.deepEqual(planSources({id:'BIQUOTE:XAUUSD',tf:'10r'}).chain,['DERIV']);
 assert.deepEqual(planSources({id:'CTRADER:1:2',tf:'1h',mode:'binance'}).chain,['CTRADER']);
});
test('manual routing: chosen source first; impossible choice falls back to Auto with a reason',()=>{
 assert.deepEqual(planSources({id:'BIQUOTE:XAUUSD',tf:'1h',mode:'biquote'}).chain,['BIQUOTE','DERIV']);
 assert.deepEqual(planSources({id:'BINANCE:BTCUSDT',tf:'1h',mode:'biquote'}).chain,['BIQUOTE','BINANCE']);
 const p=planSources({id:'BINANCE:BTCUSDT',tf:'1h',mode:'deriv'});assert.deepEqual(p.chain,['BINANCE','BIQUOTE']);assert.match(p.notes[0],/Feed Forex & Logam: feed ini hanya untuk forex/);
 assert.equal(normalizeSourceMode('nope'),'auto');
 assert.equal(sourceSupport('BINANCE','BIQUOTE:XAUUSD','1h',{market:'Commodity'}).ok,false);
});
test('config: app_id 1089 default, own numeric app id from storage, official public endpoint as second socket',()=>{
 assert.equal(readConfig(null).derivAppId,'1089');
 assert.equal(readConfig({getItem:()=> '123456'}).derivAppId,'123456');
 assert.equal(readConfig({getItem:()=> 'evil"'}).derivAppId,'1089');
 assert.ok(DEFAULT_CONFIG.derivSockets[1].startsWith('wss://api.derivws.com/'));
 assert.equal(DEFAULT_CONFIG.reconnectMs,3000);
});

// ---------- parsing ----------
test('parsers: Binance kline rows + stream, Deriv candles + ohlc (string prices), wrong symbol/TF ignored',()=>{
 const rows=binanceKlineRows([kline(60,100),kline(120,101)],'1m',125_000);assert.equal(rows.length,2);assert.equal(rows[0].isOpen,false);assert.equal(rows[1].isOpen,true);
 const k={e:'kline',s:'BTCUSDT',k:{t:120000,i:'1m',o:'1',h:'3',l:'0.5',c:'2',v:'7',x:true}};
 assert.deepEqual(parseBinanceKline(k,'BTCUSDT','1m'),{time:120,open:1,high:3,low:0.5,close:2,volume:7,isOpen:false});
 assert.equal(parseBinanceKline(k,'ETHUSDT','1m'),null);assert.equal(parseBinanceKline(k,'BTCUSDT','5m'),null);
 const c=derivCandleList([{epoch:7200,open:2,high:3,low:1,close:2.5},{epoch:3600,open:1,high:2,low:1,close:2}],3600,1e12);assert.deepEqual(c.map(x=>x.time),[3600,7200]);
 const o={close:'3784.10',epoch:1000,granularity:60,high:'3785',id:'x',low:'3783',open:'3784',open_time:960,pip_size:2,symbol:'frxXAUUSD'};
 assert.deepEqual(parseDerivOhlc(o,'frxXAUUSD',60),{time:960,open:3784,high:3785,low:3783,close:3784.1,volume:0,isOpen:true});
 assert.equal(parseDerivOhlc(o,'frxEURUSD',60),null);assert.equal(parseDerivOhlc({...o,granularity:300},'frxXAUUSD',60),null);
 assert.equal(parseDerivOhlc({...o,close:'NaN'},'frxXAUUSD',60),null);
});

// ---------- live feeds with fakes ----------
test('Binance: REST mirror fallback after 451, WS open → ready, kline updates, stop closes socket and ignores late messages',async()=>{
 _resetEndpointMemo();const clock=fakeClock(),{FakeWS,sockets}=fakeSocketFactory();
 const fetch=fakeFetch({'api.binance.com':451,'data-api.binance.vision':[kline(60,100),kline(120,101)]});
 const feed=startMarketFeed({id:'BINANCE:BTCUSDT',tf:'1m',gateway:noGateway,deps:{WebSocket:FakeWS,fetch,...clock},config:cfg()});
 await flush();await flush();
 assert.equal(sockets.length,1);assert.equal(sockets[0].url,'wss://stream.binance.com:9443/ws/btcusdt@kline_1m');
 sockets[0].open();const r=await feed.ready;
 assert.equal(r.provider,'BINANCE');assert.equal(r.candles.length,2);assert.equal(fetch.calls.length,2);
 const got=[],st=[];feed.listen({candle:b=>got.push(b),status:s=>st.push(s)});
 assert.deepEqual(st,['connected']); // buffered status replayed
 sockets[0].msg({e:'kline',s:'BTCUSDT',k:{t:180000,i:'1m',o:'1',h:'2',l:'1',c:'2',v:'1',x:false}});
 assert.equal(got.length,1);
 feed.stop();assert.equal(sockets[0].closed,true);
 sockets[0].onmessage?.({data:JSON.stringify({e:'kline',s:'BTCUSDT',k:{t:240000,i:'1m',o:'1',h:'2',l:'1',c:'2',v:'1',x:false}})});
 assert.equal(got.length,1);assert.equal(clock.pending,0);
});
test('Binance: drop → status reconnecting → new socket after exactly 3 s; first-open failure on all streams → Biquote fallback',async()=>{
 _resetEndpointMemo();let clock=fakeClock(),f=fakeSocketFactory();
 const fetch=fakeFetch({'api.binance.com':[kline(60,100)]});
 const feed=startMarketFeed({id:'BINANCE:BTCUSDT',tf:'1m',gateway:noGateway,deps:{WebSocket:f.FakeWS,fetch,...clock},config:cfg()});
 await flush();f.sockets[0].open();await feed.ready;const st=[];feed.listen({status:s=>st.push(s),candle:()=>{}});
 f.sockets[0].drop();assert.equal(st.at(-1),'reconnecting');
 await clock.advance(2999);assert.equal(f.sockets.length,1);
 await clock.advance(1);assert.equal(f.sockets.length,2);
 f.sockets[1].open();assert.equal(st.at(-1),'connected');feed.stop();
 // all stream endpoints time out → gateway Biquote
 _resetEndpointMemo();clock=fakeClock();f=fakeSocketFactory();
 const gw={getCandles:async(id,tf)=>({candles:[{time:60,open:1,high:1,low:1,close:1}],source:'rest',note:'gw '+id}),subscribeMarket:(id,tf,onC,onS)=>{onS('connected');return ()=>{gw.cancelled=true}}};
 const feed2=startMarketFeed({id:'BINANCE:BTCUSDT',tf:'1m',gateway:gw,deps:{WebSocket:f.FakeWS,fetch,...clock},config:cfg()});
 await flush();await clock.advance(5000);await clock.advance(5000);
 const r=await feed2.ready;assert.equal(r.provider,'BIQUOTE');assert.equal(r.note,'gw BIQUOTE:BTCUSDT');assert.equal(r.fallback,true);assert.match(r.notes.join(),/Feed crypto WebSocket gagal/);
 assert.equal(f.sockets.length,2);assert.ok(f.sockets.every(s=>s.closed));
 feed2.stop();assert.equal(gw.cancelled,true);
});
test('Deriv: candles then ohlc, stale req_id ignored, forget + close on stop',async()=>{
 _resetEndpointMemo();const clock=fakeClock(),{FakeWS,sockets}=fakeSocketFactory();
 const feed=startMarketFeed({id:'BIQUOTE:XAUUSD',tf:'1m',gateway:noGateway,deps:{WebSocket:FakeWS,fetch:fakeFetch(),...clock},config:cfg()});
 await flush();const ws=sockets[0];assert.match(ws.url,/ws\.derivws\.com\/websockets\/v3\?app_id=1089/);ws.open();
 const req=ws.sent[0];assert.deepEqual({s:req.ticks_history,st:req.style,g:req.granularity,c:req.count,sub:req.subscribe},{s:'frxXAUUSD',st:'candles',g:60,c:500,sub:1});
 ws.msg({msg_type:'candles',req_id:999,candles:[{epoch:1,open:9,high:9,low:9,close:9}]}); // stale
 ws.msg({msg_type:'candles',req_id:req.req_id,subscription:{id:'sub-1'},candles:[{epoch:60,open:1,high:2,low:1,close:2},{epoch:120,open:2,high:3,low:2,close:3}]});
 const r=await feed.ready;assert.equal(r.provider,'DERIV');assert.equal(r.marketState,'open');assert.deepEqual(r.candles.map(c=>c.time),[60,120]);
 const got=[];feed.listen({candle:b=>got.push(b),status:()=>{}});
 ws.msg({msg_type:'ohlc',subscription:{id:'sub-1'},ohlc:{symbol:'frxXAUUSD',granularity:60,open_time:120,open:'2',high:'3.5',low:'2',close:'3.4',epoch:150}});
 ws.msg({msg_type:'ohlc',ohlc:{symbol:'frxEURUSD',granularity:60,open_time:120,open:'1',high:'1',low:'1',close:'1'}});
 assert.equal(got.length,1);assert.equal(got[0].close,3.4);
 feed.stop();assert.deepEqual(ws.sent.at(-1),{forget:'sub-1'});assert.equal(ws.closed,true);assert.equal(clock.pending,0);
});
test('Deriv weekend: MarketIsClosed on subscribe → history re-requested without subscribe, closed state, socket closed, no ticks',async()=>{
 _resetEndpointMemo();const clock=fakeClock(),{FakeWS,sockets}=fakeSocketFactory();
 const feed=startMarketFeed({id:'BIQUOTE:EURUSD',tf:'1h',gateway:noGateway,deps:{WebSocket:FakeWS,fetch:fakeFetch(),...clock},config:cfg()});
 await flush();const ws=sockets[0];ws.open();
 ws.msg({msg_type:'candles',req_id:ws.sent[0].req_id,echo_req:{...ws.sent[0]},error:{code:'MarketIsClosed',message:'This market is presently closed.'}});
 const second=ws.sent[1];assert.equal(second.subscribe,undefined);assert.equal(second.count,500);
 ws.msg({msg_type:'candles',req_id:second.req_id,candles:[{epoch:3600,open:1.08,high:1.09,low:1.07,close:1.085}]});
 const r=await feed.ready;assert.equal(r.marketState,'closed');assert.match(r.note,/tutup/);
 const st=[];feed.listen({status:s=>st.push(s),candle:()=>assert.fail('no ticks when closed')});
 assert.deepEqual(st,['closed']);await flush();assert.equal(ws.closed,true);
 await clock.advance(10_000);assert.equal(sockets.length,1,'closed market must not reconnect');
 feed.stop();
});
test('Deriv: legacy endpoint unreachable → official public endpoint; Deriv error before data → Biquote',async()=>{
 _resetEndpointMemo();const clock=fakeClock(),{FakeWS,sockets}=fakeSocketFactory();
 const gw={getCandles:async()=>({candles:[{time:60,open:1,high:1,low:1,close:1}],source:'rest'}),subscribeMarket:()=>()=>{}};
 const feed=startMarketFeed({id:'BIQUOTE:XAUUSD',tf:'4h',gateway:gw,deps:{WebSocket:FakeWS,fetch:fakeFetch(),...clock},config:cfg()});
 await flush();sockets[0].drop();await flush();
 assert.equal(sockets.length,2);assert.equal(sockets[1].url,'wss://api.derivws.com/trading/v1/options/ws/public');
 sockets[1].open();assert.equal(sockets[1].sent[0].granularity,14400);
 sockets[1].msg({msg_type:'candles',req_id:sockets[1].sent[0].req_id,error:{code:'InvalidSymbol',message:'Symbol invalid'}});
 const r=await feed.ready;assert.equal(r.provider,'BIQUOTE');assert.match(r.notes.join(),/Feed forex: Symbol invalid/);
 feed.stop();
});
test('stale guard: stopping during history load never resolves into the chart, buffered events are dropped',async()=>{
 _resetEndpointMemo();const clock=fakeClock(),{FakeWS,sockets}=fakeSocketFactory();
 const feed=startMarketFeed({id:'BIQUOTE:XAUUSD',tf:'1h',gateway:noGateway,deps:{WebSocket:FakeWS,fetch:fakeFetch(),...clock},config:cfg()});
 await flush();sockets[0].open();feed.stop();
 await assert.rejects(feed.ready,e=>e.aborted===true);
 assert.equal(sockets[0].closed,true);
 sockets[0].onmessage?.({data:JSON.stringify({msg_type:'candles',req_id:1,candles:[{epoch:60,open:1,high:1,low:1,close:1}]})});
 await clock.advance(20_000);assert.equal(sockets.length,1);
});

// ---------- label, menu, prefs, wiring ----------
test('label + menu model: status only (provider hidden), neutral feed labels; disabled options carry a reason',()=>{
 assert.deepEqual(sourceLabel({source:'BINANCE',status:'connected'}),{text:'• LIVE',live:true,closed:false,state:'live'});
 assert.equal(sourceLabel({source:'DERIV',status:'closed'}).text,'• TUTUP');
 assert.equal(sourceLabel({source:'BIQUOTE',status:'disconnected'}).text,'• LIVE');
 assert.equal(sourceLabel({source:'DERIV',status:'reconnecting'}).live,false);
 const opts=menuOptions({id:'BIQUOTE:XAUUSD',tf:'5s',info:{market:'Commodity'},mode:'auto',active:'DERIV'});
 assert.deepEqual(opts.map(o=>o.mode),['auto','binance','deriv','biquote']);
 assert.equal(opts.find(o=>o.mode==='biquote').ok,false);assert.match(opts.find(o=>o.mode==='biquote').detail,/tick\/detik/);
 assert.equal(opts[0].selected,true);assert.equal(opts[0].detail,'→ Feed Forex & Logam');
 for(const o of opts)assert.doesNotMatch(o.label+' '+o.detail,/Binance|Deriv|Biquote/i,'provider name hidden: '+o.mode);
 assert.deepEqual(menuOptions({id:'CTRADER:1:2',tf:'1h',mode:'auto'}),[]);
});
test('UI prefs persist dataSource; app wiring closes sockets on pagehide and uses series.update for live candles',()=>{
 assert.equal(DEFAULT_UI_PREFS.dataSource,'auto');
 assert.equal(normalizeUiPreferences({dataSource:'deriv'}).dataSource,'deriv');
 assert.equal(normalizeUiPreferences({dataSource:'x'}).dataSource,'auto');
 const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8'),chart=readFileSync(new URL('../src/chart.js',import.meta.url),'utf8'),html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(app,/addEventListener\('pagehide',\(\)=>stopSocket\(\)\)/);
 assert.match(app,/chart\.updateLast\(\)/);
 assert.match(chart,/this\.main\.update\(d\)/);
 assert.ok(html.includes('src/market-source.css'));
 const svc=readFileSync(new URL('../src/market-data-service.js',import.meta.url),'utf8');
 assert.doesNotMatch(svc,/tradingview/i);
});
