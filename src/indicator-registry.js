// Indicator registry: catalog (built-ins + user scripts), indicator instances, migration of old saved state,
// cached execution through the script engine and conversion of results into the chart's line / overlay model.
// Pure ESM (no DOM) so it is covered by node:test.
import {BUILTIN_INDICATORS,BUILTIN_IDS,LEGACY_IDS,CATEGORIES} from './indicator-scripts.js';
import {parseScript,runScript,inspectScript,coerceInput} from './script-engine.js';
export {CATEGORIES,LEGACY_IDS,BUILTIN_IDS};
export const MAX_INSTANCES=30,MAX_CUSTOM=40;
const ID_RE=/^[a-z][a-z0-9-]{0,40}$/;
let seq=0;
export function makeId(prefix='ind'){seq=(seq+1)%1e6;return prefix+'-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)+seq.toString(36)}
// ---------------------------------------------------------------- catalog
export function normalizeCustomScripts(list){
 if(!Array.isArray(list))return [];const out=[],seen=new Set();
 for(const x of list){if(!x||typeof x!=='object'||typeof x.source!=='string'||!ID_RE.test(String(x.id||''))||!String(x.id).startsWith('custom-')||seen.has(x.id))continue;seen.add(x.id);
  out.push({id:x.id,name:String(x.name||'Indikator kustom').slice(0,80),source:x.source.slice(0,100000),created:Number(x.created)||0,from:typeof x.from==='string'?x.from.slice(0,40):''})}
 return out.slice(0,MAX_CUSTOM);
}
export function catalogList(customScripts=[]){
 return [...BUILTIN_INDICATORS,...normalizeCustomScripts(customScripts).map(c=>({id:c.id,name:c.name,category:'custom',aliases:'kustom custom '+c.name,desc:c.from?'Kustom · turunan '+c.from:'Indikator kustom dari Script Editor',source:c.source,builtin:false,custom:true}))];
}
export function getDefinition(id,customScripts=[]){return catalogList(customScripts).find(x=>x.id===id)||null}
// Search name / aliases / description; category 'all' | category id | 'favorites' | 'custom'. Favorites sort first.
export function filterCatalog(list,{query='',category='all',favorites=[]}={}){
 const q=String(query).trim().toLowerCase(),fav=new Set(favoriteIds(favorites));
 const words=q.split(/\s+/).filter(Boolean);
 return list.filter(x=>{if(category==='favorites'&&!fav.has(x.id))return false;if(category!=='all'&&category!=='favorites'&&x.category!==category)return false;
   if(!words.length)return true;const hay=`${x.id} ${x.name} ${x.aliases||''} ${x.desc||''}`.toLowerCase();return words.every(w=>hay.includes(w))})
  .map((x,i)=>({x,i,f:fav.has(x.id)?0:1})).sort((a,b)=>a.f-b.f||a.i-b.i).map(o=>o.x);
}
// Favourites may contain legacy ids (ema9 …): map them onto catalog ids.
export function favoriteIds(favorites=[]){return [...new Set((favorites||[]).map(id=>LEGACY_IDS[id]?.indicatorId||id))]}
// ---------------------------------------------------------------- instances
export function newInstance(indicatorId,inputs={},extra={}){return {instanceId:makeId('ind'),indicatorId,inputs:{...inputs},styles:{},hidden:false,...extra}}
export function instanceFromLegacy(id){const m=LEGACY_IDS[id];if(!m)return null;return newInstance(m.indicatorId,m.inputs,{legacy:id})}
function cleanObject(o,max=60){const out={};if(!o||typeof o!=='object'||Array.isArray(o))return out;let k=0;for(const [key,v] of Object.entries(o)){if(++k>max)break;if(!/^[A-Za-z_][A-Za-z0-9_]{0,40}$/.test(key))continue;if(['number','string','boolean'].includes(typeof v))out[key]=typeof v==='string'?v.slice(0,200):v}return out}
function cleanStyles(o){const out={};if(!o||typeof o!=='object')return out;for(const [k,v] of Object.entries(o)){if(!/^\d{1,2}$/.test(k)||!v||typeof v!=='object')continue;const st={};if(typeof v.color==='string'&&/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v.color))st.color=v.color.toLowerCase();if(Number.isInteger(v.linewidth)&&v.linewidth>=1&&v.linewidth<=4)st.linewidth=v.linewidth;if(v.visible===false)st.visible=false;if(Object.keys(st).length)out[k]=st}return out}
export function normalizeInstances(list,customScripts=[]){
 if(!Array.isArray(list))return [];const ids=new Set(catalogList(customScripts).map(x=>x.id)),seen=new Set(),out=[];
 for(const x of list){if(!x||typeof x!=='object'||!ids.has(x.indicatorId))continue;let id=String(x.instanceId||'');if(!/^[A-Za-z0-9-]{3,60}$/.test(id)||seen.has(id))id=makeId('ind');seen.add(id);
  const inst={instanceId:id,indicatorId:x.indicatorId,inputs:cleanObject(x.inputs),styles:cleanStyles(x.styles),hidden:x.hidden===true};if(typeof x.legacy==='string'&&LEGACY_IDS[x.legacy])inst.legacy=x.legacy;out.push(inst)}
 return out.slice(0,MAX_INSTANCES);
}
// Saved workspace → {instances, customScripts}. New format: `indicators`; old format: `enabled` id list.
export function migrateIndicatorState(saved={},{defaults=['ema9','ema21','volume']}={}){
 const customScripts=normalizeCustomScripts(saved?.customScripts);
 if(Array.isArray(saved?.indicators))return {instances:normalizeInstances(saved.indicators,customScripts),customScripts,migrated:false};
 const ids=Array.isArray(saved?.enabled)?saved.enabled:defaults;
 return {instances:ids.map(instanceFromLegacy).filter(Boolean),customScripts,migrated:Array.isArray(saved?.enabled)};
}
// The old `enabled` list is still derived for older UI code (favorites bar, mobile hub, AI context).
export function enabledIds(instances){return [...new Set(instances.flatMap(x=>x.legacy?[x.legacy,x.indicatorId]:[x.indicatorId]))]}
// Legacy toggle semantics: a legacy id (ema9) matches its tagged instance or an instance with the same inputs.
export function findByAnyId(instances,id){const m=LEGACY_IDS[id];return instances.filter(x=>x.legacy===id||(!m?x.indicatorId===id:(x.indicatorId===m.indicatorId&&(id===m.indicatorId||Object.entries(m.inputs).every(([k,v])=>x.inputs[k]===v)))))}
export const LEGEND_ACTIONS=Object.freeze([
 {id:'toggle',label:'Sembunyikan / tampilkan',icon:'eye'},
 {id:'settings',label:'Pengaturan',icon:'gear'},
 {id:'source',label:'Buka di Script Editor',icon:'code'},
 {id:'remove',label:'Hapus',icon:'trash'},
]);
// Reducer used by the legend buttons (the DOM layer only dispatches).
export function applyLegendAction(instances,instanceId,action,payload={}){
 const i=instances.findIndex(x=>x.instanceId===instanceId);if(i<0)return instances;
 const next=instances.slice();
 if(action==='toggle')next[i]={...next[i],hidden:!next[i].hidden};
 else if(action==='remove')next.splice(i,1);
 else if(action==='settings'){const cur=next[i];next[i]={...cur,inputs:{...payload.inputs},styles:{...(payload.styles||{})}};delete next[i].legacy;if(cur.legacy&&LEGACY_IDS[cur.legacy]&&Object.entries(LEGACY_IDS[cur.legacy].inputs).every(([k,v])=>payload.inputs?.[k]===v))next[i].legacy=cur.legacy}
 return next;
}
// ---------------------------------------------------------------- schema / labels
const astCache=new Map(),schemaCache=new Map();
function cachedAst(source){let a=astCache.get(source);if(!a){a=parseScript(source);if(astCache.size>80)astCache.clear();astCache.set(source,a)}return a}
export function scriptSchema(source){let s=schemaCache.get(source);if(!s){s=inspectScript(source);if(schemaCache.size>80)schemaCache.clear();schemaCache.set(source,s)}return s}
// Effective values (defaults + valid overrides) for an instance.
export function effectiveInputs(schema,overrides={}){const out={};for(const spec of schema.inputs)out[spec.key]=coerceInput(spec,overrides[spec.key]);return out}
// "EMA 9 close": short title + numeric / text / source inputs (colours and booleans are omitted).
export function legendLabel(def,schema,overrides={}){
 if(!def)return 'Indikator';if(def.adapter)return def.name;
 const vals=effectiveInputs(schema,overrides);const parts=schema.inputs.filter(x=>['int','float','string','source'].includes(x.type)&&x.display!=='none').slice(0,4).map(x=>String(vals[x.key]));
 return [schema.shorttitle||schema.title||def.name,...parts].join(' ').slice(0,80);
}
// ---------------------------------------------------------------- execution
// Cache: same source + inputs + styles + bars (length, first / last bar) → reuse the previous result.
const runCache=new Map();
function barsKey(c){if(!c.length)return '0';const a=c[0],b=c.at(-1);return `${c.length}|${a.time}|${b.time}|${b.open}|${b.high}|${b.low}|${b.close}|${b.volume}`}
export function runInstance(inst,def,candles){
 if(!def||def.adapter)return null;
 const key=inst.instanceId+'|'+def.source.length+'|'+JSON.stringify(inst.inputs)+'|'+JSON.stringify(inst.styles||{})+'|'+barsKey(candles);
 const hit=runCache.get(inst.instanceId);if(hit&&hit.key===key&&hit.source===def.source)return hit.result;
 let result;try{result=runScript(cachedAst(def.source),candles,{inputs:inst.inputs,styles:inst.styles});result.error=''}catch(e){result={error:e.message,plots:[],hlines:[],fills:[],markers:[],boxes:[],segments:[],overlay:true,inputs:[],values:{}}}
 runCache.set(inst.instanceId,{key,source:def.source,result});if(runCache.size>MAX_INSTANCES*3)runCache.delete(runCache.keys().next().value);
 return result;
}
// ---------------------------------------------------------------- chart model
const KIND={line:'line',stepline:'stepline',histogram:'histogram',columns:'histogram',circles:'circles',area:'area'};
export function barStep(candles){const n=candles.length;if(n<2)return 60;const d=[];for(let i=Math.max(1,n-50);i<n;i++)d.push(candles[i].time-candles[i-1].time);d.sort((a,b)=>a-b);return Math.max(1,d[d.length>>1])}
export function paneKeyOf(inst,result){if(result.overlay)return result.scale==='none'?'volume':'main';return 'ind:'+inst.instanceId}
/**
 * entries: [{inst, def, result, label}] → {lines, overlays}. Lines: {key,name,color,pane,kind,lineWidth,lineStyle,
 * values:[{time,value,color?}], hidden, instanceId, precision}. Overlays (one per instance): {pane, instanceId, title,
 * hidden, hlines, fills, boxes, segments, markers} in logical bar indexes (index i = candles[i]).
 */
