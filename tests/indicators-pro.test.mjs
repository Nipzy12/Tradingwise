// Indicators pro: TA formulas vs. hand-computed / naive reference implementations, script interpreter,
// catalog scripts, migration, legend action model, structure helpers.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../src/ta.js';
import {srlevels,sdzones,autotrend,pivotpoints,zigzag,smc} from '../src/ta-structure.js';
import {runScript,inspectScript,parseScript,SUPPORTED_FUNCTIONS} from '../src/script-engine.js';
import {BUILTIN_INDICATORS,CATEGORIES,LEGACY_IDS} from '../src/indicator-scripts.js';
import * as R from '../src/indicator-registry.js';
import {compilePineSubset,EXAMPLE} from '../src/pine.js';
import {pineSubsetIssues} from '../src/ai-pine.js';
import {AGENT_INDICATORS,validateToolArgs} from '../src/ai-agent.js';
import {normalizeUiPreferences} from '../src/ui-preferences.js';

const close=v=>(a,b,eps=1e-6,msg='')=>assert.ok(Math.abs(a-b)<=eps*Math.max(1,Math.abs(b)),`${msg} ${a} ≠ ${b}`);
const near=close();
const N=160;
const C=Array.from({length:N},(_,i)=>{const base=100+12*Math.sin(i/7)+i*.15+4*Math.cos(i/2.3);const o=base+Math.sin(i*1.7)*1.5,c=base+Math.cos(i*1.3)*1.5;return {time:1764547200+i*3600,open:o,high:Math.max(o,c)+1+Math.abs(Math.sin(i))*2,low:Math.min(o,c)-1-Math.abs(Math.cos(i))*2,close:c,volume:1000+500*Math.abs(Math.sin(i/3))+i}});
const col=k=>Float64Array.from(C,c=>c[k]);
const H=col('high'),L=col('low'),Cl=col('close'),V=col('volume');
// ---- naive references (scalar loops, straight from the textbook definitions)
const rSMA=(a,n,i)=>{let s=0;for(let k=i-n+1;k<=i;k++)s+=a[k];return s/n};
const rEMA=(a,n)=>{const out=Array(a.length).fill(NaN),al=2/(n+1);out[n-1]=rSMA(a,n,n-1);for(let i=n;i<a.length;i++)out[i]=al*a[i]+(1-al)*out[i-1];return out};
const rRMA=(a,n,start=0)=>{const out=Array(a.length).fill(NaN);out[start+n-1]=rSMA(a,n,start+n-1);for(let i=start+n;i<a.length;i++)out[i]=(out[i-1]*(n-1)+a[i])/n;return out};
const rTR=i=>i===0?H[0]-L[0]:Math.max(H[i]-L[i],Math.abs(H[i]-Cl[i-1]),Math.abs(L[i]-Cl[i-1]));
const fin=a=>[...a].filter(Number.isFinite);

