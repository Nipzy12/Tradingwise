import test from 'node:test';
import assert from 'node:assert/strict';
import {moreMenu} from '../src/mobile-drawing-model.js';
import {normalizeDrawing,visibleOnTimeframe,pastedDrawing,PASTE_OFFSET_BARS,TOOL_IDS} from '../src/drawing-model.js';
import {flipPatch,AUTO_FIB_TYPES,AUTO_PATTERN_TYPES} from '../src/auto-detect.js';

const candles=Array.from({length:60},(_,i)=>({time:1_700_000_000+i*3600,open:100,high:101,low:99,close:100}));
const labels=m=>m.map(x=>x.sep?'---':x.label);

test('••• menu: order, separators, Smart badge and submenus',()=>{
 const m=moreMenu({type:'fibo'},{tf:'1h'});
 assert.deepEqual(labels(m),['Auto Detect','---','Balik Arah','Urutan visual','Visibilitas interval','---','Duplikat','Salin','---','Pengaturan','Kunci','Sembunyikan']);
 assert.equal(m[0].badge,'Smart');assert.equal(m[0].icon,'✨');assert.equal(m[2].icon,'⇅');
 assert.deepEqual(m[3].sub.map(x=>x.label),['Bawa ke depan','Kirim ke belakang']);
 assert.deepEqual(m[4].sub.map(x=>x.id),['tfAll','tfCurrent']);assert.match(m[4].sub[1].label,/Timeframe aktif saja \(1H\)/i);
 assert.equal(m.find(x=>x.id==='duplicate').hint,'Ctrl + Drag');assert.equal(m.find(x=>x.id==='copy').hint,'Ctrl + C');
 assert.equal(m.at(-1).id,'hide');
});

test('••• menu enabled states: Auto Detect for fib & patterns on time charts, Balik Arah only for fibs',()=>{
 for(const t of TOOL_IDS){
  const m=moreMenu({type:t},{tf:'1h'}),auto=m[0].enabled,flip=m[2].enabled;
  assert.equal(auto,AUTO_FIB_TYPES.includes(t)||AUTO_PATTERN_TYPES.includes(t),t);
  assert.equal(flip,AUTO_FIB_TYPES.includes(t),t);
 }
 const nontime=moreMenu({type:'fibo'},{tf:'100t',timeBased:false});
 assert.equal(nontime[0].enabled,false);assert.equal(nontime[0].reason,'nontime');
 assert.equal(moreMenu({type:'fibo',locked:true}).find(x=>x.id==='lock').label,'Buka kunci');
});

test('Visibilitas interval: checkmark on the current choice, hides on another timeframe',()=>{
 const base={id:'v',type:'trend',a:{time:candles[5].time,price:100},b:{time:candles[20].time,price:101}};
 const all=normalizeDrawing(base,candles);
 let m=moreMenu(all,{tf:'1h'});assert.equal(m[4].sub[0].checked,true);assert.equal(m[4].sub[1].checked,false);
 const only=normalizeDrawing({...all,visibleTimeframes:['1h']},candles);
 m=moreMenu(only,{tf:'1h'});assert.equal(m[4].sub[0].checked,false);assert.equal(m[4].sub[1].checked,true);
 assert.equal(visibleOnTimeframe(only,'1h'),true);assert.equal(visibleOnTimeframe(only,'15m'),false);
 assert.equal(moreMenu(only,{tf:'15m'})[4].sub[1].checked,false,'different TF: neither choice matches');
 assert.equal(visibleOnTimeframe(normalizeDrawing({...only,visibleTimeframes:'all'},candles),'15m'),true);
});

test('Balik Arah swaps the fib anchors and survives normalization',()=>{
 const d=normalizeDrawing({id:'f',type:'fibo',a:{time:candles[5].time,price:90},b:{time:candles[30].time,price:120}},candles);
 const flipped=normalizeDrawing({...d,...flipPatch(d)},candles);
 assert.equal(flipped.a.time,candles[30].time);assert.equal(flipped.a.price,120);assert.equal(flipped.b.time,candles[5].time);assert.equal(flipped.b.price,90);
 assert.equal(flipped.id,'f');assert.deepEqual(flipped.style,d.style);
});

test('Salin / Ctrl+V: pasted copy is offset by a few bars, keeps prices and loses id / lock / hidden',()=>{
 const d=normalizeDrawing({id:'p',type:'xabcd',locked:true,a:{time:candles[5].time,price:90},b:{time:candles[10].time,price:110},c:{time:candles[15].time,price:95},d:{time:candles[20].time,price:105},e:{time:candles[25].time,price:92}},candles);
 const p=pastedDrawing(d,candles);
 assert.equal(p.id,undefined);assert.equal(p.locked,false);assert.equal(p.hidden,false);
 for(const k of ['a','b','c','d','e']){assert.equal(p[k].time,d[k].time+PASTE_OFFSET_BARS*3600,k);assert.equal(p[k].price,d[k].price)}
 assert.ok(normalizeDrawing(p,candles));
});
