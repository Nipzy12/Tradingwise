import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../src/charting-replica.css',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const chart=readFileSync(new URL('../src/chart.js',import.meta.url),'utf8');

test('replika: stylesheet dimuat terakhir + CTA Trade + tombol Widget',()=>{
 assert.ok(html.includes('charting-replica.css'));
 assert.ok(html.indexOf('charting-replica.css')>html.indexOf('workspace-shell.css'));
 assert.ok(html.includes('id="tradeCtaBtn"'));
 assert.ok(html.includes('id="widgetCatalogBtn"'));
});

test('replika: palet navy-violet + metrik topbar/rail',()=>{
 for(const token of ['#0b0e14','#0e121b','#151a24','#2a3042','#262c3b','#7c5cff','#c9b8ff','#089981','#f23645'])assert.ok(css.includes(token),token);
 assert.match(css,/\.topbar\{height:52px/);
 assert.match(css,/\.leftbar\{width:52px/);
 assert.match(css,/\.right-icons\{width:48px/);
 assert.match(css,/data-workspace="strategi"[^}]*width:53%/);
 assert.match(css,/data-workspace="strategi"[^}]*width:47%/);
 assert.ok(chart.includes("background:'#0e121b'"));
 assert.ok(chart.includes("grid:'#1c2230'"));
});

test('replika: katalog widget jujur, screener disabled',()=>{
 assert.ok(app.includes('WIDGET_CATALOG'));
 assert.ok(app.includes("id:'screener'"));
 assert.ok(app.includes('disabled:true'));
 assert.ok(app.includes('document.body.dataset.workspace=workspaceState.tab'));
 assert.ok(!/charting\.com/i.test(app.split('WIDGET_CATALOG')[1].split('installWidgetCatalog')[0]));
});
