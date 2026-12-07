// SVG for Long / Short position drawings (zones, entry line, stat badges, handles). Used by DrawingLayer.render().
import {positionMetrics,positionBadges,normalizePositionStyle} from './position-model.js';
import {displaySymbolPrice} from './price-format.js';
const FONT='-apple-system,Roboto,Arial,sans-serif';
export function positionBox(a,b){const start=a.x,end=Math.max(b.x,a.x+12);return {start,end}}
function badge(group,{x,y,lines,fill,fg,edge,font,kind,place,right,bottom,n,enc,avoid}){
 if(!lines.length)return null;const lh=Math.round(font*1.35),h=lines.length*lh+8,w=Math.ceil(Math.max(...lines.map(l=>l.length))*font*.56+16);
 let top=place==='above'?y-h-6:place==='below'?y+6:y-h/2;
 // keep TP / SL badges clear of the entry badge when the zones are short
 if(avoid&&place==='above')top=Math.min(top,avoid.top-h-3);if(avoid&&place==='below')top=Math.max(top,avoid.top+avoid.h+3);
 top=Math.max(2,Math.min(bottom-h-2,top));const left=Math.max(2,Math.min(right-w-2,x-w/2));
 group.push('<g data-pos-badge="'+kind+'" pointer-events="none"><rect x="'+n(left)+'" y="'+n(top)+'" width="'+w+'" height="'+h+'" rx="3" fill="'+fill+'"'+(edge?' stroke="'+edge+'" stroke-width="1"':'')+'/>'+lines.map((l,i)=>'<text x="'+n(left+w/2)+'" y="'+n(top+4+lh*i+lh*.78)+'" text-anchor="middle" font-size="'+font+'" font-family="'+FONT+'" fill="'+fg+'">'+enc(l)+'</text>').join('')+'</g>');
 return {top,h};
}
// ctx: {d,a,b,c,right,bottom,style,group,showStats,chart,symbol,n,enc,dash}
export function renderPosition({d,a,b,c,right,bottom,style,group,showStats,chart,symbol,n,enc,dash}){
 const m=positionMetrics(d,{symbol,rate:chart.candles?.at?.(-1)?.close});if(!c||!m)return null;
 const pos=normalizePositionStyle(d.pos),{start,end}=positionBox(a,b),long=d.type!=='short',w=Math.max(1,end-start);
 const zone=(y1,y2,fill,kind)=>group.push('<rect data-pos-zone="'+kind+'" x="'+n(start)+'" y="'+n(Math.min(y1,y2))+'" width="'+n(w)+'" height="'+Math.max(1,n(Math.abs(y2-y1)))+'" fill="'+fill+'" fill-opacity="0.2" stroke="none" pointer-events="all"/>');
 zone(a.y,b.y,pos.targetColor,'tp');zone(a.y,c.y,pos.stopColor,'sl');
 group.push('<line x1="'+n(start)+'" y1="'+n(a.y)+'" x2="'+n(end)+'" y2="'+n(a.y)+'" stroke="'+style.color+'" stroke-width="'+style.width+'" stroke-dasharray="'+dash+'" pointer-events="stroke"/><line x1="'+n(start)+'" y1="'+n(a.y)+'" x2="'+n(end)+'" y2="'+n(a.y)+'" stroke="transparent" stroke-width="14" pointer-events="stroke"/>');
 if(showStats){
  const t=positionBadges(m,pos,{price:v=>displaySymbolPrice(v,symbol)}),cx=(start+end)/2,font=pos.fontSize,common={right,bottom,n,enc,font};
  const mid=badge(group,{...common,x:cx,y:a.y,lines:t.entry,fill:style.color,fg:pos.textColor,kind:'entry',place:'center'});
  badge(group,{...common,x:cx,y:b.y,lines:t.tp,fill:'#f5f7fb',fg:'#0b5f50',edge:pos.targetColor,kind:'tp',place:long?'above':'below',avoid:mid});
  badge(group,{...common,x:cx,y:c.y,lines:t.sl,fill:pos.stopColor,fg:pos.textColor,kind:'sl',place:long?'below':'above',avoid:mid});
 }
 return {m,start,end};
}
// Handle points: TP / entry / SL on the left edge, end (duration) on the right edge at the entry line.
export function positionHandles(a,b,c){const {start,end}=positionBox(a,b);return [['b',{x:start,y:b.y}],['a',{x:start,y:a.y}],['c',{x:start,y:c.y}],['end',{x:end,y:a.y}]]}
