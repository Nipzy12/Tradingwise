import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {EXPLORE_TABS,SECTIONS,TAB_SECTIONS,SETS,STOCK_MARKETS,UNAVAILABLE,sectionsFor,itemMeta,formatPrice,formatChange,changeClass,formatNewsMeta,formatCalendarWhen,rankMovers,orderBySet,sparkGeometry,sectionState,outcomeFromError,upcomingEvents,isForexId} from '../src/explore-model.js';
import {BoardReader,NewsReader,CalendarReader,parseRss,decodeEntities,normalizeCalendar,feedSwitches,sparkFromCandles,BOARD_MAX} from '../server/explore-feeds.mjs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const json=(body,status=200)=>({ok:status>=200&&status<300,status,json:async()=>body,text:async()=>typeof body==='string'?body:JSON.stringify(body)});

test('explore tabs follow the requested order',()=>{
 assert.deepEqual(EXPLORE_TABS.map(t=>t.label),['Ikhtisar','Saham','Crypto','Kontrak Berjangka','Forex','Obligasi','ETF','Ekonomi']);
 for(const t of EXPLORE_TABS)assert.ok(TAB_SECTIONS[t.id]?.length,'tab '+t.id+' has sections');
});

test('Ikhtisar sections are in TradingView order',()=>{
 assert.deepEqual(sectionsFor('overview').map(s=>s.id),['indexCards','news','stockMovers','ideas','cryptoMovers','brokers','energy','metals','calendar']);
 assert.equal(SECTIONS.news.title,'Aliran Berita');
 assert.equal(SECTIONS.energy.title,'Kontrak berjangka Energi');
 assert.equal(SECTIONS.metals.title,'Kontrak berjangka Logam');
 assert.equal(SECTIONS.calendar.title,'Kalender Ekonomi');
 assert.deepEqual(sectionsFor('futures').map(s=>s.id),['energy','metals']);
 assert.equal(sectionsFor('nope')[0].id,'indexCards');
});

test('every section id referenced by a tab exists and every board section has a set',()=>{
 for(const ids of Object.values(TAB_SECTIONS))for(const id of ids){
  const s=SECTIONS[id];assert.ok(s,id);
  if(s.source==='board')assert.ok(SETS[s.set]?.length,id+' set '+s.set);
 }
});

test('curated sets hold ids and labels only, never prices',()=>{
 for(const [name,list] of Object.entries(SETS))for(const x of list){
  assert.match(x.id,/^(BINANCE|BIQUOTE):[A-Z0-9.]+$/,name+' '+x.id);
  assert.deepEqual(Object.keys(x).sort(),['id','name','unit']);
 }
 assert.ok(SETS.stocksUS.length<=BOARD_MAX);
 assert.equal(itemMeta('BIQUOTE:XAUUSDT').name,'Emas');
});

test('Indonesian number formatting matches the reference style',()=>{
 assert.equal(formatPrice(5410.689,'',4),'5.410,6890');
 assert.equal(formatPrice(7296.32,'BIQUOTE:US500'),'7.296,32');
 assert.equal(formatPrice(1.08278,'BIQUOTE:EURUSD'),'1,08278');
 assert.equal(formatPrice(160.71,'BIQUOTE:USDJPY'),'160,710');
 assert.equal(formatPrice(18388,'BIQUOTE:USDIDR'),'18.388');
 assert.equal(formatPrice(0.03998,'BINANCE:STRKUSDT'),'0,03998');
 assert.equal(formatPrice(null),'–');
 assert.equal(formatPrice(undefined),'–');
 assert.equal(formatChange(-0.0512),'-0,05%');
 assert.equal(formatChange(2.7349),'+2,73%');
 assert.equal(formatChange(0.001),'0,00%');
 assert.equal(formatChange(null),'–');
 assert.equal(changeClass(1),'up');assert.equal(changeClass(-1),'down');assert.equal(changeClass(null),'flat');
 assert.ok(isForexId('BIQUOTE:EURUSD'));assert.ok(!isForexId('BIQUOTE:XAUUSDT'));assert.ok(!isForexId('BINANCE:BTCUSDT'));
});

