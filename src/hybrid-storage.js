// Hybrid storage (Tahap 1): 0 beban server — data ringan di localStorage, data berat di IndexedDB.
// Pure ESM, no DOM, no network. `storage` dan `indexedDB` bisa di-inject agar bisa dites di Node;
// kalau IndexedDB / localStorage tidak tersedia, semua API tetap jalan lewat fallback memori
// (tidak pernah melempar ke pemanggil) dan `idbAvailable` jadi false.
//
// Routing:
//   localStorage (namespaced `tw:light:`): konfigurasi chart, watchlist, posisi widget melayang,
//     layout aktif, bahasa, tema, garis TP/SL aktif. Key existing app TIDAK dipindah
//     ('lumavun-supercharts-workspace', 'tradingwise-ui-v08', 'tw-replay-v1', …) — modul ini
//     hanya menambah namespace baru, jadi tidak merusak simpanan lama.
//   IndexedDB 'tradingwise-v1': candles (cache OHLCV multi-timeframe), replay (dataset Bar Replay),
//     signals (riwayat Signal Engine + koordinat JSON snapshot), journal (Jurnal Trading & WR),
//     newsCache (cache terjemahan berita).
// Auto-Prune: cache candle yang bukan simbol/timeframe aktif dan sudah tua, atau melebihi batas
// per simbol+timeframe, dihapus saat DB dibuka dan berkala. Logika pemilihannya pure
// (pruneCandlePlan) sehingga bisa dites tanpa browser.
export const DB_NAME='tradingwise-v1';
export const DB_VERSION=1;
export const STORES=Object.freeze({candles:'candles',replay:'replay',signals:'signals',journal:'journal',newsCache:'newsCache'});
export const LIGHT_PREFIX='tw:light:';
export const LIGHT_CATEGORIES=Object.freeze(['chartConfig','watchlist','widgetPositions','activeLayout','language','theme','activeTpSl']);
export const PRUNE_DEFAULTS=Object.freeze({
  maxCandlesPerKey:500,      // candle terbaru yang dipertahankan per simbol+timeframe aktif
  maxCandlesPerInactiveKey:200,
  maxAgeMs:7*24*3600*1000,   // candle lebih tua dari ini selalu dibuang saat prune
  inactiveMaxAgeMs:48*3600*1000, // candle simbol/tf yang sudah tidak aktif: dibuang lebih cepat
  pruneIntervalMs:15*60*1000,
});
export const candleGroupKey=(symbol,tf)=>`${symbol}|${tf}`;
export const candleCacheKey=(symbol,tf,time)=>`${symbol}|${tf}|${time}`;
const candleKeyOf=c=>c?.key||candleCacheKey(c?.symbol,c?.tf,c?.time);
const groupOf=c=>c?.group||candleGroupKey(c?.symbol,c?.tf);

// Pure: tentukan candle mana yang dipertahankan / dibuang. `candles` = [{symbol,tf,time,...}].
// Aturan: (1) candle lebih tua dari maxAgeMs dibuang; (2) candle dari grup yang tidak aktif dan
// lebih tua dari inactiveMaxAgeMs dibuang; (3) per grup, hanya N candle terbaru dipertahankan
// (N = maxCandlesPerKey untuk grup aktif, maxCandlesPerInactiveKey untuk grup tidak aktif).
export function pruneCandlePlan(candles,{
  activeKeys=new Set(), maxCandlesPerKey=PRUNE_DEFAULTS.maxCandlesPerKey,
  maxCandlesPerInactiveKey=PRUNE_DEFAULTS.maxCandlesPerInactiveKey,
  maxAgeMs=PRUNE_DEFAULTS.maxAgeMs, inactiveMaxAgeMs=PRUNE_DEFAULTS.inactiveMaxAgeMs,
  now=Date.now()}={}){
  const list=Array.isArray(candles)?candles:[];
  const active=activeKeys instanceof Set?activeKeys:new Set(activeKeys||[]);
  const keep=[],prune=[];
  const byGroup=new Map();
  for(const c of list){
    const group=groupOf(c),age=now-Number(c?.time||0)*1000;
    if(!(Number.isFinite(Number(c?.time)))||age>maxAgeMs||(!active.has(group)&&age>inactiveMaxAgeMs)){prune.push(c);continue}
    if(!byGroup.has(group))byGroup.set(group,[]);
    byGroup.get(group).push(c);
  }
  for(const [group,items] of byGroup){
    const cap=active.has(group)?maxCandlesPerKey:maxCandlesPerInactiveKey;
    const sorted=[...items].sort((a,b)=>Number(a.time)-Number(b.time));
    const excess=Math.max(0,sorted.length-cap);
    prune.push(...sorted.slice(0,excess));
    keep.push(...sorted.slice(excess));
  }
  return {keep,prune};
}

