// AI Copilot agent: tool schema, argument validation, confirmation gating and chart context.
// Every tool maps to an EXISTING Tradingwise action supplied by app.js (see `actions` contract below).
// Pure ESM, no DOM, so it is unit-tested with node:test.

import {normalizeTf,BUILTIN_TIMEFRAMES,shortLabel} from './timeframes.js';
// Built-in intervals of the grouped menu; custom ids (e.g. 10m, 6h, 50t, 5r) are accepted too.
export const TIMEFRAMES=BUILTIN_TIMEFRAMES;
import {BUILTIN_INDICATORS} from './indicator-scripts.js';
// Old ids (ema9, ema21, sma20 …) stay valid; every catalog id (supertrend, ichimoku, auto-sr …) is accepted too.
export const AGENT_INDICATORS=Object.freeze({ema9:'EMA 9',ema21:'EMA 21',sma20:'SMA 20',...Object.fromEntries(BUILTIN_INDICATORS.map(d=>[d.id,d.name])),bb:'Bollinger Bands (20,2)',rsi:'RSI 14','smc-entry-pro-v5':'SMC Entry Models PRO v5'});
const fn=(name,description,properties={},required=[])=>({type:'function',function:{name,description,parameters:{type:'object',properties,required,additionalProperties:false}}});
const T={type:['number','string'],description:'Waktu candle: unix detik atau ISO 8601 (UTC). Ambil dari data candle di konteks.'};
const P={type:'number',description:'Harga'};

export const AGENT_TOOLS=Object.freeze([
 fn('get_chart_state','Baca kondisi chart: simbol, timeframe, rentang yang terlihat, indikator aktif, jumlah drawing, dan ringkasan candle terakhir.',{bars:{type:'integer',description:'Jumlah candle terakhir (5-120)',minimum:5,maximum:120}}),
 fn('get_indicator_values','Baca nilai terakhir indikator yang sedang aktif di chart.'),
 fn('get_smc_signals','Baca hasil SMC Entry Models (struktur, pending entry, trade, statistik). Indikator SMC harus aktif.'),
 fn('set_symbol','Ganti simbol chart. Contoh: BTCUSDT, XAUUSD, BINANCE:ETHUSDT.',{symbol:{type:'string'}},['symbol']),
 fn('set_timeframe','Ganti timeframe chart. Format: angka + satuan: t=tick, s=detik, m=menit, h=jam, d=hari, w=minggu, mo=bulan, r=rentang (mis. 15m, 45m, 4h, 1d, 1w, 3mo, 30s, 100t, 10r).',{timeframe:{type:'string',description:'Contoh: '+TIMEFRAMES.join(', ')}},['timeframe']),
 fn('add_indicator','Tambahkan indikator dari katalog (id lama ema9/ema21/sma20 juga diterima).',{indicator:{type:'string',enum:Object.keys(AGENT_INDICATORS)}},['indicator']),
 fn('remove_indicator','Hapus indikator dari chart (semua instance id tersebut).',{indicator:{type:'string',enum:Object.keys(AGENT_INDICATORS)}},['indicator']),
 fn('draw_trendline','Gambar trend line antara dua titik (waktu, harga).',{time1:T,price1:P,time2:T,price2:P,label:{type:'string'}},['time1','price1','time2','price2']),
 fn('draw_horizontal_line','Gambar garis horizontal (support/resistance) di harga tertentu.',{price:P,label:{type:'string'}},['price']),
 fn('draw_fibonacci','Gambar Fibonacci retracement dari titik 1 (awal swing) ke titik 2 (akhir swing).',{time1:T,price1:P,time2:T,price2:P},['time1','price1','time2','price2']),
 fn('list_drawings','Daftar drawing yang ada di chart ini (id, tipe, titik).'),
 fn('select_drawing','Pilih/sorot satu drawing.',{id:{type:'string'}},['id']),
 fn('delete_drawing','Hapus satu drawing. Butuh konfirmasi pengguna.',{id:{type:'string'}},['id']),
 fn('create_price_alert','Buat price alert lokal di simbol aktif. Butuh konfirmasi pengguna.',{price:P,condition:{type:'string',enum:['above','below']}},['price','condition'])
].map(Object.freeze));
export const AGENT_TOOL_NAMES=Object.freeze(AGENT_TOOLS.map(t=>t.function.name));
// Actions that change user data need an explicit confirm click in the chat.
export const CONFIRM_TOOLS=Object.freeze(['delete_drawing','create_price_alert']);
export const READ_TOOLS=Object.freeze(['get_chart_state','get_indicator_values','get_smc_signals','list_drawings']);