test('news and calendar times use id-ID formatting',()=>{
 const t=Date.UTC(2026,11,5,8,33)/1000;
 assert.equal(formatNewsMeta(t,'CNBC Indonesia',{timeZone:'Asia/Makassar',now:(t+3*86400)*1000}),'16.33 · 5 Des · CNBC Indonesia');
 assert.deepEqual(formatCalendarWhen(t,{timeZone:'Asia/Makassar'}),{date:'5 Des',time:'16.33'});
});

test('gainers and losers are sorted and never invent entries',()=>{
 const items=[{id:'a',price:1,change:2},{id:'b',price:1,change:-5},{id:'c',price:1,change:7},{id:'d',price:1,change:-1},{id:'e',price:1,change:null},{id:'f',price:0,change:9},{id:'g',price:1,change:0}];
 assert.deepEqual(rankMovers(items,'gainers').map(x=>x.id),['c','a']);
 assert.deepEqual(rankMovers(items,'losers').map(x=>x.id),['b','d']);
 assert.deepEqual(rankMovers(items,'gainers',1).map(x=>x.id),['c']);
 assert.deepEqual(rankMovers([],'gainers'),[]);
 assert.deepEqual(rankMovers(undefined,'losers'),[]);
});

test('orderBySet keeps curated order and drops ids the provider did not return',()=>{
 const out=orderBySet([{id:'BIQUOTE:XAGUSDT',price:46,change:1},{id:'BIQUOTE:XAUUSDT',price:3790,change:2}],'metals');
 assert.deepEqual(out.map(x=>x.id),['BIQUOTE:XAUUSDT','BIQUOTE:XAGUSDT']);
 assert.equal(out[0].name,'Emas');assert.equal(out[0].price,3790);
 assert.deepEqual(orderBySet([],'metals'),[]);
});

test('sparkline geometry needs real points',()=>{
 assert.equal(sparkGeometry([]),null);assert.equal(sparkGeometry([5]),null);assert.equal(sparkGeometry([0,null,'x']),null);
 const g=sparkGeometry([1,2,3],100,36);assert.match(g.line,/^M0 /);assert.equal(g.end.x,100);assert.equal(g.trend,'up');assert.match(g.area,/Z$/);
});

test('missing or disabled sources fall back to Belum tersedia, never placeholder data',()=>{
 assert.equal(UNAVAILABLE,'Belum tersedia — sumber data belum terhubung');
 assert.equal(sectionState(SECTIONS.bonds,null),'unavailable');
 assert.equal(sectionState(SECTIONS.ideas,{status:'ok',items:[1]}),'unavailable');
 assert.equal(sectionState(SECTIONS.indicators,null),'unavailable');
 assert.equal(sectionState(SECTIONS.news,null),'loading');
 assert.equal(sectionState(SECTIONS.news,outcomeFromError({status:404,message:'Not found'})),'unavailable');
 assert.equal(sectionState(SECTIONS.calendar,outcomeFromError({status:503})),'unavailable');
 assert.equal(sectionState(SECTIONS.news,outcomeFromError({status:502,message:'down'})),'error');
 assert.equal(sectionState(SECTIONS.energy,{status:'ok',items:[]}),'empty');
 assert.equal(sectionState(SECTIONS.energy,{status:'ok',items:[{id:'x'}]}),'ok');
 assert.equal(sectionState(SECTIONS.brokers,null),'ok');
 assert.deepEqual(outcomeFromError({status:404}).items,[]);
 const id=STOCK_MARKETS.find(m=>m.id==='id');assert.equal(id.available,false);assert.equal(id.note,UNAVAILABLE);
});

test('calendar preview shows upcoming events, else the latest ones',()=>{
 const now=Date.UTC(2026,11,3)/1000;
 const rows=[{time:now-90000,impact:'High',title:'a'},{time:now+100,impact:'Holiday',title:'h'},{time:now+200,impact:'Low',title:'b'},{time:now+300,impact:'Medium',title:'c'}];
 assert.deepEqual(upcomingEvents(rows,{now:now*1000,limit:2}).map(x=>x.title),['b','c']);
 assert.deepEqual(upcomingEvents(rows,{now:(now+9999)*1000,limit:2}).map(x=>x.title),['b','c']);
 assert.deepEqual(upcomingEvents([],{}),[]);
});

