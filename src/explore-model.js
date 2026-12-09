// Jelajahi (Explore) model: tabs, section order, curated instrument lists and formatting.
// Pure functions only (tested in tests/explore-model.test.mjs). No prices live here: every
// number on screen comes from a provider response; a section without a connected source is
// rendered as "Belum tersedia" instead of placeholder values.
// Harga di kartu/daftar Jelajahi memakai presisi global per instrumen (src/price-format.js)
// bila simbolnya dikenal; kalau tidak dikenal, kembali ke aturan berbasis magnitudo lama.
import {pricePrecision,instrumentClass} from './price-format.js';
export const UNAVAILABLE='Belum tersedia — sumber data belum terhubung';

export const EXPLORE_TABS=Object.freeze([
 {id:'overview',label:'Ikhtisar'},
 {id:'stocks',label:'Saham'},
 {id:'crypto',label:'Crypto'},
 {id:'futures',label:'Kontrak Berjangka'},
 {id:'forex',label:'Forex'},
 {id:'bonds',label:'Obligasi'},
 {id:'etf',label:'ETF'},
 {id:'economy',label:'Ekonomi'}
]);

// Instrument lists. Labels are display names only; price/change/sparkline always come from the board feed.
const I=(id,name,unit)=>Object.freeze({id,name,unit});
export const SETS=Object.freeze({
 indices:[I('BIQUOTE:US500','S&P 500','poin'),I('BIQUOTE:USTEC','Nasdaq 100','poin'),I('BIQUOTE:US30','Dow Jones 30','poin'),I('BIQUOTE:DXY','Indeks Dolar AS','poin'),I('BIQUOTE:DE30','Jerman 30','poin'),I('BIQUOTE:UK100','Inggris 100','poin'),I('BIQUOTE:FR40','Prancis 40','poin'),I('BIQUOTE:STOXX50','Euro Stoxx 50','poin'),I('BIQUOTE:JP225','Jepang 225','poin'),I('BIQUOTE:HK50','Hong Kong 50','poin'),I('BIQUOTE:AUS200','Australia 200','poin')],
 usIndices:[I('BIQUOTE:US500','S&P 500','poin'),I('BIQUOTE:USTEC','Nasdaq 100','poin'),I('BIQUOTE:US30','Dow Jones 30','poin')],
 stocksUS:['AAPL','MSFT','NVDA','AMZN','GOOGL','META','TSLA','AVGO','TSM','ORCL','AMD','NFLX','PLTR','JPM','BAC','GS','V','WMT','COST','LLY','JNJ','PFE','XOM','INTC','MU','QCOM','ADBE','CRM','CSCO','IBM','UBER','SHOP','COIN','HOOD','MSTR','BABA','PDD','NKE','MCD','DELL'].map(s=>I('BIQUOTE:'+s+'USDT',s,'USDT')),
 stocksPopular:['AAPL','MSFT','NVDA','AMZN','GOOGL','META','TSLA'].map(s=>I('BIQUOTE:'+s+'USDT',s,'USDT')),
 cryptoMajors:[I('BINANCE:BTCUSDT','Bitcoin','USDT'),I('BINANCE:ETHUSDT','Ethereum','USDT'),I('BINANCE:SOLUSDT','Solana','USDT'),I('BINANCE:BNBUSDT','BNB','USDT'),I('BINANCE:XRPUSDT','XRP','USDT'),I('BINANCE:DOGEUSDT','Dogecoin','USDT')],
 energy:[I('BIQUOTE:CLUSDT','Minyak WTI','USDT/bbl'),I('BIQUOTE:BZUSDT','Minyak Brent','USDT/bbl'),I('BIQUOTE:NATGASUSDT','Gas Alam','USDT/MMBtu')],
 metals:[I('BIQUOTE:XAUUSDT','Emas','USDT/oz'),I('BIQUOTE:XAGUSDT','Perak','USDT/oz'),I('BIQUOTE:XPTUSDT','Platinum','USDT/oz'),I('BIQUOTE:XPDUSDT','Paladium','USDT/oz'),I('BIQUOTE:COPPERUSDT','Tembaga','USDT')],
 forexMajors:[I('BIQUOTE:EURUSD','EUR/USD','USD'),I('BIQUOTE:GBPUSD','GBP/USD','USD'),I('BIQUOTE:USDJPY','USD/JPY','JPY'),I('BIQUOTE:AUDUSD','AUD/USD','USD'),I('BIQUOTE:USDCHF','USD/CHF','CHF'),I('BIQUOTE:USDCAD','USD/CAD','CAD')],
 forexOther:[I('BIQUOTE:USDIDR','USD/IDR','IDR'),I('BIQUOTE:NZDUSD','NZD/USD','USD'),I('BIQUOTE:EURJPY','EUR/JPY','JPY'),I('BIQUOTE:GBPJPY','GBP/JPY','JPY'),I('BIQUOTE:EURGBP','EUR/GBP','GBP'),I('BIQUOTE:USDSGD','USD/SGD','SGD'),I('BIQUOTE:USDCNH','USD/CNH','CNH')],
 etfMain:[I('BIQUOTE:SPYUSDT','SPDR S&P 500','USDT'),I('BIQUOTE:QQQUSDT','Invesco QQQ','USDT'),I('BIQUOTE:IWMUSDT','iShares Russell 2000','USDT'),I('BIQUOTE:SMHUSDT','VanEck Semikonduktor','USDT'),I('BIQUOTE:GDXUSDT','VanEck Gold Miners','USDT'),I('BIQUOTE:IBITUSDT','iShares Bitcoin Trust','USDT')],
 etfOther:[I('BIQUOTE:EWJUSDT','iShares MSCI Jepang','USDT'),I('BIQUOTE:EWYUSDT','iShares MSCI Korea Selatan','USDT'),I('BIQUOTE:EWTUSDT','iShares MSCI Taiwan','USDT'),I('BIQUOTE:EWZUSDT','iShares MSCI Brasil','USDT'),I('BIQUOTE:XLEUSDT','Energy Select SPDR','USDT'),I('BIQUOTE:SOXXUSDT','iShares Semikonduktor','USDT'),I('BIQUOTE:IGVUSDT','iShares Software','USDT'),I('BIQUOTE:XBIUSDT','SPDR S&P Biotech','USDT')]
});

