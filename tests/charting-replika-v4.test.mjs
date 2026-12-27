import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../src/charting-replica.css',import.meta.url),'utf8');
const ui=readFileSync(new URL('../src/workspace-ui.js',import.meta.url),'utf8');
const cs=readFileSync(new URL('../src/chart-settings-model.js',import.meta.url),'utf8');
test('v4 full-bleed: panel overlay, tanpa rail kanan/watchlist permanen',()=>{
 assert.ok(app.includes('installChartingShellV4'));
 assert.ok(css.includes('body.charting-v4 .right-icons{display:none!important}'));
 assert.ok(css.includes('body.charting-v4 .rightbar.panel-cell{position:fixed!important'));
 assert.ok(css.includes('body.charting-v4 .workbench{gap:0;padding:0'));
});
test('v4 toolbar pill ringkas + Scan AI + VS',()=>{
 assert.ok(ui.includes("pins:['1m','5m','15m','1h','4h']"));
 assert.ok(app.includes("scan.innerHTML")&&app.includes('Scan AI'));
 assert.ok(app.includes("cmp.innerHTML='<span>VS</span>'"));
});
test('v4 legend ringkas Buy/Sell Connect chip jujur',()=>{
 for(const t of ['v4BuyBtn','v4SellBtn','Connect Account','SIMULASI','legendChange'])assert.ok(app.includes(t),t);
 assert.ok(!app.includes('CASHBACK'));
});
test('v4 bar widget bawah hanya saat widget aktif + AI melayang + candle violet',()=>{
 // Tanpa widget aktif: tidak ada tab/bar melayang Script Editor sama sekali.
 assert.ok(!app.includes('v4EditorTab'));
 assert.ok(css.includes('body.charting-v4 .bottom-panel.collapsed{display:none!important}'));
 // × di bar tab menutup widget (bukan toggle buka lagi).
 assert.ok(app.includes("pc.title='Tutup widget'"));
 assert.ok(app.includes("panel.classList.add('collapsed');ui.setLayout('panelCollapsed',true)"));
 // Akses editor tetap ada via katalog + workspace Strategi.
 assert.ok(app.includes("id:'editor'")&&app.includes("applyWorkspace('strategi')"));
 assert.ok(app.includes('v4AiFab'));
 assert.ok(cs.includes("bodyUp:'#b79cff'")&&cs.includes("bodyDown:'#6d4fc2'"));
});
test('logo TV mati diganti mark LM, grid katalog keluar dari rail',()=>{
 const chart=readFileSync(new URL('../src/chart.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.ok(!chart.includes('LightweightCharts')&&chart.includes('lm-chart-engine'));
 assert.ok(!html.includes('lightweight-charts'));
 assert.ok(html.includes('class="lm-mark"')&&html.includes('>LM</div>'));
 // Katalog drawing pindah ke overflow toolbar, bukan di bawah rail lagi.
 assert.ok(app.includes("dt.innerHTML='<span>Semua drawing tools</span>'"));
 assert.ok(app.includes('overflow.insertBefore(dt,overflow.firstChild)'));
 // Engine sendiri: tidak ada atribusi library chart pihak ketiga.
 assert.ok(app.includes('LM Chart Engine'));assert.ok(!app.includes('Lightweight Charts'));
});
