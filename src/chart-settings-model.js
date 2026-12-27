// Chart Settings model (7 categories: Simbol, Baris status, Skala dan garis, Canvas, Trading, Peringatan, Peristiwa).
// Pure helpers: schema + defaults, normalisation, lossless migration from the old flat `prefs.settings`,
// option → LM engine applyOptions mapping, time-zone / countdown / session helpers. Used by node:test.
// Colours stored as null follow the active theme (dark / light); a picked colour is stored as #rrggbb.
export const CHART_SETTINGS_VERSION=1;

export const TIMEZONES=[
 ['browser','Zona waktu perangkat'],['UTC','UTC'],
 ['Asia/Jakarta','(UTC+7) Jakarta / WIB'],['Asia/Bangkok','(UTC+7) Bangkok'],
 ['Asia/Makassar','(UTC+8) Makassar / WITA'],['Asia/Hong_Kong','(UTC+8) Hong Kong'],['Asia/Singapore','(UTC+8) Singapura'],
 ['Asia/Jayapura','(UTC+9) Jayapura / WIT'],['Asia/Tokyo','(UTC+9) Tokyo'],['Australia/Sydney','Sydney'],
 ['Asia/Dubai','(UTC+4) Dubai'],['Europe/London','London'],['Europe/Berlin','Frankfurt / Berlin'],
 ['America/New_York','New York'],['America/Chicago','Chicago'],['America/Los_Angeles','Los Angeles']
];
// Value = decimals (string) ; label as in the spec (1, 1/10, …). 'default' = instrument precision.
export const PRECISIONS=[['default','Bawaan'],['0','1'],['1','1/10'],['2','1/100'],['3','1/1000'],['4','1/10000'],['5','1/100000']];
export const DATE_FORMATS=[["dd MMM 'yy","07 Des '26"],['dd MMM yyyy','07 Des 2026'],['yyyy-MM-dd','2026-12-07'],['dd/MM/yyyy','07/12/2026'],['MM/dd/yyyy','12/07/2026'],['dd.MM.yyyy','07.12.2026']];
export const LINE_STYLES=[['solid','Solid'],['dashed','Putus-putus'],['dotted','Titik-titik']];
const LW_STYLE={solid:0,dotted:1,dashed:2,large:3};
// Price-scale side. "Kiri" is listed but disabled in the UI: drawings, SMC, news badges and the settings overlays
// are positioned from the left edge of the stage, which a left price scale would shift.
export const PLACEMENTS=[['auto','Auto'],['right','Kanan'],['left','Kiri']];
export const SCALE_MODES=[['normal','Normal'],['logarithmic','Logaritmik'],['percentage','Persentase'],['indexed','Diindeks ke 100']];
const LW_SCALE_MODE={normal:0,logarithmic:1,percentage:2,indexed:3};

