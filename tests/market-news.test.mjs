import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseFeed,stripHtml,extractImage,categorize,dedupeNews,similarTitles,MarketNews,MARKET_NEWS_FEEDS,NEWS_TTL_MS,NEWS_TIMEOUT_MS,decodeXmlEntities} from '../server/market-news.mjs';
import {formatNewsMeta,formatRelativeTime} from '../src/explore-model.js';

const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const res=(body,status=200)=>({ok:status>=200&&status<300,status,text:async()=>body,json:async()=>JSON.parse(body)});
const rss=items=>`<?xml version="1.0"?><rss xmlns:media="http://search.yahoo.com/mrss/"><channel><title>T</title>${items.map(i=>`<item><title>${i.t}</title><link>${i.l}</link><pubDate>${i.d}</pubDate>${i.x||''}</item>`).join('')}</channel></rss>`;

test('RSS 2.0 parsing: CDATA, entities, HTML stripping, link fallback to guid',()=>{
 const xml=rss([
  {t:'<![CDATA[USD/JPY Price Forecast: Bulls eye 162.00 & more]]>',l:'https://www.fxstreet.com/news/a',d:'Fri, 04 Dec 2026 22:44:06 GMT',x:'<description><![CDATA[<p>The <b>USD/JPY</b> drifts&nbsp;lower</p><ul><li>one</li></ul>]]></description>'},
  {t:'Gold &amp; silver rally',l:'',d:'Sat, 05 Dec 2026 09:00:00 +0000',x:'<guid isPermaLink="true">https://ex.test/g</guid><description>&lt;p&gt;Escaped &amp;amp; HTML&lt;/p&gt;</description>'},
  {t:'No date',l:'https://ex.test/x',d:''}
 ]);
 const out=parseFeed(xml,{source:'FXStreet',feedId:'fxstreet',category:'Forex'});
 assert.equal(out.length,2);
 assert.equal(out[0].title,'USD/JPY Price Forecast: Bulls eye 162.00 & more');
 assert.equal(out[0].summary,'The USD/JPY drifts lower one');
 assert.equal(out[0].url,'https://www.fxstreet.com/news/a');assert.equal(out[0].link,out[0].url);
 assert.equal(out[0].publishedAt,'2026-12-04T22:44:06.000Z');assert.equal(out[0].published,Date.UTC(2026,11,4,22,44,6)/1000);
 assert.equal(out[0].category,'Forex');assert.equal(out[0].source,'FXStreet');assert.match(out[0].id,/^fxstreet:/);
 assert.equal(out[1].title,'Gold & silver rally');assert.equal(out[1].url,'https://ex.test/g');assert.equal(out[1].summary,'Escaped & HTML');assert.equal(out[1].category,'Gold');
});

test('Atom parsing with alternate link and updated date',()=>{
 const xml=`<feed xmlns="http://www.w3.org/2005/Atom"><title>A</title><entry><title type="html">Bitcoin tops &lt;b&gt;$100K&lt;/b&gt;</title><link rel="self" href="https://ex.test/self"/><link rel="alternate" href="https://ex.test/post"/><updated>2026-12-05T10:00:00Z</updated><summary>Short &amp; sweet</summary><media:thumbnail url="https://img.test/t.jpg"/></entry></feed>`;
 const [x]=parseFeed(xml,{source:'S',category:'Macro'});
 assert.equal(x.title,'Bitcoin tops $100K');assert.equal(x.url,'https://ex.test/post');assert.equal(x.publishedAt,'2026-12-05T10:00:00.000Z');
 assert.equal(x.summary,'Short & sweet');assert.equal(x.category,'Crypto');assert.equal(x.imageUrl,'https://img.test/t.jpg');
});

test('stripHtml caps long text at a word boundary and drops scripts',()=>{
 assert.equal(stripHtml('<script>alert(1)</script><p>Hi&nbsp;<i>there</i></p>'),'Hi there');
 const long=stripHtml('word '.repeat(200),50);assert.ok(long.length<=50);assert.ok(long.endsWith('…'));assert.doesNotMatch(long,/wor…$/);
 assert.equal(decodeXmlEntities('&#8217;&#x2019;&amp;'),'’’&');
});

