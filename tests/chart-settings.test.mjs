import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CHART_SETTINGS,defaultChartSettings,normalizeChartSettings,migrateLegacySettings,legacyFromChartSettings,applyLegacyKey,
 chartOptionsFromSettings,candleOptionsFromSettings,precisionDecimals,priceFormatFor,formatFixed,formatCrosshair,formatTickMark,offsetLabel,
 tzOffsetMinutes,formatCountdown,barCloseRemaining,sessionBreakTimes,previousDayClose,dayChangePercent,sessionFor,inRegularSession,extendedRuns,
 tradingDisplayPrefs,pnlText,newsKeywordsFor,newsMatches,newsOnBars} from '../src/chart-settings-model.js';
import {normalizeUiPreferences,readUiPreferences,writeUiPreferences,DEFAULT_UI_PREFS} from '../src/ui-preferences.js';
import {styledChartMarkers} from '../src/paper-trading.js';
import {setCurrentChartSettings,getPricePrecisionOverride,getTradingDisplayPrefs,getChartTimezone} from '../src/chart-settings-store.js';

const mem=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
const hour=3600,day=86400;
const bars=(start,n,step,base=100)=>Array.from({length:n},(_,i)=>({time:start+i*step,open:base+i,high:base+i+2,low:base+i-2,close:base+i+1,volume:10}));

test('defaults: 7 categories, normalize is idempotent and fixes junk',()=>{
 const d=defaultChartSettings();
 assert.deepEqual(Object.keys(d).filter(k=>k!=='version'),['symbol','statusLine','scales','canvas','trading','alerts','events']);
 assert.deepEqual(normalizeChartSettings(d),d);
 const bad=normalizeChartSettings({symbol:{precision:'9',bodyUp:'red',timezone:'Mars/Base'},canvas:{marginTop:500,watermark:'x',bg1:'#ABCDEF'},scales:{barSpacing:'wide'}});
 assert.equal(bad.symbol.precision,'default');assert.equal(bad.symbol.bodyUp,DEFAULT_CHART_SETTINGS.symbol.bodyUp);assert.equal(bad.symbol.timezone,'browser');
 assert.equal(bad.canvas.marginTop,40);assert.equal(bad.canvas.watermark,'hidden');assert.equal(bad.canvas.bg1,'#abcdef');assert.equal(bad.scales.barSpacing,8);
 assert.equal(bad.canvas.vGridColor,null,'theme colours default to null (follow theme)');
});

test('migration: every old Chart Settings value survives',()=>{
 const legacy={grid:false,crosshair:false,lastPrice:false,legend:false,watermark:true,barSpacing:14,rightOffset:20,priceScale:'logarithmic',upColor:'#00FF00',downColor:'#ff0000'};
 const cs=migrateLegacySettings(legacy,{showEconBadges:false,showFavoritesBar:true});
 assert.equal(cs.canvas.vGrid,false);assert.equal(cs.canvas.hGrid,false);assert.equal(cs.canvas.crosshair,false);assert.equal(cs.scales.symbolLine,false);
 assert.equal(cs.statusLine.show,false);assert.equal(cs.canvas.watermark,'lumavun');assert.equal(cs.scales.barSpacing,14);assert.equal(cs.canvas.marginRight,20);
 assert.equal(cs.scales.scaleMode,'logarithmic');assert.equal(cs.symbol.bodyUp,'#00ff00');assert.equal(cs.symbol.wickDown,'#ff0000');
 assert.equal(cs.events.econ,false);assert.equal(cs.canvas.favoritesBar,true);
 assert.deepEqual(legacyFromChartSettings(cs),{...legacy,upColor:'#00ff00'});
});

test('ui-preferences: old save without chartSettings is migrated, new save round-trips, flat keys stay in sync',()=>{
 const store=mem();store.setItem('tradingwise-ui-v08',JSON.stringify({settings:{grid:false,priceScale:'percentage',upColor:'#123456'},showEconBadges:false,showFavoritesBar:true,favoritesBarVersion:2}));
 const p=readUiPreferences(store);
 assert.equal(p.chartSettings.canvas.vGrid,false);assert.equal(p.chartSettings.scales.scaleMode,'percentage');assert.equal(p.chartSettings.symbol.bodyUp,'#123456');
 assert.equal(p.chartSettings.events.econ,false);assert.equal(p.chartSettings.canvas.favoritesBar,true);
 assert.equal(p.settings.grid,false);assert.equal(p.showEconBadges,false);assert.equal(p.chartSettingsDefault,null);
 p.chartSettings.canvas.bgType='gradient';p.chartSettings.symbol.timezone='Asia/Makassar';p.chartSettings.events.econ=true;
 writeUiPreferences(store,p);const q=readUiPreferences(store);
 assert.equal(q.chartSettings.canvas.bgType,'gradient');assert.equal(q.chartSettings.symbol.timezone,'Asia/Makassar');assert.equal(q.showEconBadges,true,'flat key derived from new structure');
 assert.deepEqual(normalizeUiPreferences().settings,DEFAULT_UI_PREFS.settings,'factory flat settings unchanged');
});

