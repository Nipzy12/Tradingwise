import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createAuthClient,parseCallbackHash,authErrorMessage,authRedirectUrl,AUTH_SESSION_KEY} from '../src/auth-client.js';

const storage=()=>{const m=new Map();return{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k),map:m}};
const jsonRes=(status,data)=>({ok:status<300,status,json:async()=>data});

test('auth: signIn password menyimpan sesi persisten',async()=>{
 const store=storage();let seen=null;
 const client=createAuthClient({url:'https://x.supabase.co',key:'anon',storage:store,fetchImpl:async(url,opts)=>{
  seen={url,opts};
  return jsonRes(200,{access_token:'at',refresh_token:'rt',expires_in:3600,user:{id:'u1',email:'a@b.id',user_metadata:{full_name:'Dwi'}}});
 }});
 const session=await client.signIn('a@b.id','rahasia123');
 assert.equal(seen.url,'https://x.supabase.co/auth/v1/token?grant_type=password');
 assert.equal(seen.opts.headers.apikey,'anon');
 assert.equal(session.user.email,'a@b.id');
 assert.equal(JSON.parse(store.map.get(AUTH_SESSION_KEY)).access_token,'at');
});

test('auth: kredensial salah jadi pesan Indonesia jujur',async()=>{
 const client=createAuthClient({url:'https://x.supabase.co',key:'anon',storage:storage(),
  fetchImpl:async()=>jsonRes(400,{msg:'Invalid login credentials'})});
 await assert.rejects(()=>client.signIn('a@b.id','salah'),/Email atau kata sandi salah/);
 assert.match(authErrorMessage({message:'Email not confirmed'}),/belum dikonfirmasi/);
});

test('auth: signUp butuh konfirmasi email + email terdaftar terdeteksi',async()=>{
 const c1=createAuthClient({url:'https://x.supabase.co',key:'anon',storage:storage(),
  fetchImpl:async()=>jsonRes(200,{id:'u2',email:'a@b.id',identities:[{id:'i1'}]})});
 assert.deepEqual(await c1.signUp('a@b.id','rahasia123'),{session:null,needsConfirmation:true});
 const c2=createAuthClient({url:'https://x.supabase.co',key:'anon',storage:storage(),
  fetchImpl:async()=>jsonRes(200,{id:'u2',identities:[]})});
 await assert.rejects(()=>c2.signUp('a@b.id','rahasia123'),/sudah terdaftar/);
});

test('auth: callback hash Google, refresh kedaluwarsa, logout bersihkan sesi saja',async()=>{
 const parsed=parseCallbackHash('#access_token=at2&refresh_token=rt2&expires_in=3600&token_type=bearer');
 assert.equal(parsed.access_token,'at2');
 assert.equal(parseCallbackHash('#foo=bar'),null);
 const store=storage();
 store.setItem(AUTH_SESSION_KEY,JSON.stringify({access_token:'old',refresh_token:'rt',expires_at:1,user:{id:'u1',email:'a@b.id'}}));
 store.setItem('tradingwise-drawings','tetap');
 const client=createAuthClient({url:'https://x.supabase.co',key:'anon',storage:store,fetchImpl:async(url)=>{
  if(url.includes('grant_type=refresh_token'))return jsonRes(200,{access_token:'new',refresh_token:'rt3',expires_in:3600,user:{id:'u1',email:'a@b.id'}});
  return jsonRes(204,null);
 }});
 assert.equal((await client.ensureSession()).access_token,'new');
 await client.signOut();
 assert.equal(client.session,null);
 assert.equal(store.map.has(AUTH_SESSION_KEY),false);
 assert.equal(store.map.get('tradingwise-drawings'),'tetap');
 assert.match(client.googleUrl('https://tradingwise.vercel.app/'),/provider=google&redirect_to=https%3A%2F%2Ftradingwise\.vercel\.app%2F/);
});

test('v3 struktural: shell memindah kontrol ke sel, watchlist kiri, tanpa footer/tab bawah',()=>{
 const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
 const css=readFileSync(new URL('../src/charting-replica.css',import.meta.url),'utf8');
 assert.ok(app.includes('installChartingShellV3'));
 assert.ok(app.includes("bar.id='cellToolbar'"));
 assert.ok(app.includes('workbench.insertBefore(rightbar,middle)'));
 assert.ok(app.includes('mountAuth({toast})'));
 assert.match(css,/body\.charting-v3 \.statusbar\{display:none!important\}/);
 assert.match(css,/body\.charting-v3 \.panel-tabs\{display:none!important\}/);
 assert.match(css,/\.rightbar\.panel-cell\{[^}]*width:300px/);
 assert.match(css,/\.cell-toolbar\{height:40px/);
 const ui=readFileSync(new URL('../src/workspace-ui.js',import.meta.url),'utf8');
 assert.ok(ui.includes("['1m','5m','15m','1h','4h']"));
});

test('auth: redirect balik ke origin Tradingwise, bukan Site URL modalnol',async()=>{
 assert.equal(authRedirectUrl({origin:'https://tradingwise.vercel.app',pathname:'/'}),'https://tradingwise.vercel.app/');
 assert.equal(authRedirectUrl({origin:'https://tradingwise.vercel.app/',pathname:'/index.html'}),'https://tradingwise.vercel.app/index.html');
 let seen=null;
 const client=createAuthClient({url:'https://x.supabase.co',key:'anon',storage:storage(),fetchImpl:async(url)=>{
  seen=url;return jsonRes(200,{id:'u3',identities:[{id:'i2'}]});
 }});
 await client.signUp('a@b.id','rahasia123','https://tradingwise.vercel.app/');
 assert.equal(seen,'https://x.supabase.co/auth/v1/signup?redirect_to=https%3A%2F%2Ftradingwise.vercel.app%2F');
 const ui=readFileSync(new URL('../src/auth-ui.js',import.meta.url),'utf8');
 assert.ok(ui.includes('client.googleUrl(authRedirectUrl(location))'));
 assert.ok(!ui.includes('modalnol'));
});

test('auth: avatar Google terbaca & foto tersimpan di user_metadata akun',async()=>{
 const store=storage();let seen=null;
 const client=createAuthClient({url:'https://x.supabase.co',key:'anon',storage:store,fetchImpl:async(url,opts)=>{
  seen={url,opts};
  if(url.includes('grant_type=password'))return jsonRes(200,{access_token:'at',refresh_token:'rt',expires_in:3600,
   user:{id:'u1',email:'a@b.id',user_metadata:{full_name:'Dwi',avatar_url:'https://lh3.googleusercontent.com/foto'}}});
  return jsonRes(200,{id:'u1',email:'a@b.id',user_metadata:{full_name:'Dwi',avatar_url:'data:image/jpeg;base64,baru'}});
 }});
 const session=await client.signIn('a@b.id','rahasia123');
 assert.equal(session.user.avatar,'https://lh3.googleusercontent.com/foto');
 const user=await client.updateAvatar('data:image/jpeg;base64,baru');
 assert.equal(seen.url,'https://x.supabase.co/auth/v1/user');
 assert.equal(seen.opts.method,'PUT');
 assert.deepEqual(JSON.parse(seen.opts.body),{data:{avatar_url:'data:image/jpeg;base64,baru'}});
 assert.equal(user.avatar,'data:image/jpeg;base64,baru');
 assert.equal(JSON.parse(store.map.get(AUTH_SESSION_KEY)).user.avatar,'data:image/jpeg;base64,baru');
});
