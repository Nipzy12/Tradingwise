// AI Copilot transport + agent loop. Browser-direct by default; optional pass-through via the
// Tradingwise Node server (/api/ai/proxy) for providers/networks that block browser CORS.
// The key is only ever placed in the request header for the provider (or the proxy hop on the same origin).
import {buildChatRequest,buildModelsRequest,parseModels,parseChatResponse,createSSEParser,createStreamAccumulator,describeAIError,aiPreset} from './ai-providers.js';

export const PROXY_PATH='/api/ai/proxy';
export class AIError extends Error{constructor(message,{status=0,network=false,aborted=false}={}){super(message);this.status=status;this.network=network;this.aborted=aborted}}

export function routeRequest(req,{proxy=false}={}){
 if(!proxy)return {url:req.url,init:{method:req.method,headers:req.headers,body:req.body?JSON.stringify(req.body):undefined}};
 return {url:PROXY_PATH,init:{method:req.method,headers:{...req.headers,'x-ai-target':req.url,'x-tw-ai':'1'},body:req.body?JSON.stringify(req.body):undefined}};
}
export async function sendAI(req,{fetchFn=globalThis.fetch,signal,proxy=false,provider=''}={}){
 const {url,init}=routeRequest(req,{proxy});let res;
 try{res=await fetchFn(url,{...init,signal,credentials:'omit',referrerPolicy:'no-referrer'})}
 catch(e){if(e?.name==='AbortError')throw new AIError('Dihentikan',{aborted:true});throw new AIError(describeAIError({network:true,provider}),{network:true})}
 if(!res.ok){let body='';try{body=await res.text()}catch{}throw new AIError(describeAIError({status:res.status,body,provider}),{status:res.status})}
 return res;
}
export async function fetchModels(cfg,{fetchFn=globalThis.fetch,signal,proxy=false}={}){
 const preset=aiPreset(cfg.provider);const req=buildModelsRequest(cfg);if(!req)return {models:[...(preset?.defaults||[])],live:false};
 const res=await sendAI(req,{fetchFn,signal,proxy,provider:cfg.provider});const models=parseModels(await res.json());
 return {models:models.length?models:[...(preset?.defaults||[])],live:models.length>0};
}
async function readResponse(res,adapter,onText){
 const type=res.headers?.get?.('content-type')||'';
 if(!/event-stream/i.test(type)||!res.body?.getReader){const json=await res.json();const out=parseChatResponse(adapter,json);if(out.text)onText?.(out.text);return out}
 const reader=res.body.getReader(),dec=new TextDecoder(),sse=createSSEParser(),acc=createStreamAccumulator(adapter);
 for(;;){const {value,done}=await reader.read();if(done)break;for(const ev of sse.push(dec.decode(value,{stream:true})))acc.event(ev,onText)}
 for(const ev of sse.flush())acc.event(ev,onText);
 return acc.result();
}
// One model round-trip.
export async function chatOnce(cfg,{messages,tools=[],stream=true,fetchFn,signal,proxy=false,onText,maxTokens}={}){
 const req=buildChatRequest(cfg,{messages,tools,stream,maxTokens});
 const res=await sendAI(req,{fetchFn,signal,proxy,provider:cfg.provider});
 try{return await readResponse(res,req.adapter,onText)}catch(e){if(e?.name==='AbortError')throw new AIError('Dihentikan',{aborted:true});if(e instanceof AIError)throw e;throw new AIError(describeAIError({body:{error:{message:e.message}},provider:cfg.provider}))}
}
// Agent loop: model -> tool calls -> dispatcher -> tool results -> model, until it answers in text.
export async function runAgent(cfg,{history,tools=[],dispatch,fetchFn,signal,proxy=false,stream=true,onText,onRound,maxRounds=6}={}){
 const messages=[...history];
 for(let round=0;round<maxRounds;round++){
  if(signal?.aborted)throw new AIError('Dihentikan',{aborted:true});
  onRound?.(round);
  const out=await chatOnce(cfg,{messages,tools,stream,fetchFn,signal,proxy,onText:t=>onText?.(t,round)});
  const calls=(out.toolCalls||[]).filter(c=>c.name);
  messages.push(calls.length?{role:'assistant',content:out.text||'',tool_calls:calls.map(c=>({id:c.id,type:'function',function:{name:c.name,arguments:JSON.stringify(c.args||{})}}))}:{role:'assistant',content:out.text||''});
  if(!calls.length||!dispatch)return {messages,text:out.text||'',rounds:round+1};
  for(const c of calls){
   if(signal?.aborted)throw new AIError('Dihentikan',{aborted:true});
   const r=await dispatch(c);messages.push({role:'tool',tool_call_id:c.id,name:c.name,content:JSON.stringify(r).slice(0,12000)});
  }
 }
 return {messages,text:'(Agent berhenti: batas langkah tercapai.)',rounds:maxRounds,limited:true};
}
