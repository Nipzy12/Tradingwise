// BYOK key storage for the AI Copilot. Keys live ONLY in this browser:
//  - persist:'local'   → localStorage (survives restart, same device/browser profile)
//  - persist:'session' → sessionStorage ("jangan simpan, hanya sesi ini": gone when the tab closes)
// Nothing here talks to the network, logs, or exposes the raw key except through get().
import {aiPreset,maskKey} from './ai-providers.js';

export const AI_KEYS_STORAGE='tw-ai-keys-v1';
export const AI_SETTINGS_STORAGE='tw-ai-settings-v1';
const readJSON=(store,k)=>{try{const v=JSON.parse(store?.getItem(k)||'{}');return v&&typeof v==='object'&&!Array.isArray(v)?v:{}}catch{return {}}};
const writeJSON=(store,k,v)=>{try{if(!store)return false;if(Object.keys(v).length)store.setItem(k,JSON.stringify(v));else store.removeItem(k);return true}catch{return false}};
const cleanEntry=e=>({key:String(e?.key||'').slice(0,512),baseUrl:String(e?.baseUrl||'').slice(0,300),model:String(e?.model||'').slice(0,160),proxy:!!e?.proxy});

export function createKeyStore({local=globalThis.localStorage,session=globalThis.sessionStorage}={}){
 return {
  get(provider){
   if(!aiPreset(provider))return null;
   const s=readJSON(session,AI_KEYS_STORAGE)[provider];if(s)return {...cleanEntry(s),persist:'session'};
   const l=readJSON(local,AI_KEYS_STORAGE)[provider];if(l)return {...cleanEntry(l),persist:'local'};
   return null;
  },
  set(provider,entry,{persist='local'}={}){
   if(!aiPreset(provider))throw Error('Provider AI tidak dikenal');
   const target=persist==='session'?session:local,other=persist==='session'?local:session;
   const a=readJSON(target,AI_KEYS_STORAGE);a[provider]=cleanEntry(entry);
   const b=readJSON(other,AI_KEYS_STORAGE);delete b[provider];
   writeJSON(other,AI_KEYS_STORAGE,b);
   if(!writeJSON(target,AI_KEYS_STORAGE,a))throw Error('Browser menolak menyimpan key (storage penuh/diblokir)');
   return {persist};
  },
  remove(provider){for(const st of [local,session]){const a=readJSON(st,AI_KEYS_STORAGE);if(provider in a){delete a[provider];writeJSON(st,AI_KEYS_STORAGE,a)}}},
  clearAll(){for(const st of [local,session]){try{st?.removeItem(AI_KEYS_STORAGE)}catch{}}},
  // Safe listing for UI: never contains the raw key.
  list(){const out=[];for(const [persist,st] of [['session',session],['local',local]]){for(const [provider,e] of Object.entries(readJSON(st,AI_KEYS_STORAGE))){if(!aiPreset(provider)||out.some(x=>x.provider===provider))continue;const c=cleanEntry(e);out.push({provider,persist,masked:maskKey(c.key),hasKey:!!c.key,model:c.model,baseUrl:c.baseUrl,proxy:c.proxy})}}return out},
  // Non-secret UI settings (active provider). Stored separately so clearing keys does not lose them and vice versa.
  settings(){const s=readJSON(local,AI_SETTINGS_STORAGE);return {provider:aiPreset(s.provider)?s.provider:'openai'}},
  saveSettings(next){const s={provider:aiPreset(next?.provider)?next.provider:'openai'};writeJSON(local,AI_SETTINGS_STORAGE,s);return s}
 };
}
// Minimal in-memory Storage for tests / environments without Web Storage.
export function memoryStorage(){const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),get size(){return m.size},dump:()=>Object.fromEntries(m)}}
