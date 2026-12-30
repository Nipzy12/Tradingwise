// UI login gaya Charting: dialog "Masuk atau daftar" (Google/Email), tombol
// Masuk / avatar di top bar, menu akun + Keluar. Guest tetap penuh tanpa login.
import {createAuthClient,authRedirectUrl} from './auth-client.js';

const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

export function mountAuth({toast=()=>{}}={}){
 const client=createAuthClient();
 const topRight=document.querySelector('.top-right');
 const btn=document.createElement('button');
 btn.type='button';btn.id='authBtn';btn.className='auth-btn';
 const menu=document.createElement('div');
 menu.className='auth-menu hidden';menu.id='authMenu';menu.setAttribute('role','menu');
 document.body.appendChild(menu);

 const backdrop=document.createElement('div');
 backdrop.className='auth-backdrop hidden';backdrop.id='authBackdrop';
 backdrop.innerHTML=`<div class="auth-card" role="dialog" aria-modal="true" aria-labelledby="authTitle">
  <button type="button" class="auth-close" id="authClose" aria-label="Tutup">×</button>
  <div class="auth-logo" aria-hidden="true">◕</div>
  <h2 id="authTitle">Masuk atau daftar</h2>
  <p class="auth-sub">Satu akun untuk Tradingwise. Tanpa login pun semua fitur tetap bisa dipakai sebagai Guest.</p>
  <button type="button" class="auth-google" id="authGoogle"><span class="auth-g" aria-hidden="true">G</span>Lanjut dengan Google</button>
  <div class="auth-sep"><span>atau dengan email</span></div>
  <form id="authForm" novalidate>
   <label class="auth-field">Email<input type="email" id="authEmail" autocomplete="email" placeholder="nama@email.com" required></label>
   <label class="auth-field">Kata sandi<input type="password" id="authPassword" autocomplete="current-password" placeholder="Kata sandi" required></label>
   <p class="auth-error hidden" id="authError" role="alert"></p>
   <p class="auth-ok hidden" id="authOk" role="status"></p>
   <button type="submit" class="auth-submit" id="authSubmit">Masuk</button>
  </form>
  <p class="auth-switch"><span id="authSwitchText">Belum punya akun?</span> <button type="button" id="authSwitch">Daftar</button></p>
  <button type="button" class="auth-guest" id="authGuest">Lanjut sebagai Guest</button>
 </div>`;
 document.body.appendChild(backdrop);

 let mode='masuk';
 const $=id=>backdrop.querySelector('#'+id);
 const setError=msg=>{const e=$('authError');e.textContent=msg||'';e.classList.toggle('hidden',!msg);if(msg)$('authOk').classList.add('hidden')};
 const setOk=msg=>{const e=$('authOk');e.textContent=msg||'';e.classList.toggle('hidden',!msg);if(msg)$('authError').classList.add('hidden')};
 const setMode=next=>{
  mode=next;
  $('authSubmit').textContent=mode==='masuk'?'Masuk':'Buat akun';
  $('authSwitchText').textContent=mode==='masuk'?'Belum punya akun?':'Sudah punya akun?';
  $('authSwitch').textContent=mode==='masuk'?'Daftar':'Masuk';
  $('authPassword').autocomplete=mode==='masuk'?'current-password':'new-password';
  setError('');setOk('');
 };
 const open=()=>{backdrop.classList.remove('hidden');setMode('masuk');setTimeout(()=>$('authEmail').focus(),30)};
 const close=()=>backdrop.classList.add('hidden');
 $('authClose').onclick=close;$('authGuest').onclick=close;
 backdrop.addEventListener('click',e=>{if(e.target===backdrop)close()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){close();menu.classList.add('hidden')}});
 $('authSwitch').onclick=()=>setMode(mode==='masuk'?'daftar':'masuk');
 $('authGoogle').onclick=()=>{
  location.href=client.googleUrl(authRedirectUrl(location));
 };
 $('authForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const email=$('authEmail').value.trim(),password=$('authPassword').value;
  if(!email||!password){setError('Isi email dan kata sandimu dulu ya.');return}
  if(mode==='daftar'&&password.length<8){setError('Kata sandinya minimal 8 karakter ya.');return}
  const submit=$('authSubmit');submit.disabled=true;submit.textContent='Memproses…';setError('');
  try{
   if(mode==='masuk'){
    await client.signIn(email,password);
    close();toast('Berhasil masuk sebagai '+email,'success');
   }else{
    const {needsConfirmation}=await client.signUp(email,password,authRedirectUrl(location));
    if(needsConfirmation)setOk('Akunmu hampir jadi! Kami kirim email konfirmasi ke '+email+' — klik link di email itu, lalu Masuk di sini.');
    else{close();toast('Akun berhasil dibuat. Selamat datang!','success')}
   }
  }catch(err){setError(err.message)}
  finally{submit.disabled=false;submit.textContent=mode==='masuk'?'Masuk':'Buat akun'}
 });

 function render(){
  const user=client.user;
  if(user){
   const label=user.name||user.email||'Akun';
   btn.className='auth-btn auth-avatar';
   if(user.avatar){btn.innerHTML='<img class="auth-avatar-img" alt="" src="'+esc(user.avatar)+'">'}
   else btn.textContent=(label.trim()[0]||'A').toUpperCase();
   btn.title=label;btn.setAttribute('aria-label','Akun '+label);
   menu.innerHTML='<div class="auth-menu-head"><strong>'+esc(label)+'</strong><small>'+esc(user.email)+'</small></div>'
    +'<button type="button" data-auth-act="photo">Ganti foto profil</button>'
    +'<button type="button" data-auth-act="account">Akun saya</button>'
    +'<button type="button" data-auth-act="logout">Keluar</button>';
  }else{
   btn.className='auth-btn auth-login';btn.textContent='Masuk';btn.title='Masuk atau daftar';
   btn.setAttribute('aria-label','Masuk atau daftar');
   menu.innerHTML='';
  }
  window.dispatchEvent(new CustomEvent('tw:auth-changed',{detail:{user}}));
 }
 btn.onclick=e=>{
  e.stopPropagation();
  if(!client.user){open();return}
  const r=btn.getBoundingClientRect();
  menu.style.top=(r.bottom+8)+'px';menu.style.right=Math.max(8,innerWidth-r.right)+'px';
  menu.classList.toggle('hidden');
 };
 document.addEventListener('click',e=>{if(!menu.contains(e.target))menu.classList.add('hidden')});
 menu.addEventListener('click',async e=>{
  const act=e.target.closest('[data-auth-act]')?.dataset.authAct;if(!act)return;
  menu.classList.add('hidden');
  if(act==='logout'){await client.signOut();toast('Keluar — kembali ke mode Guest. Data lokalmu tetap aman.')}
  if(act==='account')toast('Masuk sebagai '+(client.user?.email||''));
  if(act==='photo')pickPhoto();
 });
 if(topRight){
  const trade=document.getElementById('tradeCtaBtn');
  topRight.insertBefore(btn,trade?.nextSibling||null);
 }
 const mTop=document.getElementById('mobileTopbar');
 if(mTop){
  const btnM=document.createElement('button');btnM.type='button';btnM.id='authBtnMobile';
  btnM.onclick=()=>btn.click();
  mTop.insertBefore(btnM,mTop.querySelector('.mobile-trade'));
  const syncM=()=>{btnM.className=btn.className;btnM.innerHTML=btn.innerHTML;btnM.title=btn.title};
  client.onChange(syncM);window.addEventListener('tw:auth-changed',syncM);syncM();
 }
 const fileInput=document.createElement('input');
 fileInput.type='file';fileInput.accept='image/*';fileInput.className='hidden';fileInput.id='authPhotoInput';
 document.body.appendChild(fileInput);
 function pickPhoto(){fileInput.value='';fileInput.click()}
 fileInput.addEventListener('change',async()=>{
  const file=fileInput.files?.[0];if(!file)return;
  try{
   const bmp=await createImageBitmap(file);
   const scale=Math.min(1,256/Math.max(bmp.width,bmp.height));
   const canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(bmp.width*scale));canvas.height=Math.max(1,Math.round(bmp.height*scale));
   canvas.getContext('2d').drawImage(bmp,0,0,canvas.width,canvas.height);
   await client.updateAvatar(canvas.toDataURL('image/jpeg',0.82));
   toast('Foto profil tersimpan di akunmu — login email yang sama di perangkat lain fotonya sama.','success');
  }catch(err){toast(err.message||'Gagal menyimpan foto profil.','error')}
 });
 client.onChange(render);
 document.addEventListener('tw:open-login',open);
 document.addEventListener('tw:auth-logout',async()=>{await client.signOut()});
 render();
 // Callback Google / link email: token di hash URL.
 if(location.hash.includes('access_token=')){
  client.adoptCallback(location.hash).then(session=>{
   history.replaceState(null,'',location.pathname+location.search);
   if(session)toast('Berhasil masuk sebagai '+(session.user?.email||''),'success');
  });
 }else{
  void client.ensureSession();
 }
 window.__twAuth=client;
 return client;
}
