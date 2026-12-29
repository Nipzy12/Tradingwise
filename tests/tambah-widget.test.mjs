import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WIDGET_IDS,addWorkspaceWidget,workspaceWidgets,normalizeWorkspaceState} from '../src/workspace-model.js';

const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../src/charting-replica.css',import.meta.url),'utf8');

test('katalog Tambah widget urutan persis screenshot Charting',()=>{
 const m=app.match(/RUANG_CATALOG=\[([^\]]+)\]/);
 assert.ok(m);
 assert.deepEqual(m[1].split(',').map(x=>x.trim().replaceAll("'","")),
  ['grafik','watchlist','editor','keuangan','catatan','screener','tester','marketdepth','transaksi','feed','akun','order']);
 for(const t of ['IDE','Keuangan','Catatan','Screener','Backtest','Transaksi','Feed','Akun','Order'])
  assert.ok(app.includes("title:'"+t+"'"),t);
 assert.ok(app.includes('Market Depth')&&app.includes('tidak ada data DOM'));
 // widget lama tidak yatim
 assert.ok(app.includes('RUANG_EXTRA'));
 for(const id of ['signal','alerts','calendar','copilot','hotlists','objects','trade'])
  assert.ok(WIDGET_IDS.includes(id),id);
});

test('widget baru bisa ditambah, tersimpan, dihapus',()=>{
 for(const id of ['keuangan','catatan','screener','transaksi','feed','akun','order'])
  assert.ok(WIDGET_IDS.includes(id),id);
 let s=normalizeWorkspaceState({});
 s=addWorkspaceWidget(s,'grafik','catatan');
 assert.ok(workspaceWidgets(s,'grafik').includes('catatan'));
 s=addWorkspaceWidget(s,'grafik','order');
 assert.equal(s.focus.grafik,'order');
});

test('catatan lokal per simbol',()=>{
 assert.ok(app.includes("tradingwise-catatan-v1"));
 assert.ok(app.includes('openCatatanWidget'));
});

test('ikon panel samping hamburger = persegi garis bawah, toggle bilah trading',()=>{
 assert.ok(app.includes('id="v5PanelBtn" title="Bilah trading"'));
 assert.ok(app.includes('<rect x="4" y="5" width="16" height="14" rx="3"/><line x1="4" y1="15" x2="20" y2="15"/>'));
 assert.ok(app.includes("bar.querySelector('#v5PanelBtn').onclick=()=>{setBuySellVisible"));
});

test('bilah trading Jual nominal Beli + konfirmasi, bukan eksekusi langsung',()=>{
 for(const id of ['v5TradeBar','v5TradeSell','v5TradeBuy','v5TradeNominal','v5BidPrice','v5AskPrice'])
  assert.ok(app.includes(id),id);
 assert.ok(app.includes('Konfirmasi order simulasi'));
 assert.ok(app.includes('tradingwise-trade-nominal'));
 assert.ok(css.includes('.v5-trade-bar')&&css.includes('border-radius:99px'));
 assert.ok(css.includes('.ruang-add-card .ruang-add-item{min-height:64px'));
});