test('reset / save-as-default: user default stored separately and normalized',()=>{
 const store=mem(),p=readUiPreferences(store);
 const mine=normalizeChartSettings({...p.chartSettings,canvas:{...p.chartSettings.canvas,watermark:'ticker'}});
 p.chartSettingsDefault=mine;writeUiPreferences(store,p);
 const q=readUiPreferences(store);assert.equal(q.chartSettingsDefault.canvas.watermark,'ticker');assert.equal(q.chartSettings.canvas.watermark,'hidden');
 // "Atur ulang ke bawaan" = user default when present, else factory.
 const reset=normalizeChartSettings(q.chartSettingsDefault||defaultChartSettings());assert.equal(reset.canvas.watermark,'ticker');
 q.chartSettingsDefault=null;writeUiPreferences(store,q);assert.equal(readUiPreferences(store).chartSettingsDefault,null);
});

test('applyLegacyKey keeps non-flat fields (mobile A/L button)',()=>{
 const cs=normalizeChartSettings({canvas:{vGrid:false,hGrid:true},symbol:{wickUp:'#111111'}});
 const n=applyLegacyKey(cs,'priceScale','logarithmic');
 assert.equal(n.scales.scaleMode,'logarithmic');assert.equal(n.canvas.vGrid,false);assert.equal(n.canvas.hGrid,true);assert.equal(n.symbol.wickUp,'#111111');
});

test('option → applyOptions mapping',()=>{
 const o=chartOptionsFromSettings({canvas:{bgType:'gradient',bg1:'#101010',bg2:'#303030',vGrid:false,hGridColor:'#222222',crosshairStyle:'solid',scaleFont:14,marginTop:20,marginBottom:5,marginRight:12},
  scales:{scaleMode:'indexed',noOverlap:false,barSpacing:10,extraZoomOut:true}},'dark');
 assert.deepEqual(o.layout.background,{type:'gradient',topColor:'#101010',bottomColor:'#303030'});assert.equal(o.layout.fontSize,14);
 assert.equal(o.grid.vertLines.visible,false);assert.equal(o.grid.horzLines.color,'#222222');assert.equal(o.crosshair.vertLine.style,0);
 assert.equal(o.rightPriceScale.mode,3);assert.equal(o.rightPriceScale.alignLabels,false);assert.deepEqual(o.rightPriceScale.scaleMargins,{top:.2,bottom:.05});
 assert.equal(o.timeScale.barSpacing,10);assert.equal(o.timeScale.rightOffset,12);assert.ok(o.timeScale.minBarSpacing<0.5);
 const light=chartOptionsFromSettings({},'light');assert.deepEqual(light.layout.background,{type:'solid',color:'#ffffff'});assert.equal(light.crosshair.vertLine.style,3,'dashed crosshair = LWC LargeDashed');
 const c=candleOptionsFromSettings({symbol:{body:false,borders:true,borderUp:'#00aa00',wick:false}});
 assert.equal(c.upColor,'rgba(0,0,0,0)');assert.equal(c.borderVisible,true);assert.equal(c.borderUpColor,'#00aa00');assert.equal(c.wickVisible,false);
});

test('precision override → priceFormat + text',()=>{
 assert.equal(precisionDecimals({}),null);assert.equal(precisionDecimals({symbol:{precision:'3'}}),3);
 assert.deepEqual(priceFormatFor(2),{type:'price',precision:2,minMove:0.01});assert.deepEqual(priceFormatFor(0),{type:'price',precision:0,minMove:1});
 assert.equal(formatFixed(1234.5,3),'1,234.500');
 setCurrentChartSettings({symbol:{precision:'5',timezone:'Asia/Tokyo'},trading:{pnlPosition:'percent'}});
 assert.equal(getPricePrecisionOverride(),5);assert.equal(getTradingDisplayPrefs().pnlPosition,'percent');assert.equal(getChartTimezone(),'Asia/Tokyo');
 setCurrentChartSettings(defaultChartSettings());assert.equal(getPricePrecisionOverride(),null);
});

test('time zone formatting: axis, crosshair, offsets',()=>{
 const t=Date.UTC(2026,11,7,1,15)/1000; // Mon 07 Dec 2026 01:15 UTC
 assert.equal(formatTickMark(t,3,{symbol:{timezone:'UTC'}}),'01:15');
 assert.equal(formatTickMark(t,3,{symbol:{timezone:'Asia/Makassar'}}),'09:15');
 assert.equal(formatTickMark(t,3,{symbol:{timezone:'America/New_York'},scales:{timeFormat:'12'}}),'8:15 PM');
 assert.equal(formatTickMark(t,2,{symbol:{timezone:'America/New_York'},scales:{dayOfWeek:true}}),'Min 6');
 assert.equal(formatTickMark(t,1,{symbol:{timezone:'UTC'}}),'Des');
 assert.equal(formatCrosshair(t,{symbol:{timezone:'Asia/Jakarta'},scales:{dayOfWeek:true}}),"Sen 07 Des '26 08:15");
 assert.equal(formatCrosshair(t,{symbol:{timezone:'UTC'},scales:{dateFormat:'yyyy-MM-dd'}}),'2026-12-07 01:15');
 assert.equal(tzOffsetMinutes(t,'Asia/Makassar'),480);assert.equal(offsetLabel(t,'Asia/Jakarta'),'UTC+7');assert.equal(offsetLabel(t,'UTC'),'UTC');
});

