// Hermetic network for the Chromium smokes: the suites run on market fixtures only (local mock server),
// so every request that leaves 127.0.0.1 is cut off. Without this, CI runners (open internet) reach the real
// Binance / Deriv endpoints that the app calls browser-direct, while local runs (no egress) fall back to the
// fixtures, and the two environments test different data and timing. The Lightweight Charts CDN script is
// served from the local npm package instead.
import {resolve} from 'node:path';
const LWC=/^https:\/\/cdn\.jsdelivr\.net\/npm\/lightweight-charts@/;
const isLocal=u=>{try{const h=new URL(u).hostname;return h==='127.0.0.1'||h==='localhost'}catch{return false}};
export async function hermeticPage(page,{bundle=resolve('node_modules/lightweight-charts/dist/lightweight-charts.standalone.production.js')}={}){
 // Registered first, so routes a suite adds later (they take precedence in Playwright) still win.
 await page.route(url=>!isLocal(url.href),route=>{
  const u=route.request().url();
  if(LWC.test(u))return route.fulfill({path:bundle,contentType:'application/javascript'});
  return route.abort('internetdisconnected');
 });
 await page.routeWebSocket(url=>!isLocal(url.href),ws=>ws.close({code:1011,reason:'offline smoke'}));
 return page;
}
// Wrap browser.newPage so every page a suite opens is hermetic.
export function hermeticBrowser(browser,opts){
 const open=browser.newPage.bind(browser);
 browser.newPage=async(...a)=>hermeticPage(await open(...a),opts);
 return browser;
}
// CI diagnostics: job logs and artifacts need a GitHub login, but check-run annotations are public. On failure,
// print the error, the failing line (stack) and a small DOM snapshot of each open page as a GitHub ::error::.
export async function reportFailure(title,err,pages=[]){
 const state=[];
 for(const p of pages){try{state.push(await p.evaluate(()=>{
  const vis=el=>!!el&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden';
  const at=sel=>{const el=document.querySelector(sel);if(!vis(el))return null;const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+Math.min(r.height/2,24),hit=document.elementFromPoint(x,y);return (hit?hit.tagName.toLowerCase()+(hit.id?'#'+hit.id:'')+(hit.className&&typeof hit.className==='string'?'.'+hit.className.trim().split(/\s+/).slice(0,2).join('.'):''):'none')+(hit&&el.contains(hit)?' (inside)':' (COVERS)')};
  return {w:innerWidth,h:innerHeight,modal:vis(document.getElementById('modalBackdrop'))?(document.getElementById('modalTitle')?.textContent||'?'):'',
   popups:[...document.querySelectorAll('.signal-popup')].filter(vis).map(e=>e.textContent.trim().slice(0,80)),
   toasts:[...document.querySelectorAll('.toast')].filter(vis).map(e=>e.textContent.trim().slice(0,80)).slice(-3),
   tabs:document.querySelector('#drawingCategoryTabs')?{left:document.querySelector('#drawingCategoryTabs').scrollLeft,hit:at('#drawingCategoryTabs')}:null,
   list:document.querySelector('#drawingToolList')?{hit:at('#drawingToolList'),tab:document.querySelector('[data-drawing-tab][aria-selected=true]')?.dataset.drawingTab}:null,
   active:document.activeElement?.id||document.activeElement?.tagName}}))}catch(e){state.push('eval failed: '+e.message.slice(0,80))}}
 const stack=String(err?.stack||err).split('\n').filter(l=>/\.mjs:\d+/.test(l)).slice(0,3).join(' | ');
 const msg=String(err?.message||err).split('\n').slice(0,6).join(' ').slice(0,700)+'\nat '+stack+'\nstate '+JSON.stringify(state).slice(0,1500);
 const esc=s=>s.replace(/%/g,'%25').replace(/\r/g,'%0D').replace(/\n/g,'%0A');
 console.log('::error title='+esc(title).replace(/[:,]/g,' ')+'::'+esc(msg));
}
