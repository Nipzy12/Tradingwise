// Market news service: public RSS/Atom feeds (no API keys), parsed by a small built-in XML reader.
// Shared by the Node server and the Cloudflare worker (no npm deps, no Node-only APIs).
// Only headline, short plain-text summary, link, source, time, category and an optional image URL are
// kept; articles always open on the publisher's site. Nothing is synthesized: when every feed fails and
// there is no cached copy the reader throws (HTTP 502) and the UI shows its existing error/"Belum tersedia" state.

export const NEWS_TTL_MS=300000;          // 5 min shared cache (rate-limit protection)
export const NEWS_TIMEOUT_MS=5000;        // per source
export const NEWS_REFRESH_MIN_MS=30000;   // ?refresh=1 re-fetches at most once per 30 s
export const NEWS_DEFAULT_LIMIT=30;
export const NEWS_MAX_LIMIT=100;
export const NEWS_CATEGORIES=Object.freeze(['Forex','Gold','Crypto','Energy','Macro']);
export const NEWS_USER_AGENT='Mozilla/5.0 (compatible; Tradingwise/1.0; RSS reader; +https://github.com/Nipzy12/Tradingwise)';

export const MARKET_NEWS_FEEDS=Object.freeze([
 {id:'fxstreet',source:'FXStreet',url:'https://www.fxstreet.com/rss/news',home:'https://www.fxstreet.com/news',category:'Forex'},
 // forexlive.com/feed/news now redirects to investinglive.com (the site's new name); fetch follows the redirect.
 {id:'forexlive',source:'investingLive (ex-ForexLive)',url:'https://www.forexlive.com/feed/news',home:'https://investinglive.com',category:'Forex'},
 {id:'cointelegraph',source:'Cointelegraph',url:'https://cointelegraph.com/rss',home:'https://cointelegraph.com',category:'Crypto'},
 {id:'coindesk',source:'CoinDesk',url:'https://www.coindesk.com/arc/outboundfeeds/rss/',home:'https://www.coindesk.com',category:'Crypto'},
 {id:'marketwatch',source:'MarketWatch',url:'https://feeds.marketwatch.com/marketwatch/topstories/',home:'https://www.marketwatch.com',category:'Macro'},
 {id:'cnbcindonesia',source:'CNBC Indonesia',url:'https://www.cnbcindonesia.com/market/rss',home:'https://www.cnbcindonesia.com/market',category:'Macro'},
 {id:'antara',source:'ANTARA',url:'https://www.antaranews.com/rss/ekonomi-finansial.xml',home:'https://www.antaranews.com/ekonomi/finansial',category:'Macro'}
]);

// ---------- tiny XML helpers ----------
const ENTITIES={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',hellip:'…',mdash:'—',ndash:'–',rsquo:'’',lsquo:'‘',rdquo:'”',ldquo:'“'};
export function decodeXmlEntities(s){return String(s??'').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(m,e)=>{if(e[0]==='#'){const n=e[1]==='x'||e[1]==='X'?parseInt(e.slice(2),16):parseInt(e.slice(1),10);return Number.isFinite(n)&&n>0&&n<0x110000?String.fromCodePoint(n):''}return ENTITIES[e.toLowerCase()]??m})}
const esc=n=>n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const unCdata=v=>String(v).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1');
// Inner text of the first <name>…</name> (CDATA unwrapped, entities NOT decoded). Exact tag name, so
// <title> never matches <media:title>.
export function xmlTag(block,name){const m=new RegExp('<'+esc(name)+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+esc(name)+'>','i').exec(block);return m?unCdata(m[1]).trim():''}
const attrs=tagText=>{const out={};for(const m of tagText.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g))out[m[1].toLowerCase()]=decodeXmlEntities(m[3]??m[4]??'');return out};
const openTags=(block,name)=>[...block.matchAll(new RegExp('<'+esc(name)+'(\\s[^>]*?)?\\/?>','gi'))].map(m=>attrs(m[1]||''));