export function toSeconds(v){
 if(typeof v==='number'&&Number.isFinite(v))return Math.round(v>1e12?v/1000:v);
 if(typeof v==='string'&&v.trim()){if(/^\d+(\.\d+)?$/.test(v.trim()))return toSeconds(Number(v));const ms=Date.parse(v);if(Number.isFinite(ms))return Math.round(ms/1000)}
 return NaN;
}
const isPrice=v=>typeof v==='number'?Number.isFinite(v)&&v>0:typeof v==='string'&&Number.isFinite(+v)&&+v>0;
// Validates + normalises arguments. Throws a short Indonesian message the model can recover from.
export function validateToolArgs(name,args={},{candles=[]}={}){
 if(!AGENT_TOOL_NAMES.includes(name))throw Error('Tool tidak dikenal: '+name);
 const a=args&&typeof args==='object'?args:{};
 const first=candles[0]?.time,last=candles.at(-1)?.time,step=candles.length>1?(last-first)/(candles.length-1):3600;
 const time=k=>{const t=toSeconds(a[k]);if(!Number.isFinite(t))throw Error(k+' harus waktu valid (unix detik / ISO)');if(candles.length&&(t<first-step*5||t>last+step*300))throw Error(k+' di luar rentang data yang dimuat');return t};
 const price=k=>{if(!isPrice(a[k]))throw Error(k+' harus harga > 0');return +a[k]};
 switch(name){
  case 'get_chart_state':return {bars:Math.max(5,Math.min(120,Number.isInteger(+a.bars)?+a.bars:40))};
  case 'set_symbol':{const s=String(a.symbol||'').trim().toUpperCase();if(!/^[A-Z0-9_.:-]{2,40}$/.test(s))throw Error('symbol tidak valid');return {symbol:s}}
  case 'set_timeframe':{const tf=normalizeTf(String(a.timeframe||''));if(!tf)throw Error('timeframe tidak valid, contoh: '+TIMEFRAMES.join(', '));return {timeframe:tf}}
  case 'add_indicator':case 'remove_indicator':{const id=String(a.indicator||'');if(!(id in AGENT_INDICATORS))throw Error('indikator tidak dikenal');return {indicator:id}}
  case 'draw_trendline':case 'draw_fibonacci':{const o={time1:time('time1'),price1:price('price1'),time2:time('time2'),price2:price('price2')};if(o.time1===o.time2&&o.price1===o.price2)throw Error('dua titik tidak boleh sama');if(name==='draw_trendline'&&a.label)o.label=String(a.label).slice(0,60);return o}
  case 'draw_horizontal_line':{const o={price:price('price')};if(a.label)o.label=String(a.label).slice(0,60);return o}
  case 'select_drawing':case 'delete_drawing':{const id=String(a.id||'');if(!/^[\w-]{1,64}$/.test(id))throw Error('id drawing tidak valid');return {id}}
  case 'create_price_alert':{const c=String(a.condition||'');if(!['above','below'].includes(c))throw Error('condition harus above/below');return {price:price('price'),condition:c}}
  default:return {};
 }
}

export function describeStep(name,args={}){
 const f=v=>Number.isFinite(+v)?String(+(+v).toPrecision(8)):String(v);
 const d=t=>{const s=toSeconds(t);return Number.isFinite(s)?new Date(s*1000).toISOString().slice(0,16).replace('T',' '):String(t)};
 switch(name){
  case 'get_chart_state':return 'Membaca chart';case 'get_indicator_values':return 'Membaca nilai indikator';case 'get_smc_signals':return 'Membaca sinyal SMC';case 'list_drawings':return 'Membaca daftar drawing';
  case 'set_symbol':return 'Ganti simbol → '+args.symbol;case 'set_timeframe':return 'Ganti timeframe → '+shortLabel(args.timeframe);
  case 'add_indicator':return 'Tambah indikator '+(AGENT_INDICATORS[args.indicator]||args.indicator);case 'remove_indicator':return 'Matikan indikator '+(AGENT_INDICATORS[args.indicator]||args.indicator);
  case 'draw_trendline':return `Gambar trend line ${d(args.time1)} @ ${f(args.price1)} → ${d(args.time2)} @ ${f(args.price2)}`;
  case 'draw_fibonacci':return `Gambar Fibonacci ${f(args.price1)} → ${f(args.price2)}`;
  case 'draw_horizontal_line':return 'Gambar garis horizontal @ '+f(args.price);
  case 'select_drawing':return 'Pilih drawing '+args.id;case 'delete_drawing':return 'Hapus drawing '+args.id;
  case 'create_price_alert':return `Buat alert: harga ${args.condition==='above'?'≥':'≤'} ${f(args.price)}`;
  default:return name;
 }
}

