// Tahap 5: Economic Calendar mobile, Watchlist, News Reader + translate,
// Community Room Beta, Auth Guest-First, Menu & Pengaturan.
import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCalendarMobileFilters,filterCalendarMobile,calendarStatusBadge,compactCalendarCard,calendarTimeRangeBounds} from '../src/calendar-mobile-model.js';
import {groupOfWatchItem,groupWatchlist,sortWatchlistIds,normalizeCollapsedGroups,toggleCollapsedGroup,watchlistBaseCodes,newsMatchesWatchlist,WATCHLIST_MENU_ACTIONS} from '../src/watchlist-model.js';
import {orderWatchlist} from '../src/ui-preferences.js';
import {filterNewsItems,extractRelatedSymbols,translateCacheKey,translateEndpoint,parseTranslateResponse,translateText,createReaderState,readerCurrent,readerNavigate,readerSetFontSize,newsCategoryOf} from '../src/news-reader-model.js';
import {generateRoomCode,isValidRoomCode,createRoomState,createRoom,joinRoom,leaveRoom,roomSyncMessage,roomChatMessage,applyRoomMessage,parseMentions,extractMentions,addChatMessage,mentionsForMe,toggleMic,ROOM_VOICE_STATUS} from '../src/community-room-model.js';
import {readFirebaseConfig,createAuthState,loginGate,markSignedIn,logout,mergeLocalOnLogin,FIREBASE_CONFIG_KEY,AUTH_UNCONFIGURED_MESSAGE} from '../src/guest-auth-model.js';
import {normalizeAppSettings,readAppSettings,writeAppSettings,resolveTheme,wakeLockSupported,deleteDataPlan,CONTACT_EMAIL,OPEN_SOURCE_ATTRIBUTION,APP_SETTINGS_KEY} from '../src/app-settings-model.js';

const memStorage=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};

// ---------- Kalender mobile ----------
test('kalender mobile: filter default = Hari Ini + Tinggi & Sedang + Semua mata uang',()=>{
 assert.deepEqual(normalizeCalendarMobileFilters({}),{range:'today',impact:'high-medium',currency:'all'});
 assert.equal(normalizeCalendarMobileFilters({range:'bogus',impact:'x',currency:'XXX'}).range,'today');
});

test('kalender mobile: filter waktu (kemarin/hari ini/besok/minggu ini) memakai batas hari lokal',()=>{
 // Senin 2026-12-07 12:00 lokal (gunakan offset jam agar stabil di zona apa pun).
 const monday=new Date(2026,11,7,12,0,0);
 const nowMs=monday.getTime();
 const items=[
  {time:Math.floor(new Date(2026,11,6,10,0,0).getTime()/1000),impact:'High',currency:'USD',title:'Kemarin'},
  {time:Math.floor(new Date(2026,11,7,10,0,0).getTime()/1000),impact:'High',currency:'USD',title:'Hari ini'},
  {time:Math.floor(new Date(2026,11,8,10,0,0).getTime()/1000),impact:'Medium',currency:'EUR',title:'Besok'},
  {time:Math.floor(new Date(2026,11,13,10,0,0).getTime()/1000),impact:'High',currency:'USD',title:'Minggu (Ahad)'},
  {time:Math.floor(new Date(2026,11,14,10,0,0).getTime()/1000),impact:'High',currency:'USD',title:'Senin depan'},
 ];
 const today=filterCalendarMobile(items,{range:'today',impact:'all',currency:'all'},nowMs);
 assert.deepEqual(today.map(x=>x.title),['Hari ini']);
 assert.deepEqual(filterCalendarMobile(items,{range:'yesterday',impact:'all',currency:'all'},nowMs).map(x=>x.title),['Kemarin']);
 assert.deepEqual(filterCalendarMobile(items,{range:'tomorrow',impact:'all',currency:'all'},nowMs).map(x=>x.title),['Besok']);
 assert.deepEqual(filterCalendarMobile(items,{range:'week',impact:'all',currency:'all'},nowMs).map(x=>x.title),['Hari ini','Besok','Minggu (Ahad)']);
 const [from,to]=calendarTimeRangeBounds('week',nowMs);
 assert.ok(to-from>6*86400000&&to-from<7*86400000);
});

