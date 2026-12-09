// Tahap 5 — model auth Guest-First (opsional, Firebase).
// JUJUR: repo ini BELUM punya proyek Firebase / config / API key. JANGAN karang
// config Firebase, apiKey, atau projectId.
// - Default: mode Guest penuh — chart, watchlist, jurnal, dan sinyal bisa dipakai
//   tanpa login; tidak ada login paksa.
// - Firebase aktif HANYA bila user menyediakan config valid via localStorage
//   key `tradingwise-firebase-config` (JSON: {apiKey, authDomain, projectId}).
//   Tanpa config, UI login menampilkan status "belum dikonfigurasi".
// - Modul ini murni state + validasi config + rencana merge; SDK Firebase tidak
//   dibundel dan tidak dipanggil sebelum config valid tersedia.
export const FIREBASE_CONFIG_KEY='tradingwise-firebase-config';
export const AUTH_UNCONFIGURED_MESSAGE='Login belum dikonfigurasi — butuh proyek & config Firebase dari user. Mode Guest tetap bisa dipakai penuh.';

export function readFirebaseConfig(storage){
 try{
  const raw=storage?.getItem?.(FIREBASE_CONFIG_KEY);
  if(!raw)return {configured:false,config:null,reason:'empty'};
  const config=JSON.parse(raw);
  const ok=config&&typeof config==='object'
   &&typeof config.apiKey==='string'&&config.apiKey.trim()
   &&typeof config.projectId==='string'&&config.projectId.trim()
   &&typeof config.authDomain==='string'&&config.authDomain.trim();
  if(!ok)return {configured:false,config:null,reason:'invalid'};
  return {configured:true,config:{apiKey:config.apiKey.trim(),authDomain:config.authDomain.trim(),projectId:config.projectId.trim()},reason:''};
 }catch{
  return {configured:false,config:null,reason:'invalid'};
 }
}

export function createAuthState({storage}={}){
 const {configured,config}=readFirebaseConfig(storage);
 return {
  status:'guest', // 'guest' | 'signed-in'
  configured,
  config,
  user:null, // {uid, email, displayName, provider} — hanya bila login berhasil
  pendingAction:null,
 };
}

// Login diminta saat masuk Komunitas / mengaktifkan sinkronisasi lintas perangkat.
// Tanpa config → ditolak dengan pesan jujur; tidak ada login paksa.
export function loginGate(authState,action=''){
 if(!authState.configured){
  return {allowed:false,reason:'unconfigured',message:AUTH_UNCONFIGURED_MESSAGE,action};
 }
 if(authState.status==='signed-in')return {allowed:true,reason:'',message:'',action};
 // Config ada tapi belum login: UI boleh menampilkan form login Firebase
 // (Google 1-Tap / Email+Password) — SDK dipanggil dari UI, bukan dari model ini.
 return {allowed:false,reason:'login-required',message:'Login diperlukan untuk '+ (action||'fitur ini') +'.',action};
}

export function markSignedIn(authState,user){
 if(!user||!user.uid)return authState;
 return {...authState,status:'signed-in',user:{uid:String(user.uid),email:user.email||'',displayName:user.displayName||'',provider:user.provider||''}};
}

export function logout(authState){
 // Keluar = kembali ke Guest / hapus sesi login saja. Data lokal TIDAK dihapus.
 return {...authState,status:'guest',user:null,pendingAction:null};
}

// Auto-merge data lokal → akun saat login pertama kali.
// Lokal menang bila ada konflik; hasil merge dilaporkan (tidak ada data yang hilang diam-diam).
export function mergeLocalOnLogin(local={},remote={}){
 const union=(a,b)=>[...new Set([...(Array.isArray(a)?a:[]),...(Array.isArray(b)?b:[])])];
 const merged={
  watchlist:union(local.watchlist,remote.watchlist),
  favorites:union(local.favorites,remote.favorites),
  journal:union(local.journal,remote.journal),
  signals:union(local.signals,remote.signals),
 };
 const conflicts={
  watchlist:(local.watchlist||[]).filter(x=>(remote.watchlist||[]).includes(x)).length,
  favorites:(local.favorites||[]).filter(x=>(remote.favorites||[]).includes(x)).length,
 };
 return {merged,conflicts,note:'Data lokal digabung ke akun; bila ada duplikat, versi lokal dipertahankan.'};
}