export const DEFAULT_CHART_SETTINGS=Object.freeze({
 version:CHART_SETTINGS_VERSION,
 symbol:{body:true,bodyUp:'#b79cff',bodyDown:'#6d4fc2',borders:false,borderUp:'#b79cff',borderDown:'#6d4fc2',
  wick:true,wickUp:'#b79cff',wickDown:'#6d4fc2',session:'eth',ethBg:'#2962ff',precision:'default',timezone:'browser'},
 statusLine:{show:true,logo:true,title:true,titleMode:'description',marketStatus:true,ohlc:true,barChange:true,volume:false,dayChange:false,
  indTitle:true,indInputs:true,indValues:true,bg:false,bgOpacity:60},
 scales:{currencyUnit:'always',scaleMode:'normal',lockRatio:false,placement:'auto',noOverlap:true,plusButton:true,countdown:true,
  symbolLine:true,symbolLineColor:null,prevClose:false,prevCloseColor:'#9598a1',indicatorLabels:true,highLow:false,highLowColor:'#9598a1',
  bidAsk:false,bidColor:'#2962ff',askColor:'#f23645',
  barSpacing:8,dayOfWeek:false,dateFormat:"dd MMM 'yy",timeFormat:'24',keepLeftEdge:false,extraZoomOut:false},
 canvas:{bgType:'solid',bg1:null,bg2:null,vGrid:true,vGridColor:null,hGrid:true,hGridColor:null,crosshair:true,crosshairColor:null,crosshairStyle:'dashed',crosshairMode:'magnet',
  watermark:'hidden',watermarkColor:'#a993ff',scaleText:null,scaleFont:12,scaleLine:null,navButtons:'hover',paneButtons:'hover',favoritesBar:false,
  marginTop:10,marginBottom:6,marginRight:7},
 trading:{oneTap:true,rejectOnly:false,positions:true,reverseButton:true,controls:'hidden',pnl:true,pnlPosition:'money',pnlBracket:'money',
  execMarks:true,execLabels:false,extendLines:true,align:'right'},
 alerts:{lines:true,color:'#f7a600',activeOnly:true,autoHideToast:true},
 events:{sessionBreaks:false,sessionColor:'#5d606b',sessionStyle:'dashed',econ:true,futureOnly:false,eventBreaks:false,latestNews:false,newsNotify:false}
});
// Allowed values for enumerations (anything else falls back to the default).
const ENUMS={
 'symbol.session':['eth','rth'],'symbol.precision':PRECISIONS.map(x=>x[0]),'symbol.timezone':TIMEZONES.map(x=>x[0]),
 'statusLine.titleMode':['symbol','description'],
 'scales.currencyUnit':['always','hidden'],'scales.scaleMode':SCALE_MODES.map(x=>x[0]),'scales.placement':['auto','right'],
 'scales.dateFormat':DATE_FORMATS.map(x=>x[0]),'scales.timeFormat':['24','12'],
 'canvas.bgType':['solid','gradient'],'canvas.crosshairStyle':LINE_STYLES.map(x=>x[0]),'canvas.crosshairMode':['normal','magnet','magnetOhlc'],'canvas.watermark':['ticker','lumavun','hidden'],
 'canvas.navButtons':['hover','always','hidden'],'canvas.paneButtons':['hover','always','hidden'],
 'trading.controls':['hidden','buysell'],'trading.pnlPosition':['money','ticks','percent'],'trading.pnlBracket':['money','ticks','percent'],'trading.align':['right','left'],
 'events.sessionStyle':LINE_STYLES.map(x=>x[0])
};
const RANGES={'statusLine.bgOpacity':[0,100],'scales.barSpacing':[3,22],'canvas.scaleFont':[9,16],'canvas.marginTop':[0,40],'canvas.marginBottom':[0,40],'canvas.marginRight':[0,50]};
const HEX=/^#[0-9a-fA-F]{6}$/;
export const SECTIONS=['symbol','statusLine','scales','canvas','trading','alerts','events'];
const clone=v=>JSON.parse(JSON.stringify(v));

export function normalizeChartSettings(input){
 const raw=input&&typeof input==='object'&&!Array.isArray(input)?input:{};
 const out={version:CHART_SETTINGS_VERSION};
 for(const sec of SECTIONS){
  const def=DEFAULT_CHART_SETTINGS[sec],src=raw[sec]&&typeof raw[sec]==='object'?raw[sec]:{},o={};
  for(const [k,d] of Object.entries(def)){
   const v=src[k],path=sec+'.'+k;
   if(ENUMS[path])o[k]=ENUMS[path].includes(v)?v:d;
   else if(typeof d==='boolean')o[k]=typeof v==='boolean'?v:d;
   else if(typeof d==='number'){const [a,b]=RANGES[path]||[-1e9,1e9];o[k]=typeof v==='number'&&Number.isFinite(v)?Math.max(a,Math.min(b,Math.round(v))):d}
   else if(d===null||HEX.test(String(d)))o[k]=v===null&&d===null?null:typeof v==='string'&&HEX.test(v)?v.toLowerCase():d;
   else o[k]=typeof v==='string'?v:d;
  }
  out[sec]=o;
 }
 return out;
}
export const defaultChartSettings=()=>normalizeChartSettings(clone(DEFAULT_CHART_SETTINGS));

