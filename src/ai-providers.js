// AI Copilot provider presets + request/response adapters (bring-your-own-key).
// Pure ESM, no DOM, no network: app code passes the result of buildChatRequest() to fetch().
// Base URLs / auth headers checked against provider docs and a CORS preflight probe on 2026-12-02
// (see THIRD_PARTY_NOTICES / tradingwise-ui-notes "Update 3"). Default model lists are only a fallback:
// the UI loads the live list from each provider's models endpoint with the user's own key.

export const AI_PRESETS=Object.freeze([
 {id:'openai',name:'OpenAI',adapter:'openai',baseUrl:'https://api.openai.com/v1',auth:'bearer',models:'/models',tools:true,keyUrl:'https://platform.openai.com/api-keys',defaults:['gpt-4.1-mini','gpt-4.1','gpt-4o-mini']},
 {id:'anthropic',name:'Anthropic (Claude)',adapter:'anthropic',baseUrl:'https://api.anthropic.com/v1',auth:'x-api-key',models:'/models',tools:true,keyUrl:'https://console.anthropic.com/settings/keys',defaults:['claude-sonnet-4-5','claude-haiku-4-5']},
 {id:'gemini',name:'Google Gemini',adapter:'openai',baseUrl:'https://generativelanguage.googleapis.com/v1beta/openai',auth:'bearer',models:'/models',tools:true,keyUrl:'https://aistudio.google.com/apikey',defaults:['gemini-3.8-flash','gemini-3.1-pro-preview']},
 {id:'openrouter',name:'OpenRouter',adapter:'openai',baseUrl:'https://openrouter.ai/api/v1',auth:'bearer',models:'/models',tools:true,keyUrl:'https://openrouter.ai/keys',defaults:['openrouter/auto'],extraHeaders:{'X-Title':'Tradingwise'}},
 {id:'groq',name:'Groq',adapter:'openai',baseUrl:'https://api.groq.com/openai/v1',auth:'bearer',models:'/models',tools:true,keyUrl:'https://console.groq.com/keys',defaults:['llama-3.3-70b-versatile','openai/gpt-oss-120b']},
 {id:'mistral',name:'Mistral AI',adapter:'openai',baseUrl:'https://api.mistral.ai/v1',auth:'bearer',models:'/models',tools:true,keyUrl:'https://console.mistral.ai/api-keys',defaults:['mistral-large-latest','mistral-small-latest']},
 {id:'deepseek',name:'DeepSeek',adapter:'openai',baseUrl:'https://api.deepseek.com',auth:'bearer',models:'/models',tools:true,keyUrl:'https://platform.deepseek.com/api_keys',defaults:['deepseek-chat','deepseek-reasoner']},
 {id:'xai',name:'xAI (Grok)',adapter:'openai',baseUrl:'https://api.x.ai/v1',auth:'bearer',models:'/models',tools:true,keyUrl:'https://console.x.ai',defaults:['grok-4','grok-3-mini']},
 {id:'together',name:'Together AI',adapter:'openai',baseUrl:'https://api.together.xyz/v1',auth:'bearer',models:'/models',tools:true,keyUrl:'https://api.together.ai/settings/api-keys',defaults:['meta-llama/Llama-3.3-70B-Instruct-Turbo']},
 {id:'fireworks',name:'Fireworks AI',adapter:'openai',baseUrl:'https://api.fireworks.ai/inference/v1',auth:'bearer',models:'/models',tools:true,keyUrl:'https://fireworks.ai/account/api-keys',defaults:['accounts/fireworks/models/llama-v3p3-70b-instruct']},
 {id:'cerebras',name:'Cerebras',adapter:'openai',baseUrl:'https://api.cerebras.ai/v1',auth:'bearer',models:'/models',tools:true,keyUrl:'https://cloud.cerebras.ai',defaults:['gpt-oss-120b']},
 {id:'perplexity',name:'Perplexity (Sonar)',adapter:'openai',baseUrl:'https://api.perplexity.ai',auth:'bearer',models:null,tools:false,keyUrl:'https://www.perplexity.ai/settings/api',defaults:['sonar','sonar-pro','sonar-reasoning-pro']},
 {id:'huggingface',name:'Hugging Face (router)',adapter:'openai',baseUrl:'https://router.huggingface.co/v1',auth:'bearer',models:'/models',tools:true,keyUrl:'https://huggingface.co/settings/tokens',defaults:['openai/gpt-oss-120b']},
 {id:'ollama',name:'Ollama (lokal)',adapter:'openai',baseUrl:'http://localhost:11434/v1',auth:'none',local:true,models:'/models',tools:true,keyUrl:'',defaults:['llama3.1','qwen2.5']},
 {id:'lmstudio',name:'LM Studio (lokal)',adapter:'openai',baseUrl:'http://localhost:1234/v1',auth:'none',local:true,models:'/models',tools:true,keyUrl:'',defaults:[]},
 {id:'custom',name:'Custom (OpenAI-compatible)',adapter:'openai',baseUrl:'',auth:'bearer',custom:true,models:'/models',tools:true,keyUrl:'',defaults:[]}
].map(p=>Object.freeze({...p,defaults:Object.freeze([...p.defaults])})));

