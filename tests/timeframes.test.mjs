import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeTf,parseTf,tfSeconds,bucketStart,bucketEnd,planBase,shortLabel,fullLabel,validateCustom,groupedTimeframes,TF_GROUPS,DEFAULT_PINNED,isSyntheticTf,isStreamTf} from '../src/timeframes.js';
import {resampleCandles,BucketAggregator,SecondBucketer,TickCounter,RangeBuilder,buildFromTicks,createTickBuilder,SYNTHETIC_T0} from '../src/tf-aggregate.js';
import {normalizeUiPreferences,toggleFavorite,addCustomTimeframe,removeCustomTimeframe,toggleTfGroup,DEFAULT_UI_PREFS} from '../src/ui-preferences.js';
import {normalizeVisibleTimeframes,visibleOnTimeframe} from '../src/drawing-model.js';
import {routeFor,sourceSupport,tfAvailability,canPageHistory,historyAlign,startMarketFeed,fetchOlderCandles,_resetEndpointMemo,DEFAULT_CONFIG,binanceTickSize,derivPipToTickSize,binanceTradeRows,parseBinanceTrade,derivTickHistory} from '../src/market-data-service.js';
import {tickToCandle} from '../src/market.js';
import {validateToolArgs as validateArgs} from '../src/ai-agent.js';
import {timeframeMenuHtml,toolbarHtml} from '../src/timeframe-menu.js';

const utc=(y,m,d,h=0,mi=0,s=0)=>Date.UTC(y,m-1,d,h,mi,s)/1000;
const bar=(time,o,h,l,c,v=1,isOpen=false)=>({time,open:o,high:h,low:l,close:c,volume:v,isOpen});