// Old flat settings (prefs.settings, showEconBadges, showFavoritesBar) → new structure. Nothing is dropped.
export function migrateLegacySettings(legacy={},extra={}){
 const s=legacy&&typeof legacy==='object'?legacy:{},cs=defaultChartSettings();
 const b=(v,d)=>typeof v==='boolean'?v:d,c=v=>typeof v==='string'&&HEX.test(v)?v.toLowerCase():null;
 if(typeof s.grid==='boolean'){cs.canvas.vGrid=s.grid;cs.canvas.hGrid=s.grid}
 cs.canvas.crosshair=b(s.crosshair,cs.canvas.crosshair);
 cs.scales.symbolLine=b(s.lastPrice,cs.scales.symbolLine);
 cs.statusLine.show=b(s.legend,cs.statusLine.show);
 if(typeof s.watermark==='boolean')cs.canvas.watermark=s.watermark?'lumavun':'hidden';
 if(Number.isFinite(s.barSpacing))cs.scales.barSpacing=Math.max(3,Math.min(22,Math.round(s.barSpacing)));
 if(Number.isFinite(s.rightOffset))cs.canvas.marginRight=Math.max(0,Math.min(50,Math.round(s.rightOffset)));
 if(['normal','logarithmic','percentage'].includes(s.priceScale))cs.scales.scaleMode=s.priceScale;
 const up=c(s.upColor),down=c(s.downColor);
 if(up){cs.symbol.bodyUp=cs.symbol.borderUp=cs.symbol.wickUp=up}
 if(down){cs.symbol.bodyDown=cs.symbol.borderDown=cs.symbol.wickDown=down}
 if(typeof extra.showEconBadges==='boolean')cs.events.econ=extra.showEconBadges;
 if(typeof extra.showFavoritesBar==='boolean')cs.canvas.favoritesBar=extra.showFavoritesBar;
 return normalizeChartSettings(cs);
}
// New structure → the old flat shape still read by chart.js, multi-chart and the canvas fallback.
export function legacyFromChartSettings(cs){
 const n=normalizeChartSettings(cs);
 return {grid:n.canvas.vGrid||n.canvas.hGrid,crosshair:n.canvas.crosshair,lastPrice:n.scales.symbolLine,legend:n.statusLine.show,
  watermark:n.canvas.watermark!=='hidden',barSpacing:n.scales.barSpacing,rightOffset:n.canvas.marginRight,
  priceScale:['normal','logarithmic','percentage'].includes(n.scales.scaleMode)?n.scales.scaleMode:'normal',
  upColor:n.symbol.bodyUp,downColor:n.symbol.bodyDown};
}
// One old flat key (e.g. the mobile "L" button sets priceScale) written into the new structure.
export function applyLegacyKey(cs,key,value){
 const n=normalizeChartSettings(cs),legacy={...legacyFromChartSettings(n),[key]:value};
 const m=migrateLegacySettings(legacy,{showEconBadges:n.events.econ,showFavoritesBar:n.canvas.favoritesBar});
 // Keep the fields the flat shape cannot express (separate grid lines, wick/border colours, indexed mode …).
 const keep=normalizeChartSettings(n);
 if(key==='grid'){keep.canvas.vGrid=keep.canvas.hGrid=Boolean(value)}
 else if(key==='crosshair')keep.canvas.crosshair=m.canvas.crosshair;
 else if(key==='lastPrice')keep.scales.symbolLine=m.scales.symbolLine;
 else if(key==='legend')keep.statusLine.show=m.statusLine.show;
 else if(key==='watermark')keep.canvas.watermark=m.canvas.watermark;
 else if(key==='barSpacing')keep.scales.barSpacing=m.scales.barSpacing;
 else if(key==='rightOffset')keep.canvas.marginRight=m.canvas.marginRight;
 else if(key==='priceScale')keep.scales.scaleMode=m.scales.scaleMode;
 else if(key==='upColor'){keep.symbol.bodyUp=keep.symbol.borderUp=keep.symbol.wickUp=m.symbol.bodyUp}
 else if(key==='downColor'){keep.symbol.bodyDown=keep.symbol.borderDown=keep.symbol.wickDown=m.symbol.bodyDown}
 return keep;
}

