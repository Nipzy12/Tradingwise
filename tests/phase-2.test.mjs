import test from 'node:test';
import assert from 'node:assert/strict';
import {SESSION_ID,SESSION_DEFAULTS,normalizeSessionSettings,sessionRanges,sessionLabel,minutesToHHMM,hhmmToMinutes,formatLocalTime} from '../src/market-sessions.js';
import {SessionOverlay} from '../src/session-overlay.js';
import {snapToBar,SNAP_WEAK_PX} from '../src/mobile-drawing-model.js';
import {paletteGroups,PALETTE_GROUPS} from '../src/drawing-palette-model.js';
import {CATEGORIES} from '../src/chart-settings-ui.js';
import {SECTIONS,normalizeChartSettings,defaultChartSettings} from '../src/chart-settings-model.js';
import {readUiPreferences,writeUiPreferences} from '../src/ui-preferences.js';
import {getDefinition,catalogList} from '../src/indicator-registry.js';
import {normalizeFloatPosition,FLOAT_DEFAULT} from '../src/floating-favorites.js';
import {anchor,normalizeDrawing} from '../src/drawing-model.js';
import {positionMetrics} from '../src/position-model.js';

// ---------- Sesi Market ----------
const dayCandles=()=>Array.from({length:25},(_,i)=>({time:Date.UTC(2026,11,7,0,0)/1000+i*3600,open:100,high:101,low:99,close:100,volume:10}));
test('sesi market: jam default WIB dipetakan ke UTC dan label memakai zona perangkat',()=>{
  const ranges=sessionRanges(dayCandles(),{},{timeZone:'Asia/Jakarta'});
  const asia=ranges.find(r=>r.id==='asia'&&r.start===Date.UTC(2026,11,7,0,0)/1000);
  assert.ok(asia,'Asia 07:00 WIB = 00:00 UTC');
  assert.equal(asia.end,Date.UTC(2026,11,7,5,0)/1000,'Asia 12:00 WIB = 05:00 UTC');
  assert.equal(asia.label,'Asia 07:00–12:00');
  const london=ranges.find(r=>r.id==='london'&&r.start===Date.UTC(2026,11,7,7,0)/1000);
  assert.ok(london,'London 14:00 WIB = 07:00 UTC');
  const ny=ranges.find(r=>r.id==='newYork'&&r.start===Date.UTC(2026,11,7,12,0)/1000);
  assert.ok(ny,'New York 19:00 WIB = 12:00 UTC');
  // Zona perangkat yang sama, label berbeda: WITA (UTC+8) tampil 1 jam lebih larut.
  const wita=sessionRanges(dayCandles(),{},{timeZone:'Asia/Makassar'});
  assert.equal(wita.find(r=>r.id==='asia'&&r.start===asia.start).label,'Asia 08:00–13:00');
  assert.equal(formatLocalTime(asia.start,'Asia/Makassar'),'08:00');
});
test('sesi market: sesi yang dimatikan tidak dirender; input tidak valid kembali ke default',()=>{
  const off=sessionRanges(dayCandles(),{london:{enabled:false}},{timeZone:'UTC'});
  assert.equal(off.some(r=>r.id==='london'),false);
  assert.ok(off.some(r=>r.id==='asia'));
  const s=normalizeSessionSettings({asia:{startMin:'xx',endMin:99999,color:'red'},newYork:{startMin:1380,endMin:1200,color:'#123456'}});
  assert.equal(s.asia.startMin,SESSION_DEFAULTS.asia.startMin);
  assert.equal(s.asia.color,SESSION_DEFAULTS.asia.color);
  assert.equal(s.newYork.startMin,1200,'start/end yang terbalik diurutkan');
  assert.equal(s.newYork.endMin,1380);
  assert.equal(minutesToHHMM(450),'07:30');assert.equal(hhmmToMinutes('07:30'),450);assert.equal(hhmmToMinutes('25:00'),null);
  assert.equal(sessionLabel('Asia',0,3600,'UTC'),'Asia 00:00–01:00');
});
test('sesi market: terdaftar di katalog indikator sebagai adapter',()=>{
  const def=getDefinition(SESSION_ID);
  assert.ok(def,'market-sessions terdaftar');
  assert.equal(def.adapter,true);assert.equal(def.category,'smart');
  assert.ok(catalogList().some(x=>x.id===SESSION_ID));
  assert.equal(def.name,'Sesi Market (Asia, London, New York)');
});
test('sesi market: overlay menggambar arsiran tipis + label, ikut koordinat chart',()=>{
  const candles=dayCandles();
  const chart={candles,logicalToCoordinate:i=>50+i*10,timeToCoordinate:()=>null};
  const root={parentElement:{clientWidth:800,clientHeight:400},innerHTML:'',setAttribute(){}};
  const overlay=new SessionOverlay(chart,root);
  overlay.setData(sessionRanges(candles,{},{timeZone:'UTC'}),normalizeSessionSettings({}));
  assert.match(root.innerHTML,/Asia/);assert.match(root.innerHTML,/fill-opacity="0.07"/);
  assert.ok(overlay.renderCount>=1);
  overlay.clear();assert.equal(root.innerHTML,'');
});

