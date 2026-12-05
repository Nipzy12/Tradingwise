// Display transforms only; provider OHLC remains the source for alerts, drawings and backtests.
// The full chart-type catalogue and transforms live in chart-types.js.
import {CHART_TYPE_IDS,heikinAshi as ha} from './chart-types.js';
export const CHART_TYPES=CHART_TYPE_IDS;
export const heikinAshi=ha;
export function displayCandles(candles,type){return type==='heikin'?heikinAshi(candles):candles}
export function toSeriesData(candles,type){
 const view=displayCandles(candles,type);
 if(type==='line'||type==='area')return view.map(({time,close})=>({time,value:close}));
 return view.map(({time,open,high,low,close})=>({time,open,high,low,close}));
}