// ---------------------------------------------------------------- theme + applyOptions mapping
export const THEME_COLORS={
 dark:{background:'#131722',grid:'#1e222d',text:'#b2b5be',cursor:'#9598a1',border:'#2a2e39',label:'#363a45'},
 light:{background:'#ffffff',grid:'#f0f3fa',text:'#131722',cursor:'#9598a1',border:'#e0e3eb',label:'#131722'}
};
export function themeDefaults(theme){const t=THEME_COLORS[theme]||THEME_COLORS.dark;return {bg1:t.background,bg2:t.background,vGridColor:t.grid,hGridColor:t.grid,crosshairColor:t.cursor,scaleText:t.text,scaleLine:t.border,label:t.label}}
// Resolved colour (picked or theme default).
export function resolved(cs,theme,key){const v=cs.canvas[key];return v||themeDefaults(theme)[key]}
export const lineStyleCode=(style,{crosshair=false}={})=>style==='solid'?LW_STYLE.solid:style==='dotted'?LW_STYLE.dotted:crosshair?LW_STYLE.large:LW_STYLE.dashed;
// Chart-wide options (layout, grid, crosshair, price / time scale). `opts.extraZoomOut` / placement handled here too.
export function chartOptionsFromSettings(input,theme='dark'){
 const cs=normalizeChartSettings(input),cv=cs.canvas,sc=cs.scales,t=themeDefaults(theme);
 const bg1=cv.bg1||t.bg1,bg2=cv.bg2||(cv.bgType==='gradient'?shade(bg1,theme==='light'?-0.06:0.08):bg1);
 const left=sc.placement==='left';
 const scale={visible:true,borderColor:cv.scaleLine||t.scaleLine,mode:LW_SCALE_MODE[sc.scaleMode]??0,alignLabels:sc.noOverlap,
  scaleMargins:{top:cv.marginTop/100,bottom:cv.marginBottom/100},textColor:cv.scaleText||t.scaleText};
 return {
  layout:{background:cv.bgType==='gradient'?{type:'gradient',topColor:bg1,bottomColor:bg2}:{type:'solid',color:bg1},textColor:cv.scaleText||t.scaleText,fontSize:cv.scaleFont},
  grid:{vertLines:{visible:cv.vGrid,color:cv.vGridColor||t.vGridColor},horzLines:{visible:cv.hGrid,color:cv.hGridColor||t.hGridColor}},
  crosshair:{mode:{normal:0,magnet:1,magnetOhlc:2}[cv.crosshairMode]??1,
   vertLine:{visible:cv.crosshair,color:cv.crosshairColor||t.crosshairColor,style:lineStyleCode(cv.crosshairStyle,{crosshair:true}),labelBackgroundColor:t.label},
   horzLine:{visible:cv.crosshair,color:cv.crosshairColor||t.crosshairColor,style:lineStyleCode(cv.crosshairStyle,{crosshair:true}),labelBackgroundColor:t.label}},
  rightPriceScale:{...scale,visible:!left},
  leftPriceScale:{...scale,visible:left},
  timeScale:{borderColor:cv.scaleLine||t.scaleLine,barSpacing:sc.barSpacing,rightOffset:cv.marginRight,minBarSpacing:sc.extraZoomOut?0.05:0.5}
 };
}
// Candle-family series colours (body / borders / wick); a disabled part becomes transparent.
const CLEAR='rgba(0,0,0,0)';
export function candleOptionsFromSettings(input){
 const s=normalizeChartSettings(input).symbol;
 return {upColor:s.body?s.bodyUp:CLEAR,downColor:s.body?s.bodyDown:CLEAR,borderVisible:s.borders,borderUpColor:s.borderUp,borderDownColor:s.borderDown,
  wickVisible:s.wick,wickUpColor:s.wickUp,wickDownColor:s.wickDown};
}
function shade(hex,amount){
 const m=/^#([0-9a-f]{6})$/i.exec(hex||'');if(!m)return hex;const n=parseInt(m[1],16);
 const ch=v=>Math.max(0,Math.min(255,Math.round(amount<0?v*(1+amount):v+(255-v)*amount)));
 return '#'+[n>>16,(n>>8)&255,n&255].map(v=>ch(v).toString(16).padStart(2,'0')).join('');
}
// Price precision override (null = instrument default). Hook for formatSymbolPrice(price,symbol,overridePrecision).
export function precisionDecimals(input){const p=normalizeChartSettings(input).symbol.precision;return p==='default'?null:Number(p)}
export function priceFormatFor(decimals){return {type:'price',precision:decimals,minMove:Number((10**-decimals).toFixed(decimals))}}
export function formatFixed(value,decimals){const n=Number(value);if(!Number.isFinite(n))return '–';return n.toLocaleString('en-US',{minimumFractionDigits:decimals,maximumFractionDigits:decimals})}

