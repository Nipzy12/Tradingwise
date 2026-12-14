// AutoFiboOverlay (2026-12-14): Auto-Detect Fibo drawn on the ACTIVE chart, read-only SVG layer
// (pointer-events:none) under the drawing layer — never reads/writes user drawings.
// Same render discipline as SignalOverlay: X bound to bar coordinates (logicalToCoordinate),
// full viewport culling (element fully left of plot or right of plot width is skipped with its
// texts), clip to the plot area so nothing sticks to the left edge or covers the price scale,
// texts bound to their element's start X + 6 (no edge clamping).
import {FIB_RATIOS,OTE_ZONE,levelPrice,setupLevels,breakoutLevels,trendExtensionLevels,fanPriceAt,timeZoneBars,TIME_ZONE_COUNTS,TIME_ZONE_COUNTS_34,TIME_REVERSAL_COUNTS,levelConfluence} from './auto-fibo.js';
const esc=t=>String(t??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const ok=Number.isFinite;
const C={bull:'#089981',bear:'#f23645',ote:'#e0b34a',premium:'#f23645',discount:'#089981',entry:'#2962ff',tp:'#089981',sl:'#f23645',ext:'#b388ff',htf:'#7dd3fc',fan:'#64b5f6',tz:'#8b93a7',conf:'#ffd54f'};
const ratioText=r=>(r<0?'−'+Math.abs(r):String(r));

export class AutoFiboOverlay{
 // opts: {format(price)→text, isVisible()→bool, scaleWidth()→px}
 constructor(chart,root,opts={}){this.chart=chart;this.root=root;this.opts=opts;this.data=null;this.renderCount=0;if(root)root.dataset.layer='autoFiboLayer'}
 setData(data){this.data=data||null;this.render()}
 clear(){this.data=null;this.render()}
 plotWidth(w){const sw=Number(this.opts.scaleWidth?.());return Math.max(0,w-(Number.isFinite(sw)&&sw>=0?sw:60))}
 render(){
  const {root,chart,data}=this;if(!root)return;
  const w=root.parentElement?.clientWidth||0,h=root.parentElement?.clientHeight||0;
  const candles=chart.candles||chart.outer?.candles||[];
  const structures=data?.structures||[];
  if(!data||!structures.length||!candles.length||w<20||h<20||this.opts.isVisible?.()===false){
   root.innerHTML='';root.dataset.structures='0';root.dataset.culled='';return;
  }
  root.setAttribute('viewBox',`0 0 ${w} ${h}`);root.setAttribute('width',w);root.setAttribute('height',h);
  const plotW=this.plotWidth(w);
  const px=i=>chart.logicalToCoordinate(i),py=p=>chart.priceToCoordinate(p);
  const cap=n=>Math.max(-20000,Math.min(20000,n));
  const fmt=p=>this.opts.format?this.opts.format(p):Number(p).toLocaleString('en-US',{maximumFractionDigits:p<10?5:2});
  const s=data.settings,preset=s.preset;
  // Per-tool scopes: only scopes with a master-ON drawing are present in data.scopes,
  // and each scope renders ONLY its own functions (no cross-tool spiderweb).
  const scopes=data.scopes||{};
  const R=scopes.fibRetracement||null,E=scopes.fibExtension||null,F=scopes.fibFan||null,TZ=scopes.fibTime||null;
  let curScope='';
  const scopeAttr=()=>curScope?' data-af-scope="'+curScope+'"':'';
  const lastIdx=candles.length-1,endBar=lastIdx+8;
  const visible=(xa,xb)=>{const s0=Math.min(xa,xb),e0=Math.max(xa,xb);return !(e0<0||s0>plotW)};
  let drawn=0,culled=0;
  const parts=[`<defs><clipPath id="autoFiboPlotClip"><rect x="0" y="0" width="${plotW}" height="${h}"/></clipPath></defs><g pointer-events="none" clip-path="url(#autoFiboPlotClip)">`];
  const text=(x,y,color,label,opacity=1)=>`<text${scopeAttr()} x="${cap(x)}" y="${cap(y)}" text-anchor="start" fill="${color}" fill-opacity="${opacity}" font-size="10" font-weight="700" paint-order="stroke" stroke="var(--tw-bg,#131722)" stroke-width="3" data-af-text="1">${esc(label)}</text>`;
  const label=(ratio,price,extra='')=>{
   if(preset==='lengkap')return `${ratioText(ratio)} · ${fmt(price)} · ${(ratio*100).toFixed(1)}%${extra}`;
   return ratioText(ratio)+extra;
  };
  // Horizontal level line from bar x0 to endBar, text bound to x0+6. Culled as one unit.
  const hline=(price,color,txt,{x0,dash=null,width=1,opacity=1}={})=>{
   const y=py(price),xa=px(x0),xb=px(endBar);
   if(![y,xa,xb].every(ok))return;
   if(!visible(xa,xb)){culled++;return}drawn++;
   parts.push(`<line${scopeAttr()} x1="${cap(xa)}" y1="${cap(y)}" x2="${cap(xb)}" y2="${cap(y)}" stroke="${color}" stroke-opacity="${opacity}" stroke-width="${width}" ${dash?`stroke-dasharray="${dash}"`:''}/>`+(txt?text(xa+6,y-4,color,txt,opacity):''));
  };
  const block=(top,bottom,fill,txt,{x0,opacity=.13}={})=>{
   const xa=px(x0),xb=px(endBar),ya=py(top),yb=py(bottom);
   if(![xa,xb,ya,yb].every(ok))return;
   if(!visible(xa,xb)){culled++;return}drawn++;
   parts.push(`<rect${scopeAttr()} x="${cap(xa)}" y="${cap(Math.min(ya,yb))}" width="${Math.max(1,Math.abs(xb-xa))}" height="${Math.max(1,Math.abs(yb-ya))}" fill="${fill}" fill-opacity="${opacity}" stroke="${fill}" stroke-opacity=".45"/>`+(txt?text(xa+6,Math.min(ya,yb)+12,fill,txt):''));
  };

  structures.forEach((st,si)=>{
   const newest=si===structures.length-1;
   const dim=newest?1:.45; // older structures fade behind the active one
   const base=st.direction==='bullish'?C.bull:C.bear;
   const x0=st.a.index;
   // Zone blocks first (under the lines).
   curScope='fibRetracement';
   if(R?.equilibrium){
    const mid=levelPrice(st,.5),top=Math.max(st.a.price,st.b.price),bot=Math.min(st.a.price,st.b.price);
    block(top,mid,C.premium,newest?'Premium':null,{x0,opacity:.07*dim});
    block(mid,bot,C.discount,newest?'Discount':null,{x0,opacity:.07*dim});
   }
   if(R?.ote)block(levelPrice(st,OTE_ZONE.from),levelPrice(st,OTE_ZONE.to),C.ote,newest?'OTE / Golden Pocket 0.618–0.786':null,{x0,opacity:.16*dim});
   if(R?.setup&&newest){
    const su=setupLevels(st);
    block(su.entryFrom,su.entryTo,C.entry,'Entry 0.5–0.618',{x0:st.b.index,opacity:.15});
    hline(su.sl,C.sl,`SL ${fmt(su.sl)}`,{x0:st.b.index,dash:'5 4',width:1.4});
    su.tps.forEach((t,i)=>hline(t.price,C.tp,`TP${i+1} ${ratioText(t.ratio)} · ${fmt(t.price)}`,{x0:st.b.index,dash:'5 4',width:1.4}));
   }
   // Ratio level lines (hidden in Zona Blok preset — blocks + labels only).
   if(R&&preset!=='zona'){
    for(const r of FIB_RATIOS){
     const price=levelPrice(st,r);
     const conf=R.confluence?levelConfluence(price,data.zones,data.fvgs):null;
     const opacity=(R.confluence?(conf?1:.22):.75)*dim;
     const color=conf?C.conf:base;
     hline(price,color,newest?label(r,price,conf?' ★ '+(conf.kind==='fvg'?'FVG':'S&D'):''):null,{x0,opacity,width:conf?1.8:1});
    }
   }else if(R&&newest){
    // Zona Blok still names the swing extremes so the block has context.
    hline(st.b.price,base,'0.0',{x0,opacity:.5,dash:'2 3'});
    hline(st.a.price,base,'1.0',{x0,opacity:.5,dash:'2 3'});
   }
   if(!newest)return;
   if(R?.breakout){
    const bo=breakoutLevels(st,data.lastClose);
    if(bo?.broken)for(const l of bo.levels)hline(l.price,C.ext,`Ekstensi ${l.ratio} (${ratioText(-(l.ratio-1))}) · ${fmt(l.price)}`,{x0:st.b.index,dash:'6 4',width:1.3});
   }
   curScope='fibExtension';
   if(E&&data.abc){
    const ratios=[[1,E.ext100],[1.272,E.ext1272],[1.618,E.ext1618],[2.618,E.ext2618]].filter(([,on])=>on).map(([r])=>r);
    const lv=trendExtensionLevels(data.abc,ratios);
    if(lv)for(const l of lv){
     const conf=E.confluence?levelConfluence(l.price,data.zones,data.fvgs):null;
     hline(l.price,conf?C.conf:C.ext,`Trend Ext ${l.ratio} · ${fmt(l.price)}${conf?' ★ '+(conf.kind==='fvg'?'FVG':'S&D'):''}`,{x0:data.abc.c.index,dash:'3 3',width:conf?1.8:1.2,opacity:E.confluence&&!conf?.25:1});
    }
   }
   curScope='fibFan';
   if(F){
    for(const r of [[.382,F.fan382],[.5,F.fan50],[.618,F.fan618]].filter(([,on])=>on).map(([r])=>r)){
     const xa=px(st.a.index),xb=px(endBar),ya=py(st.a.price),yb=py(fanPriceAt(st,r,endBar));
     if(![xa,xb,ya,yb].every(ok))continue;
     if(!visible(xa,xb)){culled++;continue}drawn++;
     const mx=px(st.b.index),my=py(levelPrice(st,r));
     parts.push(`<line${scopeAttr()} x1="${cap(xa)}" y1="${cap(ya)}" x2="${cap(xb)}" y2="${cap(yb)}" stroke="${C.fan}" stroke-opacity=".65" stroke-width="1"/>`+(ok(mx)&&ok(my)?text(mx+6,my-4,C.fan,'Fan '+r):''));
    }
   }
   curScope='fibTime';
   if(TZ&&(TZ.series13||TZ.series34||TZ.reversalHighlight)){
    const counts=TZ.series34?TIME_ZONE_COUNTS_34:TZ.series13?TIME_ZONE_COUNTS:[];
    if(TZ.reversalHighlight)for(const n of TIME_REVERSAL_COUNTS){
     if(n>13&&!TZ.series34)continue;
     const xa=px(st.b.index+n-1),xb=px(st.b.index+n+1);
     if(![xa,xb].every(ok)||!visible(xa,xb))continue;drawn++;
     parts.push(`<rect${scopeAttr()} x="${cap(Math.min(xa,xb))}" y="0" width="${Math.max(1,Math.abs(xb-xa))}" height="${h}" fill="${C.ote}" fill-opacity=".08"/>`+text(Math.min(xa,xb)+4,26,C.ote,'Zona Waktu '+n));
    }
    for(const tz of timeZoneBars(st,counts)){
     const x=px(tz.index);if(!ok(x))continue;
     if(x<0||x>plotW){culled++;continue}drawn++;
     parts.push(`<line${scopeAttr()} x1="${cap(x)}" y1="0" x2="${cap(x)}" y2="${h}" stroke="${C.tz}" stroke-opacity=".4" stroke-width="1" stroke-dasharray="3 4"/>`+text(x+4,14,C.tz,String(tz.count)));
    }
   }
   curScope='';
  });
  // HTF swing levels (dashed), text bound to the active structure's start X.
  curScope='fibRetracement';
  if(R?.htf&&data.htf){
   const x0=structures.at(-1).a.index,tag=data.htf.label?`HTF ${data.htf.label} `:'HTF ';
   if(ok(data.htf.high))hline(data.htf.high,C.htf,`${tag}High ${fmt(data.htf.high)}`,{x0,dash:'7 5',width:1.3});
   if(ok(data.htf.low))hline(data.htf.low,C.htf,`${tag}Low ${fmt(data.htf.low)}`,{x0,dash:'7 5',width:1.3});
  }
  parts.push('</g>');
  root.innerHTML=drawn?parts.join(''):'';
  root.dataset.structures=String(structures.length);
  root.dataset.culled=String(culled);
  this.renderCount++;
 }
}
