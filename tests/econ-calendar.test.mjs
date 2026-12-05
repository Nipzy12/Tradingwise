import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeBiquote,normalizeForexFactory,formatCalendarValue,calendarKey,mergeCalendars,EconCalendar,fetchJsonWithTimeout,BIQUOTE_CALENDAR,FF_CALENDAR,CALENDAR_TTL_MS,CALENDAR_TIMEOUT_MS,sourceLabel} from '../server/econ-calendar.mjs';
import {formatCalendarWhen,calendarDays} from '../src/explore-model.js';

const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const BQ=[
 {id:'b:1',time:'2026-12-04T13:30:00Z',currency:'USD',name:'Unemployment Rate',importance:'high',type:'indicator',unit:'percent',multiplier:'none',digits:1,actual:4,forecast:4.1,previous:4.1,revisedPrevious:null,timeMode:'exact'},
 {id:'b:2',time:'2026-12-04T13:30:00Z',currency:'USD',name:'Nonfarm Payrolls',importance:'high',type:'indicator',unit:'job',multiplier:'thousands',digits:0,actual:-6,forecast:37,previous:165,revisedPrevious:160,timeMode:'exact'},
 {id:'b:3',time:'2026-12-04T15:00:00Z',currency:'CAD',name:'Ivey PMI',importance:'medium',type:'indicator',unit:null,multiplier:null,digits:1,actual:55.8,forecast:58.1,previous:58.3,timeMode:'exact'},
 {id:'b:4',time:'2026-12-08T00:00:00Z',currency:'EUR',name:'Immaculate Conception',importance:'none',type:'holiday',unit:'none',multiplier:'none',digits:0,actual:null,forecast:null,previous:null,timeMode:'date'},
 {id:'b:5',time:'2026-12-09T12:00:00Z',currency:'EUR',name:'Balance of Trade',importance:'low',type:'indicator',unit:'currency',multiplier:'billions',digits:1,actual:null,forecast:-25.5,previous:-22,timeMode:'tentative'},
 {id:'b:bad',time:'nope',currency:'USD',name:'x'},{id:'b:bad2',time:'2026-12-04T13:30:00Z',name:''}
];
const FF=[
 {title:'Unemployment Rate',country:'USD',date:'2026-12-04T08:31:00-05:00',impact:'Medium',forecast:'4.1%',previous:'4.1%',actual:'4.2%'},
 {title:'Non-Farm Employment Change',country:'USD',date:'2026-12-04T08:30:00-05:00',impact:'High',forecast:'92K',previous:'165K'},
 {title:'Ivey PMI',country:'CAD',date:'2026-12-04T10:00:00-05:00',impact:'Low',forecast:'58.0',previous:'58.3',actual:''},
 {title:'OPEC-JMMC Meetings',country:'All',date:'2026-11-29T05:15:00-05:00',impact:'Medium',forecast:'',previous:''},
 {title:'',country:'USD',date:'2026-12-01T00:00:00-05:00',impact:'High'}
];
const ok=body=>({ok:true,status:200,json:async()=>body});

test('biquote normalizer: UI event shape, impact mapping, value formatting, holidays',()=>{
 const out=normalizeBiquote(BQ);
 assert.equal(out.length,5);
 assert.deepEqual(Object.keys(out[0]).sort(),['actual','country','currency','forecast','id','impact','previous','source','tentative','time','title']);
 assert.deepEqual(out[0],{id:'bq:b:1',title:'Unemployment Rate',country:'USD',currency:'USD',time:Date.parse('2026-12-04T13:30:00Z')/1000,impact:'High',actual:'4.0%',forecast:'4.1%',previous:'4.1%',tentative:false,source:'biquote'});
 assert.equal(out[1].actual,'-6K');assert.equal(out[1].previous,'160K','revised previous wins');
 assert.equal(out[2].impact,'Medium');assert.equal(out[2].actual,'55.8');
 assert.equal(out[3].impact,'Holiday');assert.equal(out[3].actual,null);assert.equal(out[3].tentative,true);
 assert.equal(out[4].forecast,'-25.5B');assert.equal(out[4].previous,'-22.0B');assert.equal(out[4].actual,null,'never fills a missing actual');
 assert.throws(()=>normalizeBiquote({nope:1}),/invalid/);
 assert.equal(normalizeBiquote({items:[BQ[0]]}).length,1);
});

