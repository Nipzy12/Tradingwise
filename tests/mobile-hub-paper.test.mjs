import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createAccount,normalizeAccount,openPosition,closePosition,checkStops,resetAccount,accountSummary,unrealizedPnl,validateOrder,chartMarkers,PAPER_DEFAULT_BALANCE} from '../src/paper-trading.js';
import {MOBILE_TOOLBAR,MOVED_TO_HUB,HUB_LAYOUT,HUB_SECTIONS,HUB_BROKER,hubItemIds,toolbarActions} from '../src/analysis-hub-model.js';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');

test('paper account starts at 10,000 and long/short P&L follow price direction',()=>{
 const a=createAccount();assert.equal(a.balance,PAPER_DEFAULT_BALANCE);
 const long=openPosition(a,{symbol:'BINANCE:BTCUSDT',side:'buy',qty:0.1,price:60000,time:1});
 const short=openPosition(a,{symbol:'BIQUOTE:XAUUSD',side:'sell',qty:1,price:3650,time:2});
 assert.equal(unrealizedPnl(long,61000),100);assert.equal(unrealizedPnl(short,3640),10);assert.equal(unrealizedPnl(short,3660),-10);
 const prices={'BINANCE:BTCUSDT':59000,'BIQUOTE:XAUUSD':3600};const s=accountSummary(a,x=>prices[x]);
 assert.equal(s.openPnl,-100+50);assert.equal(s.equity,10000-50);assert.equal(s.usedMargin,6000+3650);
 const r=closePosition(a,long.id,61000,{time:3});assert.equal(r.pnl,100);assert.equal(a.balance,10100);assert.equal(a.history.length,1);assert.equal(a.positions.length,1);
});

test('orders need a live price, positive qty, correct SL/TP side and enough margin',()=>{
 const a=createAccount();
 assert.throws(()=>openPosition(a,{symbol:'BINANCE:BTCUSDT',side:'buy',qty:0.1,price:null}),/Harga live/);
 assert.throws(()=>openPosition(a,{symbol:'BINANCE:BTCUSDT',side:'buy',qty:0,price:60000}),/Quantity/);
 assert.throws(()=>validateOrder({side:'buy',qty:1,price:100,sl:101}),/Stop loss harus di bawah/);
 assert.throws(()=>validateOrder({side:'sell',qty:1,price:100,tp:101}),/Take profit harus di bawah/);
 assert.throws(()=>openPosition(a,{symbol:'BINANCE:BTCUSDT',side:'buy',qty:1,price:60000}),/Margin tidak cukup/);
 const p=openPosition(a,{symbol:'BINANCE:BTCUSDT',side:'buy',qty:1,price:60000,leverage:10});assert.equal(p.leverage,10);
 assert.deepEqual(validateOrder({side:'buy',qty:1,price:100,sl:'',tp:''}),{sl:null,tp:null});
});

test('stop loss and take profit close only the matching symbol at the live price',()=>{
 const a=createAccount();
 const l=openPosition(a,{symbol:'BINANCE:BTCUSDT',side:'buy',qty:0.1,price:60000,sl:59000,tp:62000});
 const s=openPosition(a,{symbol:'BINANCE:BTCUSDT',side:'sell',qty:0.1,price:60000,sl:61000,tp:58000,leverage:10});
 const other=openPosition(a,{symbol:'BIQUOTE:XAUUSD',side:'buy',qty:1,price:3600,sl:3590,leverage:10});
 assert.deepEqual(checkStops(a,'BINANCE:BTCUSDT',60500),[]);
 const hits=checkStops(a,'BINANCE:BTCUSDT',61200);
 assert.deepEqual(hits.map(h=>[h.id,h.reason]),[[s.id,'sl']]);
 assert.equal(hits[0].pnl,-120);assert.ok(a.positions.some(p=>p.id===l.id));assert.ok(a.positions.some(p=>p.id===other.id));
 const tp=checkStops(a,'BINANCE:BTCUSDT',62100);assert.equal(tp[0].reason,'tp');assert.equal(tp[0].pnl,210);
 assert.equal(a.balance,10000-120+210);
 assert.deepEqual(checkStops(a,'BIQUOTE:XAUUSD',NaN),[]);
});

test('legacy Trading Panel positions migrate; reset and chart markers',()=>{
 const a=normalizeAccount(undefined,[{id:'1',symbol:'BINANCE:BTCUSDT',side:'buy',qty:0.01,entry:60000,demo:true},{bad:true}]);
 assert.equal(a.positions.length,1);assert.equal(a.positions[0].leverage,1);assert.equal(a.balance,10000);
 const saved=normalizeAccount(JSON.parse(JSON.stringify({...a,balance:9000})));assert.equal(saved.balance,9000);
 a.positions[0].sl=59000;assert.deepEqual(chartMarkers(a,'BINANCE:BTCUSDT').map(m=>m.kind),['entry','sl']);assert.deepEqual(chartMarkers(a,'BIQUOTE:XAUUSD'),[]);
 resetAccount(a);assert.equal(a.positions.length,0);assert.equal(a.balance,10000);assert.equal(a.history.length,0);
});

test('mobile toolbar: pencil, paper trading, ••• Pusat analisa; moved controls live only in the sheet',()=>{
 assert.deepEqual(toolbarActions().slice(0,3),['drawing','paper','analysis']);
 assert.equal(MOBILE_TOOLBAR[0].icon,'pencil');assert.equal(MOBILE_TOOLBAR[1].icon,'paper');assert.equal(MOBILE_TOOLBAR[2].icon,'more');
 const html=read('index.html');const bar=html.slice(html.indexOf('id="mobileActions"'),html.indexOf('</div>',html.indexOf('id="mobileActions"')));
 assert.deepEqual([...bar.matchAll(/data-mobile-action="([^"]+)"/g)].map(m=>m[1]),toolbarActions());
 for(const id of MOVED_TO_HUB){assert.ok(!bar.includes('"'+id+'"'),id+' still in toolbar');assert.ok(hubItemIds().includes(id),id+' missing from hub')}
 assert.match(bar,/#i-pencil/);assert.match(html,/<symbol id="i-pencil"/);assert.match(html,/<symbol id="i-paper"/);
});

test('every Pusat analisa item maps to a real handler or DOM control; no fake features',()=>{
 const html=read('index.html'),ui=read('src/mobile-ui.js');
 const custom=['drawing','paper','broker','symbolDetail','technical','toolstrip','objects','favorites','import','pine','tester','signal','calendar'];
 for(const id of hubItemIds()){if(custom.includes(id))assert.ok(ui.includes("'"+id+"'"),id+' not handled');else assert.ok(html.includes('id="'+id+'"'),id+' has no element')}
 const labels=[...HUB_LAYOUT,HUB_BROKER,...HUB_SECTIONS.flatMap(s=>s.items)].map(i=>i.label).join(' ');
 for(const fake of ['Finansial','Prakiraan','Publikasikan','Komunitas'])assert.ok(!labels.includes(fake));
 assert.match(HUB_BROKER.sub,/baca saja/);
 const css=read('src/mobile-hub.css');assert.match(css,/^@media \(max-width:760px\)/m);assert.match(css,/data-sheet=hub\]\{bottom:calc\(59px/);
 const app=read('src/app.js');assert.match(app,/popstate/);assert.match(app,/#analysisHub,#paperSheet'\)\?'hub'/);
 assert.match(ui,/Simulasi — bukan uang sungguhan/);assert.ok(!/Math\.random/.test(read('src/paper-trading.js')));
});
