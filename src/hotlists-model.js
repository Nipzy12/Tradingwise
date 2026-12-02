// Hotlists ranking shared by the Node gateway, the edge worker and the static (browser-direct) build.
// Input is Binance Spot's public 24h ticker statistics (/api/v3/ticker/24hr). Nothing here invents data:
// rows that are malformed, not tradable or too thin to be meaningful are dropped, never filled in.
export const HOTLIST_KINDS=Object.freeze(['gainers','losers','active']);
export const HOTLIST_QUOTES=Object.freeze(['USDT','USDC','FDUSD','BTC']);
export const HOTLIST_DEFAULTS=Object.freeze({quote:'USDT',limit:20,minQuoteVolume:250000});
const SYMBOL=/^[A-Z0-9_.-]{2,40}$/;

export function normalizeHotlistQuery(input={}){
 const quote=String(input.quote||HOTLIST_DEFAULTS.quote).toUpperCase();
 const limit=Math.trunc(Number(input.limit));
 return {quote:HOTLIST_QUOTES.includes(quote)?quote:HOTLIST_DEFAULTS.quote,limit:Number.isFinite(limit)&&limit>0?Math.min(50,limit):HOTLIST_DEFAULTS.limit};
}

// Minimum 24h quote volume per quote asset so illiquid pairs do not dominate gainers/losers.
export function minVolumeFor(quote){return quote==='BTC'?5:HOTLIST_DEFAULTS.minQuoteVolume}

export function rankHotlists(rows,{quote=HOTLIST_DEFAULTS.quote,limit=HOTLIST_DEFAULTS.limit,minQuoteVolume=minVolumeFor(quote),tradable=null}={}){
 const items=[];
 for(const x of Array.isArray(rows)?rows:[]){
  const symbol=String(x?.symbol||'').toUpperCase();
  if(!SYMBOL.test(symbol)||!symbol.endsWith(quote)||symbol.length<=quote.length)continue;
  if(tradable&&!tradable.has(symbol))continue;
  const last=Number(x.lastPrice),change=Number(x.priceChangePercent),quoteVolume=Number(x.quoteVolume),trades=Number(x.count);
  if(!(last>0)||!Number.isFinite(change)||!Number.isFinite(quoteVolume)||quoteVolume<minQuoteVolume)continue;
  if(Number.isFinite(trades)&&trades<=0)continue;
  items.push({id:'BINANCE:'+symbol,symbol,base:symbol.slice(0,-quote.length),quote,last,change,quoteVolume});
 }
 const top=(list,cmp)=>[...list].sort(cmp).slice(0,limit);
 return {
  gainers:top(items.filter(x=>x.change>0),(a,b)=>b.change-a.change||b.quoteVolume-a.quoteVolume),
  losers:top(items.filter(x=>x.change<0),(a,b)=>a.change-b.change||b.quoteVolume-a.quoteVolume),
  active:top(items,(a,b)=>b.quoteVolume-a.quoteVolume),
  universe:items.length
 };
}

export function compactVolume(n){
 const v=Number(n);if(!Number.isFinite(v))return '–';
 const a=Math.abs(v);
 if(a>=1e9)return (v/1e9).toFixed(2)+'B';
 if(a>=1e6)return (v/1e6).toFixed(2)+'M';
 if(a>=1e3)return (v/1e3).toFixed(1)+'K';
 return v.toFixed(a<10?2:0);
}
