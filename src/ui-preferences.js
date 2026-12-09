// Tradingwise UI preferences v0.8. Pure helpers are also used by node:test.
// All preferences are per-browser; no secrets or broker OAuth data are persisted here.
export const UI_PREF_KEY='tradingwise-ui-v08';
const symbolPattern=/^(?:BINANCE|BIQUOTE):[A-Z0-9_.-]{1,64}$|^CTRADER:\d{1,20}:\d{1,20}$/;
import {DEFAULT_LAYOUT_SYNC,normalizeChartLayout,normalizeLayoutSync} from './chart-layouts.js';
import {TOOL_IDS} from './drawing-model.js';
import {normalizeRightPanel,DEFAULT_RIGHT_PANEL} from './right-panels-model.js';
import {normalizeCalendarFilters,DEFAULT_CAL_FILTERS} from './calendar-panel-model.js';
import {normalizeChartSettings,migrateLegacySettings,legacyFromChartSettings} from './chart-settings-model.js';
import {normalizeTf,normalizeTfList,normalizeCustomList,normalizeCollapsed,DEFAULT_PINNED,MAX_PINNED,BUILTIN_TIMEFRAMES} from './timeframes.js';
// Indicator favourites: legacy ids (ema9 …), catalog ids (supertrend …) and custom ids (custom-…).
const INDICATOR_ID_RE=/^[a-z][a-z0-9-]{0,47}$/;
// Every built-in interval of the grouped menu (custom ones live in prefs.customTimeframes).
export const TIMEFRAMES=BUILTIN_TIMEFRAMES;
export const DEFAULT_UI_PREFS=Object.freeze({
 favorites:{
  symbols:['BIQUOTE:XAUUSD','BINANCE:BTCUSDT'],
  timeframes:[...DEFAULT_PINNED],
  tools:[],
  indicators:['ema9','ema21']
 },
 settings:{
  grid:true,crosshair:true,lastPrice:true,legend:true,watermark:false,
  barSpacing:8,rightOffset:7,priceScale:'normal',
  upColor:'#089981',downColor:'#f23645'
 },
 watchlistSort:'manual',
 showFavoritesBar:false,
 showEconBadges:true,
 chartLayout:'1',
 layoutSync:DEFAULT_LAYOUT_SYNC,
 panelCollapsed:true,
 sidebarCollapsed:false,
 rightPanel:DEFAULT_RIGHT_PANEL,
 mobileDrawBar:null,
 desktopDrawBar:null,
 dataSource:'auto',
 calendarFilters:DEFAULT_CAL_FILTERS,
 customTimeframes:[],
 tfCollapsed:[],
 chartSettings:null,
 chartSettingsDefault:null,
 // Tahap 1: umpan balik getar drum-wheel (navigator.vibrate), default ON; bisa dimatikan user.
 haptics:true
});
const safeList=(items,validate,max=80)=>{
 if(!Array.isArray(items))return [];
 return [...new Set(items.filter(x=>typeof x==='string'&&validate(x)))].slice(0,max);
};
// Mobile floating drawing toolbar position, 0..1 of the free space in the chart (null = automatic).
export function normalizeBarRatio(v){if(!v||typeof v!=='object')return null;const x=Number(v.x),y=Number(v.y);return Number.isFinite(x)&&Number.isFinite(y)?{x:Math.max(0,Math.min(1,x)),y:Math.max(0,Math.min(1,y))}:null}
const bool=(value,fallback)=>typeof value==='boolean'?value:fallback;
const numeric=(value,fallback,min,max)=>typeof value==='number'&&Number.isFinite(value)?Math.max(min,Math.min(max,value)):fallback;
const color=(value,fallback)=>typeof value==='string'&&/^#[0-9a-fA-F]{6}$/.test(value)?value.toLowerCase():fallback;
export function normalizeUiPreferences(input={}){
 const raw=input&&typeof input==='object'&&!Array.isArray(input)?input:{};
 const favorites=raw.favorites&&typeof raw.favorites==='object'?raw.favorites:{};
 const settings=raw.settings&&typeof raw.settings==='object'?raw.settings:{};
 const defaults=DEFAULT_UI_PREFS;
 const pick=(name,valid,max)=>name in favorites?safeList(favorites[name],valid,max):[...defaults.favorites[name]];
 const out=normalizeLegacy(raw,favorites,settings,defaults,pick);
 // Chart Settings (7 categories). Saved structure wins; older saves are migrated from the flat settings once.
 const cs=raw.chartSettings&&typeof raw.chartSettings==='object'?normalizeChartSettings(raw.chartSettings):migrateLegacySettings(out.settings,{showEconBadges:out.showEconBadges,showFavoritesBar:out.showFavoritesBar});
 out.chartSettings=cs;out.chartSettingsDefault=raw.chartSettingsDefault&&typeof raw.chartSettingsDefault==='object'?normalizeChartSettings(raw.chartSettingsDefault):null;
 // The flat shape stays in sync for chart.js, multi-chart panels and the canvas fallback.
 out.settings=legacyFromChartSettings(cs);out.showEconBadges=cs.events.econ;out.showFavoritesBar=cs.canvas.favoritesBar;
 return out;
}
function normalizeLegacy(raw,favorites,settings,defaults,pick){
 return {
  favorites:{
   symbols:pick('symbols',x=>symbolPattern.test(x),80),
   // Toolbar pins: built-in or custom ids; old ids ('1H','D','W') are migrated to the lowercase form.
   timeframes:'timeframes' in favorites?normalizeTfList(favorites.timeframes,MAX_PINNED):[...defaults.favorites.timeframes],
   tools:pick('tools',x=>TOOL_IDS.includes(x),TOOL_IDS.length),
   indicators:pick('indicators',x=>typeof x==='string'&&INDICATOR_ID_RE.test(x),80)
  },
  settings:{
   grid:bool(settings.grid,defaults.settings.grid),
   crosshair:bool(settings.crosshair,defaults.settings.crosshair),
   lastPrice:bool(settings.lastPrice,defaults.settings.lastPrice),
   legend:bool(settings.legend,defaults.settings.legend),
   watermark:bool(settings.watermark,defaults.settings.watermark),
   barSpacing:numeric(settings.barSpacing,defaults.settings.barSpacing,3,22),
   rightOffset:numeric(settings.rightOffset,defaults.settings.rightOffset,0,35),
   priceScale:['normal','logarithmic','percentage'].includes(settings.priceScale)?settings.priceScale:defaults.settings.priceScale,
   upColor:color(settings.upColor,defaults.settings.upColor),
   downColor:color(settings.downColor,defaults.settings.downColor)
  },
  drawingFavoritesVersion:1,
  showDrawingFavorites:bool(raw.showDrawingFavorites,false),
  watchlistSort:['manual','symbol','favorites','change','price'].includes(raw.watchlistSort)?raw.watchlistSort:'manual',
  // v2: the floating favorites bar is hidden by default (user request 2026-12-05); it can be re-enabled in Chart Settings.
  favoritesBarVersion:2,
  showFavoritesBar:raw.favoritesBarVersion===2?bool(raw.showFavoritesBar,false):false,
  showEconBadges:bool(raw.showEconBadges,true),
  chartLayout:normalizeChartLayout(raw.chartLayout),
  layoutSync:normalizeLayoutSync(raw.layoutSync),
  panelCollapsed:bool(raw.panelCollapsed,true),
  sidebarCollapsed:bool(raw.sidebarCollapsed,defaults.sidebarCollapsed),
  rightPanel:normalizeRightPanel(raw.rightPanel),
  mobileDrawBar:normalizeBarRatio(raw.mobileDrawBar),
  desktopDrawBar:normalizeBarRatio(raw.desktopDrawBar),
  // chart data source: auto (Binance/Deriv real-time, Biquote fallback) or a manual pick
  dataSource:['auto','binance','deriv','biquote'].includes(raw.dataSource)?raw.dataSource:'auto',
  haptics:bool(raw.haptics,true),
  calendarFilters:normalizeCalendarFilters(raw.calendarFilters),
  customTimeframes:normalizeCustomList(raw.customTimeframes),
  tfCollapsed:normalizeCollapsed(raw.tfCollapsed)
 };
}
export function readUiPreferences(storage){
 try{const raw=JSON.parse(storage?.getItem(UI_PREF_KEY)||'{}');
  // Older releases prefilled these exact three items. Other saved lists are retained.
  if(raw&&raw.drawingFavoritesVersion!==1&&JSON.stringify(raw.favorites?.tools)===JSON.stringify(['trend','horizontal','rectangle'])){raw.favorites.tools=[];const migrated=normalizeUiPreferences(raw);try{storage?.setItem(UI_PREF_KEY,JSON.stringify(migrated))}catch{}return migrated}
  return normalizeUiPreferences(raw)}
 catch{return normalizeUiPreferences()}
}
export function writeUiPreferences(storage,data){
 const normalized=normalizeUiPreferences(data);
 try{storage?.setItem(UI_PREF_KEY,JSON.stringify(normalized))}catch{}
 return normalized;
}
export function hasFavorite(pref,kind,value){return Boolean(pref?.favorites?.[kind]?.includes(value))}
export function toggleFavorite(pref,kind,value){
 if(!['symbols','timeframes','tools','indicators'].includes(kind))throw Error('Invalid favorites collection');
 const normalized=normalizeUiPreferences(pref);
 if(kind==='timeframes')value=normalizeTf(value)||value;
 const current=normalized.favorites[kind];
 if(current.includes(value))normalized.favorites[kind]=current.filter(x=>x!==value);
 else {
  const valid=normalizeUiPreferences({favorites:{[kind]:[value]}}).favorites[kind];
  if(valid.length!==1)throw Error('Invalid favorite value');
  if(current.length>=(kind==='timeframes'?MAX_PINNED:Infinity))throw Error('Maksimal '+MAX_PINNED+' timeframe di toolbar');
  normalized.favorites[kind]=[...current,valid[0]];
 }
 return normalized;
}
export function orderWatchlist(ids,mode='manual',favorites=[],changes={},prices={}){
 const unique=[...new Set(Array.isArray(ids)?ids:[])];
 if(mode==='symbol')return unique.sort((a,b)=>a.localeCompare(b));
 if(mode==='favorites')return unique.sort((a,b)=>Number(favorites.includes(b))-Number(favorites.includes(a)));
 if(mode==='change')return unique.sort((a,b)=>{
  const aa=Number(changes[a]),bb=Number(changes[b]);
  return (Number.isFinite(bb)?bb:-Infinity)-(Number.isFinite(aa)?aa:-Infinity)
 });
 if(mode==='price')return unique.sort((a,b)=>{
  const aa=Number(prices[a]),bb=Number(prices[b]);
  return (Number.isFinite(bb)?bb:-Infinity)-(Number.isFinite(aa)?aa:-Infinity)
 });
 return unique;
}
// Custom intervals ("Tambah interval kustom..."): add / remove. Removing also unpins it.
export function addCustomTimeframe(pref,id){
 const n=normalizeUiPreferences(pref),tf=normalizeTf(id);if(!tf)throw Error('Interval tidak valid');
 if(!BUILTIN_TIMEFRAMES.includes(tf)&&!n.customTimeframes.includes(tf))n.customTimeframes=normalizeCustomList([...n.customTimeframes,tf]);
 return n;
}
export function removeCustomTimeframe(pref,id){
 const n=normalizeUiPreferences(pref),tf=normalizeTf(id);
 n.customTimeframes=n.customTimeframes.filter(x=>x!==tf);n.favorites.timeframes=n.favorites.timeframes.filter(x=>x!==tf);
 return n;
}
export function toggleTfGroup(pref,group){
 const n=normalizeUiPreferences(pref);
 n.tfCollapsed=n.tfCollapsed.includes(group)?n.tfCollapsed.filter(x=>x!==group):normalizeCollapsed([...n.tfCollapsed,group]);
 return n;
}
