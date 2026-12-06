// Tradingwise Script engine: a small interpreter for a Pine-like indicator language with vectorised series semantics.
// Every built-in indicator in the catalog is a script in this language (src/indicator-scripts.js), so the legend's {}
// button opens real runnable code and the settings modal is generated from its input.* declarations.
//
// Supported: numbers, strings, true/false/na, #rrggbb(aa) colours, identifiers with namespaces (ta.ema, color.red),
// + - * / %, comparisons, and/or/not, ternary ?:, calls with positional + named args, history x[n], array literals,
// tuple assignment [a,b] = f(...), = / := / += -= *= /=, if / else blocks (vectorised: `x := v` inside an if only
// changes bars where the condition holds). No loops, var, user functions, request.* or strategy().
import * as TA from './ta.js';
import * as ST from './ta-structure.js';

export class ScriptError extends Error{constructor(message,line){super(line?`Baris ${line}: ${message}`:message);this.line=line||0}}
const MAX_SOURCE=100000,MAX_STATEMENTS=800;
export const PALETTE={orange:'#ff9800',aqua:'#00bcd4',blue:'#2962ff',red:'#f23645',green:'#089981',purple:'#9c27b0',yellow:'#fdd835',white:'#ffffff',fuchsia:'#e040fb',teal:'#00897b',lime:'#00e676',gray:'#787b86',silver:'#b2b5be',black:'#363a45',maroon:'#880e4f',navy:'#311b92',olive:'#808000'};
const SOURCES=['open','high','low','close','hl2','hlc3','ohlc4','hlcc4','volume'];
const CONSTS={
 'shape.triangleup':'triangleup','shape.triangledown':'triangledown','shape.arrowup':'arrowup','shape.arrowdown':'arrowdown','shape.circle':'circle','shape.square':'square','shape.diamond':'diamond','shape.labelup':'labelup','shape.labeldown':'labeldown','shape.xcross':'xcross','shape.cross':'cross','shape.flag':'flag',
 'location.abovebar':'abovebar','location.belowbar':'belowbar','location.absolute':'absolute','location.top':'top','location.bottom':'bottom',
 'plot.style_line':'line','plot.style_linebr':'line','plot.style_histogram':'histogram','plot.style_columns':'columns','plot.style_circles':'circles','plot.style_cross':'circles','plot.style_stepline':'stepline','plot.style_area':'area','plot.style_areabr':'area',
 'hline.style_solid':'solid','hline.style_dashed':'dashed','hline.style_dotted':'dotted','line.style_solid':'solid','line.style_dashed':'dashed','line.style_dotted':'dotted',
 'display.all':'all','display.none':'none','display.pane':'all','display.data_window':'none','scale.none':'none','scale.right':'right','scale.left':'right',
 'format.price':'price','format.volume':'volume','format.percent':'percent','format.inherit':'price','size.tiny':'tiny','size.small':'small','size.normal':'normal','size.large':'large','size.auto':'small',
 'extend.right':'right','extend.none':'none','extend.both':'both','math.pi':Math.PI,'math.e':Math.E,
};
const TYPE_WORDS=new Set(['float','int','bool','color','string','series','simple','const','line','label','box']);
// ---------------------------------------------------------------- lexer
const OPS=[':=','+=','-=','*=','/=','==','!=','<=','>=','=>','+','-','*','/','%','<','>','=','?',':','(',')','[',']',',','.'];
function lexLine(text,line){
 const out=[];let i=0;
 while(i<text.length){const ch=text[i];
  if(ch===' '||ch==='\t'||ch==='\r'){i++;continue}
  if(ch==='/'&&text[i+1]==='/')break;
  if(/[0-9]/.test(ch)||(ch==='.'&&/[0-9]/.test(text[i+1]||''))){const m=/^(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/.exec(text.slice(i));out.push({t:'num',v:Number(m[0]),line});i+=m[0].length;continue}
  if(ch==='"'||ch==="'"){let j=i+1,s='';while(j<text.length&&text[j]!==ch){if(text[j]==='\\'&&j+1<text.length){s+=text[j+1]==='n'?'\n':text[j+1];j+=2;continue}s+=text[j++]}if(j>=text.length)throw new ScriptError('String tidak ditutup',line);out.push({t:'str',v:s,line});i=j+1;continue}
  if(ch==='#'){const m=/^#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/.exec(text.slice(i));if(!m)throw new ScriptError('Warna hex tidak valid',line);out.push({t:'str',v:normHex(m[0]),line,color:true});i+=m[0].length;continue}
  if(/[A-Za-z_]/.test(ch)){const m=/^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*/.exec(text.slice(i));out.push({t:'id',v:m[0],line});i+=m[0].length;continue}
  const op=OPS.find(o=>text.startsWith(o,i));if(!op)throw new ScriptError(`Karakter tidak dikenal: ${ch}`,line);out.push({t:'op',v:op,line});i+=op.length;
 }
 return out;
}
function normHex(h){if(h.length===4)return '#'+h.slice(1).split('').map(c=>c+c).join('').toLowerCase();return h.toLowerCase()}
const CONT_END=new Set(['+','-','*','/','%','<','>','<=','>=','==','!=','=',':=','?',':',',','(','[','and','or','not','=>']);
// Physical lines → logical lines (open brackets or a trailing operator continue onto the next line).
function logicalLines(src){
 const rows=String(src).split('\n'),out=[];let cur=null,depth=0;
 rows.forEach((raw,idx)=>{const line=idx+1;const trimmed=raw.replace(/\t/g,'    ');const toks=lexLine(trimmed,line);
  if(!cur){if(!toks.length)return;cur={indent:trimmed.length-trimmed.trimStart().length,tokens:[],line}}
  cur.tokens.push(...toks);for(const t of toks){if(t.t==='op'&&(t.v==='('||t.v==='['))depth++;if(t.t==='op'&&(t.v===')'||t.v===']'))depth--}
  const last=cur.tokens.at(-1);if(depth>0||(last&&CONT_END.has(last.v)&&last.t!=='str'&&last.t!=='num'))return;
  depth=0;out.push(cur);cur=null});
 if(cur){if(depth>0)throw new ScriptError('Kurung tidak ditutup',cur.line);out.push(cur)}
 return out;
}
// ---------------------------------------------------------------- parser
class Parser{
 constructor(tokens,line,counter){this.t=tokens;this.p=0;this.line=line;this.counter=counter}
 peek(o=0){return this.t[this.p+o]}
 next(){return this.t[this.p++]}
 is(v,o=0){const k=this.t[this.p+o];return k&&(k.t==='op'||k.t==='id')&&k.v===v}
 expect(v){const k=this.next();if(!k||k.v!==v)throw new ScriptError(`Diharapkan "${v}"${k?` tetapi ada "${k.v}"`:''}`,this.line);return k}
 done(){return this.p>=this.t.length}
 expr(){return this.ternary()}
 ternary(){const c=this.or();if(this.is('?')){this.next();const a=this.ternary();this.expect(':');const b=this.ternary();return {k:'tern',c,a,b}}return c}
 or(){let l=this.and();while(this.is('or')){this.next();l={k:'bin',op:'or',l,r:this.and()}}return l}
 and(){let l=this.eq();while(this.is('and')){this.next();l={k:'bin',op:'and',l,r:this.eq()}}return l}
 eq(){let l=this.cmp();while(this.is('==')||this.is('!=')){const op=this.next().v;l={k:'bin',op,l,r:this.cmp()}}return l}
 cmp(){let l=this.add();while(['<','>','<=','>='].some(o=>this.is(o))){const op=this.next().v;l={k:'bin',op,l,r:this.add()}}return l}
 add(){let l=this.mul();while(this.is('+')||this.is('-')){const op=this.next().v;l={k:'bin',op,l,r:this.mul()}}return l}
 mul(){let l=this.unary();while(this.is('*')||this.is('/')||this.is('%')){const op=this.next().v;l={k:'bin',op,l,r:this.unary()}}return l}
 unary(){if(this.is('-')||this.is('+')){const op=this.next().v;return {k:'un',op,e:this.unary()}}if(this.is('not')){this.next();return {k:'un',op:'not',e:this.unary()}}return this.postfix()}
 postfix(){let e=this.primary();
  for(;;){if(this.is('(')&&e.k==='id'){e=this.call(e.name);continue}
   if(this.is('[')){this.next();const idx=this.expr();this.expect(']');e={k:'hist',e,idx};continue}
   break}
  return e}
 call(name){this.expect('(');const args=[],named={};
  while(!this.is(')')){if(this.done())throw new ScriptError('Kurung tidak ditutup',this.line);
   const k=this.peek();if(k.t==='id'&&!k.v.includes('.')&&this.is('=',1)&&!this.is('==',1)){this.next();this.next();named[k.v]=this.expr()}else{if(Object.keys(named).length)throw new ScriptError('Argumen posisi setelah argumen bernama',this.line);args.push(this.expr())}
   if(this.is(','))this.next();else if(!this.is(')'))throw new ScriptError('Diharapkan "," atau ")"',this.line)}
  this.expect(')');const node={k:'call',name,args,named,line:this.line};if(name.startsWith('input'))node.inputIndex=this.counter.inputs++;return node}
 primary(){const k=this.next();if(!k)throw new ScriptError('Ekspresi tidak lengkap',this.line);
  if(k.t==='num')return {k:'lit',v:k.v};if(k.t==='str')return {k:'lit',v:k.v};
  if(k.t==='op'&&k.v==='('){const e=this.expr();this.expect(')');return e}
  if(k.t==='op'&&k.v==='['){const items=[];while(!this.is(']')){items.push(this.expr());if(this.is(','))this.next();else if(!this.is(']'))throw new ScriptError('Diharapkan "," atau "]"',this.line)}this.expect(']');return {k:'arr',items}}
  if(k.t==='id'){if(k.v==='true')return {k:'lit',v:true};if(k.v==='false')return {k:'lit',v:false};if(k.v==='na'&&!this.is('('))return {k:'lit',v:NaN};return {k:'id',name:k.v}}
  throw new ScriptError(`Token tidak terduga: "${k.v}"`,this.line)}
}
export function parseScript(source){
 const src=String(source??'');if(src.length>MAX_SOURCE)throw new ScriptError('Skrip terlalu panjang (maks 100.000 karakter)');
 const lines=logicalLines(src),counter={inputs:0};let i=0;
 function block(indent){const out=[];
  while(i<lines.length){const L=lines[i];if(L.indent<indent)break;if(L.indent>indent&&out.length===0&&indent>=0){/* deeper first line handled by caller */}
   if(L.indent>indent)throw new ScriptError('Indentasi tidak terduga',L.line);
   out.push(statement(L,indent));if(out.length>MAX_STATEMENTS)throw new ScriptError('Terlalu banyak pernyataan')}
  return out}
 function statement(L,indent){i++;const P=new Parser(L.tokens,L.line,counter);const first=P.peek();
  if(first.t==='id'&&first.v==='if'){P.next();const cond=P.expr();if(!P.done())throw new ScriptError('Sisa token setelah kondisi if',L.line);
   const body=childBlock(L);let orelse=[];
   if(i<lines.length&&lines[i].indent===indent&&lines[i].tokens[0]?.v==='else'){const E=lines[i];if(E.tokens[1]?.v==='if'){lines[i]={...E,tokens:E.tokens.slice(1)};orelse=[statement(lines[i],indent)]}else{if(E.tokens.length>1)throw new ScriptError('Sintaks else tidak valid',E.line);i++;orelse=childBlock(E)}}
   return {k:'if',cond,body,orelse,line:L.line}}
  if(first.t==='id'&&['for','while','switch'].includes(first.v))throw new ScriptError(`${first.v} belum didukung (gunakan fungsi ta.* atau operator ?:)`,L.line);
  if(first.t==='id'&&(first.v==='var'||first.v==='varip'))throw new ScriptError('var / varip belum didukung',L.line);
  if(first.t==='id'&&(first.v==='import'||first.v==='export'||first.v==='method'||first.v==='type'))throw new ScriptError(`${first.v} belum didukung`,L.line);
  if(first.t==='id'&&first.v==='strategy')throw new ScriptError('strategy() belum didukung di editor skrip; gunakan tab Strategy Tester',L.line);
  if(L.tokens.some(t=>t.v==='=>'))throw new ScriptError('Fungsi buatan sendiri belum didukung',L.line);
  if(first.t==='op'&&first.v==='['){let j=1;const names=[];while(j<L.tokens.length&&L.tokens[j].v!==']'){if(L.tokens[j].t==='id')names.push(L.tokens[j].v);j++}
   const op=L.tokens[j+1];if(op&&(op.v==='='||op.v===':=')){P.p=j+2;const e=P.expr();if(!P.done())throw new ScriptError('Sisa token tidak terduga',L.line);return {k:'tuple',names,e,line:L.line}}}
  if(first.t==='id'&&TYPE_WORDS.has(first.v)&&P.peek(1)?.t==='id')P.next();
  const a=P.peek(),b=P.peek(1);
  if(a?.t==='id'&&b?.t==='op'&&['=',':=','+=','-=','*=','/='].includes(b.v)&&!a.v.includes('.')){P.next();P.next();const e=P.expr();if(!P.done())throw new ScriptError(`Sisa token tidak terduga: "${P.peek().v}"`,L.line);if(e.k==='call'&&e.name.startsWith('input'))e.inputKey=a.v;return {k:'assign',name:a.v,op:b.v,e,line:L.line}}
  const e=P.expr();if(!P.done())throw new ScriptError(`Sisa token tidak terduga: "${P.peek().v}"`,L.line);return {k:'expr',e,line:L.line}}
 function childBlock(L){if(i>=lines.length||lines[i].indent<=L.indent)throw new ScriptError('Blok if kosong',L.line);return block(lines[i].indent)}
 const body=block(lines[0]?.indent??0);if(i<lines.length)throw new ScriptError('Indentasi tidak valid',lines[i].line);
 return {body};
}
// ---------------------------------------------------------------- values
class StrSeries{constructor(arr){this.v=arr}}
const isS=v=>v instanceof Float64Array;
const truthy=x=>typeof x==='number'?Number.isFinite(x)&&x!==0:!!x;
function toNum(v){if(typeof v==='number')return v;if(typeof v==='boolean')return +v;return NaN}
function asSeries(v,n){if(isS(v))return v;const out=new Float64Array(n);out.fill(toNum(v));return out}
function lift1(a,fn,n){if(isS(a)){const o=new Float64Array(a.length);for(let i=0;i<a.length;i++)o[i]=fn(a[i]);return o}return fn(toNum(a))}
function lift2(a,b,fn){if(isS(a)||isS(b)){const n=isS(a)?a.length:b.length,o=new Float64Array(n);const A=isS(a)?a:null,B=isS(b)?b:null,sa=A?0:toNum(a),sb=B?0:toNum(b);for(let i=0;i<n;i++)o[i]=fn(A?A[i]:sa,B?B[i]:sb);return o}return fn(toNum(a),toNum(b))}
const BIN={
 '+':(x,y)=>x+y,'-':(x,y)=>x-y,'*':(x,y)=>x*y,'/':(x,y)=>y===0?NaN:x/y,'%':(x,y)=>y===0?NaN:x%y,
 '<':(x,y)=>+(x<y),'>':(x,y)=>+(x>y),'<=':(x,y)=>+(x<=y),'>=':(x,y)=>+(x>=y),'==':(x,y)=>+(x===y),'!=':(x,y)=>+(x!==y&&!(Number.isNaN(x)&&Number.isNaN(y))),
 'and':(x,y)=>+(truthy(x)&&truthy(y)),'or':(x,y)=>+(truthy(x)||truthy(y)),
};
function where(mask,a,b,n){
 const strA=typeof a==='string'||a instanceof StrSeries,strB=typeof b==='string'||b instanceof StrSeries;
 if(!isS(mask)){return truthy(mask)?a:b}
 if(strA||strB){const out=new Array(n);for(let i=0;i<n;i++){const pick=truthy(mask[i])?a:b;out[i]=pick instanceof StrSeries?pick.v[i]:typeof pick==='string'?pick:null}return new StrSeries(out)}
 const A=asSeries(a,n),B=asSeries(b,n),o=new Float64Array(n);for(let i=0;i<n;i++)o[i]=truthy(mask[i])?A[i]:B[i];return o;
}
function hexToRgb(c){const h=String(c||'').replace('#','');if(!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(h))return null;return [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16),h.length===8?parseInt(h.slice(6,8),16)/255:1]}
export function colorNew(c,transp=0){const rgb=hexToRgb(c);if(!rgb)return c;const a=Math.round(Math.max(0,Math.min(1,1-toNum(transp)/100))*255);return '#'+rgb.slice(0,3).map(x=>x.toString(16).padStart(2,'0')).join('')+a.toString(16).padStart(2,'0')}
const isColor=v=>typeof v==='string'&&/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v);
// ---------------------------------------------------------------- built-in function table
// Each entry: [param names, impl(args, ctx)]. Positional and named args are matched to the names.
const n_=(v,name)=>{const x=toNum(v);if(!Number.isFinite(x))throw Error(`${name} harus angka`);return x};
const int_=(v,name)=>{const x=n_(v,name);return Math.round(x)};
const S=(ctx,v)=>asSeries(v,ctx.n);
function fns(){
 const F={};
 const def=(names,params,impl)=>{for(const name of names.split('|'))F[name]=[params,impl]};
 // math
 def('math.abs',['x'],(a,c)=>lift1(a.x,Math.abs));def('math.sqrt',['x'],a=>lift1(a.x,Math.sqrt));def('math.log',['x'],a=>lift1(a.x,Math.log));def('math.log10',['x'],a=>lift1(a.x,Math.log10));def('math.exp',['x'],a=>lift1(a.x,Math.exp));
 def('math.round',['x','precision'],a=>{const p=a.precision===undefined?0:int_(a.precision,'precision'),m=10**p;return lift1(a.x,v=>Math.round(v*m)/m)});def('math.floor',['x'],a=>lift1(a.x,Math.floor));def('math.ceil',['x'],a=>lift1(a.x,Math.ceil));def('math.sign',['x'],a=>lift1(a.x,Math.sign));
 def('math.pow',['base','exponent'],a=>lift2(a.base,a.exponent,Math.pow));
 def('math.max',['a','b','c','d'],a=>[a.b,a.c,a.d].filter(v=>v!==undefined).reduce((x,y)=>lift2(x,y,(p,q)=>Number.isNaN(p)||Number.isNaN(q)?NaN:Math.max(p,q)),a.a));
 def('math.min',['a','b','c','d'],a=>[a.b,a.c,a.d].filter(v=>v!==undefined).reduce((x,y)=>lift2(x,y,(p,q)=>Number.isNaN(p)||Number.isNaN(q)?NaN:Math.min(p,q)),a.a));
 def('math.avg',['a','b','c','d'],a=>{const xs=[a.a,a.b,a.c,a.d].filter(v=>v!==undefined);return lift1(xs.reduce((x,y)=>lift2(x,y,(p,q)=>p+q)),v=>v/xs.length)});
 def('math.sum|ta.sum',['source','length'],(a,c)=>TA.sum(S(c,a.source),int_(a.length,'length')));
 def('na',['x'],a=>lift1(a.x,v=>+Number.isNaN(v)));def('nz',['x','y'],a=>lift2(a.x,a.y===undefined?0:a.y,(p,q)=>Number.isNaN(p)?q:p));
 def('fixnan',['x'],(a,c)=>{const s=S(c,a.x),o=new Float64Array(s.length);let last=NaN;for(let i=0;i<s.length;i++){if(!Number.isNaN(s[i]))last=s[i];o[i]=last}return o});
 // colours
 def('color.new',['color','transp'],a=>colorNew(a.color,a.transp??0));
 def('color.rgb',['red','green','blue','transp'],a=>colorNew('#'+[a.red,a.green,a.blue].map(v=>Math.max(0,Math.min(255,int_(v,'rgb')))).map(v=>v.toString(16).padStart(2,'0')).join(''),a.transp??0));
 // moving averages & basic series
 for(const k of ['sma','ema','wma','hma','rma','dema','tema','stdev','highest','lowest','rsi','cci'])def('ta.'+k,['source','length'],(a,c)=>{if(a.length===undefined&&(k==='highest'||k==='lowest'))return TA[k](c.src[k==='highest'?'high':'low'],int_(a.source,'length'));return TA[k](S(c,a.source),int_(a.length,'length'))});
 def('ta.vwma',['source','length'],(a,c)=>TA.vwma(S(c,a.source),c.src.volume,int_(a.length,'length')));
 def('ta.change',['source','length'],(a,c)=>TA.change(S(c,a.source),a.length===undefined?1:int_(a.length,'length')));
 def('ta.mom',['source','length'],(a,c)=>TA.mom(S(c,a.source),int_(a.length,'length')));def('ta.roc',['source','length'],(a,c)=>TA.roc(S(c,a.source),int_(a.length,'length')));
 def('ta.cum',['source'],(a,c)=>TA.cum(S(c,a.source)));
 def('ta.rising',['source','length'],(a,c)=>{const s=S(c,a.source),L=int_(a.length,'length'),o=new Float64Array(s.length);for(let i=L;i<s.length;i++){let r=1;for(let k=1;k<=L;k++)if(!(s[i-k+1]>s[i-k])){r=0;break}o[i]=r}return o});
 def('ta.falling',['source','length'],(a,c)=>{const s=S(c,a.source),L=int_(a.length,'length'),o=new Float64Array(s.length);for(let i=L;i<s.length;i++){let r=1;for(let k=1;k<=L;k++)if(!(s[i-k+1]<s[i-k])){r=0;break}o[i]=r}return o});
 def('ta.tr',['handle_na'],(a,c)=>TA.tr(c.src.high,c.src.low,c.src.close));
 def('ta.atr',['length'],(a,c)=>TA.atr(c.src.high,c.src.low,c.src.close,int_(a.length,'length')));
 def('ta.macd',['source','fastlen','slowlen','siglen'],(a,c)=>({tuple:TA.macd(S(c,a.source),int_(a.fastlen??12,'fastlen'),int_(a.slowlen??26,'slowlen'),int_(a.siglen??9,'siglen'))}));
 def('ta.stoch',['source','high','low','length'],(a,c)=>TA.stoch(S(c,a.source),S(c,a.high),S(c,a.low),int_(a.length,'length')));
 def('ta.stochrsi',['source','lengthRsi','lengthStoch','smoothK','smoothD'],(a,c)=>({tuple:TA.stochrsi(S(c,a.source),int_(a.lengthRsi??14,'lengthRsi'),int_(a.lengthStoch??14,'lengthStoch'),int_(a.smoothK??3,'smoothK'),int_(a.smoothD??3,'smoothD'))}));
 def('ta.wpr',['length'],(a,c)=>TA.wpr(c.src.high,c.src.low,c.src.close,int_(a.length??14,'length')));
 def('ta.ao',['fast','slow'],(a,c)=>TA.ao(c.src.high,c.src.low));
 def('ta.uo',['fast','middle','slow'],(a,c)=>TA.uo(c.src.high,c.src.low,c.src.close,int_(a.fast??7,'fast'),int_(a.middle??14,'middle'),int_(a.slow??28,'slow')));
 def('ta.trix',['source','length'],(a,c)=>TA.trix(S(c,a.source),int_(a.length??18,'length')));
 def('ta.bb',['source','length','mult'],(a,c)=>({tuple:TA.bb(S(c,a.source),int_(a.length,'length'),n_(a.mult??2,'mult'))}));
 def('ta.kc',['source','length','mult','useTrueRange'],(a,c)=>({tuple:TA.kc(S(c,a.source),c.src.high,c.src.low,c.src.close,int_(a.length,'length'),n_(a.mult??2,'mult'),a.useTrueRange===undefined?true:truthy(a.useTrueRange))}));
 def('ta.dc',['length'],(a,c)=>({tuple:TA.dc(c.src.high,c.src.low,int_(a.length??20,'length'))}));
 def('ta.supertrend',['factor','atrPeriod'],(a,c)=>({tuple:TA.supertrend(c.src.high,c.src.low,c.src.close,n_(a.factor??3,'factor'),int_(a.atrPeriod??10,'atrPeriod'))}));
 def('ta.ichimoku',['conversion','base','spanB'],(a,c)=>({tuple:TA.ichimoku(c.src.high,c.src.low,int_(a.conversion??9,'conversion'),int_(a.base??26,'base'),int_(a.spanB??52,'spanB'))}));
 def('ta.sar',['start','inc','max'],(a,c)=>TA.sar(c.src.high,c.src.low,n_(a.start??.02,'start'),n_(a.inc??.02,'inc'),n_(a.max??.2,'max')));
 def('ta.dmi',['diLength','adxSmoothing'],(a,c)=>({tuple:TA.dmi(c.src.high,c.src.low,c.src.close,int_(a.diLength??14,'diLength'),int_(a.adxSmoothing??14,'adxSmoothing'))}));
 def('ta.vwap',['source','anchor'],(a,c)=>{const an=String(a.anchor??'D');return TA.vwap(a.source===undefined?c.src.hlc3:S(c,a.source),c.src.volume,c.realTimes,/^(w|ming)/i.test(an)?'W':/^(m|bul)/i.test(an)?'M':/none|tidak/i.test(an)?'none':'D')});
 def('ta.obv',[],(a,c)=>TA.obv(c.src.close,c.src.volume));
 def('ta.mfi',['source','length'],(a,c)=>TA.mfi(a.source===undefined?c.src.hlc3:S(c,a.source),c.src.volume,int_(a.length??14,'length')));
 def('ta.cmf',['length'],(a,c)=>TA.cmf(c.src.high,c.src.low,c.src.close,c.src.volume,int_(a.length??20,'length')));
 def('ta.crossover',['source1','source2'],(a,c)=>TA.crossover(S(c,a.source1),S(c,a.source2)));
 def('ta.crossunder',['source1','source2'],(a,c)=>TA.crossunder(S(c,a.source1),S(c,a.source2)));
 def('ta.cross',['source1','source2'],(a,c)=>{const x=TA.crossover(S(c,a.source1),S(c,a.source2)),y=TA.crossunder(S(c,a.source1),S(c,a.source2));return x.map((v,i)=>v||y[i]?1:0)});
 def('ta.pivothigh',['source','leftbars','rightbars'],(a,c)=>a.rightbars===undefined?TA.pivothigh(c.src.high,int_(a.source,'leftbars'),int_(a.leftbars,'rightbars')):TA.pivothigh(S(c,a.source),int_(a.leftbars,'leftbars'),int_(a.rightbars,'rightbars')));
 def('ta.pivotlow',['source','leftbars','rightbars'],(a,c)=>a.rightbars===undefined?TA.pivotlow(c.src.low,int_(a.source,'leftbars'),int_(a.leftbars,'rightbars')):TA.pivotlow(S(c,a.source),int_(a.leftbars,'leftbars'),int_(a.rightbars,'rightbars')));
 // structure helpers (operate on the candles)
 def('ta.zigzag',['deviation','depth'],(a,c)=>ST.zigzag(c.candles,n_(a.deviation??5,'deviation'),int_(a.depth??10,'depth')));
 def('ta.srlevels',['leftbars','rightbars','tolerance','mintouches','maxlevels','lookback'],(a,c)=>ST.srlevels(c.candles,int_(a.leftbars??5,'leftbars'),int_(a.rightbars??5,'rightbars'),n_(a.tolerance??.5,'tolerance'),int_(a.mintouches??2,'mintouches'),int_(a.maxlevels??6,'maxlevels'),int_(a.lookback??500,'lookback')));
 def('ta.sdzones',['maxbase','baseatr','legatr','continuation','maxzones'],(a,c)=>ST.sdzones(c.candles,int_(a.maxbase??3,'maxbase'),n_(a.baseatr??.5,'baseatr'),n_(a.legatr??1,'legatr'),a.continuation===undefined?true:truthy(a.continuation),int_(a.maxzones??8,'maxzones')));
 def('ta.autotrend',['leftbars','rightbars'],(a,c)=>ST.autotrend(c.candles,int_(a.leftbars??5,'leftbars'),int_(a.rightbars??5,'rightbars')));
 def('ta.pivotpoints',['period'],(a,c)=>({tuple:ST.pivotpoints(c.candles,String(a.period??'Harian'))}));
 def('ta.smc',['length','showmitigated','maxzones','fvgminatr'],(a,c)=>ST.smc(c.candles,int_(a.length??5,'length'),truthy(a.showmitigated??false),int_(a.maxzones??6,'maxzones'),n_(a.fvgminatr??0,'fvgminatr')));
 return F;
}
const FUNCS=fns();
export const SUPPORTED_FUNCTIONS=Object.freeze([...Object.keys(FUNCS),'indicator','plot','hline','fill','plotshape','plotzigzag','plotlevels','plotzones','plottrend','plotsmc','input','input.int','input.float','input.bool','input.color','input.string','input.source'].sort());
// ---------------------------------------------------------------- inputs
const INPUT_PARAMS={input:['defval','title','tooltip','inline','group','display','confirm'],'input.int':['defval','title','minval','maxval','step','tooltip','inline','group','display','confirm'],'input.float':['defval','title','minval','maxval','step','tooltip','inline','group','display','confirm'],'input.bool':['defval','title','tooltip','inline','group','display','confirm'],'input.color':['defval','title','tooltip','inline','group','display','confirm'],'input.string':['defval','title','options','tooltip','inline','group','display','confirm'],'input.source':['defval','title','tooltip','inline','group','display','confirm']};
function bindArgs(node,params,evalArg){
 const out={};node.args.forEach((x,i)=>{if(i>=params.length)throw new ScriptError(`Terlalu banyak argumen untuk ${node.name}()`,node.line);out[params[i]]=evalArg(x,params[i])});
 for(const [k,x] of Object.entries(node.named)){if(params.includes(k)||k==='options')out[k]=evalArg(x,k)}
 return out;
}
function constEval(node){
 switch(node.k){case 'lit':return node.v;case 'arr':return node.items.map(constEval);
  case 'un':{const v=constEval(node.e);return node.op==='-'?-v:node.op==='not'?!v:+v}
  case 'id':if(node.name.startsWith('color.')&&PALETTE[node.name.slice(6)])return PALETTE[node.name.slice(6)];if(SOURCES.includes(node.name))return node.name;if(node.name in CONSTS)return CONSTS[node.name];throw new ScriptError(`Nilai default input harus konstanta (${node.name})`);
  case 'call':if(node.name==='color.new')return colorNew(constEval(node.args[0]),node.args[1]?constEval(node.args[1]):0);throw new ScriptError('Nilai default input harus konstanta');
  case 'bin':{const a=constEval(node.l),b=constEval(node.r);return BIN[node.op]?BIN[node.op](a,b):NaN}
  default:throw new ScriptError('Nilai default input harus konstanta')}
}
function inputSpec(node,valueOf){
 const kind=node.name==='input'?null:node.name.slice(6);const a=bindArgs(node,INPUT_PARAMS[node.name]||INPUT_PARAMS.input,(x,k)=>k==='defval'&&kind==='source'&&x.k==='id'?x.name:valueOf(x));
 let type=kind;const d=a.defval;if(!type)type=typeof d==='boolean'?'bool':isColor(d)?'color':typeof d==='string'?(SOURCES.includes(d)?'source':'string'):Number.isInteger(d)?'int':'float';
 const key=node.inputKey||`in${node.inputIndex}`;
 const spec={key,type,defval:type==='int'?Math.round(toNum(d)):type==='float'?toNum(d):type==='bool'?!!d:String(d??''),title:String(a.title??key)};
 if(type==='int'||type==='float'){for(const k of ['minval','maxval','step'])if(a[k]!==undefined&&Number.isFinite(toNum(a[k])))spec[k]=toNum(a[k])}
 if(Array.isArray(a.options))spec.options=a.options.map(v=>type==='int'||type==='float'?toNum(v):String(v));
 if(type==='source')spec.options=SOURCES.slice();
 if(a.group!==undefined)spec.group=String(a.group);if(a.display==='none')spec.display='none';if(a.tooltip!==undefined)spec.tooltip=String(a.tooltip);
 return spec;
}
// Validate a user override against the spec; returns the accepted value or the default.
export function coerceInput(spec,value){
 if(value===undefined||value===null)return spec.defval;
 switch(spec.type){
  case 'int':case 'float':{let v=Number(value);if(!Number.isFinite(v))return spec.defval;if(spec.type==='int')v=Math.round(v);if(spec.minval!==undefined)v=Math.max(spec.minval,v);if(spec.maxval!==undefined)v=Math.min(spec.maxval,v);if(spec.options&&!spec.options.includes(v))return spec.defval;return v}
  case 'bool':return typeof value==='boolean'?value:value==='true'?true:value==='false'?false:spec.defval;
  case 'color':return isColor(String(value))?String(value).toLowerCase():spec.defval;
  case 'source':return SOURCES.includes(value)?value:spec.defval;
  default:{const v=String(value).slice(0,200);return spec.options&&!spec.options.includes(v)?spec.defval:v}
 }
}
function walk(node,fn){if(!node||typeof node!=='object')return;if(Array.isArray(node)){node.forEach(x=>walk(x,fn));return}fn(node);for(const k of ['body','orelse','e','l','r','c','a','b','idx','items','args','cond'])if(node[k])walk(node[k],fn);if(node.named)for(const v of Object.values(node.named))walk(v,fn)}
// Declared indicator() metadata + input schema, without executing anything.
export function inspectScript(source){
 const ast=parseScript(source);const inputs=[];let meta={title:'Script',shorttitle:'',overlay:false};
 walk(ast.body,node=>{
  if(node.k!=='call')return;
  if(INPUT_PARAMS[node.name]){const spec=inputSpec(node,constEval);if(!inputs.some(x=>x.key===spec.key))inputs.push(spec)}
  if(node.name==='indicator')meta=indicatorMeta(node,constEval);
 });
 return {...meta,inputs};
}
function indicatorMeta(node,valueOf){const a=bindArgs(node,['title','shorttitle','overlay','format','precision','scale','max_bars_back','timeframe','timeframe_gaps','explicit_plot_zorder','max_lines_count','max_labels_count','max_boxes_count'],valueOf);
 return {title:String(a.title??'Script'),shorttitle:String(a.shorttitle??''),overlay:a.overlay===undefined?false:truthy(a.overlay),format:a.format||'price',precision:a.precision===undefined?null:int_(a.precision,'precision'),scale:a.scale||'right'}}
