import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../src/charting-replica.css',import.meta.url),'utf8');
const overlay=readFileSync(new URL('../src/scan-ai-overlay.js',import.meta.url),'utf8');

test('Scan AI state terpisah dari master Signal',()=>{
  assert.ok(app.includes("const SCAN_AI_KEY='tradingwise-scan-ai-v1'"));
  assert.match(app,/if\(act==='scanai'\)\{\s*const on=!scanAiState\.on;setScanAi\(on\);/);
  assert.ok(app.includes("tt-scanai'+(scanAiState.on?' on':'')"));
  const seg=app.slice(app.indexOf('function setSignalMaster'),app.indexOf('function setSignalMaster')+400);
  assert.ok(!seg.includes('updateScanAi'),'master Signal tidak menyentuh Scan AI');
  assert.match(app,/if\(!scanAiState\.on\|\|!signalOverlayAllowed\(\)\)\{scanAiOverlay\.clear\(\)/);
  assert.match(css,/\.tt-grid-card\.on\{background:#d8ccff;color:#171321\}/);
});

test('toolbar Saran Mendalam/Normal, hitungan, Terima semua',()=>{
  assert.match(overlay,/data-scan-mode="mendalam"/);
  assert.match(overlay,/data-scan-mode="normal"/);
  assert.match(overlay,/Saran · \$\{count\}/);
  assert.match(overlay,/Terima semua \(\$\{count\}\)/);
  assert.match(css,/\.scan-ai-bar\{position:absolute/);
  assert.match(css,/\.scan-ai-icon\{position:absolute;width:36px;height:25px;margin:-13px 0 0 -18px;border-radius:13px/);
  assert.ok(app.includes("candles.slice(deep?-320:-160)"));
  assert.ok(app.includes('history:deep?3:2'));
});

test('klik ikon = drawing solid permanen sistem drawing existing',()=>{
  assert.match(app,/function acceptScanSuggestion\(ev/);
  assert.ok(app.includes("addDraw('rectangle'"));
  assert.ok(app.includes("'Resistance '+fmt(zone.top)"));
  assert.ok(app.includes("'Support '+fmt(zone.bottom)"));
  assert.ok(app.includes("'Trendline resistance'"));
  assert.ok(app.includes("addDraw('fibo'"));
  assert.ok(app.includes("dash:'solid'"));
  assert.ok(app.includes('scanAiOverlay.accept(ev.scanId)'));
  assert.ok(!overlay.includes('data-scan-zone-orange'),'zona oranye sementara dihapus');
  assert.ok(!app.includes('scanAiOverlay.select'));
});

const fakeEl=()=>({dataset:{},innerHTML:'',style:{},classList:{_s:new Set(['hidden']),
  add(c){this._s.add(c)},remove(c){this._s.delete(c)},contains(c){return this._s.has(c)}},
  parentElement:{clientWidth:390,clientHeight:700},setAttribute(){},addEventListener(){}});
const candles=Array.from({length:80},(_,i)=>({time:i,open:100+i,high:101+i,low:99+i,close:100+i}));
const chart={candles,logicalToCoordinate:i=>i*5,priceToCoordinate:p=>700-(p-90)*3};
const mkEv=(i)=>({kind:'double-bottom',category:'classic',label:'Double Bottom',direction:'bullish',
  startIndex:10+i,endIndex:40+i,zone:{top:145,bottom:105},neckline:145,target:160,
  points:[{index:10+i,price:105},{index:25+i,price:145},{index:40+i,price:106}],
  lines:[{from:{index:10+i,price:105},to:{index:40+i,price:106}}],markers:[{index:40+i,price:106}]});

test('antrean saran: ikon diterima diganti berikutnya, total tetap',async()=>{
  const {ScanAiOverlay,buildScanAiData,SCAN_FIB_RATIOS}=await import('../src/scan-ai-overlay.js');
  assert.deepEqual([...SCAN_FIB_RATIOS],[0,0.236,0.382,0.5,0.618,1]);
  const root=fakeEl(),icons=fakeEl(),bar=fakeEl(),card=fakeEl();
  const ov=new ScanAiOverlay(chart,root,icons,bar,card,{format:v=>v.toFixed(2),scaleWidth:()=>60,currentPrice:()=>150,trendText:()=>'Tren 5M: naik 1.20% (20 candle)'});
  const events=Array.from({length:12},(_,i)=>mkEv(i));
  ov.setData(buildScanAiData(candles,{pivots:[{index:5,price:95},{index:25,price:145},{index:45,price:110}],events}));
  assert.match(bar.innerHTML,/Saran · 6/);
  assert.match(bar.innerHTML,/Terima semua \(6\)/);
  assert.equal(ov.visible().length,6);
  assert.ok(ov.queue.length>6);
  assert.match(root.innerHTML,/stroke-dasharray="5 4"/);
  assert.match(icons.innerHTML,/data-scan-pattern/);
  const first=ov.visible()[0];
  ov.accept(first.scanId);
  assert.equal(ov.visible().length,6,'total tetap, diganti saran berikutnya');
  assert.ok(!ov.visible().some(e=>e.scanId===first.scanId));
  assert.match(bar.innerHTML,/Saran · 6/);
  ov.setMode('mendalam');
  assert.equal(ov.visible().length,10);
  assert.match(bar.innerHTML,/Saran · 10/);
  const before=ov.queue.length;
  const taken=ov.acceptAllVisible();
  assert.equal(taken.length,10);
  assert.equal(ov.queue.length,before-10);
  ov.clear();
  assert.equal(bar.innerHTML,'');
  assert.ok(bar.classList.contains('hidden'));
  assert.equal(icons.innerHTML,'');
});

test('hover/long-press kartu penjelasan + Tambahkan ke grafik + Tanya AI',async()=>{
  const {ScanAiOverlay,buildScanAiData}=await import('../src/scan-ai-overlay.js');
  const root=fakeEl(),icons=fakeEl(),bar=fakeEl(),card=fakeEl();
  const ov=new ScanAiOverlay(chart,root,icons,bar,card,{format:v=>v.toFixed(2),scaleWidth:()=>60,currentPrice:()=>150,trendText:()=>'Tren 5M: naik 1.20% (20 candle)'});
  ov.setData(buildScanAiData(candles,{pivots:[],events:[mkEv(0)]}));
  const ev=ov.visible()[0];
  ov.showCard(ev,{style:{left:'200px',top:'300px'}});
  assert.ok(!card.classList.contains('hidden'));
  assert.match(card.innerHTML,/Double Bottom/);
  assert.match(card.innerHTML,/Bullish/);
  assert.match(card.innerHTML,/145\.00/);
  assert.match(card.innerHTML,/-3\.33%/);
  assert.match(card.innerHTML,/Tren 5M: naik/);
  assert.match(card.innerHTML,/data-scan-add>Tambahkan ke grafik/);
  assert.match(card.innerHTML,/data-scan-ask>Tanya AI/);
  ov.hideCard();
  assert.ok(card.classList.contains('hidden'));
  assert.match(overlay,/longPressFired=true;this\.showCard\(ev,btn\)\},450\)/);
  assert.match(overlay,/pointerover/);
});

test('tombol × toolbar Saran menutup Scan AI, drawing tetap',async()=>{
  const {ScanAiOverlay,buildScanAiData}=await import('../src/scan-ai-overlay.js');
  const root=fakeEl(),icons=fakeEl(),bar=fakeEl(),card=fakeEl();
  let closed=0;const handlers={};
  bar.addEventListener=(t,f)=>{handlers[t]=f};
  const ov=new ScanAiOverlay(chart,root,icons,bar,card,{format:v=>v.toFixed(2),scaleWidth:()=>60,onClose:()=>{closed++;ov.clear()}});
  ov.setData(buildScanAiData(candles,{pivots:[],events:[mkEv(0)]}));
  assert.match(bar.innerHTML,/data-scan-close aria-label="Tutup Scan AI"/);
  assert.ok(bar.innerHTML.indexOf('Terima semua')<bar.innerHTML.indexOf('data-scan-close'),'× sesudah Terima semua');
  handlers.click({target:{closest:sel=>sel==='[data-scan-close]'?{}:null}});
  assert.equal(closed,1);
  assert.equal(bar.innerHTML,'');assert.ok(bar.classList.contains('hidden'));
  assert.equal(icons.innerHTML,'');
  assert.match(app,/onClose:\(\)=>\{setScanAi\(false\)/);
  assert.match(css,/\.scan-bar-close\{/);
});

test('drawing hasil Scan AI berlabel teks jenisnya',()=>{
  const drawings=readFileSync(new URL('../src/drawings.js',import.meta.url),'utf8');
  assert.ok(app.includes("'Trendline resistance'")&&app.includes("'Trendline support'"));
  assert.ok(app.includes("'Resistance '+fmt(zone.top)")&&app.includes("'Support '+fmt(zone.bottom)"));
  assert.ok(app.includes("addDraw('fibo'")&&app.includes("showText:true"));
  assert.match(drawings,/else if\(d\.text\)label\(Math\.max\(2,Math\.min\(right-120,\(a\.x\+b\.x\)\/2\+6\)\)/,'label trendline');
  assert.match(drawings,/if\(d\.text\)label\(Math\.max\(2,Math\.min\(a\.x\+5/,'label support/resistance');
  assert.match(drawings,/if\(d\.text&&points\.length\)label/,'label pola polyline');
});
