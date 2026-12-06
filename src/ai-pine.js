// Pine helpers for the AI Copilot: pull code out of a model reply and report which parts the
// built-in Pine subset parser (src/pine.js) cannot run. Pure ESM.
import {SUPPORTED_FUNCTIONS} from './script-engine.js';
import {compilePineSubset} from './pine.js';

export function extractPineCode(text){
 const s=String(text||'');const blocks=[...s.matchAll(/```[ \t]*(pine(?:script)?|pinescript|)[^\n]*\n([\s\S]*?)```/gi)];
 if(!blocks.length)return '';
 const pine=blocks.find(b=>/pine/i.test(b[1]))||blocks.find(b=>/indicator\s*\(|strategy\s*\(|plot\s*\(/.test(b[2]));
 return (pine||blocks[0])[2].replace(/\s+$/,'')+'\n';
}
// Features the Tradingwise script engine (src/script-engine.js) does NOT run; everything else in SUPPORTED_FUNCTIONS works.
const RULES=[
 [/^\s*strategy\s*\(/m,'strategy() — pakai tab Strategy Tester'],
 [/\bstrategy\.\w+/,'perintah order strategy.*'],
 [/^\s*(for|while|switch)\b/m,'for / while / switch'],
 [/\brequest\.\w+/,'request.* (data timeframe/simbol lain)'],
 [/\b(plotchar|plotcandle|plotbar|bgcolor|barcolor|label\.new|line\.new|box\.new|table\.new|alertcondition|alert)\s*\(/,'fungsi gambar/alert selain plot / hline / fill / plotshape'],
 [/^\s*(var|varip)\s/m,'var / varip'],
 [/^\s*[A-Za-z_]\w*\s*\([^)]*\)\s*=>/m,'fungsi buatan sendiri'],
 [/^\s*import\s/m,'import library'],
 [/\barray\.\w+|\bmatrix\.\w+|\bmap\.\w+/,'array / matrix / map'],
];
export function pineSubsetIssues(code){
 const src=String(code||'').split(/\r?\n/).map(l=>l.replace(/\/\/.*$/,'')).join('\n');const out=[];
 for(const [re,label] of RULES)if(re.test(src))out.push(label);
 // unknown ta.* names
 for(const m of src.matchAll(/\bta\.(\w+)/g))if(!SUPPORTED_FUNCTIONS.includes('ta.'+m[1]))out.push('ta.'+m[1]+' belum tersedia');
 return [...new Set(out)];
}
// Try the real parser on the loaded candles; returns {ok, plots, error, issues}.
export function checkPine(code,candles){
 const issues=pineSubsetIssues(code);
 if(!candles?.length)return {ok:false,plots:0,error:'Belum ada candle untuk menguji kode.',issues};
 try{const out=compilePineSubset(String(code||''),candles);return {ok:true,plots:out.length,error:'',issues}}catch(e){return {ok:false,plots:0,error:e.message,issues}}
}
export const PINE_ACTIONS=Object.freeze({
 write:{label:'Tulis',prompt:t=>`Tulis Pine Script untuk: ${t}`},
 explain:{label:'Jelaskan',prompt:(t,code)=>`Jelaskan kode Pine berikut baris demi baris secara singkat${t?' (fokus: '+t+')':''}:\n\`\`\`pine\n${code}\n\`\`\``},
 fix:{label:'Perbaiki',prompt:(t,code,err)=>`Perbaiki kode Pine berikut supaya jalan di parser Tradingwise${err?'. Error parser: '+err:''}${t?'. Catatan: '+t:''}\n\`\`\`pine\n${code}\n\`\`\``}
});