test('countdown formatting and bar-close remaining',()=>{
 assert.equal(formatCountdown(42),'00:42');assert.equal(formatCountdown(299),'04:59');assert.equal(formatCountdown(3725),'01:02:05');assert.equal(formatCountdown(90061),'1h 01:01');
 assert.equal(formatCountdown(-1),'');
 assert.equal(barCloseRemaining(1000*60,60,1000*60+15),45);
 assert.equal(barCloseRemaining(0,3600,7200),null,'stale bar (market closed) → no countdown');
 const dec=Date.UTC(2026,11,1)/1000;assert.equal(barCloseRemaining(dec,2629800,dec+day,{month:1}),Date.UTC(2027,0,1)/1000-dec-day);
});

test('session breaks follow the chosen time zone',()=>{
 const start=Date.UTC(2026,11,7,0,0)/1000,candles=bars(start,48,hour);
 assert.deepEqual(sessionBreakTimes(candles,'UTC',hour).map(b=>b.index),[24]);
 assert.deepEqual(sessionBreakTimes(candles,'Asia/Makassar',hour).map(b=>b.index),[16,40],'WITA midnight = 16:00 UTC');
 assert.deepEqual(sessionBreakTimes(candles,'UTC',day),[],'none on daily bars');
 assert.equal(previousDayClose(candles,'UTC',hour),candles[23].close);
 assert.ok(Math.abs(dayChangePercent(candles,'UTC',hour)-(candles[47].close/candles[23].close-1)*100)<1e-9);
});

test('regular sessions: indices only, extended runs',()=>{
 assert.equal(sessionFor('BINANCE:BTCUSDT'),null);assert.equal(sessionFor('BIQUOTE:EURUSD'),null);
 const us=sessionFor('BIQUOTE:US500');assert.ok(us);assert.equal(us.tz,'America/New_York');
 const mon1500utc=Date.UTC(2026,11,7,15,0)/1000;assert.equal(inRegularSession(mon1500utc,us),true);
 assert.equal(inRegularSession(Date.UTC(2026,11,7,13,0)/1000,us),false,'08:00 NY is pre-market');
 assert.equal(inRegularSession(Date.UTC(2026,11,6,15,0)/1000,us),false,'Sunday');
 const c=bars(Date.UTC(2026,11,7,12,0)/1000,6,hour);
 assert.deepEqual(extendedRuns(c,us),[[0,2]],'12:00–14:00 UTC extended, 15:00+ regular (09:30 NY opens inside the 14:00 bar → bar 2 still extended)');
});

test('trading display prefs → styled paper markers and P&L units',()=>{
 const account={positions:[{id:'a',symbol:'X',side:'buy',qty:2,entry:100,sl:95,tp:110,openedAt:1}]};
 assert.equal(pnlText({side:'buy',entry:100,qty:2},101.5,'money'),'+$3.00');
 assert.equal(pnlText({side:'sell',entry:100,qty:2},101.5,'percent'),'-1.50%');
 assert.equal(pnlText({side:'buy',entry:100,qty:2},101.5,'ticks',{tickSize:0.01}),'+150 tick');
 const fmt=(p,m,mode)=>pnlText(p,m,mode);
 const lines=styledChartMarkers(account,'X',101,tradingDisplayPrefs({trading:{extendLines:false,align:'left'}}),fmt);
 assert.equal(lines.length,3);assert.equal(lines[0].label,'Sim LONG 2 +$2.00');assert.equal(lines[0].title,'');assert.equal(lines[0].lineVisible,false);assert.equal(lines[1].label,'SL -$10.00');
 assert.deepEqual(styledChartMarkers(account,'X',101,tradingDisplayPrefs({trading:{positions:false}}),fmt),[]);
 const plain=styledChartMarkers(account,'X',101,tradingDisplayPrefs({trading:{pnl:false}}),fmt);assert.equal(plain[0].title,'Sim LONG 2');assert.equal(plain[0].lineVisible,true);
});

test('latest news matching per symbol',()=>{
 assert.deepEqual(newsKeywordsFor('BINANCE:BTCUSDT'),['bitcoin','btc']);
 assert.ok(newsKeywordsFor('BIQUOTE:XAUUSD').includes('gold'));
 assert.ok(newsMatches({title:'Gold hits record as Fed cuts'},newsKeywordsFor('BIQUOTE:XAUUSD')));
 assert.equal(newsMatches({title:'Goldman Sachs earnings'},newsKeywordsFor('BIQUOTE:XAUUSD')),false,'whole-word match');
 const c=bars(1000,5,60);assert.deepEqual(newsOnBars([{published:1130,title:'a'},{published:1170,title:'b'},{published:10,title:'old'}],c,60).map(b=>[b.time,b.items.length]),[[1120,2]]);
});
