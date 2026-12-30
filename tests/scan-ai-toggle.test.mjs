import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../src/charting-replica.css',import.meta.url),'utf8');
test('Scan AI titik tiga adalah toggle master Signal dengan kartu lavender saat aktif',()=>{
  // State awal kartu dibaca dari master switch Signal yang sama (tersimpan).
  assert.ok(app.includes("tt-scanai'+(signalMasterOn()?' on':'')"));
  assert.ok(app.includes('aria-pressed="'+"'"+'+signalMasterOn()'));
  // Tap membalik master (ON: pindai+overlay, OFF: overlay dibersihkan) tanpa menutup sheet.
  assert.match(app,/if\(act==='scanai'\)\{\s*const on=!signalMasterOn\(\);setSignalMaster\(on\);/);
  assert.match(app,/b\.classList\.toggle\('on',on\);b\.setAttribute\('aria-pressed',String\(on\)\)/);
  assert.match(app,/toast\(on\?'Scan AI aktif/);
  assert.match(app,/Scan AI nonaktif/);
  // setSignalMaster menyimpan state dan membersihkan overlay saat OFF.
  assert.match(app,/function setSignalMaster\(on\)\{\s*signalSettings=normalizeSignalSettings\(\{\.\.\.signalSettings,master:!!on\}\);saveSignalSettings\(\);/);
  assert.ok(app.includes('signalOverlay.clear();updateScanAi(true);return signalSettings'));
  // Kartu aktif lavender terang teks gelap persis screenshot Charting.
  assert.match(css,/\.tt-grid-card\.on\{background:#d8ccff;color:#171321\}/);
  assert.match(css,/\.tt-grid-card\.on svg\{stroke:#171321\}/);
});

import {buildScanAiData,SCAN_FIB_RATIOS} from '../src/scan-ai-overlay.js';
test('buildScanAiData: fibo A/B/C rasio Charting + event pola dibatasi terbaru',()=>{
  const candles=Array.from({length:50},(_,i)=>({time:i,open:100,high:101,low:99,close:100}));
  const pivots=[{index:5,price:100},{index:20,price:120},{index:35,price:110}];
  const events=Array.from({length:15},(_,i)=>({kind:'pin',label:'Pin Bar',direction:'bullish',startIndex:i,endIndex:i+2}));
  const d=buildScanAiData(candles,{pivots,events});
  assert.deepEqual([...SCAN_FIB_RATIOS],[0,0.236,0.382,0.5,0.618,1]);
  assert.equal(d.fib.levels[0].price,120); // rasio 0 di B
  assert.equal(d.fib.levels.at(-1).price,100); // rasio 1 di A
  assert.ok(Math.abs(d.fib.levels[4].price-(120-20*0.618))<1e-9);
  assert.equal(d.events.length,10);
  assert.ok(d.events.every(e=>e.scanId));
  assert.equal(buildScanAiData(candles,{pivots:pivots.slice(0,2),events:[]}).fib,null);
});
test('overlay pola Scan AI terhubung ke mesin existing dan ikon bisa ditekan',()=>{
  assert.ok(app.includes('detectPatterns(win,{sensitivity:autoFiboSettings.sensitivity,'));
  assert.ok(app.includes('categories:{candlestick:true,classic:true,harmonic:true,liquidity:true,gap:true,compression:true,trendline:true,score:true}'));
  assert.match(app,/if\(!signalMasterOn\(\)\|\|!signalOverlayAllowed\(\)\)\{scanAiOverlay\.clear\(\)/);
  assert.match(app,/onSelect:ev=>showScanAiCard\(ev\)/);
  const overlay=readFileSync(new URL('../src/scan-ai-overlay.js',import.meta.url),'utf8');
  assert.match(overlay,/data-scan-fib/);
  assert.match(overlay,/data-scan-pattern/);
  assert.match(overlay,/stroke-dasharray="5 4"/);
  assert.match(css,/\.scan-ai-icon\{position:absolute;width:26px;height:26px/);
  assert.match(css,/\.scan-ai-card\{position:absolute/);
});
