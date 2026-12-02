// Optional pass-through for the AI Copilot (bring-your-own-key).
// - Forwards ONLY to the fixed list of preset AI provider hosts + known endpoint paths (no open proxy / SSRF).
// - The user's key arrives in the request header and is forwarded to that provider only.
// - Never stores, caches or logs keys, request bodies or responses. No query strings, redirects not followed.
// - Same-origin only: requires the custom `x-tw-ai: 1` header (forces a CORS preflight that this server never approves).
// Disable with AI_PROXY=off. The static/Vercel build has no server, so it always calls providers browser-direct.
import {AI_PRESETS} from '../src/ai-providers.js';

export const AI_PROXY_PATH='/api/ai/proxy';
export const AI_PROXY_ROUTES=Object.freeze(AI_PRESETS.filter(p=>!p.local&&!p.custom).map(p=>{const u=new URL(p.baseUrl);return Object.freeze({provider:p.id,host:u.host,prefix:u.pathname.replace(/\/+$/,'')})}));
const ENDPOINTS=['/chat/completions','/messages','/models'];
const FORWARD_HEADERS=['authorization','x-api-key','anthropic-version','content-type','accept','x-title'];
const MAX_BODY=2_000_000;

export function checkProxyTarget(raw){
 let u;try{u=new URL(String(raw||''))}catch{return {ok:false,error:'Invalid target'}}
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash)return {ok:false,error:'Target not allowed'};
 const route=AI_PROXY_ROUTES.find(r=>r.host===u.host&&ENDPOINTS.some(e=>u.pathname===r.prefix+e));
 if(!route)return {ok:false,error:'Target not allowed'};
 return {ok:true,url:u.href,provider:route.provider};
}
export function forwardHeaders(h={}){const out={};for(const k of FORWARD_HEADERS){const v=h[k];if(typeof v==='string'&&v.length<=1024&&!/[\r\n]/.test(v))out[k]=v}return out}

export function createAIProxy({fetchFn=fetch,enabled=process.env.AI_PROXY!=='off',timeoutMs=120000}={}){
 return async function handle(req,res){
  const fail=(status,error)=>{if(!res.headersSent)res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify({error}))};
  if(!enabled)return fail(404,'AI proxy disabled');
  if(!['GET','POST'].includes(req.method))return fail(405,'Method not allowed');
  if(req.headers['x-tw-ai']!=='1'||req.headers['sec-fetch-site']==='cross-site')return fail(403,'Same-origin requests only');
  const target=checkProxyTarget(req.headers['x-ai-target']);if(!target.ok)return fail(400,target.error);
  let body;
  if(req.method==='POST'){const chunks=[];let size=0;for await(const c of req){size+=c.length;if(size>MAX_BODY)return fail(413,'Request body too large');chunks.push(c)}body=Buffer.concat(chunks)}
  const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),timeoutMs);const onClose=()=>{if(!res.writableEnded)ctrl.abort()};res.on('close',onClose);
  try{
   const up=await fetchFn(target.url,{method:req.method,headers:forwardHeaders(req.headers),body,redirect:'manual',signal:ctrl.signal});
   if(up.status>=300&&up.status<400)return fail(502,'Upstream redirect refused');
   res.writeHead(up.status,{'content-type':up.headers.get('content-type')||'application/json','cache-control':'no-store','x-content-type-options':'nosniff','x-accel-buffering':'no'});
   if(up.body&&typeof up.body[Symbol.asyncIterator]==='function'){for await(const chunk of up.body)res.write(chunk)}
   else if(up.body?.getReader){const r=up.body.getReader();for(;;){const {value,done}=await r.read();if(done)break;res.write(value)}}
   else res.write(Buffer.from(await up.arrayBuffer()));
   res.end();
  }catch(e){if(!res.headersSent)fail(e?.name==='AbortError'?504:502,e?.name==='AbortError'?'Upstream timeout':'Upstream unreachable');else res.end()}
  finally{clearTimeout(timer);res.off?.('close',onClose)}
 };
}
