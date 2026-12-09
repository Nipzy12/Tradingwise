// Jurnal Trading & Win Rate (Tahap 3) — pure, no DOM, no network.
// Satu entri jurnal = satu transaksi yang selesai (Hit TP, Hit SL, Close Manual, ...).
// Sumber: close record dari paper-trading.js (live) dan replay-trading.js (replay).
// Penyimpanan: IndexedDB store 'journal' di hybrid-storage.js (saveJournal/listJournal);
// modul ini hanya menormalisasi entri + menghitung statistik, supaya bisa dites di Node.
export const JOURNAL_SESSIONS=Object.freeze(['live','replay']);
export const JOURNAL_REASONS=Object.freeze({tp:'Hit TP',sl:'Hit SL',manual:'Close Manual',exit:'Keluar',reverse:'Balik Posisi',reselect:'Pilih Ulang'});
export const journalReasonLabel=r=>JOURNAL_REASONS[r]||String(r||'Manual');
// Risk:Reward satu trade: |TP-entry| / |entry-SL| bila keduanya ada; bila hanya SL ada,
// |exit-entry| / |entry-SL|; bila tidak ada SL, null (tidak dihitung di rata-rata RR).
export function tradeRR(t){
 const entry=Number(t?.entry),exit=Number(t?.exit),sl=Number(t?.sl),tp=Number(t?.tp);
 if(!(entry>0)||!Number.isFinite(exit))return null;
 const dir=t?.side==='sell'?-1:1,reward=(exit-entry)*dir;
 if(Number.isFinite(tp)&&tp>0&&Number.isFinite(sl)&&sl>0){
  const risk=Math.abs(entry-sl);if(risk>0)return Math.abs(tp-entry)/risk;
 }
 if(Number.isFinite(sl)&&sl>0){const risk=Math.abs(entry-sl);if(risk>0)return reward/risk}
 return null;
}
// Normalisasi satu close record menjadi entri jurnal. `session` = 'live' | 'replay'.
// id deterministik (sesi + id posisi + waktu tutup) supaya penulisan ulang tidak menduplikasi.
export function journalEntryFromTrade(record,session='live'){
 if(!record||typeof record!=='object')return null;
 const ses=JOURNAL_SESSIONS.includes(session)?session:'live';
 const id=`${ses}:${record.id||'?' }:${record.closedAt||record.time||0}`;
 const entry={
  id,session:ses,symbol:String(record.symbol||''),side:record.side==='sell'?'sell':'buy',
  qty:Number(record.qty??record.lots??0)||0,lots:Number(record.lots??record.qty??0)||0,
  entry:Number(record.entry)||0,exit:Number(record.exit)||0,
  sl:record.sl??null,tp:record.tp??null,pnl:Number(record.pnl)||0,
  reason:record.reason||'manual',openedAt:Number(record.openedAt)||0,
  closedAt:Number(record.closedAt||record.time||0),time:Number(record.closedAt||record.time||0),
  type:record.type||'market',note:String(record.note||''),
 };
 entry.rr=tradeRR(entry);
 return entry;
}
// Statistik dari daftar entri (sudah terfilter bila perlu). Tidak ada angka contoh:
// daftar kosong → total 0, WR 0, profitFactor 0, rata-rata RR null.
export function journalStats(entries){
 const list=Array.isArray(entries)?entries:[];
 let wins=0,losses=0,gp=0,gl=0,net=0,rrSum=0,rrCount=0;
 for(const e of list){
  const pnl=Number(e?.pnl)||0;net+=pnl;
  if(pnl>0){wins++;gp+=pnl}else if(pnl<0){losses++;gl+=-pnl}
  const rr=Number(e?.rr);if(Number.isFinite(rr)){rrSum+=rr;rrCount++}
 }
 const total=list.length;
 return {total,wins,losses,winRate:total?wins/total*100:0,net:Math.round(net*100)/100,
  grossProfit:Math.round(gp*100)/100,grossLoss:Math.round(gl*100)/100,
  profitFactor:gl>0?gp/gl:(gp>0?Infinity:0),
  avgRR:rrCount?rrSum/rrCount:null,avgRRCount:rrCount};
}
export function filterJournal(entries,session='all'){
 const list=Array.isArray(entries)?entries:[];
 if(session==='live'||session==='replay')return list.filter(e=>e.session===session);
 return list;
}
// Gabungkan entri IDB (punya catatan) dengan riwayat akun live + replay yang belum
// tercatat di IDB. Dedup berdasarkan id; entri IDB menang (catatannya dipertahankan).
export function mergeJournalEntries(idbEntries,liveHistory=[],replayHistory=[]){
 const byId=new Map();
 const add=e=>{if(e&&e.id&&!byId.has(e.id))byId.set(e.id,e)};
 for(const e of Array.isArray(idbEntries)?idbEntries:[])add(e);
 for(const h of Array.isArray(liveHistory)?liveHistory:[])add(journalEntryFromTrade(h,'live'));
 for(const h of Array.isArray(replayHistory)?replayHistory:[])add(journalEntryFromTrade(h,'replay'));
 return [...byId.values()].sort((a,b)=>(b.time||b.closedAt||0)-(a.time||a.closedAt||0));
}
