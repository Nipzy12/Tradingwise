import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {rankHotlists,normalizeHotlistQuery,compactVolume} from '../src/hotlists-model.js';
import {HotlistReader,MarketCatalog} from '../server/providers.mjs';
import {buildServer} from '../server/index.mjs';
import {AlertStore} from '../server/alert-store.mjs';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createNotificationLog,connectionEvent} from '../src/notifications-model.js';
import {dataWindowRows,valueAt} from '../src/data-window-model.js';
import {RIGHT_PANELS,RIGHT_PANEL_IDS,normalizeRightPanel,rightViewId,stepRightPanel,railClick} from '../src/right-panels-model.js';
import {normalizeUiPreferences,DEFAULT_UI_PREFS} from '../src/ui-preferences.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

const ticker=[
 {symbol:'AAAUSDT',lastPrice:'1.5',priceChangePercent:'25.5',quoteVolume:'900000',count:50},
 {symbol:'BBBUSDT',lastPrice:'2',priceChangePercent:'-12',quoteVolume:'5000000',count:80},
 {symbol:'CCCUSDT',lastPrice:'3',priceChangePercent:'4',quoteVolume:'80000000',count:500},
 {symbol:'THINUSDT',lastPrice:'1',priceChangePercent:'300',quoteVolume:'1000',count:2},
 {symbol:'DEADUSDT',lastPrice:'0',priceChangePercent:'50',quoteVolume:'9000000',count:0},
 {symbol:'HALTUSDT',lastPrice:'1',priceChangePercent:'60',quoteVolume:'9000000',count:10},
 {symbol:'ETHBTC',lastPrice:'0.03',priceChangePercent:'1',quoteVolume:'900',count:10},
 {symbol:'bad sym',lastPrice:'1',priceChangePercent:'1',quoteVolume:'1e9'}
];

test('hotlists rank only real, liquid, tradable rows',()=>{
 const tradable=new Set(['AAAUSDT','BBBUSDT','CCCUSDT','THINUSDT','DEADUSDT','ETHBTC']);
 const r=rankHotlists(ticker,{quote:'USDT',limit:10,tradable});
 assert.deepEqual(r.gainers.map(x=>x.symbol),['AAAUSDT','CCCUSDT']);
 assert.deepEqual(r.losers.map(x=>x.symbol),['BBBUSDT']);
 assert.deepEqual(r.active.map(x=>x.symbol),['CCCUSDT','BBBUSDT','AAAUSDT']);
 assert.equal(r.gainers[0].id,'BINANCE:AAAUSDT');assert.equal(r.gainers[0].base,'AAA');
 assert.equal(rankHotlists(ticker,{quote:'USDT',limit:1}).active.length,1);
 assert.deepEqual(rankHotlists(null).gainers,[]);
 assert.deepEqual(normalizeHotlistQuery({quote:'xyz',limit:'999'}),{quote:'USDT',limit:50});
 assert.deepEqual(normalizeHotlistQuery({quote:'btc',limit:'5'}),{quote:'BTC',limit:5});
 assert.equal(compactVolume(1234567),'1.23M');assert.equal(compactVolume(NaN),'–');
});

test('HotlistReader caches the 24h ticker and filters by catalog status',async()=>{
 let calls=0;
 const fetchFn=async url=>{url=String(url);if(url.includes('exchangeInfo'))return {ok:true,status:200,json:async()=>({symbols:[{symbol:'AAAUSDT',baseAsset:'AAA',quoteAsset:'USDT',status:'TRADING'},{symbol:'CCCUSDT',baseAsset:'CCC',quoteAsset:'USDT',status:'BREAK'}]})};calls++;return {ok:true,status:200,json:async()=>ticker}};
 const reader=new HotlistReader({catalog:new MarketCatalog({fetchFn}),fetchFn,ttlMs:60000});
 const a=await reader.read({quote:'USDT',limit:5});const b=await reader.read({});
 assert.equal(calls,1);assert.equal(a.tradableFilter,true);
 assert.deepEqual(a.active.map(x=>x.symbol),['AAAUSDT']);assert.deepEqual(b.gainers.map(x=>x.symbol),['AAAUSDT']);
 const failing=new HotlistReader({fetchFn:async()=>({ok:false,status:500,json:async()=>({})})});
 await assert.rejects(()=>failing.read({}),/Provider HTTP 500/);
});

