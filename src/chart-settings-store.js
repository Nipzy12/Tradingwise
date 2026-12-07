// Live chart-settings state shared by chart.js, app.js, the overlays and (later) the replay trading panel.
// The source of truth on disk is prefs.chartSettings (src/ui-preferences.js, localStorage 'tradingwise-ui-v08').
import {normalizeChartSettings,defaultChartSettings,precisionDecimals,tradingDisplayPrefs,resolveTimezone} from './chart-settings-model.js';
import {setUserPrecisionOverride} from './price-format.js';
let current=defaultChartSettings();
const listeners=new Set();
export function setCurrentChartSettings(cs){current=normalizeChartSettings(cs);setUserPrecisionOverride(precisionDecimals(current));for(const fn of listeners){try{fn(current)}catch(e){console.warn('chart settings listener',e)}}return current}
export const currentChartSettings=()=>current;
export function onChartSettings(fn){listeners.add(fn);return ()=>listeners.delete(fn)}
// "Presisi" in Simbol → MODIFIKASI DATA. null = instrument default. setCurrentChartSettings() pushes it into
// src/price-format.js (setUserPrecisionOverride), so formatSymbolPrice/displaySymbolPrice/lwPriceFormat follow it.
export const getPricePrecisionOverride=()=>precisionDecimals(current);
// Trading → UMUM / TAMPILAN, read-only copy:
// {oneTap,rejectOnly,positions,reverseButton,controls:'hidden'|'buysell',pnl,pnlPosition,pnlBracket:'money'|'ticks'|'percent',
//  execMarks,execLabels,extendLines,align:'right'|'left'}
export const getTradingDisplayPrefs=()=>tradingDisplayPrefs(current);
export const getChartTimezone=()=>resolveTimezone(current.symbol.timezone);