test('image extraction: media:content, enclosure, first img; https only',()=>{
 assert.equal(extractImage('<item><media:content url="https://images.mktw.net/im-1" medium="image" type="image/jpeg"></media:content></item>'),'https://images.mktw.net/im-1');
 assert.equal(extractImage('<item><media:content url="https://cdn.test/a.jpg?w=800&amp;h=450" type="image/*" medium="image"/></item>'),'https://cdn.test/a.jpg?w=800&h=450');
 assert.equal(extractImage('<item><enclosure url="https://e.test/i.png" length="0" type="image/png"/></item>'),'https://e.test/i.png');
 assert.equal(extractImage('<item><enclosure url="https://e.test/a.mp3" type="audio/mpeg"/></item>'),null);
 assert.equal(extractImage('<item><description><![CDATA[<p><img src="https://s3.test/c.jpg" alt=""></p>]]></description></item>'),'https://s3.test/c.jpg');
 assert.equal(extractImage('<item><description>&lt;img src="https://s3.test/d.jpg"&gt;</description></item>'),'https://s3.test/d.jpg');
 assert.equal(extractImage('<item><media:content url="http://insecure.test/a.jpg" medium="image"/></item>'),null);
});

test('category tagging: feed default, refined by title keywords',()=>{
 assert.equal(categorize('USD/JPY Price Forecast','Forex'),'Forex');
 assert.equal(categorize('Gold price hits record as XAU/USD climbs','Forex'),'Gold');
 assert.equal(categorize('Harga emas Antam naik','Macro'),'Gold');
 assert.equal(categorize('Oil slides as OPEC+ debates output','Macro'),'Energy');
 assert.equal(categorize('Bitcoin ETF flows','Macro'),'Crypto');
 assert.equal(categorize('Fed likely to forge ahead with rate hikes','Forex'),'Macro');
 assert.equal(categorize('Bitcoin vs gold debate','Crypto'),'Crypto');
 assert.equal(categorize('Something else entirely','Crypto'),'Crypto');
 assert.equal(categorize('Anything','Weird'),'Macro');
});

test('sorting newest first and title dedupe keeps the more complete copy',()=>{
 assert.equal(similarTitles('Fed likely to forge ahead with rate hikes','FED likely to forge ahead with rate hikes!'),true);
 assert.equal(similarTitles('US November non-farm payrolls -6K vs +90K expected','Breaking: US November non-farm payrolls -6K vs +90K expected'),true);
 assert.equal(similarTitles('Gold rises','Gold falls'),false);
 const items=[
  {id:'a',title:'Fed holds rates steady in December meeting',url:'https://a.test/1',published:100,summary:'',imageUrl:null},
  {id:'b',title:'Fed holds rates steady in December meeting',url:'https://b.test/1',published:90,summary:'Longer',imageUrl:'https://i.test/x.jpg'},
  {id:'c',title:'Bitcoin climbs',url:'https://c.test/1',published:300,summary:'',imageUrl:null},
  {id:'d',title:'Other',url:'https://c.test/1',published:50,summary:'',imageUrl:null}
 ];
 const out=dedupeNews(items);
 assert.deepEqual(out.map(x=>x.id),['c','b']);assert.equal(out[1].published,100,'keeps newest time');
});

const feedsAB=[{id:'a',source:'A',url:'https://a.test/rss',category:'Forex'},{id:'b',source:'B',url:'https://b.test/rss',category:'Crypto'},{id:'c',source:'C',url:'https://c.test/rss',category:'Macro'}];
test('reader: parallel feeds, one failing and one timing out, sorted merged output and meta',async()=>{
 const fetchFn=(url,{signal})=>{
  if(url.includes('a.test'))return Promise.resolve(res(rss([{t:'EUR/USD steady',l:'https://a.test/1',d:'Sat, 05 Dec 2026 08:00:00 +0000'}])));
  if(url.includes('b.test'))return new Promise((_,rej)=>signal.addEventListener('abort',()=>rej(Object.assign(Error('aborted'),{name:'AbortError'}))));
  return Promise.resolve(res('<html>429</html>',429));
 };
 const r=new MarketNews({fetchFn,feeds:feedsAB,timeoutMs:50});
 const out=await r.read();
 assert.equal(out.items.length,1);assert.equal(out.items[0].source,'A');
 assert.deepEqual(out.meta.sources,{A:'ok',B:'timeout',C:'error'});assert.match(out.meta.errors.C,/429/);
 assert.equal(out.meta.cacheSeconds,300);assert.equal(out.meta.counts.afterDedupe,1);
 assert.equal(NEWS_TTL_MS,300000);assert.equal(NEWS_TIMEOUT_MS,5000);
});

