import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../src/charting-replica.css',import.meta.url),'utf8');
const ui=readFileSync(new URL('../src/workspace-ui.js',import.meta.url),'utf8');
test('menu titik tiga mobile gaya Charting: grid, seksi, toggle jujur',()=>{
  for(const label of ['AI','Alert','Watchlist','Bandingkan','Layar penuh','Replay','Scan AI','Pengaturan','DATA PASAR','DATA ANDA','Heatmap','Order Book Profile','Sesi diperpanjang','Dividen dan pemecahan saham','Alert di grafik','Gambar','Tampilan grafik','Akun dan pengaturan trading','Urungkan','Ulangi','Duplikat','Bagikan','Atur ulang tampilan','Hapus gambar','Hapus indikator','Hapus Grafik'])
    assert.ok(app.includes(label),label);
  assert.match(app,/Tidak tersedia untuk simbol ini/);
  assert.match(app,/tog\('heatmap',false,true\)/);
  assert.match(app,/patchChartSettings\('alerts',\{lines:!cs\.alerts\.lines\}\)/);
  assert.match(app,/patchChartSettings\('symbol',\{session:/);
  assert.match(app,/drawingLayer\.hidden=!drawingLayer\.hidden/);
  assert.match(app,/undoOff=.*undoStack/);
  assert.match(css,/\.tt-grid\{display:grid;grid-template-columns:repeat\(4,1fr\)/);
  assert.match(css,/\.tt-grid-card\{height:76px/);
  assert.match(css,/\.tt-row\{[^}]*min-height:64px/);
  assert.match(css,/\.tt-toggle\.on\{background:#c9b8ff\}/);
  assert.match(ui,/patchChartSettings\(section,patch\)/);
});
