// Tradingwise technical-analysis library: vectorised series math used by the script engine (src/script-engine.js).
// Every function takes plain arrays / Float64Arrays (NaN or null = na) and returns Float64Arrays aligned to the
// input (NaN where the value is not defined yet). Pure ESM, no dependencies; covered by tests/indicators-pro.test.mjs.
const F=n=>new Float64Array(n).fill(NaN);
const ok=Number.isFinite;
export function toSeries(src,n){
 if(src instanceof Float64Array)return src;
 if(Array.isArray(src)){const out=new Float64Array(src.length);for(let i=0;i<src.length;i++){const v=src[i];out[i]=typeof v==='number'?v:typeof v==='boolean'?+v:NaN}return out}
 const out=new Float64Array(n);out.fill(typeof src==='number'?src:typeof src==='boolean'?+src:NaN);return out;
}
const len=(n,name='length')=>{if(!Number.isInteger(n)||n<1||n>5000)throw Error(`Parameter ${name} harus bilangan bulat 1..5000 (dapat ${n})`);return n};
// ---------- moving averages ----------
export function sma(src,n){len(n);const s=toSeries(src),out=F(s.length);let sum=0,cnt=0;
 for(let i=0;i<s.length;i++){const v=s[i];if(ok(v)){sum+=v;cnt++}else{sum=0;cnt=0;continue}
  if(cnt>n){sum-=s[i-n];cnt=n}if(cnt===n)out[i]=sum/n}
 return out;}
// EMA / RMA seeded with the SMA of the first `n` valid values (TradingView-style); na gaps restart the seed.
function smoothed(src,n,alpha){const s=toSeries(src),out=F(s.length);let prev=NaN,sum=0,cnt=0;
 for(let i=0;i<s.length;i++){const v=s[i];if(!ok(v)){if(ok(prev))out[i]=NaN;continue}
  if(!ok(prev)){sum+=v;cnt++;if(cnt===n){prev=sum/n;out[i]=prev}continue}
  prev=alpha*v+(1-alpha)*prev;out[i]=prev}
 return out;}
export function ema(src,n){len(n);return smoothed(src,n,2/(n+1))}
export function rma(src,n){len(n);return smoothed(src,n,1/n)}
export function wma(src,n){len(n);const s=toSeries(src),out=F(s.length),den=n*(n+1)/2;
 for(let i=n-1;i<s.length;i++){let sum=0,bad=false;for(let k=0;k<n;k++){const v=s[i-k];if(!ok(v)){bad=true;break}sum+=v*(n-k)}if(!bad)out[i]=sum/den}
 return out;}
