import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const app=fs.readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
test('pill tengah membuka sheet Widget, grid kiri Ruang kerja',()=>{
 assert.ok(app.includes("toggleSheet('widget')"));
 assert.ok(app.includes("bar.querySelector('#v5LayoutBtn').onclick=()=>toggleSheet('workspace')"));
 assert.ok(app.includes('function widgetSheetHtml()'));
 assert.ok(app.includes('<strong>Widget</strong>'));
 assert.ok(app.includes('data-ruang="wsort"'));
 assert.ok(app.includes('Tambah widget'));
});
test('tab bawah deretan widget aktif bisa digeser, tap pindah, tab aktif buka sheet',()=>{
 const css=fs.readFileSync(new URL('../src/charting-replica.css',import.meta.url),'utf8');
 assert.ok(app.includes('id="v5WidgetTabs"'));
 assert.ok(app.includes('data-widget-tab'));
 assert.ok(app.includes('openWorkspaceWidget(workspaceState.tab,id)'));
 assert.ok(css.includes('.v5-widget-tabs{flex:1;min-width:0;display:flex'));
 assert.ok(css.includes('overflow-x:auto'));
 assert.ok(css.includes('scroll-snap-type:x mandatory'));
 assert.ok(css.includes('.v5-widget-tab.active{'));
});
test('geser tab berhenti snap tengah langsung aktif, IDE mobile full halaman',()=>{
 const css=fs.readFileSync(new URL('../src/charting-replica.css',import.meta.url),'utf8');
 assert.ok(app.includes("tabsEl.addEventListener('scroll'"));
 assert.ok(app.includes('tabScrollTimer=setTimeout'));
 assert.ok(app.includes('tabsEl.scrollLeft+tabsEl.clientWidth/2'));
 assert.ok(css.includes('scroll-snap-type:x mandatory'));
 assert.ok(css.includes('scroll-snap-align:center'));
 assert.ok(app.includes("classList.toggle('ide-full'"));
 assert.ok(app.includes('Tambahkan ke grafik'));
 assert.ok(app.includes('Skrip belum disimpan'));
 assert.ok(css.includes('body.charting-v5.ide-full .bottom-panel{position:fixed!important;inset:0 0 60px 0!important'));
});
test('IDE mobile rapi: huruf kecil, bar aksi undo/redo/save/tambah muat',()=>{
 const css=fs.readFileSync(new URL('../src/charting-replica.css',import.meta.url),'utf8');
 const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.ok(css.includes('body.charting-v5.ide-full #pineCode{font-size:12px;line-height:17px'));
 assert.ok(css.includes('body.charting-v5.ide-full .line-numbers{width:34px'));
 assert.ok(css.includes('text-overflow:ellipsis'));
 assert.ok(html.includes('id="ideUndo"')&&html.includes('id="ideRedo"'));
 assert.ok(app.includes("ideHist('undo')")&&app.includes("ideHist('redo')"));
});