test('kalender mobile: filter dampak default menyembunyikan Low; pil mata uang menyaring',()=>{
 const nowMs=new Date(2026,11,7,12,0,0).getTime();
 const base={time:Math.floor(nowMs/1000),title:'x'};
 const items=[
  {...base,impact:'High',currency:'USD'},
  {...base,impact:'Medium',currency:'EUR'},
  {...base,impact:'Low',currency:'USD'},
 ];
 assert.equal(filterCalendarMobile(items,{range:'today',impact:'high-medium',currency:'all'},nowMs).length,2);
 assert.equal(filterCalendarMobile(items,{range:'today',impact:'high-medium',currency:'EUR'},nowMs).length,1);
 assert.equal(filterCalendarMobile(items,{range:'today',impact:'all',currency:'USD'},nowMs).length,2);
});

test('kalender mobile: badge Good/Bad hanya bila aktual benar-benar ada; logika terbalik unemployment',()=>{
 // CPI: aktual di atas prakiraan = better → Good for USD.
 assert.deepEqual(calendarStatusBadge({currency:'USD',title:'CPI y/y',actual:'3.2%',forecast:'3.0%',previous:'3.1%'}),{kind:'good',label:'Good for USD 🟢'});
 // CPI: aktual di bawah prakiraan = worse → Bad.
 assert.equal(calendarStatusBadge({currency:'USD',title:'CPI y/y',actual:'2.8%',forecast:'3.0%'}).kind,'bad');
 // Unemployment Rate: aktual LEBIH RENDAH dari prakiraan = better (logika terbalik).
 assert.equal(calendarStatusBadge({currency:'USD',title:'Unemployment Rate',actual:'3.9%',forecast:'4.1%'}).kind,'good');
 assert.equal(calendarStatusBadge({currency:'USD',title:'Unemployment Rate',actual:'4.3%',forecast:'4.1%'}).kind,'bad');
 // Sesuai prakiraan → netral.
 assert.equal(calendarStatusBadge({currency:'EUR',title:'CPI',actual:'2.0%',forecast:'2.0%'}).kind,'neutral');
 // TIDAK ADA aktual (kasus Forex Factory) → Est: / Jadwal, JANGAN karang badge Good/Bad.
 assert.deepEqual(calendarStatusBadge({currency:'USD',title:'Retail Sales',forecast:'0.3%',previous:'0.1%'}),{kind:'estimate',label:'Est: 0.3%'});
 assert.deepEqual(calendarStatusBadge({currency:'USD',title:'Retail Sales'}),{kind:'scheduled',label:'Jadwal'});
});

test('kalender mobile: kartu kompak 3 baris berisi jam, impact, mata uang, badge, judul, Akt/Prak/Sblm',()=>{
 const nowSec=Date.now()/1000;
 const card=compactCalendarCard({time:Math.floor(nowSec)+3600,impact:'High',currency:'USD',title:'Nonfarm Payrolls',actual:'',forecast:'180K',previous:'175K'},nowSec);
 assert.equal(card.currency,'USD');
 assert.equal(card.impact,'High');
 assert.equal(card.title,'Nonfarm Payrolls');
 assert.equal(card.badge.kind,'estimate');
 assert.equal(card.forecast,'180K');
 assert.equal(card.previous,'175K');
 assert.equal(card.actual,'Segera'); // event mendatang tanpa aktual
});