export function hma(src,n){len(n);const half=Math.max(1,Math.floor(n/2)),root=Math.max(1,Math.floor(Math.sqrt(n)));const a=wma(src,half),b=wma(src,n),d=F(a.length);for(let i=0;i<a.length;i++)d[i]=2*a[i]-b[i];return wma(d,root)}
export function vwma(src,vol,n){len(n);const s=toSeries(src),v=toSeries(vol,s.length),pv=new Float64Array(s.length);for(let i=0;i<s.length;i++)pv[i]=s[i]*v[i];const a=sma(pv,n),b=sma(v,n),out=F(s.length);for(let i=0;i<s.length;i++)out[i]=b[i]?a[i]/b[i]:NaN;return out}
export function dema(src,n){const e1=ema(src,n),e2=ema(e1,n),out=F(e1.length);for(let i=0;i<out.length;i++)out[i]=2*e1[i]-e2[i];return out}
export function tema(src,n){const e1=ema(src,n),e2=ema(e1,n),e3=ema(e2,n),out=F(e1.length);for(let i=0;i<out.length;i++)out[i]=3*e1[i]-3*e2[i]+e3[i];return out}
// Population standard deviation (divide by n), like Bollinger's original definition.
export function stdev(src,n){len(n);const s=toSeries(src),m=sma(s,n),out=F(s.length);for(let i=n-1;i<s.length;i++){if(!ok(m[i]))continue;let sum=0;for(let k=i-n+1;k<=i;k++)sum+=(s[k]-m[i])**2;out[i]=Math.sqrt(sum/n)}return out}
export function sum(src,n){len(n);const s=toSeries(src),out=F(s.length);let acc=0,cnt=0;for(let i=0;i<s.length;i++){const v=s[i];if(!ok(v)){acc=0;cnt=0;continue}acc+=v;cnt++;if(cnt>n){acc-=s[i-n];cnt=n}if(cnt===n)out[i]=acc}return out}
export function highest(src,n){len(n);const s=toSeries(src),out=F(s.length);for(let i=n-1;i<s.length;i++){let m=-Infinity;for(let k=i-n+1;k<=i;k++)if(s[k]>m)m=s[k];out[i]=m===-Infinity?NaN:m}return out}
export function lowest(src,n){len(n);const s=toSeries(src),out=F(s.length);for(let i=n-1;i<s.length;i++){let m=Infinity;for(let k=i-n+1;k<=i;k++)if(s[k]<m)m=s[k];out[i]=m===Infinity?NaN:m}return out}
export function change(src,n=1){const s=toSeries(src),out=F(s.length);for(let i=n;i<s.length;i++)out[i]=s[i]-s[i-n];return out}
export function shift(src,n){const s=toSeries(src),out=F(s.length);if(!Number.isInteger(n))n=Math.round(n)||0;for(let i=0;i<s.length;i++){const j=i-n;if(j>=0&&j<s.length)out[i]=s[j]}return out}
export function cum(src){const s=toSeries(src),out=F(s.length);let acc=0;for(let i=0;i<s.length;i++){if(ok(s[i]))acc+=s[i];out[i]=acc}return out}
// ---------- volatility ----------
export function tr(h,l,c){const H=toSeries(h),L=toSeries(l),C=toSeries(c),out=F(H.length);for(let i=0;i<H.length;i++)out[i]=i===0||!ok(C[i-1])?H[i]-L[i]:Math.max(H[i]-L[i],Math.abs(H[i]-C[i-1]),Math.abs(L[i]-C[i-1]));return out}
export function atr(h,l,c,n=14){return rma(tr(h,l,c),n)}
export function bb(src,n=20,mult=2){const mid=sma(src,n),sd=stdev(src,n),up=F(mid.length),lo=F(mid.length);for(let i=0;i<mid.length;i++){up[i]=mid[i]+mult*sd[i];lo[i]=mid[i]-mult*sd[i]}return [mid,up,lo]}
// Keltner: EMA basis ± mult × EMA of true range (or high-low when useTR is false).
export function kc(src,h,l,c,n=20,mult=2,useTR=true){const basis=ema(src,n),H=toSeries(h),L=toSeries(l),range=useTR?tr(h,l,c):Float64Array.from(H,(v,i)=>v-L[i]),r=ema(range,n),up=F(basis.length),lo=F(basis.length);for(let i=0;i<basis.length;i++){up[i]=basis[i]+mult*r[i];lo[i]=basis[i]-mult*r[i]}return [basis,up,lo]}
export function dc(h,l,n=20){const up=highest(h,n),lo=lowest(l,n),mid=F(up.length);for(let i=0;i<up.length;i++)mid[i]=(up[i]+lo[i])/2;return [up,lo,mid]}
// ---------- momentum ----------
export function rsi(src,n=14){len(n);const s=toSeries(src),g=F(s.length),d=F(s.length);for(let i=1;i<s.length;i++){const x=s[i]-s[i-1];if(!ok(x))continue;g[i]=Math.max(x,0);d[i]=Math.max(-x,0)}
 const ag=rma(g,n),al=rma(d,n),out=F(s.length);for(let i=0;i<s.length;i++){if(!ok(ag[i])||!ok(al[i]))continue;out[i]=al[i]===0?(ag[i]===0?50:100):100-100/(1+ag[i]/al[i])}return out}