test('GET /api/market/hotlists route returns ranked lists',async()=>{
 const fetchFn=async url=>{url=String(url);if(url.includes('exchangeInfo'))return {ok:true,status:200,json:async()=>({symbols:ticker.filter(x=>/^[A-Z]+$/.test(x.symbol)).map(x=>({symbol:x.symbol,baseAsset:'X',quoteAsset:'USDT',status:'TRADING'}))})};if(url.includes('ticker/24hr'))return {ok:true,status:200,json:async()=>ticker};return {ok:false,status:404,json:async()=>({})}};
 const app=buildServer({fetchFn,alertOptions:{store:new AlertStore(join(mkdtempSync(join(tmpdir(),'tw-hot-')),'alerts.json')),adminToken:'',webhookUrl:'',logger:{error:()=>{}}}});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 try{
  const res=await fetch(`http://127.0.0.1:${app.server.address().port}/api/market/hotlists?quote=USDT&limit=2`);
  assert.equal(res.status,200);const body=await res.json();
  assert.equal(body.provider,'BINANCE');assert.equal(body.limit,2);
  assert.deepEqual(body.gainers.map(x=>x.symbol),['HALTUSDT','AAAUSDT']);
  assert.ok(Number.isFinite(body.updatedAt));
 }finally{await app.close()}
});

test('notification log keeps real events, dedupes and counts unread',()=>{
 let t=1000;const log=createNotificationLog({limit:3,now:()=>t++});
 assert.equal(log.push({title:''}),null);
 log.push({kind:'alert',level:'success',title:'Price alert',detail:'BTC',key:'local-1'});
 assert.equal(log.push({kind:'alert',title:'Again',key:'local-1'}),null);
 assert.equal(log.push({kind:'alert',level:'success',title:'Price alert',detail:'BTC'}),null);
 log.push({kind:'connection',title:'Stream terhubung'});log.push({kind:'server',title:'SMC'});log.push({kind:'bogus',title:'x'});
 assert.equal(log.size,3);assert.equal(log.unread,3);assert.equal(log.list('server').length,1);assert.equal(log.list()[0].kind,'system');
 log.markAllRead();assert.equal(log.unread,0);log.clear();assert.equal(log.size,0);
 assert.equal(connectionEvent('connected','connected'),null);
 assert.equal(connectionEvent('disconnected','connecting'),null);
 assert.equal(connectionEvent('connecting','connected',{provider:'BINANCE',symbol:'BTCUSDT'}).detail,'BTCUSDT','provider hidden in notification detail');
 assert.equal(connectionEvent('connected','reconnecting').level,'warning');
 assert.equal(connectionEvent('reconnecting','reconnecting'),null);
 assert.equal(connectionEvent('connected','error',{reason:'boom'}).level,'error');
});

test('data window rows include OHLCV and indicator values at the bar time',()=>{
 const lines=[{key:'ema9',name:'EMA 9',color:'#efb44e',pane:'main',values:[{time:1,value:10},{time:2,value:11},{time:3,value:12}]},{key:'rsi',name:'RSI 14',pane:'rsi',values:[{time:3,value:55.566}
]},{key:'volume',name:'Volume',values:[{time:3,value:9}]}];
 assert.equal(valueAt(lines[0].values,2),11);assert.equal(valueAt(lines[0].values,9),null);
 const rows=dataWindowRows({time:3,open:10,high:13,low:9,close:12,volume:500},lines,{formatPrice:v=>v.toFixed(1),formatVolume:v=>'V'+v});
 assert.deepEqual(rows.map(r=>r.label),['Open','High','Low','Close','Change','Volume','EMA 9','RSI 14']);
 assert.equal(rows[4].value,'+20.00%');assert.equal(rows[4].tone,'up');assert.equal(rows[5].value,'V500');
 assert.equal(rows[6].value,'12.0');assert.equal(rows[7].value,'55.57');
 assert.equal(dataWindowRows({time:2,open:1,high:1,low:1,close:1},[lines[1]])[6].value,'–');
 assert.deepEqual(dataWindowRows(null),[]);
});

