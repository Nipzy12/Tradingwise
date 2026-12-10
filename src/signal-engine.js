// Signal Engine (Tahap 4): modular, 100% anti-repaint, pure ESM — no DOM, no network.
// Aturan anti-repaint: hanya candle TERTUTUP yang dihitung. `closedCandles()` membuang bar
// dengan isOpen=true dan bar di masa depan; semua metode menerima array candle tertutup.
// Metode yang logikanya sudah ada dipakai ulang (bukan ditulis ulang):
//   SMC sweep/CHoCH/BOS/FVG/OB -> src/smc.js computeSMC (sudah on-bar-close)
//   Supply & Demand + FVG      -> src/snd-zones.js detectSnDZones() (sama dengan indikator S&D)
//   S/R + ATR                  -> src/ta-structure.js srlevels() + src/ta.js atr()
//   EMA / RSI / MACD / Stoch   -> src/ta.js
// Satu sinyal: {id, method, symbol, tf, side (1 long / -1 short), entry, sl, tp, invalid,
//   bar, time, rr, reason:{...koordinat ringan}} — reason ~1 KB, cocok disimpan di IDB.
import {computeSMC} from './smc.js';
import {srlevels} from './ta-structure.js';
import {detectSnDZones,firstRetest} from './snd-zones.js';
import {ema,rsi,macd,stoch,atr} from './ta.js';

export const SIGNAL_METHODS=Object.freeze([
 {id:'smc-sweep',label:'SMC Liquidity Sweep',desc:'Sapuan wick BSL/SSL + konfirmasi CHoCH/BOS'},
 {id:'supply-demand',label:'Supply & Demand Retest',desc:'Zona segar RBR/DBD + FVG imbalance'},
 {id:'breakout-retest',label:'Breakout & Retest',desc:'Penembusan S/R + filter ATR(14)'},
 {id:'trend-rsi-div',label:'Trend + RSI Divergence',desc:'Filter EMA 50/200 + divergensi RSI(14)'},
]);
export const METHOD_IDS=Object.freeze(SIGNAL_METHODS.map(m=>m.id));
export const RR_OPTIONS=Object.freeze(['1:1.5','1:2','1:3']);
export const DEFAULT_SIGNAL_SETTINGS=Object.freeze({
 methods:{'smc-sweep':true,'supply-demand':true,'breakout-retest':true,'trend-rsi-div':true},
 confluence:'any', // 'any' = metode mana pun, 'all' = >=2 metode searah dalam ±2 bar
 rr:'1:2', lookback:300,
});
const RR_VALUE={'1:1.5':1.5,'1:2':2,'1:3':3};
export const rrValue=rr=>RR_VALUE[rr]??2;
export function normalizeSignalSettings(input={}){
 const raw=input&&typeof input==='object'?input:{};
 const methods={};for(const id of METHOD_IDS)methods[id]=raw.methods?.[id]!==false;
 return {
  methods,
  confluence:raw.confluence==='all'?'all':'any',
  rr:RR_OPTIONS.includes(raw.rr)?raw.rr:'1:2',
  lookback:Number.isFinite(raw.lookback)?Math.max(50,Math.min(500,Math.round(raw.lookback))):300,
 };
}
const ok=Number.isFinite;
const closes=cs=>cs.map(c=>c.close);
// Hanya candle tertutup: buang bar berjalan (isOpen) dan bar di masa depan.
export function closedCandles(candles,nowSec=Math.floor(Date.now()/1000)){
 const list=Array.isArray(candles)?candles:[];
 return list.filter(c=>c&&ok(c.time)&&c.time<=nowSec&&c.isOpen!==true);
}
const sigId=(method,symbol,tf,bar,time)=>`${method}:${symbol}:${tf}:${time ?? bar}`;
function mkSignal(method,symbol,tf,side,entry,sl,tp,invalid,bar,time,rr,reason={}){
 return {id:sigId(method,symbol,tf,bar,time),method,symbol,tf,side,entry,sl,tp,invalid,bar,time,rr,reason};
}
const atrAt=(cs,i)=>{const a=atr(cs.map(c=>c.high),cs.map(c=>c.low),closes(cs),14);return a[i]};