test('SMA / EMA / WMA match textbook definitions',()=>{
 const s=T.sma(Cl,10),e=T.ema(Cl,10),w=T.wma(Cl,5),re=rEMA([...Cl],10);
 assert.ok(Number.isNaN(s[8]));near(s[9],rSMA(Cl,10,9));near(s[100],rSMA(Cl,10,100));
 near(e[9],rSMA(Cl,10,9));near(e[150],re[150]);
 let num=0;for(let k=0;k<5;k++)num+=Cl[100-k]*(5-k);near(w[100],num/15);
});
test('RSI uses Wilder smoothing (hand-computed 3-period example)',()=>{
 const src=Float64Array.from([10,11,12,11,13,12]);const r=T.rsi(src,3);
 // changes: +1 +1 -1 +2 -1 → seed gain (1+1+0)/3, loss (0+0+1)/3 at i=3
 let g=2/3,l=1/3;near(r[3],100-100/(1+g/l));g=(g*2+2)/3;l=(l*2)/3;near(r[4],100-100/(1+g/l));g=(g*2)/3;l=(l*2+1)/3;near(r[5],100-100/(1+g/l));
 const big=T.rsi(Cl,14);assert.ok(fin(big).every(v=>v>=0&&v<=100));
});
test('MACD = EMA12 − EMA26, signal = EMA9 of MACD, hist = macd − signal',()=>{
 const [m,s,h]=T.macd(Cl,12,26,9);const e12=rEMA([...Cl],12),e26=rEMA([...Cl],26);
 near(m[100],e12[100]-e26[100]);const mm=[...m].slice(25);const sig=rEMA(mm,9);near(s[100],sig[100-25]);near(h[100],m[100]-s[100]);
});
test('ATR = Wilder RMA of true range; TR uses previous close',()=>{
 const a=T.atr(H,L,Cl,14),tr=T.tr(H,L,Cl);near(tr[5],rTR(5));const ref=rRMA(Array.from({length:N},(_,i)=>rTR(i)),14);near(a[13],ref[13]);near(a[120],ref[120]);
});
test('Bollinger Bands use population stdev (basis, upper, lower)',()=>{
 const [mid,up,lo]=T.bb(Cl,20,2);const i=90;const m=rSMA(Cl,20,i);let v=0;for(let k=i-19;k<=i;k++)v+=(Cl[k]-m)**2;const sd=Math.sqrt(v/20);
 near(mid[i],m);near(up[i],m+2*sd);near(lo[i],m-2*sd);near(T.stdev(Cl,20)[i],sd);
});
test('Stochastic %K raw and smoothing; Williams %R mirror',()=>{
 const i=80,n=14;let hh=-Infinity,ll=Infinity;for(let k=i-n+1;k<=i;k++){hh=Math.max(hh,H[k]);ll=Math.min(ll,L[k])}
 near(T.stoch(Cl,H,L,n)[i],100*(Cl[i]-ll)/(hh-ll));near(T.wpr(H,L,Cl,n)[i],-100*(hh-Cl[i])/(hh-ll));
});
test('CCI uses mean absolute deviation',()=>{const tp=Float64Array.from(C,c=>(c.high+c.low+c.close)/3),i=70,n=20;const m=rSMA(tp,n,i);let md=0;for(let k=i-n+1;k<=i;k++)md+=Math.abs(tp[k]-m);md/=n;near(T.cci(tp,n)[i],(tp[i]-m)/(.015*md))});
test('MOM / ROC / AO / TRIX',()=>{
 near(T.mom(Cl,10)[50],Cl[50]-Cl[40]);near(T.roc(Cl,9)[50],100*(Cl[50]-Cl[41])/Cl[41]);
 const hl2=Float64Array.from(C,c=>(c.high+c.low)/2);near(T.ao(H,L)[80],rSMA(hl2,5,80)-rSMA(hl2,34,80));
 const e1=rEMA([...Cl],18),e2=rEMA(e1.slice(17),18),e3=rEMA(e2.slice(17),18);const tri=i=>e3[i-34];near(T.trix(Cl,18)[140],100*(tri(140)-tri(139))/tri(139));
});
test('Ultimate Oscillator 7/14/28 weights 4/2/1',()=>{
 const i=120;const bp=k=>Cl[k]-Math.min(L[k],Cl[k-1]),tr=k=>Math.max(H[k],Cl[k-1])-Math.min(L[k],Cl[k-1]);const avg=n=>{let a=0,b=0;for(let k=i-n+1;k<=i;k++){a+=bp(k);b+=tr(k)}return a/b};
 near(T.uo(H,L,Cl,7,14,28)[i],100*(4*avg(7)+2*avg(14)+avg(28))/7);
});
test('HMA, DEMA, TEMA definitions',()=>{
 const n=16,w=(a,len,i)=>{let s=0,d=0;for(let k=0;k<len;k++){s+=a[i-k]*(len-k);d+=len-k}return s/d};
 const raw=Array.from({length:N},(_,i)=>i>=n-1?2*w(Cl,n/2,i)-w(Cl,n,i):NaN);near(T.hma(Cl,n)[100],w(raw,4,100));
 const e1=rEMA([...Cl],10),e2=rEMA(e1.slice(9),10),e3=rEMA(e2.slice(9),10);near(T.dema(Cl,10)[100],2*e1[100]-e2[100-9]);near(T.tema(Cl,10)[100],3*e1[100]-3*e2[100-9]+e3[100-18]);
});
test('SuperTrend: band ratchet + direction flip (Pine convention dir −1 = up)',()=>{
 const [line,dir]=T.supertrend(H,L,Cl,3,10);const a=T.atr(H,L,Cl,10);
 for(let i=20;i<N;i++){const hl2=(H[i]+L[i])/2;if(dir[i]<0){assert.ok(line[i]<=Cl[i]+1e-9);assert.ok(line[i]>=hl2-3*a[i]-1e-9)}else{assert.ok(line[i]>=Cl[i]-1e-9);assert.ok(line[i]<=hl2+3*a[i]+1e-9)}}
 assert.ok(new Set(fin(dir)).size===2,'trend flips at least once on the sample');
 // Constructed: steady rally → uptrend, then crash → downtrend.
 const up=Array.from({length:40},(_,i)=>100+i),dn=Array.from({length:20},(_,i)=>139-i*4),c=Float64Array.from([...up,...dn]);const [,d]=T.supertrend(c.map(x=>x+.5),c.map(x=>x-.5),c,3,10);assert.equal(d[35],-1);assert.equal(d[59],1);
});
test('Parabolic SAR 0.02/0.02/0.2 on a constructed uptrend',()=>{
 const h=Float64Array.from([10,11,12,13,14,15]),l=Float64Array.from([9,10,11,12,13,14]);const s=T.sar(h,l,.02,.02,.2);
 // start long at bar 1: SAR = 9, EP = 11, AF .02 → bar2 = 9 + .02·(11−9) = 9.04, clamped to the prior two lows (10, 9) → 9;
 // new high 12 → EP 12, AF .04 → bar3 = 9 + .04·(12−9) = 9.12 (below lows 11/10, no clamp); bar4 AF .06 EP 13.
 near(s[1],9);near(s[2],9);near(s[3],9.12);near(s[4],9.12+.06*(13-9.12));assert.ok([...s].slice(1).every((v,i)=>v<l[i+1]));
});
test('ADX / DMI: Wilder smoothing, +DI/−DI in 0..100',()=>{
 const [p,m,adx]=T.dmi(H,L,Cl,14,14);const i=100;
 const up=k=>H[k]-H[k-1],dw=k=>L[k-1]-L[k];const pdm=Array.from({length:N},(_,k)=>k&&up(k)>dw(k)&&up(k)>0?up(k):0),mdm=Array.from({length:N},(_,k)=>k&&dw(k)>up(k)&&dw(k)>0?dw(k):0);
 const tr=Array.from({length:N},(_,k)=>rTR(k));const sp=rRMA(pdm,14,1),sm=rRMA(mdm,14,1),st=rRMA(tr,14,1);
 near(p[i],100*sp[i]/st[i],1e-4);near(m[i],100*sm[i]/st[i],1e-4);assert.ok(fin(adx).every(v=>v>=0&&v<=100));
});
test('Ichimoku 9/26/52 (undisplaced values; plots use ±26 offsets)',()=>{
 const [conv,base,a,b]=T.ichimoku(H,L,9,26,52);const mid=(n,i)=>{let hh=-Infinity,ll=Infinity;for(let k=i-n+1;k<=i;k++){hh=Math.max(hh,H[k]);ll=Math.min(ll,L[k])}return (hh+ll)/2};
 near(conv[100],mid(9,100));near(base[100],mid(26,100));near(a[100],(mid(9,100)+mid(26,100))/2);near(b[100],mid(52,100));
 const def=BUILTIN_INDICATORS.find(d=>d.id==='ichimoku');const out=runScript(def.source,C);const offs=out.plots.map(p=>p.offset||0);assert.ok(offs.includes(25)&&offs.includes(-25),'lead +displacement-1 / lag −displacement+1: '+offs);
});
test('VWAP resets at the UTC session boundary',()=>{
 const t=Float64Array.from(C,c=>c.time),tp=Float64Array.from(C,c=>(c.high+c.low+c.close)/3);const v=T.vwap(tp,V,t,'D');
 const day=s=>Math.floor(s/86400);const first=C.findIndex((c,i)=>i>0&&day(c.time)!==day(C[i-1].time));near(v[first],tp[first]);
 let pv=0,vv=0;for(let k=first;k<first+5;k++){pv+=tp[k]*V[k];vv+=V[k]}near(v[first+4],pv/vv);
});
test('OBV, MFI, CMF',()=>{
 const o=T.obv(Cl,V);let ref=0;for(let i=1;i<=60;i++)ref+=Cl[i]>Cl[i-1]?V[i]:Cl[i]<Cl[i-1]?-V[i]:0;near(o[60]-o[0],ref);
 const tp=Float64Array.from(C,c=>(c.high+c.low+c.close)/3),i=90;let pos=0,neg=0;for(let k=i-13;k<=i;k++){const f=tp[k]*V[k];if(tp[k]>tp[k-1])pos+=f;else if(tp[k]<tp[k-1])neg+=f}near(T.mfi(tp,V,14)[i],100-100/(1+pos/neg));
 let mfv=0,vs=0;for(let k=i-19;k<=i;k++){const r=H[k]-L[k];mfv+=r?((Cl[k]-L[k])-(H[k]-Cl[k]))/r*V[k]:0;vs+=V[k]}near(T.cmf(H,L,Cl,V,20)[i],mfv/vs);
});
test('Keltner (EMA ± mult × EMA(TR)) and Donchian',()=>{
 const [mid,up,lo]=T.kc(Cl,H,L,Cl,20,2);const etr=rEMA(Array.from({length:N},(_,i)=>rTR(i)),20);near(mid[100],rEMA([...Cl],20)[100]);near(up[100],mid[100]+2*etr[100]);near(lo[100],mid[100]-2*etr[100]);
 const [du,dl,dm]=T.dc(H,L,20);near(du[100],Math.max(...H.slice(81,101)));near(dl[100],Math.min(...L.slice(81,101)));near(dm[100],(du[100]+dl[100])/2);
});
test('pivothigh / pivotlow are reported on the confirmation bar',()=>{
 const src=Float64Array.from([1,2,5,2,1,0,1]);const ph=T.pivothigh(src,2,2);assert.equal(ph[4],5);assert.ok(Number.isNaN(ph[2]));
});
// ---------------------------------------------------------------- interpreter
test('interpreter: expressions, ternary, history, tuples, := and if-blocks',()=>{
 const out=runScript(`//@version=6
indicator("t", overlay=false)
a = close - close[1]
b = a > 0 ? 1 : -1
[m, s, h] = ta.macd(close, 12, 26, 9)
c = 0.0
c := na(c[1]) ? 0 : c[1]
x = 0
if close > open
    x := 1
else
    x := -1
plot(b, "b")
plot(h, "h", style=plot.style_histogram)
plot(x, "x")
plot(math.max(m, s) - m >= 0 and true ? 1 : 0, "y")`,C);
 assert.equal(out.overlay,false);assert.equal(out.plots.length,4);
 assert.equal(out.plots[0].values[10],Cl[10]-Cl[9]>0?1:-1);assert.equal(out.plots[2].values[20],C[20].close>C[20].open?1:-1);assert.ok(out.plots[3].values.slice(40).every(v=>v===1));
 assert.equal(out.plots[1].style,'histogram');
});
test('interpreter: input schema without running + overrides + clear errors',()=>{
 const src='indicator("X", "XS")\nlen = input.int(14, "Panjang", minval=1, maxval=50, step=1)\nk = input.float(1.5, "K")\nflag = input.bool(true, "Tampil")\ncolr = input.color(color.red, "Warna")\nmode = input.string("A", "Mode", options=["A","B"])\nplot(ta.sma(close, len) * k, color=colr)';
 const meta=inspectScript(src);assert.equal(meta.title,'X');assert.equal(meta.shorttitle,'XS');
 assert.deepEqual(meta.inputs.map(i=>[i.key,i.type,i.defval]),[['len','int',14],['k','float',1.5],['flag','bool',true],['colr','color',meta.inputs[3].defval],['mode','string','A']]);
 assert.equal(meta.inputs[0].maxval,50);assert.deepEqual(meta.inputs[4].options,['A','B']);
 const base=runScript(src,C),over=runScript(src,C,{inputs:{len:5,k:2}});near(over.plots[0].values[50],2*rSMA(Cl,5,50));assert.notEqual(base.plots[0].values[50],over.plots[0].values[50]);
 const clamp=runScript(src,C,{inputs:{len:999}});near(clamp.plots[0].values[100],1.5*rSMA(Cl,50,100));
 assert.throws(()=>runScript('indicator("x")\nfor i = 0 to 10\n    plot(close)',C),/belum didukung/);
 assert.throws(()=>runScript('indicator("x")\nplot(request.security("X","D",close))',C),/belum didukung/);
 assert.throws(()=>runScript('indicator("x")\nplot(foo(close))',C),/Baris 2/);
 assert.throws(()=>parseScript('indicator("x")\nplot(close'),/Baris/);
});
test('every catalog script compiles, runs and produces finite output',()=>{
 const ids=new Set();for(const def of BUILTIN_INDICATORS){assert.ok(!ids.has(def.id),'unique '+def.id);ids.add(def.id);assert.ok(CATEGORIES.some(c=>c.id===def.category),def.id);
  const meta=inspectScript(def.source);assert.ok(meta.title,def.id);
  const out=runScript(def.source,C);// Structure scripts may legitimately find no zones on a smooth sample (constructed sequences test them below).
  const finite=def.id==='supply-demand'||out.plots.some(p=>p.values.some(Number.isFinite))||out.boxes.length||out.segments.length||out.markers.length||out.hlines.length;assert.ok(finite,'output '+def.id)}
 for(const req of ['auto-sr','supply-demand','auto-trendline','smc','pivot-points','zigzag','sma','ema','wma','hma','vwma','dema','tema','supertrend','ichimoku','psar','adx-dmi','alligator','rsi','macd','stoch','stochrsi','cci','wpr','mom','roc','ao','uo','trix','bb','atr','kc','dc','stdev','volume','vwap','obv','mfi','cmf'])assert.ok(ids.has(req),'catalog has '+req);
});
test('Pine compatibility wrapper keeps the old shape; AI helper flags unsupported features',()=>{
 const lines=compilePineSubset(EXAMPLE,C);assert.equal(lines.length,2);assert.equal(lines[0].values.length,C.length);assert.equal(lines[0].pane,'main');
 assert.ok(pineSubsetIssues('strategy("x")\nstrategy.entry("L", strategy.long)\nx = request.security(a,"D",close)\nvar float y = 0').length>=4);
 assert.deepEqual(pineSubsetIssues('indicator("x")\nplot(ta.supertrend(3, 10)[0] - ta.ema(close, 9))'),[]);
 assert.ok(SUPPORTED_FUNCTIONS.includes('ta.ichimoku'));
});
// ---------------------------------------------------------------- structure helpers
test('S&R clusters multi-touch pivots; trendline + pivot points + zigzag',()=>{
 const flat=[];for(let i=0;i<120;i++){const ph=i%20;const c=ph<10?100+ph:110-(ph-10);flat.push({time:i*3600,open:c-.2,high:c+.5,low:c-.5,close:c,volume:1})}
 const sr=srlevels(flat,3,3,.5,2,6,500);assert.ok(sr.levels.some(l=>Math.abs(l.price-110.5)<.6&&l.touches>=5),JSON.stringify(sr.levels));assert.ok(sr.levels.some(l=>Math.abs(l.price-99.5)<.6));
 const tl=autotrend(flat,3,3);assert.ok(tl.lines?.length||tl.resistance||tl.support,'autotrend returns lines');
 const day=[];for(let d=0;d<3;d++)for(let h=0;h<24;h++){const t=Date.UTC(2026,11,1+d,h)/1000;day.push({time:t,open:100,high:100+d+(h===5?10:0),low:100-d-(h===7?5:0),close:100+d,volume:1})}
 const pp=pivotpoints(day,'Harian');const k=day.length-1;const last=Object.fromEntries(['P','R1','S1','R2','S2','R3','S3'].map((n,j)=>[n,pp[j][k]]));const Hh=111,Ll=94,Cc=101,P=(Hh+Ll+Cc)/3;near(last.P,P);near(last.R1,2*P-Ll);near(last.S1,2*P-Hh);near(last.R2,P+(Hh-Ll));near(last.S2,P-(Hh-Ll));near(last.R3,Hh+2*(P-Ll));near(last.S3,Ll-2*(Hh-P));
 const zz=zigzag(flat,3,3);assert.ok(zz.points.length>=4);
});
test('Supply & demand: constructed Rally-Base-Drop and Drop-Base-Rally, mitigation',()=>{
 const cs=[];let t=0;const bar=(o,c,w=.2)=>cs.push({time:(t++)*3600,open:o,high:Math.max(o,c)+w,low:Math.min(o,c)-w,close:c,volume:1});
 for(let i=0;i<20;i++)bar(100,100+(i%2?.3:-.3));
 bar(100,106);bar(106,106.2);bar(106.2,106.1);bar(106.1,99);// RBD → supply 105.8..106.4
 for(let i=0;i<6;i++)bar(99,99+(i%2?.3:-.3));
 bar(99,93);bar(93,92.8);bar(92.8,92.9);bar(92.9,99.5);// DBR → demand
 for(let i=0;i<6;i++)bar(99.5,99.5+(i%2?.3:-.3));
 const z=sdzones(cs,3,.5,1,true,8);const sup=z.zones.find(x=>x.type==='supply'&&x.pattern==='RBD'),dem=z.zones.find(x=>x.type==='demand'&&x.pattern==='DBR');
 assert.ok(sup&&dem,JSON.stringify(z.zones));assert.ok(sup.bottom<106.3&&sup.top>106);assert.equal(sup.mitigated,false);
 bar(99.5,107.5,.2);const z2=sdzones(cs,3,.5,1,true,8);assert.ok(!z2.zones.some(x=>x.type==='supply'&&x.pattern==='RBD'&&!x.mitigated),'supply mitigated after close through');
 const s=smc(C,5);assert.ok(s.kind==='smc');
});
// ---------------------------------------------------------------- registry / persistence / legend model
test('migration: old enabled ids → instances; settings + hidden persist through export/import',()=>{
 const m=R.migrateIndicatorState({enabled:['ema9','ema21','sma20','bb','vwap','volume','rsi','macd','smc-entry-pro-v5','bogus']});
 assert.deepEqual(m.instances.map(x=>x.indicatorId),['ema','ema','sma','bb','vwap','volume','rsi','macd','smc-entry-pro-v5']);
 assert.equal(m.instances[0].inputs.len,9);assert.equal(m.instances[1].inputs.len,21);assert.equal(m.instances[2].inputs.len,20);
 assert.deepEqual(R.enabledIds(m.instances).slice(0,3),['ema9','ema','ema21']);
 assert.deepEqual(R.migrateIndicatorState({}).instances.map(x=>x.legacy||x.indicatorId),['ema9','ema21','volume']);
 let inst=R.applyLegendAction(m.instances,m.instances[6].instanceId,'settings',{inputs:{len:21},styles:{0:{color:'#ff0000'}}});inst=R.applyLegendAction(inst,inst[6].instanceId,'toggle');
 const saved=JSON.parse(JSON.stringify({indicators:inst,customScripts:[{id:'custom-a1',name:'Mine',source:EXAMPLE}]}));const back=R.migrateIndicatorState(saved);
 assert.equal(back.instances[6].inputs.len,21);assert.equal(back.instances[6].hidden,true);assert.equal(back.instances[6].styles[0].color,'#ff0000');assert.equal(back.customScripts[0].id,'custom-a1');
 const def=R.getDefinition('rsi');assert.equal(R.legendLabel(def,R.scriptSchema(def.source),back.instances[6].inputs),'RSI 21 close');
 assert.equal(R.applyLegendAction(inst,inst[0].instanceId,'remove').length,inst.length-1);
 assert.deepEqual(R.LEGEND_ACTIONS.map(a=>a.id),['toggle','settings','source','remove']);
 // instances of unknown indicators are dropped; duplicates of one indicator allowed
 assert.equal(R.normalizeInstances([{instanceId:'a',indicatorId:'nope'},{instanceId:'b',indicatorId:'ema'},{instanceId:'c',indicatorId:'ema'}]).length,2);
});
test('catalog filter: search, category, favourites first, custom scripts',()=>{
 const list=R.catalogList([{id:'custom-x1',name:'Super Saya',source:EXAMPLE}]);
 assert.ok(R.filterCatalog(list,{query:'super'}).some(d=>d.id==='supertrend'));
 assert.ok(R.filterCatalog(list,{category:'momentum'}).every(d=>d.category==='momentum'));
 assert.equal(R.filterCatalog(list,{category:'momentum'}).length,11);
 assert.equal(R.filterCatalog(list,{category:'all',favorites:['macd']})[0].id,'macd');
 assert.deepEqual(R.filterCatalog(list,{category:'favorites',favorites:['ema9']}).map(d=>d.id),['ema']);
 assert.deepEqual(R.filterCatalog(list,{category:'custom'}).map(d=>d.id),['custom-x1']);
 assert.deepEqual(normalizeUiPreferences({favorites:{indicators:['supertrend','__proto__','custom-x1','ema9']}}).favorites.indicators,['supertrend','custom-x1','ema9']);
});
test('chart model: separate panes per oscillator, hidden flags, overlays',()=>{
 const mk=id=>({inst:R.newInstance(id),def:R.getDefinition(id)});const es=[mk('rsi'),mk('macd'),mk('ema'),mk('supply-demand')];es[1].inst.hidden=true;
 for(const e of es){e.result=R.runInstance(e.inst,e.def,C);e.label=e.def.name}
 const m=R.chartModel(es,C);const panes=new Set(m.lines.map(l=>l.pane));assert.ok(panes.has('main'));assert.equal([...panes].filter(p=>p.startsWith('ind:')).length,2);
 assert.ok(m.lines.filter(l=>l.instanceId===es[1].inst.instanceId).every(l=>l.hidden));assert.ok(m.overlays.find(o=>o.instanceId===es[0].inst.instanceId).hlines.length>=2);
 const src=R.substituteDefaults(es[0].def.source,R.scriptSchema(es[0].def.source),{len:21});assert.match(src,/input\.int\(21,/);
});
test('AI agent accepts old and new indicator ids',()=>{
 for(const id of ['ema9','ema21','sma20','rsi','macd','supertrend','ichimoku','auto-sr'])assert.ok(id in AGENT_INDICATORS,id);
 assert.deepEqual(validateToolArgs('add_indicator',{indicator:'supertrend'}),{indicator:'supertrend'});
 for(const id of Object.keys(LEGACY_IDS))assert.ok(R.getDefinition(LEGACY_IDS[id].indicatorId),id);
});