test('value formatting follows unit/multiplier/digits',()=>{
 assert.equal(formatCalendarValue(4,{unit:'percent',digits:1}),'4.0%');
 assert.equal(formatCalendarValue(37,{multiplier:'thousands',digits:0}),'37K');
 assert.equal(formatCalendarValue(3.423,{unit:'usd',multiplier:'trillions',digits:3}),'3.423T');
 assert.equal(formatCalendarValue(null,{}),null);assert.equal(formatCalendarValue('',{}),null);
});

test('forex factory normalizer keeps source strings and skips invalid rows',()=>{
 const out=normalizeForexFactory(FF);
 assert.equal(out.length,4);
 const u=out.find(x=>x.title==='Unemployment Rate');
 assert.equal(u.time,Date.parse('2026-12-04T13:31:00Z')/1000);assert.equal(u.actual,'4.2%');assert.equal(u.impact,'Medium');assert.equal(u.source,'forexfactory');
 assert.equal(out.find(x=>x.title==='Ivey PMI').actual,null);
 assert.equal(out.find(x=>x.title.startsWith('OPEC')).currency,'ALL');
 assert.throws(()=>normalizeForexFactory({}),/invalid/);
});

test('dedupe key: currency + 15-minute UTC bucket + 10-char alphanumeric title prefix',()=>{
 const t=Date.parse('2026-12-04T13:30:00Z')/1000;
 assert.equal(calendarKey({currency:'usd',time:t,title:'Unemployment Rate'}),'USD|'+Math.floor(t/900)+'|unemployme');
 assert.equal(calendarKey({currency:'USD',time:t+14*60,title:'UNEMPLOYMENT-rate (Nov)'}),calendarKey({currency:'USD',time:t,title:'Unemployment Rate'}));
 assert.notEqual(calendarKey({currency:'USD',time:t+15*60,title:'Unemployment Rate'}),calendarKey({currency:'USD',time:t,title:'Unemployment Rate'}),'next bucket');
 assert.notEqual(calendarKey({currency:'CAD',time:t,title:'Unemployment Rate'}),calendarKey({currency:'USD',time:t,title:'Unemployment Rate'}));
});

test('merge: FF impact and non-empty FF actual win on a match, Biquote values kept otherwise',()=>{
 const {items,matched}=mergeCalendars(normalizeBiquote(BQ),normalizeForexFactory(FF));
 assert.equal(matched,2);
 const u=items.find(x=>x.currency==='USD'&&x.title==='Unemployment Rate');
 assert.equal(u.source,'merged');assert.equal(u.impact,'Medium','FF impact');assert.equal(u.actual,'4.2%','FF actual');assert.equal(u.forecast,'4.1%');
 const ivey=items.find(x=>x.title==='Ivey PMI');
 assert.equal(ivey.source,'merged');assert.equal(ivey.impact,'Low','FF impact');assert.equal(ivey.actual,'55.8','FF actual empty -> keep Biquote');
 assert.equal(items.filter(x=>x.title==='Unemployment Rate').length,1,'no duplicate');
 assert.ok(items.some(x=>x.title==='Non-Farm Employment Change'&&x.source==='forexfactory'),'different title prefix stays separate');
 assert.deepEqual(items.map(x=>x.time),[...items.map(x=>x.time)].sort((a,b)=>a-b),'sorted by time');
});

test('fallback: one source failing or timing out uses the other; meta says which',async()=>{
 const slow=()=>new Promise(()=>{});
 const ffOnly=new EconCalendar({timeoutMs:30,fetchFn:url=>url.startsWith(BIQUOTE_CALENDAR.url)?slow():Promise.resolve(ok(FF))});
 const a=await ffOnly.read();
 assert.equal(a.meta.sources.biquote,'timeout');assert.equal(a.meta.sources.forexfactory,'ok');assert.equal(a.items.length,4);assert.ok(a.items.every(x=>x.source==='forexfactory'));assert.equal(a.source,'Forex Factory');
 const bqOnly=new EconCalendar({fetchFn:url=>url===FF_CALENDAR.url?Promise.resolve({ok:false,status:500,json:async()=>({})}):Promise.resolve(ok(BQ))});
 const b=await bqOnly.read();
 assert.equal(b.meta.sources.forexfactory,'error');assert.equal(b.meta.sources.biquote,'ok');assert.equal(b.items.length,5);assert.equal(b.source,'Biquote');
 const both=new EconCalendar({fetchFn:url=>Promise.resolve(ok(url===FF_CALENDAR.url?FF:BQ))});
 const c=await both.read();assert.deepEqual(c.meta.sources,{biquote:'ok',forexfactory:'ok'});assert.equal(c.meta.counts.matched,2);assert.equal(c.source,'Biquote + Forex Factory');
 assert.equal(c.meta.cacheSeconds,300);
});