// --- Metode 1: SMC Liquidity Sweep (bungkus computeSMC) ---
// Plan M1 SWEEP yang lahir tepat di candle tertutup terakhir = sinyal segar.
export function detectSmcSweep(candles,{symbol='?',tf='1h',rr=2,settings={}}={}){
 const cs=closedCandles(candles);if(cs.length<60)return [];
 const res=computeSMC(cs,settings,tf,{excludeLast:false});
 const last=cs.length-1;
 const sweepStruct=[...res.structures].reverse().find(s=>/SWEEP/i.test(s.label||''));
 const chochStruct=[...res.structures].reverse().find(s=>/CHoCH|BOS/i.test(s.label||''));
 return res.pending.filter(p=>p.model.startsWith('M1 SWEEP')&&p.born===last).map(p=>{
  const risk=Math.abs(p.entry-p.sl);
  return mkSignal('smc-sweep',symbol,tf,p.side,p.entry,p.sl,p.entry+p.side*risk*rr,
   p.side===1?(sweepStruct?.price??p.sl):(sweepStruct?.price??p.sl),
   last,cs[last].time,rr,{kind:'sweep',sweepPrice:sweepStruct?.price??null,
   structurePrice:chochStruct?.price??null,structureLabel:chochStruct?.label??null,
   zoneTop:p.top,zoneBottom:p.bottom,model:p.model});
 });
}
// Backtest SMC: trades dari SATU run computeSMC (bukan rolling) — jauh lebih murah.
export function smcBacktestTrades(candles,{tf='1h',settings={}}={}){
 const cs=closedCandles(candles);if(cs.length<60)return [];
 const res=computeSMC(cs,settings,tf,{excludeLast:false});
 return res.trades.filter(t=>t.status!==0).map(t=>({side:t.side,entry:t.entry,sl:t.sl,tp:t.tp,
  win:t.status===1,bar:t.born,model:t.model}));
}

// --- Metode 2: Supply & Demand Retest (+ FVG) ---
// Zona diambil dari detectSnDZones() — fungsi yang SAMA dengan indikator "Supply & Demand Zones"
// (single source of truth). Hanya zona aktif yang juga digambar indikator (belum termitigasi, maksimal
// maxZones terbaru) yang boleh memberi sinyal; retest = close pertama kembali di dalam zona SETELAH
// candle leg-out. `snd` = opsi indikator (maxBase/baseAtr/legAtr/continuation/maxZones), default sama.
export function detectSupplyDemand(candles,{symbol='?',tf='1h',rr=2,snd}={}){
 const cs=closedCandles(candles);if(cs.length<30)return [];
 const {active}=detectSnDZones(cs,snd||{});
 const out=[];
 for(const z of active){
  const height=z.top-z.bottom;if(!(height>0))continue;
  const i=firstRetest(cs,z);if(i<0)continue;
  const side=z.type==='demand'?1:-1;
  const entry=cs[i].close;
  const sl=side===1?z.bottom-height*0.1:z.top+height*0.1;
  const risk=Math.abs(entry-sl);if(!(risk>0))continue;
  out.push(mkSignal('supply-demand',symbol,tf,side,entry,sl,entry+side*risk*rr,
   side===1?z.bottom:z.top,i,cs[i].time,rr,{kind:'zone',pattern:z.pattern,
   zoneTop:z.top,zoneBottom:z.bottom,zoneTime:cs[z.left].time,
   fvgTop:z.fvg?.top??null,fvgBottom:z.fvg?.bottom??null,fvgTime:z.fvg?cs[z.fvg.left].time:null}));
 }
 return out.sort((x,y)=>x.bar-y.bar);
}

// --- Metode 3: Breakout & Retest (S/R + filter ATR(14)) ---
export function detectBreakoutRetest(candles,{symbol='?',tf='1h',rr=2}={}){
 const cs=closedCandles(candles);if(cs.length<60)return [];
 const {levels}=srlevels(cs);if(!levels.length)return [];
 const a=atr(cs.map(c=>c.high),cs.map(c=>c.low),closes(cs),14);
 const out=[];
 for(const lv of levels){
  const L=lv.price;
  for(let b=1;b<cs.length;b++){
   const prev=cs[b-1],cur=cs[b];
   if(!ok(a[b]))continue;
   const upBreak=prev.close<=L&&cur.close>L&&(cur.close-L)>=0.1*a[b]&&(cur.high-cur.low)>=0.5*a[b];
   const dnBreak=prev.close>=L&&cur.close<L&&(L-cur.close)>=0.1*a[b]&&(cur.high-cur.low)>=0.5*a[b];
   if(!upBreak&&!dnBreak)continue;
   const side=upBreak?1:-1;
   // Retest dalam 10 bar: sentuh level (toleransi 0.25 ATR) lalu close kembali ke sisi breakout.
   for(let r=b+1;r<Math.min(cs.length,b+11);r++){
    const c=cs[r],tol=0.25*(a[r]||a[b]);
    const touched=side===1?c.low<=L+tol:c.high>=L-tol;
    const held=side===1?c.close>L:c.close<L;
    if(touched&&held){
     const entry=c.close,sl=side===1?L-0.5*(a[r]||a[b]):L+0.5*(a[r]||a[b]);
     const risk=Math.abs(entry-sl);if(!(risk>0))continue;
     out.push(mkSignal('breakout-retest',symbol,tf,side,entry,sl,entry+side*risk*rr,
      L,r,cs[r].time,rr,{kind:'breakout',level:L,breakBar:b,atr:a[r]||a[b]}));
     break;
    }
    if(side===1?c.close<L-0.5*(a[r]||a[b]):c.close>L+0.5*(a[r]||a[b]))break; // gagal retest
   }
   break; // satu sinyal per level (yang pertama)
  }
 }
 return out;
}