// Section kinds: cards (scrollable 2-row cards), movers (Pelaba/Perugi + cards), rows (list),
// news, ideas, broker, calendar, unavailable. `source` names the feed that must answer.
const S=(id,kind,title,extra={})=>Object.freeze({id,kind,title,...extra});
export const SECTIONS=Object.freeze({
 indexCards:S('indexCards','cards','',{source:'board',set:'indices'}),
 news:S('news','news','Aliran Berita',{source:'news',limit:3,more:'news'}),
 stockMovers:S('stockMovers','movers','Saham',{source:'board',set:'stocksUS',market:true,limit:6}),
 ideas:S('ideas','ideas','Ide-Ide',{source:null}),
 cryptoMovers:S('cryptoMovers','movers','Crypto',{source:'hotlists',limit:6}),
 brokers:S('brokers','broker','Broker',{source:'ctrader'}),
 energy:S('energy','rows','Kontrak berjangka Energi',{source:'board',set:'energy'}),
 metals:S('metals','rows','Kontrak berjangka Logam',{source:'board',set:'metals'}),
 calendar:S('calendar','calendar','Kalender Ekonomi',{source:'calendar',limit:3,more:'calendar'}),
 usIndexCards:S('usIndexCards','cards','Indeks',{source:'board',set:'usIndices',market:true}),
 stockMoversFull:S('stockMoversFull','movers','Pelaba & perugi',{source:'board',set:'stocksUS',market:true,limit:10}),
 stocksPopular:S('stocksPopular','rows','Saham populer',{source:'board',set:'stocksPopular',market:true}),
 cryptoCards:S('cryptoCards','cards','Crypto utama',{source:'board',set:'cryptoMajors'}),
 cryptoMoversFull:S('cryptoMoversFull','movers','Pelaba & perugi',{source:'hotlists',limit:10}),
 cryptoActive:S('cryptoActive','rows','Paling aktif (volume 24 jam)',{source:'hotlists',list:'active',limit:10}),
 forexCards:S('forexCards','cards','Mata uang utama',{source:'board',set:'forexMajors'}),
 forexRows:S('forexRows','rows','Pasangan lain',{source:'board',set:'forexOther'}),
 bonds:S('bonds','unavailable','Obligasi & imbal hasil',{source:null}),
 etfCards:S('etfCards','cards','ETF utama',{source:'board',set:'etfMain'}),
 etfRows:S('etfRows','rows','ETF negara & sektor',{source:'board',set:'etfOther'}),
 calendarFull:S('calendarFull','calendar','Kalender Ekonomi minggu ini',{source:'calendar',limit:80}),
 indicators:S('indicators','unavailable','Indikator ekonomi negara',{source:null})
});
export const TAB_SECTIONS=Object.freeze({
 overview:['indexCards','news','stockMovers','ideas','cryptoMovers','brokers','energy','metals','calendar'],
 stocks:['usIndexCards','stockMoversFull','stocksPopular'],
 crypto:['cryptoCards','cryptoMoversFull','cryptoActive'],
 futures:['energy','metals'],
 forex:['forexCards','forexRows'],
 bonds:['bonds'],
 etf:['etfCards','etfRows'],
 economy:['calendarFull','indicators']
});
export const STOCK_MARKETS=Object.freeze([{id:'us',label:'Amerika Serikat',available:true,note:'Token saham AS (USDT) · Biquote'},{id:'id',label:'Indonesia',available:false,note:UNAVAILABLE}]);
export function sectionsFor(tab){return (TAB_SECTIONS[tab]||TAB_SECTIONS.overview).map(id=>SECTIONS[id])}
export function setItems(name){return SETS[name]||[]}
export function itemMeta(id){for(const list of Object.values(SETS)){const hit=list.find(x=>x.id===id);if(hit)return hit}return null}