// ---------- Watchlist ----------
test('watchlist: grup dari info pasar (Binance→Crypto, XAU→Commodity, EURUSD→FX)',()=>{
 assert.equal(groupOfWatchItem({id:'BINANCE:BTCUSDT',provider:'BINANCE',symbol:'BTCUSDT',name:'Bitcoin'}),'crypto');
 assert.equal(groupOfWatchItem({id:'BIQUOTE:XAUUSD',provider:'BIQUOTE',symbol:'XAUUSD',name:'Gold Spot'}),'commodity');
 assert.equal(groupOfWatchItem({id:'BIQUOTE:EURUSD',provider:'BIQUOTE',symbol:'EURUSD',name:'Euro / US Dollar'}),'fx');
 assert.equal(groupOfWatchItem({id:'BIQUOTE:US30',provider:'BIQUOTE',symbol:'US30',name:'US 30 Index'}),'other');
 const grouped=groupWatchlist(['BINANCE:BTCUSDT','BIQUOTE:XAUUSD','BIQUOTE:EURUSD'],id=>({'BINANCE:BTCUSDT':{provider:'BINANCE',symbol:'BTCUSDT'},'BIQUOTE:XAUUSD':{provider:'BIQUOTE',symbol:'XAUUSD',name:'Gold'},'BIQUOTE:EURUSD':{provider:'BIQUOTE',symbol:'EURUSD'}}[id]));
 assert.deepEqual(grouped.map(g=>g.id),['crypto','commodity','fx']);
 assert.deepEqual(grouped[0].items,['BINANCE:BTCUSDT']);
});

test('watchlist: sort harga tertinggi memakai harga live; tanpa harga → paling bawah',()=>{
 assert.deepEqual(orderWatchlist(['A','B','C'],'price',[],{},{A:10,B:300,C:50}),['B','C','A']);
 assert.deepEqual(orderWatchlist(['A','B'],'price',[],{},{A:10}),['A','B']);
 assert.deepEqual(sortWatchlistIds(['A','B'],'price',{prices:{A:1,B:2}}),['B','A']);
 assert.deepEqual(sortWatchlistIds(['B','A'],'symbol'),['A','B']);
});

test('watchlist: grup lipat (toggle + normalisasi) dan menu ••• berisi 4 opsi',()=>{
 assert.deepEqual(normalizeCollapsedGroups(['crypto','bogus','fx','crypto']),['crypto','fx']);
 assert.deepEqual(toggleCollapsedGroup([], 'crypto'),['crypto']);
 assert.deepEqual(toggleCollapsedGroup(['crypto'],'crypto'),[]);
 assert.deepEqual(WATCHLIST_MENU_ACTIONS.map(a=>a.id),['alert','edit','sort','news']);
});

test('watchlist: berita berdasarkan daftar pantau hanya memfilter feed nyata',()=>{
 const codes=watchlistBaseCodes(['BINANCE:BTCUSDT','BIQUOTE:XAUUSD'],id=>({'BINANCE:BTCUSDT':{symbol:'BTCUSDT'},'BIQUOTE:XAUUSD':{symbol:'XAUUSD'}}[id]));
 assert.ok(codes.includes('BTCUSDT')||codes.includes('BTC'));
 const item={title:'Bitcoin rallies as BTC breaks resistance',summary:''};
 assert.equal(newsMatchesWatchlist(item,codes),true);
 assert.equal(newsMatchesWatchlist({title:'Saham Eropa dibuka datar',summary:''},codes),false);
});

// ---------- News reader + translate ----------
const NEWS=[
 {title:'Dollar rises after strong CPI',summary:'USD gains',category:'Forex',source:'FXStreet',published:1700000000,url:'https://x/1'},
 {title:'Gold steady near record',summary:'XAU holds',category:'Gold',source:'CoinDesk',published:1700000000,url:'https://x/2'},
 {title:'Bitcoin ETF inflows grow',summary:'BTC demand',category:'Crypto',source:'CoinDesk',published:1700000000,url:'https://x/3'},
 {title:'Oil prices ease',summary:'Energy markets',category:'Energy',source:'MarketWatch',published:1700000000,url:'https://x/4'},
];
test('reader: kategori memakai kategori RSS server; Daftar Pantau memfilter ke simbol watchlist',()=>{
 assert.equal(newsCategoryOf(NEWS[0]),'forex');
 assert.equal(newsCategoryOf(NEWS[1]),'commodity');
 assert.equal(newsCategoryOf(NEWS[2]),'crypto');
 assert.deepEqual(filterNewsItems(NEWS,{category:'forex'}).map(x=>x.title),['Dollar rises after strong CPI']);
 assert.deepEqual(filterNewsItems(NEWS,{category:'commodity'}).map(x=>x.title),['Gold steady near record','Oil prices ease']);
 assert.deepEqual(filterNewsItems(NEWS,{category:'crypto'}).map(x=>x.title),['Bitcoin ETF inflows grow']);
 assert.deepEqual(filterNewsItems(NEWS,{category:'watchlist',watchlistCodes:['BTC']}).map(x=>x.title),['Bitcoin ETF inflows grow']);
 assert.deepEqual(filterNewsItems(NEWS,{q:'gold'}).map(x=>x.title),['Gold steady near record']);
 assert.deepEqual(filterNewsItems(NEWS,{category:'all'}).length,4);
});

