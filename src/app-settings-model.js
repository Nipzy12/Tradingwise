// Tahap 5 — model Pengaturan aplikasi (Menu → Pengaturan).
// Preferensi disimpan di localStorage key sendiri (tidak menimpa ui-preferences).
// JUJUR:
// - Notifikasi push sungguhan butuh service worker + server → di sini hanya
//   preferensi + notifikasi lokal/in-app, dengan label jujur.
// - Bahasa: hanya Indonesia yang diterjemahkan penuh; pilihan lain berstatus
//   "sebagian" — jangan klaim semua string sudah diterjemahkan.
// - Layar Informasi Kontak hanya menampilkan email resmi + atribusi
//   TradingView Lightweight Charts™ (Apache License 2.0); tidak ada daftar
//   API/sumber data pasar/kalender/berita di layar itu.
export const APP_SETTINGS_KEY='tradingwise-app-settings-v1';
export const CONTACT_EMAIL='lumavunoffice@gmail.com';
export const OPEN_SOURCE_ATTRIBUTION='TradingView Lightweight Charts™ (Apache License 2.0)';
export const PUSH_NOTIFICATION_NOTE='Notifikasi push membutuhkan service worker + server. Saat ini notifikasi hanya lokal/in-app — preferensi di bawah mengatur notifikasi lokal tersebut.';
export const LANGUAGE_NOTE='Hanya Bahasa Indonesia yang diterjemahkan penuh. Pilihan lain masih menampilkan sebagian string dalam Bahasa Indonesia.';

export const APP_THEMES=Object.freeze([
 {id:'dark',label:'Gelap'},
 {id:'light',label:'Terang'},
 {id:'system',label:'Sistem'},
]);
export const APP_LANGUAGES=Object.freeze([
 {id:'id',label:'Indonesia',coverage:'full',coverageLabel:'Diterjemahkan penuh'},
 {id:'en',label:'English',coverage:'partial',coverageLabel:'Sebagian — sebagian string masih Bahasa Indonesia'},
]);

export const DEFAULT_APP_SETTINGS=Object.freeze({
 theme:'system',
 wakeLock:false,
 watchlist:{hideLogo:false,showSymbolScreen:true,chartVibration:true,logScale:false},
 chart:{rememberLastChart:true,hideTabBarLandscape:false,wheelVibration:true,showWheelMagnifier:true},
 notifications:{liveSignals:true,priceAlerts:true,highImpactNews:true,roomInvites:true},
 language:'id',
});

function bool(value,fallback){return typeof value==='boolean'?value:fallback}
function pick(value,allowed,fallback){return allowed.includes(value)?value:fallback}

export function normalizeAppSettings(input={}){
 const raw=input&&typeof input==='object'?input:{};
 const wl=raw.watchlist&&typeof raw.watchlist==='object'?raw.watchlist:{};
 const ch=raw.chart&&typeof raw.chart==='object'?raw.chart:{};
 const nt=raw.notifications&&typeof raw.notifications==='object'?raw.notifications:{};
 const d=DEFAULT_APP_SETTINGS;
 return {
  theme:pick(raw.theme,APP_THEMES.map(t=>t.id),d.theme),
  wakeLock:bool(raw.wakeLock,d.wakeLock),
  watchlist:{
   hideLogo:bool(wl.hideLogo,d.watchlist.hideLogo),
   showSymbolScreen:bool(wl.showSymbolScreen,d.watchlist.showSymbolScreen),
   chartVibration:bool(wl.chartVibration,d.watchlist.chartVibration),
   logScale:bool(wl.logScale,d.watchlist.logScale),
  },
  chart:{
   rememberLastChart:bool(ch.rememberLastChart,d.chart.rememberLastChart),
   hideTabBarLandscape:bool(ch.hideTabBarLandscape,d.chart.hideTabBarLandscape),
   wheelVibration:bool(ch.wheelVibration,d.chart.wheelVibration),
   showWheelMagnifier:bool(ch.showWheelMagnifier,d.chart.showWheelMagnifier),
  },
  notifications:{
   liveSignals:bool(nt.liveSignals,d.notifications.liveSignals),
   priceAlerts:bool(nt.priceAlerts,d.notifications.priceAlerts),
   highImpactNews:bool(nt.highImpactNews,d.notifications.highImpactNews),
   roomInvites:bool(nt.roomInvites,d.notifications.roomInvites),
  },
  language:pick(raw.language,APP_LANGUAGES.map(l=>l.id),d.language),
 };
}

export function readAppSettings(storage){
 try{
  const raw=storage?.getItem?.(APP_SETTINGS_KEY);
  if(!raw)return normalizeAppSettings({});
  return normalizeAppSettings(JSON.parse(raw));
 }catch{return normalizeAppSettings({})}
}

export function writeAppSettings(storage,settings){
 const next=normalizeAppSettings(settings);
 try{storage?.setItem?.(APP_SETTINGS_KEY,JSON.stringify(next))}catch{}
 return next;
}

// Tema efektif: 'system' mengikuti prefers-color-scheme perangkat.
export function resolveTheme(settings,systemPrefersDark=true){
 if(settings?.theme==='light')return 'light';
 if(settings?.theme==='dark')return 'dark';
 return systemPrefersDark?'dark':'light';
}

// Screen Wake Lock: deteksi dukungan + request/release dengan fallback jujur.
export function wakeLockSupported(navigatorObj){
 return Boolean(navigatorObj?.wakeLock?.request);
}
export async function requestWakeLock(navigatorObj){
 if(!wakeLockSupported(navigatorObj))return {ok:false,reason:'unsupported',message:'Perangkat/browser ini tidak mendukung Screen Wake Lock.'};
 try{
  const lock=await navigatorObj.wakeLock.request('screen');
  return {ok:true,lock,message:''};
 }catch(e){
  return {ok:false,reason:'denied',message:'Wake Lock ditolak: '+(e?.message||'tidak diketahui')+'.'};
 }
}

// Hapus data: bedakan hapus data lokal vs hapus akun server.
// Hapus akun server HANYA tersedia bila auth terkonfigurasi & user login.
export function deleteDataPlan({authConfigured=false,signedIn=false}={}){
 return {
  local:{available:true,label:'Hapus data lokal',detail:'Menghapus watchlist, jurnal, sinyal, layout, dan preferensi di perangkat ini. Tidak bisa dibatalkan.'},
  server:{available:authConfigured&&signedIn,label:'Hapus akun server',detail:authConfigured&&signedIn
   ?'Menghapus akun server beserta data sinkronisasi.'
   :'Tidak tersedia — hapus akun server hanya bila login Firebase terkonfigurasi & Anda sedang login.'},
 };
}

export function applySettingsToBody(settings){
 // Dipakai UI: kelas-kelas yang dibaca CSS/komponen lain.
 return {
  hideWatchlistLogo:settings.watchlist.hideLogo,
  hideTabBarLandscape:settings.chart.hideTabBarLandscape,
  showSymbolScreen:settings.watchlist.showSymbolScreen,
 };
}