test('registry: groups, canonical ids, legacy ids and custom input',()=>{
 assert.deepEqual(TF_GROUPS.map(g=>g.label),['TICK','DETIK','MENIT','JAM','HARI','RENTANG']);
 assert.deepEqual(TF_GROUPS.find(g=>g.id==='minute').items,['1m','2m','3m','5m','15m','30m','45m']);
 assert.deepEqual(TF_GROUPS.find(g=>g.id==='day').items,['1d','1w','1mo','3mo','6mo','12mo']);
 // old toolbar / workspace ids
 assert.equal(normalizeTf('1H'),'1h');assert.equal(normalizeTf('4H'),'4h');assert.equal(normalizeTf('D'),'1d');assert.equal(normalizeTf('1D'),'1d');assert.equal(normalizeTf('W'),'1w');
 // m = minutes, M / mo = months
 assert.equal(normalizeTf('3m'),'3m');assert.equal(normalizeTf('3M'),'3mo');assert.equal(normalizeTf('1M'),'1mo');assert.equal(normalizeTf('12mo'),'12mo');
 // custom input
 assert.equal(normalizeTf('10m'),'10m');assert.equal(normalizeTf(' 6h '),'6h');assert.equal(normalizeTf('2d'),'2d');assert.equal(normalizeTf('20s'),'20s');assert.equal(normalizeTf('50T'),'50t');assert.equal(normalizeTf('5R'),'5r');
 for(const bad of ['','0m','99h','60s','13M','abc','1x','5','m5','1000000t',null,42])assert.equal(normalizeTf(bad),null,String(bad));
 const p=parseTf('45m');assert.equal(p.kind,'time');assert.equal(p.seconds,2700);assert.equal(p.group,'minute');
 assert.equal(parseTf('100t').kind,'tick');assert.equal(parseTf('10r').kind,'range');assert.equal(parseTf('5s').kind,'second');assert.equal(parseTf('3mo').kind,'month');
 assert.equal(isSyntheticTf('100t'),true);assert.equal(isSyntheticTf('5s'),false);assert.equal(isStreamTf('5s'),true);assert.equal(isStreamTf('45m'),false);
 assert.equal(tfSeconds('1w'),604800);assert.equal(tfSeconds('1t'),null);
 assert.deepEqual(['1m','1h','4h','1d','1w','1mo','3mo','100t','10r','5s'].map(shortLabel),['1m','1H','4H','D','W','1M','3M','100T','10R','5s']);
 assert.equal(fullLabel('45m'),'45 menit');assert.equal(fullLabel('1000t'),'1000 tick');assert.equal(fullLabel('6mo'),'6 bulan');
 assert.deepEqual(DEFAULT_PINNED,['5m','15m','1h','4h','1d']);
});
test('custom intervals: validation, category placement',()=>{
 assert.deepEqual(validateCustom('10m'),{ok:true,id:'10m'});
 assert.equal(validateCustom('45m').ok,false,'built-in');assert.match(validateCustom('45m').error,/sudah ada/);
 assert.equal(validateCustom('10m',['10m']).ok,false);assert.match(validateCustom('zz').error,/Contoh/);
 const g=groupedTimeframes(['10m','6h','2d','20s','50t','5r','2mo','bad']);
 const by=id=>g.find(x=>x.id===id);
 assert.deepEqual(by('minute').items,['1m','2m','3m','5m','10m','15m','30m','45m']);assert.deepEqual(by('minute').custom,['10m']);
 assert.deepEqual(by('hour').items,['1h','2h','3h','4h','6h']);
 assert.deepEqual(by('day').items,['1d','2d','1w','1mo','2mo','3mo','6mo','12mo']);
 assert.ok(by('second').items.includes('20s')&&by('tick').items.includes('50t')&&by('range').items.includes('5r'));
});
test('bucket alignment: epoch minutes/hours, Monday weeks, calendar months',()=>{
 assert.equal(bucketStart(utc(2026,12,7,10,50),'45m'),Math.floor(utc(2026,12,7,10,50)/2700)*2700);
 assert.equal(bucketStart(utc(2026,12,7,4,59),'3h'),utc(2026,12,7,3));
 assert.equal(bucketStart(utc(2026,12,9,13),'1w'),utc(2026,12,7),'Wednesday -> Monday 7 Dec 2026');
 assert.equal(bucketStart(utc(2026,12,6,23,59),'1w'),utc(2026,11,30),'Sunday belongs to the previous Monday');
 assert.equal(bucketStart(utc(2026,12,7),'1mo'),utc(2026,12,1));
 assert.equal(bucketStart(utc(2026,8,15),'3mo'),utc(2026,7,1));assert.equal(bucketStart(utc(2026,5,15),'6mo'),utc(2026,1,1));assert.equal(bucketStart(utc(2026,12,31),'12mo'),utc(2026,1,1));
 assert.equal(bucketEnd(utc(2026,2,10),'1mo'),utc(2026,3,1));assert.equal(bucketEnd(utc(2026,11,10),'3mo'),utc(2027,1,1));
 assert.equal(bucketStart(utc(2026,12,7,0,0,7),'5s'),utc(2026,12,7,0,0,5));
 assert.equal(bucketStart(5,'10t'),null);
});
test('planBase: native first, else largest nesting base; multi-day natives never used as a base',()=>{
 const bin=['1s','1m','3m','5m','15m','30m','1h','2h','4h','6h','8h','12h','1d','3d','1w','1mo'];
 assert.deepEqual(planBase('6h',bin),{base:'6h',native:true,ratio:1});
 assert.deepEqual(planBase('45m',bin),{base:'15m',native:false,ratio:3});
 assert.deepEqual(planBase('3h',bin),{base:'1h',native:false,ratio:3});
 assert.equal(planBase('3mo',bin).base,'1mo');assert.equal(planBase('5s',bin).base,'1s');
 assert.equal(planBase('6d',bin).base,'1d','3d is offset on Binance, so 6d comes from 1d');
 const deriv=['1m','2m','3m','5m','10m','15m','30m','1h','2h','4h','8h','1d'];
 assert.equal(planBase('1w',deriv).base,'1d');assert.equal(planBase('1mo',deriv).base,'1d');assert.equal(planBase('6h',deriv).base,'2h');
 assert.equal(planBase('7m',['5m','15m']),null);
 assert.equal(planBase('10t',bin),null);
});
test('resampler: 45m from 15m, partial first bucket dropped only on request',()=>{
 const t0=Math.floor(utc(2026,12,7,9)/2700)*2700; // a 45m boundary
 const base=[bar(t0-900,1,2,0.5,1.5),bar(t0,10,11,9,10.5),bar(t0+900,10.5,12,10,11),bar(t0+1800,11,11.5,8,9,2,false),bar(t0+2700,9,9.5,8.5,9.2,1,true)];
 const all=resampleCandles(base,'45m');assert.deepEqual(all.map(b=>b.time),[t0-2700,t0,t0+2700]);
 const full=resampleCandles(base,'45m',{dropPartialFirst:true});assert.deepEqual(full.map(b=>b.time),[t0,t0+2700]);
 assert.deepEqual(full[0],{time:t0,open:10,high:12,low:8,close:9,volume:4,isOpen:false});
 assert.equal(full[1].isOpen,true);
 // a page that starts exactly on a bucket keeps its first bucket
 assert.equal(resampleCandles(base.slice(1),'45m',{dropPartialFirst:true})[0].time,t0);
});
test('resampler: hours, Monday weeks from 1D, calendar months from 1D and from 1M',()=>{
 const days=[];for(let d=1;d<=40;d++){const t=utc(2026,11,d);days.push(bar(t,d,d+1,d-1,d+0.5))} // 1 Nov .. 10 Dec 2026
 const weeks=resampleCandles(days,'1w');
 assert.equal(weeks[0].time,utc(2026,10,26),'1 Nov 2026 is a Sunday -> week of Mon 26 Oct');
 assert.equal(weeks[1].time,utc(2026,11,2));assert.equal(weeks[1].open,2);assert.equal(weeks[1].close,8.5);assert.equal(weeks[1].high,9);
 const months=resampleCandles(days,'1mo');assert.deepEqual(months.map(b=>b.time),[utc(2026,11,1),utc(2026,12,1)]);
 assert.equal(months[0].close,30.5);assert.equal(months[1].open,31);
 const monthly=[];for(let m=1;m<=12;m++)monthly.push(bar(utc(2026,m,1),m,m+5,m-0.5,m+1,10));
 const q=resampleCandles(monthly,'3mo');assert.deepEqual(q.map(b=>b.time),[utc(2026,1,1),utc(2026,4,1),utc(2026,7,1),utc(2026,10,1)]);
 assert.deepEqual([q[0].open,q[0].high,q[0].low,q[0].close,q[0].volume],[1,8,0.5,4,30]);
 assert.equal(resampleCandles(monthly,'12mo').length,1);
 const hours=[];for(let h=0;h<7;h++)hours.push(bar(utc(2026,12,7,h),h,h+1,h-1,h));
 assert.deepEqual(resampleCandles(hours,'3h').map(b=>b.time),[utc(2026,12,7,0),utc(2026,12,7,3),utc(2026,12,7,6)]);
});
test('live aggregation: base updates rebuild the forming bucket, new bucket starts fresh, late candles ignored',()=>{
 const t0=utc(2026,12,7,9); // 3h boundary
 const agg=new BucketAggregator('3h');
 agg.seed([bar(t0-3600,1,1,1,1),bar(t0,10,12,9,11,5),bar(t0+3600,11,13,10,12,3,true)]);
 let b=agg.push(bar(t0+3600,11,14,10,13.5,4,true));
 assert.deepEqual(b,{time:t0,open:10,high:14,low:9,close:13.5,volume:9,isOpen:true},'same base time replaces its part');
 b=agg.push(bar(t0+7200,13.5,13.6,7,8,1,true));assert.equal(b.low,7);assert.equal(b.volume,10);
 assert.equal(agg.push(bar(t0-3600,1,1,1,1)),null,'older bucket ignored');
 b=agg.push(bar(t0+10800,8,8,8,8,1,true));assert.deepEqual([b.time,b.open,b.volume],[t0+10800,8,1]);
});
test('second bucketer: floor(epoch/N)*N, fractional times, tick volume',()=>{
 const s=new SecondBucketer(5,{tickVolume:true});
 const bars=buildFromTicks(s,[{time:100.2,price:10},{time:101.9,price:12},{time:104.99,price:9},{time:105,price:11},{time:111,price:10}]);
 assert.deepEqual(bars.map(b=>[b.time,b.open,b.high,b.low,b.close,b.volume]),[[100,10,12,9,9,3],[105,11,11,11,11,1],[110,10,10,10,10,1]]);
 assert.equal(bars[0].isOpen,false);assert.equal(bars[2].isOpen,true);assert.equal(s.count,5);
 assert.deepEqual(s.push({time:90,price:1}),[],'late tick ignored');
});
test('tick counter: N ticks per bar on sequential synthetic times, real time kept',()=>{
 const c=new TickCounter(3);
 const ticks=[1,2,3,4,5,6,7].map((p,i)=>({time:1796580000+i*0.5,price:p,volume:0.1}));
 const bars=buildFromTicks(c,ticks);
 assert.deepEqual(bars.map(b=>b.time),[SYNTHETIC_T0,SYNTHETIC_T0+1,SYNTHETIC_T0+2]);
 assert.deepEqual(bars.map(b=>[b.open,b.high,b.low,b.close,b.ticks]),[[1,3,1,3,3],[4,6,4,6,3],[7,7,7,7,1]]);
 assert.equal(bars[0].realTime,1796580000);assert.equal(bars[1].realTime,1796580001.5);
 assert.equal(bars[0].isOpen,false);assert.equal(bars[2].isOpen,true);
 assert.ok(Math.abs(bars[0].volume-0.3)<1e-9);
 // identical real times never collide on the axis
 const same=buildFromTicks(new TickCounter(1),[{time:5,price:1},{time:5,price:2}]);assert.deepEqual(same.map(b=>b.time),[SYNTHETIC_T0,SYNTHETIC_T0+1]);
});
test('range builder: each finished bar spans exactly N x tickSize, gaps create intermediate bars',()=>{
 const r=new RangeBuilder(10,0.01); // 0.10 range
 const bars=buildFromTicks(r,[{time:1,price:100},{time:2,price:100.05},{time:3,price:100.12},{time:4,price:100.15},{time:5,price:99.9}]);
 const done=bars.filter(b=>!b.isOpen);
 for(const b of done)assert.ok(Math.abs(b.high-b.low-0.1)<1e-9,'finished range = 0.10');
 assert.deepEqual([done[0].open,done[0].low,done[0].high,done[0].close],[100,100,100.1,100.1]);
 assert.equal(bars[1].open,100.1,'next bar opens at the boundary');
 assert.ok(bars.every((b,i)=>i===0||b.time===bars[i-1].time+1),'sequential synthetic times');
 const last=bars.at(-1);assert.equal(last.isOpen,true);assert.equal(last.close,99.9);
 assert.throws(()=>new RangeBuilder(10,0));
 assert.equal(createTickBuilder('100t').constructor.name,'TickCounter');assert.equal(createTickBuilder('5s').constructor.name,'SecondBucketer');
 assert.throws(()=>createTickBuilder('10r',{}),/tickSize/);
});
test('pin prefs: default pins = old toolbar, migration of old ids, custom add/remove, collapsed groups',()=>{
 assert.deepEqual(DEFAULT_UI_PREFS.favorites.timeframes,['5m','15m','1h','4h','1d']);
 const migrated=normalizeUiPreferences({favorites:{timeframes:['1H','D','W','15m','15m','bogus']}});
 assert.deepEqual(migrated.favorites.timeframes,['1h','1d','1w','15m']);
 let p=toggleFavorite(normalizeUiPreferences(),'timeframes','45m');assert.ok(p.favorites.timeframes.includes('45m'));
 p=toggleFavorite(p,'timeframes','4H');assert.equal(p.favorites.timeframes.includes('4h'),false,'old id unpins the canonical one');
 p=addCustomTimeframe(p,'10m');p=toggleFavorite(p,'timeframes','10m');assert.deepEqual(p.customTimeframes,['10m']);
 p=removeCustomTimeframe(p,'10m');assert.deepEqual(p.customTimeframes,[]);assert.equal(p.favorites.timeframes.includes('10m'),false);
 p=toggleTfGroup(toggleTfGroup(p,'tick'),'range');assert.deepEqual(p.tfCollapsed,['tick','range']);p=toggleTfGroup(p,'tick');assert.deepEqual(p.tfCollapsed,['range']);
 assert.deepEqual(normalizeUiPreferences({tfCollapsed:['tick','x'],customTimeframes:['45m','7m','x']}).customTimeframes,['7m']);
});
test('drawings: visibleTimeframes accept new and old ids; AI set_timeframe accepts new ids',()=>{
 assert.deepEqual(normalizeVisibleTimeframes(['1H','45m','3mo','bogus']),['1h','45m','3mo']);
 assert.equal(visibleOnTimeframe({visibleTimeframes:['1h']},'1H'),true);assert.equal(visibleOnTimeframe({visibleTimeframes:['1h']},'45m'),false);
 assert.deepEqual(validateArgs('set_timeframe',{timeframe:'45m'}),{timeframe:'45m'});
 assert.deepEqual(validateArgs('set_timeframe',{timeframe:'4H'}),{timeframe:'4h'});
 assert.deepEqual(validateArgs('set_timeframe',{timeframe:'100t'}),{timeframe:'100t'});
 assert.throws(()=>validateArgs('set_timeframe',{timeframe:'99h'}));
});
test('routing per source: native / resample / ticks, honest reasons, paging rules',()=>{
 assert.deepEqual(routeFor('BINANCE','45m'),{how:'resample',base:'15m',ratio:3});
 assert.equal(routeFor('BINANCE','1mo').how,'native');assert.equal(routeFor('BINANCE','5s').base,'1s');
 assert.equal(routeFor('DERIV','1w').base,'1d');assert.equal(routeFor('DERIV','5s').how,'ticks');assert.equal(routeFor('DERIV','8h').how,'native');
 assert.equal(routeFor('BIQUOTE','100t'),null);assert.equal(routeFor('BIQUOTE','2h').base,'1h');
 assert.match(sourceSupport('BIQUOTE','BIQUOTE:XAUUSD','1s').reason,/tick\/detik/);
 assert.equal(tfAvailability({id:'BIQUOTE:US30',tf:'10r'}).ok,false);assert.equal(tfAvailability({id:'BINANCE:BTCUSDT',tf:'10r'}).ok,true);
 assert.equal(tfAvailability({id:'CTRADER:1:2',tf:'1t'}).ok,false);assert.equal(tfAvailability({id:'CTRADER:1:2',tf:'45m'}).ok,true);
 assert.equal(canPageHistory('BINANCE','45m'),true);assert.equal(canPageHistory('BINANCE','1s'),true);
 assert.equal(canPageHistory('BINANCE','100t'),false);assert.equal(canPageHistory('DERIV','5s'),false);assert.equal(canPageHistory('DERIV','10r'),false);
 assert.equal(historyAlign('DERIV','1h'),3600);assert.equal(historyAlign('DERIV','1w'),0);
});
test('parsers: Binance tickSize / trades, Deriv pip size / tick history',()=>{
 assert.equal(binanceTickSize({symbols:[{symbol:'BTCUSDT',filters:[{filterType:'PRICE_FILTER',tickSize:'0.01000000'}]}]},'BTCUSDT'),0.01);
 assert.equal(derivPipToTickSize(5),0.00001);assert.equal(derivPipToTickSize(0.01),0.01);assert.equal(derivPipToTickSize(undefined),null);
 assert.deepEqual(binanceTradeRows([{id:2,price:'10',qty:'0.5',time:2000},{id:1,price:'9',qty:'1',time:1000}]).map(t=>t.id),[1,2]);
 assert.deepEqual(parseBinanceTrade({e:'trade',s:'BTCUSDT',t:7,p:'101.5',q:'0.2',T:1500},'BTCUSDT'),{id:7,time:1.5,price:101.5,volume:0.2});
 assert.equal(parseBinanceTrade({e:'trade',s:'ETHUSDT',t:7,p:'1',q:'1',T:1},'BTCUSDT'),null);
 assert.deepEqual(derivTickHistory({prices:[1.1,'1.2'],times:[10,11]}),[{time:10,price:1.1,volume:0},{time:11,price:1.2,volume:0}]);
});
test('gateway ticks bucket into aggregated intervals; tick/range intervals ignore them',()=>{
 const t=utc(2026,12,9,10);
 assert.equal(tickToCandle({time:t,price:5},null,'1w').time,utc(2026,12,7));
 assert.equal(tickToCandle({time:t+60,price:5},null,'45m').time,Math.floor((t+60)/2700)*2700);
 assert.equal(tickToCandle({time:t,price:5},null,'3mo').time,utc(2026,10,1));
 assert.equal(tickToCandle({time:t,price:5},null,'100t'),null);
});