test('RSS parser keeps only headline, link, source and time',()=>{
 const xml=`<?xml version="1.0"?><rss><channel><title>x</title>
 <item><title><![CDATA[IHSG &amp; Rupiah <b>naik</b>]]></title><link>https://example.id/a</link><pubDate>Sat, 05 Dec 2026 08:33:00 +0000</pubDate><description>long body text</description></item>
 <item><title>Second &#8211; item</title><guid>https://example.id/b</guid><pubDate>Sat, 05 Dec 2026 07:00:00 +0000</pubDate></item>
 <item><title>No link</title></item>
 <item><title>Bad link</title><link>javascript:alert(1)</link></item>
 </channel></rss>`;
 const out=parseRss(xml,{source:'Contoh'});
 assert.equal(out.length,2);
 assert.deepEqual(Object.keys(out[0]).sort(),['link','published','source','title']);
 assert.equal(out[0].title,'IHSG & Rupiah naik');assert.equal(out[0].link,'https://example.id/a');assert.equal(out[0].published,Date.UTC(2026,11,5,8,33)/1000);
 assert.equal(out[1].title,'Second – item');assert.equal(out[1].link,'https://example.id/b');
 assert.equal(decodeEntities('a&nbsp;&lt;b&gt;&#x41;'),'a <b>A');
});

test('calendar normalizer keeps source values and never fills actuals',()=>{
 const out=normalizeCalendar([{title:'CPI m/m',country:'usd',date:'2026-12-04T08:30:00-05:00',impact:'High',forecast:'0.3%',previous:'0.2%'},{title:'',date:'2026-12-04'},{title:'x',date:'nope'},{title:'Holiday',country:'JPY',date:'2026-12-01T00:00:00-05:00',impact:'Weird'}]);
 assert.equal(out.length,2);
 assert.equal(out[0].title,'Holiday');assert.equal(out[0].impact,'Low');
 assert.deepEqual(out[1],{title:'CPI m/m',country:'USD',time:Date.UTC(2026,11,4,13,30)/1000,impact:'High',forecast:'0.3%',previous:'0.2%',actual:null});
 assert.throws(()=>normalizeCalendar({}),/invalid/);
});

test('env switches turn news and calendar off with 503',async()=>{
 assert.deepEqual(feedSwitches({}),{news:true,calendar:true});
 assert.deepEqual(feedSwitches({NEWS_FEEDS:'off',ECON_CALENDAR:'0'}),{news:false,calendar:false});
 await assert.rejects(new NewsReader({enabled:false,fetchFn:()=>{throw Error('no fetch')}}).read(),e=>e.status===503);
 await assert.rejects(new CalendarReader({enabled:false,fetchFn:()=>{throw Error('no fetch')}}).read(),e=>e.status===503);
});

test('news reader merges feeds, dedupes, caches and survives one failing feed',async()=>{
 let calls=0;
 const rss=(t,l,d)=>`<rss><channel><item><title>${t}</title><link>${l}</link><pubDate>${d}</pubDate></item></channel></rss>`;
 const fetchFn=async url=>{calls++;if(url.includes('a.test'))return json(rss('A','https://x.test/1','Sat, 05 Dec 2026 08:00:00 +0000'));if(url.includes('b.test'))return json('',500);return json(rss('C','https://x.test/1','Sat, 05 Dec 2026 09:00:00 +0000'))};
 const r=new NewsReader({fetchFn,feeds:[{source:'A',url:'https://a.test/rss'},{source:'B',url:'https://b.test/rss'},{source:'C',url:'https://c.test/rss'}]});
 const out=await r.read({limit:10});
 assert.equal(out.items.length,1);assert.ok(out.errors.B);
 await r.read();assert.equal(calls,3,'second read served from cache');
 const dead=new NewsReader({fetchFn:async()=>json('',500),feeds:[{source:'B',url:'https://b.test/rss'}]});
 await assert.rejects(dead.read(),e=>e.status===502);
});

