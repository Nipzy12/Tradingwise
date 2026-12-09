// Tahap 4: Signal Engine, Layout Manager, Gauge Teknikal.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {closedCandles,runSignalEngine,detectSupplyDemand,detectBreakoutRetest,detectTrendRsiDiv,detectSmcSweep,smcBacktestTrades,evaluateOutcome,microBacktest,wrBadge,normalizeSignalSettings} from '../src/signal-engine.js';
import {createLayoutStore,enterSignalSnapshot,exitSignalSnapshot,purgeDueSignalLayouts,purgeCountdownText,SIGNAL_LAYOUT_NAME,PURGE_AFTER_MS} from '../src/signal-layouts.js';
import {technicalGauge} from '../src/technical-gauge.js';

// --- builders ---
let T=1700000000;
const bar=(o,h,l,c,extra={})=>({time:T+=60,open:o,high:h,low:l,close:c,volume:100,...extra});
const fromCloses=(closes,spread=0.4)=>{T=1700000000;return closes.map(c=>bar(c-0.2,c+spread,c-spread,c))};
const rising=(n,start=100,step=0.5)=>{const out=[];let p=start;for(let i=0;i<n;i++){p+=step;out.push(p)}return out};
const falling=(n,start=150,step=0.5)=>{const out=[];let p=start;for(let i=0;i<n;i++){p-=step;out.push(p)}return out};

