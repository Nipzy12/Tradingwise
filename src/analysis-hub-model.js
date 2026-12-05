// Mobile chart toolbar and "Pusat analisa" sheet. Every item maps to an existing app handler.
// Items that do not exist in Tradingwise are not listed (no fake Finansial/Prakiraan/Publish).
export const MOBILE_TOOLBAR=[
 {action:'drawing',label:'Alat gambar',icon:'pencil'},
 {action:'paper',label:'Trading simulasi',icon:'paper'},
 {action:'analysis',label:'Pusat analisa',icon:'more'},
 {action:'undoBtn',label:'Undo',icon:'undo',divider:true},
 {action:'redoBtn',label:'Redo',icon:'redo'},
 {action:'focus',label:'Fullscreen',icon:'max'},
 {action:'cameraBtn',label:'Snapshot / ekspor chart',icon:'camera'}
];
// Controls that used to sit in the mobile toolbar and now live only in the sheet.
export const MOVED_TO_HUB=['chartSettingsBtn','chartTypeBtn','alertBtn','replayBtn'];

export const HUB_LAYOUT=[
 {id:'chartSettingsBtn',label:'Pengaturan chart',icon:'settings'},
 {id:'saveBtn',label:'Simpan',icon:'save'},
 {id:'import',label:'Buka',icon:'download'},
 {id:'exportWorkspace',label:'Ekspor',icon:'upload'},
 {id:'favorites',label:'Kelola favorit',icon:'star'},
 {id:'themeBtn',label:'Tema',icon:'moon'}
];
export const HUB_BROKER={id:'broker',label:'Trading dengan broker anda',sub:'Hubungkan cTrader · data akun baca saja, order nyata belum didukung',icon:'paper'};
export const HUB_SECTIONS=[
 {title:'Peralatan',items:[
  {id:'indicatorsBtn',label:'Indikator',icon:'activity'},
  {id:'compareBtn',label:'Bandingkan',icon:'compare'},
  {id:'alertBtn',label:'Peringatan',icon:'alarm'},
  {id:'replayBtn',label:'Putar Ulang Bar',icon:'rewind'},
  {id:'chartTypeBtn',label:'Tipe chart',icon:'candles'},
  {id:'objects',label:'Pohon Objek',icon:'layers'},
  {id:'drawing',label:'Drawing Studio',icon:'pencil'},
  {id:'paper',label:'Trading simulasi',icon:'paper'}
 ]},
 {title:'Info',items:[
  {id:'symbolDetail',label:'Detail simbol',icon:'info'},
  {id:'technical',label:'Teknikal',icon:'chart'}
 ]},
 {title:'Lainnya',items:[
  {id:'pine',label:'Editor Skrip',icon:'text'},
  {id:'tester',label:'Strategy Tester',icon:'chart'},
  {id:'toolstrip',label:'Toolbar drawing favorit',icon:'grid'},
  {id:'infoBtn',label:'Tentang Tradingwise',icon:'compass'}
 ]}
];
export function hubItemIds(){return [...HUB_LAYOUT.map(i=>i.id),HUB_BROKER.id,...HUB_SECTIONS.flatMap(s=>s.items.map(i=>i.id))]}
export function toolbarActions(){return MOBILE_TOOLBAR.map(i=>i.action)}