// ---------------------------------------------------------------- time zone formatting
const MON_ID=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const DAY_ID=['Min','Sen','Sel','Rab','Kam','Jum','Sab'];
const fmtCache=new Map();
export function resolveTimezone(tz){
 if(!tz||tz==='browser'){try{return Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'}catch{return 'UTC'}}
 return tz;
}
// Wall-clock parts of a UTC second in a time zone.
export function zonedParts(sec,tz){
 const zone=resolveTimezone(tz);let f=fmtCache.get(zone);
 if(!f){try{f=new Intl.DateTimeFormat('en-US',{timeZone:zone,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',weekday:'short'})}catch{f=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',weekday:'short'})}fmtCache.set(zone,f)}
 const o={};for(const p of f.formatToParts(new Date(sec*1000)))o[p.type]=p.value;
 const wd=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(o.weekday);
 return {y:+o.year,m:+o.month,d:+o.day,h:+o.hour%24,mi:+o.minute,s:+o.second,wd};
}
// Offset of a zone at an instant, minutes (UTC+8 → 480).
export function tzOffsetMinutes(sec,tz){const p=zonedParts(sec,tz);return Math.round((Date.UTC(p.y,p.m-1,p.d,p.h,p.mi,p.s)/1000-sec)/60)}
// <input type=datetime-local> value for a UTC second shown in the chart time zone, and the reverse.
// Used by the Bar Replay date picker and the Fib "Koordinat" tab so they agree with the axis labels.
export function zonedInputValue(sec,tz,{seconds=false}={}){if(!Number.isFinite(sec))return '';const p=zonedParts(sec,tz),z=x=>String(x).padStart(2,'0');return p.y+'-'+z(p.m)+'-'+z(p.d)+'T'+z(p.h)+':'+z(p.mi)+(seconds?':'+z(p.s):'')}
export function parseZonedInput(str,tz){
 const m=String(str||'').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);if(!m)return NaN;
 const wall=Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5],+(m[6]||0))/1000;if(!Number.isFinite(wall))return NaN;
 let t=wall-tzOffsetMinutes(wall,tz)*60;t=wall-tzOffsetMinutes(t,tz)*60;return t; // second pass settles DST edges
}
export function offsetLabel(sec,tz){const m=tzOffsetMinutes(sec,tz);if(!m)return 'UTC';const a=Math.abs(m);return 'UTC'+(m<0?'−':'+')+Math.floor(a/60)+(a%60?':'+String(a%60).padStart(2,'0'):'')}
const two=n=>String(n).padStart(2,'0');
export function formatDatePart(p,format){
 const yy=two(p.y%100);
 switch(format){
  case 'dd MMM yyyy':return two(p.d)+' '+MON_ID[p.m-1]+' '+p.y;
  case 'yyyy-MM-dd':return p.y+'-'+two(p.m)+'-'+two(p.d);
  case 'dd/MM/yyyy':return two(p.d)+'/'+two(p.m)+'/'+p.y;
  case 'MM/dd/yyyy':return two(p.m)+'/'+two(p.d)+'/'+p.y;
  case 'dd.MM.yyyy':return two(p.d)+'.'+two(p.m)+'.'+p.y;
  default:return two(p.d)+' '+MON_ID[p.m-1]+" '"+yy;
 }
}
export function formatClock(p,timeFormat='24',seconds=false){
 const tail=':'+two(p.mi)+(seconds?':'+two(p.s):'');
 if(timeFormat==='12'){const h=p.h%12||12;return h+tail+' '+(p.h<12?'AM':'PM')}
 return two(p.h)+tail;
}
// Crosshair / tooltip label: "Sen 07 Des '26 10:15".
export function formatCrosshair(sec,input,{seconds=false,dateOnly=false}={}){
 if(typeof sec!=='number'||!Number.isFinite(sec))return '—';
 const sc=normalizeChartSettings(input).scales,p=zonedParts(sec,normalizeChartSettings(input).symbol.timezone);
 return (sc.dayOfWeek?DAY_ID[p.wd]+' ':'')+formatDatePart(p,sc.dateFormat)+(dateOnly?'':' '+formatClock(p,sc.timeFormat,seconds));
}
// Time-axis tick label; LWC tick types: 0 Year, 1 Month, 2 DayOfMonth, 3 Time, 4 TimeWithSeconds.
export function formatTickMark(sec,type,input){
 if(typeof sec!=='number'||!Number.isFinite(sec))return '';
 const cs=normalizeChartSettings(input),sc=cs.scales,p=zonedParts(sec,cs.symbol.timezone);
 if(type===0)return String(p.y);
 if(type===1)return MON_ID[p.m-1];
 if(type===2)return (sc.dayOfWeek?DAY_ID[p.wd]+' ':'')+p.d;
 return formatClock(p,sc.timeFormat,type===4);
}
// Countdown to bar close: "42", "04:59", "01:02:03", "2h 03j" style kept simple: d / hh:mm:ss.
export function formatCountdown(sec){
 if(!Number.isFinite(sec)||sec<0)return '';
 const s=Math.floor(sec),d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60),r=s%60;
 if(d>0)return d+'h '+two(h)+':'+two(m);
 if(h>0)return two(h)+':'+two(m)+':'+two(r);
 return two(m)+':'+two(r);
}
// Seconds until the forming bar closes. Months use calendar months (UTC), everything else fixed periods.
export function barCloseRemaining(barTime,periodSec,nowSec,{month=0}={}){
 if(!Number.isFinite(barTime)||!Number.isFinite(nowSec))return null;
 let end;
 if(month>0){const d=new Date(barTime*1000);end=Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+month,1)/1000}
 else{if(!(periodSec>0))return null;end=barTime+periodSec}
 const left=end-nowSec;return left>=0&&left<=Math.max(periodSec||0,month*31*86400)+5?left:null;
}
// Local calendar day key in a zone.
export const dayKey=(sec,tz)=>{const p=zonedParts(sec,tz);return p.y*10000+p.m*100+p.d};
// Session breaks: times of the first bar of each new local day (intraday intervals only).
export function sessionBreakTimes(candles,tz,periodSec,{from=0,to=Infinity}={}){
 if(!Array.isArray(candles)||!candles.length||!(periodSec>0)||periodSec>=86400)return [];
 const out=[];let prev=null;const a=Math.max(0,Math.floor(from)-1),b=Math.min(candles.length-1,Number.isFinite(to)?Math.ceil(to)+1:candles.length-1);
 for(let i=a;i<=b;i++){const k=dayKey(candles[i].time,tz);if(prev!==null&&k!==prev)out.push({index:i,time:candles[i].time});prev=k}
 return out;
}
// Previous day's close for the symbol line "Penutupan hari sebelumnya" and the status-line daily change.
export function previousDayClose(candles,tz,periodSec){
 if(!Array.isArray(candles)||candles.length<2)return null;
 if(periodSec>=86400)return candles.at(-2).close;
 const today=dayKey(candles.at(-1).time,tz);
 for(let i=candles.length-2;i>=0;i--)if(dayKey(candles[i].time,tz)!==today)return candles[i].close;
 return null;
}
export function dayChangePercent(candles,tz,periodSec){const prev=previousDayClose(candles,tz,periodSec),last=candles?.at?.(-1)?.close;return Number.isFinite(prev)&&prev>0&&Number.isFinite(last)?(last/prev-1)*100:null}