export function macd(src,fast=12,slow=26,signal=9){const f=ema(src,fast),s=ema(src,slow),line=F(f.length);for(let i=0;i<f.length;i++)line[i]=f[i]-s[i];const sig=ema(line,signal),hist=F(f.length);for(let i=0;i<f.length;i++)hist[i]=line[i]-sig[i];return [line,sig,hist]}
export function stoch(src,h,l,n){const hh=highest(h,n),ll=lowest(l,n),s=toSeries(src),out=F(s.length);for(let i=0;i<s.length;i++){const r=hh[i]-ll[i];if(ok(r))out[i]=r===0?50:100*(s[i]-ll[i])/r}return out}
export function stochrsi(src,rsiLen=14,stochLen=14,smoothK=3,smoothD=3){const r=rsi(src,rsiLen),k=sma(stoch(r,r,r,stochLen),smoothK);return [k,sma(k,smoothD)]}
export function cci(src,n=20){const s=toSeries(src),m=sma(s,n),out=F(s.length);for(let i=n-1;i<s.length;i++){if(!ok(m[i]))continue;let dev=0;for(let k=i-n+1;k<=i;k++)dev+=Math.abs(s[k]-m[i]);dev/=n;out[i]=dev===0?0:(s[i]-m[i])/(0.015*dev)}return out}
export function wpr(h,l,c,n=14){const hh=highest(h,n),ll=lowest(l,n),C=toSeries(c),out=F(C.length);for(let i=0;i<C.length;i++){const r=hh[i]-ll[i];if(ok(r))out[i]=r===0?-50:100*(C[i]-hh[i])/r}return out}
export function mom(src,n=10){return change(src,n)}
export function roc(src,n=9){const s=toSeries(src),out=F(s.length);for(let i=n;i<s.length;i++)out[i]=s[i-n]?100*(s[i]-s[i-n])/s[i-n]:NaN;return out}
export function ao(h,l){const H=toSeries(h),L=toSeries(l),m=Float64Array.from(H,(v,i)=>(v+L[i])/2),a=sma(m,5),b=sma(m,34),out=F(H.length);for(let i=0;i<out.length;i++)out[i]=a[i]-b[i];return out}
export function uo(h,l,c,a=7,b=14,d=28){const H=toSeries(h),L=toSeries(l),C=toSeries(c),n=C.length,bp=F(n),trr=F(n);for(let i=1;i<n;i++){const lo=Math.min(L[i],C[i-1]),hi=Math.max(H[i],C[i-1]);bp[i]=C[i]-lo;trr[i]=hi-lo}
 const avg=k=>{const x=sum(bp,k),y=sum(trr,k);return Float64Array.from(x,(v,i)=>y[i]?v/y[i]:NaN)};const A=avg(a),B=avg(b),D=avg(d),out=F(n);for(let i=0;i<n;i++)out[i]=100*(4*A[i]+2*B[i]+D[i])/7;return out}
// TRIX: 1-bar % rate of change of a triple-smoothed EMA.
export function trix(src,n=18){const e=ema(ema(ema(src,n),n),n);return roc(e,1)}
// ---------- trend ----------
// SuperTrend on hl2. direction: -1 = uptrend (line below price), +1 = downtrend (same convention as Pine's ta.supertrend).
export function supertrend(h,l,c,factor=3,atrLen=10){const H=toSeries(h),L=toSeries(l),C=toSeries(c),n=C.length,a=atr(H,L,C,atrLen),line=F(n),dir=F(n);let pu=NaN,pl=NaN,pst=NaN;
 for(let i=0;i<n;i++){if(!ok(a[i]))continue;const mid=(H[i]+L[i])/2;let up=mid+factor*a[i],lo=mid-factor*a[i];
  if(ok(pl))lo=lo>pl||C[i-1]<pl?lo:pl;if(ok(pu))up=up<pu||C[i-1]>pu?up:pu;
  let d;if(!ok(pst))d=1;else if(pst===pu)d=C[i]>up?-1:1;else d=C[i]<lo?1:-1;
  const st=d===-1?lo:up;line[i]=st;dir[i]=d;pu=up;pl=lo;pst=st}
 return [line,dir];}
// Parabolic SAR (Wilder). start/increment/max acceleration.
export function sar(h,l,start=.02,inc=.02,max=.2){const H=toSeries(h),L=toSeries(l),n=H.length,out=F(n);if(n<2)return out;
 let up=H[1]>=H[0]||L[1]>=L[0],af=start,ep=up?Math.max(H[0],H[1]):Math.min(L[0],L[1]),s=up?Math.min(L[0],L[1]):Math.max(H[0],H[1]);out[1]=s;
 for(let i=2;i<n;i++){s=s+af*(ep-s);
  if(up){s=Math.min(s,L[i-1],L[i-2]);if(L[i]<s){up=false;s=ep;ep=L[i];af=start}else if(H[i]>ep){ep=H[i];af=Math.min(max,af+inc)}}
  else{s=Math.max(s,H[i-1],H[i-2]);if(H[i]>s){up=true;s=ep;ep=H[i];af=start}else if(L[i]<ep){ep=L[i];af=Math.min(max,af+inc)}}
  out[i]=s}
 return out;}
export function dmi(h,l,c,diLen=14,adxLen=14){const H=toSeries(h),L=toSeries(l),n=H.length,pdm=F(n),mdm=F(n);for(let i=1;i<n;i++){const up=H[i]-H[i-1],dn=L[i-1]-L[i];pdm[i]=up>dn&&up>0?up:0;mdm[i]=dn>up&&dn>0?dn:0}
 const t=rma(tr(H,L,c).map((v,i)=>i===0?NaN:v),diLen),p=rma(pdm,diLen),m=rma(mdm,diLen),plus=F(n),minus=F(n),dx=F(n);
 for(let i=0;i<n;i++){if(!ok(t[i])||t[i]===0)continue;plus[i]=100*p[i]/t[i];minus[i]=100*m[i]/t[i];const s=plus[i]+minus[i];dx[i]=Math.abs(plus[i]-minus[i])/(s===0?1:s)}
 const adx=rma(dx,adxLen);for(let i=0;i<n;i++)adx[i]*=100;return [plus,minus,adx];}
