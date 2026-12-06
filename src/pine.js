// Script Editor compatibility layer. The real engine is src/script-engine.js (Pine-like "Tradingwise script");
// compilePineSubset keeps the old return shape for callers/tests: [{key,name,color,pane,values[]}] aligned to candles.
import {runScript} from './script-engine.js';
export const EXAMPLE=`//@version=6
indicator("LUMAVUN EMA Crossover", overlay=true)
fastLength = input.int(9, "Fast EMA")
slowLength = input.int(21, "Slow EMA")
fast = ta.ema(close, fastLength)
slow = ta.ema(close, slowLength)
plot(fast, title="EMA Fast", color=color.orange)
plot(slow, title="EMA Slow", color=color.aqua)`;
export function compilePineSubset(source,candles){
 const out=runScript(String(source||''),candles||[]);
 return out.plots.map((p,i)=>({key:'custom-'+i,name:p.title,color:p.color,pane:out.overlay?'main':'rsi',kind:p.style==='histogram'||p.style==='columns'?'histogram':'line',values:Array.from(p.values,v=>Number.isFinite(v)?v:null)}));
}