// HTML -> plain text: decode (descriptions are often entity-escaped HTML), drop tags/scripts, decode again.
export function stripHtml(s,max=280){
 let v=decodeXmlEntities(unCdata(s));
 v=v.replace(/<(script|style)[\s\S]*?<\/\1>/gi,' ').replace(/<br\s*\/?>|<\/(p|li|div|h\d)>/gi,' ').replace(/<[^>]*>/g,' ');
 v=decodeXmlEntities(v).replace(/\s+/g,' ').trim();
 if(max&&v.length>max){const cut=v.slice(0,max-1),sp=cut.lastIndexOf(' ');v=(sp>max*0.6?cut.slice(0,sp):cut).replace(/[\s,.;:–-]+$/,'')+'…'}
 return v;
}
const httpsUrl=u=>{const v=String(u||'').trim();return /^https:\/\/[^\s"'<>]+$/i.test(v)?v.slice(0,800):''};
const httpUrl=u=>{const v=String(u||'').trim();return /^https?:\/\/[^\s"'<>]+$/i.test(v)?v.slice(0,800):''};

// Image: media:content / media:thumbnail / image enclosure / first <img> in the HTML body. https only.
export function extractImage(block){
 for(const a of openTags(block,'media:content')){const u=httpsUrl(a.url);if(u&&(a.medium==='image'||/^image\//i.test(a.type||'')||/\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(u)))return u}
 for(const a of openTags(block,'media:thumbnail')){const u=httpsUrl(a.url);if(u)return u}
 for(const a of openTags(block,'enclosure')){const u=httpsUrl(a.url);if(u&&(/^image\//i.test(a.type||'')||/\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(u)))return u}
 for(const html of [xmlTag(block,'description'),xmlTag(block,'content:encoded'),xmlTag(block,'content'),xmlTag(block,'summary')]){
  const m=/<img\b[^>]*?\bsrc\s*=\s*("([^"]+)"|'([^']+)')/i.exec(decodeXmlEntities(html));const u=m&&httpsUrl(decodeXmlEntities(m[2]||m[3]));if(u)return u;
 }
 return null;
}

// ---------- categories ----------
const KEYWORDS={
 Gold:/\b(gold|xau|xauusd|bullion|emas|precious metals?|silver|xag|perak)\b/i,
 Crypto:/\b(bitcoin|btc|ethereum|ether|eth|crypto|cryptocurrenc(y|ies)|kripto|stablecoins?|blockchain|solana|xrp|altcoins?|defi|nft|binance|coinbase|web3|tokens?)\b/i,
 Energy:/\b(oil|crude|brent|wti|opec\+?|natural gas|lng|minyak|gasoline)\b/i,
 Forex:/(\b[A-Z]{3}\/[A-Z]{3}\b)|\b(forex|fx|dollar|usd|dxy|yen|euro|eur|pound|sterling|gbp|franc|aussie|loonie|kiwi|yuan|rupiah|currenc(y|ies)|kurs)\b/i,
 Macro:/\b(fed|fomc|ecb|boj|boe|rba|central bank|inflation|cpi|ppi|pce|gdp|rates?|rate hikes?|rate cuts?|payrolls?|nfp|jobs|unemployment|tariffs?|treasur(y|ies)|yields?|bonds?|recession|economy|economic|stocks?|equit(y|ies)|s&p|nasdaq|dow|wall street|inflasi|suku bunga|ekonomi|saham|ihsg|bi rate|apbn)\b/i
};
// Default = the feed's category; a title that clearly names a specific asset class (gold, crypto, energy)
// overrides a broad feed default (forex, macro). A crypto feed's "Bitcoin vs gold" stays Crypto.
const SPECIFIC=['Gold','Crypto','Energy'];
export function categorize(title,fallback='Macro'){
 const t=String(title||'');
 if(SPECIFIC.includes(fallback)&&KEYWORDS[fallback].test(t))return fallback;
 for(const c of SPECIFIC)if(KEYWORDS[c].test(t))return c;
 if(KEYWORDS[fallback]?.test(t))return fallback;
 for(const c of ['Forex','Macro'])if(KEYWORDS[c].test(t))return c;
 return NEWS_CATEGORIES.includes(fallback)?fallback:'Macro';
}

// ---------- RSS 2.0 + Atom parser ----------
const hash=s=>{let h=2166136261;for(const ch of String(s)){h^=ch.codePointAt(0);h=Math.imul(h,16777619)>>>0}return h.toString(36)};
export function parseFeed(xml,{source='',feedId='',category='Macro',limit=40}={}){
 const text=String(xml||''),out=[];
 const atom=!/<item[\s>]/i.test(text)&&/<entry[\s>]/i.test(text);
 const re=atom?/<entry[\s>][\s\S]*?<\/entry>/gi:/<item[\s>][\s\S]*?<\/item>/gi;
 for(const m of text.matchAll(re)){
  const block=m[0];
  const title=stripHtml(xmlTag(block,'title'),240);
  let url='';
  if(atom){const links=openTags(block,'link');url=httpUrl((links.find(a=>!a.rel||a.rel==='alternate')||links[0]||{}).href)}
  if(!url)url=httpUrl(decodeXmlEntities(xmlTag(block,'link')));
  if(!url){const g=decodeXmlEntities(xmlTag(block,'guid'));if(/^https?:\/\//i.test(g))url=httpUrl(g)}
  const when=[xmlTag(block,'pubDate'),xmlTag(block,'published'),xmlTag(block,'updated'),xmlTag(block,'dc:date'),xmlTag(block,'atom:updated')].map(v=>Date.parse(decodeXmlEntities(v).trim())).find(Number.isFinite);
  if(!title||!url||!Number.isFinite(when))continue;
  const summary=stripHtml(xmlTag(block,'description')||xmlTag(block,'summary')||xmlTag(block,'content:encoded')||xmlTag(block,'content'),280);
  const published=Math.floor(when/1000);
  out.push({id:(feedId||'n')+':'+hash(url),title,summary:summary&&summary!==title?summary:'',url,link:url,source,feed:feedId,
   published,publishedAt:new Date(published*1000).toISOString(),category:categorize(title,category),imageUrl:extractImage(block)});
  if(out.length>=limit)break;
 }
 return out;
}

// ---------- dedupe ----------
const STOP=new Set('a an the and or of to in on for at by with from as is are was be after amid over vs v its it this that new says said yang dan di ke dari untuk pada dengan ini itu akan jadi'.split(' '));
export function titleTokens(title){return String(title||'').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu,' ').split(' ').filter(w=>w&&!STOP.has(w))}
export function similarTitles(a,b){
 const A=titleTokens(a),B=titleTokens(b);if(!A.length||!B.length)return false;
 const ja=A.join(' '),jb=B.join(' ');if(ja===jb)return true;
 if(Math.min(A.length,B.length)>=4&&(ja.includes(jb)||jb.includes(ja)))return true;
 const sa=new Set(A),sb=new Set(B);let inter=0;for(const w of sa)if(sb.has(w))inter++;
 return inter/(sa.size+sb.size-inter)>=0.8;
}
const completeness=x=>(x.summary?1:0)+(x.imageUrl?1:0);
// Newest first; a near-duplicate headline keeps the more complete copy (summary/image), then the newer one.
export function dedupeNews(items){
 const sorted=[...items].sort((a,b)=>b.published-a.published),out=[];
 for(const x of sorted){
  const i=out.findIndex(y=>y.url===x.url||similarTitles(y.title,x.title));
  if(i<0){out.push(x);continue}
  if(completeness(x)>completeness(out[i]))out[i]={...x,published:Math.max(x.published,out[i].published),publishedAt:new Date(Math.max(x.published,out[i].published)*1000).toISOString()};
 }
 return out.sort((a,b)=>b.published-a.published);
}

// ---------- fetching ----------
export async function fetchFeedText(url,fetchFn=fetch,timeoutMs=NEWS_TIMEOUT_MS){
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),timeoutMs);
 try{
  const res=await fetchFn(url,{signal:ctl.signal,redirect:'follow',headers:{accept:'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5','user-agent':NEWS_USER_AGENT}});
  if(!res.ok)throw Object.assign(Error('HTTP '+res.status),{kind:'error'});
  const text=await res.text();
  if(text.length>3_000_000)throw Object.assign(Error('Feed too large'),{kind:'error'});
  if(!/<(rss|feed|rdf:RDF|channel)[\s>]/i.test(text))throw Object.assign(Error('Not an RSS/Atom feed'),{kind:'error'});
  return text;
 }catch(e){if(e?.name==='AbortError'||ctl.signal.aborted)throw Object.assign(Error('timeout '+timeoutMs/1000+' s'),{kind:'timeout'});throw e}
 finally{clearTimeout(timer)}
}

export class MarketNews{
 constructor({fetchFn=fetch,feeds=MARKET_NEWS_FEEDS,ttlMs=NEWS_TTL_MS,timeoutMs=NEWS_TIMEOUT_MS,refreshMinMs=NEWS_REFRESH_MIN_MS,enabled=true,now=()=>Date.now()}={}){
  Object.assign(this,{fetchFn,feeds,ttlMs,timeoutMs,refreshMinMs,enabled,now});this.cache=null;this.pending=null;this.lastFetch=0;
 }
 async load(){
  this.lastFetch=this.now();
  const results=await Promise.allSettled(this.feeds.map(f=>fetchFeedText(f.url,this.fetchFn,this.timeoutMs).then(x=>parseFeed(x,{source:f.source,feedId:f.id,category:f.category}))));
  const sources={},errors={},fetched={},all=[];
  results.forEach((r,i)=>{const f=this.feeds[i];
   if(r.status==='fulfilled'){sources[f.source]=r.value.length?'ok':'error';fetched[f.source]=r.value.length;if(!r.value.length)errors[f.source]='Feed kosong';all.push(...r.value)}
   else{sources[f.source]=r.reason?.kind==='timeout'?'timeout':'error';fetched[f.source]=0;errors[f.source]=String(r.reason?.message||r.reason).slice(0,160)}
  });
  if(!all.length){
   // Stale copy: retry the feeds after 60 s instead of on every request.
   if(this.cache)return this.cache={...this.cache,at:this.now()-this.ttlMs+60000,stale:true,sources,errors};
   throw Object.assign(Error('Semua feed berita gagal dimuat'),{status:502,errors});
  }
  const items=dedupeNews(all);
  return this.cache={at:this.now(),dataAt:this.now(),items,sources,errors,fetched,total:all.length,stale:false};
 }
 async read({limit,category,q,refresh=false}={}){
  if(!this.enabled)throw Object.assign(Error('Berita dimatikan di server (NEWS_FEEDS=off)'),{status:503});
  const n=Math.max(1,Math.min(NEWS_MAX_LIMIT,Math.trunc(Number(limit))||NEWS_DEFAULT_LIMIT));
  const fresh=this.cache&&this.now()-this.cache.at<this.ttlMs;
  const forced=refresh&&this.now()-this.lastFetch>=this.refreshMinMs;
  if(!fresh||forced){this.pending??=this.load().finally(()=>{this.pending=null});await this.pending}
  const c=this.cache;
  let items=c.items;
  const cat=NEWS_CATEGORIES.find(x=>x.toLowerCase()===String(category||'').toLowerCase());
  if(cat)items=items.filter(x=>x.category===cat);
  const query=String(q||'').trim().toLowerCase().slice(0,80);
  if(query)items=items.filter(x=>(x.title+' '+x.summary+' '+x.source).toLowerCase().includes(query));
  const categories={};for(const x of c.items)categories[x.category]=(categories[x.category]||0)+1;
  const updatedAt=Math.floor((c.dataAt??c.at)/1000);
  return {items:items.slice(0,n),updatedAt,stale:!!c.stale,errors:c.errors,
   sources:this.feeds.map(f=>({source:f.source,home:f.home,status:c.sources[f.source]||'error'})),
   meta:{sources:c.sources,errors:c.errors,counts:{fetched:c.fetched||{},total:c.total||c.items.length,afterDedupe:c.items.length,matching:items.length,categories},updatedAt,cacheSeconds:Math.round(this.ttlMs/1000),stale:!!c.stale}};
 }
}
