// Infinite historical scroll: when the visible logical range nears the left edge (from < threshold), load one
// older page and hand it to `apply`. Guards: one request at a time (isFetchingHistory), short debounce, a bar cap
// per symbol/timeframe session, hasMoreHistory=false once a page brings nothing older, and reset() aborts the
// pending request whenever symbol/timeframe/source changes. Timers are injectable for tests. No dependencies.
export function createHistoryPager({loadPage,apply,getCandles,getRange=()=>null,isPaused=()=>false,onState=()=>{},
 threshold=25,debounceMs=250,maxBars=10000,maxErrors=3,timers={setTimeout:(...a)=>globalThis.setTimeout(...a),clearTimeout:x=>globalThis.clearTimeout(x)}}={}){
 const s={isFetchingHistory:false,hasMoreHistory:false,session:0,errors:0,pages:0,reason:''};
 let timer=null,controller=null,ctx=null;
 const emit=()=>{try{onState({...s})}catch{}};
 const stopTimer=()=>{if(timer!==null){timers.clearTimeout(timer);timer=null}};
 function reset(next=null){
  stopTimer();try{controller?.abort()}catch{}controller=null;s.session++;
  ctx=next;s.isFetchingHistory=false;s.errors=0;s.pages=0;
  s.hasMoreHistory=!!(next&&next.pageable!==false);s.reason=s.hasMoreHistory?'':'tidak mendukung riwayat lama';emit();
 }
 function nearLeft(range){return !!range&&Number.isFinite(range.from)&&range.from<threshold}
 function onRange(range){
  if(!nearLeft(range)||!ctx||!s.hasMoreHistory||s.isFetchingHistory||isPaused())return;
  if(timer!==null)return; // already scheduled; the debounce collapses a fast drag into one request
  timer=timers.setTimeout(()=>{timer=null;const r=getRange();if(r===null||nearLeft(r))loadMoreHistoricalData()},debounceMs);
 }
 async function loadMoreHistoricalData(){
  if(!ctx||!s.hasMoreHistory||s.isFetchingHistory||isPaused())return false;
  const candles=getCandles()||[];if(!candles.length)return false;
  if(candles.length>=maxBars){s.hasMoreHistory=false;s.reason='batas '+maxBars+' candle';emit();return false}
  const session=s.session,mine=new AbortController();controller=mine;
  s.isFetchingHistory=true;emit();
  try{
   const oldest=candles[0].time;
   const page=await loadPage({...ctx,oldest,signal:mine.signal});
   if(session!==s.session||mine.signal.aborted)return false;
   let older=(Array.isArray(page)?page:[]).filter(b=>b&&b.time<oldest);
   if(!older.length){s.hasMoreHistory=false;s.reason='awal data tercapai';return false}
   const room=maxBars-(getCandles()||[]).length;
   if(older.length>=room){older=older.slice(-Math.max(0,room));s.hasMoreHistory=false;s.reason='batas '+maxBars+' candle'}
   if(!older.length)return false;
   s.errors=0;s.pages++;
   // merge against the latest candle array at apply time (live ticks may have arrived meanwhile);
   // apply returns how many bars were really added, 0 = nothing usable (e.g. only a partial Deriv bar)
   const added=apply(older,ctx);
   if(added===0){s.hasMoreHistory=false;s.reason='awal data tercapai';return false}
   return true;
  }catch(e){
   if(session!==s.session||mine.signal.aborted||e?.aborted||e?.name==='AbortError')return false;
   s.errors++;s.reason=e?.message||String(e);if(s.errors>=maxErrors)s.hasMoreHistory=false;
   return false;
  }finally{
   if(session===s.session){s.isFetchingHistory=false;if(controller===mine)controller=null;emit()}
  }
 }
 return {reset,onRange,loadMoreHistoricalData,get state(){return {...s}},get context(){return ctx}};
}
