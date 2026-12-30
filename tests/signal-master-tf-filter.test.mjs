import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeSignalSettings,METHOD_IDS} from '../src/signal-engine.js';
import {signalPaneHtml,refreshSignalPane,handleSignalPaneEvent,historyTfPills,filterHistoryRows,signalMasterOn} from '../src/signal-panel.js';

const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const methods=Object.fromEntries(METHOD_IDS.map(id=>[id,{id,label:id,desc:'d'}]));
const allOff=Object.fromEntries(METHOD_IDS.map(id=>[id,false]));
function fakeSignals(settings,extra={}){
 return {settings:()=>settings,methods,
  favoriteTimeframes:()=>['5m','15m','1h','4h','1d'],
  backtest:async()=>({winRate:0,total:0,wins:0}),
  history:async()=>extra.rows||[],
  overlaySignalId:()=>extra.onChart||null,
  snapshotSignalId:()=>extra.pinned||null,
  ...extra.facade};
}
function fakeRoot(){
 const els={};
 const mk=()=>({innerHTML:'',textContent:'',checked:false,isConnected:true,
  classList:{_s:new Set(),toggle(c,on){on?this._s.add(c):this._s.delete(c)},contains(c){return this._s.has(c)}},
  setAttribute(){},removeAttribute(){}});
 return {els,querySelector(sel){return els[sel]??(els[sel]=mk())}};
}

test('master default: ON bila ada metode aktif, OFF bila semua mati, eksplisit menang; historyTf persisten',()=>{
 assert.equal(normalizeSignalSettings({}).master,true);
 assert.equal(normalizeSignalSettings({methods:allOff}).master,false);
 assert.equal(normalizeSignalSettings({master:false}).master,false,'eksplisit OFF walau metode aktif');
 assert.equal(normalizeSignalSettings({master:true,methods:allOff}).master,true,'eksplisit ON walau metode mati');
 assert.equal(normalizeSignalSettings({}).historyTf,'all');
 assert.equal(normalizeSignalSettings({historyTf:'5m'}).historyTf,'5m');
 assert.equal(signalMasterOn({master:false}),false);
 assert.equal(signalMasterOn({}),true);
});