// ---------------------------------------------------------------- regular trading sessions (indices)
// Crypto (24/7) and forex / metals (24/5) have no regular / extended split. Cash-index sessions are approximate
// exchange hours; Biquote CFD index feeds trade almost 24 h, so outside these hours the bars are "electronic".
export const SESSIONS=[
 {re:/^(US30|US500|US100|NAS100|SPX500|SPX|DJI|NDX|USTEC|US2000)/,tz:'America/New_York',open:[9,30],close:[16,0],label:'NYSE 09:30–16:00 New York'},
 {re:/^(DE40|GER40|DE30|GER30|DAX)/,tz:'Europe/Berlin',open:[9,0],close:[17,30],label:'Xetra 09:00–17:30 Frankfurt'},
 {re:/^(UK100|FTSE)/,tz:'Europe/London',open:[8,0],close:[16,30],label:'LSE 08:00–16:30 London'},
 {re:/^(FR40|FRA40|CAC)/,tz:'Europe/Paris',open:[9,0],close:[17,30],label:'Euronext 09:00–17:30 Paris'},
 {re:/^(JP225|JPN225|NIKKEI)/,tz:'Asia/Tokyo',open:[9,0],close:[15,0],label:'TSE 09:00–15:00 Tokyo'},
 {re:/^(HK50|HSI)/,tz:'Asia/Hong_Kong',open:[9,30],close:[16,0],label:'HKEX 09:30–16:00 Hong Kong'},
 {re:/^(AUS200|AU200)/,tz:'Australia/Sydney',open:[10,0],close:[16,0],label:'ASX 10:00–16:00 Sydney'}
];
export function sessionFor(symbolId){
 const bare=String(symbolId||'').split(':').pop().toUpperCase();
 if(/^BINANCE:/.test(symbolId||''))return null;
 return SESSIONS.find(s=>s.re.test(bare))||null;
}
export function inRegularSession(sec,session){
 if(!session)return true;const p=zonedParts(sec,session.tz);if(p.wd===0||p.wd===6)return false;
 const m=p.h*60+p.mi,o=session.open[0]*60+session.open[1],c=session.close[0]*60+session.close[1];
 return m>=o&&m<c;
}
// Runs of bars outside the regular session (for the electronic-hours background), as index ranges.
export function extendedRuns(candles,session,{from=0,to=Infinity}={}){
 if(!session||!Array.isArray(candles)||!candles.length)return [];
 const a=Math.max(0,Math.floor(from)-1),b=Math.min(candles.length-1,Number.isFinite(to)?Math.ceil(to)+1:candles.length-1),out=[];let start=null;
 for(let i=a;i<=b;i++){const ext=!inRegularSession(candles[i].time,session);if(ext&&start===null)start=i;if(!ext&&start!==null){out.push([start,i-1]);start=null}}
 if(start!==null)out.push([start,b]);return out;
}

