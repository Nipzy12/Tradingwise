// Price-action / smart-structure helpers for the script engine: ZigZag, auto support & resistance, supply & demand
// zones, auto trendlines, standard pivot points and a compact Smart Money Concepts pass (BOS / CHoCH / order block / FVG).
// Inputs are candle arrays; outputs are plain objects drawn by plotzigzag / plotlevels / plotzones / plottrend / plotsmc.
import {atr,pivotIndexes} from './ta.js';
import {detectSnDZones} from './snd-zones.js';
const ok=Number.isFinite;
const col=(cs,k)=>Float64Array.from(cs,c=>c[k]);
// ZigZag: a new swing needs a reversal of at least `deviation` % and `depth` bars since the previous pivot.
export function zigzag(cs,deviation=5,depth=10){
 const pts=[];if(cs.length<2)return {kind:'zigzag',points:pts};
 let dir=0,ext=0,extI=0;const dev=Math.max(0,deviation)/100;
 for(let i=0;i<cs.length;i++){const c=cs[i];
  if(dir===0){if(i===0){ext=c.close;extI=0;continue}
   if(c.high>=ext*(1+dev)){pts.push({i:extI,price:cs[extI].low,type:'L'});dir=1;ext=c.high;extI=i}
   else if(c.low<=ext*(1-dev)){pts.push({i:extI,price:cs[extI].high,type:'H'});dir=-1;ext=c.low;extI=i}
   continue}
  if(dir===1){if(c.high>=ext){ext=c.high;extI=i}else if(c.low<=ext*(1-dev)&&i-extI>=Math.max(1,Math.floor(depth/2))){pts.push({i:extI,price:ext,type:'H'});dir=-1;ext=c.low;extI=i}}
  else{if(c.low<=ext){ext=c.low;extI=i}else if(c.high>=ext*(1+dev)&&i-extI>=Math.max(1,Math.floor(depth/2))){pts.push({i:extI,price:ext,type:'L'});dir=1;ext=c.high;extI=i}}
 }
 if(dir!==0)pts.push({i:extI,price:ext,type:dir===1?'H':'L',live:true});
 return {kind:'zigzag',points:pts};
}
// Auto S&R: fractal pivots clustered within `tol` × ATR; a level needs `minTouches` pivots. Strongest `maxLevels` kept.
export function srlevels(cs,left=5,right=5,tol=.5,minTouches=2,maxLevels=6,lookback=500){
 const n=cs.length,out={kind:'levels',levels:[]};if(n<left+right+5)return out;
 const from=Math.max(0,n-lookback),slice=cs.slice(from),H=col(slice,'high'),L=col(slice,'low'),a=atr(H,L,col(slice,'close'),14);
 let lastAtr=NaN;for(let i=a.length-1;i>=0;i--)if(ok(a[i])){lastAtr=a[i];break}
 if(!ok(lastAtr))lastAtr=(Math.max(...H)-Math.min(...L))/50;const band=Math.max(1e-12,lastAtr*tol);
 const piv=[...pivotIndexes(H,left,right,true).map(i=>({i:i+from,price:H[i],type:'H'})),...pivotIndexes(L,left,right,false).map(i=>({i:i+from,price:L[i],type:'L'}))].sort((x,y)=>x.price-y.price);
 const clusters=[];for(const p of piv){const c=clusters.at(-1);if(c&&p.price-c.min<=band*2&&Math.abs(p.price-c.sum/c.items.length)<=band){c.items.push(p);c.sum+=p.price;c.max=p.price}else clusters.push({items:[p],sum:p.price,min:p.price,max:p.price})}
 const last=cs[n-1].close;
 const levels=clusters.filter(c=>c.items.length>=minTouches).map(c=>{const price=c.sum/c.items.length,first=Math.min(...c.items.map(x=>x.i)),lastI=Math.max(...c.items.map(x=>x.i));return {price,touches:c.items.length,first,last:lastI,type:price>=last?'resistance':'support'}});
 // Keep the levels that matter for current price: nearest above and below (half each), the rest filled by proximity.
 const max=Math.max(1,maxLevels),dist=l=>Math.abs(l.price-last);
 const above=levels.filter(l=>l.price>=last).sort((x,y)=>dist(x)-dist(y)),below=levels.filter(l=>l.price<last).sort((x,y)=>dist(x)-dist(y));
 const half=Math.ceil(max/2),pick=[...above.slice(0,half),...below.slice(0,half)];
 for(const l of [...above.slice(half),...below.slice(half)].sort((x,y)=>dist(x)-dist(y)))if(pick.length<max)pick.push(l);
 out.levels=pick.slice(0,max).sort((x,y)=>y.price-x.price);return out;
}
// Supply & demand zones: thin wrapper over the shared single-source-of-truth detector in snd-zones.js
// (the Signal Engine's "Supply & Demand Retest" uses the very same function, so zones never differ).
export function sdzones(cs,maxBase=3,baseAtr=.5,legAtr=1,showContinuation=true,maxZones=8){
 return detectSnDZones(cs,{maxBase,baseAtr,legAtr,continuation:showContinuation,maxZones});
}
// Auto trendline: last two confirmed pivot highs (resistance) and lows (support), extended right; breakout = close crossing.
export function autotrend(cs,left=5,right=5){
 const n=cs.length,out={kind:'trend',lines:[],breaks:[]};if(n<left+right+5)return out;
 const H=col(cs,'high'),L=col(cs,'low'),ph=pivotIndexes(H,left,right,true),pl=pivotIndexes(L,left,right,false);
 const mk=(idx,arr,type)=>{if(idx.length<2)return;const i1=idx.at(-2),i2=idx.at(-1),p1=arr[i1],p2=arr[i2],slope=(p2-p1)/(i2-i1);const line={type,i1,p1,i2,p2,slope,broken:null};
  for(let k=i2+right;k<n;k++){const v=p2+slope*(k-i2),prev=p2+slope*(k-1-i2);if(type==='resistance'?cs[k].close>v&&cs[k-1].close<=prev:cs[k].close<v&&cs[k-1].close>=prev){line.broken=k;out.breaks.push({i:k,dir:type==='resistance'?1:-1,price:cs[k].close});break}}
  out.lines.push(line)};
 mk(ph,H,'resistance');mk(pl,L,'support');return out;
}
// Standard floor pivots from the previous UTC day / week, as step series aligned to the bars.
export function pivotpoints(cs,period='Harian'){
 const n=cs.length,keys=['P','R1','S1','R2','S2','R3','S3'],res=keys.map(()=>new Float64Array(n).fill(NaN));
 const keyOf=t=>{const d=Math.floor(t/86400);return /ming|week|w/i.test(period)?Math.floor((d+3)/7):/bul|month|m/i.test(period)?new Date(t*1000).getUTCFullYear()*12+new Date(t*1000).getUTCMonth():d};
 let cur=null,h=-Infinity,l=Infinity,c=NaN,levels=null;
 for(let i=0;i<n;i++){const bar=cs[i],k=keyOf(bar.realTime??bar.time);
  if(k!==cur){if(cur!==null&&ok(c)){const P=(h+l+c)/3;levels=[P,2*P-l,2*P-h,P+(h-l),P-(h-l),h+2*(P-l),l-2*(h-P)]}cur=k;h=-Infinity;l=Infinity}
  h=Math.max(h,bar.high);l=Math.min(l,bar.low);c=bar.close;
  if(levels)for(let j=0;j<7;j++)res[j][i]=levels[j]}
 return res;
}
// Compact Smart Money Concepts: swing structure from `len`-bar pivots; BOS = break in trend direction, CHoCH = first break
// against it; order block = last opposite-colour candle before the breaking leg; FVG = 3-candle imbalance. Mitigated
// OB/FVG are dropped (or kept as history when showMitigated).
export function smc(cs,len=5,showMitigated=false,maxZones=6,fvgMinAtr=0){
 const n=cs.length,out={kind:'smc',structures:[],obs:[],fvgs:[]};if(n<len*2+5)return out;
 const H=col(cs,'high'),L=col(cs,'low'),C=col(cs,'close'),a=atr(H,L,C,14);
 const phs=new Set(pivotIndexes(H,len,len,true)),pls=new Set(pivotIndexes(L,len,len,false));
 let hi=null,lo=null,trend=0;
 for(let i=0;i<n;i++){
  const conf=i-len;if(conf>=0){if(phs.has(conf))hi={i:conf,price:H[conf],used:false};if(pls.has(conf))lo={i:conf,price:L[conf],used:false}}
  if(hi&&!hi.used&&C[i]>hi.price){const label=trend<0?'CHoCH':'BOS';trend=1;hi.used=true;out.structures.push({i1:hi.i,i2:i,price:hi.price,dir:1,label});
   let ob=null;for(let k=i-1;k>=Math.max(hi.i-len,0);k--)if(cs[k].close<cs[k].open){ob=k;break}
   if(ob!==null){let low=Infinity,k2=ob;for(let k=ob;k<=i;k++)if(L[k]<low){low=L[k];k2=k}out.obs.push({left:ob,top:cs[ob].high,bottom:Math.min(cs[ob].low,low),dir:1,end:null})}}
  if(lo&&!lo.used&&C[i]<lo.price){const label=trend>0?'CHoCH':'BOS';trend=-1;lo.used=true;out.structures.push({i1:lo.i,i2:i,price:lo.price,dir:-1,label});
   let ob=null;for(let k=i-1;k>=Math.max(lo.i-len,0);k--)if(cs[k].close>cs[k].open){ob=k;break}
   if(ob!==null){let high=-Infinity;for(let k=ob;k<=i;k++)if(H[k]>high)high=H[k];out.obs.push({left:ob,top:Math.max(cs[ob].high,high),bottom:cs[ob].low,dir:-1,end:null})}}
  if(i>=2){const gapMin=ok(a[i])?a[i]*fvgMinAtr:0;
   if(L[i]>H[i-2]&&L[i]-H[i-2]>gapMin)out.fvgs.push({left:i-2,top:L[i],bottom:H[i-2],dir:1,end:null});
   if(H[i]<L[i-2]&&L[i-2]-H[i]>gapMin)out.fvgs.push({left:i-2,top:L[i-2],bottom:H[i],dir:-1,end:null})}
 }
 const mitigate=(z,full)=>{for(let k=z.left+3;k<n;k++){if(z.dir===1?(full?C[k]<z.bottom:L[k]<=z.bottom):(full?C[k]>z.top:H[k]>=z.top)){z.end=k;return}}};
 for(const z of out.obs)mitigate(z,true);for(const z of out.fvgs)mitigate(z,false);
 const pick=list=>{const live=list.filter(z=>z.end===null).slice(-maxZones);return showMitigated?[...list.filter(z=>z.end!==null).slice(-maxZones),...live]:live};
 out.obs=pick(out.obs);out.fvgs=pick(out.fvgs);out.structures=out.structures.slice(-Math.max(4,maxZones*3));out.trend=trend;return out;
}
