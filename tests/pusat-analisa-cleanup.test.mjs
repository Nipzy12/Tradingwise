import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {HUB_SECTIONS,HUB_PAGES,hubPageOf,hubItemIds} from '../src/analysis-hub-model.js';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');

test('Peralatan: first row is Indikator | Signal | Bandingkan, rest in 2 columns',()=>{
 const sec=HUB_SECTIONS.find(s=>s.title==='Peralatan');
 assert.equal(sec.lead,3);
 assert.deepEqual(sec.items.slice(0,3).map(i=>i.label),['Indikator','Signal','Bandingkan']);
 assert.deepEqual(sec.items.slice(3).map(i=>i.label),['Peringatan','Putar Ulang Bar','Tipe chart','Pohon Objek','Drawing Studio','Trading simulasi']);
});
test('sub-pages: Signal, Peringatan, Teknikal, Kalender reachable as in-sheet pages',()=>{
 assert.equal(hubPageOf('signal'),'signal');assert.equal(hubPageOf('alertBtn'),'alerts');
 assert.equal(hubPageOf('technical'),'technical');assert.equal(hubPageOf('calendar'),'calendar');
 assert.equal(hubPageOf('compareBtn'),null);
 for(const p of ['signal','alerts','technical','calendar'])assert.ok(HUB_PAGES[p]);
 assert.ok(hubItemIds().includes('compareBtn'));
});
test('no horizontal tab bar; back handled before closing; signal icon exists',()=>{
 const ui=read('src/mobile-ui.js'),app=read('src/app.js'),html=read('index.html');
 assert.ok(!ui.includes('data-hub-tab'),'tab bar markup still present');
 assert.match(ui,/window\.twSheetBack=/);
 assert.match(app,/window\.twSheetBack\?\.\(\)\)return;/);
 assert.match(app,/twSheetDepth===2\?2:1/);
 assert.match(html,/<symbol id="i-signal"/);
});
