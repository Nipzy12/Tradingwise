// DraggableBottomSheet (Tahap 1): bottom sheet mobile 3 posisi, reusable.
// Snap points (fraksi tinggi viewport): half 0.55 (default saat dibuka, chart di atas tetap
// terlihat), full 0.95 (geser handle/header ke atas), closed (geser turun / tap backdrop / tap
// chart di luar sheet). Desktop tidak disentuh — komponen ini hanya dipakai di jalur mobile.
// Logika penentu snap murni (resolveSnapPoint) agar bisa dites di Node tanpa DOM.
export const SNAP_POINTS=Object.freeze({half:0.55,full:0.95,closed:0});
export const SNAP_ORDER=Object.freeze(['closed','half','full']);
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));

// Pure: dari tinggi saat ini + gestur drag, tentukan snap berikutnya.
// dragDy: perpindahan Y pointer (negatif = geser ke atas). velocityY: px/ms (negatif = ke atas).
// Aturan: geser cepat ke atas -> full; geser cepat / jauh ke bawah -> closed;
// selain itu snap ke titik terdekat dari tinggi akhir.
export function resolveSnapPoint({viewportHeight=800,currentHeight=440,dragDy=0,velocityY=0}={}){
  const vh=Math.max(1,Number(viewportHeight)||800);
  const end=clamp((Number(currentHeight)||0)-Number(dragDy)||0,0,vh);
  const vy=Number(velocityY)||0;
  if(vy<=-0.6||dragDy<=-vh*0.45)return 'full';
  if(vy>=0.6||dragDy>=120||end<=vh*0.28)return 'closed';
  const half=SNAP_POINTS.half*vh,full=SNAP_POINTS.full*vh;
  const dist={half:Math.abs(end-half),full:Math.abs(end-full),closed:end};
  let best='closed';
  for(const k of ['half','full'])if(dist[k]<dist[best])best=k;
  return best;
}
export const snapHeight=(snap,viewportHeight)=>Math.round(SNAP_POINTS[snap]??SNAP_POINTS.half*(viewportHeight||800))===0?0:Math.round((SNAP_POINTS[snap]??SNAP_POINTS.half)*(viewportHeight||800));
// Pure: bolehkah gestur ini menutup sheet? Hanya dari handle/header, atau dari isi panel saat
// scrollTop === 0 (supaya scroll isi tidak bentrok dengan tutup sheet).
export function canCloseFromDrag({origin='handle',scrollTop=0}={}){
  if(origin==='handle'||origin==='header')return true;
  if(origin==='content')return Number(scrollTop)===0;
  return false;
}

export function createDraggableBottomSheet({sheet,backdrop,onClose,onSnapChange,handleSelector='.mobile-sheet-grip,.modal-header',viewportHeight=()=>window.innerHeight,enabled=()=>true}={}){
  if(!sheet)throw new Error('DraggableBottomSheet butuh elemen sheet');
  let snap='half',startY=null,startHeight=0,lastY=null,lastT=0,velocityY=0,dragging=false;
  const applySnap=(next,animate=true)=>{
    snap=next;
    sheet.dataset.sheetSnap=next;
    sheet.style.transition=animate?'height .22s ease, transform .22s ease':'none';
    if(next==='closed'){sheet.style.transform='';onClose?.();onSnapChange?.('closed');return}
    sheet.style.transform='';
    sheet.style.height=snapHeight(next,viewportHeight())+'px';
    onSnapChange?.(next);
  };
  const isHandle=e=>Boolean(e.target?.closest?.(handleSelector))&&!e.target.closest('button');
  const onDown=e=>{
    if(!enabled()||!isHandle(e))return;
    dragging=true;startY=e.clientY;startHeight=sheet.getBoundingClientRect().height;lastY=e.clientY;lastT=performance.now();velocityY=0;
    sheet.style.transition='none';
    try{sheet.setPointerCapture?.(e.pointerId)}catch{}
  };
  const onMove=e=>{
    if(!dragging||startY===null)return;
    const dy=e.clientY-startY,now=performance.now();
    if(now>lastT)velocityY=(e.clientY-lastY)/Math.max(1,now-lastT);
    lastY=e.clientY;lastT=now;
    const h=clamp(startHeight-dy,0,viewportHeight());
    sheet.style.height=h+'px';
    sheet.dataset.dragDy=String(dy);
  };
  const onUp=e=>{
    if(!dragging)return;dragging=false;
    const dy=e.clientY-startY;startY=null;
    const next=resolveSnapPoint({viewportHeight:viewportHeight(),currentHeight:startHeight,dragDy:dy,velocityY});
    sheet.style.transition='';
    applySnap(next);
  };
  sheet.addEventListener('pointerdown',onDown);
  sheet.addEventListener('pointermove',onMove);
  sheet.addEventListener('pointerup',onUp);
  sheet.addEventListener('pointercancel',onUp);
  const onBackdropClick=e=>{if(enabled()&&e.target===backdrop)applySnap('closed')};
  backdrop?.addEventListener('click',onBackdropClick);
  return {
    open(next='half'){applySnap(next)},
    close(){applySnap('closed')},
    setSnap(next){applySnap(next)},
    get snap(){return snap},
    applySnap,
    destroy(){
      sheet.removeEventListener('pointerdown',onDown);sheet.removeEventListener('pointermove',onMove);
      sheet.removeEventListener('pointerup',onUp);sheet.removeEventListener('pointercancel',onUp);
      backdrop?.removeEventListener('click',onBackdropClick);
    },
  };
}
// Pasang drag sheet ke modal yang sudah ada (dipakai mobile-ui.js): sheet = .modal,
// backdrop = #modalBackdrop. Mengembalikan controller; panggil .destroy() saat modal ditutup
// bila perlu, atau biarkan (listener menempel di elemen modal yang dipakai ulang).
export function attachSheetDrag({backdrop,sheet,onClose}={}){
  return createDraggableBottomSheet({sheet,backdrop,onClose});
}
