import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {formatWinRate,wrBadge} from '../src/signal-engine.js';
import {paperLevelSummary,parseLevel} from '../src/paper-level-summary.js';

test('formatWinRate: WR 68% (34/50) dan "Belum ada sampel" saat total 0',()=>{
 assert.equal(formatWinRate({winRate:68,wins:34,total:50}),'WR 68% (34/50)');
 assert.equal(formatWinRate({wr:66.7,wins:2,total:3}),'WR 66.7% (2/3)');
 assert.equal(formatWinRate({wins:1,total:3}),'WR 33.3% (1/3)'); // snapshot lama tanpa wr
 assert.equal(formatWinRate({total:0}),'Belum ada sampel');
 assert.equal(formatWinRate(null),'Belum ada sampel');
 assert.equal(formatWinRate(undefined),'Belum ada sampel');
 const b=wrBadge({winRate:68,wins:34,total:50,rr:'1:2'});
 assert.equal(typeof b.text,'string');
 assert.equal(b.text,'WR 68% (34/50) • RR 1:2');
 assert.ok(!String(b.text).includes('[object Object]'));
});

test('paperLevelSummary: kosong / null = Belum diatur, tidak dihitung terhadap 0',()=>{
 const base={price:3780.11,qty:0.01,side:'buy',tick:0.01,pnlAt:()=>0};
 assert.equal(paperLevelSummary({...base,tp:'',sl:''}),'TP: Belum diatur • SL: Belum diatur');
 assert.equal(paperLevelSummary({...base,tp:null,sl:undefined}),'TP: Belum diatur • SL: Belum diatur');
 const one=paperLevelSummary({...base,tp:'3790.11',sl:'',pnlAt:l=>(l-3780.11)*0.01});
 assert.match(one,/^TP: \+1000 poin · \+\$0\.10 • SL: Belum diatur$/);
 const sl=paperLevelSummary({...base,tp:'',sl:'3770.11',pnlAt:l=>(l-3780.11)*0.01});
 assert.match(sl,/^TP: Belum diatur • SL: −1000 poin · −\$0\.10$/);
 assert.ok(!/378011/.test(paperLevelSummary({...base,tp:'',sl:''})));
 // tanpa harga live: tetap jujur, tidak ada angka poin palsu
 assert.equal(paperLevelSummary({price:null,qty:0.01,tp:'',sl:''}),'TP: Belum diatur • SL: Belum diatur');
 assert.equal(parseLevel(' '),null);assert.equal(parseLevel('0'),null);assert.equal(parseLevel('12,5'),12.5);
});

test('markup hotfix: catatan developer & nama provider hilang dari halaman mobile',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 for(const bad of ['bukan forum atau media sosial','Semua data di atas berasal','butuh signaling server','(Biquote + Forex Factory)','Binance Spot 24 jam','Kosong = 0','Hanya Bahasa Indonesia yang diterjemahkan','Notifikasi push membutuhkan service worker','Hapus akun server hanya tersedia bila'])
  assert.ok(!html.includes(bad),'masih ada: '+bad);
 assert.ok(html.includes('Jadwal rilis berita ekonomi minggu ini'));
 assert.ok(html.includes('Pergerakan aset kripto teraktif 24 jam'));
 assert.ok(html.includes('id="mobileLoginPill"'));
 const menu=html.slice(html.indexOf('id="mobileMenuPage"'),html.indexOf('id="mobileSettingsPage"'));
 for(const act of ['saveBtn','exportWorkspace','import'])assert.ok(!menu.includes('data-mobile-menu-action="'+act+'"'),'duplikat '+act);
 assert.ok(menu.includes('data-mobile-menu-action="backup"'));
});