// ---------- Magnet ----------
test('magnet: snap ke OHLC terdekat — lemah hanya dalam 13px, kuat selalu, mati tidak pernah',()=>{
  const v=[{price:100,y:100},{price:105,y:140},{price:110,y:180}];
  assert.equal(snapToBar(140,v,'weak').price,105);
  assert.equal(snapToBar(140+SNAP_WEAK_PX+1,v,'weak'),null);
  assert.equal(snapToBar(10,v,'strong').price,100);
  assert.equal(snapToBar(140,v,'off'),null);
  assert.equal(snapToBar(140,[{price:NaN,y:1}],'strong'),null);
});

// ---------- Palette Gambar ----------
test('bottom sheet Gambar: tab kategori + pencarian + favorit',()=>{
  const tabs=PALETTE_GROUPS.map(([id])=>id);
  for(const id of ['tools','trend','fib','patterns'])assert.ok(tabs.includes(id),id);
  const fav=paletteGroups('favorite','',['trend','fibo']);
  assert.deepEqual(fav.flatMap(g=>g.items).sort(),['fibo','trend']);
  const fib=paletteGroups('fib','',[]);
  assert.ok(fib.some(g=>g.id==='fib'&&g.items.includes('fibo')));
  const q=paletteGroups('favorite','fibo',['trend']);
  assert.ok(q.flatMap(g=>g.items).includes('fibo'),'pencarian menemukan Fib walau bukan favorit');
  assert.equal(paletteGroups('favorite','',['trend']).flatMap(g=>g.items).length,1);
});

// ---------- Chart Settings 7 kategori ----------
test('chart settings: 7 kategori TradingView ada, dan perubahan tersimpan di localStorage',()=>{
  assert.deepEqual(CATEGORIES.map(([id])=>id),['symbol','statusLine','scales','canvas','trading','alerts','events']);
  assert.deepEqual(CATEGORIES.map(([,label])=>label),['Simbol','Baris status','Skala dan garis','Canvas','Trading','Peringatan','Peristiwa']);
  assert.deepEqual(SECTIONS,['symbol','statusLine','scales','canvas','trading','alerts','events']);
  const cs=defaultChartSettings();cs.scales.scaleMode='logarithmic';cs.events.econ=false;
  const round=normalizeChartSettings(cs);
  assert.equal(round.scales.scaleMode,'logarithmic');assert.equal(round.events.econ,false);
  const storage={data:{},getItem(k){return this.data[k]??null},setItem(k,v){this.data[k]=v}};
  const prefs=readUiPreferences(storage);prefs.chartSettings=round;writeUiPreferences(storage,prefs);
  const back=readUiPreferences(storage);
  assert.equal(back.chartSettings.scales.scaleMode,'logarithmic');
  assert.equal(back.chartSettings.events.econ,false);
});

// ---------- Long/Short: R:R, risiko $, lot ----------
test('long/short: kalkulator R:R, nominal risiko $, dan ukuran lot',()=>{
  const candles=Array.from({length:40},(_,i)=>({time:1700000000+i*3600,open:100+i,high:104+i,low:98+i,close:103+i}));
  const p=(i,price)=>anchor(candles,i,price);
  const d=normalizeDrawing({type:'long',a:p(5,4000),b:p(25,4023.8),c:p(25,3990),risk:{account:1000,riskValue:1,riskUnit:'%',sizing:'risk'}},candles);
  const m=positionMetrics(d,{symbol:'BIQUOTE:XAUUSD'});
  assert.equal(Number(m.rr.toFixed(2)),2.38,'R:R 23.8 / 10');
  assert.equal(m.budget,10,'risiko 1% dari $1000 = $10');
  assert.equal(m.lots,.01,'lot dari jarak stop');assert.equal(m.stopPnL,-10);assert.equal(m.targetPnL,23.8);
  const usd=positionMetrics({...d,risk:{account:1000,riskValue:25,riskUnit:'USD',sizing:'risk'}},{symbol:'XAUUSD'});
  assert.equal(usd.lots,.02);assert.equal(usd.stopPnL,-20);
});

// ---------- Floating favorites bar ----------
test('floating favorites bar: posisi default & normalisasi rasio',()=>{
  assert.deepEqual(FLOAT_DEFAULT,{x:0.02,y:0.72});
  assert.deepEqual(normalizeFloatPosition({x:2,y:-1}),{x:1,y:0});
  assert.deepEqual(normalizeFloatPosition(null),FLOAT_DEFAULT);
  assert.deepEqual(normalizeFloatPosition({x:0.5,y:0.25}),{x:0.5,y:0.25});
});