export const AI_PRESET_IDS=Object.freeze(AI_PRESETS.map(p=>p.id));
export function aiPreset(id){return AI_PRESETS.find(p=>p.id===id)||null}
// Hosts the optional Tradingwise server pass-through may reach. Local and custom providers are never proxied.
export const PROXY_HOSTS=Object.freeze(AI_PRESETS.filter(p=>!p.local&&!p.custom).map(p=>new URL(p.baseUrl).host));

export function needsKey(preset){return !!preset&&preset.auth!=='none'}
export function trimBase(url){return String(url||'').trim().replace(/\/+$/,'')}
export function resolveConfig(cfg={}){
 const preset=aiPreset(cfg.provider);if(!preset)throw Error('Provider AI tidak dikenal');
 const baseUrl=trimBase(cfg.baseUrl)||preset.baseUrl;
 if(!baseUrl)throw Error('Isi base URL untuk provider custom');
 let u;try{u=new URL(baseUrl)}catch{throw Error('Base URL tidak valid')}
 if(!['https:','http:'].includes(u.protocol))throw Error('Base URL harus http(s)');
 if(u.protocol==='http:'&&!['localhost','127.0.0.1','[::1]'].includes(u.hostname))throw Error('Base URL http hanya boleh untuk server lokal (localhost)');
 const model=String(cfg.model||'').trim()||preset.defaults[0]||'';
 if(!model)throw Error('Pilih atau ketik nama model');
 const key=String(cfg.key||'').trim();
 if(needsKey(preset)&&!key&&!preset.custom)throw Error('Masukkan API key kamu');
 return {preset,baseUrl,model,key};
}

export function authHeaders(preset,key){
 const h={};
 if(preset.adapter==='anthropic'){if(key)h['x-api-key']=key;h['anthropic-version']='2023-06-01';h['anthropic-dangerous-direct-browser-access']='true';return h}
 if(key&&preset.auth!=='none')h.authorization='Bearer '+key;
 return h;
}

// ---- message conversion -------------------------------------------------------------------
// Internal history uses OpenAI chat shape: {role, content, tool_calls?, tool_call_id?, name?}.
export function toAnthropic(messages){
 const system=messages.filter(m=>m.role==='system').map(m=>m.content).join('\n\n');const out=[];
 const push=(role,blocks)=>{const last=out.at(-1);if(last&&last.role===role)last.content.push(...blocks);else out.push({role,content:[...blocks]})};
 for(const m of messages){
  if(m.role==='system')continue;
  if(m.role==='tool'){push('user',[{type:'tool_result',tool_use_id:m.tool_call_id,content:String(m.content??'')}]);continue}
  if(m.role==='assistant'){const blocks=[];if(m.content)blocks.push({type:'text',text:String(m.content)});for(const c of m.tool_calls||[])blocks.push({type:'tool_use',id:c.id,name:c.function.name,input:safeJSON(c.function.arguments)});if(blocks.length)push('assistant',blocks);continue}
  push('user',[{type:'text',text:String(m.content??'')}]);
 }
 return {system,messages:out};
}
export function toAnthropicTools(tools=[]){return tools.map(t=>({name:t.function.name,description:t.function.description,input_schema:t.function.parameters}))}
export function safeJSON(s){if(s&&typeof s==='object')return s;try{const v=JSON.parse(s||'{}');return v&&typeof v==='object'?v:{}}catch{return {}}}

