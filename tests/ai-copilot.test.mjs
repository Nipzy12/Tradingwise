import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {readFileSync} from 'node:fs';
import {AI_PRESETS,AI_PRESET_IDS,aiPreset,PROXY_HOSTS,needsKey,resolveConfig,buildChatRequest,buildModelsRequest,parseModels,parseChatResponse,createSSEParser,createStreamAccumulator,describeAIError,redactSecrets,maskKey} from '../src/ai-providers.js';
import {createKeyStore,memoryStorage,AI_KEYS_STORAGE} from '../src/ai-keystore.js';
import {AGENT_TOOLS,AGENT_TOOL_NAMES,CONFIRM_TOOLS,createAgentDispatcher,validateToolArgs,buildChartContext} from '../src/ai-agent.js';
import {extractPineCode,pineSubsetIssues,checkPine,PINE_ACTIONS} from '../src/ai-pine.js';
import {routeRequest,runAgent,fetchModels,chatOnce,AIError,PROXY_PATH} from '../src/ai-client.js';
import {checkProxyTarget,forwardHeaders,createAIProxy,AI_PROXY_ROUTES} from '../server/ai-proxy.mjs';
import {buildServer} from '../server/index.mjs';

const FAKE='sk-test-xxxx-0000-fake';
const candles=Array.from({length:60},(_,i)=>({time:1_700_000_000+i*3600,open:100+i,high:102+i,low:99+i,close:101+i,volume:10+i}));
const msgs=[{role:'system',content:'SYS'},{role:'user',content:'halo'}];
const tool={type:'function',function:{name:'get_chart_state',description:'x',parameters:{type:'object',properties:{}}}};

