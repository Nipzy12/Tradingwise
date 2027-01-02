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
 assert.ok(css.includes('scroll-snap-type:x proximity'));
 assert.ok(css.includes('.v5-widget-tab.active{'));
});