/*
 actions contract (implemented in app.js):
  getState() -> {symbol, display, tf, candles, enabled:[], lines:[{name,values:[{time,value}]}], drawings:[...], visible:{from,to}|null}
  resolveSymbol(text) -> Promise<id|null>     setSymbol(id) -> Promise|void      setTimeframe(tf)
  setIndicator(id,on)   addDrawing({type,points:[{time,price}],text}) -> id|null
  listDrawings() -> [{id,type,points}]   selectDrawing(id) -> bool   deleteDrawing(id) -> bool
  smcSignals() -> object|null           createAlert({price,condition}) -> id
*/
export function createAgentDispatcher(actions,{confirm=async()=>false,onStep=()=>{},maxCalls=12}={}){
 let calls=0;
 return async function dispatch(call){
  const name=call?.name;let args;
  const step={id:call?.id||'',name,label:name,status:'running'};
  try{
   if(++calls>maxCalls)throw Error('Batas langkah agent tercapai untuk satu pesan');
   const st=actions.getState();args=validateToolArgs(name,call?.args,{candles:st.candles||[]});
   step.label=describeStep(name,args);step.args=args;await onStep({...step});
   if(CONFIRM_TOOLS.includes(name)){const ok=await confirm({name,args,label:step.label});if(!ok){step.status='declined';onStep({...step});return {ok:false,declined:true,error:'Pengguna menolak aksi ini.'}}}
   const result=await run(name,args,st);step.status='done';step.result=result;onStep({...step});return {ok:true,result};
  }catch(e){step.status='error';step.error=e.message;onStep({...step});return {ok:false,error:e.message}}
 };
 async function run(name,a,st){
  switch(name){
   case 'get_chart_state':return chartStateResult(st,a.bars);
   case 'get_indicator_values':return indicatorSnapshot(st.lines);
   case 'get_smc_signals':{const s=actions.smcSignals();if(!s)throw Error('Indikator SMC belum aktif. Panggil add_indicator dengan smc-entry-pro-v5 dulu.');return s}
   case 'set_symbol':{const id=await actions.resolveSymbol(a.symbol);if(!id)throw Error('Simbol tidak ditemukan: '+a.symbol);await actions.setSymbol(id);return {symbol:id}}
   case 'set_timeframe':{await actions.setTimeframe(a.timeframe);return {timeframe:a.timeframe}}
   case 'add_indicator':actions.setIndicator(a.indicator,true);return {indicator:a.indicator,on:true};
   case 'remove_indicator':actions.setIndicator(a.indicator,false);return {indicator:a.indicator,on:false};
   case 'draw_trendline':{const id=actions.addDrawing({type:'trend',points:[{time:a.time1,price:a.price1},{time:a.time2,price:a.price2}],text:a.label||''});if(!id)throw Error('Drawing gagal dibuat');return {id}}
   case 'draw_fibonacci':{const id=actions.addDrawing({type:'fibo',points:[{time:a.time1,price:a.price1},{time:a.time2,price:a.price2}]});if(!id)throw Error('Drawing gagal dibuat');return {id}}
   case 'draw_horizontal_line':{const t=st.candles?.at(-1)?.time||0;const id=actions.addDrawing({type:'horizontal',points:[{time:t,price:a.price}],text:a.label||''});if(!id)throw Error('Drawing gagal dibuat');return {id}}
   case 'list_drawings':return {items:actions.listDrawings().slice(0,60)};
   case 'select_drawing':if(!actions.selectDrawing(a.id))throw Error('Drawing tidak ditemukan');return {id:a.id};
   case 'delete_drawing':if(!actions.deleteDrawing(a.id))throw Error('Drawing tidak ditemukan');return {id:a.id,deleted:true};
   case 'create_price_alert':return {id:actions.createAlert(a)};
  }
  throw Error('Tool tidak dikenal');
 }
}