test('anti-repaint: bar berjalan tidak mengubah sinyal engine',()=>{
 const cs=fromCloses(rising(120,100,0.4));
 const a=runSignalEngine(cs,{},{symbol:'BINANCE:BTCUSDT',tf:'1h'});
 const openBar={...cs.at(-1),time:cs.at(-1).time+60,close:cs.at(-1).close+50,isOpen:true};
 const b=runSignalEngine([...cs,openBar],{},{symbol:'BINANCE:BTCUSDT',tf:'1h'});
 assert.deepEqual(b,a);
 const future={...cs.at(-1),time:Math.floor(Date.now()/1000)+3600,close:999};
 assert.deepEqual(runSignalEngine([...cs,future],{},{symbol:'BINANCE:BTCUSDT',tf:'1h'}),a);
});
test('closedCandles membuang bar isOpen dan bar masa depan',()=>{
 const cs=fromCloses([100,101,102]);
 const open={...cs[2],time:cs[2].time+60,isOpen:true};
 assert.equal(closedCandles([...cs,open]).length,3);
});
test('evaluateOutcome: TP dulu, SL, lalu Invalid (close)',()=>{
 const base={side:1,entry:100,sl:98,tp:104,invalid:97,bar:5};
 const after=(i,fn)=>{const cs=fromCloses([100,100,100,100,100,100,100]);const c={...cs[6]};fn(c);cs[6]=c;return cs};
 assert.equal(evaluateOutcome(base,after(5,c=>{c.high=105})).status,'Hit TP');
 assert.equal(evaluateOutcome(base,after(5,c=>{c.low=97.5})).status,'Hit SL');
 assert.equal(evaluateOutcome(base,after(5,c=>{c.low=98.5;c.close=96.5})).status,'Invalid');
 assert.equal(evaluateOutcome(base,fromCloses([100,100,100,100,100,100,101])).status,'open');
 const short={...base,side:-1,entry:100,sl:102,tp:96,invalid:103};
 assert.equal(evaluateOutcome(short,after(5,c=>{c.low=95})).status,'Hit TP');
});
test('supply-demand: retest zona segar memberi sinyal long dengan SL/TP valid',()=>{
 // Leg-in turun kuat, 2 bar base kecil, leg-out naik kuat, lalu harga kembali ke zona.
 // Bar dibuat eksplisit (open/close berarah) agar body candle benar-benar bearish/bullish.
 const B=(o,h,l,c)=>bar(o,h,l,c);
 const pre=[];for(let i=0;i<20;i++){const c=112-i*0.1;pre.push(B(c+0.05,c+0.4,c-0.4,c))}
 const cs=[...pre,
  B(112,112.4,109.6,110),B(110,110.4,107.6,108),B(108,108.4,105.6,106), // leg-in turun
  B(106.0,106.3,105.8,106.1),B(106.1,106.2,105.9,106.0),              // base kecil
  B(106.0,108.4,105.6,108),B(108,110.9,107.6,110.5),B(110.5,113.4,110.1,113), // leg-out naik
  B(113,113.4,111.6,112),B(112,112.4,109.6,110),B(110,110.4,107.6,108),B(108,108.4,106.0,106.1)]; // retest ke zona
 const sigs=detectSupplyDemand(cs,{symbol:'BIQUOTE:XAUUSD',tf:'1h',rr:2});
 assert.ok(sigs.length>=1,'harusnya ada sinyal retest demand');
 const s=sigs.at(-1);
 assert.equal(s.side,1);assert.ok(s.sl<s.entry&&s.entry<s.tp);
 assert.equal(s.reason.kind,'zone');
});
test('breakout-retest: penembusan + retest memberi sinyal searah',()=>{
 // Resistance 102 berulang (pivot high), breakout, lalu retest.
 const path=[];
 let p=98;
 const push=(c,n=1)=>{for(let k=0;k<n;k++)path.push(c)};
 push(98,6);push(99,2);push(100,2);push(101,2);push(102,1);push(101,2);push(100,2);push(99,2);push(98,2);
 push(99,2);push(100,2);push(101,2);push(102,1);push(101,2);push(100,2);push(99,2);push(98,2);
 push(99,2);push(100,2);push(101,2);push(102,1);push(101,2);push(100,2);push(99,2);push(98,2);
 push(99,2);push(100,2);push(101,2);push(102,1);push(103,1);push(104,1);push(103.5,1);push(102.2,1);push(102.8,1);push(103.5,1);
 const cs=fromCloses(path);
 const sigs=detectBreakoutRetest(cs,{symbol:'BINANCE:BTCUSDT',tf:'1h',rr:2});
 assert.ok(sigs.length>=1,'harusnya ada sinyal breakout-retest');
 const s=sigs.at(-1);
 assert.equal(s.side,1);assert.ok(s.sl<s.entry&&s.entry<s.tp);
 assert.equal(s.reason.kind,'breakout');
});
test('trend-rsi-div: sinyal (bila ada) sejalan dengan filter EMA dan punya struktur valid',()=>{
 const cs=fromCloses([...rising(220,100,0.3),...falling(20,166,1.2),...rising(20,142,0.8),...falling(15,158,1.4),...rising(25,137,0.9)]);
 const sigs=detectTrendRsiDiv(cs,{symbol:'BINANCE:BTCUSDT',tf:'1h',rr:2});
 for(const s of sigs){
  assert.ok([-1,1].includes(s.side));
  assert.ok(s.side===1?s.sl<s.entry&&s.entry<s.tp:s.sl>s.entry&&s.entry>s.tp);
  assert.equal(s.reason.kind,'divergence');
 }
});
test('smc-sweep: tidak repaint & struktur sinyal valid',()=>{
 const cs=fromCloses([...rising(80,100,0.4),...falling(10,132,1),...rising(30,122,0.6)]);
 const sigs=detectSmcSweep(cs,{symbol:'BINANCE:BTCUSDT',tf:'1h'});
 for(const s of sigs){
  assert.equal(s.method,'smc-sweep');
  assert.ok(s.side===1?s.sl<s.entry&&s.entry<s.tp:s.sl>s.entry&&s.entry>s.tp);
  assert.equal(s.bar,cs.length-1);
 }
 const trades=smcBacktestTrades(cs,{tf:'1h'});
 assert.ok(Array.isArray(trades));
});
test('micro-backtest: badge WR transparan, sampel <10 diberi peringatan',()=>{
 const closes=[110,108,106,106.1,106.0,108,110.5,113,112,110,108,106.5,107,109,111,113,112,110,108,106.5,107.5,110,112,114,113,111,109,107,106.5,108];
 const cs=fromCloses(closes);
 const res=microBacktest(cs,'supply-demand',{rr:'1:2'},{symbol:'BIQUOTE:XAUUSD',tf:'1h'});
 assert.ok(res.total>=0);
 assert.ok(res.winRate===null||(res.winRate>=0&&res.winRate<=100));
 const badge=wrBadge(res);
 assert.match(badge.text,/^(WR \d+(\.\d)?% \(\d+\/\d+\)|Belum ada sampel) • RR 1:2$/);
 assert.equal(badge.lowSample,res.total<10);
 assert.equal(wrBadge({total:0,rr:'1:2'}).lowSample,true);
});
test('confluence all: butuh >=2 metode searah',()=>{
 const cs=fromCloses(rising(120,100,0.4));
 const any=runSignalEngine(cs,{confluence:'any'},{symbol:'BINANCE:BTCUSDT',tf:'1h'});
 const all=runSignalEngine(cs,{confluence:'all'},{symbol:'BINANCE:BTCUSDT',tf:'1h'});
 for(const s of all)assert.ok(Array.isArray(s.methods)&&s.methods.length>=2);
 assert.ok(all.length<=any.length);
});
test('normalizeSignalSettings: default & validasi',()=>{
 const d=normalizeSignalSettings({});
 assert.equal(d.methods['smc-sweep'],true);assert.equal(d.confluence,'any');assert.equal(d.rr,'1:2');
 const x=normalizeSignalSettings({methods:{'smc-sweep':false},confluence:'all',rr:'1:3',lookback:9999});
 assert.equal(x.methods['smc-sweep'],false);assert.equal(x.confluence,'all');assert.equal(x.rr,'1:3');assert.equal(x.lookback,500);
});