// --- Metode 4: Trend (EMA 50/200) + RSI Divergence ---
function pivots(values,dir){ // dir 1 = high, -1 = low; pivot = ekstrem 3 bar
 const out=[];
 for(let i=2;i<values.length-2;i++){
  const v=values[i];
  if(!ok(v))continue;
  const isExt=dir===1?v>=values[i-1]&&v>=values[i+1]&&v>values[i-2]&&v>values[i+2]
   :v<=values[i-1]&&v<=values[i+1]&&v<values[i-2]&&v<values[i+2];
  if(isExt)out.push({i,price:v});
 }
 return out;
}
export function detectTrendRsiDiv(candles,{symbol='?',tf='1h',rr=2}={}){
 const cs=closedCandles(candles);if(cs.length<60)return [];
 const C=closes(cs),e50=ema(C,50),e200=ema(C,200),r=rsi(C,14);
 const n=cs.length,last=n-1;
 const uptrend=ok(e50[last])&&ok(e200[last])&&e50[last]>e200[last];
 const downtrend=ok(e50[last])&&ok(e200[last])&&e50[last]<e200[last];
 if(!uptrend&&!downtrend)return [];
 const win=40,from=Math.max(2,n-win);
 const ph=pivots(C.slice(from),1).map(p=>({...p,i:p.i+from}));
 const pl=pivots(C.slice(from),-1).map(p=>({...p,i:p.i+from}));
 const rAt=i=>r[i];
 const out=[];
 const pushDiv=(side,p1,p2)=>{
  const entry=cs[p2.i].close,a=atrAt(cs,p2.i)||(cs[p2.i].high-cs[p2.i].low)||1;
  const sl=side===1?Math.min(cs[p2.i].low,p1.price)-0.5*a:Math.max(cs[p2.i].high,p1.price)+0.5*a;
  const risk=Math.abs(entry-sl);if(!(risk>0))return;
  out.push(mkSignal('trend-rsi-div',symbol,tf,side,entry,sl,entry+side*risk*rr,
   side===1?p1.price:p1.price,p2.i,cs[p2.i].time,rr,{kind:'divergence',
   pricePivot1:p1.price,pricePivot2:p2.price,rsiPivot1:rAt(p1.i),rsiPivot2:rAt(p2.i)}));
 };
 // Bullish: harga lower-low, RSI higher-low, tren naik.
 for(let k=1;k<pl.length;k++){
  const p1=pl[k-1],p2=pl[k];
  if(p2.price<p1.price&&ok(rAt(p1.i))&&ok(rAt(p2.i))&&rAt(p2.i)>rAt(p1.i)&&uptrend)pushDiv(1,p1,p2);
 }
 for(let k=1;k<ph.length;k++){
  const p1=ph[k-1],p2=ph[k];
  if(p2.price>p1.price&&ok(rAt(p1.i))&&ok(rAt(p2.i))&&rAt(p2.i)<rAt(p1.i)&&downtrend)pushDiv(-1,p1,p2);
 }
 return out;
}

export const DETECTORS=Object.freeze({
 'smc-sweep':detectSmcSweep,
 'supply-demand':detectSupplyDemand,
 'breakout-retest':detectBreakoutRetest,
 'trend-rsi-div':detectTrendRsiDiv,
});