// ---------------------------------------------------------------- trading display (shared with replay trading)
export function tradingDisplayPrefs(input){return {...normalizeChartSettings(input).trading}}
// P&L text for a position line: money "+$12.30", ticks "+125 tick" (price diff / tick size), percent "+1.25%".
export function pnlText({side,entry,qty},mark,mode='money',{tickSize=0.01,decimals=2}={}){
 if(!Number.isFinite(mark)||!Number.isFinite(entry))return '';
 const dir=side==='sell'?-1:1,diff=(mark-entry)*dir;
 if(mode==='ticks'){const t=Math.round(diff/(tickSize>0?tickSize:10**-decimals));return (t>=0?'+':'')+t+' tick'}
 if(mode==='percent'){const p=entry?diff/entry*100:0;return (p>=0?'+':'')+p.toFixed(2)+'%'}
 const v=diff*(Number(qty)||0),a=Math.abs(v)<0.005?0:v;return (a<0?'-$':'+$')+Math.abs(a).toFixed(2);
}
export function tickSizeFor(decimals){return Number.isFinite(decimals)&&decimals>=0?10**-decimals:0.01}

// ---------------------------------------------------------------- latest news for the chart symbol
const COIN_WORDS={BTC:['bitcoin','btc'],ETH:['ethereum','ether','eth'],SOL:['solana','sol'],BNB:['bnb'],XRP:['xrp','ripple'],DOGE:['dogecoin','doge'],ADA:['cardano','ada'],TON:['toncoin','ton'],TRX:['tron','trx'],AVAX:['avalanche','avax'],LINK:['chainlink'],DOT:['polkadot'],LTC:['litecoin','ltc'],SHIB:['shiba inu','shib'],PEPE:['pepe']};
const CUR_WORDS={USD:['usd','dollar','fed','fomc','powell','nonfarm','payrolls','us cpi','treasury yields'],EUR:['eur','euro','ecb','lagarde','eurozone'],
 GBP:['gbp','pound','sterling','boe','bank of england'],JPY:['jpy','yen','boj','bank of japan'],AUD:['aud','aussie','rba'],NZD:['nzd','kiwi','rbnz'],
 CAD:['cad','loonie','bank of canada'],CHF:['chf','swiss franc','snb'],CNY:['yuan','pboc','cny'],IDR:['rupiah','bank indonesia','idr']};