// ---------------------------------------------------------------- runtime
function buildSources(candles){
 const n=candles.length,mk=f=>{const o=new Float64Array(n);for(let i=0;i<n;i++)o[i]=f(candles[i]);return o};
 const src={open:mk(c=>c.open),high:mk(c=>c.high),low:mk(c=>c.low),close:mk(c=>c.close),volume:mk(c=>Number.isFinite(c.volume)?c.volume:NaN),time:mk(c=>(c.realTime??c.time)*1000),bar_index:mk(()=>0)};
 for(let i=0;i<n;i++)src.bar_index[i]=i;
 src.hl2=mk(c=>(c.high+c.low)/2);src.hlc3=mk(c=>(c.high+c.low+c.close)/3);src.ohlc4=mk(c=>(c.open+c.high+c.low+c.close)/4);src.hlcc4=mk(c=>(c.high+c.low+2*c.close)/4);
 return src;
}
const SHAPES={triangleup:'arrowUp',arrowup:'arrowUp',labelup:'arrowUp',triangledown:'arrowDown',arrowdown:'arrowDown',labeldown:'arrowDown',circle:'circle',xcross:'circle',cross:'circle',square:'square',diamond:'square',flag:'square'};
const MAX_MARKERS=400;
/**
 * Run a script. Returns {title, shorttitle, overlay, scale, format, precision, inputs (schema), values (effective input
 * values), plots, hlines, fills, markers, boxes, segments}. Series values are Float64Arrays aligned to `candles`.
 * opts.inputs = {key: value} overrides; opts.styles = {plotIndex: {color, linewidth, visible}}.
 */