test('provider preset table: complete, https, unique, sensible fallbacks',()=>{
 assert.deepEqual(AI_PRESET_IDS,['openai','anthropic','gemini','openrouter','groq','mistral','deepseek','xai','together','fireworks','cerebras','perplexity','huggingface','ollama','lmstudio','custom']);
 const expected={openai:'https://api.openai.com/v1',anthropic:'https://api.anthropic.com/v1',gemini:'https://generativelanguage.googleapis.com/v1beta/openai',openrouter:'https://openrouter.ai/api/v1',groq:'https://api.groq.com/openai/v1',mistral:'https://api.mistral.ai/v1',deepseek:'https://api.deepseek.com',xai:'https://api.x.ai/v1',together:'https://api.together.xyz/v1',fireworks:'https://api.fireworks.ai/inference/v1',cerebras:'https://api.cerebras.ai/v1',perplexity:'https://api.perplexity.ai',huggingface:'https://router.huggingface.co/v1'};
 for(const [id,base] of Object.entries(expected)){const p=aiPreset(id);assert.equal(p.baseUrl.replace(/\/+$/,''),base,id);assert.ok(needsKey(p),id+' needs key');assert.ok(p.defaults.length>=1,id+' defaults');assert.match(p.keyUrl,/^https:\/\//,id)}
 assert.equal(aiPreset('anthropic').adapter,'anthropic');
 for(const id of ['ollama','lmstudio']){const p=aiPreset(id);assert.ok(p.local);assert.equal(needsKey(p),false);assert.match(p.baseUrl,/^http:\/\/(localhost|127\.0\.0\.1)/)}
 assert.equal(aiPreset('perplexity').tools,false);assert.equal(aiPreset('perplexity').models,null);
 assert.equal(aiPreset('nope'),null);
 assert.equal(new Set(AI_PRESETS.map(p=>p.id)).size,AI_PRESETS.length);
 assert.ok(PROXY_HOSTS.includes('api.openai.com')&&PROXY_HOSTS.includes('api.anthropic.com'));
 assert.ok(!PROXY_HOSTS.some(h=>/localhost|127\.0\.0\.1/.test(h)));
 assert.throws(()=>resolveConfig({provider:'custom',baseUrl:'http://example.com/v1',model:'x'}),/localhost/);
 assert.equal(resolveConfig({provider:'custom',baseUrl:'http://localhost:9000/v1/',model:'x'}).baseUrl,'http://localhost:9000/v1');
});

test('request shaping per adapter (no network)',()=>{
 for(const id of AI_PRESET_IDS.filter(i=>!['anthropic','custom'].includes(i))){
  const r=buildChatRequest({provider:id,key:FAKE,model:'m-1'},{messages:msgs,tools:[tool]});
  assert.equal(r.adapter,'openai',id);assert.match(r.url,/\/chat\/completions$/,id);assert.equal(r.body.model,'m-1');assert.deepEqual(r.body.messages,msgs);assert.equal(r.body.stream,true);
  if(needsKey(aiPreset(id)))assert.equal(r.headers.authorization,'Bearer '+FAKE,id);else assert.equal(r.headers.authorization,undefined,id);
  if(aiPreset(id).tools){assert.equal(r.body.tools.length,1);assert.equal(r.body.tool_choice,'auto')}else assert.equal(r.body.tools,undefined,id);
  assert.ok(!r.url.includes(FAKE),'key never in URL');
 }
 const a=buildChatRequest({provider:'anthropic',key:FAKE,model:'claude-test'},{messages:[...msgs,{role:'assistant',content:'',tool_calls:[{id:'t1',type:'function',function:{name:'get_chart_state',arguments:'{"bars":10}'}}]},{role:'tool',tool_call_id:'t1',content:'{"ok":true}'}],tools:[tool]});
 assert.equal(a.url,'https://api.anthropic.com/v1/messages');assert.equal(a.headers['x-api-key'],FAKE);assert.equal(a.headers['anthropic-version'],'2023-06-01');assert.equal(a.headers['anthropic-dangerous-direct-browser-access'],'true');assert.equal(a.headers.authorization,undefined);
 assert.equal(a.body.system,'SYS');assert.ok(a.body.max_tokens>0);assert.equal(a.body.tools[0].name,'get_chart_state');assert.ok(a.body.tools[0].input_schema);
 const roles=a.body.messages.map(m=>m.role);assert.deepEqual(roles,['user','assistant','user']);
 assert.equal(a.body.messages[1].content.find(c=>c.type==='tool_use').input.bars,10);assert.equal(a.body.messages[2].content[0].type,'tool_result');
 const g=buildChatRequest({provider:'gemini',key:FAKE,model:''},{messages:msgs});assert.equal(g.body.model,aiPreset('gemini').defaults[0]);
 const c=buildChatRequest({provider:'custom',key:'',baseUrl:'https://llm.example.org/v1',model:'x'},{messages:msgs});assert.equal(c.url,'https://llm.example.org/v1/chat/completions');assert.equal(c.headers.authorization,undefined);
 assert.equal(buildModelsRequest({provider:'perplexity',key:FAKE}),null);
 const m=buildModelsRequest({provider:'anthropic',key:FAKE});assert.equal(m.url,'https://api.anthropic.com/v1/models');assert.equal(m.method,'GET');
});

test('models + response parsing, SSE streams for both adapters',()=>{
 assert.deepEqual(parseModels({data:[{id:'b'},{id:'a'}]}),['a','b']);
 assert.deepEqual(parseModels({models:[{name:'models/gemini-x'}]}),['gemini-x']);
 assert.deepEqual(parseModels([{id:'z'}]),['z']);assert.deepEqual(parseModels(null),[]);
 const o=parseChatResponse('openai',{choices:[{message:{content:'hai',tool_calls:[{id:'c1',function:{name:'set_timeframe',arguments:'{"timeframe":"4h"}'}}]}}]});
 assert.equal(o.text,'hai');assert.deepEqual(o.toolCalls[0],{id:'c1',name:'set_timeframe',args:{timeframe:'4h'}});
 const an=parseChatResponse('anthropic',{content:[{type:'text',text:'ok'},{type:'tool_use',id:'tu',name:'list_drawings',input:{}}]});assert.equal(an.text,'ok');assert.equal(an.toolCalls[0].name,'list_drawings');
 const sse=createSSEParser();const evs=[...sse.push('data: {"choices":[{"delta":{"content":"Ha"}}]}\n\ndata: {"choices":[{"delta":{"content":"lo","tool_calls":[{"index":0,"id":"x","function":{"name":"set_symbol","arguments":"{\\"sym"}}]}}]}\n\n'),...sse.push('data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"bol\\":\\"ETHUSDT\\"}"}}]}}]}\n\ndata: [DONE]\n\n'),...sse.flush()];
 const acc=createStreamAccumulator('openai');let streamed='';for(const e of evs)acc.event(e,t=>streamed+=t);const res=acc.result();
 assert.equal(streamed,'Halo');assert.deepEqual(res.toolCalls,[{id:'x',name:'set_symbol',args:{symbol:'ETHUSDT'}}]);
 const s2=createSSEParser(),acc2=createStreamAccumulator('anthropic');let t2='';
 for(const e of s2.push('event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}\n\nevent: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Oke"}}\n\nevent: content_block_start\ndata: {"type":"content_block_start","index":1,"content_block":{"type":"tool_use","id":"tu1","name":"set_timeframe","input":{}}}\n\nevent: content_block_delta\ndata: {"type":"content_block_delta","index":1,"delta":{"type":"input_json_delta","partial_json":"{\\"timeframe\\":\\"1h\\"}"}}\n\n'))acc2.event(e,t=>t2+=t);
 assert.equal(t2,'Oke');assert.deepEqual(acc2.result().toolCalls,[{id:'tu1',name:'set_timeframe',args:{timeframe:'1h'}}]);
});

test('errors are clear and secrets are redacted',()=>{
 assert.match(describeAIError({status:401,provider:'openai'}),/401/);
 assert.match(describeAIError({status:429,body:'{"error":{"message":"You exceeded your current quota"}}',provider:'openai'}),/Kuota/);
 assert.match(describeAIError({status:429,provider:'groq'}),/429/);
 assert.match(describeAIError({network:true,provider:'groq'}),/CORS/);
 assert.match(describeAIError({network:true,provider:'ollama'}),/lokal|Ollama/i);
 const leak=describeAIError({status:400,body:'{"error":{"message":"bad key '+FAKE+'"}}',provider:'openai'});assert.ok(!leak.includes(FAKE));
 assert.ok(!redactSecrets('Bearer '+FAKE+' x-api-key: sk-ant-api03-abcdefghijklmnop AIzaSyA1234567890abcdefghijklmnopqrstu').match(/sk-test|sk-ant|AIza/));
 assert.equal(maskKey(FAKE),'sk-••••fake');assert.equal(maskKey(''),'');
});

test('key store: local vs session, switching, delete, masked list',()=>{
 const local=memoryStorage(),session=memoryStorage();const ks=createKeyStore({local,session});
 assert.equal(ks.get('openai'),null);
 ks.set('openai',{key:FAKE,model:'gpt-x'});assert.equal(ks.get('openai').persist,'local');assert.equal(ks.get('openai').key,FAKE);assert.equal(session.size,0);
 ks.set('openai',{key:FAKE},{persist:'session'});assert.equal(ks.get('openai').persist,'session');assert.equal(local.getItem(AI_KEYS_STORAGE),null,'moving to session removes local copy');
 ks.set('groq',{key:'gsk_test_xxxx_1234'});
 const list=ks.list();assert.equal(list.length,2);assert.ok(!JSON.stringify(list).includes(FAKE));assert.ok(!JSON.stringify(list).includes('gsk_test_xxxx_1234'));
 ks.remove('openai');assert.equal(ks.get('openai'),null);assert.equal(session.getItem(AI_KEYS_STORAGE),null);
 ks.clearAll();assert.equal(ks.get('groq'),null);
 assert.throws(()=>ks.set('evil',{key:'x'}),/tidak dikenal/);
 assert.equal(ks.saveSettings({provider:'mistral'}).provider,'mistral');assert.equal(ks.settings().provider,'mistral');assert.equal(ks.saveSettings({provider:'<x>'}).provider,'openai');
 local.setItem(AI_KEYS_STORAGE,'{broken');assert.equal(ks.get('openai'),null);
});

function fakeActions(){
 const log=[];const drawings=[{id:'d1',type:'trend'}];
 return {log,drawings,actions:{
  getState:()=>({symbol:'BINANCE:BTCUSDT',display:'BINANCE:BTCUSDT',tf:'1h',candles,enabled:['ema21'],lines:[{name:'EMA 21',values:[{time:candles.at(-1).time,value:150.123}]}],drawings,visible:null}),
  resolveSymbol:async s=>s==='ETHUSDT'?'BINANCE:ETHUSDT':null,setSymbol:async id=>log.push(['setSymbol',id]),setTimeframe:async tf=>log.push(['setTimeframe',tf]),
  setIndicator:(id,on)=>log.push(['setIndicator',id,on]),addDrawing:d=>{log.push(['addDrawing',d.type,d.points.length]);return 'n1'},
  listDrawings:()=>drawings,selectDrawing:id=>{log.push(['select',id]);return id==='d1'},deleteDrawing:id=>{log.push(['delete',id]);return id==='d1'},
  smcSignals:()=>({stats:{entries:1}}),createAlert:a=>{log.push(['alert',a.price,a.condition]);return 'a1'}}};
}
test('agent tools map to app actions; destructive tools gated by confirmation',async()=>{
 assert.deepEqual(AGENT_TOOL_NAMES,['get_chart_state','get_indicator_values','get_smc_signals','set_symbol','set_timeframe','add_indicator','remove_indicator','draw_trendline','draw_horizontal_line','draw_fibonacci','list_drawings','select_drawing','delete_drawing','create_price_alert']);
 for(const t of AGENT_TOOLS){assert.equal(t.type,'function');assert.equal(t.function.parameters.type,'object')}
 assert.deepEqual([...CONFIRM_TOOLS].sort(),['create_price_alert','delete_drawing']);
 const {actions,log}=fakeActions();const steps=[];let asked=0;
 let answer=false;const d=createAgentDispatcher(actions,{confirm:async()=>{asked++;return answer},onStep:s=>steps.push(s.status)});
 assert.equal((await d({id:'1',name:'set_symbol',args:{symbol:'ETHUSDT'}})).ok,true);
 assert.equal((await d({id:'2',name:'set_timeframe',args:{timeframe:'4H'}})).ok,true);
 assert.equal((await d({id:'3',name:'add_indicator',args:{indicator:'rsi'}})).ok,true);
 const t1=candles[10].time,t2=candles[40].time;
 assert.equal((await d({id:'4',name:'draw_trendline',args:{time1:t1,price1:110,time2:new Date(t2*1000).toISOString(),price2:140}})).result.id,'n1');
 assert.equal((await d({id:'5',name:'draw_horizontal_line',args:{price:130}})).ok,true);
 const del=await d({id:'6',name:'delete_drawing',args:{id:'d1'}});assert.equal(del.ok,false);assert.equal(del.declined,true);
 assert.ok(!log.some(l=>l[0]==='delete'),'declined delete must not run');
 answer=true;assert.equal((await d({id:'7',name:'delete_drawing',args:{id:'d1'}})).result.deleted,true);
 assert.equal((await d({id:'8',name:'create_price_alert',args:{price:150,condition:'above'}})).result.id,'a1');
 assert.equal(asked,3);
 const st=await d({id:'9',name:'get_chart_state',args:{bars:5}});assert.equal(st.result.symbol,'BINANCE:BTCUSDT');
 assert.equal((await d({id:'10',name:'draw_trendline',args:{time1:t1-86400*365,price1:1,time2:t2,price2:2}})).ok,false,'out of range');
 assert.equal((await d({id:'11',name:'rm_rf',args:{}})).ok,false);
 assert.equal((await d({id:'12',name:'set_symbol',args:{symbol:'DOGE<script>'}})).ok,false);
 assert.deepEqual(log.slice(0,5),[['setSymbol','BINANCE:ETHUSDT'],['setTimeframe','4h'],['setIndicator','rsi',true],['addDrawing','trend',2],['addDrawing','horizontal',1]]);
 assert.ok(steps.includes('declined')&&steps.includes('done')&&steps.includes('error'));
 const limited=createAgentDispatcher(actions,{maxCalls:1});await limited({id:'a',name:'list_drawings',args:{}});assert.equal((await limited({id:'b',name:'list_drawings',args:{}})).ok,false);
 assert.throws(()=>validateToolArgs('create_price_alert',{price:-1,condition:'above'},{candles}));
});

test('chart context carries market data only (no keys, no cTrader account ids)',()=>{
 const ctx=buildChartContext({symbol:'CTRADER:123456:789',display:'CTRADER:EURUSD',tf:'1h',candles,enabled:['ema21'],lines:[],key:FAKE,account:{balance:1000}});
 assert.ok(ctx.includes('CTRADER:EURUSD'));assert.ok(!ctx.includes('123456'));assert.ok(!ctx.includes(FAKE));assert.ok(!/balance/i.test(ctx));assert.match(ctx,/1h/i);
});

test('agent loop: tool call -> dispatcher -> answer, with mocked provider fetch',async()=>{
 const {actions,log}=fakeActions();const bodies=[];
 const replies=[{choices:[{message:{content:'',tool_calls:[{id:'c1',type:'function',function:{name:'set_timeframe',arguments:'{"timeframe":"15m"}'}}]}}]},{choices:[{message:{content:'Selesai.'}}]}];
 const fetchFn=async(url,init)=>{bodies.push({url,init});return new Response(JSON.stringify(replies.shift()),{status:200,headers:{'content-type':'application/json'}})};
 const out=await runAgent({provider:'groq',key:FAKE,model:'m'},{history:msgs,tools:AGENT_TOOLS,dispatch:createAgentDispatcher(actions),fetchFn});
 assert.equal(out.text,'Selesai.');assert.deepEqual(log,[['setTimeframe','15m']]);
 assert.equal(bodies[0].url,'https://api.groq.com/openai/v1/chat/completions');assert.equal(bodies[0].init.credentials,'omit');assert.equal(bodies[0].init.referrerPolicy,'no-referrer');
 const second=JSON.parse(bodies[1].init.body);assert.equal(second.messages.at(-1).role,'tool');assert.equal(second.messages.at(-1).tool_call_id,'c1');
 const viaProxy=routeRequest({url:'https://api.groq.com/openai/v1/chat/completions',method:'POST',headers:{authorization:'Bearer '+FAKE},body:{a:1}},{proxy:true});
 assert.equal(viaProxy.url,PROXY_PATH);assert.equal(viaProxy.init.headers['x-ai-target'],'https://api.groq.com/openai/v1/chat/completions');assert.equal(viaProxy.init.headers['x-tw-ai'],'1');assert.ok(!viaProxy.url.includes(FAKE));
 await assert.rejects(chatOnce({provider:'openai',key:FAKE,model:'m'},{messages:msgs,fetchFn:async()=>new Response('{"error":{"message":"Incorrect API key"}}',{status:401})}),e=>e instanceof AIError&&e.status===401&&!e.message.includes(FAKE));
 await assert.rejects(chatOnce({provider:'openai',key:FAKE,model:'m'},{messages:msgs,fetchFn:async()=>{throw new TypeError('Failed to fetch')}}),e=>e.network&&/CORS/.test(e.message));
 const fm=await fetchModels({provider:'perplexity',key:FAKE},{fetchFn:async()=>{throw Error('must not fetch')}});assert.equal(fm.live,false);assert.ok(fm.models.includes('sonar'));
});

test('pine helper: extract code, flag unsupported features, run through the real subset parser',()=>{
 const text='Ini kodenya:\n```pinescript\n//@version=5\nindicator("EMA")\nlen = input.int(20)\nplot(ta.ema(close, len))\n```\nselesai';
 const code=extractPineCode(text);assert.match(code,/^\/\/@version=5/);assert.ok(code.includes('plot(ta.ema'));
 assert.equal(extractPineCode('tanpa kode'),'');
 const r=checkPine(code,candles);assert.equal(r.ok,true);assert.equal(r.plots,1);assert.deepEqual(r.issues,[]);
 const bad=pineSubsetIssues('strategy("x")\nif close > open\n    strategy.entry("L", strategy.long)\nplotshape(true)\nx = request.security(syminfo.tickerid, "D", close)\nvar float y = 0');
 assert.ok(bad.length>=4,bad.join('|'));
 assert.equal(checkPine('plot(ta.macd(close))',candles).ok,false);
 assert.equal(checkPine(code,[]).ok,false);
 for(const k of ['write','explain','fix'])assert.equal(typeof PINE_ACTIONS[k].prompt('a','b','c'),'string');
});

// ---- proxy --------------------------------------------------------------------------------
function fakeReq({method='POST',headers={},body=''}={}){const r=Readable.from(body?[Buffer.from(body)]:[]);r.method=method;r.headers=headers;return r}
function fakeRes(){const res={status:0,headers:null,chunks:[],headersSent:false,writableEnded:false,on(){},off(){},writeHead(s,h){this.status=s;this.headers=h;this.headersSent=true},write(c){this.chunks.push(Buffer.from(c))},end(c){if(c)this.chunks.push(Buffer.from(c));this.writableEnded=true},get text(){return Buffer.concat(this.chunks).toString()}};return res}

test('proxy allowlist blocks SSRF / open-proxy targets',()=>{
 assert.ok(checkProxyTarget('https://api.openai.com/v1/chat/completions').ok);
 assert.ok(checkProxyTarget('https://api.anthropic.com/v1/messages').ok);
 assert.ok(checkProxyTarget('https://generativelanguage.googleapis.com/v1beta/openai/models').ok);
 for(const bad of ['http://api.openai.com/v1/chat/completions','https://api.openai.com/v1/files','https://api.openai.com.evil.io/v1/chat/completions','https://evil.io/v1/chat/completions','https://user:pw@api.openai.com/v1/chat/completions','https://api.openai.com:8443/v1/chat/completions','https://api.openai.com/v1/chat/completions?x=1','http://localhost:11434/v1/chat/completions','https://169.254.169.254/latest/meta-data','file:///etc/passwd','','not a url','https://api.openai.com/v1/../../admin'])
  assert.equal(checkProxyTarget(bad).ok,false,bad);
 assert.ok(AI_PROXY_ROUTES.length>=13);assert.ok(!AI_PROXY_ROUTES.some(r=>/localhost|127\./.test(r.host)));
 const fh=forwardHeaders({authorization:'Bearer x',cookie:'s=1',origin:'https://evil',host:'x','x-forwarded-for':'1.2.3.4','anthropic-dangerous-direct-browser-access':'true','x-api-key':'k','content-type':'application/json','x-evil':'a\r\nb'});
 assert.deepEqual(Object.keys(fh).sort(),['authorization','content-type','x-api-key']);
});

test('proxy forwards key from header only, never logs key or body, rejects cross-site',async()=>{
 const seen=[];const logs=[];const orig={log:console.log,error:console.error,warn:console.warn,info:console.info,debug:console.debug};
 for(const k of Object.keys(orig))console[k]=(...a)=>logs.push(a.map(String).join(' '));
 try{
  const fetchFn=async(url,init)=>{seen.push({url,init});return new Response('data: {"ok":1}\n\n',{status:200,headers:{'content-type':'text/event-stream'}})};
  const proxy=createAIProxy({fetchFn,enabled:true});
  const body=JSON.stringify({model:'m',messages:[{role:'user',content:'SECRET_PROMPT_BODY'}]});
  const res=fakeRes();await proxy(fakeReq({headers:{'x-tw-ai':'1','x-ai-target':'https://api.groq.com/openai/v1/chat/completions',authorization:'Bearer '+FAKE,'content-type':'application/json',cookie:'sid=1'},body}),res);
  assert.equal(res.status,200);assert.match(res.text,/ok/);assert.equal(res.headers['cache-control'],'no-store');
  assert.equal(seen[0].url,'https://api.groq.com/openai/v1/chat/completions');assert.equal(seen[0].init.headers.authorization,'Bearer '+FAKE);assert.equal(seen[0].init.headers.cookie,undefined);assert.equal(seen[0].init.redirect,'manual');assert.equal(seen[0].init.body.toString(),body);
  const r2=fakeRes();await proxy(fakeReq({headers:{'x-ai-target':'https://api.groq.com/openai/v1/chat/completions',authorization:'Bearer '+FAKE}}),r2);assert.equal(r2.status,403);
  const r3=fakeRes();await proxy(fakeReq({headers:{'x-tw-ai':'1','sec-fetch-site':'cross-site','x-ai-target':'https://api.groq.com/openai/v1/chat/completions'}}),r3);assert.equal(r3.status,403);
  const r4=fakeRes();await proxy(fakeReq({headers:{'x-tw-ai':'1','x-ai-target':'https://evil.io/v1/chat/completions',authorization:'Bearer '+FAKE}}),r4);assert.equal(r4.status,400);
  const r5=fakeRes();await proxy(fakeReq({method:'DELETE',headers:{'x-tw-ai':'1'}}),r5);assert.equal(r5.status,405);
  const r6=fakeRes();await createAIProxy({fetchFn:async()=>{throw Error('boom '+FAKE)}})(fakeReq({headers:{'x-tw-ai':'1','x-ai-target':'https://api.openai.com/v1/models',authorization:'Bearer '+FAKE},method:'GET'}),r6);assert.equal(r6.status,502);assert.ok(!r6.text.includes(FAKE));
  const r7=fakeRes();await createAIProxy({fetchFn,enabled:false})(fakeReq({headers:{'x-tw-ai':'1'}}),r7);assert.equal(r7.status,404);
  const r8=fakeRes();await proxy(fakeReq({headers:{'x-tw-ai':'1','x-ai-target':'https://api.openai.com/v1/chat/completions'},body:'x'.repeat(2_100_000)}),r8);assert.equal(r8.status,413);
  assert.equal(seen.length,1,'only the valid request reached upstream');
 }finally{Object.assign(console,orig)}
 assert.ok(!logs.join('\n').includes(FAKE),'key logged');assert.ok(!logs.join('\n').includes('SECRET_PROMPT_BODY'),'body logged');
 const src=readFileSync(new URL('../server/ai-proxy.mjs',import.meta.url),'utf8');assert.doesNotMatch(src,/console\.|writeFile|appendFile/);
});

test('proxy route is wired into the Node server before the GET-only guard',async()=>{
 const calls=[];const app=buildServer({fetchFn:async(url,init)=>{calls.push(url);return new Response('{"data":[{"id":"m"}]}',{status:200,headers:{'content-type':'application/json'}})},alertOptions:{file:'/tmp/tw-ai-test-alerts.json'}});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const port=app.server.address().port;
 try{
  const h=await (await fetch(`http://127.0.0.1:${port}/api/ai/health`)).json();assert.equal(h.ok,true);
  const r=await fetch(`http://127.0.0.1:${port}/api/ai/proxy`,{method:'POST',headers:{'x-tw-ai':'1','x-ai-target':'https://api.mistral.ai/v1/chat/completions',authorization:'Bearer '+FAKE,'content-type':'application/json'},body:'{}'});
  assert.equal(r.status,200);assert.deepEqual(calls,['https://api.mistral.ai/v1/chat/completions']);
  const bad=await fetch(`http://127.0.0.1:${port}/api/ai/proxy`,{method:'POST',headers:{'x-tw-ai':'1','x-ai-target':'https://127.0.0.1:22/v1/chat/completions'},body:'{}'});assert.equal(bad.status,400);
 }finally{await new Promise(r=>app.server.close(r));app.close?.()}
});

test('AI copilot DOM, desktop-only CSS and no third-party branding',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 for(const id of ['copilotView','aiKeyBtn','aiNoKey','aiNoKeyBtn','aiMessages','aiInput','aiSend','aiStop','aiPinePane','aiPineInput','aiModelSelect'])assert.match(html,new RegExp('id="'+id+'"'),id);
 assert.match(html,/Masukkan API key kamu/);assert.match(html,/data-pine-ai="write"[\s\S]*data-pine-ai="explain"[\s\S]*data-pine-ai="fix"/);assert.match(html,/src\/ai-copilot\.css/);
 assert.match(html,/<symbol id="i-sparkle"/);assert.match(html,/<symbol id="i-ai-key"/);
 const css=readFileSync(new URL('../src/ai-copilot.css',import.meta.url),'utf8');assert.match(css,/@media \(max-width:760px\)\{[^}]*copilot/);
 const view=html.slice(html.indexOf('id="copilotView"'),html.indexOf('id="notificationsView"'));assert.doesNotMatch(view,/TradingView/i);
 for(const f of ['src/ai-copilot-ui.js','src/ai-copilot.css','src/ai-agent.js','src/ai-providers.js','src/ai-pine.js'])assert.doesNotMatch(readFileSync(new URL('../'+f,import.meta.url),'utf8'),/TradingView/i,f);
 const ui=readFileSync(new URL('../src/ai-copilot-ui.js',import.meta.url),'utf8');assert.doesNotMatch(ui,/console\.|logEvent|notifications\./);
});