// ---------- storage backends (same async interface) ----------
function memoryBackend(){
  const tables=new Map(Object.values(STORES).map(s=>[s,new Map()]));
  const table=s=>{if(!tables.has(s))tables.set(s,new Map());return tables.get(s)};
  const keyOf=(store,v)=>store===STORES.candles||store===STORES.newsCache?(v.key??v.id):(v.id??v.key);
  return {
    kind:'memory',
    async get(store,key){return table(store).get(key)??null},
    async put(store,value){const k=keyOf(store,value);if(k===undefined||k===null)return null;table(store).set(k,value);return k},
    async putAll(store,values){for(const v of values||[])await this.put(store,v);return values?.length||0},
    async delete(store,key){table(store).delete(key)},
    async deleteMany(store,keys){for(const k of keys||[])table(store).delete(k)},
    async getAll(store){return [...table(store).values()]},
    async clear(store){table(store).clear()},
  };
}
function idbBackend(idb){
  let dbPromise=null;
  const open=()=>{
    if(dbPromise)return dbPromise;
    dbPromise=new Promise((resolve,reject)=>{
      let req;
      try{req=idb.open(DB_NAME,DB_VERSION)}catch(e){reject(e);return}
      req.onupgradeneeded=()=>{
        const db=req.result;
        if(!db.objectStoreNames.contains(STORES.candles)){const s=db.createObjectStore(STORES.candles,{keyPath:'key'});s.createIndex('group','group',{unique:false})}
        if(!db.objectStoreNames.contains(STORES.replay))db.createObjectStore(STORES.replay,{keyPath:'id'});
        if(!db.objectStoreNames.contains(STORES.signals)){const s=db.createObjectStore(STORES.signals,{keyPath:'id'});s.createIndex('symbol','symbol',{unique:false})}
        if(!db.objectStoreNames.contains(STORES.journal))db.createObjectStore(STORES.journal,{keyPath:'id'});
        if(!db.objectStoreNames.contains(STORES.newsCache))db.createObjectStore(STORES.newsCache,{keyPath:'key'});
      };
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error||new Error('IndexedDB open gagal'));
      req.onblocked=()=>reject(new Error('IndexedDB diblokir'));
    });
    dbPromise=dbPromise.catch(e=>{dbPromise=null;throw e});
    return dbPromise;
  };
  const tx=(store,mode,fn)=>open().then(db=>new Promise((resolve,reject)=>{
    let t;try{t=db.transaction(store,mode)}catch(e){reject(e);return}
    const s=t.objectStore(store);let out;
    try{out=fn(s)}catch(e){reject(e);return}
    t.oncomplete=()=>resolve(out);t.onerror=()=>reject(t.error||new Error('IndexedDB transaction gagal'));t.onabort=()=>reject(t.error||new Error('IndexedDB transaction dibatalkan'));
  }));
  const req=p=>new Promise((resolve,reject)=>{p.onsuccess=()=>resolve(p.result);p.onerror=()=>reject(p.error||new Error('IndexedDB request gagal'))});
  const keyOf=(store,v)=>store===STORES.candles||store===STORES.newsCache?(v.key??v.id):(v.id??v.key);
  return {
    kind:'indexeddb',
    async get(store,key){return tx(store,'readonly',s=>req(s.get(key))).then(v=>v??null)},
    async put(store,value){const k=keyOf(store,value);if(k===undefined||k===null)return null;await tx(store,'readwrite',s=>req(s.put(value)));return k},
    async putAll(store,values){await tx(store,'readwrite',s=>{for(const v of values||[])s.put(v)});return values?.length||0},
    async delete(store,key){await tx(store,'readwrite',s=>req(s.delete(key)))},
    async deleteMany(store,keys){await tx(store,'readwrite',s=>{for(const k of keys||[])s.delete(k)})},
    async getAll(store){return tx(store,'readonly',s=>req(s.getAll()))},
    async clear(store){await tx(store,'readwrite',s=>req(s.clear()))},
  };
}