// ---------- formatting (Indonesian locale, like "5.410,6890" / "-0,05%") ----------
const fmt=(n,d)=>Number(n).toLocaleString('id-ID',{minimumFractionDigits:d,maximumFractionDigits:d});
export function isForexId(id){const s=String(id).split(':').at(-1)||'';return /^[A-Z]{6}$/.test(s)&&!/USDT$/.test(s)&&/^(EUR|GBP|USD|AUD|NZD|CAD|CHF|JPY|SGD|CNH|IDR)/.test(s)&&/(EUR|GBP|USD|AUD|NZD|CAD|CHF|JPY|SGD|CNH|IDR)$/.test(s)}
export function priceDecimals(n,id=''){
 const v=Math.abs(Number(n));if(!Number.isFinite(v))return 2;
 // Forex tetap pakai aturan lama (JPY/CNH 3, IDR 0, lainnya 5) — presisi global sama untuk
 // pasangan ini kecuali IDR/CNH yang punya konvensi tampilan sendiri di Jelajahi.
 if(isForexId(id)){const s=String(id).slice(-3);return s==='JPY'||s==='CNH'?3:s==='IDR'?0:5}
 // Presisi global per instrumen (XAU 2, indeks 2, crypto sesuai tick/magnitudo).
 if(typeof id==='string'&&id.includes(':')&&instrumentClass(id)!=='other')return pricePrecision(id,{price:n});
 if(v>=1000)return 2;if(v>=10)return 2;if(v>=1)return 4;if(v>=0.01)return 5;if(v>=0.0001)return 6;return 8;
}
export function formatPrice(n,id='',decimals){return n!==null&&n!==undefined&&n!==''&&Number.isFinite(Number(n))?fmt(n,Number.isInteger(decimals)?decimals:priceDecimals(n,id)):'–'}
export function formatChange(pct){if(pct===null||pct===undefined||!Number.isFinite(Number(pct)))return '–';const v=Number(pct),r=Math.round(v*100)/100;return (r>0?'+':r<0?'-':'')+fmt(Math.abs(r),2)+'%'}
export function changeClass(pct){const v=Number(pct);return !Number.isFinite(v)||pct===null?'flat':v>0?'up':v<0?'down':'flat'}
// Relative publish time in Indonesian ("baru saja", "5 menit lalu", "2 jam lalu"); null after 24 h.
export function formatRelativeTime(sec,now=Date.now()){
 const diff=Math.floor(now/1000-Number(sec));if(!Number.isFinite(diff))return null;
 if(diff<60)return 'baru saja';if(diff<3600)return Math.floor(diff/60)+' menit lalu';if(diff<86400)return Math.floor(diff/3600)+' jam lalu';return null;
}
// News meta line: "5 menit lalu · 16.00 · FXStreet · Forex" within 24 h, else "16.00 · 5 Des · FXStreet · Forex"
// (time in the device timezone unless one is given).
export function formatNewsMeta(sec,source,{timeZone,now=Date.now(),category=''}={}){
 const d=new Date(sec*1000),o=timeZone?{timeZone}:{};
 const time=d.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit',hour12:false,...o});
 const date=d.toLocaleDateString('id-ID',{day:'numeric',month:'short',...o}).replace(/\.$/,'');
 const rel=formatRelativeTime(sec,now);
 return (rel?rel+' · '+time:time+' · '+date)+(source?' · '+source:'')+(category?' · '+category:'');
}
export function formatCalendarWhen(sec,{timeZone}={}){
 const d=new Date(sec*1000),o=timeZone?{timeZone}:{};
 return {date:d.toLocaleDateString('id-ID',{day:'numeric',month:'short',...o}).replace(/\.$/,''),time:d.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit',hour12:false,...o})};
}

// Group calendar events by local day (device timezone unless one is given) for the desktop calendar panel.
export const IMPACT_SHORT=Object.freeze({High:'T',Medium:'S',Low:'R',Holiday:'L'});
export const IMPACT_LABEL=Object.freeze({High:'Tinggi',Medium:'Sedang',Low:'Rendah',Holiday:'Libur'});
export function calendarDays(items,{timeZone}={}){
 const o=timeZone?{timeZone}:{},days=[];
 for(const e of Array.isArray(items)?items:[]){
  if(!Number.isFinite(Number(e?.time)))continue;
  const d=new Date(e.time*1000),label=d.toLocaleDateString('id-ID',{weekday:'short',day:'numeric',month:'short',...o}).replace(/\.$/,'');
  const last=days.at(-1);if(last&&last.label===label)last.events.push(e);else days.push({label,events:[e]});
 }
 return days;
}

// ---------- ranking ----------
export function rankMovers(items,kind='gainers',limit=6){
 const valid=(Array.isArray(items)?items:[]).filter(x=>x&&Number.isFinite(Number(x.change))&&x.change!==null&&Number(x.price??x.last)>0);
 const list=kind==='losers'?valid.filter(x=>x.change<0).sort((a,b)=>a.change-b.change):valid.filter(x=>x.change>0).sort((a,b)=>b.change-a.change);
 return list.slice(0,limit);
}
export function orderBySet(items,set){const map=new Map((items||[]).map(x=>[x.id,x]));return setItems(set).map(m=>map.has(m.id)?{...m,...map.get(m.id),name:m.name,unit:m.unit}:null).filter(Boolean)}

// ---------- sparkline geometry ----------
export function sparkGeometry(points,w=100,h=36,pad=3){
 const p=(Array.isArray(points)?points:[]).map(Number).filter(v=>Number.isFinite(v)&&v>0);
 if(p.length<2)return null;
 const min=Math.min(...p),max=Math.max(...p),span=max-min||1;
 const xy=p.map((v,i)=>[+(i/(p.length-1)*w).toFixed(2),+(pad+(1-(v-min)/span)*(h-pad*2)).toFixed(2)]);
 const line=xy.map((c,i)=>(i?'L':'M')+c[0]+' '+c[1]).join(' ');
 return {line,area:line+' L'+w+' '+h+' L0 '+h+' Z',end:{x:xy.at(-1)[0],y:xy.at(-1)[1]},trend:p.at(-1)>=p[0]?'up':'down'};
}

// ---------- state of a section given its feed outcome ----------
// outcome: {status:'ok'|'error'|'missing'|'disabled', items:[]}; 404/503 => missing/disabled (not connected).
export function sectionState(section,outcome){
 if(!section.source||section.kind==='unavailable'||section.kind==='ideas')return 'unavailable';
 if(section.source==='ctrader')return 'ok';
 if(!outcome)return 'loading';
 if(outcome.status==='missing'||outcome.status==='disabled')return 'unavailable';
 if(outcome.status==='error')return 'error';
 return (outcome.items||[]).length?'ok':'empty';
}
export function outcomeFromError(e){const s=Number(e?.status);return {status:s===404?'missing':s===503?'disabled':'error',items:[],error:String(e?.message||e||'')}}
export function upcomingEvents(items,{now=Date.now(),limit=3}={}){
 const list=Array.isArray(items)?items:[],t=Math.floor(now/1000)-3600;
 const next=list.filter(x=>x.time>=t&&x.impact!=='Holiday');
 return (next.length?next:list.slice(-limit)).slice(0,limit);
}
export function hueFor(text){let h=0;for(const c of String(text))h=(h*31+c.charCodeAt(0))%360;return h}
