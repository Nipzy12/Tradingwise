// Multi-chart layouts (1–8 panels) and the pure time-sync maths used by multi-chart.js.
// areas: CSS grid-template-areas; panel i uses area "p<i>". Panel 0 is always the main chart.
export const CHART_LAYOUTS=Object.freeze([
 {id:'1',n:1,cols:'1fr',rows:'1fr',areas:['p0']},
 {id:'2v',n:2,cols:'1fr 1fr',rows:'1fr',areas:['p0 p1'],label:'2 berdampingan'},
 {id:'2h',n:2,cols:'1fr',rows:'1fr 1fr',areas:['p0','p1'],label:'2 bertumpuk'},
 {id:'3v',n:3,cols:'1fr 1fr 1fr',rows:'1fr',areas:['p0 p1 p2'],label:'3 kolom'},
 {id:'3h',n:3,cols:'1fr',rows:'1fr 1fr 1fr',areas:['p0','p1','p2'],label:'3 baris'},
 {id:'3l',n:3,cols:'1fr 1fr',rows:'1fr 1fr',areas:['p0 p1','p0 p2'],label:'1 besar kiri + 2'},
 {id:'3t',n:3,cols:'1fr 1fr',rows:'1fr 1fr',areas:['p0 p0','p1 p2'],label:'1 besar atas + 2'},
 {id:'4',n:4,cols:'1fr 1fr',rows:'1fr 1fr',areas:['p0 p1','p2 p3'],label:'2 × 2'},
 {id:'4v',n:4,cols:'repeat(4,1fr)',rows:'1fr',areas:['p0 p1 p2 p3'],label:'4 kolom'},
 {id:'6',n:6,cols:'repeat(3,1fr)',rows:'1fr 1fr',areas:['p0 p1 p2','p3 p4 p5'],label:'3 × 2'},
 {id:'8',n:8,cols:'repeat(4,1fr)',rows:'1fr 1fr',areas:['p0 p1 p2 p3','p4 p5 p6 p7'],label:'4 × 2'}
]);
export const LAYOUT_GROUPS=Object.freeze([['1'],['2v','2h'],['3v','3h','3l','3t'],['4','4v'],['6'],['8']]);
export const MAX_PANELS=8;
export const SYNC_KEYS=Object.freeze([['symbol','Simbol'],['interval','Interval'],['crosshair','Crosshair'],['time','Waktu'],['range','Rentang tanggal']]);
export const DEFAULT_LAYOUT_SYNC=Object.freeze({symbol:false,interval:false,crosshair:true,time:false,range:false});
export const layoutById=id=>CHART_LAYOUTS.find(l=>l.id===String(id))||CHART_LAYOUTS[0];
export function normalizeChartLayout(id){return layoutById(id).id}
export function normalizeLayoutSync(v){const o=v&&typeof v==='object'?v:{};const out={};for(const [k] of SYNC_KEYS)out[k]=typeof o[k]==='boolean'?o[k]:DEFAULT_LAYOUT_SYNC[k];return out}
// Mini preview: the layout grid drawn as rectangles in an 18×18 box (own SVG, no external icons).
export function layoutPreviewRects(layout){
 const rows=layout.areas.map(r=>r.split(' ')),R=rows.length,C=rows[0].length,gap=1.5,W=18,cw=(W-gap*(C-1))/C,ch=(W-gap*(R-1))/R,out=[];
 for(let i=0;i<layout.n;i++){let r0=R,r1=-1,c0=C,c1=-1;rows.forEach((row,r)=>row.forEach((a,c)=>{if(a==='p'+i){r0=Math.min(r0,r);r1=Math.max(r1,r);c0=Math.min(c0,c);c1=Math.max(c1,c)}}));
  out.push({x:+(c0*(cw+gap)).toFixed(2),y:+(r0*(ch+gap)).toFixed(2),w:+((c1-c0+1)*cw+(c1-c0)*gap).toFixed(2),h:+((r1-r0+1)*ch+(r1-r0)*gap).toFixed(2)})}
 return out;
}
// Bar index whose start time <= t; -1 when t is before the first bar.
export function indexAtTime(times,t){let lo=0,hi=times.length-1,ans=-1;while(lo<=hi){const m=(lo+hi)>>1;if(times[m]<=t){ans=m;lo=m+1}else hi=m-1}return ans}
// Logical position (fractional) → time, extrapolating beyond both ends with the bar period.
export function logicalToTime(times,logical,period){
 const n=times.length;if(!n)return null;
 if(logical>=n-1)return times[n-1]+(logical-(n-1))*period;
 if(logical<=0)return times[0]+logical*period;
 const i=Math.floor(logical),f=logical-i;return times[i]+f*(times[i+1]-times[i]);
}
// Time → logical position on another chart (fractional inside a bar; extrapolated beyond the last bar).
export function timeToLogical(times,t,period){
 const n=times.length;if(!n)return null;
 if(t>=times[n-1])return (n-1)+(t-times[n-1])/period;
 if(t<times[0])return (t-times[0])/period;
 const i=indexAtTime(times,t),next=times[i+1]??times[i]+period;return i+Math.min(1,(t-times[i])/Math.max(1,next-times[i]));
}
// "Waktu": align the right edge time, keep the target's own span. "Rentang tanggal": same date range on both edges.
export function syncedRange({src,srcTimes,srcPeriod,dstTimes,dstPeriod,dstRange,mode}){
 if(!src||!dstTimes.length||!srcTimes.length)return null;
 const right=timeToLogical(dstTimes,logicalToTime(srcTimes,src.to,srcPeriod),dstPeriod);
 if(mode==='range'){const left=timeToLogical(dstTimes,logicalToTime(srcTimes,src.from,srcPeriod),dstPeriod);return right-left>=2?{from:left,to:right}:null}
 const span=dstRange?dstRange.to-dstRange.from:src.to-src.from;return {from:right-span,to:right};
}
// Candle containing time t (for crosshair sync across intervals).
export function barAtTime(candles,t){let lo=0,hi=candles.length-1,ans=-1;while(lo<=hi){const m=(lo+hi)>>1;if(candles[m].time<=t){ans=m;lo=m+1}else hi=m-1}return ans<0?null:candles[ans]}
