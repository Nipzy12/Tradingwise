import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeWorkspaceState,allWorkspaces,addCustomWorkspace,workspaceLayout,indicatorCountLabel,visibleRangeLabel,clockLabels,MAX_CUSTOM_WORKSPACES} from '../src/workspace-model.js';

test('workspace default grafik, watchlist kanan',()=>{
 const d=normalizeWorkspaceState(null);assert.equal(d.tab,'grafik');assert.equal(d.watchlistSide,'right');assert.deepEqual(d.custom,[]);assert.deepEqual(d.widgets.grafik,['grafik']);
 assert.equal(normalizeWorkspaceState({tab:'ngawur'}).tab,'grafik');
 assert.equal(normalizeWorkspaceState({watchlistSide:'left'}).watchlistSide,'left');
 assert.equal(normalizeWorkspaceState({watchlistSide:'atas'}).watchlistSide,'right');
});
test('tab persisten valid + custom dibatasi',()=>{
 const s=normalizeWorkspaceState({tab:'custom-a',custom:[{id:'custom-a',label:' Scalping '},{id:'x',label:'bad'},{id:'custom-b',label:''}]});
 assert.equal(s.tab,'custom-a');
 assert.deepEqual(s.custom,[{id:'custom-a',label:'Scalping'}]);
 assert.deepEqual(allWorkspaces(s).map(w=>w.id),['grafik','trading','strategi','custom-a']);
});
test('addCustomWorkspace: nama wajib, maks custom, langsung aktif',()=>{
 let s=normalizeWorkspaceState(null);
 assert.equal(addCustomWorkspace(s,'  '),null);
 for(let i=0;i<MAX_CUSTOM_WORKSPACES;i++){s=addCustomWorkspace(s,'Ruang '+i);assert.ok(s)}
 assert.equal(s.custom.length,MAX_CUSTOM_WORKSPACES);
 assert.equal(s.tab,s.custom.at(-1).id);
 assert.equal(addCustomWorkspace(s,'Keempat'),null);
});
test('layout per tab: trading buka panel trade+buysell, strategi editor+signal, grafik tidak memaksa',()=>{
 assert.deepEqual(workspaceLayout('trading'),{bottomPanel:'trade',rightPanel:null,showBuySell:true});
 assert.deepEqual(workspaceLayout('strategi'),{bottomPanel:'pine',rightPanel:'signal',showBuySell:false});
 assert.deepEqual(workspaceLayout('grafik'),{bottomPanel:null,rightPanel:null,showBuySell:false});
 assert.deepEqual(workspaceLayout('custom-x'),{bottomPanel:null,rightPanel:null,showBuySell:false});
});
test('label hitungan indikator n/30',()=>{
 assert.equal(indicatorCountLabel(0,30),'0/30');
 assert.equal(indicatorCountLabel(7,30),'7/30');
 assert.equal(indicatorCountLabel(-2,30),'0/30');
});
test('rentang tanggal terlihat dari logical range, clamp aman',()=>{
 const candles=[{time:Date.UTC(2026,0,1)/1000},{time:Date.UTC(2026,0,2)/1000},{time:Date.UTC(2026,11,27)/1000}];
 assert.equal(visibleRangeLabel(candles,{from:0.2,to:1.8}),'1 Jan 2026 – 27 Des 2026');
 assert.equal(visibleRangeLabel(candles,{from:-50,to:99}),'1 Jan 2026 – 27 Des 2026');
 assert.equal(visibleRangeLabel([],{from:0,to:1}),'—');
 assert.equal(visibleRangeLabel(candles,null),'—');
});
test('jam UTC dan WITA beda 8 jam',()=>{
 const c=clockLabels(new Date('2026-12-27T08:00:00Z'));
 assert.equal(c.utc,'08:00:00 UTC');
 assert.equal(c.wita,'16:00:00 WITA');
});
test('wiring app/index: tab, watchlist side, count, bottom bar, buysell trading',()=>{
 const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 for(const id of ['workspaceTabs','mobileWorkspaceTabs','watchlistSideBtn','indicatorCount','visibleRangeLabel','utcClock','witaClock','bottomAutoBtn'])
  assert.ok(html.includes('id="'+id+'"'),id);
 assert.ok(html.includes('workspace-shell.css'));
 assert.ok(app.includes('applyWorkspace(workspaceState.tab,{announce:false})'));
 assert.ok(app.includes("workspaceState.tab==='trading'"));
 assert.ok(app.includes('localStorage.setItem(WORKSPACE_KEY'));
 // Kalender/Berita UI tidak disentuh fase ini: tidak ada referensi workspace di file panelnya
 for(const f of ['calendar-panel-model.js','news-reader-ui.js']){
  const src=readFileSync(new URL('../src/'+f,import.meta.url),'utf8');
  assert.ok(!src.includes('workspace-model'),f);
 }
});