test('reader: pil simbol terkait diekstrak dari judul/ringkasan',()=>{
 assert.deepEqual(extractRelatedSymbols({title:'Bitcoin (BTC) rallies, gold (XAU) steady',summary:''}),['BTC','XAU','GOLD']);
 assert.deepEqual(extractRelatedSymbols({title:'Saham Eropa dibuka datar',summary:''}),[]);
});

test('translate: endpoint publik tanpa API key; parse respons gtx; cache dipakai dulu',async()=>{
 assert.ok(translateEndpoint('Hello','id').startsWith('https://translate.googleapis.com/translate_a/single?'));
 assert.ok(!translateEndpoint('Hello','id').includes('key='));
 assert.equal(parseTranslateResponse([[['Halo','Hello',null,null,1]],null,'en']),'Halo');
 assert.equal(parseTranslateResponse({}),null);
 const cache=new Map();
 let calls=0;
 const fetchFn=async()=>{calls++;return {ok:true,json:async()=>[ [['Halo dunia','Hello world',null,null,1]],null,'en' ]}};
 const first=await translateText('Hello world',{fetchFn,getCached:k=>cache.get(k)??null,putCached:(k,v)=>cache.set(k,v)});
 assert.equal(first.text,'Halo dunia');
 assert.equal(first.fromCache,false);
 assert.equal(calls,1);
 const second=await translateText('Hello world',{fetchFn,getCached:k=>cache.get(k)??null,putCached:(k,v)=>cache.set(k,v)});
 assert.equal(second.fromCache,true);
 assert.equal(calls,1); // tidak fetch ulang
 assert.equal(translateCacheKey('a'),translateCacheKey('a'));
 assert.notEqual(translateCacheKey('a'),translateCacheKey('b'));
});

test('translate: gagal → error dengan pesan fallback (tampilkan teks asli), bukan terjemahan karangan',async()=>{
 const failing=async()=>{throw new Error('network down')};
 await assert.rejects(()=>translateText('Hello',{fetchFn:failing}),/menampilkan teks asli/);
 const badStatus=async()=>({ok:false,status:403,json:async()=>({})});
 await assert.rejects(()=>translateText('Hello',{fetchFn:badStatus}),/menampilkan teks asli/);
});

test('reader: navigasi artikel < > dan ukuran font dibatasi 12–24',()=>{
 const state=createReaderState(NEWS,0);
 assert.equal(readerCurrent(state).title,NEWS[0].title);
 assert.equal(readerNavigate(state,1).index,1);
 assert.equal(readerNavigate(state,-1).index,0);
 assert.equal(readerNavigate(createReaderState(NEWS,3),1).index,3);
 assert.equal(readerSetFontSize(state,30).fontSize,24);
 assert.equal(readerSetFontSize(state,8).fontSize,12);
 assert.equal(readerSetFontSize(state,18).fontSize,18);
});

