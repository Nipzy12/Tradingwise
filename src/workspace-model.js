// Workspace shell model (Fase 1 UI rasa Charting): tab ruang kerja, sisi watchlist,
// label hitungan indikator, rentang tanggal terlihat, jam UTC/WITA. Murni, tanpa DOM,
// supaya bisa diuji unit. Layout saja yang meniru rasa platform widget modular —
// identitas, ikon, dan kode tetap Tradingwise/LUMAVUN.
export const WORKSPACE_KEY='tradingwise-workspace-v1';
export const BUILTIN_WORKSPACES=[
 {id:'grafik',label:'Grafik'},
 {id:'trading',label:'Trading'},
 {id:'strategi',label:'Strategi'},
];
export const MAX_CUSTOM_WORKSPACES=3;

export function normalizeWorkspaceState(raw){
 const s=(raw&&typeof raw==='object')?raw:{};
 const custom=(Array.isArray(s.custom)?s.custom:[])
  .filter(w=>w&&typeof w.id==='string'&&w.id.startsWith('custom-')&&typeof w.label==='string'&&w.label.trim())
  .slice(0,MAX_CUSTOM_WORKSPACES)
  .map(w=>({id:w.id,label:w.label.trim().slice(0,24)}));
 const ids=new Set([...BUILTIN_WORKSPACES.map(w=>w.id),...custom.map(w=>w.id)]);
 return {
  tab:ids.has(s.tab)?s.tab:'grafik',
  watchlistSide:s.watchlistSide==='left'?'left':'right',
  custom,
 };
}
export function allWorkspaces(state){return [...BUILTIN_WORKSPACES,...(state?.custom||[])]}
export function addCustomWorkspace(state,label){
 const clean=String(label||'').trim().slice(0,24);
 if(!clean)return null;
 const cur=normalizeWorkspaceState(state);
 if(cur.custom.length>=MAX_CUSTOM_WORKSPACES)return null;
 const id='custom-'+Date.now().toString(36);
 return {...cur,custom:[...cur.custom,{id,label:clean}],tab:id};
}
// Apa yang dibuka tiap tab. Grafik/custom tidak memaksa panel apa pun (layout user
// apa adanya); Trading membuka panel trading simulasi + tombol Beli/Jual di chart;
// Strategi membuka script editor + panel Signal. Chart/drawing/indikator tidak direset.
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
// Rentang tanggal candle yang terlihat dari logical range chart (indeks candle).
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