test('reader: 300 s cache, stale copy on total failure, 502 without cache, refresh throttle, filters, 503 switch',async()=>{
 let now=1796470000000,calls=0,fail=false;
 const fetchFn=async url=>{calls++;if(fail)return res('',500);return res(rss([{t:'Bitcoin climbs to record',l:url+'/1',d:'Sat, 05 Dec 2026 08:00:00 +0000'},{t:'Gold edges lower',l:url+'/2',d:'Sat, 05 Dec 2026 09:00:00 +0000'}]))};
 const r=new MarketNews({fetchFn,feeds:[feedsAB[0]],now:()=>now});
 const a=await r.read();assert.equal(calls,1);assert.equal(a.items[0].title,'Gold edges lower');
 now+=299000;await r.read();assert.equal(calls,1,'served from cache');
 await r.read({refresh:true});assert.equal(calls,2,'refresh after 30 s allowed');
 await r.read({refresh:true});assert.equal(calls,2,'refresh throttled within 30 s');
 assert.deepEqual((await r.read({category:'gold'})).items.map(x=>x.category),['Gold']);
 assert.equal((await r.read({q:'bitcoin'})).items.length,1);
 assert.equal((await r.read({limit:1})).items.length,1);
 now+=NEWS_TTL_MS+1;fail=true;const s=await r.read();assert.equal(s.stale,true);assert.equal(s.items.length,2);
 const dead=new MarketNews({fetchFn:async()=>res('',500),feeds:[feedsAB[0]]});
 await assert.rejects(dead.read(),e=>e.status===502);
 await assert.rejects(new MarketNews({enabled:false,fetchFn:()=>{throw Error('no')}}).read(),e=>e.status===503);
});

test('relative time and meta line in id-ID',()=>{
 const t=Date.UTC(2026,11,5,8,33)/1000;
 assert.equal(formatRelativeTime(t,(t+20)*1000),'baru saja');
 assert.equal(formatRelativeTime(t,(t+5*60)*1000),'5 menit lalu');
 assert.equal(formatRelativeTime(t,(t+2*3600+5)*1000),'2 jam lalu');
 assert.equal(formatRelativeTime(t,(t+2*86400)*1000),null);
 assert.equal(formatNewsMeta(t,'FXStreet',{timeZone:'Asia/Makassar',now:(t+300)*1000,category:'Forex'}),'5 menit lalu · 16.33 · FXStreet · Forex');
 assert.equal(formatNewsMeta(t,'FXStreet',{timeZone:'UTC',now:(t+3*86400)*1000}),'08.33 · 5 Des · FXStreet');
});

test('routes: /api/news on server and edge, /api/market/news alias, frontend never fetches RSS directly',()=>{
 for(const f of ['server/index.mjs','edge/worker.mjs']){const s=read(f);assert.ok(s.includes("'/api/news'"),f);assert.ok(s.includes("'/api/market/news'"),f);assert.match(s,/MarketNews/)}
 assert.match(read('edge/worker.mjs'),/path!=='\/api\/news'/);
 assert.match(read('src/market.js'),/\/api\/news\?/);
 for(const f of ['src/market.js','src/app.js','src/mobile-explore.js'])for(const feed of MARKET_NEWS_FEEDS)assert.ok(!read(f).includes(feed.url),f+' '+feed.url);
 assert.deepEqual(MARKET_NEWS_FEEDS.map(f=>f.id),['fxstreet','forexlive','cointelegraph','coindesk','marketwatch','cnbcindonesia','antara']);
 assert.doesNotMatch(read('server/market-news.mjs'),/Math\.random|fast-xml-parser|rss-parser/);
});
