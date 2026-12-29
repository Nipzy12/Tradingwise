import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {formatQty,chartMarkers,styledChartMarkers,createAccount,openPosition} from '../src/paper-trading.js';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('qty badge ringkas maks 4 angka signifikan',()=>{
 assert.equal(formatQty(0.0027854222142992434),'0.002785');
 assert.equal(formatQty(0.01),'0.01');
 const acc=createAccount(10000);
 openPosition(acc,{symbol:'XAUUSD',side:'buy',qty:0.0027854222142992434,price:3589.81,time:1},()=>3589.81);
 assert.equal(chartMarkers(acc,'XAUUSD')[0].title,'Sim LONG 0.002785');
 assert.equal(styledChartMarkers(acc,'XAUUSD',3589.81)[0].label,'Sim LONG 0.002785');
});

test('statistik Bar Replay hanya tampil saat sesi replay aktif',()=>{
 const src=read('src/replay-ui.js');
 assert.match(src,/statsRoot\.classList\.toggle\('hidden',!session\)/);
});

test('panel bawah terbuka selalu punya tombol × penutup',()=>{
 const html=read('index.html'),css=read('src/charting-replica.css'),app=read('src/app.js');
 assert.match(html,/id="panelCollapse"[^>]*aria-label="Tutup panel">×</);
 assert.match(css,/\.bottom-panel:not\(\.collapsed\) \.panel-tabs\{display:flex!important/);
 assert.match(app,/\$\('panelCollapse'\)\.onclick=\(\)=>\{const panel=\$\('bottomPanel'\);panel\.classList\.add\('collapsed'\)/);
});

test('konfirmasi order bilah trading membuka panel trade, bukan replay',()=>{
 const app=read('src/app.js');
 assert.match(app,/paperOpen\(\{side,qty,leverage:1,confirmed:true\}\);setPanel\('trade'\)/);
});
