// Data window rows: OHLCV of the candle under the crosshair plus every enabled indicator value at that time.
// `lines` is the output of indicatorLines() ({key,name,color,values:[{time,value}]} sorted by time).
export function valueAt(values,time){
 let lo=0,hi=(values?.length||0)-1;
 while(lo<=hi){const mid=(lo+hi)>>1,t=values[mid].time;if(t===time)return values[mid].value;if(t<time)lo=mid+1;else hi=mid-1}
 return null;
}
export function dataWindowRows(bar,lines=[],{formatPrice=v=>String(v),formatVolume=v=>String(v)}={}){
 if(!bar||!Number.isFinite(bar.time))return [];
 const change=bar.open>0?(bar.close/bar.open-1)*100:null,dir=change===null?'':change>=0?'up':'down';
 const rows=[
  {label:'Open',value:formatPrice(bar.open),tone:dir},
  {label:'High',value:formatPrice(bar.high),tone:dir},
  {label:'Low',value:formatPrice(bar.low),tone:dir},
  {label:'Close',value:formatPrice(bar.close),tone:dir},
  {label:'Change',value:change===null?'–':`${change>=0?'+':''}${change.toFixed(2)}%`,tone:dir},
  {label:'Volume',value:Number.isFinite(bar.volume)?formatVolume(bar.volume):'–',tone:''}
 ];
 for(const line of lines){
  if(!line||line.key==='volume')continue;
  const v=valueAt(line.values,bar.time);
  rows.push({label:String(line.name||line.key),value:Number.isFinite(v)?(line.pane==='main'?formatPrice(v):Number(v).toFixed(2)):'–',color:line.color||'',group:'indicator'});
 }
 return rows;
}
