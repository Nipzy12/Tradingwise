// Auto Detect rework: ••• submenu model, per-drawing master persistence, snap/track patch,
// manual-drag override, catalog entry point removed.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {moreMenu} from '../src/mobile-drawing-model.js';
import {normalizeDrawing,shiftDrawing,pastedDrawing} from '../src/drawing-model.js';
import {autoTrackPatch,patchMovesDrawing} from '../src/swing-pivots.js';

function fixture(extra=0){
 const pts=[[0,100],[10,90],[20,120],[30,105],[40,135],[50,115],[60,140],[70,125],[80,150]];
 const candles=[];
 for(let i=0;i<=80+extra;i++){
  let price=140;
  for(let k=0;k+1<pts.length;k++){const [x0,y0]=pts[k],[x1,y1]=pts[k+1];if(i>=x0&&i<=x1){price=y0+(y1-y0)*(i-x0)/(x1-x0);break}}
  if(i>80)price=150-(i-80);
  candles.push({time:1700000000+i*3600,open:price,high:price+0.4,low:price-0.4,close:price,volume:1});
 }
 return candles;
}
const candles=fixture();

test('••• menu: Auto Detect is a submenu for fib/pattern, badge state follows drawing master',()=>{
 const off=moreMenu({type:'fibo'},{tf:'1h'})[0];
 assert.equal(off.submenu,'autoDetect');assert.equal(off.badge,'Smart');assert.equal(off.badgeOn,false);assert.equal(off.enabled,true);
 const on=moreMenu({type:'fibo',autoDetect:true},{tf:'1h'})[0];
 assert.equal(on.badgeOn,true);assert.equal(on.submenu,'autoDetect');
 assert.equal(moreMenu({type:'xabcd',autoDetect:true},{tf:'1h'})[0].submenu,'autoDetect');
 const trend=moreMenu({type:'trend'},{tf:'1h'})[0];
 assert.equal(trend.submenu,'autoDetect');assert.equal(trend.enabled,true); // Trendline now has its own scope
 const rect=moreMenu({type:'rectangle'},{tf:'1h'})[0];
 assert.equal(rect.submenu,null);assert.equal(rect.enabled,false); // non-auto tool unchanged
 const nontime=moreMenu({type:'fibo',autoDetect:true},{tf:'100t',timeBased:false})[0];
 assert.equal(nontime.submenu,null);assert.equal(nontime.reason,'nontime');
 // order preserved: Auto Detect above Balik Arah / Urutan visual
 const labels=moreMenu({type:'fibo'},{tf:'1h'}).map(x=>x.sep?'---':x.label);
 assert.deepEqual(labels.slice(0,5),['Auto Detect','---','Balik Arah','Urutan visual','Visibilitas interval']);
});

test('per-drawing master persists through normalize (reload/TF), absent when OFF',()=>{
 const base={id:'f1',type:'fibo',a:{time:candles[10].time,price:89.6},b:{time:candles[20].time,price:120.4}};
 const on=normalizeDrawing({...base,autoDetect:true},candles);
 assert.equal(on.autoDetect,true);
 assert.equal(normalizeDrawing(JSON.parse(JSON.stringify(on)),candles).autoDetect,true);
 assert.ok(!('autoDetect' in normalizeDrawing(base,candles)));
 assert.ok(!('autoDetect' in normalizeDrawing({...base,autoDetect:false},candles)));
});

test('manual shift / paste clears master (body drag, duplicate, Ctrl+V)',()=>{
 const d=normalizeDrawing({id:'f1',type:'fibo',autoDetect:true,a:{time:candles[10].time,price:89.6},b:{time:candles[20].time,price:120.4}},candles);
 assert.ok(!('autoDetect' in shiftDrawing(d,candles,2,1)));
 assert.ok(!('autoDetect' in pastedDrawing(d,candles)));
});

test('snap/track: fib anchors = latest swing leg; new candle leg moves patch; no-move detected',()=>{
 const d={type:'fibo',a:{time:0,price:1},b:{time:1,price:2}};
 const patch=autoTrackPatch(d,candles,{sensitivity:'normal'});
 assert.ok(patch);assert.equal(patch.reverse,true);
 // latest CONFIRMED leg (pivot at 80 needs 3 right bars: anti-repaint)
 assert.equal(patch.a.time,candles[60].time);assert.ok(Math.abs(patch.a.price-140.4)<1e-9);
 assert.equal(patch.b.time,candles[70].time);assert.ok(Math.abs(patch.b.price-124.6)<1e-9);
 assert.equal(patchMovesDrawing(d,patch),true);
 const snapped=normalizeDrawing({id:'f2',type:'fibo',autoDetect:true,...patch},candles);
 assert.equal(patchMovesDrawing(snapped,autoTrackPatch(snapped,candles,{sensitivity:'normal'})),false);
 // later candles form a new leg (80 high -> falling): patch follows
 const later=fixture(15);
 const patch2=autoTrackPatch(snapped,later,{sensitivity:'normal'});
 assert.ok(patchMovesDrawing(snapped,patch2));
 assert.equal(patch2.a.time,later[70].time);assert.equal(patch2.b.time,later[80].time);
});

test('snap/track: 3-point fib uses A-B-C, pattern/trendline finder, other tools null',()=>{
 const ext=autoTrackPatch({type:'fibExtension'},candles,{sensitivity:'normal'});
 assert.ok(ext.a&&ext.b&&ext.c);
 const pat=autoTrackPatch({type:'abcd'},candles,{sensitivity:'normal',range:{from:0,to:80}});
 assert.ok(pat&&pat.a&&pat.b&&pat.c&&pat.d);
 assert.ok(autoTrackPatch({type:'trend'},candles,{range:{from:0,to:80}})?.a,'trendline snaps to pivots');
 assert.equal(autoTrackPatch({type:'rectangle'},candles,{}),null);
 assert.equal(autoTrackPatch({type:'fibo'},candles.slice(0,5),{}),null);
});

test('standalone entry point gone: no catalog row / modal wiring in source',()=>{
 const ind=readFileSync(new URL('../src/indicator-ui.js',import.meta.url),'utf8');
 const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
 assert.ok(!ind.includes('data-auto-detect'));assert.ok(!ind.includes('Auto-Detect Fibo &amp; Pattern'));
 assert.ok(!app.includes('autoFiboModal'));assert.ok(!app.includes('onAutoDetect'));
 assert.match(app,/autoDetect:\{settings:/); // wired into floating toolbar instead
});
