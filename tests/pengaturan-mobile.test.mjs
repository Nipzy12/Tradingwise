import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../src/charting-replica.css',import.meta.url),'utf8');
test('hamburger mobile = sheet Pengaturan gaya Charting',()=>{
  for(const label of ['Pengaturan','Posisi dan order','Bilah trading','Tema','Otomatis','Gelap','Terang','Pengaturan platform','Tema kustom','Bantuan','Info pribadi','Login & keamanan','Notifikasi','Akun terhubung','Bahasa','Cashback & hadiah','Keluar','Masuk / Daftar','Tamu'])
    assert.ok(app.includes(label),label);
  // tanpa langganan: tidak ada Paket/Tingkatkan/Penagihan; cashback jujur belum ada
  for(const gone of ['Paket','Tingkatkan','Penagihan'])assert.ok(!app.includes(gone),gone);
  assert.match(app,/Cashback & hadiah belum tersedia/);
  // fungsi nyata: bilah trading, tema, bahasa, notifikasi, warna candle, logout
  assert.match(app,/setBuySellVisible\(getTradingDisplayPrefs\(\)\.controls!=='buysell'\)/);
  assert.match(app,/setAppThemePreference\(pgTheme\.dataset\.pgTheme\)/);
  assert.match(app,/data-pg-lang/);
  assert.match(app,/st\.notifications\[pgNotif\.dataset\.pgNotif\]/);
  assert.match(app,/bodyUp:'#b79cff'/);
  assert.match(app,/bodyUp:'#089981'/);
  assert.match(app,/tw:auth-logout/);
  assert.match(app,/tw:open-login/);
  // menu lama tidak yatim
  for(const act of ['watchlist','signal','calendar','news','explore','community','copilot'])
    assert.ok(app.includes("chip('"+act+"'"),act);
  assert.match(css,/\.pg-avatar\{width:56px;height:56px/);
  assert.match(css,/\.pg-seg\{display:grid;grid-template-columns:repeat\(3,1fr\)/);
  assert.match(css,/\.pg-wide-btn\{width:100%;height:56px/);
});
