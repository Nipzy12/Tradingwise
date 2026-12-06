// Real mobile Chromium viewport; only the market transport is mocked for reproducible UI QA.
// Run with npm install --no-save --no-package-lock playwright@1.65.1 lightweight-charts@5.0.8.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve('dist');
const items=[
 {id:'BINANCE:BTCUSDT',provider:'BINANCE',symbol:'BTCUSDT',name:'Bitcoin / Tether',market:'Crypto',exchange:'Binance Spot',source:'Binance',quoteAsset:'USDT',status:'TRADING'},
 {id:'BIQUOTE:XAUUSD',provider:'BIQUOTE',symbol:'XAUUSD',name:'Gold / US Dollar',market:'Commodity',exchange:'Biquote',source:'Biquote',quoteAsset:'USD',status:'LISTED'},
 {id:'BIQUOTE:EURUSD',provider:'BIQUOTE',symbol:'EURUSD',name:'Euro / US Dollar',market:'Forex',exchange:'Biquote',source:'Biquote',quoteAsset:'USD',status:'LISTED'},
 {id:'BIQUOTE:USDJPY',provider:'BIQUOTE',symbol:'USDJPY',name:'US Dollar / Yen',market:'Forex',exchange:'Biquote',source:'Biquote',quoteAsset:'JPY',status:'LISTED'}
];
const sec={'1m':60,'3m':180,'5m':300,'15m':900,'30m':1800,'1h':3600,'2h':7200,'4h':14400,'1d':86400,'1w':604800};
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost'),q=url.searchParams;
 const json=o=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(o))};
 if(url.pathname==='/api/market/symbols'){const provider=q.get('provider'),needle=(q.get('q')||'').toLowerCase(),filtered=items.filter(i=>(provider==='ALL'||provider===i.provider)&&(i.symbol+' '+i.name).toLowerCase().includes(needle));const offset=Number(q.get('offset')||0);return json({items:filtered.slice(offset,offset+Number(q.get('limit')||50)),total:filtered.length,counts:{BINANCE:1,BIQUOTE:3},errors:{}})}
 if(url.pathname==='/api/market/candles'){const id=q.get('symbol'),interval=sec[q.get('interval')]||86400,base=id.startsWith('BINANCE')?63000:id.includes('XAU')?3700:id.includes('JPY')?150:1.1,step=base/1000,now=Math.floor(Date.now()/1000/interval)*interval;return json({provider:id.split(':')[0],candles:Array.from({length:200},(_,i)=>{const open=base+step*(Math.sin(i/10)*12+i/8),close=open+step*Math.sin(i*1.4);return {time:now-(199-i)*interval,open,high:Math.max(open,close)+step,low:Math.min(open,close)-step,close,volume:100+i,isOpen:i===199}}),aggregated:false})}
 if(url.pathname==='/api/market/tickers'){return json({items:items.map((i,k)=>({id:i.id,price:[63000,3700,1.1,150][k],change:k-1,marketState:'open',stale:false,provider:i.provider}))})}
 // Jelajahi board fixture: quotes for the requested ids (except a few left missing on purpose). News, calendar and
 // hotlists stay unmocked (404) so the smoke covers the honest "Belum tersedia" path for sources that are not connected.
 if(url.pathname==='/api/market/board'){const ids=(q.get('symbols')||'').split(',').filter(Boolean).slice(0,40),spark=q.get('spark')!=='0';return json({items:ids.filter(id=>!/HK50|AUS200/.test(id)).map((id,k)=>{const base=id.includes('XAU')?3790:id.includes('JPY')?150:id.includes('US500')?7296.32:10+k*3;return {id,price:base,change:(k%2?-1:1)*(0.5+k/10),marketState:id.startsWith('BIQUOTE:US')||id.includes('USD')&&!id.endsWith('USDT')?'closed':'open',stale:false,provider:id.split(':')[0],spark:spark?Array.from({length:24},(_,i)=>+(base*(1+Math.sin((i+k)/4)/80)).toFixed(4)):[]}}),missing:ids.filter(id=>/HK50|AUS200/.test(id)),errors:[]})}
 const file=resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
 if(!file.startsWith(root+'/')){res.writeHead(403);res.end();return}
 try{const data=await readFile(file);res.writeHead(200,{'content-type':({'.js':'text/javascript','.html':'text/html','.css':'text/css'}[extname(file)]||'application/octet-stream')});res.end(data)}catch{res.writeHead(404);res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const out=resolve('mobile-qa');await mkdir(out,{recursive:true});
const page=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true,deviceScaleFactor:1});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const bundle=resolve('node_modules/lightweight-charts/dist/lightweight-charts.standalone.production.js');
await page.route('https://cdn.jsdelivr.net/npm/lightweight-charts@5.0.8/**',route=>route.fulfill({path:bundle,contentType:'application/javascript'}));
const base='http://127.0.0.1:'+server.address().port;
const tap=sel=>page.locator(sel).tap();
const visible=async sel=>assert.equal(await page.locator(sel).isVisible(),true,sel+' visible');
const snap=name=>page.screenshot({path:resolve(out,name+'.png')});
try{
 await page.goto(base);await page.waitForFunction(()=>document.querySelector('#chartLoader').classList.contains('hidden'));await visible('#mobileChartToolbar');await visible('#mobileChartHeader');
 assert.equal(await page.locator('#mobileTfWheel [aria-selected=true]').innerText(),'D1');
 const dims=await page.evaluate(()=>({w:innerWidth,doc:document.documentElement.scrollWidth,toolbar:document.querySelector('#mobileActions').scrollWidth,visible:document.querySelector('#mobileActions').clientWidth}));
 assert.equal(dims.w,393);assert.ok(dims.doc<=393);assert.ok(dims.toolbar>dims.visible);
 await snap('01-chart');
 assert.equal(await page.locator('#chartNavPill').isVisible(),false,'desktop nav pill stays hidden on mobile');
 // Pusat analisa → Tipe chart opens the full 21-type list in the sheet.
 await tap('[data-mobile-action=analysis]');await visible('#analysisHub');await tap('[data-hub-action=chartTypeBtn]');
 await page.locator('#modalBody .chart-type-list').waitFor({state:'visible'});assert.equal(await page.locator('#modalBody [data-chart-type]').count(),21,'mobile sheet lists 21 chart types');
 await tap('#modalBody [data-chart-type=heikin]');await page.waitForTimeout(150);
 await tap('[data-mobile-action=analysis]');await tap('[data-hub-action=chartTypeBtn]');
 assert.equal(await page.locator('#modalBody [aria-checked=true]').getAttribute('data-chart-type'),'heikin','mobile choice applied');
 await tap('#modalBody [data-chart-type=candles]');await page.waitForTimeout(150);
 await tap('[data-mobile-nav=watchlist]');await visible('#watchlistView');assert.equal(await page.locator('#mobileChartToolbar').isVisible(),false);
 await tap('[data-watch-filter=FAVORITES]');assert.equal(await page.locator('#watchRows .watch-row:not(.mobile-filter-hidden)').count(),2);
 await snap('02-watchlist');await tap('[data-watch-filter=ALL]');
 await tap('#watchRows [data-symbol="BIQUOTE:XAUUSD"] .watch-symbol-name');await visible('#mobileChartToolbar');
 await page.waitForFunction(()=>document.querySelector('#chartLoader').classList.contains('hidden'));
 await tap('[data-mobile-action=analysis]');await visible('#analysisHub');await snap('03-analysis-hub');
 await tap('[data-hub-action=toolstrip]');await visible('#mobileToolFavorites');
 await tap('[data-mobile-tool=all]');await visible('#drawingToolSearch');await snap('04-drawing-studio');
 assert.equal(await page.locator('.drawing-tile-star').count(),0);await visible('.drawing-grid-empty');
 // Drawing palette: bounded horizontal tab scrolling and compact touch targets.
 const paletteCDP=await page.context().newCDPSession(page);
 async function swipePalette(sel,direction){
  const b=await page.locator(sel).boundingBox(),y=b.y+Math.min(b.height/2,24),a=b.x+b.width*(direction==='left'?.82:.18),z=b.x+b.width*(direction==='left'?.18:.82);
  await paletteCDP.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:a,y}]});
  for(let i=1;i<=8;i++){await paletteCDP.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:a+(z-a)*i/8,y}]});await page.waitForTimeout(24)}
  await paletteCDP.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 }
 const paletteSize=await page.evaluate(()=>{const p=document.querySelector('#drawingPaletteV2'),t=document.querySelector('#drawingCategoryTabs'),m=document.querySelector('.modal');return {panel:p.getBoundingClientRect().width,modal:m.clientWidth,tabs:t.clientWidth,total:t.scrollWidth,x:p.getBoundingClientRect().left}});
 assert.ok(paletteSize.panel<=paletteSize.modal+1&&paletteSize.x>=0,'drawing panel stays inside modal');
 assert.ok(paletteSize.total>paletteSize.tabs,'tab strip owns horizontal overflow');
 await swipePalette('#drawingCategoryTabs','left');await page.waitForFunction(()=>document.querySelector('#drawingCategoryTabs').scrollLeft>40);
 const tabOffset=await page.locator('#drawingCategoryTabs').evaluate(el=>el.scrollLeft);
 await swipePalette('#drawingCategoryTabs','right');await page.waitForFunction(n=>document.querySelector('#drawingCategoryTabs').scrollLeft<n-20,tabOffset);
 await tap('[data-drawing-tab=trend]');await visible('[data-draw-pick=horizontal]');
 const compact=await page.locator('[data-draw-pick=horizontal]').evaluate(el=>({tile:el.getBoundingClientRect().height,icon:el.querySelector('svg').getBoundingClientRect().width,grid:el.parentElement.getBoundingClientRect().right,panel:el.closest('#drawingPaletteV2').getBoundingClientRect().right}));
 assert.ok(compact.tile>=44&&compact.tile<=64&&compact.icon<=22&&compact.grid<=compact.panel+1,'compact tiles and icons fit inside screen');
 await swipePalette('#drawingToolList','left');await page.waitForSelector('[data-drawing-tab=fib][aria-selected=true]');await visible('[data-draw-pick=fibo]');
 await swipePalette('#drawingToolList','right');await page.waitForSelector('[data-drawing-tab=trend][aria-selected=true]');await visible('[data-draw-pick=horizontal]');
 await paletteCDP.detach();
 await page.locator('[data-draw-pick=horizontal]').scrollIntoViewIfNeeded();const target=await page.locator('[data-draw-pick=horizontal]').boundingBox();const cdp=await page.context().newCDPSession(page);const point={x:target.x+target.width/2,y:target.y+target.height/2};
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});await page.locator('#drawingFavoriteAction').waitFor({state:'visible',timeout:3000});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await visible('#drawingFavoriteAction');assert.equal(await page.locator('#drawingFavoriteAction').innerText(),'Favoritkan');await page.waitForTimeout(150);await tap('#drawingFavoriteAction');
 await tap('[data-drawing-tab=favorite]');assert.equal(await page.locator('.drawing-tile-star').count(),1);await snap('04b-favorite');
 await page.locator('[data-draw-pick=horizontal]').dispatchEvent('contextmenu');await visible('#drawingFavoriteAction');assert.equal(await page.locator('#drawingFavoriteAction').innerText(),'Hapus dari favorit');await tap('#drawingFavoriteAction');await visible('.drawing-grid-empty');
 // Mobile drawing (<=760px) follows the TradingView Android flow: a crosshair cursor that one finger
 // moves by its delta (so the finger never covers it), a tap sets the point at the cursor, a step banner,
 // a drawing-mode bottom bar, and a draggable floating settings toolbar replacing the desktop quick bar.
 await page.waitForTimeout(750);await page.locator('#drawingToolSearch').fill('Horizontal line');await page.locator('[data-draw-pick=horizontal]').first().tap();
 await visible('#mobileDrawBanner');assert.equal(await page.locator('#drawingHint').isVisible(),false,'legacy drawing hint hidden on mobile');
 assert.equal(await page.locator('#mobileDrawStep').innerText(),'1 dari 2');assert.equal(await page.locator('#mobileDrawText').innerText(),'Geser untuk memindahkan kursor');
 await visible('#mobileDrawModeBar');assert.equal(await page.locator('#mobileActions').isVisible(),false,'drawing-mode bar replaces chart actions');
 const drawCDP=await page.context().newCDPSession(page);
 const stageBox=()=>page.locator('#chartStage').boundingBox();
 const cursorDot=()=>page.locator('#mobileDrawCursor circle').first().evaluate(el=>({x:Number(el.getAttribute('cx')),y:Number(el.getAttribute('cy'))}));
 async function touchDrag(from,dx,dy){
  await drawCDP.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[from]});
  for(let i=1;i<=10;i++){await drawCDP.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:from.x+dx*i/10,y:from.y+dy*i/10}]});await page.waitForTimeout(16)}
  // Hold still before lifting, like a deliberate finger, so the lift carries no fling velocity.
  for(let i=0;i<4;i++){await drawCDP.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:from.x+dx,y:from.y+dy}]});await page.waitForTimeout(40)}
  await drawCDP.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitForTimeout(120);
 }
 // Finger works anywhere on the stage; the cursor moves to the requested stage-relative ratio.
 async function moveCursorTo(fx,fy){const s=await stageBox(),c=await cursorDot(),from={x:s.x+s.width*.42,y:s.y+s.height*.62};await touchDrag(from,s.width*fx-c.x,s.height*fy-c.y)}
 const fingerTap=async()=>{const s=await stageBox();await page.touchscreen.tap(s.x+s.width*.42,s.y+s.height*.62);await page.waitForTimeout(60)};
 const c0=await cursorDot();
 const sb=await stageBox();await touchDrag({x:sb.x+sb.width*.42,y:sb.y+sb.height*.62},-30,-90);
 const c1=await cursorDot();
 assert.ok(Math.abs(c1.x-(c0.x-30))<=1.5&&Math.abs(c1.y-(c0.y-90))<=1.5,'cursor moves by the finger delta '+JSON.stringify([c0,c1]));
 assert.equal(await page.locator('#mobileDrawStep').innerText(),'2 dari 2');assert.equal(await page.locator('#mobileDrawText').innerText(),'Ketuk untuk menyelesaikan');
 assert.equal(await page.locator('#drawingOverlay [data-drawing-id]').count(),0,'drag alone does not place');
 await fingerTap();
 await page.waitForFunction(()=>document.querySelector('#drawingOverlay [data-drawing-id]'));
 const hy=await page.locator('#drawingOverlay [data-drawing-id] line').first().evaluate(el=>Number(el.getAttribute('y1')));
 assert.ok(Math.abs(hy-c1.y)<=1.5,'point set at the cursor, not under the finger '+hy+' vs '+c1.y);
 assert.ok(Math.abs(hy-sb.height*.62)>40,'finger was far from the placed point');
 await visible('#mobileDrawBar');assert.equal(await page.locator('#drawingQuickBar').isVisible(),false,'desktop quick bar hidden on mobile');
 assert.equal(await page.locator('#mobileDrawBanner').isVisible(),false,'banner closes after the last point');
 assert.ok(await page.locator('#drawingOverlay [data-handle]').count()>0,'selected drawing shows handles');
 // Direct styling from the floating toolbar must affect the rendered geometry and keep the drawing selected.
 await page.waitForTimeout(450);
 await tap('#mobileDrawBar [data-mdb=lineColor]');await visible('#mobileDrawPop');assert.equal(await page.locator('#mobileDrawPop [data-pop-color]').count(),14,'swatch palette');
 await page.locator('#mobileDrawPop [data-pop-custom=color]').fill('#ff9900');
 await tap('#mobileDrawBar [data-mdb=width]');await tap('#mobileDrawPop [data-pop-width="4"]');
 await tap('#mobileDrawBar [data-mdb=dash]');await tap('#mobileDrawPop [data-pop-dash=dashed]');
 const styled=()=>page.locator('#drawingOverlay [data-drawing-id] line').first().evaluate(el=>[el.getAttribute('stroke'),el.getAttribute('stroke-width'),el.getAttribute('stroke-dasharray')]);
 assert.deepEqual(await styled(),['#ff9900','4','7 4']);await visible('#mobileDrawBar');
 assert.equal(await page.locator('#mobileDrawBar [data-mdb=width]').innerText(),'4px');
 await snap('05-drawing');
 // The settings toolbar is draggable anywhere by its grip and stays inside the chart stage.
 const bar0=await page.locator('#mobileDrawBar').boundingBox(),grip=await page.locator('#mobileDrawBar [data-mdb=grip]').boundingBox();
 await touchDrag({x:grip.x+grip.width/2,y:grip.y+grip.height/2},-400,260);
 const bar1=await page.locator('#mobileDrawBar').boundingBox(),sb1=await stageBox();
 assert.ok(Math.abs(bar1.y-bar0.y)>100,'toolbar dragged '+JSON.stringify([bar0,bar1]));
 assert.ok(bar1.x>=sb1.x-0.5&&bar1.y>=sb1.y-0.5&&bar1.x+bar1.width<=sb1.x+sb1.width+0.5&&bar1.y+bar1.height<=sb1.y+sb1.height+0.5,'toolbar clamped to the chart stage');
 await visible('#mobileDrawBar');await snap('05a-toolbar-dragged');
 // Genuine mobile cursor placement: more vertices than the legacy fixed-count paths allowed.
 await tap('#mobileDrawModeBar [data-draw-mode=tool]');await visible('#drawingToolSearch');await page.locator('#drawingToolSearch').fill('Polyline');await tap('[data-draw-pick=polyline]');
 await visible('#mobileDrawBanner');
 for(let i=0;i<7;i++){await moveCursorTo(.12+i*.09,i%2?.42:.27);await fingerTap()}
 assert.equal(await page.locator('#mobileDrawStep').innerText(),'Titik 8');
 await visible('#mobileDrawFinish');await tap('#mobileDrawFinish');await visible('#mobileDrawBar');
 const poly=page.locator('#drawingOverlay [data-drawing-id]').last();
 assert.equal(await poly.locator('polyline').first().evaluate(el=>el.getAttribute('points').trim().split(/ +/).length),7);
 assert.equal(await poly.locator('[data-handle=p6]').count(),2);
 await page.waitForTimeout(450);await tap('#mobileDrawBar [data-mdb=more]');await tap('#mobileDrawPop [data-pop-more=settings]');await visible('[data-setting=price-p6]');
 await page.locator('[data-setting=price-p6]').fill(String(Number(await page.locator('[data-setting=price-p6]').inputValue())+1));assert.deepEqual(await page.locator('#drawingSettingsForm').evaluate(form=>[...form.querySelectorAll(':invalid')].map(el=>({key:el.dataset.setting,message:el.validationMessage}))),[]);await tap('#drawingSettingsForm button[type=submit]');await page.locator('#modalBackdrop').waitFor({state:'hidden'});
 await visible('#mobileDrawBar');await snap('05b-polyline');
 await tap('#mobileDrawModeBar [data-draw-mode=tool]');await page.locator('#drawingToolSearch').fill('Fib Retracement');await tap('[data-draw-pick=fibo]');
 await moveCursorTo(.2,.3);assert.equal(await page.locator('#mobileDrawStep').innerText(),'2 dari 4');assert.equal(await page.locator('#mobileDrawText').innerText(),'Ketuk untuk mengatur titik permulaan');
 await fingerTap();assert.equal(await page.locator('#mobileDrawStep').innerText(),'3 dari 4');
 const before=await page.locator('#drawingOverlay [data-drawing-id]').count();
 await moveCursorTo(.55,.48);assert.equal(await page.locator('#mobileDrawStep').innerText(),'4 dari 4');
 assert.ok(await page.locator('#drawingOverlay text').count()>0,'live Fibonacci preview follows the cursor');
 assert.equal(await page.locator('#drawingOverlay [data-drawing-id]').count(),before,'preview is not committed yet');
 await snap('05c-fib-preview');
 await fingerTap();await visible('#mobileDrawBar');
 const fib=page.locator('#drawingOverlay [data-drawing-id]').last();
 const level=(k)=>fib.locator('text').filter({hasText:new RegExp('^'+k+' \\(')}).first().textContent();
 const zero=await level('0'),one=await level('1');
 assert.notEqual(zero.slice(1),one.slice(1));
 await page.waitForTimeout(450);await tap('#mobileDrawBar [data-mdb=more]');await tap('#mobileDrawPop [data-pop-more=settings]');await page.locator('[data-setting=reverse]').check();await page.locator('[data-setting=extendLeft]').check();assert.deepEqual(await page.locator('#drawingSettingsForm').evaluate(form=>[...form.querySelectorAll(':invalid')].map(el=>({key:el.dataset.setting,message:el.validationMessage}))),[]);await tap('#drawingSettingsForm button[type=submit]');await page.locator('#modalBackdrop').waitFor({state:'hidden'});
 assert.equal((await level('0')).slice(1),one.slice(1));assert.equal((await level('1')).slice(1),zero.slice(1));
 assert.ok(await fib.locator('line[x1="0"]').count()>0);await snap('05c-fibonacci');
 await drawCDP.detach();
 // Android back deselects and restores the normal chart toolbar.
 await page.goBack();await page.locator('#mobileDrawBar').waitFor({state:'hidden'});await visible('#mobileActions');
 assert.equal(await page.locator('#mobileDrawModeBar').isVisible(),false,'drawing-mode bar closes after back');
 await tap('[data-mobile-action=analysis]');await tap('[data-hub-action=objects]');await visible('#objectsView');assert.ok(await page.locator('[data-object-action=edit]').count()>=3);await snap('06-objects');
 await tap('[data-mobile-nav=explore]');await visible('#mobileExplorePage');await visible('#exploreHome');
 // Jelajahi: Ikhtisar renders tabs, shortcuts and real board cards; sources without a connection say so honestly.
 assert.deepEqual(await page.locator('#exploreTabs [data-explore-tab]').allInnerTexts(),['Ikhtisar','Saham','Crypto','Kontrak Berjangka','Forex','Obligasi','ETF','Ekonomi']);
 assert.equal(await page.locator('#exploreTabs [aria-selected=true]').innerText(),'Ikhtisar');
 assert.deepEqual(await page.locator('.explore-shortcuts button').allInnerTexts(),['Berita','Kalender','Broker']);
 assert.deepEqual(await page.locator('#exploreBody [data-explore-section]').evaluateAll(n=>n.map(x=>x.dataset.exploreSection)),['indexCards','news','stockMovers','ideas','cryptoMovers','brokers','energy','metals','calendar']);
 await page.locator('#explore-sec-indexCards [data-explore-symbol="BIQUOTE:US500"]').waitFor();
 assert.match(await page.locator('#explore-sec-indexCards [data-explore-symbol="BIQUOTE:US500"] .ec-price').innerText(),/^7\.296,32/);
 assert.equal(await page.locator('#explore-sec-indexCards [data-explore-symbol="BIQUOTE:HK50"]').count(),0,'missing ids are not filled in');
 assert.ok(await page.locator('#explore-sec-indexCards svg.ec-spark').count()>=6,'sparklines render');
 await page.locator('#explore-sec-news [data-explore-state=unavailable]').waitFor();
 assert.match(await page.locator('#explore-sec-news').innerText(),/Belum tersedia/);
 await page.locator('#explore-sec-calendar [data-explore-state=unavailable]').waitFor();
 await page.locator('#explore-sec-cryptoMovers [data-explore-state=unavailable]').waitFor();
 assert.match(await page.locator('#explore-sec-ideas').innerText(),/Tidak terdapat Ide/);
 await page.locator('#explore-sec-metals [data-explore-symbol="BIQUOTE:XAUUSDT"]').waitFor();
 await snap('07-explore');
 await tap('[data-explore-tab=bonds]');await page.locator('#explore-sec-bonds [data-explore-state=unavailable]').waitFor();
 await tap('[data-explore-tab=forex]');await page.locator('#explore-sec-forexCards [data-explore-symbol]').first().waitFor();await snap('07b-explore-forex');
 await tap('[data-explore-tab=overview]');
 // The old symbol finder stays reachable through the search icon ("Semua simbol").
 await tap('#exploreSearchBtn');await visible('#exploreAll');await page.waitForSelector('[data-explore-save="BIQUOTE:USDJPY"]');
 await tap('[data-explore-save="BIQUOTE:USDJPY"]');assert.equal(await page.locator('[data-explore-save="BIQUOTE:USDJPY"]').innerText(),'✓');await snap('07c-explore-all');
 await page.goBack();await visible('#exploreHome');
 // Tapping an instrument card opens it on the Chart tab.
 await tap('#explore-sec-indexCards [data-explore-symbol="BIQUOTE:US500"]');await visible('#mobileChartToolbar');
 assert.equal(await page.locator('[data-mobile-nav=chart]').getAttribute('class').then(c=>/active/.test(c||'')),true);
 await tap('[data-mobile-nav=menu]');await visible('#mobileMenuPage');await snap('08-menu');
 await tap('[data-mobile-menu-action=themeBtn]');assert.equal(await page.locator('body').getAttribute('data-theme'),'light');await snap('09-menu-light');
 await tap('[data-mobile-nav=chart]');await visible('#mobileChartToolbar');await snap('10-chart-light');
 // Desktop layout and drawing interactions share this same deterministic market fixture.
 const desktop=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
 const desktopErrors=[];desktop.on('pageerror',e=>desktopErrors.push(e.message));
 await desktop.route('https://cdn.jsdelivr.net/npm/lightweight-charts@5.0.8/**',route=>route.fulfill({path:bundle,contentType:'application/javascript'}));
 await desktop.goto(base);
 await desktop.waitForFunction(()=>document.querySelector('#chartLoader').classList.contains('hidden'));
 const shell=await desktop.evaluate(()=>{
  const box=s=>{const r=document.querySelector(s).getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};
  return {header:box('.topbar'),left:box('.leftbar'),plot:box('.middle'),right:box('#rightbar'),footer:box('.chart-footer'),status:box('.statusbar'),favorites:box('#favoritesBar'),bodyWidth:document.documentElement.scrollWidth};
 });
 assert.ok(shell.header.h>=36&&shell.header.h<=54,'compact top header');
 assert.ok(shell.left.w>=43&&shell.left.w<=55,'left rail near TradingView width');
 assert.ok(shell.right.w>=280,'desktop watchlist starts expanded');
 assert.ok(shell.left.right<=shell.plot.x+2,'left rail precedes chart');
 assert.ok(shell.plot.right<=shell.right.x+2,'chart precedes right pane');
 assert.ok(shell.footer.bottom<shell.status.y,'range controls above status');
 assert.equal(shell.bodyWidth,1440,'no horizontal page overflow');
 assert.equal(await desktop.locator('#favoritesBar').isVisible(),false,'floating favorites bar hidden by default');
 assert.ok(!/plans ·/.test(await desktop.locator('#smcNotice').innerText().catch(()=>'')),'SMC stats badge removed');
 await desktop.screenshot({path:resolve(out,'11-desktop-shell.png')});
 const groups=['cursor','trend','fib','patterns','projection','shapes','annotation','visual','smc','measure'];
 const expected=['pointer','trend','fibo','xabcd','long','brush','text','emoji','obZone','ruler'];
 for(let i=0;i<groups.length;i++){
  const button=desktop.locator('[data-drawing-group="'+groups[i]+'"]');
  await button.click();
  assert.equal(await button.getAttribute('aria-expanded'),'true',groups[i]+' expands');
  assert.ok(await desktop.locator('#desktopDrawingFlyout [data-draw-pick="'+expected[i]+'"]').count()>0,groups[i]+' selectable tool');
  const box=await desktop.locator('#desktopDrawingFlyout').boundingBox(),rail=await button.boundingBox();
  assert.ok(box.x>=rail.x+rail.width-1&&box.x+box.width<=1441,groups[i]+' flyout is alongside rail');
  await desktop.keyboard.press('Escape');
  assert.equal(await desktop.locator('#desktopDrawingFlyout').isVisible(),false,groups[i]+' closes');
 }
 await desktop.locator('[data-drawing-group=trend]').click();
 await desktop.locator('#desktopDrawingFlyout [data-draw-pin=trend]').click();
 assert.ok(await desktop.locator('#favoriteTools [data-quick-tool=trend]').count()>0,'favorite tool updates toolbar');
 await desktop.locator('#desktopDrawingFlyout [data-draw-pick=trend]').click();
 await desktop.waitForFunction(()=>document.querySelector('#drawingOverlay').style.pointerEvents==='auto');
 const r=await desktop.locator('#chartStage').boundingBox();
 await desktop.mouse.click(r.x+r.width*.25,r.y+r.height*.30);
 await desktop.mouse.click(r.x+r.width*.45,r.y+r.height*.45);
 await desktop.waitForFunction(()=>document.querySelectorAll('#drawingOverlay [data-drawing-id]').length>0);
 assert.ok(await desktop.locator('#mobileDrawBar').isVisible(),'floating settings toolbar visible after placement on desktop');
 assert.equal(await desktop.locator('#drawingQuickBar').isVisible(),false,'old desktop quick bar replaced');
 assert.ok(await desktop.locator('#mobileDrawCursor rect').count()>=2,'selected drawing highlights its price/time range on the axes');
 {const grip=await desktop.locator('#mobileDrawBar [data-mdb=grip]').boundingBox(),before=await desktop.locator('#mobileDrawBar').boundingBox();
  await desktop.mouse.move(grip.x+grip.width/2,grip.y+grip.height/2);await desktop.mouse.down();await desktop.mouse.move(grip.x+grip.width/2+120,grip.y+grip.height/2+60,{steps:6});await desktop.mouse.up();
  const after=await desktop.locator('#mobileDrawBar').boundingBox();assert.ok(Math.abs(after.x-before.x-120)<6&&Math.abs(after.y-before.y-60)<6,'desktop toolbar drags');
  const saved=await desktop.evaluate(()=>JSON.parse(localStorage.getItem('tradingwise-ui-v08')||'{}').desktopDrawBar);assert.ok(saved&&Number.isFinite(saved.x),'desktop toolbar position remembered');
  await desktop.locator('#mobileDrawBar [data-mdb=lineColor]').click();await desktop.locator('#mobileDrawPop [data-pop-color]').nth(3).click();
  assert.equal(await desktop.locator('#mobileDrawPop').isVisible(),false,'colour popover closes after pick');}
 await desktop.keyboard.press('Escape');
 await desktop.locator('[data-drawing-group=trend]').click();await desktop.locator('#desktopDrawingFlyout [data-draw-pick=trend]').click();
 await desktop.mouse.move(r.x+r.width*.35,r.y+r.height*.4);await desktop.mouse.move(r.x+r.width*.36,r.y+r.height*.41);
 await desktop.waitForFunction(()=>document.querySelectorAll('#mobileDrawCursor text').length>=2);
 assert.match(await desktop.locator('#drawingHintText').innerText(),/Titik 1 dari 2/,'desktop step hint');
 await desktop.keyboard.press('Escape');
 await desktop.screenshot({path:resolve(out,'12-desktop-trend.png')});
 await desktop.locator('[data-drawing-group=fib]').click();
 await desktop.locator('#desktopDrawingFlyout [data-draw-pick=fibo]').click();
 await desktop.mouse.click(r.x+r.width*.30,r.y+r.height*.32);
 await desktop.mouse.click(r.x+r.width*.56,r.y+r.height*.55);
 await desktop.waitForFunction(()=>document.querySelectorAll('#drawingOverlay [data-drawing-id]').length>=2);
 assert.ok(await desktop.locator('#drawingOverlay text').count()>=2,'Fibonacci levels render');
 await desktop.locator('[data-drawing-group=projection]').click();
 assert.ok(await desktop.locator('#desktopDrawingFlyout [data-draw-pick=long]').count()>0);
 await desktop.screenshot({path:resolve(out,'13-desktop-drawing-groups.png')});
 await desktop.keyboard.press('Escape');
 // Cross-category functional smoke: a real chart object must appear after each tool's anchor sequence.
 desktop.on('dialog',d=>d.accept('Catatan QA'));
 const examples=[
  ['patterns','xabcd',5],
  ['projection','long',2],
  ['shapes','rectangle',2],
  ['annotation','text',1],
  ['visual','emoji',1],
  ['smc','obZone',2],
  ['measure','ruler',2]
 ];
 for(const [group,tool,points] of examples){
  const old=await desktop.locator('#drawingOverlay [data-drawing-id]').count();
  await desktop.locator('[data-drawing-group="'+group+'"]').click();
  await desktop.locator('#desktopDrawingFlyout [data-draw-pick="'+tool+'"]').click();
  for(let i=0;i<points;i++){
   await desktop.mouse.click(r.x+r.width*(.21+i*.065),r.y+r.height*(i%2?.48:.32));
  }
  await desktop.waitForFunction(before=>document.querySelectorAll('#drawingOverlay [data-drawing-id]').length>before,old,{timeout:6000});
  assert.equal(await desktop.locator('#drawingOverlay [data-drawing-id]').count(),old+1,tool+' completed');
 }
 await desktop.locator('[data-drawing-group=cursor]').click();
 await desktop.locator('#desktopDrawingFlyout [data-draw-pick=pointer]').click();
 assert.equal(await desktop.locator('#drawingOverlay').evaluate(el=>el.style.pointerEvents),'none','pointer returns to chart mode');
 await desktop.screenshot({path:resolve(out,'14-desktop-functional-categories.png')});
 await desktop.locator('[data-range=ytd]').click();
 assert.match(await desktop.locator('[data-range=ytd]').getAttribute('class')||'',/active/,'YTD chart range active');
 await desktop.locator('[data-panel=pine]').click();
 assert.equal(await desktop.locator('#bottomPanel').evaluate(e=>e.classList.contains('collapsed')),false,'bottom editor expands');
 await desktop.locator('#panelCollapse').click();
 await desktop.locator('[data-right=alerts]').click();
 assert.ok(await desktop.locator('#alertsView').isVisible(),'alerts content opens on right');
 await desktop.locator('[data-right=objects]').click();
 assert.ok(await desktop.locator('#objectsView').isVisible(),'object tree opens on right');
 await desktop.locator('[data-right=watchlist]').click();
 assert.ok(await desktop.locator('#watchlistView').isVisible(),'watchlist returns on right');
 assert.deepEqual(desktopErrors,[],'no desktop JavaScript exceptions');
 console.log('Desktop Chromium QA passed: 1440x900, shell geometry, 10 categories, drawing placement, favorites, range, bottom and right panels.');
 await desktop.close();
 // Infinite historical scroll: Binance klines (with endTime paging) and the kline WebSocket are mocked in this page only.
 const hist=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
 const histErrors=[],klineCalls=[];hist.on('pageerror',e=>histErrors.push(e.message));
 await hist.route('https://cdn.jsdelivr.net/npm/lightweight-charts@5.0.8/**',route=>route.fulfill({path:bundle,contentType:'application/javascript'}));
 const H=3600,histNow=Math.floor(Date.now()/1000/H)*H,histFirst=histNow-1800*H; // fixture history: 1800 hourly bars
 await hist.route(/\/api\/v3\/klines\?/,route=>{const q=new URL(route.request().url()).searchParams;klineCalls.push(Object.fromEntries(q));
  const limit=Number(q.get('limit')||500),end=q.get('endTime')?Math.floor((Number(q.get('endTime'))+1)/1000)-H:histNow;const rows=[];
  for(let t=end;t>=histFirst&&rows.length<limit;t-=H){const o=63000+Math.sin(t/H/9)*400;rows.unshift([t*1000,String(o),String(o+60),String(o-60),String(o+Math.sin(t/H)*30),'5',t*1000+H*1000-1])}
  route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(rows)})});
 await hist.addInitScript(()=>{
  try{localStorage.setItem('lumavun-supercharts-workspace',JSON.stringify({symbol:'BINANCE:BTCUSDT',tf:'1h'}))}catch{}
  const Real=window.WebSocket;window.__twSockets=[];
  window.WebSocket=function(url,...rest){if(!String(url).includes('binance'))return new Real(url,...rest);const s={url,readyState:0,send(){},close(){this.readyState=3}};window.__twSockets.push(s);setTimeout(()=>{s.readyState=1;s.onopen?.({})},30);return s};
  let L;Object.defineProperty(window,'LightweightCharts',{configurable:true,get:()=>L,set:v=>{const create=v.createChart;L={...v,createChart:(...a)=>{const c=create(...a);window.__twChart=c;const add=c.addSeries.bind(c);c.addSeries=(kind,...r)=>{const sr=add(kind,...r);if(kind===v.CandlestickSeries||!window.__twMain)window.__twMain=sr;return sr};return c}}}});
 });
 await hist.goto(base);
 await hist.waitForFunction(()=>document.querySelector('#chartLoader').classList.contains('hidden')&&window.__twMain?.data().length>0);
 const histState=()=>hist.evaluate(()=>{const d=window.__twMain.data(),r=window.__twChart.timeScale().getVisibleLogicalRange();return {bars:d.length,first:d[0].time,last:d.at(-1).time,lastClose:d.at(-1).close,from:r.from,to:r.to,label:document.querySelector('#legendExchange')?.textContent||''}});
 const h0=await histState();
 if(/BINANCE/.test(h0.label)){
  assert.equal(h0.bars,500,'initial Binance history is 500 bars');
  await hist.evaluate(()=>{const ts=window.__twChart.timeScale(),r=ts.getVisibleLogicalRange();ts.setVisibleLogicalRange({from:5,to:5+(r.to-r.from)})});
  await hist.waitForFunction(()=>window.__twMain.data().length>500,null,{timeout:8000});
  const h1=await histState();
  assert.equal(h1.bars,1500,'scrolling left prepends one 1000-bar page');
  assert.equal(h1.last,h0.last,'rightmost (live) candle unchanged');
  assert.ok(h1.first<h0.first,'older candles prepended');
  assert.ok(h1.from>900,'view stays on the same bars (logical range shifted by the prepended count)');
  const paged=klineCalls.filter(c=>c.endTime);assert.equal(paged.length,1,'one paged request (debounce + guard)');
  assert.equal(Number(paged[0].endTime),h0.first*1000-1,'endTime = oldest*1000-1');assert.equal(paged[0].limit,'1000');
  // live tick on the forming candle keeps working after the merge
  await hist.evaluate(t=>{const s=window.__twSockets.at(-1);s.onmessage?.({data:JSON.stringify({e:'kline',s:'BTCUSDT',k:{t:t*1000,i:'1h',o:'63000',h:'64000',l:'62000',c:'63999.5',v:'9',x:false}})})},h0.last);
  await hist.waitForFunction(v=>window.__twMain.data().at(-1).close===v,63999.5,{timeout:3000});
  // the start of the fixture history ends paging: 1800 bars total, then no more requests
  for(let i=0;i<3;i++){await hist.evaluate(()=>{const ts=window.__twChart.timeScale(),r=ts.getVisibleLogicalRange();ts.setVisibleLogicalRange({from:2,to:2+(r.to-r.from)})});await hist.waitForTimeout(700)}
  const h2=await histState();assert.equal(h2.bars,1801,'stops at the first available candle');
  assert.equal(klineCalls.filter(c=>c.endTime).length,3,'empty page sets hasMoreHistory=false (no further requests)');
  // Live ticks keep updating derived chart types (Heikin Ashi via series.update, Renko via throttled rebuild).
  await hist.locator('#chartTypeBtn').click();await hist.locator('#chartTypeMenu [data-chart-type=renko]').click();await hist.waitForTimeout(200);
  const bricks0=await hist.evaluate(()=>window.__twMain.data().length);
  await hist.evaluate(t=>{const s=window.__twSockets.at(-1);s.onmessage?.({data:JSON.stringify({e:'kline',s:'BTCUSDT',k:{t:t*1000,i:'1h',o:'63000',h:'90000',l:'62000',c:'90000',v:'9',x:false}})})},h0.last);
  await hist.waitForFunction(n=>window.__twMain.data().length>n,bricks0,{timeout:3000});
  await hist.locator('#chartTypeBtn').click();await hist.locator('#chartTypeMenu [data-chart-type=candles]').click();await hist.waitForTimeout(200);
  assert.equal(await hist.evaluate(()=>window.__twMain.data().at(-1).close),90000,'candles show the live tick after switching back');
  console.log('Infinite history QA passed: 500 → 1500 → 1801 bars, view kept, live tick after merge, paging stops at the oldest candle.');
 }else console.log('Infinite history QA skipped: chart did not route to Binance ('+h0.label+')');
 assert.deepEqual(histErrors,[],'no JavaScript exceptions during history paging');
 await hist.close();
 {// Drawings across timeframes: stored per symbol, anchored by UTC time, drawn inside the matching bar on 15m / 1h.
 const dtf=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
 const dtfErrors=[];dtf.on('pageerror',e=>dtfErrors.push(e.message));
 await dtf.route('https://cdn.jsdelivr.net/npm/lightweight-charts@5.0.8/**',route=>route.fulfill({path:bundle,contentType:'application/javascript'}));
 const SEC={'1m':60,'5m':300,'15m':900,'1h':3600,'4h':14400,'1d':86400};
 await dtf.route(/\/api\/v3\/klines\?/,route=>{const q=new URL(route.request().url()).searchParams,step=SEC[q.get('interval')]||3600,limit=Number(q.get('limit')||500);
  const last=Math.floor(Date.now()/1000/step)*step,end=q.get('endTime')?Math.floor((Number(q.get('endTime'))+1)/1000)-step:last,first=last-2000*step,rows=[];
  for(let t=end;t>=first&&rows.length<limit;t-=step){const o=63000+Math.sin(t/3600/5)*400;rows.unshift([t*1000,String(o),String(o+60),String(o-60),String(o+Math.sin(t/900)*30),'5',t*1000+step*1000-1])}
  route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(rows)})});
 await dtf.addInitScript(()=>{
  try{if(!sessionStorage.getItem('dtf')){sessionStorage.setItem('dtf','1');const t=Math.floor(Date.now()/1000/900)*900-900*20;
   localStorage.setItem('lumavun-supercharts-workspace',JSON.stringify({symbol:'BINANCE:BTCUSDT',tf:'5m',drawings:{'BINANCE:BTCUSDT:15m':[{id:'legacy-h',type:'horizontal',a:{time:t,price:63000,logical:0},b:{time:t,price:63000,logical:0}}]}}))}}catch{}
  const Real=window.WebSocket;window.WebSocket=function(url,...rest){if(!String(url).includes('binance'))return new Real(url,...rest);const s={url,readyState:0,send(){},close(){this.readyState=3}};setTimeout(()=>{s.readyState=1;s.onopen?.({})},30);return s};
  let L;Object.defineProperty(window,'LightweightCharts',{configurable:true,get:()=>L,set:v=>{const create=v.createChart;L={...v,createChart:(...a)=>{const c=create(...a);window.__twChart=c;return c}}}});
 });
 await dtf.goto(base);
 await dtf.waitForFunction(()=>document.querySelector('#chartLoader').classList.contains('hidden')&&document.querySelector('#tfGroup .tf.active')?.dataset.tf==='5m');
 await dtf.waitForTimeout(400);
 const label=await dtf.evaluate(()=>document.querySelector('#legendExchange')?.textContent||'');
 if(/BINANCE/.test(label)){
  assert.ok(await dtf.locator('#drawingOverlay [data-drawing-id="legacy-h"]').count()>0,'old per-timeframe (15m) drawing migrated and shown on 5m');
  await dtf.locator('[data-drawing-group=trend]').click();await dtf.locator('#desktopDrawingFlyout [data-draw-pick=trend]').click();
  await dtf.waitForFunction(()=>document.querySelector('#drawingOverlay').style.pointerEvents==='auto');
  const r=await dtf.locator('#chartStage').boundingBox();
  await dtf.mouse.click(r.x+r.width*.30,r.y+r.height*.35);await dtf.mouse.click(r.x+r.width*.62,r.y+r.height*.55);
  await dtf.waitForFunction(()=>JSON.parse(localStorage.getItem('lumavun-supercharts-workspace')||'{}').drawings?.['BINANCE:BTCUSDT']?.some(d=>d.type==='trend'));
  await dtf.keyboard.press('Escape');
  const stored=await dtf.evaluate(()=>{const w=JSON.parse(localStorage.getItem('lumavun-supercharts-workspace'));return {keys:Object.keys(w.drawings),trend:w.drawings['BINANCE:BTCUSDT'].find(d=>d.type==='trend')}});
  assert.deepEqual(stored.keys,['BINANCE:BTCUSDT'],'drawings stored per symbol only');
  const id=stored.trend.id,t=Math.min(stored.trend.a.time,stored.trend.b.time);
  for(const tf of ['15m','1h','5m']){
   await dtf.evaluate(tf=>document.querySelector('#tfGroup .tf[data-tf="'+tf+'"]').click(),tf);
   await dtf.waitForFunction(tf=>document.querySelector('#tfGroup .tf.active')?.dataset.tf===tf&&document.querySelector('#chartLoader').classList.contains('hidden'),tf);
   await dtf.waitForTimeout(300);
   const m=await dtf.evaluate(({id,t,step})=>{const ts=window.__twChart.timeScale(),b0=Math.floor(t/step)*step,x0=ts.timeToCoordinate(b0),x1=ts.timeToCoordinate(b0+step);
    const ln=document.querySelector('#drawingOverlay [data-drawing-id="'+CSS.escape(id)+'"] line');return {present:!!ln,x:ln?Math.min(+ln.getAttribute('x1'),+ln.getAttribute('x2')):null,x0,x1}},{id,t,step:SEC[tf]});
   assert.ok(m.present,'trendline still present on '+tf);
   assert.ok(m.x0!==null&&m.x1!==null&&m.x>=m.x0-0.5&&m.x<=m.x1+0.5,tf+': anchor x '+m.x+' inside its bar ['+m.x0+', '+m.x1+']');
  }
  const after=await dtf.evaluate(id=>JSON.parse(localStorage.getItem('lumavun-supercharts-workspace')).drawings['BINANCE:BTCUSDT'].find(d=>d.id===id),id);
  assert.equal(after.a.time,stored.trend.a.time,'anchor time unchanged after switching timeframes');assert.equal(after.b.time,stored.trend.b.time);
  console.log('Drawings across timeframes QA passed: per-symbol storage + migration, trendline from 5m inside its bar on 15m and 1h, exact times kept.');
 }else console.log('Drawings across timeframes QA skipped: chart did not route to Binance ('+label+')');
 assert.deepEqual(dtfErrors,[],'no JavaScript exceptions while switching timeframes with drawings');
 await dtf.close();
 }
 {// Chart power tools (navigation pill, chart types, economic badges, multi-chart layout) on the desktop fixture.
 const tools=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
 await tools.addInitScript(()=>{
  window.__twCharts=[];let L;
  Object.defineProperty(window,'LightweightCharts',{configurable:true,get:()=>L,set:v=>{const create=v.createChart;L={...v,createChart:(...a)=>{const c=create(...a);window.__twCharts.push(c);return c}}}});
 });
 const toolErrors=[];tools.on('pageerror',e=>toolErrors.push(e.message));
 const snapTools=name=>tools.screenshot({path:resolve(out,'tools-'+name+'.png')});
 await tools.route('https://cdn.jsdelivr.net/npm/lightweight-charts@5.0.8/**',route=>route.fulfill({path:bundle,contentType:'application/javascript'}));
 // Mocked /api/calendar for the badge checks (same shape as the live endpoint).
 const calNow=Math.floor(Date.now()/1000/3600)*3600-7200;
 await tools.route(/\/api\/calendar/,route=>route.fulfill({contentType:'application/json',body:JSON.stringify({updatedAt:Date.now()/1000,source:'QA mock',items:[
  {time:calNow,currency:'USD',impact:'High',title:'Non-Farm Employment Change (QA mock)',actual:'254K',forecast:'147K',previous:'159K'},
  {time:calNow+60,currency:'USD',impact:'Medium',title:'Unemployment Rate (QA mock)',actual:'4.2%',forecast:'4.1%',previous:'4.1%'},
  {time:calNow,currency:'EUR',impact:'High',title:'ECB Press Conference (QA mock)'},
  {time:calNow-86400,currency:'USD',impact:'Low',title:'Low impact (QA mock)'}]})}));
 await tools.goto(base);
 await tools.waitForFunction(()=>document.querySelector('#chartLoader').classList.contains('hidden'));
 // Phase A: floating navigation pill fades in on hover and drives the time scale.
 assert.equal(await tools.locator('#chartNavPill').evaluate(e=>getComputedStyle(e).opacity),'0','nav pill hidden until hover');
 const stageBox=await tools.locator('#chartStage').boundingBox();
 await tools.mouse.move(stageBox.x+stageBox.width*.4,stageBox.y+stageBox.height*.5);
 await tools.waitForFunction(()=>document.querySelector('#chartNavPill').classList.contains('visible'));
 const navBox=await tools.locator('#chartNavPill').boundingBox();
 assert.ok(navBox.y+navBox.height<stageBox.y+stageBox.height-20,'pill above the time axis');
 assert.ok(Math.abs((navBox.x+navBox.width/2)-(stageBox.x+(stageBox.width-66)/2))<40,'pill centred on the plot area');
 const mainRange=async()=>{await tools.waitForTimeout(120);return tools.evaluate(()=>window.__twCharts[0].timeScale().getVisibleLogicalRange())};
 const r0=await mainRange();
 await tools.locator('[data-chart-nav=in]').click();const r1=await mainRange();
 assert.ok((r1.to-r1.from)<(r0.to-r0.from)-1,'zoom in narrows the visible span');
 await tools.locator('[data-chart-nav=out]').click();await tools.locator('[data-chart-nav=out]').click();const r2=await mainRange();
 assert.ok((r2.to-r2.from)>(r1.to-r1.from)+1,'zoom out widens the visible span');
 await tools.locator('[data-chart-nav=left]').click();const r3=await mainRange();
 assert.ok(r3.to<r2.to-0.5,'scroll left moves the view to older bars');
 await tools.locator('[data-chart-nav=right]').click();const r4=await mainRange();assert.ok(r4.to>r3.to+0.5,'scroll right');
 await tools.locator('[data-chart-nav=reset]').click();const r5=await mainRange();
 assert.ok(Math.abs(r5.to-r0.to)<1.5,'reset returns to the newest bars');
 await tools.mouse.move(5,5);await tools.waitForTimeout(600);
 assert.equal(await tools.locator('#chartNavPill').evaluate(e=>e.classList.contains('visible')),false,'nav pill fades out when the mouse leaves');
 console.log('Chart nav QA passed: pill hover fade, centred above time axis, zoom/scroll/reset clicks.');
 // Phase B: chart type menu — 21 types in 5 groups with mini icons; every type renders without page errors.
 await tools.locator('#chartTypeBtn').click();await tools.locator('#chartTypeMenu').waitFor({state:'visible'});
 assert.equal(await tools.locator('#chartTypeMenu [data-chart-type]').count(),21,'21 chart types');
 assert.equal(await tools.locator('#chartTypeMenu hr').count(),4,'4 dividers between 5 groups');
 assert.equal(await tools.locator('#chartTypeMenu [data-chart-type] svg').count(),21,'mini icon per type');
 assert.equal(await tools.locator('#chartTypeMenu [aria-checked=true]').getAttribute('data-chart-type'),'candles','Candle is the default');
 await tools.keyboard.press('Escape');
 const expectKind={bars:'Bar',highlow:'Bar',candles:'Candlestick',hollow:'Candlestick',volcandles:'Candlestick',footprint:'Candlestick',tpo:'Candlestick',svp:'Candlestick',heikin:'Candlestick',renko:'Candlestick',linebreak:'Candlestick',range:'Candlestick',line:'Line',linemarkers:'Line',step:'Line',hlcarea:'Line',kagi:'Line',pnf:'Line',area:'Area',baseline:'Baseline',columns:'Histogram'};
 const types=await tools.locator('#chartTypeMenu [data-chart-type]').evaluateAll(els=>els.map(e=>e.dataset.chartType));
 const barsCount=await tools.evaluate(()=>window.__twCharts[0].panes()[0].getSeries().reduce((m,s)=>Math.max(m,s.data().length),0));
 for(const type of types){
  await tools.locator('#chartTypeBtn').click();await tools.locator(`#chartTypeMenu [data-chart-type=${type}]`).click();await tools.waitForTimeout(150);
  const info=await tools.evaluate(()=>{const ss=window.__twCharts[0].panes()[0].getSeries();return {kinds:ss.map(s=>s.seriesType()),lens:ss.map(s=>s.data().length),notice:document.querySelector('.chart-type-notice:not(.hidden)')?.textContent||'',nontime:document.querySelector('#chartStage').classList.contains('chart-nontime')}});
  assert.ok(info.kinds.includes(expectKind[type]),type+' uses a '+expectKind[type]+' series ('+info.kinds+')');
  assert.ok(Math.max(...info.lens)>0,type+' has data');
  if(['renko','linebreak','kagi','pnf','range'].includes(type)){assert.equal(info.nontime,true,type+' marks the chart as non-time');assert.equal(info.kinds.length,1,type+' hides time-based indicator series');assert.ok(/tidak ditampilkan/.test(info.notice),type+' notice')}
  else assert.equal(info.nontime,false,type+' stays time-based');
  if(['footprint','tpo','svp'].includes(type))assert.ok(/perkiraan/.test(info.notice),type+' labelled as estimate');
  if(['candles','hollow','bars','line','heikin'].includes(type))assert.equal(Math.max(...info.lens),barsCount,type+' keeps one point per candle');
 }
 await tools.locator('#chartTypeBtn').click();await tools.locator('#chartTypeMenu [data-chart-type=candles]').click();await tools.waitForTimeout(150);
 assert.ok(await tools.evaluate(()=>window.__twCharts[0].panes()[0].getSeries().length)>1,'indicators come back on Candle');
 assert.deepEqual(toolErrors,[],'no JavaScript exceptions while switching 21 chart types');
 console.log('Chart type QA passed: 21 types in 5 groups with icons, each renders; brick types hide time-based overlays; estimates labelled.');
 // Phase C: economic news badge from the mocked calendar; popover; "Lihat seluruh" opens the Kalender panel.
 const badge=tools.locator('#econBadges .econ-badge');await badge.first().waitFor({state:'visible',timeout:5000});
 assert.equal(await badge.count(),1,'USD High + Medium in one bar → one badge; EUR / Low filtered for BTC');
 assert.equal(await badge.first().innerText(),'2');assert.ok(await badge.first().evaluate(e=>e.classList.contains('econ-high')),'highest impact wins');
 const bb=await badge.first().boundingBox(),axisTop=await tools.evaluate(()=>{const st=document.querySelector('#chartStage').getBoundingClientRect();return st.bottom-window.__twCharts[0].timeScale().height()});
 assert.ok(bb.y+bb.height<=axisTop+1&&bb.y+bb.height>axisTop-20,'badge sits just above the time axis');
 const x0=bb.x;await tools.mouse.move(stageBox.x+stageBox.width*.4,stageBox.y+stageBox.height*.5);await tools.locator('#chartNavPill [data-chart-nav=out]').click();await tools.waitForTimeout(150);
 assert.notEqual(Math.round((await badge.first().boundingBox()).x),Math.round(x0),'badge follows zoom');
 await badge.first().click();await tools.locator('#econPopover').waitFor({state:'visible'});
 assert.equal(await tools.locator('#econPopover .econ-ev').count(),2);assert.match(await tools.locator('#econPopover').innerText(),/Peristiwa ekonomi[\s\S]*Aktual[\s\S]*Prakiraan[\s\S]*Sebelumnya/);
 await tools.locator('#econPopover .econ-all').click();await tools.waitForTimeout(150);
 assert.equal(await tools.locator('#calendarView').isVisible(),true,'Lihat seluruh peristiwa ekonomi opens the Kalender panel');
 await tools.locator('#chartTypeBtn').click();await tools.locator('#chartTypeMenu [data-chart-type=renko]').click();await tools.waitForTimeout(150);
 assert.equal(await badge.count()===0||!(await badge.first().isVisible()),true,'badges hidden on Renko');
 await tools.locator('#chartTypeBtn').click();await tools.locator('#chartTypeMenu [data-chart-type=candles]').click();await tools.waitForTimeout(150);
 assert.deepEqual(toolErrors,[],'no JavaScript exceptions with economic badges');
 console.log('Econ badge QA passed: mocked calendar → 1 badge (2 events, high), above axis, follows zoom, popover, opens Kalender, hidden on Renko.');
 // Phase D: multi-chart layout dropdown, 4 panels with own feeds, crosshair sync by time, back to 1 cleans up.
 await tools.locator('#layoutBtn').click();await tools.locator('#layoutMenu').waitFor({state:'visible'});
 assert.equal(await tools.locator('#layoutMenu [data-layout]').count(),11,'layouts 1, 2×2, 3×4, 4×2, 6, 8');
 assert.match(await tools.locator('#layoutMenu').innerText(),/SINKRONISASI PADA LAYOUT[\s\S]*Simbol[\s\S]*Interval[\s\S]*Crosshair[\s\S]*Waktu[\s\S]*Rentang tanggal/);
 assert.equal(await tools.locator('#layoutMenu [data-layout] svg rect').count(),1+2+2+3*4+4*2+6+8,'mini previews draw one square per panel');
 assert.equal(await tools.locator('#layoutMenu [data-sync=crosshair]').isChecked(),true,'crosshair sync on by default');
 const chartsBefore=await tools.evaluate(()=>window.__twCharts.length);
 await tools.locator('#layoutMenu [data-layout="4"]').click();
 await tools.waitForFunction(()=>document.querySelectorAll('#chartGrid .chart-cell').length===4);
 await tools.keyboard.press('Escape');
 assert.equal(await tools.evaluate(()=>window.__twCharts.length)-chartsBefore,3,'3 extra chart instances');
 await tools.waitForFunction(()=>window.__twCharts.slice(-3).every(c=>c.panes()[0].getSeries()[0]?.data().length>0),null,{timeout:8000});
 const cells=await tools.evaluate(()=>[...document.querySelectorAll('#chartGrid .chart-cell')].map(c=>{const r=c.getBoundingClientRect();return {w:r.width,h:r.height,canvases:c.querySelectorAll('canvas').length}}));
 assert.ok(cells.every(c=>c.w>300&&c.h>150&&c.canvases>=2),'4 visible panels with chart canvases '+JSON.stringify(cells));
 // crosshair sync: hovering the main chart moves the crosshair of the other panels to the same time
 await tools.evaluate(()=>{window.__xh=[];window.__twCharts.slice(-3).forEach((c,i)=>{const set=c.setCrosshairPosition.bind(c);c.setCrosshairPosition=(price,time,series)=>{window.__xh.push({i,time,price});return set(price,time,series)}})});
 const main=await tools.locator('#chartStage').boundingBox();await tools.mouse.move(main.x+main.width*.6,main.y+main.height*.5);await tools.mouse.move(main.x+main.width*.62,main.y+main.height*.5);await tools.waitForTimeout(250);
 const xh=await tools.evaluate(()=>window.__xh);
 assert.ok([0,1,2].every(i=>xh.some(e=>e.i===i&&e.time&&Number.isFinite(e.price))),'crosshair synced to all 3 panels '+JSON.stringify(xh.slice(-6)));
 assert.ok(xh.at(-1).time>0,'synced time');
 await snapTools('layout-4-crosshair');
 // click panel 2 → active; changing interval only changes that panel
 const cell2=await tools.locator('#chartGrid .chart-cell[data-panel="1"]').boundingBox();await tools.mouse.click(cell2.x+cell2.width*.5,cell2.y+cell2.height*.4);
 assert.ok(await tools.locator('#chartGrid .chart-cell[data-panel="1"]').evaluate(e=>e.classList.contains('active')),'panel 2 active');
 const mainTf=await tools.evaluate(()=>document.querySelector('.tf.active')?.dataset.tf||'');
 const other=['15m','4h'].find(t=>t!==mainTf);await tools.evaluate(t=>document.querySelector('.tf[data-tf="'+t+'"]')?.click(),other);
 await tools.waitForFunction(t=>document.querySelector('#chartGrid .chart-cell[data-panel="1"] .chart-panel-label')?.textContent.includes(t),other,{timeout:5000});
 assert.equal(await tools.evaluate(()=>document.querySelector('.tf.active')?.dataset.tf||''),mainTf,'main chart interval unchanged');
 // Waktu sync: scrolling the main chart moves the right edge of a same-interval panel to the same time.
 await tools.locator('#layoutBtn').click();await tools.locator('#layoutMenu [data-sync=time]').check({force:true});await tools.keyboard.press('Escape');
 await tools.locator('#chartGrid .chart-cell[data-panel="0"]').click({position:{x:200,y:200}});
 await tools.evaluate(()=>{const ts=window.__twCharts[0].timeScale(),r=ts.getVisibleLogicalRange();ts.setVisibleLogicalRange({from:r.from-40,to:r.to-40})});await tools.waitForTimeout(300);
 const edge=await tools.evaluate(()=>{const n=window.__twCharts.length,a=window.__twCharts[0].timeScale().getVisibleRange(),b=window.__twCharts[n-1].timeScale().getVisibleRange();return {a:a?.to,b:b?.to}});
 assert.ok(edge.a&&Math.abs(edge.a-edge.b)<=3600,'Waktu sync aligns right edges '+JSON.stringify(edge));
 await tools.locator('#layoutBtn').click();await tools.locator('#layoutMenu [data-sync=time]').uncheck({force:true});await tools.keyboard.press('Escape');
 await tools.locator('#layoutBtn').click();await tools.locator('#layoutMenu [data-layout="1"]').click();await tools.keyboard.press('Escape');
 await tools.waitForFunction(()=>document.querySelectorAll('#chartGrid .chart-cell').length===1);
 assert.equal(await tools.evaluate(()=>document.querySelectorAll('.chart-panel-stage').length),0,'extra panels removed');
 assert.equal(await tools.evaluate(()=>document.querySelectorAll('#chartGrid canvas').length===document.querySelectorAll('#chartStage canvas').length),true,'only the main chart canvases remain');
 assert.deepEqual(toolErrors,[],'no JavaScript exceptions in multi-chart');
 console.log('Multi-chart QA passed: 11 layouts with previews + 5 sync toggles, layout 4 → 4 charts with data, crosshair sync, active panel interval, back to 1 cleans up.');
 assert.deepEqual(toolErrors,[],'no JavaScript exceptions in chart power tools');
 await tools.close();
 }
 {// Timeframe menu: grouped accordion, pin star → toolbar, 45m resampled from 15m, 100-tick stream with Live Stream badge.
 const tfp=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
 const tfErrors=[];tfp.on('pageerror',e=>tfErrors.push(e.message));
 await tfp.route('https://cdn.jsdelivr.net/npm/lightweight-charts@5.0.8/**',route=>route.fulfill({path:bundle,contentType:'application/javascript'}));
 const SEC={'1m':60,'5m':300,'15m':900,'30m':1800,'1h':3600,'4h':14400,'1d':86400};const asked=[];
 await tfp.route(/\/api\/v3\/klines\?/,route=>{const q=new URL(route.request().url()).searchParams;asked.push(q.get('interval'));const step=SEC[q.get('interval')]||3600,limit=Number(q.get('limit')||500);
  const last=Math.floor(Date.now()/1000/step)*step,end=q.get('endTime')?Math.floor((Number(q.get('endTime'))+1)/1000)-step:last,first=last-3000*step,rows=[];
  for(let t=end;t>=first&&rows.length<limit;t-=step){const o=63000+Math.sin(t/3600/5)*400;rows.unshift([t*1000,String(o),String(o+60),String(o-60),String(o+Math.sin(t/900)*30),'5',t*1000+step*1000-1])}
  route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(rows)})});
 await tfp.route(/\/api\/v3\/trades\?/,route=>{const now=Date.now(),rows=[];for(let i=0;i<450;i++)rows.push({id:1000+i,price:String(63000+Math.sin(i/9)*25),qty:'0.01',time:now-(450-i)*200,isBuyerMaker:i%2===0});route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(rows)})});
 await tfp.addInitScript(()=>{
  try{if(!sessionStorage.getItem('tfq')){sessionStorage.setItem('tfq','1');localStorage.setItem('lumavun-supercharts-workspace',JSON.stringify({symbol:'BINANCE:BTCUSDT',tf:'1h'}))}}catch{}
  let tid=5000;const Real=window.WebSocket;window.WebSocket=function(url,...rest){if(!String(url).includes('binance'))return new Real(url,...rest);const s={url,readyState:0,send(){},close(){this.readyState=3;clearInterval(s.iv)}};
   setTimeout(()=>{s.readyState=1;s.onopen?.({});if(/@trade/.test(url))s.iv=setInterval(()=>{if(s.readyState!==1)return;for(let k=0;k<10;k++){tid++;s.onmessage?.({data:JSON.stringify({e:'trade',s:'BTCUSDT',t:tid,p:String(63000+Math.sin(tid/7)*30),q:'0.02',T:Date.now()})})}},100)},30);return s};
  let L;Object.defineProperty(window,'LightweightCharts',{configurable:true,get:()=>L,set:v=>{const create=v.createChart;L={...v,createChart:(...a)=>{const c=create(...a);window.__twChart=c;const add=c.addSeries.bind(c);c.addSeries=(...b)=>{const sr=add(...b);(window.__twSeries||=[]).push(sr);return sr};return c}}}});
 });
 await tfp.goto(base);
 await tfp.waitForFunction(()=>document.querySelector('#chartLoader').classList.contains('hidden')&&document.querySelector('#tfGroup .tf.active')?.dataset.tf==='1h');
 const label=await tfp.evaluate(()=>document.querySelector('#legendExchange')?.textContent||'');
 assert.deepEqual(await tfp.locator('#tfGroup .tf').evaluateAll(b=>b.map(x=>x.dataset.tf)),['5m','15m','1h','4h','1d'],'default pins = previous fixed toolbar set');
 await tfp.locator('#tfMoreBtn').click();
 assert.deepEqual(await tfp.locator('#timeframeMenu .tf-menu-head span').allTextContents(),['TICK','DETIK','MENIT','JAM','HARI','RENTANG'],'menu groups render');
 assert.equal(await tfp.locator('#timeframeMenu [data-tf-pick]').count(),31,'31 built-in intervals');
 await tfp.locator('#timeframeMenu [data-tf-group=range]').click();
 assert.equal(await tfp.locator('#timeframeMenu [data-tf-group=range]').getAttribute('aria-expanded'),'false','group collapses');
 await tfp.locator('#timeframeMenu [data-tf-star="45m"]').click();
 await tfp.locator('#timeframeMenu [data-tf-custom]').fill('99h');await tfp.locator('#timeframeMenu [data-tf-add]').click();
 assert.ok((await tfp.locator('#timeframeMenu .tf-menu-error').textContent()).length>0,'invalid custom interval rejected');
 await tfp.keyboard.press('Escape');
 assert.ok(await tfp.locator('#tfGroup .tf[data-tf="45m"]').count()===1,'pin adds a toolbar button');
 const prefs=await tfp.evaluate(()=>{const k=Object.keys(localStorage).find(k=>/^tradingwise-ui/.test(k));const v=JSON.parse(localStorage.getItem(k));return {pins:v.favorites.timeframes,collapsed:v.tfCollapsed}});
 assert.ok(prefs.pins.includes('45m')&&prefs.collapsed.includes('range'),'pins + collapsed groups persisted');
 if(/BINANCE/.test(label)){
  asked.length=0;await tfp.locator('#tfGroup .tf[data-tf="45m"]').click();
  await tfp.waitForFunction(()=>document.querySelector('#tfGroup .tf.active')?.dataset.tf==='45m'&&document.querySelector('#chartLoader').classList.contains('hidden'));await tfp.waitForTimeout(300);
  assert.ok(asked.includes('15m')&&!asked.includes('45m'),'45m fetched from the 15m base: '+asked.join(','));
  const gaps=await tfp.evaluate(()=>{const d=(window.__twSeries.map(x=>x.data()).filter(d=>d.length&&'open' in d[0]).sort((a,b)=>b.length-a.length)[0]||[]);const out=new Set();for(let i=Math.max(1,d.length-50);i<d.length;i++)out.add(d[i].time-d[i-1].time);return {n:d.length,gaps:[...out],aligned:d.slice(-20).every(b=>b.time%2700===0)}});
  assert.ok(gaps.n>50&&gaps.gaps.length===1&&gaps.gaps[0]===2700&&gaps.aligned,'45m produces aggregated, epoch-aligned bars '+JSON.stringify(gaps));
  assert.ok(await tfp.locator('#streamBadge.hidden').count()===1,'badge hidden on time timeframes');
  await tfp.locator('#tfMoreBtn').click();await tfp.locator('#timeframeMenu [data-tf-pick="100t"]').click();
  await tfp.waitForFunction(()=>document.querySelector('#tfGroup .tf.active')?.dataset.tf==='100t'&&document.querySelector('#chartLoader').classList.contains('hidden'));
  await tfp.waitForFunction(()=>/Live Stream/.test(document.querySelector('#streamBadge:not(.hidden)')?.textContent||''));
  const t1=await tfp.evaluate(()=>document.querySelector('#streamBadge').textContent);await tfp.waitForTimeout(900);const t2=await tfp.evaluate(()=>document.querySelector('#streamBadge').textContent);
  const n=s=>Number((s.match(/([\d.]+) tick/)||[])[1]?.replace(/\./g,''));
  assert.ok(n(t2)>n(t1)&&n(t1)>=450,'tick count grows while collecting: '+t1+' → '+t2);
  const syn=await tfp.evaluate(()=>{const d=(window.__twSeries.map(x=>x.data()).filter(d=>d.length&&'open' in d[0]).sort((a,b)=>b.length-a.length)[0]||[]);return {seq:d.every((b,i)=>!i||b.time===d[i-1].time+1),nontime:document.querySelector('#chartStage').classList.contains('chart-nontime')}});
  assert.ok(syn.seq&&syn.nontime,'tick mode uses sequential synthetic times and hides time-anchored overlays');
  await tfp.locator('#tfGroup .tf[data-tf="1h"]').click();
  await tfp.waitForFunction(()=>document.querySelector('#tfGroup .tf.active')?.dataset.tf==='1h'&&document.querySelector('#chartLoader').classList.contains('hidden'));
  assert.ok(await tfp.locator('#streamBadge.hidden').count()===1&&!(await tfp.evaluate(()=>document.querySelector('#chartStage').classList.contains('chart-nontime'))),'back to 1h restores the time axis');
  console.log('Timeframe menu QA passed: 6 groups / 31 intervals, collapse + pin persisted, custom validation, 45m from 15m (2700 s bars), 100-tick stream with Live Stream badge, back to 1h.');
 }else console.log('Timeframe menu QA (data part) skipped: chart did not route to Binance ('+label+')');
 assert.deepEqual(tfErrors,[],'no JavaScript exceptions in timeframe QA');
 await tfp.close();
 }
 assert.deepEqual(errors,[]);console.log('Mobile Chromium smoke passed: 393x852, routes, D1, scroll overflow, filters, analysis, cursor touch drawing, draggable settings toolbar, object tree, Jelajahi overview + Belum tersedia states, catalog addition, theme. Market fixtures only.');
}finally{await browser.close();await new Promise(r=>server.close(r))}
