// Tahap 1: hybrid storage, presisi harga (overload), shell Komunitas,
// DraggableBottomSheet (snap points) dan drum-wheel picker (magnifier + getar).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  createHybridStorage,pruneCandlePlan,candleGroupKey,PRUNE_DEFAULTS,STORES,
} from '../src/hybrid-storage.js';
import {formatSymbolPrice,setSymbolTickSize} from '../src/price-format.js';
import {shellRoute} from '../src/mobile-shell-model.js';
import {resolveSnapPoint,canCloseFromDrag,snapHeight,SNAP_POINTS} from '../src/draggable-bottom-sheet.js';
import {wheelSymbolItems,magnifierForSymbol,magnifierForTimeframe,vibrateIfEnabled} from '../src/wheel-picker.js';
import {normalizeUiPreferences,DEFAULT_UI_PREFS} from '../src/ui-preferences.js';
import {fullLabel} from '../src/timeframes.js';

const memStorage=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>{m.set(k,String(v))},removeItem:k=>{m.delete(k)}}};
const candles=(group,times,nowSec)=>times.map(t=>({symbol:group.split('|')[0],tf:group.split('|')[1],time:t,open:1,high:1,low:1,close:1,volume:0}));

// ---------- 1. Hybrid storage ----------
test('hybrid storage: prune membuang candle lama yang tidak aktif, mempertahankan yang aktif',()=>{
  const now=Date.now(),day=86400;
  const active=candles('BIQUOTE:XAUUSD|1h',[Math.floor(now/1000)-3600,Math.floor(now/1000)-7200]);
  const stale=candles('BINANCE:BTCUSDT|1h',[Math.floor(now/1000)-3*day,Math.floor(now/1000)-10*day]);
  const {keep,prune}=pruneCandlePlan([...active,...stale],{activeKeys:new Set(['BIQUOTE:XAUUSD|1h']),now});
  assert.equal(keep.length,2);
  assert.equal(prune.length,2);
  assert.ok(prune.every(c=>c.symbol==='BINANCE:BTCUSDT'));
});
test('hybrid storage: prune membatasi jumlah per simbol+timeframe ke candle terbaru',()=>{
  const now=Date.now(),base=Math.floor(now/1000);
  const many=candles('BIQUOTE:XAUUSD|1h',Array.from({length:12},(_,i)=>base-(12-i)*3600));
  const {keep,prune}=pruneCandlePlan(many,{activeKeys:new Set(['BIQUOTE:XAUUSD|1h']),maxCandlesPerKey:5,now});
  assert.equal(keep.length,5);assert.equal(prune.length,7);
  assert.equal(keep.at(-1).time,base-3600); // candle terbaru dipertahankan
  assert.equal(PRUNE_DEFAULTS.maxCandlesPerKey,500);
});
test('hybrid storage: routing local vs IDB + fallback memori bila storage/IDB tidak ada',async()=>{
  const h=createHybridStorage({storage:memStorage()});
  assert.equal(h.idbAvailable,false); // Node: tidak ada IndexedDB -> fallback memori, tidak crash
  h.light.set('theme','mode','dark');
  assert.equal(h.light.get('theme','mode'),'dark');
  assert.equal(h.light.get('watchlist','items',[]).length,0);
  assert.equal(h.light.set('bogus','x',1),false); // kategori tidak dikenal ditolak
  const recent=Math.floor(Date.now()/1000)-3600;
  const n=await h.putCandles('BIQUOTE:XAUUSD','1h',[{time:recent,open:1,high:2,low:1,close:1.5,volume:3}]);
  assert.equal(n,1);
  const got=await h.getCandles('BIQUOTE:XAUUSD','1h');
  assert.equal(got.length,1);assert.equal(got[0].close,1.5);
  assert.equal(got[0].key,'BIQUOTE:XAUUSD|1h|'+recent);
  const sigId=await h.saveSignal({symbol:'BIQUOTE:XAUUSD',tf:'1h',time:1700000000,engine:'smc',snapshot:{pending:[{entry:3756}]}});
  assert.ok(sigId);
  assert.equal((await h.listSignals('BIQUOTE:XAUUSD')).length,1);
  const jId=await h.saveJournal({symbol:'BIQUOTE:XAUUSD',result:'win',pnl:12.5});
  assert.ok(jId);assert.equal((await h.listJournal()).length,1);
  assert.equal(await h.putNewsTranslation('n1','Terjemahan berita'),true);
  assert.equal(await h.getNewsTranslation('n1'),'Terjemahan berita');
  assert.equal(await h.saveReplay('default',{account:{balance:1000}}),true);
  assert.equal((await h.getReplay('default')).account.balance,1000);
  const pruned=await h.pruneCandles(new Set([candleGroupKey('BIQUOTE:XAUUSD','1h')]));
  assert.equal(pruned.removed,0); // candle baru & aktif tidak ikut ter-prune
  assert.ok(Object.values(STORES).includes('candles'));
});
test('hybrid storage: storage yang melempar tidak membuat app crash',async()=>{
  const throwing={getItem(){throw new Error('denied')},setItem(){throw new Error('denied')},removeItem(){throw new Error('denied')}};
  const h=createHybridStorage({storage:throwing});
  assert.equal(h.light.set('theme','mode','dark'),false);
  assert.equal(h.light.get('theme','mode','fallback'),'fallback');
  assert.equal(await h.putCandles('X','1h',[{time:1,open:1,high:1,low:1,close:1}]),1); // fallback memori tetap jalan
});