export function chartModel(entries,candles){
 const n=candles.length,step=barStep(candles),last=n?candles[n-1].time:0;
 const timeAt=j=>j<0?null:j<n?candles[j].time:last+(j-n+1)*step;
 const lines=[],overlays=[];
 for(const {inst,result,label} of entries){
  if(!result)continue;const pane=paneKeyOf(inst,result);const prec=result.format==='volume'?0:result.precision;
  result.plots.forEach((p,k)=>{if(p.display==='none')return;const values=[];const off=p.offset||0;
   for(let i=0;i<p.values.length;i++){const v=p.values[i];if(!Number.isFinite(v))continue;const t=timeAt(i+off);if(t===null)continue;const pt={time:t,value:v};if(p.colors&&p.colors[i])pt.color=p.colors[i];values.push(pt)}
   lines.push({key:inst.instanceId+':'+k,name:(result.shorttitle||result.title)+' · '+p.title,plotTitle:p.title,color:p.color,pane,kind:KIND[p.style]||'line',lineWidth:p.linewidth,values,hidden:!!inst.hidden,instanceId:inst.instanceId,precision:prec,format:result.format,offset:off})});
  const plotIdx=(ref,i)=>{if(ref.type==='hline'){const h=result.hlines[ref.index];return h?h.price:NaN}const p=result.plots[ref.index];if(!p)return NaN;return p.values[i-(p.offset||0)]};
  const fills=result.fills.map(f=>{const pa=f.a.type==='plot'?result.plots[f.a.index]:null,pb=f.b.type==='plot'?result.plots[f.b.index]:null;const off=pa?.offset||pb?.offset||0;const pts=[];
   const total=n+Math.max(0,off);for(let i=Math.max(0,off);i<total;i++){const a=plotIdx(f.a,i),b=plotIdx(f.b,i);if(!Number.isFinite(a)||!Number.isFinite(b))continue;pts.push({i,a,b,color:f.colors?f.colors[i-off]||f.color:f.color})}
   return {color:f.color,points:pts,hline:f.a.type==='hline'&&f.b.type==='hline'?[result.hlines[f.a.index]?.price,result.hlines[f.b.index]?.price]:null}});
  overlays.push({pane,instanceId:inst.instanceId,title:label,hidden:!!inst.hidden,error:result.error||'',
   hlines:result.hlines.filter(h=>h.display!=='none'),fills,boxes:result.boxes,segments:result.segments,
   markers:result.markers.filter(m=>m.index>=0&&m.index<n).map(m=>({time:candles[m.index].time,position:m.position,shape:m.shape,color:m.color,text:m.text,size:m.size==='tiny'?0.6:m.size==='large'?1.6:1}))});
 }
 return {lines,overlays};
}
// Script source with the instance's current input values written in as the input defaults (for the Script Editor).
export function substituteDefaults(source,schema,values={}){
 const lit=(spec,v)=>spec.type==='string'?JSON.stringify(String(v)):spec.type==='source'?String(v):spec.type==='bool'?(v?'true':'false'):spec.type==='color'?String(v):String(v);
 const lines=String(source).split('\n');
 for(const spec of schema.inputs){if(!(spec.key in values)||values[spec.key]===spec.defval||/^in\d+$/.test(spec.key))continue;
  const re=new RegExp('^(\\s*'+spec.key+'\\s*=\\s*input(?:\\.[a-z]+)?\\(\\s*)("(?:[^"\\\\]|\\\\.)*"|[^,)]+)');
  for(let i=0;i<lines.length;i++){if(re.test(lines[i])){lines[i]=lines[i].replace(re,(m,a)=>a+lit(spec,values[spec.key]));break}}}
 return lines.join('\n');
}
// Custom indicator record from editor code (validated by the caller with runScript first).
export function makeCustomScript(source,{name,from=''}={}){let title=name;if(!title){try{title=inspectScript(source).title}catch{title='Indikator kustom'}}return {id:makeId('custom'),name:String(title||'Indikator kustom').slice(0,80),source:String(source).slice(0,100000),created:Date.now(),from}}
// Supply & Demand single source of truth: the Signal Engine's "Supply & Demand Retest" reads the zone
// options (maxBase/baseAtr/legAtr/continuation/maxZones) from the S&D indicator instance on the chart
// (visible one first), so a user who tunes the indicator gets signals on exactly the zones they see.
// No S&D instance → the indicator's defaults.
export function sndOptionsFromIndicators(indicators,customScripts=[]){
 const list=Array.isArray(indicators)?indicators:[];
 const inst=list.find(x=>x?.indicatorId==='supply-demand'&&!x.hidden)||list.find(x=>x?.indicatorId==='supply-demand');
 const def=getDefinition('supply-demand',customScripts);
 if(!def?.source)return {};
 let v={};try{v=effectiveInputs(scriptSchema(def.source),inst?.inputs||{})}catch{return {}}
 return {maxBase:v.maxBase,baseAtr:v.baseAtr,legAtr:v.legAtr,continuation:v.continuation,maxZones:v.maxZones};
}