const METAL_WORDS={XAU:['gold','xau','emas'],XAG:['silver','xag','perak'],XPT:['platinum'],XPD:['palladium']};
const INDEX_WORDS=[[/^(US500|SPX)/,['s&p 500','s&p','wall street']],[/^(US30|DJI)/,['dow jones','dow','wall street']],[/^(NAS100|US100|NDX|USTEC)/,['nasdaq','wall street']],
 [/^(DE40|GER40|DAX)/,['dax']],[/^(UK100|FTSE)/,['ftse']],[/^(JP225|JPN225)/,['nikkei']],[/^(HK50|HSI)/,['hang seng']],[/^(AUS200)/,['asx']],[/^(FR40|CAC)/,['cac 40']]];
// Keywords for a chart symbol. Crypto: the coin only (USD is far too broad); forex: both currencies; metals: the metal.
export function newsKeywordsFor(symbolId){
 const id=String(symbolId||''),bare=id.split(':').pop().toUpperCase().replace(/^FRX/,'').replace(/[^A-Z0-9]/g,'');
 for(const [re,words] of INDEX_WORDS)if(re.test(bare))return words;
 const metal=Object.keys(METAL_WORDS).find(m=>bare.startsWith(m));if(metal)return METAL_WORDS[metal];
 if(/^BINANCE:/.test(id)||/(USDT|USDC|FDUSD)$/.test(bare)){const base=bare.replace(/(USDT|USDC|FDUSD|BUSD|BTC|ETH)$/,'');return COIN_WORDS[base]||(base?[base.toLowerCase()]:[])}
 if(bare.length===6&&CUR_WORDS[bare.slice(0,3)]&&CUR_WORDS[bare.slice(3)])return [...CUR_WORDS[bare.slice(0,3)],...CUR_WORDS[bare.slice(3)]];
 return [];
}
export function newsMatches(item,keywords){
 if(!item||!keywords?.length)return false;const text=' '+String((item.title||'')+' '+(item.summary||'')).toLowerCase().replace(/[^a-z0-9&$ ]+/g,' ')+' ';
 return keywords.some(w=>text.includes(' '+w+' '));
}
// Headlines placed on bars: each item → the last bar with time ≤ published (only inside the loaded range).
export function newsOnBars(items,candles,periodSec){
 if(!Array.isArray(items)||!Array.isArray(candles)||!candles.length)return [];
 const first=candles[0].time,last=candles.at(-1).time+(periodSec||0),map=new Map();
 for(const it of items){const t=Number(it.published);if(!Number.isFinite(t)||t<first||t>=last)continue;
  let lo=0,hi=candles.length-1;while(lo<hi){const m=(lo+hi+1)>>1;if(candles[m].time<=t)lo=m;else hi=m-1}
  const k=candles[lo].time;if(!map.has(k))map.set(k,[]);map.get(k).push(it)}
 return [...map.entries()].sort((a,b)=>a[0]-b[0]).map(([time,list])=>({time,items:list}));
}