// ---------- Community Room ----------
test('room: kode 6 karakter; buat/gabung/keluar; tanpa peserta palsu',()=>{
 const code=generateRoomCode();
 assert.equal(code.length,6);
 assert.equal(isValidRoomCode(code),true);
 assert.equal(isValidRoomCode('abc'),false);
 assert.equal(isValidRoomCode('ABC-12'),false);
 let state=createRoomState();
 assert.equal(state.room,null);
 state=createRoom(state,{symbol:'BINANCE:BTCUSDT',tf:'1h'});
 assert.equal(state.room.code.length,6);
 assert.equal(state.room.isHost,true);
 assert.deepEqual(state.participants,[{id:'me',name:'Saya (Guest)',isHost:true,isMe:true}]);
 assert.deepEqual(state.sync,{symbol:'BINANCE:BTCUSDT',tf:'1h'});
 const {state:joined,error}=joinRoom(createRoomState(),'abcdef');
 assert.equal(error,'');
 assert.equal(joined.room.code,'ABCDEF');
 assert.equal(joined.room.isHost,false);
 assert.equal(joinRoom(createRoomState(),'xx').error.length>0,true);
 const left=leaveRoom(state);
 assert.equal(left.room,null);
 assert.deepEqual(left.participants,[]);
});

test('room: sinkronisasi simbol/timeframe host→peserta via pesan; kode beda diabaikan',()=>{
 let host=createRoom(createRoomState(),{symbol:'BINANCE:BTCUSDT',tf:'1h'});
 let guest=joinRoom(createRoomState(),host.room.code).state;
 const msg=roomSyncMessage(host.room,{symbol:'BIQUOTE:XAUUSD',tf:'15m'});
 const applied=applyRoomMessage(guest,msg);
 assert.equal(applied.applied,true);
 assert.deepEqual(applied.changed,{symbol:'BIQUOTE:XAUUSD',tf:'15m'});
 assert.deepEqual(applyRoomMessage(guest,{...msg,code:'ZZZZZZ'}).state.sync,guest.sync);
 assert.equal(applyRoomMessage(guest,{type:'room-sync',code:host.room.code,symbol:'BINANCE:ETHUSDT',tf:'1h'}).state.sync.symbol,'BINANCE:ETHUSDT');
});

test('room: chat lokal + @mention; mic tanpa signaling tetap berstatus beta',()=>{
 let state=createRoom(createRoomState(),{symbol:'BINANCE:BTCUSDT',tf:'1h'});
 const {state:next,message,error}=addChatMessage(state,{author:'Saya (Guest)',text:'Halo @all, lihat BTC @Saya'});
 assert.equal(error,'');
 assert.deepEqual(message.mentions,['all','Saya']);
 assert.equal(mentionsForMe(next).length,1);
 assert.deepEqual(parseMentions('cek @Budi dan @all ya'),[
  {type:'text',value:'cek '},{type:'mention',value:'Budi'},{type:'text',value:' dan '},{type:'mention',value:'all'},{type:'text',value:' ya'},
 ]);
 assert.deepEqual(extractMentions('tanpa mention'),[]);
 const mic=toggleMic(next);
 assert.equal(mic.mic,true);
 assert.equal(mic.error,ROOM_VOICE_STATUS);
 assert.equal(toggleMic(createRoomState()).error,'Buat atau gabung room dulu.');
 const chatMsg=roomChatMessage(next.room,{author:'Saya',text:'test'});
 assert.equal(chatMsg.type,'room-chat');
 assert.equal(applyRoomMessage(next,chatMsg).applied,true);
});

// ---------- Auth Guest-First ----------
test('auth: tanpa config = Guest penuh, login ditolak dengan pesan jujur (bukan login paksa)',()=>{
 const storage=memStorage();
 const auth=createAuthState({storage});
 assert.equal(auth.status,'guest');
 assert.equal(auth.configured,false);
 const gate=loginGate(auth,'masuk Komunitas');
 assert.equal(gate.allowed,false);
 assert.equal(gate.reason,'unconfigured');
 assert.equal(gate.message,AUTH_UNCONFIGURED_MESSAGE);
 assert.equal(readFirebaseConfig(storage).reason,'empty');
 // Config tidak lengkap / rusak → tetap tidak terkonfigurasi.
 storage.setItem(FIREBASE_CONFIG_KEY,JSON.stringify({apiKey:'x'}));
 assert.equal(readFirebaseConfig(storage).configured,false);
 storage.setItem(FIREBASE_CONFIG_KEY,'{bukan json');
 assert.equal(readFirebaseConfig(storage).configured,false);
});

