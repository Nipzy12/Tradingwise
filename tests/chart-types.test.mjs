import test from 'node:test';
import assert from 'node:assert/strict';
import {CHART_TYPE_GROUPS,CHART_TYPE_IDS,CHART_TYPE_ICONS,isTimeBased,normalizeChartType,atrSeries,niceSize,autoBoxSize,heikinAshi,renko,lineBreak,kagi,pointFigure,rangeBars,volumeAlpha,buyShare,footprintBar,groupSessions,sessionProfile,tpoProfile,seriesData,deriveParams,uniqueTimes} from '../src/chart-types.js';

const bar=(i,o,h,l,c,v=100)=>({time:1_000_000+i*3600,open:o,high:h,low:l,close:c,volume:v});
const closes=list=>list.map((c,i)=>bar(i,c,c,c,c));

test('chart types: 21 types, 5 groups, icons, legacy ids kept',()=>{
 assert.equal(CHART_TYPE_IDS.length,21);assert.equal(CHART_TYPE_GROUPS.length,5);
 assert.deepEqual(CHART_TYPE_GROUPS.map(g=>g.length),[4,6,2,3,6]);
 for(const id of CHART_TYPE_IDS)assert.ok(CHART_TYPE_ICONS[id],id+' icon');
 for(const id of ['candles','bars','heikin','line','area'])assert.ok(CHART_TYPE_IDS.includes(id));
 assert.equal(normalizeChartType('nope'),'candles');
 assert.equal(isTimeBased('renko'),false);assert.equal(isTimeBased('heikin'),true);assert.equal(isTimeBased('svp'),true);
});
test('ATR (Wilder) and box size',()=>{
 const cs=Array.from({length:20},(_,i)=>bar(i,10,12,8,10));
 const a=atrSeries(cs,14);assert.equal(a[12],null);assert.equal(a[13],4);assert.equal(a[19],4);
 assert.equal(niceSize(0.0123456),0.012);assert.equal(niceSize(2.94),2.9);assert.equal(niceSize(1234),1200);
 assert.equal(autoBoxSize(cs),4);
});
test('Heikin Ashi formula',()=>{
 const d=heikinAshi([bar(0,100,104,99,102),bar(1,102,106,101,105)]);
 assert.equal(d[0].close,(100+104+99+102)/4);assert.equal(d[0].open,(100+102)/2);
 assert.equal(d[1].open,(d[0].open+d[0].close)/2);assert.equal(d[1].close,(102+106+101+105)/4);
 assert.equal(d[1].high,Math.max(106,d[1].open,d[1].close));assert.equal(d[1].low,Math.min(101,d[1].open,d[1].close));
});
test('Renko: one box to continue, two to reverse; unique increasing times',()=>{
 const b=renko(closes([100,101,103,104.5,103,102.9,101.9,100]),1);
 assert.deepEqual(b.map(x=>[x.open,x.close]),[[100,101],[101,102],[102,103],[103,104],[103,102],[102,101],[101,100]]);
 for(let i=1;i<b.length;i++)assert.ok(b[i].time>b[i-1].time);
 assert.equal(renko(closes([100,100.5,99.6]),1).length,0,'less than a box: no brick');
});
test('3-line break: reversal only beyond the last 3 lines',()=>{
 const l=lineBreak(closes([10,11,12,13,12.5,11.5,9.5]),3);
 assert.deepEqual(l.map(x=>[x.open,x.close,x.dir]),[[10,11,1],[11,12,1],[12,13,1],[12,9.5,-1]]);
});
test('Kagi: reverses by the reversal amount, yang above the shoulder',()=>{
 const k=kagi(closes([100,105,110,107,103,106,112,111]),4);
 assert.deepEqual(k.map(x=>[x.from,x.to]),[[100,110],[110,103],[103,112]]);
 assert.equal(k[0].thick,true);
 assert.deepEqual(k[2].segments.map(s=>[s.from,s.to,s.thick]),[[103,112,true]],'yang stays yang above the shoulder');
 const k2=kagi(closes([100,110,104,106,95,103]),4);
 assert.deepEqual(k2.map(x=>[x.from,x.to]),[[100,110],[110,95],[95,103]]);
 assert.deepEqual(k2[1].segments.map(s=>[s.from,s.to,s.thick]),[[110,100,true],[100,95,false]],'turns yin below the previous waist');
 assert.equal(k2[2].thick,false,'stays yin below the previous shoulder');
});
test('Point & Figure: X/O columns with 3-box reversal',()=>{
 const p=pointFigure(closes([100,101,102,103,102,101,100,99,100,101,102]),1,3);
 assert.deepEqual(p.map(c=>[c.dir,c.bottom,c.top]),[[1,101,103],[-1,99,102],[1,100,102]]);
 assert.equal(p[0].boxes,3);
});
test('Range bars close when high-low reaches the range',()=>{
 const r=rangeBars([bar(0,100,103.5,99.5,103)],2);
 assert.ok(r.length>=2);for(const x of r.filter(x=>!x.forming))assert.ok(Math.abs((x.high-x.low)-2)<1e-9,'each completed bar spans the range');
 assert.equal(r[0].open,100);
});
test('volume candles, buy share and footprint estimate',()=>{
 const cs=[bar(0,1,2,0,1,100),bar(1,1,2,0,1,100),bar(2,1,2,0,1,400)];
 assert.ok(volumeAlpha(cs,2)>volumeAlpha(cs,1));assert.equal(volumeAlpha([bar(0,1,1,1,1,0)],0),1);
 assert.equal(buyShare(bar(0,1,10,0,10)),1);assert.equal(buyShare(bar(0,1,1,1,1)),.5);
 const f=footprintBar(bar(0,0,8,0,6,80),4);
 assert.equal(f.length,4);assert.ok(Math.abs(f.reduce((a,b)=>a+b.buy+b.sell,0)-80)<1e-9);assert.ok(Math.abs(f[0].buy/(f[0].buy+f[0].sell)-.75)<1e-9);
});
test('session grouping, volume profile with POC / value area, TPO letters',()=>{
 const cs=[];for(let i=0;i<48;i++)cs.push(bar(i,100,101+(i%24===5?5:0),99,100,i%24===5?1000:10));
 const s=groupSessions(cs.map((c,i)=>({...c,time:86400*10+i*3600})),3600);assert.equal(s.length,2);
 const p=sessionProfile(cs,0,23,10);assert.ok(p.byVolume);assert.ok(p.valLow<=p.poc&&p.poc<=p.valHigh);
 assert.ok(Math.abs(p.bins.reduce((a,b)=>a+b,0)-p.total)<1e-6);
 const noVol=sessionProfile(cs.map(c=>({...c,volume:0})),0,23,10);assert.equal(noVol.byVolume,false);assert.ok(noVol.total>0,'falls back to time-at-price');
 const t=tpoProfile(cs,0,23,3600,10);assert.equal(t.periods,24,'1h bars: one period per bar (30 min minimum)');assert.ok(t.letters.some(r=>r.includes('A')));
 const t5=tpoProfile(cs.map((c,i)=>({...c,time:c.time-i*3600+i*300})),0,23,300,10);assert.equal(t5.periods,4,'5m bars grouped into 30 min periods');
});
test('series data per type keeps strictly increasing times',()=>{
 const cs=[];let p=100;for(let i=0;i<200;i++){const o=p;p+=Math.sin(i/5)*1.5;cs.push(bar(i,o,Math.max(o,p)+.4,Math.min(o,p)-.4,p,50+i))}
 for(const id of CHART_TYPE_IDS){const d=seriesData(cs,id,{params:deriveParams(cs,id)});assert.ok(d.length>0,id);for(let i=1;i<d.length;i++)assert.ok(d[i].time>d[i-1].time,id+' time order')}
 assert.equal(seriesData(cs,'columns').length,200);assert.ok(seriesData(cs,'columns')[1].color.length===9);
 assert.deepEqual(uniqueTimes([{time:5},{time:5},{time:4},{time:9}]).map(x=>x.time),[5,6,7,9]);
});
import {symbolCurrencies,badgeEvents,bucketEvents,barIndexAt} from '../src/econ-badges-model.js';
test('econ badges: currencies of the active symbol',()=>{
 assert.deepEqual(symbolCurrencies('BIQUOTE:EURUSD'),['EUR','USD']);assert.deepEqual(symbolCurrencies('DERIV:frxGBPJPY'),['GBP','JPY']);
 assert.deepEqual(symbolCurrencies('BIQUOTE:XAUUSD'),['USD']);assert.deepEqual(symbolCurrencies('BINANCE:BTCUSDT'),['USD']);
 assert.deepEqual(symbolCurrencies('BIQUOTE:DE30'),['EUR']);assert.deepEqual(symbolCurrencies('BIQUOTE:UK100'),['GBP']);assert.deepEqual(symbolCurrencies('BIQUOTE:JP225'),['JPY']);assert.deepEqual(symbolCurrencies('BIQUOTE:US30'),['USD']);
});
test('econ badges: High/Medium only, per bar, highest impact wins, future projected',()=>{
 const cs=[0,1,2,3].map(i=>({time:1000+i*60}));
 const ev=badgeEvents([{time:1010,currency:'USD',impact:'High'},{time:1030,currency:'usd',impact:'Medium'},{time:1070,currency:'EUR',impact:'High'},{time:1075,currency:'USD',impact:'Low'},{time:1130,currency:'USD',impact:'Medium'},{time:1400,currency:'USD',impact:'High'},{time:900,currency:'USD',impact:'High'}],['USD']);
 assert.equal(ev.length,5);
 const b=bucketEvents(ev,cs,60);
 assert.deepEqual(b.map(x=>[x.index,x.events.length,x.impact,x.future]),[[0,2,'high',false],[2,1,'medium',false],[6,1,'high',true]]);
 assert.equal(b[2].time,1360);assert.equal(barIndexAt([1,5,9],4),0);assert.equal(barIndexAt([1,5,9],0),-1);
});
