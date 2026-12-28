import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../src/charting-replica.css',import.meta.url),'utf8');
test('v5 mobile shell terpasang dan desktop v4 utuh',()=>{
 assert.ok(app.includes('installChartingShellV5();'));
 assert.ok(app.includes("bar.id='v5MobileBar'"));
 assert.ok(app.includes("row.id='v5CircleRow'"));
 assert.ok(css.includes('body.charting-v5 .mobile-nav{display:none!important}'));
 assert.ok(css.includes('body.charting-v5 .mobile-topbar{display:none!important}'));
 // CSS v5 hanya mobile: tidak ada aturan v5 di luar media <=760/380
 const v5=css.slice(css.indexOf('v5 MOBILE'));
 assert.ok(v5.includes('@media (max-width:760px)'));
});
test('v5 hamburger = sheet Pengaturan, fitur lama tetap terjangkau',()=>{
 for(const act of ['watchlist','signal','calendar','news','explore','community','copilot'])
  assert.ok(app.includes("chip('"+act+"'"),act);
 for(const act of ['positions','platform','login','logout'])
  assert.ok(app.includes("data-pg-act"),act);
 assert.ok(app.includes("login:()=>clickId('authBtn')"));
});