test('board reader returns provider quotes only, with sparklines and missing ids',async()=>{
 const seen=[];
 const fetchFn=async url=>{seen.push(url);
  if(url.includes('/api/v3/ticker/24hr'))return json([{symbol:'BTCUSDT',lastPrice:'45000.5',priceChangePercent:'-2.5'}]);
  if(url.includes('/api/v3/klines'))return json([[1796400000000,'44100','44200','43900','44000','1'],[1796403600000,'44000','45100','43950','45000','1']]);
  if(url.includes('/api/latest'))return json({XAUUSDT:{symbol:'XAUUSDT',bid:3790,ask:3790.2,mid:3790.1,dayDiffPercent:1.2,marketState:'open',stale:false,timestamp:new Date().toISOString(),description:'Gold'}});
  if(url.includes('/ohlc'))return json({bars:[{openTime:'2026-12-05T06:00:00Z',open:3775,high:3785,low:3770,close:3780},{openTime:'2026-12-05T07:00:00Z',open:3780,high:3795,low:3778,close:3790}]});
  return json({},404);
 };
 const catalog={has:()=>true};
 const r=new BoardReader({catalog,fetchFn,bases:{BINANCE_REST:'https://bn.test',BIQUOTE_REST:'https://bq.test'}});
 const out=await r.read({ids:['BINANCE:BTCUSDT','BIQUOTE:XAUUSDT','BIQUOTE:NOPEUSDT'],spark:true});
 const btc=out.items.find(x=>x.id==='BINANCE:BTCUSDT'),xau=out.items.find(x=>x.id==='BIQUOTE:XAUUSDT');
 assert.equal(btc.price,45000.5);assert.equal(btc.change,-2.5);assert.deepEqual(btc.spark,[44000,45000]);
 assert.equal(xau.price,3790.1);assert.deepEqual(xau.spark,[3780,3790]);assert.equal(xau.provider,'BIQUOTE');
 assert.deepEqual(out.missing,['BIQUOTE:NOPEUSDT']);
 assert.equal(out.items.length,2,'no placeholder row for a missing id');
 const n=seen.length;await r.read({ids:['BINANCE:BTCUSDT'],spark:true});assert.equal(seen.length,n,'quotes and sparks cached');
 const noSpark=await new BoardReader({catalog,fetchFn,bases:{BINANCE_REST:'https://bn.test',BIQUOTE_REST:'https://bq.test'}}).read({ids:['BINANCE:BTCUSDT'],spark:false});
 assert.deepEqual(noSpark.items[0].spark,[]);
 assert.deepEqual(sparkFromCandles([{close:1},{close:0},{close:2}]),[1,2]);
});

test('Jelajahi markup and wiring: shortcuts, tabs, Semua simbol, no third-party branding',()=>{
 const html=read('index.html'),js=read('src/mobile-explore.js'),ui=read('src/mobile-ui.js'),css=read('src/explore.css');
 for(const v of ['news','calendar','broker'])assert.match(html,new RegExp(`data-explore-open-view="${v}"`));
 for(const id of ['exploreSearchBtn','exploreTabs','exploreBody','exploreAll','mobileExploreSearch','mobileExploreResults','mobileExploreFilters'])assert.match(html,new RegExp(`id="${id}"`));
 assert.match(html,/href="\.\/src\/explore\.css"/);
 assert.match(ui,/mountExplore\(\{onOpenSymbol:id=>\{updateSymbol\(id\);showChart\(\)\}/);
 assert.match(ui,/onBroker:\(\)=>connectBroker/);
 assert.match(js,/data-explore-news-idx/);assert.match(js,/onOpenNews/);assert.match(ui,/onOpenNews:\(items,index\)=>openNewsReader/);
 assert.ok(css.trim().startsWith('/*')&&/@media \(max-width:760px\)\{/.test(css),'explore css is mobile only');
 const page=html.slice(html.indexOf('id="mobileExplorePage"'),html.indexOf('</section>',html.indexOf('id="mobileExplorePage"')));
 assert.ok(page.length>200);
 assert.doesNotMatch(page+js+css,/tradingview|Upgrade/i);
 assert.doesNotMatch(js,/Math\.random/);
});

test('server and edge expose the explore endpoints',()=>{
 for(const f of ['server/index.mjs','edge/worker.mjs']){
  const s=read(f);
  for(const p of ['/api/market/board','/api/market/news','/api/market/calendar'])assert.ok(s.includes(p),f+' '+p);
 }
});
