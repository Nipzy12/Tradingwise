// Floating Buy/Sell widget — one-click trading (Tahap 3). Pola drag + simpan posisi sama
// seperti floating-favorites (Tahap 2): posisi disimpan sebagai rasio 0..1 di hybrid light
// store (kategori widgetPositions, key 'buySell'), tahan rotasi/resize.
//
// Kejujuran harga: feed live Tradingwise TIDAK menyediakan bid/ask terpisah — yang ada
// hanya harga terakhir (last). Karena itu SELL dan BUY menampilkan harga last yang sama
// sebagai referensi, dan Spread menampilkan '–' (bukan angka karangan). Order tetap
// dieksekusi di harga last, sama seperti tombol BELI/JUAL yang sudah ada sebelumnya.
// Di Bar Replay, Bid/Ask berasal dari mid ± spread/2 (spread default 0) — lihat replay.
import {normalizeBarPosition,clampBar,barRatio,barFromRatio} from './mobile-drawing-model.js';
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
// Posisi default: pojok kiri atas sel grafik (Fase 1). Posisi tersimpan user tidak diubah.
export function normalizeBuySellPosition(v){return normalizeBarPosition(v)||{x:0.02,y:0.03}}
// Harga yang ditampilkan widget dari harga last: bid = ask = last (tidak ada bid/ask asli).
export function widgetPrices(last){const p=Number(last);return Number.isFinite(p)&&p>0?{bid:p,ask:p,bidAskAvailable:false,spread:null}:{bid:null,ask:null,bidAskAvailable:false,spread:null}}
export const spreadLabel=()=>'–';
export function mountBuySellWidget({stage,getVisible,getPrice,getLot,setLot,onBuy,onSell,formatPrice,loadPosition,savePosition}={}){
 if(!stage)throw new Error('BuySellWidget butuh stage chart');
 const box=document.createElement('div');
 box.className='buysell-widget hidden';
 box.setAttribute('role','group');box.setAttribute('aria-label','Tombol Beli / Jual');
 stage.appendChild(box);
 let pos=normalizeBuySellPosition(loadPosition?.());
 let drag=null,visible=false,lastPrice=null,lot=getLot?.()??0.01;
 const place=()=>{
  const s=stage.getBoundingClientRect(),b=box.getBoundingClientRect();
  const p=barFromRatio(pos,{w:s.width,h:s.height},{w:b.width||220,h:b.height||44});
  box.style.left=p.left+'px';box.style.top=p.top+'px';
 };
 const render=()=>{
  visible=Boolean(getVisible?.());
  box.classList.toggle('hidden',!visible);
  if(!visible)return;
  const {bid,ask}=widgetPrices(lastPrice);
  const fmt=v=>v===null||v===undefined?'–':(formatPrice?formatPrice(v):String(v));
  box.innerHTML='<button type="button" class="bs-grip" data-bs-grip aria-label="Geser widget" title="Geser posisi widget">⋮⋮</button>'
   +'<button type="button" class="bs-sell" data-bs-side="sell"><span>SELL</span><b>'+esc(fmt(bid))+'</b></button>'
   +'<label class="bs-lot"><span>Lot</span><input type="number" data-bs-lot min="0.000001" step="any" inputmode="decimal" value="'+esc(String(lot))+'" aria-label="Lot"></label>'
   +'<span class="bs-spread" title="Feed tidak menyediakan bid/ask — harga di atas adalah harga terakhir (last), bukan Bid/Ask asli."><span>Spread</span><b>–</b></span>'
   +'<button type="button" class="bs-buy" data-bs-side="buy"><span>BUY</span><b>'+esc(fmt(ask))+'</b></button>';
  place();
 };
 const updatePrice=price=>{lastPrice=price;if(!visible)return;const {bid,ask}=widgetPrices(price);
  const fmt=v=>v===null?'–':(formatPrice?formatPrice(v):String(v));
  const sell=box.querySelector('.bs-sell b'),buy=box.querySelector('.bs-buy b');
  if(sell)sell.textContent=fmt(bid);if(buy)buy.textContent=fmt(ask)};
 box.addEventListener('click',e=>{
  const b=e.target.closest('[data-bs-side]');
  if(b){if(b.dataset.bsSide==='sell')onSell?.(Number(box.querySelector('[data-bs-lot]')?.value)||lot);else onBuy?.(Number(box.querySelector('[data-bs-lot]')?.value)||lot);return}
 });
 box.addEventListener('change',e=>{if(e.target.matches('[data-bs-lot]')){const v=Number(e.target.value);if(v>0){lot=v;setLot?.(v)}}});
 box.addEventListener('pointerdown',e=>{
  if(!e.target.closest('[data-bs-grip]')||e.button!==0)return;
  e.preventDefault();
  const s=stage.getBoundingClientRect(),b=box.getBoundingClientRect();
  drag={dx:e.clientX-b.left,dy:e.clientY-b.top,stage:s,bar:{w:b.width,h:b.height}};
  try{box.setPointerCapture(e.pointerId)}catch{}
 });
 box.addEventListener('pointermove',e=>{
  if(!drag)return;
  const p=clampBar(e.clientX-drag.stage.left-drag.dx,e.clientY-drag.stage.top-drag.dy,drag.stage,drag.bar);
  box.style.left=p.left+'px';box.style.top=p.top+'px';
 });
 const endDrag=()=>{
  if(!drag)return;
  const s=stage.getBoundingClientRect(),b=box.getBoundingClientRect();
  pos=barRatio({left:b.left-s.left,top:b.top-s.top},{w:s.width,h:s.height},{w:b.width,h:b.height});
  savePosition?.({...pos});drag=null;
 };
 box.addEventListener('pointerup',endDrag);
 box.addEventListener('pointercancel',endDrag);
 window.addEventListener('resize',()=>{if(!box.classList.contains('hidden'))place()});
 return {render,place,updatePrice,el:box,get position(){return {...pos}},get visible(){return visible},destroy(){box.remove()}};
}
