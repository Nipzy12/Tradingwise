import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {signalPaneHtml,handleSignalPaneEvent} from '../src/signal-panel.js';
import {sourceLabel,menuOptions} from '../src/source-menu.js';
import {MODE_LABELS} from '../src/market-data-service.js';

const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const PROVIDER=/Biquote|Binance|Deriv|Forex Factory|SignalR|Node gateway/i;

test('desktop rail: Signal button (radar icon, tooltip) directly above AI Copilot, after notifications',()=>{
 const html=read('index.html');
 const rail=html.slice(html.indexOf('class="right-icons"'),html.indexOf('</nav>',html.indexOf('class="right-icons"')));
 const order=[...rail.matchAll(/data-right="(\w+)"/g)].map(m=>m[1]);
 assert.deepEqual(order,['watchlist','alerts','objects','hotlists','calendar','news','notifications','signal','copilot']);
 assert.match(rail,/data-right="signal" data-tip="Signal" aria-label="Signal" aria-pressed="false" aria-controls="signalView"><svg aria-hidden="true"><use href="#i-signal"\/>/);
 // separator sits between Signal and AI Copilot (Signal = bottom of main group)
 const sig=rail.indexOf('data-right="signal"'),sep=rail.indexOf('rail-sep',sig),cop=rail.indexOf('data-right="copilot"');
 assert.ok(sig<sep&&sep<cop,'rail-sep between signal and copilot');
 assert.match(html,/id="signalView"/);assert.match(html,/id="signalDrawer"/);
 const app=read('src/app.js');
 assert.match(app,/view==='signal'\)renderSignalDrawer\(\)/);
 assert.match(app,/signals:signalFacade/,'mobile and desktop share one facade');
 assert.match(app,/from '.\/signal-panel\.js'/);
 const mobile=read('src/mobile-ui.js');
 assert.match(mobile,/from '.\/signal-panel\.js'/,'mobile pane uses the shared renderer');
});

test('shared signal pane: confluence, RR, 4 method toggles, Win Rate, Riwayat; desk ids unique',()=>{
 const methods={a:{id:'a',label:'Metode A',desc:'d1'},b:{id:'b',label:'Metode B',desc:'d2'},c:{id:'c',label:'Metode C',desc:'d3'},d:{id:'d',label:'Metode D',desc:'d4'}};
 const signals={settings:()=>({confluence:'all',rr:'1:3',methods:{a:true,b:false,c:true,d:true}}),methods};
 const desk=signalPaneHtml({signals,candleCount:250,idPrefix:'desk'});
 assert.match(desk,/Mode Confluence/);assert.match(desk,/Rasio uji RR/);
 assert.equal((desk.match(/data-sig-method=/g)||[]).length,4);
 assert.match(desk,/id="desksigConfluence"/);assert.match(desk,/id="desksigHistory"/);assert.match(desk,/id="desksigWrBadges"/);
 assert.match(desk,/Win Rate \(micro-backtest, 250 candle\)/);assert.match(desk,/Riwayat Sinyal/);
 assert.match(desk,/value="all" selected/);assert.match(desk,/value="1:3" selected/);
 assert.match(desk,/data-sig-method="b"(?! checked)/);
 const mob=signalPaneHtml({signals,candleCount:10});
 assert.match(mob,/id="sigHistory"/);assert.doesNotMatch(mob,/desksig/);
});

test('pane events write through the shared facade (toggle/confluence/RR)',()=>{
 let settings={confluence:'any',rr:'1:2',methods:{a:true}};
 const signals={settings:()=>settings,updateSettings:p=>{settings={...settings,...p}},methods:{a:{id:'a',label:'A',desc:''}}};
 const root={};
 const evt=(target)=>({type:'change',target});
 const methodEl={dataset:{sigMethod:'a'},checked:false,closest:s=>s==='[data-sig-method]'?methodEl:null,matches:()=>false};
 assert.equal(handleSignalPaneEvent(root,evt(methodEl),{signals}),true);
 assert.equal(settings.methods.a,false);
 const confEl={value:'all',closest:()=>null,matches:s=>s==='[data-sig-confluence]'};
 assert.equal(handleSignalPaneEvent(root,evt(confEl),{signals}),true);
 assert.equal(settings.confluence,'all');
 const rrEl={value:'1:1.5',closest:()=>null,matches:s=>s==='[data-sig-rr]'};
 assert.equal(handleSignalPaneEvent(root,evt(rrEl),{signals}),true);
 assert.equal(settings.rr,'1:1.5');
});

test('provider names hidden: badge text, menu labels, About modal, static HTML text',()=>{
 for(const src of ['BINANCE','DERIV','BIQUOTE'])for(const status of ['connected','closed','reconnecting','disconnected']){
  assert.doesNotMatch(sourceLabel({source:src,status}).text,PROVIDER,src+'/'+status);
 }
 assert.equal(sourceLabel({source:'DERIV',status:'connected'}).text,'• LIVE');
 assert.equal(sourceLabel({source:'DERIV',status:'closed'}).text,'• TUTUP');
 for(const label of Object.values(MODE_LABELS))assert.doesNotMatch(label,PROVIDER);
 const opts=menuOptions({id:'BIQUOTE:XAUUSD',tf:'1h',info:{market:'Commodity'},mode:'auto',active:'DERIV'});
 for(const o of opts)assert.doesNotMatch(o.label+' '+o.detail,PROVIDER,o.mode);
 const app=read('src/app.js');
 const about=app.slice(app.indexOf('function infoModal()'),app.indexOf('function menuModal()'));
 assert.match(about,/Tradingwise by LUMAVUN/);
 assert.match(about,/LM Chart Engine/);assert.doesNotMatch(about,/Lightweight Charts/);
 assert.match(about,/edukasi dan simulasi/);
 assert.doesNotMatch(about,PROVIDER);
 assert.doesNotMatch(about,/<strong>(Data|Editor|Backtester|Penyimpanan):<\/strong>/);
 // static HTML: no provider name in visible text (internal data-* ids may keep provider codes)
 const html=read('index.html').replace(/data-[\w-]+="[^"]*"/g,'');
 assert.doesNotMatch(html,PROVIDER);
});
