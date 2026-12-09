// Ringkasan TP/SL di panel Trading simulasi (mobile). Pure, dites di Node.
// Aturan: sisi yang kosong / null / bukan angka → "Belum diatur" — JANGAN dihitung
// terhadap 0 (bug lama: "+378011 poin"). Tiap sisi independen.
import {ticksBetween} from './position-model.js';

export function parseLevel(value){
  if(value===null||value===undefined)return null;
  const text=String(value).trim().replace(',','.');
  if(!text)return null;
  const n=Number(text);
  return Number.isFinite(n)&&n>0?n:null;
}

const defaultMoney=n=>Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});

export function paperLevelSummary({price,qty,side='buy',tp,sl,tick,pnlAt,money=defaultMoney}={}){
  const tpLevel=parseLevel(tp),slLevel=parseLevel(sl);
  const live=Number.isFinite(Number(price))&&Number(price)>0&&Number(qty)>0&&Number(tick)>0;
  const part=(label,level,kind)=>{
    if(level===null)return label+': Belum diatur';
    if(!live)return label+': '+level;
    const pts=ticksBetween(Number(price),level,Number(tick));
    const favourable=side==='sell'?level<price:level>price;
    const pnl=typeof pnlAt==='function'?pnlAt(level):null;
    const sign=favourable?'+':'−';
    return label+': '+sign+pts+' poin'+(Number.isFinite(pnl)?' · '+(pnl>=0?'+':'−')+'$'+money(Math.abs(pnl)):'');
  };
  return part('TP',tpLevel,'tp')+' • '+part('SL',slLevel,'sl');
}
