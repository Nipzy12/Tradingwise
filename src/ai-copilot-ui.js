// AI Copilot panel (desktop right sidebar): BYOK key manager, agent chat with on-chart "agent cursor",
// and Pine Script helper. All provider calls go browser-direct (or via the optional same-origin proxy);
// keys never reach Tradingwise storage, logs, URLs or the notification log.
import {AI_PRESETS,aiPreset,needsKey,maskKey,redactSecrets} from './ai-providers.js';
import {createKeyStore} from './ai-keystore.js';
import {fetchModels,runAgent,chatOnce,AIError} from './ai-client.js';
import {AGENT_TOOLS,AGENT_SYSTEM_PROMPT,PINE_SYSTEM_PROMPT,createAgentDispatcher,buildChartContext,describeStep} from './ai-agent.js';
import {extractPineCode,checkPine,PINE_ACTIONS} from './ai-pine.js';

const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
export function renderMarkdown(text){
 const parts=String(text||'').split(/```/);
 return parts.map((p,i)=>{if(i%2){const nl=p.indexOf('\n');const lang=nl>=0?p.slice(0,nl).trim():'';const code=nl>=0?p.slice(nl+1):p;return '<pre class="ai-code"'+(lang?' data-lang="'+esc(lang)+'"':'')+'><code>'+esc(code.replace(/\n$/,''))+'</code></pre>'}
  return esc(p).replace(/`([^`\n]+)`/g,'<code>$1</code>').replace(/\*\*([^*\n]+)\*\*/g,'<b>$1</b>').replace(/^#{1,4}\s+(.+)$/gm,'<b>$1</b>').replace(/^\s*[-*]\s+/gm,'• ').replace(/\n/g,'<br>')}).join('');
}

// ---- agent cursor overlay ----------------------------------------------------------------
export function createAgentCursor(){
 let el=$('agentCursor');
 if(!el){el=document.createElement('div');el.id='agentCursor';el.className='agent-cursor';el.setAttribute('aria-hidden','true');el.innerHTML='<svg viewBox="0 0 24 24"><use href="#i-agent-cursor"/></svg><span class="agent-cursor-label"></span><i class="agent-cursor-ring"></i>';document.body.appendChild(el)}
 let hideTimer=null;
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 return {
  async moveTo(pt,label=''){if(!pt||!Number.isFinite(pt.x)||!Number.isFinite(pt.y))return;clearTimeout(hideTimer);if(!el.classList.contains('on')){el.style.transition='none';const r=$('chartStage')?.getBoundingClientRect();el.style.transform=`translate(${(r?r.left+r.width/2:innerWidth/2)}px,${(r?r.top+r.height/2:innerHeight/2)}px)`;void el.offsetWidth;el.style.transition=''}el.classList.add('on');el.querySelector('.agent-cursor-label').textContent=label;el.style.transform=`translate(${Math.round(pt.x)}px,${Math.round(pt.y)}px)`;await wait(520)},
  async click(){el.classList.remove('click');void el.offsetWidth;el.classList.add('click');await wait(260)},
  park(){clearTimeout(hideTimer);hideTimer=setTimeout(()=>el.classList.remove('on'),1600)},
  hide(){clearTimeout(hideTimer);el.classList.remove('on')}
 };
}

export function mountCopilot({actions,openModal,closeModal,toast,getPineCode,setPineCode,runPine,showPinePanel,getCandles,fetchFn=(...a)=>fetch(...a)}){
 const store=createKeyStore();const cursor=createAgentCursor();
 const ui={provider:store.settings().provider,tab:'chat',models:{},busy:false,abort:null,pendingConfirm:null,chat:[],proxyAvailable:false,pineCode:''};
 fetchFn('/api/ai/health',{credentials:'same-origin'}).then(r=>r.ok?r.json():null).then(j=>{ui.proxyAvailable=!!j?.proxy}).catch(()=>{});
 const entry=()=>store.get(ui.provider);
 const preset=()=>aiPreset(ui.provider);
 const ready=()=>{const p=preset(),e=entry();return !!p&&(!needsKey(p)||!!e?.key||(p.custom&&!!e?.baseUrl))&&(!p.custom||!!e?.baseUrl)};
 const config=()=>{const e=entry()||{};return {provider:ui.provider,key:e.key||'',baseUrl:e.baseUrl||'',model:e.model||''}};

 // ---- render -----------------------------------------------------------------------------
 function render(){
  const p=preset(),e=entry(),ok=ready();
  $('aiProviderLabel').textContent=p?.name||'Pilih provider';
  $('aiKeyState').textContent=ok?(needsKey(p)?(e?.persist==='session'?'sesi':'key ✓'):'lokal'):'no key';$('aiKeyState').title=ok?(needsKey(p)?(e?.persist==='session'?'Key hanya untuk sesi ini':'Key tersimpan di browser ini'):'Tanpa key'):'Belum ada API key';
  $('aiKeyState').classList.toggle('ok',ok);
  $('aiKeyBtn').classList.toggle('has-key',ok);
  renderModelSelect();
  $('aiNoKey').classList.toggle('hidden',ok||ui.tab!=='chat');
  $('aiChatPane').classList.toggle('hidden',ui.tab!=='chat'||!ok);
  $('aiPinePane').classList.toggle('hidden',ui.tab!=='pine');
  $('aiPineNeedKey').classList.toggle('hidden',ok);
  document.querySelectorAll('[data-ai-tab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.aiTab===ui.tab)));
  $('aiSend').classList.toggle('hidden',ui.busy);$('aiStop').classList.toggle('hidden',!ui.busy);
  $('aiInput').disabled=ui.busy;document.querySelectorAll('[data-pine-ai]').forEach(b=>b.disabled=ui.busy||!ok);
  const toolsOff=p&&!p.tools;$('aiToolsNote').classList.toggle('hidden',!toolsOff);
 }
 function renderModelSelect(){
  const sel=$('aiModelSelect'),p=preset(),e=entry();if(!p){sel.innerHTML='';return}
  const list=[...new Set([e?.model,...p.defaults,...(ui.models[ui.provider]||[])].filter(Boolean))];
  sel.innerHTML=list.length?list.map(m=>'<option'+(m===(e?.model||p.defaults[0]||list[0])?' selected':'')+'>'+esc(m)+'</option>').join(''):'<option value="">(isi model di pengaturan key)</option>';
  sel.disabled=!entry();
 }
 function addMsg(kind,html,extra=''){const root=$('aiMessages');const el=document.createElement('div');el.className='ai-msg ai-'+kind+(extra?' '+extra:'');el.innerHTML=html;root.appendChild(el);root.scrollTop=root.scrollHeight;return el}
 function stepIcon(s){return s==='done'?'<i class="ai-step-ok">✓</i>':s==='error'?'<i class="ai-step-err">!</i>':s==='declined'?'<i class="ai-step-err">✕</i>':s==='confirm'?'<i class="ai-step-wait">?</i>':'<i class="ai-step-run"></i>'}
 const stepEls=new Map();
 function renderStep(step){let el=stepEls.get(step.id);if(!el){el=addMsg('step','');stepEls.set(step.id,el)}el.dataset.status=step.status;el.innerHTML=stepIcon(step.status)+'<span>'+esc(step.label)+'</span>'+(step.error?'<small>'+esc(redactSecrets(step.error))+'</small>':'')}

 // ---- agent cursor choreography ----------------------------------------------------------
 async function animate(step){
  try{
   const pts=actions.locate(step.name,step.args||{})||[];const label=step.label.length>34?step.label.slice(0,33)+'…':step.label;
   for(const pt of pts){await cursor.moveTo(pt,label);await cursor.click()}
  }catch{}
 }
 function confirmCard({label}){
  return new Promise(resolve=>{
   const el=addMsg('confirm','<div><b>Izinkan aksi ini?</b><span>'+esc(label)+'</span></div><div class="ai-confirm-actions"><button type="button" class="mini-btn" data-ai-deny>Tolak</button><button type="button" class="primary-tiny" data-ai-allow>Izinkan</button></div>');
   const done=v=>{ui.pendingConfirm=null;el.querySelectorAll('button').forEach(b=>b.disabled=true);el.classList.add(v?'allowed':'denied');el.querySelector('div span').textContent=label+(v?' · diizinkan':' · ditolak');resolve(v)};
   ui.pendingConfirm=done;el.querySelector('[data-ai-allow]').onclick=()=>done(true);el.querySelector('[data-ai-deny]').onclick=()=>done(false);
  });
 }

 // ---- chat -------------------------------------------------------------------------------
 async function send(text){
  text=String(text||'').trim();if(!text||ui.busy)return;
  if(!ready()){openKeyManager();return}
  const p=preset();ui.busy=true;ui.abort=new AbortController();render();
  addMsg('user',esc(text).replace(/\n/g,'<br>'));$('aiInput').value='';
  const st=actions.getState();
  const history=[{role:'system',content:AGENT_SYSTEM_PROMPT},{role:'system',content:'Konteks chart saat ini (data pasar saja):\n'+buildChartContext(st)},...ui.chat.slice(-12),{role:'user',content:text}];
  const bubbles={};let finalText='';
  const dispatch=createAgentDispatcher(actions,{
   confirm:async info=>{await animate({name:info.name,args:info.args,label:info.label});return confirmCard(info)},
   onStep:async step=>{renderStep(step);if(step.status==='running'&&!['get_chart_state','get_indicator_values','get_smc_signals','list_drawings','delete_drawing','create_price_alert'].includes(step.name))await animate(step)}
  });
  try{
   const out=await runAgent(config(),{history,tools:p.tools?AGENT_TOOLS:[],dispatch:p.tools?dispatch:null,fetchFn,signal:ui.abort.signal,proxy:!!entry()?.proxy&&ui.proxyAvailable,
    onText:(t,round)=>{const b=bubbles[round]||(bubbles[round]={el:addMsg('assistant',''),text:''});b.text+=t;b.el.innerHTML=renderMarkdown(b.text);$('aiMessages').scrollTop=$('aiMessages').scrollHeight}});
   finalText=out.text||'';if(!Object.keys(bubbles).length&&finalText)addMsg('assistant',renderMarkdown(finalText));
   if(!finalText&&!Object.keys(bubbles).length)addMsg('assistant','<i>(Tidak ada jawaban teks.)</i>');
   ui.chat.push({role:'user',content:text},{role:'assistant',content:finalText||'(aksi chart dijalankan)'});
  }catch(e){const msg=e instanceof AIError?e.message:redactSecrets(e?.message||'Error');addMsg(e?.aborted?'note':'error',esc(e?.aborted?'Agent dihentikan.':msg));if(!e?.aborted&&e?.status===401)$('aiKeyBtn').classList.add('attn')}
  finally{ui.pendingConfirm?.(false);ui.busy=false;ui.abort=null;cursor.park();render()}
 }
 function stop(){ui.abort?.abort();ui.pendingConfirm?.(false)}

 // ---- pine -------------------------------------------------------------------------------
 function renderPineCheck(code,target){
  const r=checkPine(code,getCandles());
  target.innerHTML=(r.ok?'<div class="ai-pine-ok">✓ Bisa dijalankan parser Tradingwise · '+r.plots+' plot</div>':'<div class="ai-pine-bad">✕ Parser Tradingwise: '+esc(r.error)+'</div>')+
   (r.issues.length?'<div class="ai-pine-issues"><b>Fitur di luar subset parser:</b><ul>'+r.issues.map(i=>'<li>'+esc(i)+'</li>').join('')+'</ul></div>':'');
  return r;
 }
 function showPineResult(text){
  const out=$('aiPineOut');const code=extractPineCode(text);ui.pineCode=code;
  out.innerHTML='<div class="ai-msg ai-assistant">'+renderMarkdown(text)+'</div>'+(code?'<div class="ai-pine-actions"><button type="button" class="mini-btn" id="aiPineInsert">Sisipkan ke Script Editor</button><button type="button" class="primary-tiny" id="aiPineRun">Sisipkan &amp; jalankan</button></div><div id="aiPineCheck"></div>':'');
  if(code){renderPineCheck(code,$('aiPineCheck'));$('aiPineInsert').onclick=()=>{setPineCode(code);showPinePanel();toast('Kode disisipkan ke Script Editor','success')};$('aiPineRun').onclick=()=>{setPineCode(code);showPinePanel();runPine()}}
 }
 async function pineAI(kind){
  if(ui.busy)return;if(!ready()){openKeyManager();return}
  const note=$('aiPineInput').value.trim(),code=getPineCode();
  if(kind==='write'&&!note){toast('Tulis dulu indikator yang kamu mau','error');return}
  const err=kind==='fix'?checkPine(code,getCandles()).error:'';
  const prompt=PINE_ACTIONS[kind].prompt(note,code,err);
  ui.busy=true;ui.abort=new AbortController();render();$('aiPineOut').innerHTML='<div class="ai-msg ai-note">Menghubungi '+esc(preset().name)+'…</div>';let text='';
  try{const out=await chatOnce(config(),{messages:[{role:'system',content:PINE_SYSTEM_PROMPT},{role:'user',content:prompt}],fetchFn,signal:ui.abort.signal,proxy:!!entry()?.proxy&&ui.proxyAvailable,maxTokens:1600,onText:t=>{text+=t;$('aiPineOut').innerHTML='<div class="ai-msg ai-assistant">'+renderMarkdown(text)+'</div>'}});showPineResult(out.text||text)}
  catch(e){$('aiPineOut').innerHTML='<div class="ai-msg ai-'+(e?.aborted?'note':'error')+'">'+esc(e?.aborted?'Dihentikan.':(e instanceof AIError?e.message:redactSecrets(e?.message)))+'</div>'}
  finally{ui.busy=false;ui.abort=null;render()}
 }

 // ---- key manager ------------------------------------------------------------------------
 function openKeyManager(providerId=ui.provider){
  const opts=AI_PRESETS.map(p=>'<option value="'+p.id+'"'+(p.id===providerId?' selected':'')+'>'+esc(p.name)+'</option>').join('');
  openModal('API key AI (punya kamu sendiri)',`<div class="ai-keymgr" id="aiKeyMgr">
<div class="modal-row"><label for="akProvider">Provider</label><select id="akProvider">${opts}</select></div>
<div class="ak-note" id="akLocalNote"></div>
<div class="modal-row ak-keyrow" id="akKeyRow"><label for="akKey">API key</label><div class="ak-keywrap"><input id="akKey" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Tempel API key"><button type="button" class="iconbtn" id="akShow" aria-label="Tampilkan key" aria-pressed="false" title="Tampilkan / sembunyikan"><svg aria-hidden="true"><use href="#i-eye"/></svg></button></div></div>
<div class="ak-get" id="akGet"></div>
<details class="ak-adv" id="akAdv"><summary>Base URL &amp; model (opsional)</summary>
<div class="modal-row"><label for="akBase">Base URL</label><input id="akBase" type="url" spellcheck="false" autocomplete="off"></div>
<div class="modal-row"><label for="akModel">Model</label><div class="ak-keywrap"><input id="akModel" list="akModels" spellcheck="false" autocomplete="off"><button type="button" class="mini-btn" id="akLoad">Muat model</button></div><datalist id="akModels"></datalist></div></details>
<label class="ak-check"><input type="checkbox" id="akSession"> Jangan simpan, hanya sesi ini (hilang saat tab ditutup)</label>
<label class="ak-check" id="akProxyRow"><input type="checkbox" id="akProxy"> Lewat server Tradingwise (kalau browser diblokir CORS)</label>
<p class="modal-warning">Key disimpan hanya di browser ini (${'localStorage'}/sessionStorage) dan dikirim langsung ke provider yang kamu pilih. Tidak pernah disimpan di server Tradingwise. Ekstensi browser di perangkat ini bisa membaca key, jadi pakai key khusus dengan batas biaya.</p>
<div class="ak-status" id="akStatus" role="status" aria-live="polite"></div>
<div class="ak-saved" id="akSaved"></div>
<div class="modal-actions"><button type="button" class="mini-btn danger" id="akDelete">Hapus key</button><div class="grow"></div><button type="button" class="mini-btn" id="akTest">Tes koneksi</button><button type="button" class="primary-tiny" id="akSave">Simpan</button></div></div>`,()=>{
   const sync=()=>{
    const id=$('akProvider').value,p=aiPreset(id),e=store.get(id);
    $('akKey').value='';$('akKey').placeholder=e?.key?maskKey(e.key)+'  (tersimpan, kosongkan untuk tetap pakai)':(needsKey(p)?'Tempel API key':'Opsional');
    $('akKeyRow').classList.toggle('hidden',!needsKey(p));
    $('akLocalNote').textContent=p.local?'Server lokal di komputermu, tanpa key. Ollama: jalankan dengan OLLAMA_ORIGINS mengizinkan alamat Tradingwise. LM Studio: aktifkan "Enable CORS" di Developer > Server. Hanya bisa dari halaman http/localhost (browser memblokir http dari halaman https).':p.custom?'Endpoint apa pun yang kompatibel dengan OpenAI Chat Completions. Isi base URL (mis. https://host/v1).':'';
    $('akGet').innerHTML=p.keyUrl?'Belum punya key? <a href="'+esc(p.keyUrl)+'" target="_blank" rel="noopener noreferrer">Buat key di '+esc(p.name)+'</a>':'';
    $('akBase').value=e?.baseUrl||'';$('akBase').placeholder=p.baseUrl||'https://host/v1';$('akModel').value=e?.model||'';$('akModel').placeholder=p.defaults[0]||'nama model';
    $('akModels').innerHTML=[...new Set([...(ui.models[id]||[]),...p.defaults])].map(m=>'<option value="'+esc(m)+'">').join('');
    if(p.custom)$('akAdv').open=true;
    $('akSession').checked=e?.persist==='session';$('akProxy').checked=!!e?.proxy;
    const proxyOk=ui.proxyAvailable&&!p.local&&!p.custom;$('akProxy').disabled=!proxyOk;$('akProxyRow').classList.toggle('disabled',!proxyOk);$('akProxyRow').title=proxyOk?'':'Tidak tersedia di build statis atau untuk provider lokal/custom';
    $('akDelete').disabled=!e;$('akStatus').textContent='';$('akStatus').className='ak-status';
    $('akSaved').innerHTML=store.list().length?'<b>Tersimpan:</b> '+store.list().map(x=>'<button type="button" class="ak-chip'+(x.provider===id?' on':'')+'" data-ak-pick="'+x.provider+'">'+esc(aiPreset(x.provider).name)+(x.hasKey?' · '+esc(x.masked):'')+(x.persist==='session'?' · sesi':'')+'</button>').join(''):'';
   };
   const draft=()=>{const id=$('akProvider').value,e=store.get(id)||{};return {provider:id,key:$('akKey').value.trim()||e.key||'',baseUrl:$('akBase').value.trim(),model:$('akModel').value.trim(),proxy:$('akProxy').checked&&!$('akProxy').disabled}};
   const status=(t,kind='')=>{const el=$('akStatus');if(!el)return;el.textContent=t;el.className='ak-status '+kind};
   $('akProvider').onchange=sync;
   $('akShow').onclick=()=>{const f=$('akKey'),on=f.type==='password';f.type=on?'text':'password';$('akShow').setAttribute('aria-pressed',String(on))};
   $('akSaved').onclick=e=>{const b=e.target.closest('[data-ak-pick]');if(b){$('akProvider').value=b.dataset.akPick;sync()}};
   $('akLoad').onclick=async()=>{const d=draft();status('Memuat daftar model…');try{const r=await fetchModels(d,{fetchFn,proxy:d.proxy});ui.models[d.provider]=r.models;if($('akModels'))$('akModels').innerHTML=r.models.map(m=>'<option value="'+esc(m)+'">').join('');status(r.live?r.models.length+' model dimuat dari provider.':'Provider tidak punya daftar model; pakai daftar bawaan.',r.live?'ok':'')}catch(e){status(e.message,'err')}};
   $('akTest').onclick=async()=>{const d=draft(),p=aiPreset(d.provider);if(needsKey(p)&&!d.key&&!p.custom)return status('Masukkan API key dulu.','err');status('Menguji koneksi…');
    try{if(p.models){const r=await fetchModels(d,{fetchFn,proxy:d.proxy});ui.models[d.provider]=r.models;if($('akModels'))$('akModels').innerHTML=r.models.map(m=>'<option value="'+esc(m)+'">').join('');status('✓ Terhubung ke '+p.name+(r.live?' · '+r.models.length+' model tersedia':''),'ok')}
     else{const out=await chatOnce({...d,model:d.model||p.defaults[0]},{messages:[{role:'user',content:'Balas: OK'}],stream:false,fetchFn,proxy:d.proxy,maxTokens:16});status('✓ Terhubung ke '+p.name+(out.text?' · balasan: '+out.text.slice(0,40):''),'ok')}}
    catch(e){status(e instanceof AIError?e.message:redactSecrets(e.message),'err')}};
   $('akSave').onclick=()=>{const d=draft(),p=aiPreset(d.provider);if(needsKey(p)&&!d.key&&!p.custom)return status('Masukkan API key dulu.','err');if(p.custom&&!d.baseUrl)return status('Isi base URL untuk provider custom.','err');
    const session=$('akSession').checked;try{store.set(d.provider,{key:d.key,baseUrl:d.baseUrl,model:d.model,proxy:d.proxy},{persist:session?'session':'local'})}catch(e){return status(e.message,'err')}ui.provider=d.provider;store.saveSettings({provider:d.provider});$('aiKeyBtn').classList.remove('attn');closeModal();render();toast(session?'Key dipakai untuk sesi ini saja':'Key disimpan di browser ini','success')};
   $('akDelete').onclick=()=>{const id=$('akProvider').value;store.remove(id);sync();render();status('Key '+aiPreset(id).name+' dihapus dari browser ini.','ok')};
   sync();setTimeout(()=>$('akKey').focus(),30);
  });
 }

 // ---- events -----------------------------------------------------------------------------
 $('aiKeyBtn').onclick=()=>openKeyManager();$('aiNoKeyBtn').onclick=()=>openKeyManager();$('aiProviderBtn').onclick=()=>openKeyManager();$('aiPineKeyBtn').onclick=()=>openKeyManager();
 document.querySelectorAll('[data-ai-tab]').forEach(b=>b.onclick=()=>{ui.tab=b.dataset.aiTab;render()});
 $('aiSend').onclick=()=>send($('aiInput').value);$('aiStop').onclick=stop;
 $('aiInput').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send($('aiInput').value)}});
 $('aiSuggest').onclick=e=>{const b=e.target.closest('[data-ai-suggest]');if(b)send(b.dataset.aiSuggest)};
 $('aiClear').onclick=()=>{if(ui.busy)return;ui.chat=[];stepEls.clear();$('aiMessages').innerHTML='';toast('Percakapan dibersihkan')};
 $('aiModelSelect').onchange=e=>{const cur=entry();if(!cur)return;store.set(ui.provider,{...cur,model:e.target.value},{persist:cur.persist})};
 document.querySelectorAll('[data-pine-ai]').forEach(b=>b.onclick=()=>pineAI(b.dataset.pineAi));
 $('aiPineCheckBtn').onclick=()=>{const code=getPineCode();$('aiPineOut').innerHTML='<div class="ai-msg ai-note">Cek kode di Script Editor (tanpa AI):</div><div id="aiPineCheck"></div>';renderPineCheck(code,$('aiPineCheck'))};
 $('aiPineRunBtn').onclick=()=>{showPinePanel();runPine()};
 render();
 return {render,openKeyManager,send,stop,store,_ui:ui,showPineResult};
}