const donchianMid=(H,L,n)=>{const a=highest(H,n),b=lowest(L,n);return Float64Array.from(a,(v,i)=>(v+b[i])/2)};
// Ichimoku lines without displacement (plot spans with offset = displacement-1 and lagging span with -(displacement-1)).
export function ichimoku(h,l,conv=9,base=26,spanB=52){const H=toSeries(h),L=toSeries(l),c=donchianMid(H,L,conv),b=donchianMid(H,L,base),a=Float64Array.from(c,(v,i)=>(v+b[i])/2);return [c,b,a,donchianMid(H,L,spanB)]}
// ---------- volume ----------
const dayKey=(t,anchor)=>{const d=Math.floor(t/86400);if(anchor==='W')return Math.floor((d+3)/7);if(anchor==='M'){const x=new Date(t*1000);return x.getUTCFullYear()*12+x.getUTCMonth()}return d};
// VWAP reset at each UTC session (anchor D / W / M); 'none' = cumulative over loaded bars.
export function vwap(src,vol,times,anchor='D'){const s=toSeries(src),v=toSeries(vol,s.length),out=F(s.length);let pv=0,vv=0,key=null;
 for(let i=0;i<s.length;i++){const k=anchor==='none'?0:dayKey(times[i],anchor);if(k!==key){pv=0;vv=0;key=k}if(ok(s[i])&&ok(v[i])){pv+=s[i]*v[i];vv+=v[i]}out[i]=vv>0?pv/vv:NaN}
 return out;}
export function obv(c,vol){const C=toSeries(c),V=toSeries(vol,C.length),out=F(C.length);let acc=0;for(let i=0;i<C.length;i++){if(i>0){const d=C[i]-C[i-1];if(d>0)acc+=V[i];else if(d<0)acc-=V[i]}out[i]=acc}return out}
// MFI on a typical-price source (hlc3 by default): positive / negative raw money flow over `n` bars.
export function mfi(tp,vol,n=14){const T=toSeries(tp),V=toSeries(vol,T.length),N=T.length,pos=F(N),neg=F(N);
 for(let i=1;i<N;i++){const raw=T[i]*V[i];pos[i]=T[i]>T[i-1]?raw:0;neg[i]=T[i]<T[i-1]?raw:0}
 const P=sum(pos,n),M=sum(neg,n),out=F(N);for(let i=0;i<N;i++){if(!ok(P[i]))continue;out[i]=M[i]===0?100:100-100/(1+P[i]/M[i])}return out}
export function cmf(h,l,c,vol,n=20){const H=toSeries(h),L=toSeries(l),C=toSeries(c),V=toSeries(vol,C.length),mfv=Float64Array.from(C,(x,i)=>{const r=H[i]-L[i];return r===0?0:((x-L[i])-(H[i]-x))/r*V[i]}),a=sum(mfv,n),b=sum(V,n);return Float64Array.from(a,(x,i)=>b[i]?x/b[i]:NaN)}
// ---------- signals ----------
export function crossover(a,b,n){const A=toSeries(a,n),B=toSeries(b,A.length),out=new Float64Array(A.length);for(let i=1;i<A.length;i++)out[i]=A[i]>B[i]&&A[i-1]<=B[i-1]?1:0;return out}
export function crossunder(a,b,n){const A=toSeries(a,n),B=toSeries(b,A.length),out=new Float64Array(A.length);for(let i=1;i<A.length;i++)out[i]=A[i]<B[i]&&A[i-1]>=B[i-1]?1:0;return out}
// Pivot value reported on the confirmation bar (pivot index + right), like Pine's ta.pivothigh/pivotlow.
export function pivotIndexes(src,left,right,high=true){const s=toSeries(src),idx=[];for(let p=left;p+right<s.length;p++){const v=s[p];if(!ok(v))continue;let isP=true;for(let k=p-left;k<=p+right&&isP;k++){if(k===p)continue;const w=s[k];if(high?(k<p?w>v:w>=v):(k<p?w<v:w<=v))isP=false}if(isP)idx.push(p)}return idx}
export function pivothigh(src,left,right){const s=toSeries(src),out=F(s.length);for(const p of pivotIndexes(s,left,right,true))out[p+right]=s[p];return out}
export function pivotlow(src,left,right){const s=toSeries(src),out=F(s.length);for(const p of pivotIndexes(s,left,right,false))out[p+right]=s[p];return out}
