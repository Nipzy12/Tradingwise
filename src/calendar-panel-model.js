// Desktop calendar panel helpers (filters, impact tiers, actual-vs-forecast tone). Pure ESM, used by node:test.
// Data comes unchanged from /api/calendar: {title,currency,country,time,impact:'High'|'Medium'|'Low'|'Holiday',actual,forecast,previous}.

export const CAL_IMPACT_FILTERS=Object.freeze([['all','Semua'],['high','Tinggi'],['medium','Sedang+']]);
export const CAL_CURRENCY_FILTERS=Object.freeze([['all','Semua'],['usd','USD'],['major','Major']]);
export const MAJOR_CURRENCIES=Object.freeze(['USD','EUR','GBP','JPY']);
export const DEFAULT_CAL_FILTERS=Object.freeze({impact:'medium',currency:'all'});

export function normalizeCalendarFilters(v){
 const raw=v&&typeof v==='object'?v:{};
 return {
  impact:CAL_IMPACT_FILTERS.some(([k])=>k===raw.impact)?raw.impact:DEFAULT_CAL_FILTERS.impact,
  currency:CAL_CURRENCY_FILTERS.some(([k])=>k===raw.currency)?raw.currency:DEFAULT_CAL_FILTERS.currency
 };
}

// 'high' | 'medium' | 'low'. Holidays and unknown values use the low (quiet) style.
export function impactTier(impact){const v=String(impact||'').toLowerCase();return v==='high'?'high':v==='medium'?'medium':'low'}
export const IMPACT_TIER_LABEL=Object.freeze({high:'Tinggi',medium:'Sedang',low:'Rendah'});
export function impactLabel(impact){return String(impact||'').toLowerCase()==='holiday'?'Libur':IMPACT_TIER_LABEL[impactTier(impact)]}

const eventCurrency=e=>String(e?.currency||e?.country||'').toUpperCase();
export function matchesCalendarFilters(e,filters){
 const f=normalizeCalendarFilters(filters),tier=impactTier(e?.impact),cur=eventCurrency(e);
 if(f.impact==='high'&&tier!=='high')return false;
 if(f.impact==='medium'&&tier==='low')return false;
 if(f.currency==='usd'&&cur!=='USD')return false;
 if(f.currency==='major'&&!MAJOR_CURRENCIES.includes(cur))return false;
 return true;
}
export function filterCalendarEvents(items,filters){return (Array.isArray(items)?items:[]).filter(e=>matchesCalendarFilters(e,filters))}

// "4.0%", "23.9K", "-25.5B", "3340.2B", "<0.25%", "1,234.5" -> number in base units (K/M/B/T scaled). null if not numeric.
const SCALE={K:1e3,M:1e6,B:1e9,T:1e12};
export function parseCalendarNumber(v){
 if(typeof v==='number')return Number.isFinite(v)?v:null;
 if(typeof v!=='string')return null;
 const m=v.trim().replace(/,/g,'').replace(/\u2212/g,'-').match(/^[<>~≈]?\s*([+-]?\d+(?:\.\d+)?)\s*(%|[KMBT])?$/i);
 if(!m)return null;
 const n=Number(m[1]);if(!Number.isFinite(n))return null;
 const unit=(m[2]||'').toUpperCase();
 return SCALE[unit]?n*SCALE[unit]:n;
}

// Heuristic: for these indicators a LOWER actual than forecast is the "better" outcome (for the currency/economy).
// Everything else assumes higher = better. This is a simple keyword list, not an official classification.
export const LOWER_IS_BETTER=Object.freeze([
 /unemploy/i,                       // unemployment rate / change / claims
 /jobless/i,                        // jobless claims
 /\bclaims?\b/i,                    // initial / continuing claims
 /claimant count/i,
 /crude oil (inventor|stocks)/i,    // EIA crude inventories (a build is usually read as bearish)
 /cushing .*stocks/i,
 /\bbankruptc/i
]);
export function lowerIsBetter(title){const t=String(title||'');return LOWER_IS_BETTER.some(r=>r.test(t))}

// 'better' | 'worse' | 'neutral' comparing actual with forecast. Neutral when equal, missing or non-numeric.
export function actualTone(e){
 const a=parseCalendarNumber(e?.actual),f=parseCalendarNumber(e?.forecast);
 if(a===null||f===null||a===f)return 'neutral';
 const higher=a>f;
 return (lowerIsBetter(e?.title)?!higher:higher)?'better':'worse';
}

// Text for the Aktual box: value, or "Segera" (not yet released) / "–" (past, no value published).
export function actualText(e,nowSec=Date.now()/1000){
 const a=e?.actual;if(a!==null&&a!==undefined&&String(a).trim()!=='')return String(a);
 return Number(e?.time)>nowSec?'Segera':'–';
}
export function valueText(v){return v===null||v===undefined||String(v).trim()===''?'–':String(v)}
