// Hotfix 2026-12-09 mobile QA (360 + 390 px). Same mocked transport + dist/ build as mobile-smoke.mjs.
// Run: node scripts/build-static.mjs && node scripts/hotfix-smoke.mjs (playwright + lightweight-charts via npm install --no-save, see mobile-smoke.mjs).
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
import {hermeticBrowser,reportFailure} from './smoke-net.mjs';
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
const browser=hermeticBrowser(await chromium.launch({headless:true,args:['--no-sandbox']})); // fixtures only, no internet (see smoke-net.mjs)
const bundle=resolve('node_modules/lightweight-charts/dist/lightweight-charts.standalone.production.js');
const base='http://127.0.0.1:'+server.address().port;
const out=resolve('mobile-qa');await mkdir(out,{recursive:true});
async function run(width){
 const page=await browser.newPage({viewport:{width,height:780},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.route('https://cdn.jsdelivr.net/npm/lightweight-charts@5.0.8/**',route=>route.fulfill({path:bundle,contentType:'application/javascript'}));
 await page.goto(base);await page.waitForFunction(()=>document.querySelector('#chartLoader').classList.contains('hidden'));
 const click=sel=>page.evaluate(sel=>document.querySelector(sel).click(),sel);
 const nav=async id=>{await click('[data-mobile-nav="'+id+'"]');await page.waitForTimeout(400)};
 const bottomClear=sel=>page.evaluate(sel=>{const s=document.querySelector(sel+' .mobile-page-scroll');s.scrollTop=s.scrollHeight;const last=[...s.children].filter(c=>c.offsetParent).at(-1).getBoundingClientRect().bottom,navTop=document.querySelector('.mobile-nav').getBoundingClientRect().top;return {pad:parseFloat(getComputedStyle(s).paddingBottom),gap:navTop-last}},sel);
 const banned=['bukan forum atau media sosial','Semua data di atas berasal','signaling server','Kosong = 0','service worker','Firebase terkonfigurasi','[object Object]'];
 const noBanned=async(sel,label)=>{const t=await page.locator(sel).innerText();for(const b of banned)assert.ok(!t.includes(b),label+' still shows: '+b)};
 // 1. Komunitas / Menu / Pengaturan: notes gone, 96px bottom padding, last item clear of nav.
 await nav('community');await noBanned('#mobileCommunityPage','Komunitas');
 assert.ok(await page.locator('#mobileCommunityPage').innerText().then(t=>t.includes('Jadwal rilis berita ekonomi minggu ini')&&t.includes('Pergerakan aset kripto teraktif 24 jam')),'Komunitas card descriptions');
 for(const [id,sel] of [['community','#mobileCommunityPage'],['menu','#mobileMenuPage']]){await nav(id);const b=await bottomClear(sel);assert.ok(b.pad>=96,sel+' padding-bottom '+b.pad);assert.ok(b.gap>=0,sel+' last item behind nav by '+(-b.gap)+'px')}
 await noBanned('#mobileMenuPage','Menu');
 // 5. Menu: login pill opens the login sheet; duplicate workspace items gone; backup covers save/export/import.
 const acts=await page.$$eval('#mobileMenuPage [data-mobile-menu-action]',bs=>bs.map(b=>b.dataset.mobileMenuAction));
 for(const a of ['saveBtn','exportWorkspace','import'])assert.ok(!acts.includes(a),'duplicate menu item '+a);
 await page.evaluate(()=>document.querySelector('#mobileMenuPage .mobile-page-scroll').scrollTop=0);
 assert.equal(await page.locator('#mobileLoginPill').isVisible(),true,'Masuk / Daftar pill visible for Guest');
 await page.screenshot({path:resolve(out,'hotfix-'+width+'-menu.png')});
 await page.locator('#mobileLoginPill').tap();await page.locator('#loginSheet').waitFor({state:'visible'});
 assert.ok(await page.locator('#loginSheet [data-login=google]').count()===1&&await page.locator('#loginEmail').count()===1,'login sheet has Google + Email');
 await click('#loginClose');await page.waitForTimeout(300);
 await click('[data-mobile-menu-action=backup]');await page.locator('#backupSheet').waitFor({state:'visible'});
 assert.equal(await page.locator('#backupSheet [data-backup]').count(),3,'backup sheet: Simpan, Ekspor, Impor');
 await page.keyboard.press('Escape');await click('#modalClose').catch(()=>{});await page.waitForTimeout(300);
 // 2. Pengaturan: email one line, pill toggles.
 await click('[data-mobile-menu-action=appSettings]');await page.waitForTimeout(400);
 await noBanned('#mobileSettingsPage','Pengaturan');
 const email=await page.evaluate(()=>{const e=document.getElementById('settingsContactEmail');return {h:e.getBoundingClientRect().height,row:e.closest('.settings-contact').getBoundingClientRect().height,text:e.textContent}});
 assert.ok(email.h<30&&email.row<60,'email row horizontal: '+JSON.stringify(email));
 const toggles=await page.$$eval('#mobileSettingsPage input[type=checkbox]',is=>is.map(i=>getComputedStyle(i).appearance+':'+Math.round(i.getBoundingClientRect().width)+'x'+Math.round(i.getBoundingClientRect().height)).filter((v,k,a)=>a.indexOf(v)===k));
 assert.deepEqual(toggles,['none:40x24'],'settings checkboxes are 40x24 pill toggles');
 {const b=await bottomClear('#mobileSettingsPage');assert.ok(b.pad>=96&&b.gap>=0,'Pengaturan bottom '+JSON.stringify(b))}
 await page.screenshot({path:resolve(out,'hotfix-'+width+'-settings.png')});
 await click('#mobileSettingsBack');await nav('chart');
 // 3. Pusat analisa: half sheet, Sinyal tab = methods + WR + Riwayat only, WR text, drag to full, backdrop closes.
 await click('[data-mobile-action=analysis]');await page.locator('#analysisHub').waitFor({state:'visible'});await page.waitForTimeout(500);
 const snap=()=>page.evaluate(()=>document.querySelector('#modalBackdrop .modal').dataset.sheetSnap);
 assert.equal(await snap(),'half','Pusat analisa opens at half');
 // Update 26: no tab bar; main list straight away; Peralatan row 1 = Indikator | Signal | Bandingkan, rest 2 columns.
 assert.equal(await page.locator('.hub-tabs,[data-hub-tab]').count(),0,'Pusat analisa has no tab bar');
 {const main=(await page.locator('#analysisHub').innerText()).toUpperCase();for(const h of ['SEMUA ALAT','PERALATAN','INFO','LAINNYA'])assert.ok(main.includes(h),'main list shows '+h)}
 assert.ok(await page.locator('[data-hub-action=chartTypeBtn]').count()>0,'main list keeps all tools');
 const lead=await page.$$eval('[data-hub-lead=peralatan] .hub-tile',ts=>ts.map(t=>({l:t.textContent.trim(),r:t.getBoundingClientRect()})).map(x=>({l:x.l,top:Math.round(x.r.top),left:Math.round(x.r.left)})));
 assert.deepEqual(lead.map(x=>x.l),['Indikator','Signal','Bandingkan'],'Peralatan row 1 order');
 assert.ok(new Set(lead.map(x=>x.top)).size===1&&lead[0].left<lead[1].left&&lead[1].left<lead[2].left,'3 tiles in one row: '+JSON.stringify(lead));
 const rest=await page.evaluate(()=>{const g=document.querySelector('[data-hub-lead=peralatan]').nextElementSibling;const ts=[...g.querySelectorAll('.hub-tile')];return {labels:ts.map(t=>t.textContent.trim()),lefts:[...new Set(ts.map(t=>Math.round(t.getBoundingClientRect().left)))].length,heights:[...new Set(ts.map(t=>Math.round(t.getBoundingClientRect().height)))].length}});
 assert.deepEqual(rest.labels,['Peringatan','Putar Ulang Bar','Tipe chart','Pohon Objek','Drawing Studio','Trading simulasi'],'Peralatan rest order');
 assert.ok(rest.lefts===2&&rest.heights===1,'rest is an aligned 2-column grid: '+JSON.stringify(rest));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no horizontal overflow');
 await page.screenshot({path:resolve(out,'hotfix-'+width+'-hub-main.png')});
 // Signal sub-page inside the same sheet: ← Signal header, ✕, methods + WR + Riwayat (+ Snapshot toggle when history exists).
 await click('[data-hub-action=signal]');await page.waitForTimeout(800);
 assert.equal(await page.locator('#modalBackdrop').isHidden(),false,'Signal opens inside the sheet');
 assert.equal((await page.locator('#modalTitle').textContent()).trim(),'Signal','header title Signal');
 assert.equal(await page.locator('#hubBackBtn').isVisible(),true,'← back button visible');
 assert.equal(await page.locator('#modalClose').isVisible(),true,'✕ visible');
 const hubText=await page.locator('#analysisHub').innerText();
 for(const b of ['SEMUA ALAT','PERALATAN','LAINNYA','[object Object]'])assert.ok(!hubText.toUpperCase().includes(b.toUpperCase()),'Signal page still shows '+b);
 assert.ok(/RIWAYAT SINYAL/i.test(hubText)&&/WIN RATE/i.test(hubText),'Signal page has Win Rate + Riwayat');
 assert.ok(await page.locator('#hubPane [data-sig-method]').count()>0,'Signal page has method toggles');
 const wr=await page.$$eval('.sig-wr-badge',bs=>bs.map(b=>b.textContent));
 assert.ok(wr.length>0&&wr.every(t=>/^(WR \d+(\.\d)?% \(\d+\/\d+\)|Belum ada sampel)$/.test(t)),'WR badges: '+wr.join(' | '));
 assert.equal(await page.locator('#hubPane [data-hub-action]').count(),0,'no tool tiles in Signal page');
 const stack=await page.evaluate(()=>{const n=document.querySelector('#hubPane .sig-method-name'),d=document.querySelector('#hubPane .sig-method-desc');return d.getBoundingClientRect().top-n.getBoundingClientRect().bottom});
 assert.ok(stack>=0&&stack<8,'method title above description, gap '+stack);
 await page.screenshot({path:resolve(out,'hotfix-'+width+'-sinyal.png')});
 // ← returns to the main list; Android back on a sub-page returns to the list first, then closes.
 await click('#hubBackBtn');await page.waitForTimeout(400);
 assert.equal((await page.locator('#modalTitle').textContent()).trim(),'Pusat analisa','← back to main list');
 assert.equal(await page.locator('#hubBackBtn').count(),0,'back button gone on main list');
 await click('[data-hub-action=alertBtn]');await page.waitForTimeout(300);
 assert.equal((await page.locator('#modalTitle').textContent()).trim(),'Peringatan','Peringatan sub-page');
 await page.goBack();await page.waitForTimeout(400);
 assert.equal(await page.locator('#modalBackdrop').isHidden(),false,'Android back on sub-page keeps sheet open');
 assert.equal((await page.locator('#modalTitle').textContent()).trim(),'Pusat analisa','Android back → main list');
 await page.goBack();await page.waitForTimeout(400);
 assert.equal(await page.locator('#modalBackdrop').isHidden(),true,'second Android back closes sheet');
 // ✕ on a sub-page closes the sheet and leaves no stale history entry.
 await click('[data-mobile-action=analysis]');await page.locator('#analysisHub').waitFor({state:'visible'});await page.waitForTimeout(400);
 await click('[data-hub-action=technical]');await page.waitForTimeout(300);
 assert.equal((await page.locator('#modalTitle').textContent()).trim(),'Teknikal','Teknikal sub-page');
 await click('#modalClose');await page.waitForTimeout(500);
 assert.equal(await page.locator('#modalBackdrop').isHidden(),true,'✕ closes the sheet from a sub-page');
 assert.equal(await page.evaluate(()=>!!history.state?.twSheet),false,'no stale sheet history entry after ✕');
 await click('[data-mobile-action=analysis]');await page.locator('#analysisHub').waitFor({state:'visible'});await page.waitForTimeout(500);
 assert.equal(await snap(),'half','reopened at half');
 const grip=await page.locator('#modalBackdrop .mobile-sheet-grip').boundingBox();
 await page.mouse.move(grip.x+grip.width/2,grip.y+grip.height/2);await page.mouse.down();await page.mouse.move(grip.x+grip.width/2,40,{steps:8});await page.mouse.up();await page.waitForTimeout(400);
 assert.equal(await snap(),'full','drag up → full');
 await page.mouse.click(width/2,10);await page.waitForTimeout(500);
 assert.equal(await page.locator('#modalBackdrop').isHidden(),true,'backdrop tap closes Pusat analisa');
 // 4. Trading simulasi: empty TP/SL honest, SL/TP one row, thin banner.
 await click('[data-mobile-action=analysis]');await page.locator('#analysisHub').waitFor({state:'visible'});
 await click('[data-hub-action=paper]');await page.locator('#paperSheet').waitFor({state:'visible'});await page.waitForTimeout(500);
 assert.equal(await snap(),'half','Trading simulasi opens at half');
 assert.equal((await page.locator('#paperFormEst').textContent()).trim(),'TP: Belum diatur • SL: Belum diatur');
 const row=await page.evaluate(()=>{const s=document.getElementById('paperFormSl'),r=s.closest('.paper-level-row'),bs=[...r.querySelectorAll('.step-btn')].map(b=>b.getBoundingClientRect());const i=s.getBoundingClientRect();return {tops:[bs[0].top,i.top,bs[1].top].map(Math.round),order:bs[0].right<=i.left&&i.right<=bs[1].left,ph:s.placeholder,banner:document.querySelector('#paperSheet .paper-banner').getBoundingClientRect().height}});
 assert.ok(row.order&&Math.max(...row.tops)-Math.min(...row.tops)<=6&&row.ph==='Opsional','SL row [-][input][+]: '+JSON.stringify(row));
 assert.ok(row.banner<=26,'banner one line: '+row.banner);
 await page.locator('#paperSheet [data-step-tp="1"]').tap();await page.waitForTimeout(200);
 assert.match((await page.locator('#paperFormEst').textContent()).trim(),/^TP: \+\d+(\.\d+)? poin.* • SL: Belum diatur$/,'TP stepper fills TP from price + 1 tick, SL stays unset');
 await page.screenshot({path:resolve(out,'hotfix-'+width+'-paper.png')});
 // Android back (popstate) closes the sheet, page stays.
 await page.evaluate(()=>history.back());await page.waitForTimeout(600);
 assert.equal(await page.locator('#modalBackdrop').isHidden(),true,'back closes Trading simulasi');
 assert.ok(page.url().startsWith(base),'back did not leave the app');
 assert.deepEqual(errors,[],'no JavaScript exceptions at '+width+'px');
 await page.close();
}
try{for(const w of [360,390])await run(w);console.log('Hotfix QA passed (360 + 390 px): notes removed, pb 96px, email row, pill toggles, Sinyal-only tab + WR text, sheet half→full→backdrop close, empty TP/SL text, SL/TP row, one-line banner, login pill + sheet, backup sheet.')}
catch(e){await reportFailure('hotfix-smoke',e,browser.contexts().flatMap(c=>c.pages())).catch(()=>{});throw e}
finally{await browser.close();await new Promise(r=>server.close(r))}
