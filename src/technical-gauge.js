// Gauge sentimen Teknikal (Tahap 4). Pure ESM, dihitung client-side dari candle yang
// terlihat + indikator yang sudah ada (EMA/SMA/RSI/MACD/Stoch di src/ta.js).
// TIDAK ada nilai karangan: tiap komponen skor ditampilkan agar transparan; bila data
// kurang, kembalikan insufficient=true (bukan angka palsu).
// Skor -100..100 -> Sangat Jual (-100..-60), Jual (-60..-20), Netral (-20..20),
// Beli (20..60), Sangat Beli (60..100).
import {ema,rsi,macd,stoch} from './ta.js';
const ok=Number.isFinite;
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
function comp(name,value,note){return {name,value,note}}
export function technicalGauge(candles){
 const cs=Array.isArray(candles)?candles:[];
 const C=cs.map(c=>c.close);
 if(cs.length<50||!C.every(ok))return {score:null,label:'Data kurang',insufficient:true,components:[]};
 const last=C.at(-1),n=cs.length;
 const e9=ema(C,9),e21=ema(C,21),e50=ema(C,50),e200=n>=200?ema(C,200):null;
 const r=rsi(C,14),[macdLine,macdSig]=macd(C),stochK=stoch(C,C.map(c=>c.high),C.map(c=>c.low),14);
 const components=[];
 // Tren (Moving Average): harga vs EMA 9/21/50/200 + EMA50 vs EMA200.
 let maScore=0,maN=0;
 for(const [series,label] of [[e9,'EMA 9'],[e21,'EMA 21'],[e50,'EMA 50'],[e200,'EMA 200']]){
  if(!series||!ok(series.at(-1)))continue;
  const above=last>series.at(-1);maScore+=above?1:-1;maN++;
  components.push(comp(`Harga vs ${label}`,above?1:-1,above?'di atas':'di bawah'));
 }
 if(ok(e50.at(-1))&&e200&&ok(e200.at(-1))){
  const golden=e50.at(-1)>e200.at(-1);maScore+=golden?1:-1;maN++;
  components.push(comp('EMA 50 vs EMA 200',golden?1:-1,golden?'golden cross (50 di atas 200)':'death cross (50 di bawah 200)'));
 }
 const ma=maN?maScore/maN:0;
 // Oscillator: RSI, MACD histogram, Stoch.
 let osScore=0,osN=0;
 const rLast=r.at(-1);
 if(ok(rLast)){
  const v=rLast>70?-1:rLast<30?1:(rLast-50)/20;osScore+=clamp(v,-1,1);osN++;
  components.push(comp('RSI 14',clamp(v,-1,1),`RSI ${rLast.toFixed(0)}`));
 }
 const hist=macdLine.at(-1)-macdSig.at(-1);
 if(ok(hist)){const v=hist>0?1:-1;osScore+=v;osN++;components.push(comp('MACD',v,hist>0?'histogram positif':'histogram negatif'))}
 const k=stochK.at(-1);
 if(ok(k)){const v=k>80?-1:k<20?1:(k-50)/30;osScore+=clamp(v,-1,1);osN++;components.push(comp('Stochastic',clamp(v,-1,1),`%K ${k.toFixed(0)}`))}
 const os=osN?osScore/osN:0;
 // Bobot: tren 60%, oscillator 40% (tren lebih stabil di timeframe chart).
 const score=Math.round((ma*0.6+os*0.4)*100);
 const label=score<=-60?'Sangat Jual':score<=-20?'Jual':score<20?'Netral':score<60?'Beli':'Sangat Beli';
 return {score,label,insufficient:false,components,weights:{trend:0.6,oscillator:0.4}};
}
