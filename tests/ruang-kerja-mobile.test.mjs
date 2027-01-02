import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeWorkspaceState,allWorkspaces,addCustomWorkspace,renameWorkspace,duplicateWorkspace,deleteWorkspace,addWorkspaceWidget,removeWorkspaceWidget,moveWorkspaceWidget,focusWorkspaceWidget,workspaceWidgets,moveWorkspace,isBuiltinWorkspace} from '../src/workspace-model.js';

test('widget default per ruang kerja',()=>{
 const s=normalizeWorkspaceState(null);
 assert.deepEqual(workspaceWidgets(s,'grafik'),['grafik']);
 assert.deepEqual(workspaceWidgets(s,'trading'),['grafik','trade']);
 assert.deepEqual(workspaceWidgets(s,'strategi'),['grafik','editor','signal']);
});
test('tambah/hapus/urutan widget, grafik tidak bisa dihapus, duplikat ditolak',()=>{
 let s=normalizeWorkspaceState(null);
 s=addWorkspaceWidget(s,'grafik','watchlist');
 s=addWorkspaceWidget(s,'grafik','signal');
 assert.deepEqual(workspaceWidgets(s,'grafik'),['grafik','watchlist','signal']);
 s=addWorkspaceWidget(s,'grafik','signal');
 assert.deepEqual(workspaceWidgets(s,'grafik'),['grafik','watchlist','signal']);
 s=moveWorkspaceWidget(s,'grafik','signal',-1);
 assert.deepEqual(workspaceWidgets(s,'grafik'),['grafik','signal','watchlist']);
 assert.equal(moveWorkspaceWidget(s,'grafik','grafik',-1),null);
 s=removeWorkspaceWidget(s,'grafik','watchlist');
 assert.deepEqual(workspaceWidgets(s,'grafik'),['grafik','signal']);
 assert.equal(removeWorkspaceWidget(s,'grafik','grafik'),null);
 assert.equal(addWorkspaceWidget(s,'grafik','ngawur'),null);
});
test('rename builtin+custom, duplikat menyalin widget',()=>{
 let s=normalizeWorkspaceState(null);
 s=addWorkspaceWidget(s,'grafik','news');
 s=renameWorkspace(s,'grafik','Ruang Kerja 1');
 assert.equal(allWorkspaces(s)[0].label,'Ruang Kerja 1');
 s=duplicateWorkspace(s,'grafik');
 const copy=allWorkspaces(s).at(-1);
 assert.equal(copy.label,'Ruang Kerja 1 salinan');
 assert.deepEqual(workspaceWidgets(s,copy.id),['grafik','news']);
 s=renameWorkspace(s,copy.id,'Scalping');
 assert.equal(allWorkspaces(s).at(-1).label,'Scalping');
});
test('hapus ruang: bawaan+custom bisa, tab pindah, terakhir terkunci',()=>{
 let s=normalizeWorkspaceState(null);
 assert.equal(isBuiltinWorkspace('grafik'),true);
 const delBuiltin=deleteWorkspace(s,'grafik');
 assert.deepEqual(allWorkspaces(delBuiltin).map(w=>w.id),['trading','strategi']);
 assert.equal(delBuiltin.tab,'trading');
 s=addCustomWorkspace(s,'Ruang saya');
 const id=s.tab;
 s=deleteWorkspace(s,id);
 assert.deepEqual(allWorkspaces(s).map(w=>w.id),['grafik','trading','strategi']);
 assert.equal(s.tab,'grafik');
 s=deleteWorkspace(s,'grafik');s=deleteWorkspace(s,'trading');
 assert.deepEqual(allWorkspaces(s).map(w=>w.id),['strategi']);
 assert.equal(deleteWorkspace(s,'strategi'),null);
});
test('urutkan ruang kerja lain tersimpan',()=>{
 let s=normalizeWorkspaceState(null);
 s=moveWorkspace(s,'strategi',-1);
 assert.deepEqual(allWorkspaces(s).map(w=>w.id),['grafik','strategi','trading']);
 assert.equal(moveWorkspace(s,'grafik',-1),null);
 const round=normalizeWorkspaceState(JSON.parse(JSON.stringify(s)));
 assert.deepEqual(allWorkspaces(round).map(w=>w.id),['grafik','strategi','trading']);
 s=addCustomWorkspace(round,'Baru');
 assert.equal(allWorkspaces(s).at(-1).label,'Baru');
});
test('ruang baru + fokus widget tersimpan di state',()=>{
 let s=addCustomWorkspace(normalizeWorkspaceState(null),'Ruang saya');
 const id=s.tab;
 s=addWorkspaceWidget(s,id,'signal');
 s=focusWorkspaceWidget(s,id,'signal');
 const round=normalizeWorkspaceState(JSON.parse(JSON.stringify(s)));
 assert.equal(round.tab,id);
 assert.equal(round.focus[id],'signal');
 assert.deepEqual(workspaceWidgets(round,id),['grafik','signal']);
});
test('wiring mobile: pill kiri membuka sheet ruang, struktur kartu',()=>{
 const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
 const css=readFileSync(new URL('../src/charting-replica.css',import.meta.url),'utf8');
 assert.ok(app.includes("bar.querySelector('#v5LayoutBtn').onclick=()=>toggleSheet('workspace')"));
 for(const t of ['Ruang kerja','+ Tambah widget','Ruang kerja baru','Ruang kerja lain','Urutkan','ruang-others','ruang-w-sub','ruang-check','moveWorkspace'])assert.ok(app.includes(t),t);
 assert.ok(css.includes('.v5-sheet.ruang-sheet'));
 assert.ok(css.includes('border-radius:20px 20px 0 0'));
 assert.ok(css.includes('max-height:60dvh'),'sheet kompak maks 60dvh');
 assert.ok(!app.includes('🔒'),'tanpa logo kunci di UI');
 assert.ok(!css.includes('ruang-lock'),'tanpa CSS kunci');
});

test('tombol hapus ruang selalu tampil di kartu aktif, nonaktif bila terakhir',()=>{
 const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
 assert.match(app,/ruang-del-btn/);
 assert.match(app,/Ruang kerja terakhir tidak bisa dihapus/);
 assert.doesNotMatch(app,/active\.builtin\?'':.*data-ruang="del:/);
});