export function runScript(source,candles,opts={}){
 const ast=typeof source==='object'&&source?.body?source:parseScript(source);
 const n=candles.length,ctx={n,candles,src:buildSources(candles),realTimes:candles.map(c=>c.realTime??c.time)};
 const vars=new Map(),overrides=opts.inputs||{},styles=opts.styles||{};
 const out={title:'Script',shorttitle:'',overlay:false,scale:'right',format:'price',precision:null,inputs:[],values:{},plots:[],hlines:[],fills:[],markers:[],boxes:[],segments:[],declared:false,draws:0};
 let mask=null; // vectorised if-condition (Float64Array of 0/1) or null
 const ev=node=>{
  switch(node.k){
   case 'lit':return node.v;
   case 'arr':return node.items.map(ev);
   case 'id':{const name=node.name;if(vars.has(name))return vars.get(name);if(name in ctx.src)return ctx.src[name];
    if(name.startsWith('color.')&&PALETTE[name.slice(6)])return PALETTE[name.slice(6)];if(name in CONSTS)return CONSTS[name];
    if(name==='last_bar_index')return n-1;if(name==='ta.obv')return TA.obv(ctx.src.close,ctx.src.volume);if(name==='ta.tr')return TA.tr(ctx.src.high,ctx.src.low,ctx.src.close);
    if(name==='syminfo.mintick')return 0;
    throw new ScriptError(`Variabel atau konstanta belum didukung: ${name}`,node.line||curLine)}
   case 'un':{const v=ev(node.e);if(node.op==='-')return lift1(v,x=>-x);if(node.op==='not')return lift1(v,x=>+!truthy(x));return v}
   case 'bin':{const a=ev(node.l),b=ev(node.r);if(node.op==='+'&&(typeof a==='string'||typeof b==='string'))return String(a)+String(b);
    if((node.op==='=='||node.op==='!=')&&typeof a==='string'&&typeof b==='string')return +((a===b)===(node.op==='=='));return lift2(a,b,BIN[node.op])}
   case 'tern':{const c=ev(node.c);return where(c,ev(node.a),ev(node.b),n)}
   case 'hist':{const v=ev(node.e),k=ev(node.idx);if(!isS(v))return v;if(isS(k)){const o=new Float64Array(n);for(let i=0;i<n;i++){const j=i-Math.round(k[i]);o[i]=j>=0&&j<n?v[j]:NaN}return o}return TA.shift(v,Math.round(toNum(k)))}
   case 'call':return call(node);
  }
  throw new ScriptError('Ekspresi tidak didukung',curLine);
 };
 let curLine=0;
 const evalNamed=(node,params)=>bindArgs(node,params,x=>ev(x));
 function call(node){
  const name=node.name;
  if(INPUT_PARAMS[name]){const spec=inputSpec(node,x=>ev(x));if(!out.inputs.some(x=>x.key===spec.key))out.inputs.push(spec);const v=coerceInput(spec,overrides[spec.key]);out.values[spec.key]=v;return spec.type==='source'?ctx.src[v]:v}
  if(name==='indicator'){Object.assign(out,indicatorMeta(node,x=>ev(x)));out.declared=true;return null}
  if(name==='strategy')throw new ScriptError('strategy() belum didukung di editor skrip; gunakan tab Strategy Tester',node.line);
  if(['plot','hline','fill','plotshape','plotchar','plotarrow','plotzigzag','plotlevels','plotzones','plottrend','plotsmc'].includes(name)){out.draws++;if(mask)throw new ScriptError(`${name}() tidak boleh berada di dalam blok if`,node.line);}
  if(name==='plot'){const a=evalNamed(node,['series','title','color','linewidth','style','trackprice','histbase','offset','join','editable','show_last','display','format','precision']);
   if(a.series&&a.series.tuple)throw new ScriptError('plot() butuh satu seri, bukan tuple. Pecah dengan [a, b, c] = ...',node.line);
   if(a.series===undefined)throw new ScriptError('plot() butuh seri',node.line);
   const idx=out.plots.length,st=styles[idx]||{};let color=a.color,colors=null;if(color instanceof StrSeries){colors=color.v;color=colors.find(Boolean)||'#2962ff'}
   if(typeof color!=='string')color=['#2962ff','#ff9800','#9c27b0','#089981','#f23645'][idx%5];
   if(st.color&&isColor(st.color)){color=st.color;colors=null}
   const lw=st.linewidth?Math.max(1,Math.min(4,int_(st.linewidth,'linewidth'))):a.linewidth===undefined?(a.style==='histogram'||a.style==='columns'?1:2):Math.max(1,Math.min(4,int_(a.linewidth,'linewidth')));
   const values=asSeries(a.series,n).slice();
   out.plots.push({title:String(a.title??`Plot ${idx+1}`),color,colors,linewidth:lw,style:a.style||'line',offset:a.offset===undefined?0:int_(a.offset,'offset'),values,histbase:a.histbase===undefined?0:toNum(a.histbase),display:st.visible===false||a.display==='none'?'none':'all'});
   return {plotRef:idx}}
  if(name==='hline'){const a=evalNamed(node,['price','title','color','linestyle','linewidth','editable','display']);const idx=out.hlines.length;out.hlines.push({price:n_(a.price,'price'),title:String(a.title??''),color:isColor(a.color)?a.color:'#787b86',linestyle:a.linestyle||'dashed',linewidth:a.linewidth===undefined?1:int_(a.linewidth,'linewidth'),display:a.display==='none'?'none':'all'});return {hlineRef:idx}}
  if(name==='fill'){const a=evalNamed(node,['hline1','hline2','color','title','editable','fillgaps','display']);const ref=x=>x&&x.plotRef!==undefined?{type:'plot',index:x.plotRef}:x&&x.hlineRef!==undefined?{type:'hline',index:x.hlineRef}:null;
   const A=ref(a.hline1),B=ref(a.hline2);if(!A||!B)throw new ScriptError('fill() butuh dua hasil plot() atau hline()',node.line);
   let color=a.color,colors=null;if(color instanceof StrSeries){colors=color.v;color=colors.find(Boolean)||'#2962ff33'}out.fills.push({a:A,b:B,color:typeof color==='string'?color:'#2962ff22',colors,title:String(a.title??'')});return null}
  if(name==='plotshape'||name==='plotchar'){const a=evalNamed(node,['series','title','style','location','color','offset','text','textcolor','editable','size','show_last','display','char']);
   const cond=asSeries(a.series,n),loc=a.location||'abovebar',shape=SHAPES[a.style]||(loc==='belowbar'?'arrowUp':'arrowDown');let colors=a.color instanceof StrSeries?a.color.v:null;const color=typeof a.color==='string'?a.color:'#2962ff';
   const list=[];for(let i=0;i<n;i++)if(truthy(cond[i]))list.push({index:i,position:loc==='belowbar'||loc==='bottom'?'belowBar':loc==='absolute'?'inBar':'aboveBar',shape,color:colors?.[i]||color,text:a.text?String(a.text):'',size:a.size||'small'});
   out.markers.push(...list.slice(-MAX_MARKERS));return null}
  if(name==='plotzigzag'){const a=evalNamed(node,['zigzag','color','linewidth','showlabels']);const pts=a.zigzag?.points||[];const color=isColor(a.color)?a.color:'#2962ff',w=a.linewidth===undefined?2:int_(a.linewidth,'linewidth');
   for(let k=1;k<pts.length;k++)out.segments.push({i1:pts[k-1].i,p1:pts[k-1].price,i2:pts[k].i,p2:pts[k].price,color,width:w,style:pts[k].live?'dashed':'solid',extend:'none'});
   if(truthy(a.showlabels??true))for(const p of pts.slice(-60))out.segments.push({i1:p.i,p1:p.price,i2:p.i,p2:p.price,color,width:0,text:(p.type==='H'?'H ':'L ')+'',textOnly:true,labelAt:p.type==='H'?'above':'below'});
   return null}
  if(name==='plotlevels'){const a=evalNamed(node,['levels','rescolor','supcolor','linewidth','showlabels','linestyle']);const lv=a.levels?.levels||[];const w=a.linewidth===undefined?2:int_(a.linewidth,'linewidth');
   for(const l of lv)out.segments.push({i1:l.first,p1:l.price,i2:l.last,p2:l.price,color:l.type==='resistance'?(isColor(a.rescolor)?a.rescolor:'#f23645'):(isColor(a.supcolor)?a.supcolor:'#089981'),width:w,style:a.linestyle||'solid',extend:'right',text:truthy(a.showlabels??true)?`${l.type==='resistance'?'R':'S'} · ${l.touches}x`:'',labelAt:'right'});
   return null}
  if(name==='plotzones'){const a=evalNamed(node,['zones','supplycolor','democolor','showmitigated','maxzones','showlabels']);const zs=a.zones?.zones||[];const show=truthy(a.showmitigated??false),max=a.maxzones===undefined?8:int_(a.maxzones,'maxzones');
   const sup=isColor(a.supplycolor)?a.supplycolor:'#f23645',dem=isColor(a.democolor)?a.democolor:'#089981';let live=0;
   for(const z of zs){if(z.mitigated&&!show)continue;if(!z.mitigated&&live>=max)continue;if(!z.mitigated)live++;const c=z.type==='supply'?sup:dem;
    out.boxes.push({left:z.left,right:z.mitigated?z.end:null,top:z.top,bottom:z.bottom,color:colorNew(c.slice(0,7),z.mitigated?90:80),border:colorNew(c.slice(0,7),z.mitigated?60:20),text:truthy(a.showlabels??true)?`${z.type==='supply'?'Supply':'Demand'} ${z.pattern}${z.mitigated?' · termitigasi':''}`:'',textColor:c.slice(0,7)})}
   return null}
  if(name==='plottrend'){const a=evalNamed(node,['trend','rescolor','supcolor','linewidth','showbreaks']);const t=a.trend||{lines:[],breaks:[]};const w=a.linewidth===undefined?2:int_(a.linewidth,'linewidth');
   const rc=isColor(a.rescolor)?a.rescolor:'#f23645',sc=isColor(a.supcolor)?a.supcolor:'#089981';
   for(const l of t.lines)out.segments.push({i1:l.i1,p1:l.p1,i2:l.i2,p2:l.p2,color:l.type==='resistance'?rc:sc,width:w,style:'solid',extend:'right',text:l.type==='resistance'?'Trendline R':'Trendline S',labelAt:'start'});
   if(truthy(a.showbreaks??true))for(const b of t.breaks)out.markers.push({index:b.i,position:b.dir>0?'belowBar':'aboveBar',shape:b.dir>0?'arrowUp':'arrowDown',color:b.dir>0?sc:rc,text:b.dir>0?'Breakout':'Breakdown',size:'small'});
   return null}
  if(name==='plotsmc'){const a=evalNamed(node,['smc','bullcolor','bearcolor','showstructure','showob','showfvg']);const s=a.smc||{structures:[],obs:[],fvgs:[]};const bull=isColor(a.bullcolor)?a.bullcolor.slice(0,7):'#089981',bear=isColor(a.bearcolor)?a.bearcolor.slice(0,7):'#f23645';
   if(truthy(a.showstructure??true))for(const z of s.structures)out.segments.push({i1:z.i1,p1:z.price,i2:z.i2,p2:z.price,color:z.dir>0?bull:bear,width:1,style:z.label==='CHoCH'?'dashed':'solid',extend:'none',text:z.label,labelAt:z.dir>0?'midAbove':'midBelow'});
   if(truthy(a.showob??true))for(const z of s.obs)out.boxes.push({left:z.left,right:z.end,top:z.top,bottom:z.bottom,color:colorNew(z.dir>0?bull:bear,z.end===null?78:90),border:colorNew(z.dir>0?bull:bear,z.end===null?25:65),text:z.dir>0?'Bull OB':'Bear OB',textColor:z.dir>0?bull:bear});
   if(truthy(a.showfvg??true))for(const z of s.fvgs)out.boxes.push({left:z.left,right:z.end,top:z.top,bottom:z.bottom,color:colorNew(z.dir>0?'#2962ff':'#ff9800',z.end===null?82:92),border:colorNew(z.dir>0?'#2962ff':'#ff9800',z.end===null?55:80),text:'FVG',textColor:z.dir>0?'#5b8cff':'#ff9800'});
   return null}
  const f=FUNCS[name];if(!f){const hint=/^(request|strategy|label|line|box|table|array|matrix|map|str|alert|alertcondition|bgcolor|barcolor|timeframe)\b/.test(name)?' (di luar subset Tradingwise Script)':'';throw new ScriptError(`Fungsi belum didukung: ${name}${hint}`,node.line)}
  try{return f[1](evalNamed(node,f[0]),ctx)}catch(e){if(e instanceof ScriptError)throw e;throw new ScriptError(`${name}(): ${e.message}`,node.line)}
 }
 function assign(name,op,value){
  let v=value;if(op!=='='&&op!==':='){const prev=vars.get(name);if(prev===undefined)throw new ScriptError(`Variabel ${name} belum dideklarasikan`,curLine);v=lift2(prev,value,BIN[op[0]])}
  else if(op===':='&&!vars.has(name))throw new ScriptError(`Variabel ${name} belum dideklarasikan (gunakan = dulu)`,curLine);
  if(mask&&vars.has(name))v=where(mask,v,vars.get(name),n);
  vars.set(name,v);
 }
 function exec(list){for(const s of list){curLine=s.line;
  try{
   if(s.k==='assign'){if(['open','high','low','close','volume','time','bar_index'].includes(s.name))throw new ScriptError(`${s.name} adalah variabel bawaan (read-only)`,s.line);assign(s.name,s.op,ev(s.e))}
   else if(s.k==='tuple'){const v=ev(s.e);const items=v&&v.tuple?v.tuple:Array.isArray(v)?v:null;if(!items)throw new ScriptError('Sisi kanan bukan tuple',s.line);if(items.length<s.names.length)throw new ScriptError(`Tuple hanya punya ${items.length} nilai`,s.line);s.names.forEach((nm,k)=>{if(nm!=='_')assign(nm,'=',items[k])})}
   else if(s.k==='expr')ev(s.e);
   else if(s.k==='if'){const c=asSeries(ev(s.cond),n),prev=mask;const m=new Float64Array(n);for(let i=0;i<n;i++)m[i]=(prev?prev[i]:1)&&truthy(c[i])?1:0;mask=m;exec(s.body);if(s.orelse.length){const e=new Float64Array(n);for(let i=0;i<n;i++)e[i]=(prev?prev[i]:1)&&!truthy(c[i])?1:0;mask=e;exec(s.orelse)}mask=prev}
  }catch(e){if(e instanceof ScriptError)throw e;throw new ScriptError(e.message,s.line)}}}
 exec(ast.body);
 if(!out.draws)throw new ScriptError('Tidak ada output: tambahkan plot(), hline() atau fungsi gambar');
 return out;
}
