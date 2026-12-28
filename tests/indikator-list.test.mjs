import test from 'node:test';
import assert from 'node:assert/strict';
import {mountIndicatorUI} from '../src/indicator-ui.js';
import {readFileSync} from 'node:fs';

function fakeRoot(){
 const classes=new Set();let click=null;
 return {innerHTML:'',classes,
  addEventListener:(t,fn)=>{if(t==='click')click=fn},
  querySelector:()=>null,querySelectorAll:()=>[],
  classList:{toggle:(c,on)=>{on?classes.add(c):classes.delete(c)},contains:c=>classes.has(c)},
  click:()=>click({target:{closest:s=>s==='[data-ind-list-toggle]'?{}:null},stopPropagation(){}})};
}
globalThis.CSS={escape:s=>String(s)};
const rows=[1,2,3].map(i=>({instanceId:'i'+i,title:'EMA',label:'EMA '+(i*9),color:'#a78bfa',hidden:false,values:[{v:100+i,color:'#fff'}]}));

test('daftar indikator aktif: pill ^ n di bawah daftar, baris mata/gear/hapus, buka-tutup tersimpan',()=>{
 const store=new Map();globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
 const root=fakeRoot();
 const ui=mountIndicatorUI({root,getState:()=>({customScripts:[],indicators:[]}),dispatch(){},openModal(){},closeModal(){},toast(){},prefs:()=>({favorites:{indicators:[]}}),toggleFavorite(){}});
 ui.renderLegend(rows);
 assert.doesNotMatch(root.innerHTML,/Indikator \(3\)/);
 assert.match(root.innerHTML,/class="ind-list-toggle"[^>]*><span class="ind-list-chev" aria-hidden="true">∧<\/span><span>3<\/span>/);
 assert.ok(root.innerHTML.indexOf('ind-list-body')<root.innerHTML.indexOf('ind-list-toggle'),'pill di bawah daftar');
 assert.equal((root.innerHTML.match(/data-ind-row=/g)||[]).length,3);
 for(const a of ['toggle','settings','remove'])assert.match(root.innerHTML,new RegExp('data-ind-action="'+a+'"'));
 assert.equal(root.classes.has('ind-list-collapsed'),false);
 root.click();
 assert.equal(root.classes.has('ind-list-collapsed'),true);
 assert.equal(store.get('tradingwise-indikator-list-open'),'0');
 // Render ulang (nilai berubah) tidak membuka paksa daftar tertutup.
 ui.renderLegend(rows.map(r=>({...r,values:[{v:200,color:'#fff'}]})));
 assert.equal(root.classes.has('ind-list-collapsed'),true);
 root.click();
 assert.equal(root.classes.has('ind-list-collapsed'),false);
 assert.equal(store.get('tradingwise-indikator-list-open'),'1');
});

test('daftar indikator kosong: tidak ada pill toggle',()=>{
 globalThis.localStorage={getItem:()=>'1',setItem(){}};
 const root=fakeRoot();
 const ui=mountIndicatorUI({root,getState:()=>({customScripts:[],indicators:[]}),dispatch(){},openModal(){},closeModal(){},toast(){},prefs:()=>({favorites:{indicators:[]}}),toggleFavorite(){}});
 ui.renderLegend([]);
 assert.equal(root.innerHTML,'');
});

test('chip indikator kecil rapat gaya Charting, bukan kartu besar full-width',()=>{
 const css=readFileSync(new URL('../src/indicators-pro.css',import.meta.url),'utf8');
 assert.match(css,/\.ind-list-body \.ind-row\.indicator-chip\{box-sizing:border-box;width:fit-content;max-width:min\(70vw,420px\);min-height:28px/);
 assert.match(css,/font-size:13px/);
 assert.doesNotMatch(css,/width:min\(78vw,320px\)/);
 assert.doesNotMatch(css,/\.ind-list-body \.ind-row\.indicator-chip\{min-height:40px\}/);
 assert.match(css,/\.ind-list-body \.ind-act\{width:32px;height:30px\}/);
});