// ---- request shaping ----------------------------------------------------------------------
export function buildChatRequest(cfg,{messages,tools=[],stream=true,maxTokens=1200,temperature=0.3}={}){
 const {preset,baseUrl,model,key}=resolveConfig(cfg);const useTools=preset.tools&&tools.length>0;
 const headers={'content-type':'application/json',accept:stream?'text/event-stream':'application/json',...(preset.extraHeaders||{}),...authHeaders(preset,key)};
 if(preset.adapter==='anthropic'){
  const conv=toAnthropic(messages);const body={model,max_tokens:maxTokens,temperature,messages:conv.messages,stream};
  if(conv.system)body.system=conv.system;if(useTools)body.tools=toAnthropicTools(tools);
  return {url:baseUrl+'/messages',method:'POST',headers,body,adapter:'anthropic'};
 }
 const body={model,messages,stream,temperature,max_tokens:Math.max(16,maxTokens)};
 if(useTools){body.tools=tools;body.tool_choice='auto'}
 return {url:baseUrl+'/chat/completions',method:'POST',headers,body,adapter:'openai'};
}
export function buildModelsRequest(cfg){
 const preset=aiPreset(cfg.provider);if(!preset)throw Error('Provider AI tidak dikenal');if(!preset.models)return null;
 const baseUrl=trimBase(cfg.baseUrl)||preset.baseUrl;if(!baseUrl)throw Error('Isi base URL untuk provider custom');
 return {url:baseUrl+preset.models,method:'GET',headers:{accept:'application/json',...(preset.extraHeaders||{}),...authHeaders(preset,String(cfg.key||'').trim())}};
}
export function parseModels(json){
 const list=Array.isArray(json)?json:Array.isArray(json?.data)?json.data:Array.isArray(json?.models)?json.models:[];
 const ids=list.map(m=>typeof m==='string'?m:(m?.id||m?.name||'')).map(id=>String(id).replace(/^models\//,'')).filter(id=>/^[\w.:/@+-]{1,160}$/.test(id));
 return [...new Set(ids)].sort((a,b)=>a.localeCompare(b));
}

// ---- response parsing (non-stream) -------------------------------------------------------
export function parseChatResponse(adapter,json){
 if(adapter==='anthropic'){
  const text=(json?.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('');
  const toolCalls=(json?.content||[]).filter(b=>b.type==='tool_use').map(b=>({id:b.id,name:b.name,args:b.input||{}}));
  return {text,toolCalls,stop:json?.stop_reason||''};
 }
 const msg=json?.choices?.[0]?.message||{};
 const toolCalls=(msg.tool_calls||[]).map(c=>({id:c.id,name:c.function?.name,args:safeJSON(c.function?.arguments)}));
 return {text:typeof msg.content==='string'?msg.content:'',toolCalls,stop:json?.choices?.[0]?.finish_reason||''};
}

// ---- streaming (SSE) ----------------------------------------------------------------------
// Feed decoded text chunks; returns parsed events. Works for OpenAI-style "data:" lines and Anthropic named events.
export function createSSEParser(){
 let buf='';
 return {push(chunk){buf+=chunk;const events=[];let i;while((i=buf.search(/\r?\n\r?\n/))>=0){const raw=buf.slice(0,i);buf=buf.slice(i).replace(/^\r?\n\r?\n/,'');const data=raw.split(/\r?\n/).filter(l=>l.startsWith('data:')).map(l=>l.slice(5).replace(/^ /,'')).join('\n');if(data)events.push(data)}return events},
  flush(){const rest=buf.trim();buf='';if(!rest)return [];const data=rest.split(/\r?\n/).filter(l=>l.startsWith('data:')).map(l=>l.slice(5).replace(/^ /,'')).join('\n');return data?[data]:[]}};
}
// Accumulates streamed deltas into the same {text, toolCalls} shape as parseChatResponse.
export function createStreamAccumulator(adapter){
 const st={text:'',calls:[],stop:'',done:false};const byIndex=new Map();
 function event(data,onText){
  if(data==='[DONE]'){st.done=true;return}
  let j;try{j=JSON.parse(data)}catch{return}
  if(j?.error)throw Object.assign(Error(j.error.message||'Provider error'),{providerError:j.error});
  if(adapter==='anthropic'){
   if(j.type==='content_block_start'&&j.content_block?.type==='tool_use'){byIndex.set(j.index,{id:j.content_block.id,name:j.content_block.name,json:''})}
   else if(j.type==='content_block_delta'){if(j.delta?.type==='text_delta'){st.text+=j.delta.text;onText?.(j.delta.text)}else if(j.delta?.type==='input_json_delta'){const c=byIndex.get(j.index);if(c)c.json+=j.delta.partial_json||''}}
   else if(j.type==='message_delta'){st.stop=j.delta?.stop_reason||st.stop}
   else if(j.type==='message_stop')st.done=true;
   return;
  }
  const ch=j.choices?.[0];if(!ch)return;const d=ch.delta||{};
  if(typeof d.content==='string'&&d.content){st.text+=d.content;onText?.(d.content)}
  for(const tc of d.tool_calls||[]){const k=tc.index??0;const c=byIndex.get(k)||{id:'',name:'',json:''};if(tc.id)c.id=tc.id;if(tc.function?.name)c.name+=tc.function.name;if(tc.function?.arguments)c.json+=tc.function.arguments;byIndex.set(k,c)}
  if(ch.finish_reason)st.stop=ch.finish_reason;
 }
 return {event,result(){return {text:st.text,toolCalls:[...byIndex.entries()].sort((a,b)=>a[0]-b[0]).map(([k,c])=>({id:c.id||('call_'+k),name:c.name,args:safeJSON(c.json)})),stop:st.stop}}};
}

// ---- errors -------------------------------------------------------------------------------
export function describeAIError({status=0,body='',network=false,provider=''}={}){
 const p=aiPreset(provider);const name=p?.name||'Provider';let msg='';
 try{const j=typeof body==='string'?JSON.parse(body):body;msg=j?.error?.message||j?.message||j?.error||'';if(typeof msg!=='string')msg=''}catch{msg=typeof body==='string'?body:''}
 msg=redactSecrets(String(msg)).slice(0,240);
 if(network)return p?.local?`Tidak bisa terhubung ke ${name}. Pastikan server lokal jalan dan mengizinkan akses browser (Ollama: set OLLAMA_ORIGINS; LM Studio: aktifkan CORS).`:`Tidak bisa terhubung ke ${name} dari browser (jaringan atau CORS diblokir). Coba aktifkan "Lewat server Tradingwise" di pengaturan key.`;
 if(/CORS requests are not allowed/i.test(msg))return `${name} memblokir akses langsung dari browser untuk organisasi ini. Aktifkan "Lewat server Tradingwise".`;
 if(status===401||status===403)return `API key ditolak oleh ${name} (${status}). Periksa key dan provider yang dipilih.${msg?' — '+msg:''}`;
 if(status===402)return `Saldo/kredit ${name} habis (402).${msg?' — '+msg:''}`;
 if(status===429)return /quota|billing|credit|insufficient/i.test(msg)?`Kuota ${name} habis (429). Cek billing/kuota akunmu.`:`Terlalu banyak permintaan ke ${name} (429, rate limit). Tunggu sebentar lalu coba lagi.`;
 if(status===404)return `Model atau endpoint tidak ditemukan di ${name} (404). Coba "Muat model" dan pilih model lain.${msg?' — '+msg:''}`;
 if(status===400)return `Permintaan ditolak ${name} (400).${msg?' — '+msg:''}`;
 if(status>=500)return `${name} sedang bermasalah (${status}). Coba lagi nanti.`;
 return `${name} error${status?' '+status:''}.${msg?' — '+msg:''}`;
}
// Never echo anything that looks like a key back into the UI / logs.
export function redactSecrets(s){return String(s??'').replace(/\b(sk|pk|rk|gsk|xai|hf|csk|fw|pplx|sk-ant|sk-or)[-_][A-Za-z0-9_\-]{8,}/g,'[key disembunyikan]').replace(/\bAIza[0-9A-Za-z_\-]{20,}/g,'[key disembunyikan]').replace(/Bearer\s+[A-Za-z0-9._\-]{8,}/gi,'Bearer [disembunyikan]')}
export function maskKey(key){const k=String(key||'');if(!k)return '';if(k.length<=8)return '••••';return k.slice(0,3)+'••••'+k.slice(-4)}