test('timeout is 5 s per source and aborts the request',async()=>{
 assert.equal(CALENDAR_TIMEOUT_MS,5000);
 let aborted=false;
 await assert.rejects(fetchJsonWithTimeout('https://x.test',{timeoutMs:20,fetchFn:(u,{signal})=>new Promise(()=>{signal.addEventListener('abort',()=>{aborted=true})})}),e=>e.timeout===true);
 assert.ok(aborted);
});

test('cache 300 s, stale copy served when both sources fail, empty+flag when nothing at all',async()=>{
 assert.equal(CALENDAR_TTL_MS,300000);
 let t=1_000_000,calls=0,fail=false;
 const cal=new EconCalendar({now:()=>t,fetchFn:url=>{calls++;return fail?Promise.reject(Error('down')):Promise.resolve(ok(url===FF_CALENDAR.url?FF:BQ))}});
 await cal.read();assert.equal(calls,2);
 t+=299_000;await cal.read();assert.equal(calls,2,'still cached');
 t+=2_000;fail=true;const s=await cal.read();assert.equal(calls,4);assert.equal(s.stale,true);assert.ok(s.items.length>0);assert.deepEqual(s.meta.sources,{biquote:'error',forexfactory:'error'});
 const none=new EconCalendar({fetchFn:()=>Promise.reject(Error('down'))});
 const n=await none.read();assert.equal(n.items.length,0);assert.equal(n.empty,true);
 await assert.rejects(new EconCalendar({enabled:false}).read(),e=>e.status===503);
});

test('refresh=1 re-fetches at most once per 30 s',async()=>{
 let t=5_000_000,calls=0;
 const cal=new EconCalendar({now:()=>t,fetchFn:url=>{calls++;return Promise.resolve(ok(url===FF_CALENDAR.url?FF:BQ))}});
 await cal.read();assert.equal(calls,2);
 t+=10_000;await cal.read({refresh:true});assert.equal(calls,2,'throttled');
 t+=21_000;await cal.read({refresh:true});assert.equal(calls,4,'allowed after 30 s');
 t+=1_000;await cal.read({refresh:true});assert.equal(calls,4);
 assert.equal(sourceLabel({}),'–');
});

test('release times render in the given/device timezone',()=>{
 const t=Date.parse('2026-12-04T13:30:00Z')/1000;
 assert.deepEqual(formatCalendarWhen(t,{timeZone:'Asia/Makassar'}),{date:'4 Des',time:'21.30'});
 assert.deepEqual(formatCalendarWhen(t,{timeZone:'UTC'}),{date:'4 Des',time:'13.30'});
 const late=Date.parse('2026-12-04T20:00:00Z')/1000;
 assert.deepEqual(calendarDays([{time:t},{time:late}],{timeZone:'Asia/Makassar'}).map(d=>[d.label,d.events.length]),[['Jum, 4 Des',1],['Sab, 5 Des',1]]);
 assert.deepEqual(calendarDays([{time:t},{time:late}],{timeZone:'UTC'}).map(d=>d.events.length),[2]);
});

test('every calendar consumer goes through the server route; no browser-direct external fetch',()=>{
 const market=read('src/market.js');
 assert.match(market,/'\/api\/calendar'/);assert.doesNotMatch(market,/biquote\.io\/api\/calendar|faireconomy/);
 for(const f of ['src/app.js','src/mobile-explore.js'])assert.doesNotMatch(read(f),/biquote\.io|faireconomy/,f);
 assert.match(read('src/app.js'),/fetchCalendar\(\{refresh:force\}\)/);
 for(const f of ['server/index.mjs','edge/worker.mjs']){const s=read(f);assert.ok(s.includes("'/api/calendar'")&&s.includes("'/api/market/calendar'"),f);assert.match(s,/EconCalendar/)}
});
