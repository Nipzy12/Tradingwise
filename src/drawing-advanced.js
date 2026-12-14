import {POINT_KEYS,isVariablePath,logicalAt,rangeStats,fibConfig,fibActiveLevels,fibLevelLabel} from './drawing-model.js';
export const NOTE_TYPES=['note','priceNote','label','comment','signpost','flag','pin','idea','emoji','sticker','visualIcon'];
const PATTERNS={xabcd:'XABCD',cypher:'XABCD',headShoulders:['','LS','N1','H','N2','RS',''],abcd:'ABCD',trianglePattern:'ABC',threeDrives:['0','1','A','2','B','3'],chartWedge:['1','2','3','4'],liquidityPattern:['1','2','3','4','5'],elliottImpulse:['0','1','2','3','4','5'],elliottCorrection:['0','A','B','C'],elliottTriangle:['0','A','B','C','D','E'],elliottDouble:['0','W','X','Y'],elliottTriple:['0','W','X','Y','X','Z']};
// Fib settings (d.fib) for the advanced Fibonacci tools: enabled levels, per-level colour / one colour, level line width +
// dash, background between levels (channel, fan, wedge), label mode + font size (channel, fan; time zones: font size).
// Without d.fib the defaults reproduce the original fixed level sets and single-colour look.
const FIB_ADV=new Set(['fibChannel','fibTime','fibTrendTime','fibFan','fibCircle','fibArc','fibWedge']);
const midpoint=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
const limits=(candles,a,b)=>{const start=Math.max(0,Math.ceil(logicalAt(candles,a.time,a.logical)));const end=Math.min(candles.length-1,Math.floor(b?logicalAt(candles,b.time,b.logical):candles.length-1));return [Math.min(start,end),Math.max(start,end)]};
export function regression(candles){
 const v=candles.map((b,i)=>({x:i,y:b.close})).filter(b=>Number.isFinite(b.y));if(v.length<2)return null;
 const count=v.length,x=v.reduce((s,b)=>s+b.x,0)/count,y=v.reduce((s,b)=>s+b.y,0)/count;
 const denom=v.reduce((s,b)=>s+(b.x-x)**2,0);if(!denom)return null;
 const slope=v.reduce((s,b)=>s+(b.x-x)*(b.y-y),0)/denom,intercept=y-slope*x;
 const sigma=Math.sqrt(v.reduce((s,b)=>s+(b.y-(intercept+slope*b.x))**2,0)/count);
 return {slope,intercept,sigma};
}
export function anchoredVWAP(candles){
 let pv=0,v=0;return candles.map(b=>{const volume=Number(b.volume),price=(b.high+b.low+b.close)/3;if(Number.isFinite(volume)&&volume>0&&Number.isFinite(price)){pv+=price*volume;v+=volume}return v>0?pv/v:null});
}
export function estimatedProfile(candles,bins=24){
 const bars=candles.filter(b=>Number.isFinite(b.low)&&Number.isFinite(b.high)&&Number.isFinite(b.close)&&b.high>=b.low&&Number.isFinite(b.volume)&&b.volume>0);
 if(!bars.length)return null;const lo=Math.min(...bars.map(b=>b.low)),hi=Math.max(...bars.map(b=>b.high));if(hi<=lo)return null;
 const dx=(hi-lo)/bins,values=Array(bins).fill(0);for(const b of bars){const i=Math.max(0,Math.min(bins-1,Math.floor(((b.high+b.low+b.close)/3-lo)/dx)));values[i]+=b.volume}
 return {lo,hi,dx,values};
}
export function renderAdvanced({d,a,b,c,right,bottom,line,label,rect,group,stroke,style,color,chart,point,n,xy,enc,round}){
 const t=d.type,points=(isVariablePath(t)&&Array.isArray(d.points)?d.points.map(point):POINT_KEYS.map(k=>d[k]&&point(d[k]))).filter(Boolean),polygon=(ps,fill=true)=>{if(ps.length<2)return;group.push('<'+(fill?'polygon':'polyline')+' points="'+ps.map(xy).join(' ')+'" fill="'+(fill?style.fill:'none')+'" fill-opacity="'+style.opacity+'"'+stroke+' pointer-events="'+(fill?'all':'stroke')+'"/>');if(!fill)for(let i=1;i<ps.length;i++)line(ps[i-1],ps[i])};
 const arrow=(a,b)=>{line(a,b);const ang=Math.atan2(b.y-a.y,b.x-a.x),r=12;polygon([b,{x:b.x-r*Math.cos(ang-.5),y:b.y-r*Math.sin(ang-.5)},{x:b.x-r*Math.cos(ang+.5),y:b.y-r*Math.sin(ang+.5)}])};
 const curve=(path)=>{group.push('<path d="'+path+'" fill="none"'+stroke+' pointer-events="stroke"/><path d="'+path+'" fill="none" stroke="transparent" stroke-width="18" pointer-events="stroke"/>')};
 const circle=(center,r)=>{if(r>0&&Number.isFinite(r))group.push('<circle cx="'+n(center.x)+'" cy="'+n(center.y)+'" r="'+n(r)+'" fill="none"'+stroke+' pointer-events="stroke"/>')};
 const fc=FIB_ADV.has(t)?fibConfig(d):null,lv=fc?fibActiveLevels(d,fc):[],dashOf=x=>x==='dashed'?'7 4':x==='dotted'?'2 4':'none',fs=fc?.fontSize||11;
 const sk=col=>' stroke="'+col+'" stroke-width="'+(fc.levelLine.width||style.width)+'" stroke-dasharray="'+dashOf(fc.levelLine.dash||style.dash)+'"',lab=v=>fibLevelLabel(v,fc.labelMode);
 const band=(ps,col)=>{if(fc?.background&&ps.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)))group.push('<polygon points="'+ps.map(xy).join(' ')+'" fill="'+col+'" fill-opacity="'+fc.bgOpacity+'" stroke="none" pointer-events="all"/>')};
 const text=(p,s,size=13)=>group.push('<text x="'+n(p.x+4)+'" y="'+n(p.y-5)+'" fill="'+color+'" font-size="'+size+'" font-weight="600" pointer-events="all">'+enc(s)+'</text>');
 if(t==='infoLine'||t==='trendAngle'||t==='forecast'){line(a,b);const r=rangeStats(d,chart.candles);if(t==='trendAngle'){line(a,{x:b.x,y:a.y},'opacity=".45"');label(b.x,b.y-6,round(Math.atan2(a.y-b.y,b.x-a.x)*180/Math.PI)+'° (screen)')}else label(b.x+3,b.y-6,(t==='forecast'?'Proyeksi manual · ':'')+round(r.diff)+' · '+round(r.percent)+'% · '+r.bars+' bars');return true}
 if(t==='regression'||t==='anchoredVwap'||t==='fixedVolume'||t==='anchoredVolume'){
  const bars=chart.candles;const start=Math.max(0,Math.min(bars.length-1,Math.round(logicalAt(bars,d.a.time,d.a.logical)))),end=t==='anchoredVwap'||t==='anchoredVolume'?bars.length-1:Math.max(0,Math.min(bars.length-1,Math.round(logicalAt(bars,d.b.time,d.b.logical)))),lo=Math.min(start,end),hi=Math.max(start,end),data=bars.slice(lo,hi+1);
  const pos=(i,price)=>{const x=chart.logicalToCoordinate(i),y=chart.priceToCoordinate(price);return Number.isFinite(x)&&Number.isFinite(y)?{x,y}:null};
  if(t==='regression'){const r=regression(data);if(r){for(const k of [-2,0,2]){const p=pos(lo,r.intercept+k*r.sigma),q=pos(hi,r.intercept+r.slope*(hi-lo)+k*r.sigma);if(p&&q)line(p,q,k?'opacity=".6"':'')} }else label(a.x,a.y-7,'Butuh ≥2 candle');return true}
  if(t==='anchoredVwap'){const values=anchoredVWAP(data);let prior=null;for(let i=0;i<values.length;i++){const q=values[i]===null?null:pos(lo+i,values[i]);if(q&&prior)line(prior,q);prior=q}if(!values.some(Number.isFinite))text(a,'Volume tidak tersedia');else label(a.x,a.y-6,'AVWAP · HLC3');return true}
  const profile=estimatedProfile(data);if(!profile){text(a,'Volume tidak tersedia');return true}
  const max=Math.max(...profile.values),x=chart.logicalToCoordinate(lo),width=Math.min(130,Math.max(30,Math.abs(b.x-a.x)||100));if(!Number.isFinite(x)||max<=0)return true;
  profile.values.forEach((v,i)=>{if(v<=0)return;const top=chart.priceToCoordinate(profile.lo+profile.dx*(i+1)),bot=chart.priceToCoordinate(profile.lo+profile.dx*i);if(Number.isFinite(top)&&Number.isFinite(bot))rect(x,top,x+width*v/max,bot,style.fill,.4,color)});label(x,a.y-7,'Volume profile · estimasi HLC3');return true;
 }
 if(t==='flatChannel'||t==='disjointChannel'){if(t==='flatChannel'&&c){const q={x:b.x,y:c.y};line(a,b);line({x:a.x,y:c.y},q);polygon([a,b,q,{x:a.x,y:c.y}])}else if(points.length>=4){line(a,b);line(points[2],points[3]);polygon([a,b,points[3],points[2]])}else polygon(points,false);return true}
 if(['pitchfork','schiffPitchfork','modifiedSchiff','insidePitchfork','pitchfan'].includes(t)){
  if(!c||points.length<3){polygon(points,false);return true}const mid=midpoint(b,c);let origin=a;
  if(t==='schiffPitchfork')origin={x:a.x,y:(a.y+b.y)/2};
  if(t==='modifiedSchiff')origin=midpoint(a,b);
  if(t==='insidePitchfork')origin=midpoint(a,c);
  const dx=mid.x-origin.x,dy=mid.y-origin.y;line(origin,mid,'','ray');line(b,{x:b.x+dx,y:b.y+dy},'','ray');line(c,{x:c.x+dx,y:c.y+dy},'','ray');line(b,c,'opacity=".55"');return true;
 }
 if(t==='fibChannel'){if(c){const dx=b.x-a.x,offset=c.y-a.y-(Math.abs(dx)>.01?(b.y-a.y)*(c.x-a.x)/dx:0);lv.forEach((L,i)=>{const v=L.level;if(i){const u=lv[i-1].level;band([{x:a.x,y:a.y+offset*u},{x:b.x,y:b.y+offset*u},{x:b.x,y:b.y+offset*v},{x:a.x,y:a.y+offset*v}],L.color)}line({x:a.x,y:a.y+offset*v},{x:b.x,y:b.y+offset*v},'','segment',sk(L.color));label(a.x+5,a.y+offset*v-3,lab(v),L.color,fs)})}else line(a,b);return true}
 if(t==='fibTime'||t==='fibTrendTime'||t==='cycleLines'||t==='timeCycles'||t==='sineWave'){
  const origin=t==='fibTrendTime'&&c?c:a,dx=b.x-a.x;if(Math.abs(dx)<2)return true;
  if(t==='sineWave'){const amp=(a.y-b.y),ps=Array.from({length:97},(_,i)=>({x:a.x+dx*i/24,y:a.y-amp*Math.sin(i/24*Math.PI/2)}));polygon(ps,false);return true}
  const multipliers=t==='cycleLines'||t==='timeCycles'?Array.from({length:25},(_,i)=>({level:i,color})):lv;
  for(const {level:k,color:col} of multipliers){const x=origin.x+dx*k;if(x<0||x>right)continue;if(t==='timeCycles'){const x2=x+dx;curve('M'+xy({x,y:a.y})+' Q'+xy({x:(x+x2)/2,y:a.y-Math.abs(dx)*.55})+' '+xy({x:x2,y:a.y}))}else if(fc){line({x,y:0},{x,y:bottom},'','segment',sk(col));label(x+3,15,fibLevelLabel(k),col,fs)}else{line({x,y:0},{x,y:bottom});label(x+3,15,String(k))}}return true;
 }
 if(t==='gannFan'){for(const v of [.125,.25,.333,.5,1,2,3,4,8]){const q={x:b.x,y:a.y+(b.y-a.y)*v};line(a,q,'','ray');label(q.x+4,q.y-4,String(v))}return true}
 if(t==='fibFan'){const far=Math.max(right,bottom)*4,ray=v=>{const q={x:b.x,y:a.y+(b.y-a.y)*v},dx=q.x-a.x,dy=q.y-a.y,len=Math.hypot(dx,dy)||1;return {q,far:{x:a.x+dx/len*far,y:a.y+dy/len*far}}};lv.forEach((L,i)=>{const r=ray(L.level);if(i)band([a,ray(lv[i-1].level).far,r.far],L.color);line(a,r.q,'','ray',sk(L.color));label(r.q.x+4,r.q.y-4,lab(L.level),L.color,fs)});return true}
 if(t==='circle'){circle(a,Math.hypot(b.x-a.x,b.y-a.y));return true}
 if(t==='fibCircle'||t==='fibArc'){const R=Math.hypot(b.x-a.x,b.y-a.y);for(const L of lv){const radius=R*Math.abs(L.level);if(!(radius>0)||!Number.isFinite(radius))continue;const path=t==='fibArc'?'M'+xy({x:a.x-radius,y:a.y})+' A'+n(radius)+' '+n(radius)+' 0 0 1 '+xy({x:a.x+radius,y:a.y}):null;if(path)group.push('<path d="'+path+'" fill="none"'+sk(L.color)+' pointer-events="stroke"/><path d="'+path+'" fill="none" stroke="transparent" stroke-width="18" pointer-events="stroke"/>');else group.push('<circle cx="'+n(a.x)+'" cy="'+n(a.y)+'" r="'+n(radius)+'" fill="none"'+sk(L.color)+' pointer-events="stroke"/>')}return true}
 if(t==='fibWedge'){if(c){const far=Math.max(right,bottom)*4,end=v=>{const q=mix(b,c,v),dx=q.x-a.x,dy=q.y-a.y,len=Math.hypot(dx,dy)||1;return {q,far:{x:a.x+dx/len*far,y:a.y+dy/len*far}}};lv.forEach((L,i)=>{const r=end(L.level);if(i)band([a,end(lv[i-1].level).far,r.far],L.color);line(a,r.q,'','ray',sk(L.color))})}else line(a,b);return true}
 if(t==='fibSpiral'){
  // Logarithmic golden spiral (geometric approximation, not predictive data).
  const radius=Math.hypot(b.x-a.x,b.y-a.y),phi=(1+Math.sqrt(5))/2;
  if(radius<2){line(a,b);return true}
  const theta=Math.atan2(b.y-a.y,b.x-a.x),turns=2.25,steps=108;
  let path='';
  for(let i=0;i<=steps;i++){
   const t=(i/steps-1)*turns*2*Math.PI;
   const r=radius*Math.pow(phi,2*t/Math.PI),p={x:a.x+r*Math.cos(theta+t),y:a.y+r*Math.sin(theta+t)};
   path+=(i?' L':'M')+xy(p);
  }
  curve(path);line(a,b,'opacity=".35"');label(b.x,b.y-5,'Fib spiral · geometric');return true;
 }
 if(t==='gannSquareFixed'||t==='gannSquare'){
  // Both are square-grid drawing approximations in rendered price/time space.
  // 'Fixed' uses horizontal anchor separation as the visual square side.
  const dx=b.x-a.x,dy=b.y-a.y,side=Math.max(6,t==='gannSquareFixed'?Math.abs(dx):Math.max(Math.abs(dx),Math.abs(dy)));
  const sx=dx<0?-1:1,sy=dy<0?-1:1,x2=a.x+side*sx,y2=a.y+side*sy;
  rect(a.x,a.y,x2,y2);
  for(let i=1;i<8;i++){
   const v=i/8,x=a.x+(x2-a.x)*v,y=a.y+(y2-a.y)*v;
   line({x,y:a.y},{x,y:y2},'opacity=".55"');line({x:a.x,y},{x:x2,y},'opacity=".55"');
  }
  line(a,{x:x2,y:y2});line({x:a.x,y:y2},{x:x2,y:a.y});
  label(Math.min(a.x,x2)+4,Math.min(a.y,y2)+12,'Gann square · geometric');return true;
 }
 if(t==='gannBox'){rect(a.x,a.y,b.x,b.y);for(const v of [.25,.5,.75]){const x=a.x+(b.x-a.x)*v,y=a.y+(b.y-a.y)*v;line({x,y:a.y},{x,y:b.y});line({x:a.x,y},{x:b.x,y})}line(a,b);line({x:a.x,y:b.y},{x:b.x,y:a.y});return true}
 if(Object.hasOwn(PATTERNS,t)){polygon(points,false);if(t==='headShoulders'&&points.length>=5)line(points[2],points[4],'opacity=".7"','ray');const names=PATTERNS[t];points.forEach((p,i)=>{const s=names[i]??String(i+1);if(s)text(p,s)});return true}
 if(t==='datePriceRange'){rect(a.x,a.y,b.x,b.y);const r=rangeStats(d,chart.candles);label(Math.min(a.x,b.x)+4,Math.min(a.y,b.y)-5,round(r.diff)+' ('+round(r.percent)+'%) · '+r.bars+' bars');return true}
 if(t==='sector'){if(c){const r=Math.hypot(b.x-a.x,b.y-a.y),ang=Math.atan2(c.y-a.y,c.x-a.x),end={x:a.x+r*Math.cos(ang),y:a.y+r*Math.sin(ang)};if(r>0)group.push('<path d="M'+xy(a)+' L'+xy(b)+' A'+n(r)+' '+n(r)+' 0 0 1 '+xy(end)+' Z" fill="'+style.fill+'" fill-opacity="'+style.opacity+'"'+stroke+' pointer-events="all"/>')}else line(a,b);return true}
 if(t==='arrowMarker'){arrow(a,b);return true}
 if(t==='arrowUp'||t==='arrowDown'){const sign=t==='arrowUp'?-1:1;polygon([{x:a.x,y:a.y+14*sign},{x:a.x-9,y:a.y+4*sign},{x:a.x-4,y:a.y+4*sign},{x:a.x-4,y:a.y-12*sign},{x:a.x+4,y:a.y-12*sign},{x:a.x+4,y:a.y+4*sign},{x:a.x+9,y:a.y+4*sign}]);return true}
 if(t==='rotatedRectangle'){if(c){const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len,dist=(c.x-a.x)*nx+(c.y-a.y)*ny;polygon([a,b,{x:b.x+nx*dist,y:b.y+ny*dist},{x:a.x+nx*dist,y:a.y+ny*dist}])}else line(a,b);return true}
 if(isVariablePath(t)){polygon(points,t==='polyline'&&d.closed===true);if(t==='path'&&points.length>1)arrow(points.at(-2),points.at(-1));return true}
 if(t==='arc'||t==='curve'||t==='doubleCurve'){if(c){let path='M'+xy(a)+' Q'+xy(b)+' '+xy(c);if(t==='doubleCurve'&&points.length>=5)path+=' Q'+xy(points[3])+' '+xy(points[4]);curve(path)}else line(a,b);return true}
 if(NOTE_TYPES.includes(t)){let s=d.text||({emoji:'⭐',sticker:'🚀',visualIcon:'♥',flag:'⚑',pin:'●',idea:'💡'}[t]||'Note');if(t==='priceNote')s+=' · '+chart.formatPrice(d.a.price);if(['note','priceNote','comment','label','signpost'].includes(t))rect(a.x+2,a.y-25,a.x+Math.min(220,Math.max(43,s.length*6.7+11)),a.y+2,style.fill,.22,color);if(t==='flag')line(a,{x:a.x,y:a.y-30});text(a,s,['emoji','sticker','visualIcon'].includes(t)?25:13);return true}
 return false;
}
