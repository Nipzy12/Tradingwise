// Supabase Auth via REST langsung (zero npm deps). Proyek yang sama dengan
// Zero Capital, khusus autentikasi — tidak menyentuh tabel/RLS apa pun.
// Sesi disimpan di localStorage key sendiri; data lokal Tradingwise lain
// tidak disentuh saat login/logout. Guest tetap bisa memakai semua fitur.
import {SUPABASE_URL,SUPABASE_ANON_KEY} from './auth-config.js';

export const AUTH_SESSION_KEY='tradingwise-auth-session-v1';

// Tujuan balik sesudah OAuth/email WAJIB origin Tradingwise saat ini.
// Tanpa ini Supabase memakai Site URL proyek (modalnol) karena proyek
// Auth-nya berbagi dengan Zero Capital. Domain ini juga harus ada di
// Authentication > URL Configuration > Redirect URLs dashboard Supabase
// (https://tradingwise.vercel.app/**), kalau tidak Supabase tetap
// mengabaikan redirect_to dan jatuh ke Site URL.
export function authRedirectUrl(loc=globalThis.location){
 const origin=String(loc?.origin||'').replace(/\/+$/,'');
 const path=String(loc?.pathname||'/');
 return origin+(path.startsWith('/')?path:'/'+path);
}

export function authErrorMessage(error){
 const msg=String(error?.msg||error?.message||error?.error_description||error||'').toLowerCase();
 if(msg.includes('invalid login credentials'))return 'Email atau kata sandi salah. Cek lagi ya.';
 if(msg.includes('email not confirmed'))return 'Email belum dikonfirmasi. Klik link konfirmasi di emailmu dulu, lalu Masuk lagi.';
 if(msg.includes('already registered')||msg.includes('already exists'))return 'Email ini sudah terdaftar. Langsung Masuk aja pakai kata sandimu, atau lewat Google.';
 if(msg.includes('password')&&(msg.includes('least')||msg.includes('weak')||msg.includes('short')))return 'Kata sandinya terlalu lemah. Pakai minimal 8 karakter ya.';
 if(msg.includes('rate limit')||msg.includes('too many'))return 'Terlalu banyak percobaan. Tunggu sebentar, lalu coba lagi.';
 if(msg.includes('invalid email')||msg.includes('unable to validate email'))return 'Format emailnya belum benar.';
 if(msg.includes('failed to fetch')||msg.includes('network'))return 'Tidak bisa terhubung ke layanan login. Cek koneksimu, lalu coba lagi.';
 return 'Login gagal. Coba lagi sebentar lagi ya.';
}

export function parseCallbackHash(hash){
 const raw=String(hash||'').replace(/^#/,'');
 if(!raw.includes('access_token='))return null;
 const p=new URLSearchParams(raw);
 const access=p.get('access_token');if(!access)return null;
 return {
  access_token:access,
  refresh_token:p.get('refresh_token')||'',
  token_type:p.get('token_type')||'bearer',
  expires_at:Math.floor(Date.now()/1000)+(Number(p.get('expires_in'))||3600),
  user:null,
 };
}

export function createAuthClient({url=SUPABASE_URL,key=SUPABASE_ANON_KEY,fetchImpl=globalThis.fetch,storage=globalThis.localStorage}={}){
 const listeners=new Set();
 let session=null;
 try{session=JSON.parse(storage?.getItem(AUTH_SESSION_KEY)||'null')}catch{session=null}
 const emit=()=>{for(const fn of listeners)try{fn(session)}catch{}};
 const save=next=>{session=next;try{
   if(next)storage?.setItem(AUTH_SESSION_KEY,JSON.stringify(next));
   else storage?.removeItem(AUTH_SESSION_KEY);
 }catch{}emit();return session};
 async function call(path,{method='POST',body,token}={}){
  const res=await fetchImpl(url+'/auth/v1'+path,{
   method,
   headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
   body:body===undefined?undefined:JSON.stringify(body),
  });
  let data=null;try{data=await res.json()}catch{}
  if(!res.ok)throw new Error(authErrorMessage(data||{message:'HTTP '+res.status}));
  return data;
 }
 const userInfo=u=>({id:u.id,email:u.email||'',name:u.user_metadata?.full_name||u.user_metadata?.name||'',
  avatar:u.user_metadata?.avatar_url||u.user_metadata?.picture||''});
 const normalize=data=>data?.access_token?{
  access_token:data.access_token,
  refresh_token:data.refresh_token||'',
  token_type:data.token_type||'bearer',
  expires_at:data.expires_at||Math.floor(Date.now()/1000)+(Number(data.expires_in)||3600),
  user:data.user?userInfo(data.user):null,
 }:null;
 return {
  get session(){return session},
  get user(){return session?.user||null},
  onChange(fn){listeners.add(fn);return()=>listeners.delete(fn)},
  googleUrl(redirectTo=authRedirectUrl()){return url+'/auth/v1/authorize?provider=google&redirect_to='+encodeURIComponent(redirectTo)},
  async signIn(email,password){
   const data=await call('/token?grant_type=password',{body:{email,password}});
   return save(normalize(data));
  },
  async signUp(email,password,redirectTo=authRedirectUrl()){
   const data=await call('/signup?redirect_to='+encodeURIComponent(redirectTo),{body:{email,password}});
   const identities=data?.identities??data?.user?.identities;
   if(Array.isArray(identities)&&identities.length===0)throw new Error(authErrorMessage({message:'User already registered'}));
   const next=normalize(data);
   if(next)save(next);
   return {session:next,needsConfirmation:!next};
  },
  async refresh(){
   if(!session?.refresh_token)return null;
   try{
    const data=await call('/token?grant_type=refresh_token',{body:{refresh_token:session.refresh_token}});
    return save(normalize(data));
   }catch{save(null);return null}
  },
  async ensureSession(){
   if(!session)return null;
   if(session.expires_at&&session.expires_at<Math.floor(Date.now()/1000)+60)return this.refresh();
   if(!session.user){
    try{
     const user=await call('/user',{method:'GET',token:session.access_token});
     session={...session,user:userInfo(user)};
     save(session);
    }catch{return this.refresh()}
   }
   return session;
  },
  async adoptCallback(hash){
   const parsed=parseCallbackHash(hash);if(!parsed)return null;
   save(parsed);return this.ensureSession();
  },
  // Foto profil disimpan di user_metadata akun Supabase yang sama, jadi
  // login email yang sama di web/mobile/APK menampilkan foto yang sama.
  // Upload dikecilkan jadi data URL JPEG <=256px di auth-ui sebelum ke sini.
  async updateAvatar(avatar){
   if(!session?.access_token)throw new Error('Masuk dulu untuk mengganti foto profil.');
   const user=await call('/user',{method:'PUT',token:session.access_token,body:{data:{avatar_url:avatar}}});
   session={...session,user:userInfo(user)};save(session);return session.user;
  },
  async signOut(){
   const token=session?.access_token;
   save(null);
   if(token)try{await call('/logout',{token})}catch{}
  },
 };
}
