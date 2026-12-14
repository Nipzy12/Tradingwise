// Trading simulasi + Signal overlay QA (2026-12-10, 360 + 390 px). Same mocked transport idea as hotfix-smoke.mjs,
// but with a seeded random-walk candle feed so the Signal Engine finds real signals in the last 100 candles.
// Run: node scripts/build-static.mjs && node scripts/sim-signal-smoke.mjs (playwright + lightweight-charts, see mobile-smoke.mjs).
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
import {hermeticBrowser,reportFailure} from './smoke-net.mjs';
const root=resolve('dist');
const shots=process.env.SHOTS_DIR?resolve(process.env.SHOTS_DIR):null;
const items=[
 {id:'BINANCE:BTCUSDT',provider:'BINANCE',symbol:'BTCUSDT',name:'Bitcoin / Tether',market:'Crypto',exchange:'Binance Spot',source:'Binance',quoteAsset:'USDT',status:'TRADING'},
 {id:'BIQUOTE:XAUUSD',provider:'BIQUOTE',symbol:'XAUUSD',name:'Gold / US Dollar',market:'Commodity',exchange:'Biquote',source:'Biquote',quoteAsset:'USD',status:'LISTED'}
];
const sec={'1m':60,'3m':180,'5m':300,'15m':900,'30m':1800,'1h':3600,'2h':7200,'4h':14400,'1d':86400,'1w':604800};
function walk(n,base,interval,seed){let x=seed;const r=()=>{x=(x*16807)%2147483647;return x/2147483647};let p=base;const now=Math.floor(Date.now()/1000/interval)*interval;
 return Array.from({length:n},(_,i)=>{const o=p,c=o+(r()-0.5)*base*0.006+Math.sin(i/15)*base*0.0015;p=c;return {time:now-(n-1-i)*interval,open:o,high:Math.max(o,c)+r()*base*0.002,low:Math.min(o,c)-r()*base*0.002,close:c,volume:100+i,isOpen:i===n-1}})}
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost'),q=url.searchParams;
 const json=o=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(o))};
 if(url.pathname==='/api/market/symbols'){const provider=q.get('provider'),needle=(q.get('q')||'').toLowerCase(),filtered=items.filter(i=>(provider==='ALL'||provider===i.provider)&&(i.symbol+' '+i.name).toLowerCase().includes(needle));return json({items:filtered.slice(0,50),total:filtered.length,counts:{BINANCE:1,BIQUOTE:1},errors:{}})}
 if(url.pathname==='/api/market/candles'){const id=q.get('symbol'),interval=sec[q.get('interval')]||3600,base=id.includes('XAU')?3700:63000;return json({provider:id.split(':')[0],candles:walk(300,base,interval,42),aggregated:false})}
 if(url.pathname==='/api/market/tickers')return json({items:items.map((i,k)=>({id:i.id,price:[63000,3700][k],change:0,marketState:'open',stale:false,provider:i.provider}))});
 const file=resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
 if(!file.startsWith(root+'/')){res.writeHead(403);res.end();return}
 try{const data=await readFile(file);res.writeHead(200,{'content-type':({'.js':'text/javascript','.html':'text/html','.css':'text/css'}[extname(file)]||'application/octet-stream')});res.end(data)}catch{res.writeHead(404);res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=hermeticBrowser(await chromium.launch({headless:true,args:['--no-sandbox']})); // fixtures only, no internet (see smoke-net.mjs)
const bundle=resolve('node_modules/lightweight-charts/dist/lightweight-charts.standalone.production.js');
const base='http://127.0.0.1:'+server.address().port;
const out=resolve('mobile-qa');await mkdir(out,{recursive:true});if(shots)await mkdir(shots,{recursive:true});
async function shot(page,name){await page.evaluate(()=>{document.querySelectorAll('.signal-popup').forEach(e=>e.remove());const t=document.getElementById('toastContainer');if(t)t.innerHTML=''});await page.screenshot({path:resolve(out,'sim-'+name+'.png')});if(shots)await page.screenshot({path:resolve(shots,name+'.png')})}
async function run(width){
 const page=await browser.newPage({viewport:{width,height:780},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.addInitScript(()=>{
  localStorage.setItem('tradingwise-app-settings-v1',JSON.stringify({theme:'dark'}));
  let L;Object.defineProperty(window,'LightweightCharts',{configurable:true,get:()=>L,set:v=>{const create=v.createChart;L={...v,createChart:(...a)=>{const c=create(...a);if(!window.__twChart)window.__twChart=c;return c}}}});
 });
 await page.route('https://cdn.jsdelivr.net/npm/lightweight-charts@5.0.8/**',route=>route.fulfill({path:bundle,contentType:'application/javascript'}));
 await page.goto(base+'/?symbol=BIQUOTE:XAUUSD');await page.waitForFunction(()=>document.querySelector('#chartLoader').classList.contains('hidden'));
 const click=sel=>page.evaluate(sel=>document.querySelector(sel).click(),sel);
 const title=async()=>(await page.locator('#modalTitle').textContent()).trim();
 const range=()=>page.evaluate(()=>{const r=window.__twChart.timeScale().getVisibleLogicalRange();return r?Math.round(r.from*100)/100:null});
 const drawingCount=()=>page.evaluate(()=>document.querySelectorAll('#drawingOverlay [data-drawing-id]').length);
 // Pick XAUUSD 1h through the regular symbol flow if the query string is not honoured.
 await page.evaluate(()=>window.dispatchEvent(new Event('resize')));await page.waitForTimeout(300);

 // ---------- Task 2: signal overlay on the active chart + instant seeding ----------
 const drawingsBefore=await drawingCount();
 const openSignal=async()=>{await click('[data-mobile-action=analysis]');await page.locator('#analysisHub').waitFor({state:'visible'});await click('[data-hub-action=signal]');await page.waitForTimeout(500)};
 await openSignal();
 assert.equal(await page.getByText('Kelola Layout Sinyal').count(),0,'Kelola Layout Sinyal removed');
 // all methods OFF → overlay cleared
 for(const cb of await page.$$('#hubPane [data-sig-method]'))if(await cb.isChecked())await cb.evaluate(el=>{el.checked=false;el.dispatchEvent(new Event('change',{bubbles:true}))});
 await page.waitForTimeout(400);
 assert.equal(await page.evaluate(()=>document.querySelector('#signalOverlay').innerHTML.trim()),'','all methods OFF → no signal overlay');
 // Breakout & Retest ON → Riwayat seeded immediately from the loaded candles + newest signal drawn
 const seeded=page.evaluate(()=>new Promise(r=>window.addEventListener('tw:signals-seeded',e=>r(e.detail.count),{once:true})));
 await page.locator('#hubPane [data-sig-method="breakout-retest"]').evaluate(el=>{el.checked=true;el.dispatchEvent(new Event('change',{bubbles:true}))});
 const count=await seeded;assert.ok(count>0,'seeded signals from loaded candles: '+count);
 await page.waitForTimeout(600);
 const rows=await page.locator('#sigHistory [data-sig-focus]').count();assert.ok(rows>0,'Riwayat Sinyal not empty right after toggle ON');
 assert.ok(/Aktif|Hit TP|Hit SL|Invalid/.test(await page.locator('#sigHistory').innerText()),'Riwayat shows status');
 assert.equal(await page.locator('#sigHistory [data-sig-snapshot]').count(),0,'Snapshot toggle removed from Riwayat cards');
 assert.equal(await page.locator('#hubPane [data-sig-master]').count(),1,'master switch in Signal header');
 assert.equal(await page.locator('#hubPane [data-sig-master]').isChecked(),true,'master switch ON by default');
 const pillLabels=await page.locator('#hubPane [data-sig-tf-filter]').allTextContents();
 assert.ok(pillLabels.length>=2&&pillLabels[0]==='Semua','Riwayat TF pills start with Semua: '+pillLabels.join(','));
 const ov=await page.evaluate(()=>{const s=document.querySelector('#signalOverlay');return {layer:s.dataset.layer,id:s.dataset.signalId,rects:s.querySelectorAll('rect').length,text:s.textContent}});
 assert.equal(ov.layer,'signalOverlayLayer');assert.ok(ov.id,'overlay shows a signal');
 assert.ok(ov.rects>=2&&/Entry/.test(ov.text)&&/TP /.test(ov.text)&&/SL /.test(ov.text),'zone + R:R box with Entry/TP/SL labels: '+JSON.stringify({...ov,text:ov.text.slice(0,120)}));
 await page.evaluate(()=>{const m=document.querySelector('#modalBackdrop .modal');m.scrollTop=m.scrollHeight;const b=document.querySelector('#modalBody');if(b)b.scrollTop=b.scrollHeight});
 await page.locator('#sigHistory').scrollIntoViewIfNeeded();await shot(page,width+'-signal-riwayat-seeded');
 // tap a Riwayat row → sheet closes, chart focused on that signal
 const rowId=await page.locator('#sigHistory [data-sig-focus]').last().getAttribute('data-sig-focus');
 await page.locator('#sigHistory [data-sig-focus]').last().locator('.sig-row-top').click();
 await page.waitForTimeout(600);
 assert.equal(await page.locator('#modalBackdrop').isHidden(),true,'Riwayat tap closes the sheet');
 assert.equal(await page.evaluate(()=>document.querySelector('#signalOverlay').dataset.signalId),rowId,'tapped signal drawn on the active chart');
 assert.equal(await drawingCount(),drawingsBefore,'user drawings untouched by the signal overlay');
 assert.equal(await page.evaluate(()=>document.querySelector('#signalOverlay').closest('#chartStage')!==null),true,'overlay on the active chart (no layout switch)');
 const box=await page.evaluate(()=>{const s=document.querySelector('#signalOverlay'),b=s.getBoundingClientRect(),st=document.querySelector('#chartStage').getBoundingClientRect(),r=s.querySelector('rect');return {w:Math.round(b.width),h:Math.round(b.height),sw:Math.round(st.width),sh:Math.round(st.height),fill:r?getComputedStyle(r).fill:''}});
 assert.ok(box.w===box.sw&&box.h===box.sh,'signal overlay layer covers the chart: '+JSON.stringify(box));assert.notEqual(box.fill,'none','zone/box filled');
 assert.equal(await page.locator('#signalBackBtn').count(),0,'no "Kembali ke Layout Saya" button');
 await shot(page,width+'-signal-overlay-chart');
 // everything OFF again → overlay cleared
 await openSignal();
 await page.locator('#hubPane [data-sig-method="breakout-retest"]').evaluate(el=>{el.checked=false;el.dispatchEvent(new Event('change',{bubbles:true}))});
 await page.waitForTimeout(400);
 assert.equal(await page.evaluate(()=>document.querySelector('#signalOverlay').innerHTML.trim()),'','overlay cleared after all methods OFF');
 await click('#modalClose');await page.waitForTimeout(300);

 // ---------- Task 1: position rows, Edit Posisi, chart badge handles + drag ----------
 await click('[data-mobile-action=analysis]');await page.locator('#analysisHub').waitFor({state:'visible'});await click('[data-hub-action=paper]');
 await page.locator('#paperSheet').waitFor({state:'visible'});
 await click('[data-paper-side=buy]');await page.waitForTimeout(400);
 const row=await page.evaluate(()=>{const r=document.querySelector('#paperOpenList .paper-row');const a=r.querySelector('.paper-row-actions');const kids=[...a.children].map(k=>({c:k.className,l:Math.round(k.getBoundingClientRect().left),t:Math.round((k.getBoundingClientRect().top+k.getBoundingClientRect().bottom)/2),r:Math.round(k.getBoundingClientRect().right)}));return {kids,rowRight:Math.round(r.getBoundingClientRect().right),vw:innerWidth}});
 assert.deepEqual(row.kids.map(k=>k.c.split(' ')[0]),['paper-row-pnl','paper-edit-btn','paper-close-btn'],'row right side = PnL, Edit, Tutup');
 assert.ok(row.kids[0].l<row.kids[1].l&&row.kids[1].l<row.kids[2].l&&Math.max(...row.kids.map(k=>k.t))-Math.min(...row.kids.map(k=>k.t))<=4,'horizontal order: '+JSON.stringify(row.kids));
 assert.ok(row.kids.at(-1).r<=row.vw,'fits '+width+'px');
 await page.locator('#paperOpenList').scrollIntoViewIfNeeded();await shot(page,width+'-position-rows');
 // Edit Posisi inside the sheet
 await click('#paperOpenList [data-paper-edit]');await page.waitForTimeout(300);
 assert.equal(await title(),'Edit Posisi');assert.equal(await page.locator('#paperBackBtn').isVisible(),true,'← back in header');
 assert.equal(await page.locator('#modalClose').isVisible(),true,'✕ visible');
 assert.ok(/Entry/.test(await page.locator('#positionEdit .pe-head').innerText()),'shows entry');
 await click('[data-pe-step=tp][data-dir="1"]');for(let i=0;i<40;i++)await click('[data-pe-step=tp][data-dir="1"]');
 await click('[data-pe-step=sl][data-dir="-1"]');for(let i=0;i<20;i++)await click('[data-pe-step=sl][data-dir="-1"]');
 const est=await page.$$eval('[data-pe-est]',e=>e.map(x=>x.textContent));
 assert.ok(/^Estimasi \+\$/.test(est[0])&&/^Estimasi -\$/.test(est[1]),'real-time $ estimate: '+est.join(' | '));
 await shot(page,width+'-edit-posisi');
 // invalid TP (below entry for Long) → error, not saved
 const tpGood=await page.inputValue('[data-pe-input=tp]');
 await page.fill('[data-pe-input=tp]','1');await click('[data-pe-save]');await page.waitForTimeout(200);
 assert.ok(/TP harus di atas entry/.test(await page.locator('.pe-error').innerText()),'side validation in Edit Posisi');
 await page.fill('[data-pe-input=tp]',tpGood);await click('[data-pe-save]');await page.waitForTimeout(400);
 assert.equal(await title(),'Trading simulasi','Simpan returns to the list');
 assert.ok(/TP /.test(await page.locator('#paperOpenList').innerText()),'TP saved on the position');
 // Android back: Edit → list first, then close
 await click('#paperOpenList [data-paper-edit]');await page.waitForTimeout(300);
 await page.click('[data-pe-clear=sl]');await click('[data-pe-save]');await page.waitForTimeout(300); // quick-clear SL + save
 assert.ok(!/SL /.test(await page.locator('#paperOpenList').innerText()),'SL cleared via quick clear');
 await click('#paperOpenList [data-paper-edit]');await page.waitForTimeout(300);
 await page.evaluate(()=>history.back());await page.waitForTimeout(500);
 assert.equal(await page.locator('#modalBackdrop').isHidden(),false,'back from Edit Posisi keeps the sheet');
 assert.equal(await title(),'Trading simulasi','back returns to the list first');
 await page.evaluate(()=>history.back());await page.waitForTimeout(500);
 assert.equal(await page.locator('#modalBackdrop').isHidden(),true,'second back closes the sheet');
 assert.ok(page.url().startsWith(base),'back did not leave the app');
 // Chart badge: [SL] handle (TP already set) + label + ×; TP level label with price + P&L + ×
 await page.waitForTimeout(300);
 const badge=await page.evaluate(()=>{const b=document.querySelector('.paper-ov .po-badge');return b?{text:b.innerText.replace(/\s+/g,' '),tp:!!b.querySelector('[data-po-create=tp]'),sl:!!b.querySelector('[data-po-create=sl]'),x:!!b.querySelector('[data-po-close]')}:null});
 assert.ok(badge&&/Sim LONG/.test(badge.text)&&!badge.tp&&badge.sl&&badge.x,'badge [SL][Sim LONG …][×] (TP set): '+JSON.stringify(badge));
 const tpLabel=await page.locator('.paper-ov .po-level.po-tp .po-label').innerText();
 assert.ok(/^TP [\d,.]+ \([+-]\$[\d.]+\)$/.test(tpLabel),'TP label "TP price (+$x)": '+tpLabel);
 // remove TP from the chart × → both handles appear
 await page.locator('.paper-ov .po-level.po-tp [data-po-clear]').click();await page.waitForTimeout(300);
 const both=await page.evaluate(()=>[...document.querySelectorAll('.paper-ov .po-badge [data-po-create]')].map(b=>b.dataset.poCreate));
 assert.deepEqual(both,['tp','sl'],'[TP][SL] handles when no levels');
 await shot(page,width+'-badge-handles');
 // Touch drag-to-create TP (CDP touch → pointer events), chart must not pan
 const cdp=await page.context().newCDPSession(page);
 const touch=async(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1}]});
 const h=await page.locator('.paper-ov [data-po-create=tp]').boundingBox();
 const r0=await range();
 let x=h.x+h.width/2,y=h.y+h.height/2;
 await touch('touchStart',x,y);for(let i=1;i<=8;i++){await touch('touchMove',x-i*2,y-i*12);await page.waitForTimeout(16)}
 const mid=await page.evaluate(()=>({preview:!!document.querySelector('.paper-ov .po-preview'),tip:document.querySelector('.paper-ov .po-tip')?.textContent||''}));
 assert.ok(mid.preview&&/^TP [\d,.]+ \(\+\$[\d.]+\)$/.test(mid.tip),'preview line + tooltip while dragging: '+JSON.stringify(mid));
 await shot(page,width+'-drag-preview');
 await touch('touchEnd');await page.waitForTimeout(400);
 assert.equal(await range(),r0,'chart did not pan during the TP drag');
 const tp1=await page.locator('.paper-ov .po-level.po-tp').count();assert.equal(tp1,1,'TP created on release');
 // Touch drag-to-modify the TP label down a bit
 const lb=await page.locator('.paper-ov .po-level.po-tp').boundingBox();const before=await page.locator('.paper-ov .po-level.po-tp .po-label').innerText();
 x=lb.x+lb.width/2;y=lb.y+lb.height/2;await touch('touchStart',x,y);for(let i=1;i<=5;i++){await touch('touchMove',x,y+i*6);await page.waitForTimeout(16)}await touch('touchEnd');await page.waitForTimeout(400);
 const after=await page.locator('.paper-ov .po-level.po-tp .po-label').innerText();
 assert.notEqual(after,before,'TP moved by dragging its label');assert.equal(await range(),r0,'chart did not pan during the TP modify drag');
 // Drag SL handle the wrong way (above entry for Long) → rejected with a toast
 const sh=await page.locator('.paper-ov [data-po-create=sl]').boundingBox();x=sh.x+sh.width/2;y=sh.y+sh.height/2;
 await touch('touchStart',x,y);for(let i=1;i<=5;i++){await touch('touchMove',x,y-i*10);await page.waitForTimeout(16)}await touch('touchEnd');await page.waitForTimeout(300);
 assert.equal(await page.locator('.paper-ov .po-level.po-sl').count(),0,'invalid SL (above entry) rejected');
 // valid SL drag down
 await touch('touchStart',x,y);for(let i=1;i<=6;i++){await touch('touchMove',x,y+i*10);await page.waitForTimeout(16)}await touch('touchEnd');await page.waitForTimeout(400);
 assert.equal(await page.locator('.paper-ov .po-level.po-sl').count(),1,'SL created by dragging down');
 await shot(page,width+'-tp-sl-lines');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no horizontal overflow');
 assert.deepEqual(errors,[],'no JavaScript exceptions at '+width+'px');
 await page.close();
}
try{for(const w of [360,390])await run(w);console.log('Sim trading + signal overlay QA passed (360 + 390 px): rows PnL/Edit/Tutup, Edit Posisi (+back), badge [TP][SL] handles, touch drag create/modify without chart pan, side validation, seeded Riwayat, overlay zone + R:R box, Riwayat tap focus+pin, master switch + TF pills, no Snapshot toggle, all OFF clears, no Kelola Layout Sinyal.')}
catch(e){await reportFailure('sim-signal-smoke',e,browser.contexts().flatMap(c=>c.pages())).catch(()=>{});throw e}
finally{await browser.close();await new Promise(r=>server.close(r))}