test('right panel model, preferences and rail behaviour',()=>{
 assert.deepEqual(RIGHT_PANEL_IDS,['watchlist','alerts','objects','hotlists','calendar','news','notifications','signal','copilot']);
 assert.equal(normalizeRightPanel('nope'),'watchlist');assert.equal(rightViewId('watchlist'),'watchlistView');assert.equal(rightViewId('hotlists'),'hotlistsView');
 assert.equal(stepRightPanel('watchlist',-1),'copilot');assert.equal(stepRightPanel('notifications',1),'signal');assert.equal(stepRightPanel('signal',1),'copilot');assert.equal(stepRightPanel('copilot',-1),'signal');assert.equal(stepRightPanel('copilot',1),'watchlist');
 assert.deepEqual(railClick({current:'alerts',target:'alerts',collapsed:false}),{panel:'alerts',collapsed:true});
 assert.deepEqual(railClick({current:'alerts',target:'alerts',collapsed:true}),{panel:'alerts',collapsed:false});
 assert.deepEqual(railClick({current:'alerts',target:'hotlists',collapsed:false}),{panel:'hotlists',collapsed:false});
 assert.equal(DEFAULT_UI_PREFS.rightPanel,'watchlist');
 assert.equal(normalizeUiPreferences({rightPanel:'hotlists'}).rightPanel,'hotlists');
 assert.equal(normalizeUiPreferences({rightPanel:'<x>'}).rightPanel,'watchlist');
 for(const p of RIGHT_PANELS.filter(p=>p.source==='none'))assert.ok(['calendar','news'].includes(p.id));
});

test('right sidebar DOM: every panel has a rail button and a view; empty states carry no fake data',()=>{
 const html=read('index.html');
 for(const p of RIGHT_PANELS){
  assert.match(html,new RegExp('data-right="'+p.id+'"[^>]*aria-label="[^"]+"[^>]*aria-pressed="(true|false)"[^>]*aria-controls="'+rightViewId(p.id)+'"'),p.id+' rail');
  assert.match(html,new RegExp('id="'+rightViewId(p.id)+'"'),p.id+' view');
 }
 for(const id of ['hotlistRows','hotlistQuote','hotlistRefresh','notifList','notifBadge','dataWindowTable','rightToggle'])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/src\/tv-sidebar\.css/);
 const empty=id=>html.slice(html.indexOf('id="'+id+'"'),html.indexOf('</div></div>',html.indexOf('id="'+id+'"')));
 for(const id of ['calendarView','newsView']){assert.match(empty(id),/Belum tersedia/);assert.doesNotMatch(empty(id),/\d{1,2}:\d{2}|CPI|NFP|FOMC/)}
 const app=read('src/app.js');
 assert.match(app,/fetchHotlists\(/);assert.match(app,/railClick\(/);assert.match(app,/ui\.setLayout\('rightPanel',view\)/);assert.match(app,/connectionEvent\(/);
 for(const f of ['src/app.js','src/hotlists-model.js','src/right-panels-model.js','src/notifications-model.js','src/data-window-model.js','src/binance-direct.js','src/market.js','edge/worker.mjs']){
  const r=spawnSync(process.execPath,['--check',new URL('../'+f,import.meta.url).pathname],{encoding:'utf8'});assert.equal(r.status,0,f+': '+r.stderr);
 }
});