// ---------- light (localStorage) store ----------
function lightStore(storage){
  const safe=fn=>{try{return fn()}catch{return undefined}};
  return {
    get(category,key,fallback=null){
      if(!LIGHT_CATEGORIES.includes(category))return fallback;
      const raw=safe(()=>storage?.getItem?.(LIGHT_PREFIX+category+':'+key));
      if(raw===undefined||raw===null)return fallback;
      try{return JSON.parse(raw)}catch{return fallback}
    },
    set(category,key,value){
      if(!LIGHT_CATEGORIES.includes(category))return false;
      return safe(()=>{storage?.setItem?.(LIGHT_PREFIX+category+':'+key,JSON.stringify(value));return true})??false;
    },
    remove(category,key){if(!LIGHT_CATEGORIES.includes(category))return false;return safe(()=>{storage?.removeItem?.(LIGHT_PREFIX+category+':'+key);return true})??false},
    getCategory(category,fallback={}){
      // Kategori disimpan sebagai satu blob di bawah key '' agar mudah dibaca sekaligus.
      const v=this.get(category,'',null);return v&&typeof v==='object'?v:fallback;
    },
    setCategory(category,value){return this.set(category,'',value)},
  };
}

export function createHybridStorage({storage, indexedDB, now=()=>Date.now(), setIntervalFn, clearIntervalFn}={}){
  const idb=indexedDB??globalThis.indexedDB;
  const light=lightStore(storage??globalThis.localStorage);
  let backend=idb?null:memoryBackend();
  let idbAvailable=Boolean(idb);
  let readyPromise=null,pruneTimer=null;
  const ensureBackend=async()=>{
    if(backend)return backend;
    try{const b=idbBackend(idb);await b.getAll(STORES.candles);backend=b;idbAvailable=true}
    catch{backend=memoryBackend();idbAvailable=false}
    return backend;
  };
  const api={
    get idbAvailable(){return idbAvailable},
    get backendKind(){return backend?.kind||(idb?'indexeddb':'memory')},
    light,
    // ready() hanya memastikan backend siap; prune TIDAK dijalankan di sini karena simbol/
    // timeframe aktif belum diketahui saat modul dimuat (prune dengan set aktif kosong akan
    // menghapus cache yang masih berguna). Prune dijalankan lewat pruneCandles() /
    // startAutoPrune() dengan kunci aktif dari app.
    ready(){if(!readyPromise)readyPromise=ensureBackend().then(()=>api).catch(()=>api);return readyPromise},
    async getCandles(symbol,tf){
      try{const b=await ensureBackend();const all=await b.getAll(STORES.candles);const g=candleGroupKey(symbol,tf);
        return all.filter(c=>groupOf(c)===g).sort((a,b)=>a.time-b.time)}catch{return []}
    },
    async putCandles(symbol,tf,candles){
      try{
        if(!Array.isArray(candles)||!candles.length)return 0;
        const b=await ensureBackend();const g=candleGroupKey(symbol,tf);
        const rows=candles.filter(c=>Number.isFinite(Number(c?.time))).map(c=>({...c,symbol,tf,group:g,key:candleCacheKey(symbol,tf,c.time),savedAt:now()}));
        await b.putAll(STORES.candles,rows);return rows.length;
      }catch{return 0}
    },
    async pruneCandles(activeKeys=new Set(),opts={}){
      try{
        const b=await ensureBackend();const all=await b.getAll(STORES.candles);
        const {prune}=pruneCandlePlan(all,{activeKeys,...opts,now:now()});
        if(prune.length)await b.deleteMany(STORES.candles,prune.map(candleKeyOf));
        return {removed:prune.length,kept:all.length-prune.length};
      }catch{return {removed:0,kept:0}}
    },
    async saveSignal(signal){
      try{
        if(!signal||typeof signal!=='object')return null;
        const b=await ensureBackend();
        const row={id:signal.id||`${signal.symbol||'?'}-${signal.time||now()}-${Math.random().toString(36).slice(2,8)}`,savedAt:now(),...signal};
        await b.put(STORES.signals,row);return row.id;
      }catch{return null}
    },
    async listSignals(symbol=null,limit=100){
      try{const b=await ensureBackend();const all=await b.getAll(STORES.signals);
        return all.filter(s=>!symbol||s.symbol===symbol).sort((a,b)=>(b.time||b.savedAt||0)-(a.time||a.savedAt||0)).slice(0,limit)}catch{return []}
    },
    async saveJournal(entry){
      try{
        if(!entry||typeof entry!=='object')return null;
        const b=await ensureBackend();
        const row={id:entry.id||`j-${now()}-${Math.random().toString(36).slice(2,8)}`,savedAt:now(),...entry};
        await b.put(STORES.journal,row);return row.id;
      }catch{return null}
    },
    async listJournal(limit=200){
      try{const b=await ensureBackend();const all=await b.getAll(STORES.journal);
        return all.sort((a,b)=>(b.time||b.savedAt||0)-(a.time||a.savedAt||0)).slice(0,limit)}catch{return []}
    },
    async saveReplay(id,dataset){
      try{const b=await ensureBackend();await b.put(STORES.replay,{id,dataset,savedAt:now()});return true}catch{return false}
    },
    async getReplay(id){try{const b=await ensureBackend();return (await b.get(STORES.replay,id))?.dataset??null}catch{return null}},
    async putNewsTranslation(key,translation,lang='id'){
      try{const b=await ensureBackend();await b.put(STORES.newsCache,{key,translation,lang,savedAt:now()});return true}catch{return false}
    },
    async getNewsTranslation(key){
      try{const b=await ensureBackend();return (await b.get(STORES.newsCache,key))?.translation??null}catch{return null}
    },
    startAutoPrune(activeKeysFn=()=>new Set(),intervalMs=PRUNE_DEFAULTS.pruneIntervalMs){
      api.stopAutoPrune();
      const tick=()=>{try{api.pruneCandles(activeKeysFn())}catch{}};
      const setInt=setIntervalFn??globalThis.setInterval?.bind(globalThis);
      if(setInt)pruneTimer=setInt(tick,intervalMs);
      return ()=>api.stopAutoPrune();
    },
    stopAutoPrune(){const clear=clearIntervalFn??globalThis.clearInterval?.bind(globalThis);if(pruneTimer!==null&&clear)clear(pruneTimer);pruneTimer=null},
  };
  return api;
}
// Singleton malas untuk app (dibuat sekali, tidak pernah crash kalau storage tidak ada).
let singleton=null;
export function hybridStorage(deps={}){if(!singleton)singleton=createHybridStorage(deps);return singleton}
export function _resetHybridStorageForTests(){singleton=null}