// --- Layout Manager ---
function memStore(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>{m.set(k,v)},removeItem:k=>{m.delete(k)}}}
const sig={id:'smc-sweep:BINANCE:BTCUSDT:1h:1700000000',method:'smc-sweep',symbol:'BINANCE:BTCUSDT',tf:'1h',side:1,entry:100,sl:98,tp:104,invalid:97,bar:10,time:1700000000,rr:'1:2',reason:{kind:'sweep'}};
test('layout manager: buat/simpan/buka, nama unik, hapus',()=>{
 const store=createLayoutStore(memStore());
 assert.equal(store.create('Default',{symbol:'BINANCE:BTCUSDT',tf:'1h',indicators:['ema9']}).name,'Default');
 assert.equal(store.create('Default',{}),null,'nama duplikat ditolak');
 const saved=store.save({name:'Scalping',symbol:'BIQUOTE:XAUUSD',tf:'15m',indicators:[]});
 assert.ok(saved.id);
 assert.equal(store.getByName('Scalping').tf,'15m');
 assert.equal(store.list().length,2);
 assert.ok(store.remove(saved.id));
 assert.equal(store.list().length,1);
});
test('isolasi snapshot: layout pribadi aman, snapshot read-only, kembali memulihkan',()=>{
 const store=createLayoutStore(memStore());
 store.create('Default',{symbol:'BINANCE:BTCUSDT',tf:'1h',indicators:['ema9']});
 const {previous,snapshot}=enterSignalSnapshot(store,{current:{name:'Default',symbol:'BINANCE:BTCUSDT',tf:'1h',indicators:['ema9']},signal:sig});
 assert.equal(previous.name,'Default');
 assert.equal(snapshot.name,SIGNAL_LAYOUT_NAME);
 assert.equal(snapshot.readOnly,true);
 assert.equal(snapshot.symbol,'BINANCE:BTCUSDT');
 assert.equal(store.getByName(SIGNAL_LAYOUT_NAME).signalId,sig.id);
 const back=exitSignalSnapshot(store,previous.id);
 assert.equal(back.name,'Default');
 assert.deepEqual(back.indicators,['ema9']);
});
test('auto-purge 30 menit: countdown, hapus yang kedaluwarsa, tunda bila dibuka',()=>{
 const store=createLayoutStore(memStore());
 const now=Date.now();
 const mk=(id,outcomeAt)=>store.save({id,name:SIGNAL_LAYOUT_NAME,symbol:'BINANCE:BTCUSDT',tf:'1h',readOnly:true,signalId:id,outcome:'Hit TP',outcomeAt:Math.floor(outcomeAt/1000)});
 mk('s1',now-31*60*1000);mk('s2',now-10*60*1000);
 assert.equal(purgeCountdownText(now-31*60*1000+PURGE_AFTER_MS,now),'⏳ Terhapus sekarang');
 assert.match(purgeCountdownText(now-10*60*1000+PURGE_AFTER_MS,now),/⏳ Terhapus dlm 20m/);
 assert.deepEqual(purgeDueSignalLayouts(store,now),['s1']);
 assert.equal(store.list().length,1);
 // Tunda bila snapshot sedang dibuka.
 mk('s3',now-40*60*1000);
 assert.deepEqual(purgeDueSignalLayouts(store,now,{openSignalId:'s3'}),[]);
 assert.equal(store.list().length,2);
 assert.equal(purgeCountdownText(null),'');
});

// --- Gauge ---
test('gauge teknikal: tren naik -> Beli, tren turun -> Jual, data kurang -> insufficient',()=>{
 const up=technicalGauge(fromCloses(rising(80,100,0.8)));
 assert.equal(up.insufficient,false);
 assert.ok(up.score>0,`skor naik harus >0, dapat ${up.score}`);
 assert.ok(['Beli','Sangat Beli'].includes(up.label),up.label);
 assert.ok(up.components.length>=3);
 assert.ok(up.components.some(c=>/RSI/.test(c.name)));
 const down=technicalGauge(fromCloses(falling(80,180,0.8)));
 assert.ok(down.score<0);
 assert.ok(['Jual','Sangat Jual'].includes(down.label));
 const short=technicalGauge(fromCloses(rising(10,100,0.5)));
 assert.equal(short.insufficient,true);
 assert.equal(short.score,null);
});