test('auth: config valid dikenali; logout kembali ke Guest tanpa menghapus data lokal',()=>{
 const storage=memStorage();
 storage.setItem(FIREBASE_CONFIG_KEY,JSON.stringify({apiKey:'AIza-test',authDomain:'app.firebaseapp.com',projectId:'app'}));
 const auth=createAuthState({storage});
 assert.equal(auth.configured,true);
 assert.equal(loginGate(auth,'sinkronisasi').reason,'login-required');
 const signed=markSignedIn(auth,{uid:'u1',email:'a@b.c',provider:'google'});
 assert.equal(signed.status,'signed-in');
 assert.equal(loginGate(signed,'sinkronisasi').allowed,true);
 const out=logout(signed);
 assert.equal(out.status,'guest');
 assert.equal(out.user,null);
});

test('auth: auto-merge lokal→akun menggabungkan tanpa menghilangkan data',()=>{
 const {merged,conflicts}=mergeLocalOnLogin(
  {watchlist:['BINANCE:BTCUSDT'],favorites:['BINANCE:ETHUSDT'],journal:['j1']},
  {watchlist:['BIQUOTE:XAUUSD'],favorites:['BINANCE:ETHUSDT'],journal:[]});
 assert.deepEqual(merged.watchlist,['BINANCE:BTCUSDT','BIQUOTE:XAUUSD']);
 assert.deepEqual(merged.favorites,['BINANCE:ETHUSDT']);
 assert.equal(conflicts.favorites,1);
 assert.equal(merged.journal.length,1);
});

// ---------- Menu & Pengaturan ----------
test('pengaturan: default + normalisasi; tema Sistem mengikuti perangkat',()=>{
 const s=normalizeAppSettings({});
 assert.equal(s.theme,'system');
 assert.equal(s.language,'id');
 assert.equal(s.watchlist.hideLogo,false);
 assert.equal(s.notifications.roomInvites,true);
 assert.equal(normalizeAppSettings({theme:'bogus',language:'xx'}).theme,'system');
 assert.equal(resolveTheme({theme:'system'},true),'dark');
 assert.equal(resolveTheme({theme:'system'},false),'light');
 assert.equal(resolveTheme({theme:'light'},true),'light');
 const storage=memStorage();
 writeAppSettings(storage,{theme:'dark',language:'id'});
 assert.equal(readAppSettings(storage).theme,'dark');
 assert.equal(JSON.parse(storage.getItem(APP_SETTINGS_KEY)).theme,'dark');
 assert.equal(readAppSettings(memStorage()).theme,'system'); // storage kosong → default
});

test('pengaturan: wake lock — tidak didukung → fallback jujur',async()=>{
 assert.equal(wakeLockSupported({}),false);
 assert.equal(wakeLockSupported({wakeLock:{request:()=>{}}}),true);
 const {requestWakeLock}=await import('../src/app-settings-model.js');
 const r=await requestWakeLock({});
 assert.equal(r.ok,false);
 assert.equal(r.reason,'unsupported');
 const ok=await requestWakeLock({wakeLock:{request:async()=>'lock'}});
 assert.equal(ok.ok,true);
});

test('pengaturan: hapus data — hapus akun server hanya bila auth terkonfigurasi & login',()=>{
 const guest=deleteDataPlan({authConfigured:false,signedIn:false});
 assert.equal(guest.local.available,true);
 assert.equal(guest.server.available,false);
 const configured=deleteDataPlan({authConfigured:true,signedIn:false});
 assert.equal(configured.server.available,false);
 const signedIn=deleteDataPlan({authConfigured:true,signedIn:true});
 assert.equal(signedIn.server.available,true);
 assert.equal(CONTACT_EMAIL,'lumavunoffice@gmail.com');
 assert.match(OPEN_SOURCE_ATTRIBUTION,/LM Chart Engine/);assert.doesNotMatch(OPEN_SOURCE_ATTRIBUTION,/TradingView/);
});