const iso=t=>new Date(t*1000).toISOString().slice(0,16).replace('T',' ');
const r=(v)=>Number.isFinite(v)?+v.toPrecision(8):null;
export function indicatorSnapshot(lines=[]){return {items:(lines||[]).filter(l=>l?.values?.length).map(l=>{const v=l.values.at(-1);return {name:l.name,value:r(v.value),time:iso(v.time)}})}}
export function chartStateResult(st,bars=40){
 const cs=(st.candles||[]).slice(-bars);const all=st.candles||[];const lastC=all.at(-1),firstC=all[0];
 return {symbol:st.display||st.symbol,timeframe:st.tf,loadedBars:all.length,
  range:firstC?{from:iso(firstC.time),to:iso(lastC.time)}:null,visible:st.visible||null,
  last:lastC?{time:iso(lastC.time),unix:lastC.time,open:r(lastC.open),high:r(lastC.high),low:r(lastC.low),close:r(lastC.close),volume:r(lastC.volume)}:null,
  highLow:cs.length?{high:r(Math.max(...cs.map(c=>c.high))),low:r(Math.min(...cs.map(c=>c.low))),bars:cs.length}:null,
  indicators:st.enabled||[],drawings:(st.drawings||[]).length,
  candles:cs.map(c=>[c.time,r(c.open),r(c.high),r(c.low),r(c.close),r(c.volume)]),candleFormat:'[unixSeconds,open,high,low,close,volume]'};
}
// Context message sent with each request. Contains market data only: no API keys, no cTrader account ids.
export function buildChartContext(st,{bars=40}={}){
 const s=chartStateResult(st,bars);const ind=indicatorSnapshot(st.lines).items.map(i=>`${i.name}=${i.value}`).join(', ');
 return [`Simbol: ${s.symbol} · Timeframe: ${shortLabel(s.timeframe)} · Candle dimuat: ${s.loadedBars}${s.range?` (${s.range.from} → ${s.range.to} UTC)`:''}`,
  s.last?`Candle terakhir ${s.last.time} UTC: O ${s.last.open} H ${s.last.high} L ${s.last.low} C ${s.last.close} V ${s.last.volume}`:'Belum ada candle.',
  `Indikator aktif: ${(s.indicators||[]).join(', ')||'tidak ada'}${ind?' · nilai terakhir: '+ind:''}`,`Drawing di chart: ${s.drawings}`,
  `${s.candles.length} candle terakhir ${s.candleFormat}: ${JSON.stringify(s.candles)}`].join('\n');
}

export const AGENT_SYSTEM_PROMPT=`Kamu adalah Copilot di aplikasi chart trading Tradingwise. Kamu bisa membaca chart dan mengoperasikannya lewat tool (ganti simbol/timeframe, indikator, menggambar trend line / garis horizontal / Fibonacci, alert).
Aturan:
- Jawab dalam bahasa yang dipakai pengguna (default Bahasa Indonesia), singkat dan jelas.
- Pakai HANYA data dari konteks dan hasil tool. Jangan mengarang harga atau waktu. Untuk menggambar, ambil waktu (unix detik) dan harga dari candle yang benar-benar ada.
- Kalau perlu data lebih, panggil get_chart_state dulu. Setelah set_symbol atau set_timeframe, panggil get_chart_state lagi sebelum menggambar.
- delete_drawing dan create_price_alert butuh konfirmasi pengguna; kalau ditolak, jangan ulangi.
- Ini analisis teknikal edukatif, bukan nasihat keuangan. Jangan menjanjikan profit.`;

export const PINE_SUBSET_DOC=`Engine skrip Tradingwise (mirip Pine v5/v6, dijalankan per seri/vektor):
- indicator("judul", shorttitle="..", overlay=true|false) — overlay=false = panel osilator sendiri di bawah chart
- input(), input.int/float/bool/color/string/source(defval, "judul", minval, maxval, step, options=[...]) → muncul di modal Pengaturan
- seri: open high low close volume hl2 hlc3 ohlc4 time bar_index; operator + - * / %, perbandingan, and/or/not, ternary ?:, history x[n], [a,b]=f(...), :=, blok if/else
- ta.*: sma ema wma hma vwma dema tema rma stdev atr tr rsi macd stoch stochrsi cci wpr mom roc ao uo trix bb kc dc supertrend ichimoku sar dmi vwap obv mfi cmf highest lowest change cum crossover crossunder pivothigh pivotlow zigzag srlevels sdzones autotrend pivotpoints smc; math.*; nz/na; color.new/rgb
- gambar: plot(seri, title, color, linewidth, style=plot.style_line|histogram|columns|circles|stepline|area, offset), hline, fill(plot1, plot2, color), plotshape(kondisi, title, location, style, color, text), plotzigzag/plotlevels/plottrend/plotzones/plotsmc
Tidak didukung: strategy()/strategy.*, for/while/switch, var/varip, fungsi buatan sendiri, request.*, label.new/line.new/box.new/table.new, array/matrix/map, alert.`;
export const PINE_SYSTEM_PROMPT=`Kamu asisten Pine Script v6 di Tradingwise. Jawab dalam bahasa pengguna (default Indonesia).
Saat menulis atau memperbaiki kode, selalu berikan SATU blok \`\`\`pine ... \`\`\` lengkap.
Utamakan kode yang bisa dijalankan parser Tradingwise:
${PINE_SUBSET_DOC}
Kalau permintaan butuh fitur di luar subset, tulis versi Pine v6 penuh untuk dipakai di platform lain dan jelaskan bagian mana yang tidak bisa dijalankan di Tradingwise.`;