// ---------- 2. Presisi harga ----------
test('formatSymbolPrice overload (simbol dulu) sama hasilnya dengan bentuk lama',()=>{
  assert.equal(formatSymbolPrice('BIQUOTE:XAUUSD',3756.11),'3756.11');
  assert.equal(formatSymbolPrice(3756.11,'BIQUOTE:XAUUSD'),'3756.11');
  assert.equal(formatSymbolPrice('BIQUOTE:EURUSD',1.085),'1.08500');
  assert.equal(formatSymbolPrice('BIQUOTE:USDJPY',150),'150.000');
  assert.equal(formatSymbolPrice('BIQUOTE:GBPJPY',191.23456),'191.235');
  assert.equal(formatSymbolPrice('XAUUSD',3756.111),'3756.11');
  assert.equal(formatSymbolPrice('BIQUOTE:XAUUSD',NaN),'–');
  setSymbolTickSize('BINANCE:DOGEUSDT',0.00001);
  assert.equal(formatSymbolPrice('BINANCE:DOGEUSDT',0.123456),'0.12346');
  assert.equal(formatSymbolPrice(0.123456,'BINANCE:DOGEUSDT'),'0.12346');
});

// ---------- 3. Navigasi mobile + Komunitas ----------
test('mobile shell: tab ke-4 Komunitas, Alert tetap bisa dibuka sebagai sidebar',()=>{
  assert.deepEqual(shellRoute('community'),{page:'community',tab:'community',sidebar:null});
  assert.deepEqual(shellRoute('alerts'),{page:'alerts',tab:'alerts',sidebar:'alerts'});
  assert.deepEqual(shellRoute('objects'),{page:'objects',tab:'chart',sidebar:'objects'});
  assert.equal(shellRoute('invalid').page,'chart');
});
test('index.html: tepat 5 tab nav (Komunitas, bukan Alert) + halaman Komunitas tanpa data palsu',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const nav=[...html.matchAll(/data-mobile-nav="([^"]+)"/g)].map(m=>m[1]);
  assert.deepEqual(nav,['watchlist','chart','explore','community','menu']);
  assert.ok(html.includes('id="mobileCommunityPage"'));
  assert.ok(html.includes('id="wheelMagnifier"'));
  assert.ok(html.includes('bottom-sheet.css'));
  for(const action of ['hotlists','news','calendar','analysis'])assert.ok(html.includes(`data-community-action="${action}"`));
  // Halaman menjelaskan sendiri bahwa tidak ada pengguna/postingan/angka komunitas —
  // jadi yang dicek: tidak ada angka komunitas palsu (mis. "12.400 member") di dalamnya.
  const community=html.split('mobileCommunityPage')[1]?.split('</section>')[0]||'';
  assert.ok(!/\d[\d.,]*\s*(member|pengguna|postingan|online)/i.test(community));
  assert.ok(!/pengguna aktif/i.test(community));
});
test('mobile-ui memakai bottom sheet baru + roda simbol dari favorit/watchlist',()=>{
  const ui=readFileSync(new URL('../src/mobile-ui.js',import.meta.url),'utf8');
  assert.match(ui,/createDraggableBottomSheet/);
  assert.match(ui,/wheelSymbolItems\(prefs\(\)\.favorites\.symbols,state\.watchlist,state\.symbol\)/);
  assert.match(ui,/wheelCenter\('symbol'/);
  assert.match(ui,/data-community-action/);
  assert.match(ui,/onSettle:hideWheelMagnifier/);
});

// ---------- 4. DraggableBottomSheet ----------
test('bottom sheet: snap points 55% / 95% / tutup dari tinggi & kecepatan drag',()=>{
  assert.deepEqual(SNAP_POINTS,{half:0.55,full:0.95,closed:0});
  assert.equal(snapHeight('half',800),440);
  assert.equal(snapHeight('full',800),760);
  assert.equal(snapHeight('closed',800),0);
  // Posisi default 440 (55%): drag kecil tetap di half
  assert.equal(resolveSnapPoint({viewportHeight:800,currentHeight:440,dragDy:20,velocityY:0}),'half');
  // Geser ke atas jauh/cepat -> penuh
  assert.equal(resolveSnapPoint({viewportHeight:800,currentHeight:440,dragDy:-200,velocityY:0}),'full');
  assert.equal(resolveSnapPoint({viewportHeight:800,currentHeight:440,dragDy:-30,velocityY:-0.9}),'full');
  // Geser ke bawah jauh/cepat -> tutup
  assert.equal(resolveSnapPoint({viewportHeight:800,currentHeight:440,dragDy:150,velocityY:0}),'closed');
  assert.equal(resolveSnapPoint({viewportHeight:800,currentHeight:440,dragDy:20,velocityY:0.9}),'closed');
  // Tinggi akhir dekat 95% -> penuh, dekat 0 -> tutup
  assert.equal(resolveSnapPoint({viewportHeight:800,currentHeight:700,dragDy:-40,velocityY:0}),'full');
  assert.equal(resolveSnapPoint({viewportHeight:800,currentHeight:200,dragDy:10,velocityY:0}),'closed');
});
test('bottom sheet: tutup hanya dari handle/header, atau isi saat scrollTop===0',()=>{
  assert.equal(canCloseFromDrag({origin:'handle',scrollTop:200}),true);
  assert.equal(canCloseFromDrag({origin:'header',scrollTop:0}),true);
  assert.equal(canCloseFromDrag({origin:'content',scrollTop:0}),true);
  assert.equal(canCloseFromDrag({origin:'content',scrollTop:120}),false);
});

// ---------- 5. Drum-wheel picker ----------
test('wheel: simbol = favorit ∪ watchlist saja, simbol aktif tetap terlihat',()=>{
  assert.deepEqual(
    wheelSymbolItems(['BIQUOTE:XAUUSD'],['BIQUOTE:XAUUSD','BINANCE:BTCUSDT'],'BINANCE:ETHUSDT'),
    ['BIQUOTE:XAUUSD','BINANCE:BTCUSDT','BINANCE:ETHUSDT']);
  assert.deepEqual(wheelSymbolItems([],[],'BIQUOTE:XAUUSD'),['BIQUOTE:XAUUSD']);
  assert.deepEqual(wheelSymbolItems(['A','A'],['A','B'],'C'),['A','B','C']);
});
test('wheel magnifier: simbol menampilkan ikon & kode, timeframe nama lengkap',()=>{
  const info=id=>({symbol:'XAUUSD',name:'Emas / Dolar AS',icon:'Au'});
  assert.deepEqual(magnifierForSymbol('BIQUOTE:XAUUSD',info),{kind:'symbol',icon:'Au',code:'XAUUSD',label:'Emas / Dolar AS'});
  assert.equal(magnifierForTimeframe('15m').label,'15 menit');
  assert.equal(magnifierForTimeframe('1h').label,'1 jam');
  assert.equal(magnifierForTimeframe('4h').label,'4 jam');
  assert.equal(fullLabel('15m'),'15 menit');
});
test('wheel vibrate: hanya bila didukung & haptics aktif',()=>{
  let calls=0;const nav={vibrate:ms=>{calls++;assert.equal(ms,10)}};
  assert.equal(vibrateIfEnabled(nav,{haptics:true}),true);
  assert.equal(calls,1);
  assert.equal(vibrateIfEnabled(nav,{haptics:false}),false);
  assert.equal(calls,1); // tidak bertambah saat haptics mati
  assert.equal(vibrateIfEnabled({},{haptics:true}),false);
  assert.equal(vibrateIfEnabled(null,{haptics:true}),false);
});
test('haptics: default ON di preferensi, dan bisa dimatikan',()=>{
  assert.equal(DEFAULT_UI_PREFS.haptics,true);
  assert.equal(normalizeUiPreferences({}).haptics,true);
  assert.equal(normalizeUiPreferences({haptics:false}).haptics,false);
  assert.equal(normalizeUiPreferences({haptics:'yes'}).haptics,true); // nilai bukan boolean -> default
});
test('CSS mobile mematikan callout/selection browser di canvas chart',()=>{
  const css=readFileSync(new URL('../src/bottom-sheet.css',import.meta.url),'utf8');
  assert.match(css,/-webkit-touch-callout:\s*none/);
  assert.match(css,/#chartStage/);
  assert.match(css,/#wheelMagnifier/);
  assert.match(css,/55dvh/);
});
