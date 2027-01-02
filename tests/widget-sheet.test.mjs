import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const app=fs.readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
test('pill tengah membuka sheet Widget, grid kiri Ruang kerja',()=>{
 assert.ok(app.includes("bar.querySelector('#v5WorkspaceBtn').onclick=()=>toggleSheet('widget')"));
 assert.ok(app.includes("bar.querySelector('#v5LayoutBtn').onclick=()=>toggleSheet('workspace')"));
 assert.ok(app.includes('function widgetSheetHtml()'));
 assert.ok(app.includes('<strong>Widget</strong>'));
 assert.ok(app.includes('data-ruang="wsort"'));
 assert.ok(app.includes('Tambah widget'));
});
test('pill tengah menampilkan widget aktif',()=>{
 assert.ok(app.includes('focusedWidget'));
 assert.ok(app.includes("WIDGET_META[focusedWidget]?.title||'Grafik'"));
});