// Jalankan engine pada candle tertutup. Confluence 'all': hanya sinyal yang didukung >=2
// metode searah dalam ±2 bar (digabung jadi satu sinyal, methods terdaftar).
export function runSignalEngine(candles,settingsInput={},ctx={}){
 const settings=normalizeSignalSettings(settingsInput);
 const cs=closedCandles(candles);
 const enabled=METHOD_IDS.filter(id=>settings.methods[id]);
 const rr=rrValue(settings.rr);
 const all=[];
 for(const id of enabled){
  const det=DETECTORS[id];
  for(const s of det(cs,{...ctx,rr,settings:ctx.smcSettings||{}}))all.push({...s,rr:settings.rr});
 }
 all.sort((a,b)=>a.bar-b.bar);
 if(settings.confluence!=='all'||all.length<2)return all;
 return confluenceMerge(all);
}
// Confluence 'all': keep only signals backed by >=2 different methods on the same side within ±2 bars.
export function confluenceMerge(all){
 if(all.length<2)return [];
 const used=new Set(),merged=[];
 for(let i=0;i<all.length;i++){
  if(used.has(i))continue;
  const group=[all[i]];
  for(let j=i+1;j<all.length;j++){
   if(!used.has(j)&&all[j].side===all[i].side&&Math.abs(all[j].bar-all[i].bar)<=2&&all[j].method!==all[i].method){group.push(all[j]);used.add(j)}
  }
  if(group.length>=2){used.add(i);merged.push({...group[0],methods:group.map(g=>g.method),confluence:true})}
 }
 return merged;
}

// Hasil sinyal dari candle setelah sinyal (candle tertutup saja — tidak memakai harga berjalan).
// Urutan per bar: TP (wick) -> SL (wick) -> Invalid (close menembus level invalidasi).
export function evaluateOutcome(signal,candles,{maxBars=100}={}){
 const cs=closedCandles(candles);
 const start=signal.bar+1,end=Math.min(cs.length,start+maxBars);
 for(let i=start;i<end;i++){
  const c=cs[i];
  if(signal.side===1){
   if(c.high>=signal.tp)return {status:'Hit TP',bar:i,time:c.time};
   if(c.low<=signal.sl)return {status:'Hit SL',bar:i,time:c.time};
   if(ok(signal.invalid)&&c.close<signal.invalid)return {status:'Invalid',bar:i,time:c.time};
  }else{
   if(c.low<=signal.tp)return {status:'Hit TP',bar:i,time:c.time};
   if(c.high>=signal.sl)return {status:'Hit SL',bar:i,time:c.time};
   if(ok(signal.invalid)&&c.close>signal.invalid)return {status:'Invalid',bar:i,time:c.time};
  }
 }
 return {status:'open',bar:null,time:null};
}

// Rolling micro-backtest pada N candle historis terakhir (yang sudah dimuat — tanpa fetch
// tambahan). SMC memakai trades dari satu run computeSMC; metode lain di-scan per bar.
export function microBacktest(candles,methodId,settingsInput={},ctx={}){
 const settings=normalizeSignalSettings(settingsInput);
 const cs=closedCandles(candles).slice(-settings.lookback);
 const rr=rrValue(settings.rr);
 let wins=0,losses=0,total=0;
 if(methodId==='smc-sweep'){
  for(const t of smcBacktestTrades(cs,{tf:ctx.tf||'1h',settings:ctx.smcSettings||{}})){
   total++;if(t.win)wins++;else losses++;
  }
 }else{
  const det=DETECTORS[methodId];if(!det)return {method:methodId,wins:0,losses:0,total:0,winRate:null,rr:settings.rr,sample:0};
  const minBars=60;
  for(let i=minBars;i<cs.length;i++){
   const sigs=det(cs.slice(0,i+1),{...ctx,rr});
   for(const s of sigs){
    if(s.bar!==i)continue;
    const o=evaluateOutcome(s,cs.slice(0,Math.min(cs.length,i+61)),{maxBars:60});
    if(o.status==='Hit TP'){wins++;total++}
    else if(o.status==='Hit SL'||o.status==='Invalid'){losses++;total++}
   }
  }
 }
 const winRate=total?Math.round(wins/total*1000)/10:null;
 return {method:methodId,wins,losses,total,winRate,rr:settings.rr,sample:total};
}
// Teks Win Rate siap tampil: "WR 68% (34/50)" atau "Belum ada sampel" bila total = 0.
// Menerima hasil microBacktest ({winRate,wins,total}) maupun snapshot tersimpan ({wr,wins,total}).
export function formatWinRate(result){
 const total=Number(result?.total)||0;
 if(!total)return 'Belum ada sampel';
 const wins=Number(result?.wins)||0;
 let wr=Number(result?.winRate??result?.wr);
 if(!Number.isFinite(wr))wr=wins/total*100;
 return `WR ${Math.round(wr*10)/10}% (${wins}/${total})`;
}
export function wrBadge(result){
 const rr=(result?.rr)||'1:2';
 if(!result||!Number(result.total))return {text:formatWinRate(result)+' • RR '+rr,lowSample:true,winRate:null};
 return {text:formatWinRate(result)+' • RR '+rr,lowSample:Number(result.total)<10,winRate:Number(result.winRate??result.wr)};
}
