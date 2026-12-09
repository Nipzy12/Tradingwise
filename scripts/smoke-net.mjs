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