test('pane header: master switch di kanan judul Signal; OFF meredupkan kontrol tanpa mereset pilihan',()=>{
 const on=signalPaneHtml({signals:fakeSignals(normalizeSignalSettings({})),candleCount:100});
 assert.match(on,/sig-panel-head"><strong>Signal<\/strong>/);
 assert.match(on,/data-sig-master[^>]*checked/);
 assert.doesNotMatch(on,/sig-controls-off/);
 const offSettings=normalizeSignalSettings({master:false,confluence:'all',rr:'1:3',methods:{...allOff,'smc-sweep':true}});
 const off=signalPaneHtml({signals:fakeSignals(offSettings),candleCount:100,idPrefix:'desk'});
 assert.match(off,/data-sig-master(?! checked)/);
 assert.match(off,/sig-controls sig-controls-off" data-sig-controls aria-disabled="true"/);
 assert.match(off,/data-sig-method="smc-sweep" checked/,'pilihan metode dipertahankan saat OFF');
 assert.match(off,/value="all" selected/);assert.match(off,/value="1:3" selected/);
 assert.match(off,/data-sig-master-state>OFF</);
});

test('pil filter Riwayat: Semua + timeframe favorit, terpilih aktif, filter tersimpan non-favorit tetap tampil',()=>{
 assert.deepEqual(historyTfPills(['5m','15m','5m','1h'],'all'),['all','5m','15m','1h']);
 assert.deepEqual(historyTfPills(['5m'],'30m'),['all','5m','30m']);
 assert.deepEqual(historyTfPills(null,'all'),['all']);
 const html=signalPaneHtml({signals:fakeSignals(normalizeSignalSettings({historyTf:'1h'})),candleCount:10});
 const pills=[...html.matchAll(/data-sig-tf-filter="([^"]+)"[^>]*>([^<]+)</g)].map(m=>[m[1],m[2]]);
 assert.deepEqual(pills,[['all','Semua'],['5m','5m'],['15m','15m'],['1h','1H'],['4h','4H'],['1d','D']]);
 assert.match(html,/sig-tf-pill active" data-sig-tf-filter="1h" aria-pressed="true"/);
 assert.match(html,/sig-history-head/);
});

test('filterHistoryRows: hanya tf terpilih; baris lama tanpa tf hanya di Semua',()=>{
 const rows=[{id:'a',tf:'5m'},{id:'b',tf:'1h'},{id:'c'}];
 assert.deepEqual(filterHistoryRows(rows,'all').map(r=>r.id),['a','b','c']);
 assert.deepEqual(filterHistoryRows(rows,'5m').map(r=>r.id),['a']);
 assert.deepEqual(filterHistoryRows(rows,'30m'),[]);
});

test('refresh Riwayat: tersaring per tf, empty state, tanpa toggle Snapshot, kartu disematkan ditandai',async()=>{
 const rows=[
  {id:'a',engine:'signal',symbol:'BINANCE:BTCUSDT',side:1,method:'smc-sweep',tf:'5m',entry:100,status:'open',time:1700000000},
  {id:'b',engine:'signal',symbol:'BINANCE:BTCUSDT',side:-1,method:'smc-sweep',tf:'1h',entry:101,status:'Hit TP',time:1700003600},
  {id:'c',engine:'smc',symbol:'BINANCE:BTCUSDT',side:1,method:'smc-sweep',tf:'5m',entry:99}];
 const root=fakeRoot();
 const signals=fakeSignals(normalizeSignalSettings({historyTf:'5m'}),{rows,pinned:'a',onChart:'a'});
 await refreshSignalPane(root,{signals,marketInfo:s=>({symbol:s.split(':')[1]}),formatPrice:n=>String(n),candleCount:100});
 const hist=root.els['[data-sig-history]'].innerHTML;
 assert.match(hist,/data-sig-focus="a"/);assert.doesNotMatch(hist,/data-sig-focus="b"/);
 assert.doesNotMatch(hist,/Tampilkan Snapshot|data-sig-snapshot/);
 assert.match(hist,/pinned/);assert.match(hist,/disematkan di chart/);
 const root2=fakeRoot();
 await refreshSignalPane(root2,{signals:fakeSignals(normalizeSignalSettings({historyTf:'30m'}),{rows}),marketInfo:s=>({symbol:s}),candleCount:100});
 assert.match(root2.els['[data-sig-history]'].innerHTML,/Belum ada sinyal pada timeframe 30m/);
 const root3=fakeRoot();
 await refreshSignalPane(root3,{signals:fakeSignals(normalizeSignalSettings({master:false}),{rows:[]}),marketInfo:s=>({symbol:s}),candleCount:100});
 assert.match(root3.els['[data-sig-history]'].innerHTML,/Signal nonaktif sementara/);
});

test('event pane: master switch, pil tf, dan klik kartu Riwayat lewat facade',async()=>{
 const calls=[];
 const rows=[{id:'a',engine:'signal',symbol:'X',side:1,method:'smc-sweep',tf:'5m',entry:1,status:'open'}];
 const signals=fakeSignals(normalizeSignalSettings({}),{rows,facade:{
  setMaster:on=>calls.push(['master',on]),
  setHistoryTf:tf=>calls.push(['tf',tf]),
 }});
 const root=fakeRoot();
 await refreshSignalPane(root,{signals,marketInfo:s=>({symbol:s}),candleCount:10});
 let refreshed=0;const refresh=()=>refreshed++;
 const masterEl={checked:false,closest:s=>s==='[data-sig-master]'?masterEl:null,matches:()=>false};
 assert.equal(handleSignalPaneEvent(root,{type:'change',target:masterEl},{signals,refresh}),true);
 const pillEl={dataset:{sigTfFilter:'5m'},closest:s=>s==='[data-sig-tf-filter]'?pillEl:null};
 assert.equal(handleSignalPaneEvent(root,{type:'click',target:pillEl},{signals,refresh}),true);
 const rowEl={dataset:{sigFocus:'a'},closest:s=>s==='[data-sig-focus]'?rowEl:null};
 let focused=null;
 assert.equal(handleSignalPaneEvent(root,{type:'click',target:rowEl},{signals,onFocus:r=>focused=r,refresh}),true);
 assert.deepEqual(calls,[['master',false],['tf','5m']]);
 assert.equal(focused?.id,'a');
 assert.equal(refreshed,2);
});

test('app wiring: OFF jeda scan + bersihkan overlay/sematan, ON pindai ulang, kartu Riwayat menyematkan',()=>{
 const app=read('src/app.js');
 assert.match(app,/function setSignalMaster\(on\)/);
 assert.ok(app.includes('if(!on){seedRun++;signalOverlay.clear();return signalSettings}')); // Scan AI terpisah dari master Signal (30 Des)
 assert.match(app,/void seedSignalsNow\(\{force:true\}\)/);
 assert.match(app,/async function runSignalEngineNow\(\)\{\n if\(!signalMasterOn\(\)\)return;/);
 assert.match(app,/if\(!signalMasterOn\(\)\)return \[\]; \/\/ master OFF/);
 assert.match(app,/focus:row=>focusSignal\(row,\{pin:true\}\)/);
 assert.match(app,/favoriteTimeframes:\(\)=>ui\.exportPrefs\(\)\.favorites\.timeframes/);
 assert.doesNotMatch(app,/enterSnapshot|exitSnapshot/);
 const mobile=read('src/mobile-ui.js');
 assert.doesNotMatch(mobile,/onSnapshot|enterSnapshot|exitSnapshot/);
 const css=read('src/signal-center.css');
 assert.match(css,/\.sig-panel-head\{display:flex;align-items:center;justify-content:space-between/);
 assert.match(css,/\.sig-controls-off\{opacity:\.5;pointer-events:none\}/);
 assert.match(css,/\.sig-tf-pills\{display:flex;align-items:center;gap:6px;overflow-x:auto/);
});