// ---------- feeds with fake sockets ----------
const flush=async()=>{for(let i=0;i<10;i++)await Promise.resolve()};
function fakeClock(){let seq=0;const timers=new Map();return {setTimeout:(fn,ms)=>{const id=++seq;timers.set(id,fn);return id},clearTimeout:id=>timers.delete(id),setInterval:()=>++seq,clearInterval:()=>{}}}
function sockets(){const list=[];class WS{constructor(url){this.url=url;this.readyState=0;this.sent=[];list.push(this)}send(s){this.sent.push(JSON.parse(s))}close(){this.readyState=3}open(){this.readyState=1;this.onopen?.({})}msg(o){this.onmessage?.({data:JSON.stringify(o)})}}return {WS,list}}
const json=v=>({ok:true,status:200,json:async()=>v});
const cfg={...DEFAULT_CONFIG,binanceRest:['https://data-api.binance.vision'],binanceStream:['wss://data-stream.binance.vision:443']};
const noGateway={getCandles:async()=>{throw Error('gateway down')},subscribeMarket:()=>()=>{}};

test('feed 45m on Binance: requests 15m klines, aggregates history and live 15m candles',async()=>{
 _resetEndpointMemo();const {WS,list}=sockets();const calls=[];
 const t0=Math.floor(utc(2026,12,7,9)/2700)*2700;
 const rows=[];for(let i=-1;i<6;i++){const t=t0+i*900;rows.push([t*1000,'1','9','0.5',String(2+i),'3',(t+899)*1000+999])}
 const fetch=async url=>{calls.push(url);return json(rows)};
 const feed=startMarketFeed({id:'BINANCE:BTCUSDT',tf:'45m',gateway:noGateway,deps:{WebSocket:WS,fetch,...fakeClock()},config:cfg});
 await flush();assert.match(calls[0],/interval=15m/);assert.match(list[0].url,/@kline_15m$/);
 list[0].open();const r=await feed.ready;
 assert.equal(r.aggregated,true);assert.equal(r.base,'15m');assert.match(r.note,/diagregasi dari 15m/);
 assert.deepEqual(r.candles.map(c=>c.time),[t0-2700,t0,t0+2700],'page shorter than the limit keeps its first bucket');
 assert.equal(r.candles[1].close,4);assert.equal(r.candles[1].volume,9);
 const got=[];feed.listen({candle:b=>got.push(b),status:()=>{}});
 list[0].msg({e:'kline',s:'BTCUSDT',k:{t:(t0+5*900)*1000,i:'15m',o:'4',h:'9',l:'4',c:'8',v:'2',x:false}});
 assert.equal(got.length,1);assert.equal(got[0].time,t0+2700);assert.equal(got[0].high,9);assert.equal(got[0].close,8);assert.equal(got[0].volume,8);
 feed.stop();
});
test('feed 100 ticks on Binance: seeded from /api/v3/trades, live @trade deduped by id',async()=>{
 _resetEndpointMemo();const {WS,list}=sockets();const calls=[];
 const trades=[];for(let i=1;i<=250;i++)trades.push({id:i,price:String(100+i/100),qty:'0.01',time:1796580000000+i*10});
 const fetch=async url=>{calls.push(url);return json(trades)};
 const feed=startMarketFeed({id:'BINANCE:BTCUSDT',tf:'100t',gateway:noGateway,deps:{WebSocket:WS,fetch,...fakeClock()},config:cfg});
 await flush();assert.match(calls[0],/\/api\/v3\/trades\?symbol=BTCUSDT&limit=1000/);assert.match(list[0].url,/btcusdt@trade$/);
 list[0].open();const r=await feed.ready;
 assert.equal(r.stream,true);assert.equal(r.collected,250);assert.equal(r.candles.length,3);assert.equal(r.candles[0].time,SYNTHETIC_T0);assert.equal(r.candles[2].ticks,50);
 const got=[],prog=[];feed.listen({candle:b=>got.push(b),progress:p=>prog.push(p.count),status:()=>{}});
 list[0].msg({e:'trade',s:'BTCUSDT',t:250,p:'1',q:'1',T:1});assert.equal(got.length,0,'duplicate of a seeded trade');
 list[0].msg({e:'trade',s:'BTCUSDT',t:251,p:'103',q:'1',T:1796580002600});assert.equal(got[0].time,SYNTHETIC_T0+2);assert.equal(got[0].ticks,51);assert.deepEqual(prog,[251]);
 feed.stop();
});
test('feed 10 range on Binance uses exchangeInfo tickSize; Deriv 5s from ticks; Deriv closed market = honest history-only',async()=>{
 _resetEndpointMemo();let s=sockets();const calls=[];
 const fetch=async url=>{calls.push(url);if(url.includes('exchangeInfo'))return json({symbols:[{symbol:'BTCUSDT',filters:[{filterType:'PRICE_FILTER',tickSize:'0.01'}]}]});return json([{id:1,price:'100',qty:'1',time:1000},{id:2,price:'100.25',qty:'1',time:2000}])};
 let feed=startMarketFeed({id:'BINANCE:BTCUSDT',tf:'10r',gateway:noGateway,deps:{WebSocket:s.WS,fetch,...fakeClock()},config:cfg});
 await flush();await flush();assert.match(calls[0],/exchangeInfo\?symbol=BTCUSDT/);s.list[0].open();let r=await feed.ready;
 assert.equal(r.tickSize,0.01);assert.ok(r.candles.length>=3);assert.ok(r.candles.filter(b=>!b.isOpen).every(b=>Math.abs(b.high-b.low-0.1)<1e-9));
 feed.stop();
 // Deriv seconds
 _resetEndpointMemo();s=sockets();
 feed=startMarketFeed({id:'BIQUOTE:EURUSD',tf:'5s',gateway:noGateway,deps:{WebSocket:s.WS,fetch,...fakeClock()},config:cfg});
 await flush();const ws=s.list[0];ws.open();const req=ws.sent[0];
 assert.deepEqual({t:req.ticks_history,st:req.style,c:req.count,sub:req.subscribe},{t:'frxEURUSD',st:'ticks',c:5000,sub:1});
 ws.msg({msg_type:'history',req_id:req.req_id,pip_size:5,subscription:{id:'s1'},history:{prices:[1.1,1.2,1.15],times:[100,103,106]}});
 r=await feed.ready;assert.deepEqual(r.candles.map(c=>[c.time,c.close,c.volume]),[[100,1.2,2],[105,1.15,1]]);assert.equal(r.marketState,'open');
 const got=[];feed.listen({candle:b=>got.push(b),status:()=>{},progress:()=>{}});
 ws.msg({msg_type:'tick',subscription:{id:'s1'},tick:{symbol:'frxEURUSD',epoch:107,quote:1.3}});assert.deepEqual([got[0].time,got[0].high,got[0].volume],[105,1.3,2]);
 feed.stop();assert.deepEqual(ws.sent.at(-1),{forget:'s1'});
 // Deriv weekend
 _resetEndpointMemo();s=sockets();
 feed=startMarketFeed({id:'BIQUOTE:XAUUSD',tf:'100t',gateway:noGateway,deps:{WebSocket:s.WS,fetch,...fakeClock()},config:cfg});
 await flush();const w2=s.list[0];w2.open();
 w2.msg({msg_type:'history',req_id:w2.sent[0].req_id,echo_req:{...w2.sent[0]},error:{code:'MarketIsClosed',message:'closed'}});
 assert.equal(w2.sent[1].subscribe,undefined);
 w2.msg({msg_type:'history',req_id:w2.sent[1].req_id,pip_size:2,history:{prices:[],times:[]}});
 r=await feed.ready;assert.equal(r.marketState,'closed');assert.equal(r.candles.length,0);assert.match(r.note,/[Pp]asar tutup/);
 feed.stop();
});
test('older history for a resampled interval: base page before the first bucket, re-aggregated',async()=>{
 _resetEndpointMemo();const calls=[];const oldest=Math.floor(utc(2026,12,7,9)/2700)*2700;
 const rows=[];for(let i=1;i<=9;i++){const t=oldest-i*900;rows.unshift([t*1000,'1','2','0.5','1','1',(t+899)*1000+999])}
 const out=await fetchOlderCandles({provider:'BINANCE',id:'BINANCE:BTCUSDT',tf:'45m',oldest,deps:{fetch:async url=>{calls.push(url);return json(rows)}},config:cfg});
 assert.match(calls[0],/interval=15m/);assert.match(calls[0],new RegExp('endTime='+(oldest*1000-1)));
 assert.deepEqual(out.map(b=>b.time),[oldest-3*2700,oldest-2*2700,oldest-2700]);assert.equal(out[0].volume,3);
 assert.deepEqual(await fetchOlderCandles({provider:'BINANCE',id:'BINANCE:BTCUSDT',tf:'100t',oldest,config:cfg}),[]);
});
test('menu + toolbar markup: six groups, stars, custom input, disabled reasons, pinned toolbar',()=>{
 const html=timeframeMenuHtml({active:'45m',pins:['5m','45m'],custom:['10m'],collapsed:['range'],availability:tf=>tf.endsWith('t')?{ok:false,reason:'Biquote tidak punya data tick/detik'}:{ok:true}});
 for(const label of ['TICK','DETIK','MENIT','JAM','HARI','RENTANG'])assert.ok(html.includes('>'+label+'<'),label);
 assert.match(html,/data-tf-pick="45m"[^>]*aria-checked="true"/);
 assert.match(html,/data-tf-star="45m"[^>]*aria-pressed="true"/);
 assert.match(html,/data-tf-remove="10m"/);assert.match(html,/Tambah interval kustom/);
 assert.match(html,/data-tf-group="range"[^>]*aria-expanded="false"/);
 assert.match(html,/data-tf-pick="100t"[^>]*disabled[^>]*title="Biquote tidak punya data tick\/detik"/);
 const bar=toolbarHtml({pins:['5m','45m','1d'],active:'3h'});
 assert.deepEqual([...bar.matchAll(/data-tf="([^"]+)"/g)].map(m=>m[1]),['5m','45m','3h','1d'],'active non-pinned interval shown in order');
 assert.match(bar,/data-tf="1d"[^>]*>1D</);
});
test('wiring: toolbar rendered from pins, badge, synthetic axis guards',()=>{
 const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
 assert.match(readFileSync(new URL('../src/workspace-ui.js',import.meta.url),'utf8'),/mountTimeframeMenu\(/);assert.match(app,/streamBadge/);assert.match(app,/isSyntheticTf\(state\.tf\)\)drawingLayer\.load/);assert.match(app,/canPageHistory\(result\.provider,state\.tf\)/);
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');assert.match(html,/id="tfGroup"/);assert.match(html,/id="streamBadge"/);
});
