// Workspace shell model (Fase 1 UI rasa Charting + Ruang kerja mobile):
// tab ruang kerja, widget per ruang, sisi watchlist, label indikator, rentang
// tanggal, jam UTC/WITA. Murni tanpa DOM supaya bisa diuji unit.
export const WORKSPACE_KEY='tradingwise-workspace-v1';
export const BUILTIN_WORKSPACES=[
 {id:'grafik',label:'Grafik'},
 {id:'trading',label:'Trading'},
 {id:'strategi',label:'Strategi'},
];
export const MAX_CUSTOM_WORKSPACES=6;
export const WIDGET_IDS=['grafik','watchlist','signal','alerts','calendar','news','copilot','editor','tester','trade','hotlists','objects','keuangan','catatan','screener','transaksi','feed','akun','order'];
const DEFAULT_WIDGETS={grafik:['grafik'],trading:['grafik','trade'],strategi:['grafik','editor','signal']};
function cleanWidgets(list,fallback=['grafik']){
 const out=[];for(const id of Array.isArray(list)?list:fallback)if(WIDGET_IDS.includes(id)&&!out.includes(id))out.push(id);
 if(!out.includes('grafik'))out.unshift('grafik');
 return out.length?out:[...fallback];
}
export function normalizeWorkspaceState(raw){
 const s=(raw&&typeof raw==='object')?raw:{};
 const custom=(Array.isArray(s.custom)?s.custom:[])
  .filter(w=>w&&typeof w.id==='string'&&w.id.startsWith('custom-')&&typeof w.label==='string'&&w.label.trim())
  .slice(0,MAX_CUSTOM_WORKSPACES)
  .map(w=>({id:w.id,label:w.label.trim().slice(0,24)}));
 const hidden=(Array.isArray(s.hidden)?s.hidden:[]).filter(id=>BUILTIN_WORKSPACES.some(w=>w.id===id));
 const labels={};
 if(s.labels&&typeof s.labels==='object')for(const w of BUILTIN_WORKSPACES){
  const v=s.labels[w.id];if(typeof v==='string'&&v.trim())labels[w.id]=v.trim().slice(0,24);
 }
 const widgets={};
 const rawW=(s.widgets&&typeof s.widgets==='object')?s.widgets:{};
 for(const w of BUILTIN_WORKSPACES)widgets[w.id]=cleanWidgets(rawW[w.id],DEFAULT_WIDGETS[w.id]);
 for(const w of custom)widgets[w.id]=cleanWidgets(rawW[w.id]);
 const visible=[...BUILTIN_WORKSPACES.filter(w=>!hidden.includes(w.id)),...custom];
 const ids=new Set(visible.map(w=>w.id));
 const order=[];
 for(const id of Array.isArray(s.order)?s.order:[])if(ids.has(id)&&!order.includes(id))order.push(id);
 for(const w of visible)if(!order.includes(w.id))order.push(w.id);
 const focus={};
 if(s.focus&&typeof s.focus==='object')for(const w of visible)
  if(widgets[w.id].includes(s.focus[w.id]))focus[w.id]=s.focus[w.id];
 return {
  tab:ids.has(s.tab)?s.tab:(visible[0]?.id||'grafik'),
  watchlistSide:s.watchlistSide==='left'?'left':'right',
  custom,hidden,labels,widgets,focus,order,
 };
}
export function isBuiltinWorkspace(id){return BUILTIN_WORKSPACES.some(w=>w.id===id)}
export function allWorkspaces(state){
 const s=normalizeWorkspaceState(state);
 const list=[...BUILTIN_WORKSPACES.filter(w=>!s.hidden.includes(w.id)).map(w=>({id:w.id,label:s.labels[w.id]||w.label,builtin:true})),...s.custom.map(w=>({...w,builtin:false}))];
 return list.sort((a,b)=>s.order.indexOf(a.id)-s.order.indexOf(b.id));
}
export function moveWorkspace(state,id,dir){
 const cur=normalizeWorkspaceState(state);
 const order=[...cur.order],i=order.indexOf(id),j=i+(dir<0?-1:1);
 if(i<0||j<0||j>=order.length)return null;
 [order[i],order[j]]=[order[j],order[i]];
 return {...cur,order};
}
export function workspaceWidgets(state,id){
 const s=normalizeWorkspaceState(state);
 return [...(s.widgets[id]||['grafik'])];
}
export function addCustomWorkspace(state,label,widgets){
 const clean=String(label||'').trim().slice(0,24);
 if(!clean)return null;
 const cur=normalizeWorkspaceState(state);
 if(cur.custom.length>=MAX_CUSTOM_WORKSPACES)return null;
 const id='custom-'+Date.now().toString(36)+Math.floor(Math.random()*1296).toString(36);
 return {...cur,custom:[...cur.custom,{id,label:clean}],widgets:{...cur.widgets,[id]:cleanWidgets(widgets)},order:[...cur.order,id],tab:id};
}
export function renameWorkspace(state,id,label){
 const clean=String(label||'').trim().slice(0,24);if(!clean)return null;
 const cur=normalizeWorkspaceState(state);
 if(BUILTIN_WORKSPACES.some(w=>w.id===id))return {...cur,labels:{...cur.labels,[id]:clean}};
 if(!cur.custom.some(w=>w.id===id))return null;
 return {...cur,custom:cur.custom.map(w=>w.id===id?{...w,label:clean}:w)};
}
export function duplicateWorkspace(state,id){
 const cur=normalizeWorkspaceState(state);
 const src=allWorkspaces(cur).find(w=>w.id===id);if(!src)return null;
 return addCustomWorkspace(cur,(src.label+' salinan').slice(0,24),cur.widgets[id]);
}
export function deleteWorkspace(state,id){
 const cur=normalizeWorkspaceState(state);
 const visible=allWorkspaces(cur);
 // Ruang terakhir tidak bisa dihapus; bawaan dihapus = disembunyikan dari daftar.
 if(visible.length<=1||!visible.some(w=>w.id===id))return null;
 let next=isBuiltinWorkspace(id)
  ?{...cur,hidden:[...cur.hidden,id],order:cur.order.filter(x=>x!==id)}
  :{...cur,custom:cur.custom.filter(w=>w.id!==id),order:cur.order.filter(x=>x!==id)};
 if(next.tab===id)next={...next,tab:allWorkspaces(next)[0].id};
 return normalizeWorkspaceState(next);
}
export function addWorkspaceWidget(state,id,widget){
 if(!WIDGET_IDS.includes(widget))return null;
 const cur=normalizeWorkspaceState(state);
 if(!allWorkspaces(cur).some(w=>w.id===id))return null;
 const list=cur.widgets[id]||['grafik'];
 if(list.includes(widget))return {...cur,focus:{...cur.focus,[id]:widget}};
 return {...cur,widgets:{...cur.widgets,[id]:[...list,widget]},focus:{...cur.focus,[id]:widget}};
}
export function removeWorkspaceWidget(state,id,widget){
 if(widget==='grafik')return null;
 const cur=normalizeWorkspaceState(state);
 const list=(cur.widgets[id]||[]).filter(x=>x!==widget);
 const focus={...cur.focus};if(focus[id]===widget)delete focus[id];
 return {...cur,widgets:{...cur.widgets,[id]:cleanWidgets(list)},focus};
}
export function moveWorkspaceWidget(state,id,widget,dir){
 const cur=normalizeWorkspaceState(state);
 const list=[...(cur.widgets[id]||['grafik'])];
 const i=list.indexOf(widget),j=i+(dir<0?-1:1);
 if(i<0||j<0||j>=list.length)return null;
 [list[i],list[j]]=[list[j],list[i]];
 return {...cur,widgets:{...cur.widgets,[id]:list}};
}
export function focusWorkspaceWidget(state,id,widget){
 const cur=normalizeWorkspaceState(state);
 if(!(cur.widgets[id]||[]).includes(widget))return null;
 return {...cur,tab:id,focus:{...cur.focus,[id]:widget}};
}
// Apa yang dibuka tiap tab bawaan. Custom tidak memaksa panel apa pun.
export function workspaceLayout(tab){
 if(tab==='trading')return {bottomPanel:'trade',rightPanel:null,showBuySell:true};
 if(tab==='strategi')return {bottomPanel:'pine',rightPanel:'signal',showBuySell:false};
 return {bottomPanel:null,rightPanel:null,showBuySell:false};
}
export function indicatorCountLabel(count,max){
 const n=Math.max(0,Math.floor(Number(count)||0)),m=Math.max(1,Math.floor(Number(max)||30));
 return n+'/'+m;
}
const MONTHS=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
function fmtDay(epochSec){
 const d=new Date(epochSec*1000);
 return d.getUTCDate()+' '+MONTHS[d.getUTCMonth()]+' '+d.getUTCFullYear();
}
export function visibleRangeLabel(candles,range){
 if(!Array.isArray(candles)||!candles.length||!range)return '—';
 const from=Math.max(0,Math.min(candles.length-1,Math.floor(range.from)));
 const to=Math.max(0,Math.min(candles.length-1,Math.ceil(range.to)));
 const a=candles[from]?.time,b=candles[to]?.time;
 if(!Number.isFinite(a)||!Number.isFinite(b))return '—';
 return fmtDay(a)+' – '+fmtDay(b);
}
function hhmmss(date,tz){
 try{return new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false,timeZone:tz}).format(date)}
 catch{return '--:--:--'}
}
export function clockLabels(date=new Date()){
 return {utc:hhmmss(date,'UTC')+' UTC',wita:hhmmss(date,'Asia/Makassar')+' WITA'};
}
