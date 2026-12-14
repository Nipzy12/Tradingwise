// Auto-Detect Fibo chunk 1: swing pivots, level math, confluence, touch alert, settings, culling.
import test from 'node:test';
import assert from 'node:assert/strict';
import {detectSwingPivots,swingStructures,abcTriple,suggestSensitivity,sensitivityDepth} from '../src/swing-pivots.js';
import {normalizeAutoFiboSettings,loadAutoFiboSettings,saveAutoFiboSettings,AUTO_FIBO_DEFAULTS,levelPrice,fibLevels,setupLevels,breakoutLevels,trendExtensionLevels,fanPriceAt,timeZoneBars,htfFor,levelConfluence,createTouchAlert} from '../src/auto-fibo.js';
import {AutoFiboOverlay} from '../src/auto-fibo-overlay.js';
import {autoDetectSubmenuHtml} from '../src/auto-fibo-panel.js';

// Zigzag fixture: lows/highs at known indexes with wick extremes.
function fixture(){
 const pts=[[0,100],[10,90],[20,120],[30,105],[40,135],[50,115],[60,140]];
 const candles=[];
 for(let i=0;i<=70;i++){
  let price=115;
  for(let k=0;k+1<pts.length;k++){const [x0,y0]=pts[k],[x1,y1]=pts[k+1];if(i>=x0&&i<=x1){price=y0+(y1-y0)*(i-x0)/(x1-x0);break}}
  if(i>60)price=140-(i-60);
  candles.push({time:1700000000+i*3600,open:price,high:price+0.4,low:price-0.4,close:price,volume:1});
 }
 return candles;
}
test('detectSwingPivots finds wick extremes per sensitivity, confirmedAt = index+depth',()=>{
 const c=fixture();
 for(const [sens,depth] of [['ketat',2],['normal',3],['lebar',5]]){
  const {pivots,depth:d}=detectSwingPivots(c,{sensitivity:sens});
  assert.equal(d,depth);
  const highs=pivots.filter(p=>p.type==='high').map(p=>p.index);
  const lows=pivots.filter(p=>p.type==='low').map(p=>p.index);
  assert.ok(highs.includes(40),sens+' high 40 in '+highs);
  assert.ok(lows.includes(10),sens+' low 10 in '+lows);
  for(const p of pivots)assert.equal(p.confirmedAt,p.index+depth);
  // wick price, not close
  const h=pivots.find(p=>p.index===40);assert.ok(Math.abs(h.price-135.4)<1e-9);
 }
});
test('no look-ahead: pivot absent until depth bars after it exist',()=>{
 const c=fixture();
 const before=detectSwingPivots(c.slice(0,43),{sensitivity:'normal'}).pivots; // bars 0..42, high@40 needs 43
 assert.ok(!before.some(p=>p.index===40));
 const after=detectSwingPivots(c.slice(0,44),{sensitivity:'normal'}).pivots;
 assert.ok(after.some(p=>p.index===40));
});
test('suggestSensitivity by timeframe, user depth override wins',()=>{
 assert.equal(suggestSensitivity(60),'ketat');assert.equal(suggestSensitivity(15*60),'ketat');
 assert.equal(suggestSensitivity(3600),'normal');assert.equal(suggestSensitivity(4*3600),'lebar');
 assert.equal(sensitivityDepth('bogus'),3);
});
test('swingStructures: latest leg + history count, abcTriple',()=>{
 const {pivots}=detectSwingPivots(fixture(),{sensitivity:'normal'});
 const one=swingStructures(pivots,1),three=swingStructures(pivots,3);
 assert.equal(one.length,1);assert.equal(three.length,3);
 assert.equal(one[0].b.index,60);assert.equal(one[0].direction,'bullish');
 assert.ok(Math.abs(one[0].range-(140.4-114.6))<1e-9);
 const abc=abcTriple(pivots);assert.equal(abc.c.index,60);assert.equal(abc.direction,'bearish');
});
const bull={a:{index:10,price:100,type:'low'},b:{index:20,price:200,type:'high'},direction:'bullish',range:100};
const bear={a:{index:10,price:200,type:'high'},b:{index:20,price:100,type:'low'},direction:'bearish',range:100};
test('level math: 0 at end, 1 at origin, 0.618 pullback, extensions beyond end',()=>{
 assert.equal(levelPrice(bull,0),200);assert.equal(levelPrice(bull,1),100);
 assert.ok(Math.abs(levelPrice(bull,.618)-138.2)<1e-9);
 assert.ok(Math.abs(levelPrice(bear,.618)-161.8)<1e-9);
 const su=setupLevels(bull);
 assert.equal(su.entryFrom,150);assert.ok(Math.abs(su.entryTo-138.2)<1e-9);
 assert.equal(su.sl,95); // beyond origin 1.0 by 5% of swing
 assert.ok(Math.abs(su.tps[0].price-227.2)<1e-9);assert.ok(Math.abs(su.tps[1].price-261.8)<1e-9);
 const bo=breakoutLevels(bull,201);
 assert.equal(bo.broken,true);
 assert.ok(Math.abs(bo.levels[0].price-227.2)<1e-9); // 1.272 origin-based == -0.272 end-based
 assert.ok(Math.abs(bo.levels[2].price-361.8)<1e-9);
 assert.equal(breakoutLevels(bull,199).broken,false);
 assert.equal(fibLevels(bull).length,7);
});
test('trend extension, fan, time zone, htf mapping',()=>{
 const abc={a:{index:0,price:100},b:{index:10,price:200},c:{index:16,price:150},direction:'bullish'};
 const lv=trendExtensionLevels(abc);
 assert.deepEqual(lv.map(x=>x.ratio),[1,1.272,1.618,2.618]);assert.equal(lv[0].price,250);assert.ok(Math.abs(lv[2].price-311.8)<1e-9);
 assert.equal(fanPriceAt(bull,.5,20),150); // ray through (b.index, 0.5 level)
 assert.ok(Math.abs(fanPriceAt(bull,.5,30)-200)<1e-9);
 assert.deepEqual(timeZoneBars(bull).map(x=>x.index),[21,22,23,25,28,33]);
 assert.equal(htfFor(900),'4h');assert.equal(htfFor(3600),'1d');assert.equal(htfFor(14400),'1w');assert.equal(htfFor(86400),null);
});
test('confluence overlap with S&D zone / FVG only',()=>{
 const zones=[{top:140,bottom:135,type:'demand'}],fvgs=[{top:162,bottom:160}];
 assert.deepEqual(levelConfluence(138.2,zones,fvgs),{kind:'snd',type:'demand'});
 assert.deepEqual(levelConfluence(161,zones,fvgs),{kind:'fvg',type:null});
 assert.equal(levelConfluence(150,zones,fvgs),null);
});
test('touch alert fires once, re-arms after leaving',()=>{
 const a=createTouchAlert();
 assert.equal(a.update(150,138.2,100),false);
 assert.equal(a.update(138.5,138.2,100),true);
 assert.equal(a.update(138.4,138.2,100),false); // still hovering
 assert.equal(a.update(145,138.2,100),false);   // left -> re-arm
 assert.equal(a.update(138.1,138.2,100),true);
});
test('settings v2 defaults: core-only per tool, normalize + persistence round-trip',()=>{
 assert.equal(AUTO_FIBO_DEFAULTS.version,2);
 assert.equal(AUTO_FIBO_DEFAULTS.tools.fibRetracement.ote,true);
 assert.equal(AUTO_FIBO_DEFAULTS.tools.fibRetracement.equilibrium,false,'clean default: OTE only');
 assert.equal(AUTO_FIBO_DEFAULTS.tools.fibFan.fanAlert,false);
 const s=normalizeAutoFiboSettings({version:2,sensitivity:'bogus',preset:'zona',history:9,tools:{fibFan:{fanAlert:true,fan382:'x'}},alertLevel:.786});
 assert.equal(s.sensitivity,'normal');assert.equal(s.preset,'zona');assert.equal(s.history,1);
 assert.equal(s.tools.fibFan.fanAlert,true);assert.equal(s.tools.fibFan.fan382,true,'core default kept');
 assert.equal(s.alertLevel,.786);
 const store={m:{},getItem(k){return this.m[k]??null},setItem(k,v){this.m[k]=v}};
 saveAutoFiboSettings(store,s);
 assert.deepEqual(loadAutoFiboSettings(store),s);
 assert.equal(loadAutoFiboSettings({getItem:()=>'{bad'}).tools.fibRetracement.ote,true);
});
test('submenu: master first, visual controls, scoped toggles per tool only',()=>{
 const s=normalizeAutoFiboSettings({});
 const fib=autoDetectSubmenuHtml({type:'fibo',on:true,settings:s});
 assert.ok(fib.indexOf('data-af-master')<fib.indexOf('Sensitivitas Pivot'));
 assert.match(fib,/data-af-master[^>]*checked/);assert.match(fib,/mdp-badge on/);
 for(const label of ['Ketat','Normal','Lebar','Ringkas','Lengkap','Zona Blok','1 Aktif Terbaru','Zona OTE / Golden Pocket','Zona Equilibrium 50%','Setup Entry + Auto SL &amp; TP','Target Ekstensi Breakout','Referensi Multi-Timeframe (HTF)','Filter Confluence S&amp;D/FVG','Alert Sentuh 0.618/0.786'])assert.ok(fib.includes(label),label);
 assert.equal((fib.match(/data-af-toggle="tool:/g)||[]).length,7,'retracement: 7 scoped toggles');
 assert.ok(!/Fan 0\.382|Deret 1|Target Ekstensi 1\.618/.test(fib),'no fan/timezone/extension on retracement');
 const fan=autoDetectSubmenuHtml({type:'fibFan',on:true,settings:s});
 assert.equal((fan.match(/data-af-toggle="tool:/g)||[]).length,4);
 assert.ok(fan.includes('Alert Breakout Fan')&&!fan.includes('Golden Pocket'));
 const pat=autoDetectSubmenuHtml({type:'xabcd',on:false,settings:s});
 assert.match(pat,/Filter Arah/);assert.match(pat,/Kunci Close Candle/);
 assert.equal((pat.match(/data-af-toggle="tool:harmonic:/g)||[]).length,5);
 assert.ok(!pat.includes('data-af-toggle="tool:fib'));
 assert.ok(!/Binance|Biquote|Deriv|Forex Factory/i.test(fib+fan+pat));
});
// Overlay culling with a fake chart: structure fully off-left draws nothing; texts bound to box X.
function fakeOverlay(offset){
 const root={parentElement:{clientWidth:400,clientHeight:300},dataset:{},innerHTML:'',setAttribute(){}};
 const chart={candles:Array.from({length:80},(_,i)=>({time:i,open:1,high:2,low:0,close:1})),
  logicalToCoordinate:i=>offset+i*5,priceToCoordinate:p=>300-p};
 return {root,ov:new AutoFiboOverlay(chart,root,{format:v=>String(Math.round(v)),scaleWidth:()=>60})};
}
const data=preset=>({structures:[bull],abc:null,settings:normalizeAutoFiboSettings({preset}),scopes:{fibRetracement:{ote:true,equilibrium:true}},zones:[],fvgs:[],htf:null,lastClose:190});
test('overlay culling: off-left structure skipped, no stuck text; on-screen texts at box X+6',()=>{
 const off=fakeOverlay(-1000);off.ov.setData(data('ringkas'));
 assert.equal(off.root.innerHTML,'');assert.ok(Number(off.root.dataset.culled)>0);
 const on=fakeOverlay(0);on.ov.setData(data('ringkas'));
 assert.match(on.root.innerHTML,/0\.618/);
 assert.ok(on.root.innerHTML.includes('x="'+(10*5+6)+'"')); // a.index*5+6, not clamped to edge
 assert.match(on.root.innerHTML,/autoFiboPlotClip/);
 const zona=fakeOverlay(0);zona.ov.setData(data('zona'));
 assert.match(zona.root.innerHTML,/Golden Pocket/);
 assert.ok(!zona.root.innerHTML.includes('>0.618<')); // no full ratio lines in Zona Blok
 const lengkap=fakeOverlay(0);lengkap.ov.setData(data('lengkap'));
 assert.match(lengkap.root.innerHTML,/61\.8%/);
});
