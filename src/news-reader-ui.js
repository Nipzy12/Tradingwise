// Tahap 5 — In-App News Reader (UI).
// Membuka artikel publisher di dalam aplikasi via iframe sandbox + tombol fallback
// "Buka di situs sumber" (banyak situs menolak iframe; TIDAK ada paywall bypass
// dan isi artikel berpaywall TIDAK disalin). Terjemahan gratis (gtx) dengan cache
// IndexedDB newsCache Tahap 1; gagal → teks asli + pesan gagal.
import {extractRelatedSymbols,translateText,createReaderState,readerCurrent,readerNavigate,readerSetFontSize} from './news-reader-model.js';
import {hybridStorage} from './hybrid-storage.js';

const esc=x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');

export function mountNewsReader({openModal,closeModal,toast,onOpenSymbol}){
 const store=hybridStorage();
 let state=null;

 function render(){
  const item=readerCurrent(state);
  if(!item){closeModal();return}
  const url=item.url||item.link||'';
  const symbols=extractRelatedSymbols(item);
  const body=document.getElementById('modalBody');
  if(!body)return;
  const shown=state.showTranslation&&state.translation?state.translation:item.summary||'';
  body.innerHTML=
   '<div class="news-reader">'
   +'<div class="news-reader-meta">'+esc(item.source||'')+' · '+esc(new Date((item.published||0)*1000).toLocaleString('id-ID'))+'</div>'
   +'<h3 class="news-reader-title">'+esc(item.title||'')+'</h3>'
   +(symbols.length?'<div class="news-reader-symbols">'+symbols.map(s=>'<button type="button" class="news-symbol-pill" data-news-symbol="'+esc(s)+'">'+esc(s)+'</button>').join('')+'</div>':'')
   +'<div class="news-reader-summary" style="font-size:'+state.fontSize+'px">'+esc(shown)+'</div>'
   +(state.translationError?'<p class="news-reader-error">'+esc(state.translationError)+'</p>':'')
   +(state.showTranslation&&!state.translation&&!state.translationError?'<p class="news-reader-note">Menerjemahkan…</p>':'')
   +'<div class="news-reader-actions"><button type="button" class="mini-btn" id="newsTranslateBtn">'+(state.showTranslation?'Teks Asli':'Terjemahan')+'</button>'
   +'<button type="button" class="mini-btn" id="newsFontBtn">Aa '+state.fontSize+'</button>'
   +'<button type="button" class="mini-btn" id="newsShareBtn">Bagikan</button>'
   +'<span class="grow"></span>'
   +'<button type="button" class="mini-btn" id="newsPrevBtn" '+(state.index===0?'disabled':'')+'>‹</button>'
   +'<span class="news-reader-pos">'+(state.index+1)+' / '+state.items.length+'</span>'
   +'<button type="button" class="mini-btn" id="newsNextBtn" '+(state.index>=state.items.length-1?'disabled':'')+'>›</button></div>'
   +'<p class="news-reader-note">Artikel lengkap dimuat dari situs sumber di bawah. Bila tidak tampil, situs menolak dimuat di dalam aplikasi — gunakan tombol di bawah.</p>'
   +(url?'<iframe class="news-reader-frame" src="'+esc(url)+'" sandbox="allow-scripts allow-same-origin allow-popups" referrerpolicy="no-referrer" title="Artikel sumber"></iframe>'
     +'<div class="modal-actions"><a class="primary-tiny" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">Buka di situs sumber</a></div>'
    :'<p class="news-reader-note">Tidak ada tautan sumber untuk artikel ini.</p>')
   +'</div>';
  wire(body);
 }

 function wire(body){
  body.querySelector('#newsTranslateBtn').onclick=async()=>{
   if(state.showTranslation){state={...state,showTranslation:false};render();return}
   const item=readerCurrent(state);
   const text=item.summary||item.title||'';
   state={...state,showTranslation:true};
   render();
   try{
    const res=await translateText(text,{getCached:k=>store.getNewsTranslation(k),putCached:(k,v,l)=>store.putNewsTranslation(k,v,l)});
    if(state.showTranslation){state={...state,translation:res.text,translationError:''};render()}
   }catch(e){
    if(state.showTranslation){state={...state,translation:null,translationError:e.message||'Terjemahan gagal — menampilkan teks asli.'};render()}
   }
  };
  body.querySelector('#newsFontBtn').onclick=()=>{
   const next=state.fontSize>=20?14:state.fontSize+2;
   state=readerSetFontSize(state,next);render();
  };
  body.querySelector('#newsShareBtn').onclick=async()=>{
   const item=readerCurrent(state);
   const url=item.url||item.link||'';
   const text=item.title+(url?'\n'+url:'');
   try{
    if(navigator.share){await navigator.share({title:item.title,text,url:url||undefined});return}
    throw new Error('no-share');
   }catch{
    try{await navigator.clipboard.writeText(text);toast('Tautan berita disalin','success')}
    catch{toast('Tidak bisa membagikan di perangkat ini','error')}
   }
  };
  body.querySelector('#newsPrevBtn').onclick=()=>{state=readerNavigate(state,-1);render()};
  body.querySelector('#newsNextBtn').onclick=()=>{state=readerNavigate(state,1);render()};
  body.querySelectorAll('[data-news-symbol]').forEach(b=>{b.onclick=()=>{
   const code=b.dataset.newsSymbol;
   closeModal();
   onOpenSymbol?.(code);
  }});
 }

 function openReader(items,index=0){
  if(!Array.isArray(items)||!items.length){toast('Tidak ada berita untuk dibuka','error');return}
  state=createReaderState(items,index);
  openModal('Berita', '<div class="news-reader-loading">Memuat artikel…</div>',()=>{});
  // render setelah modalBody tersedia
  requestAnimationFrame(render);
  setTimeout(render,0);
 }

 return {openReader};
}
