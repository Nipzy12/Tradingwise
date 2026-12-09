// Tahap 5 — model Room Trabar (Komunitas Beta) + auth Guest-First.
// JUJUR: repo ini tidak punya signaling server / backend room. Chat & voice P2P
// butuh signaling untuk bertukar SDP/ICE, jadi:
// - Room UI, chat lokal + @mention, dan sinkronisasi simbol/timeframe host→peserta
//   diimplementasikan lewat BroadcastChannel (tab di perangkat yang sama) + struktur
//   pesan yang siap dikirim ke signaling server bila ada.
// - Modul WebRTC hanya menyiapkan RTCPeerConnection + mic on/off; status di UI
//   selalu "Beta — butuh signaling server, belum tersambung" sampai server ada.
// - TIDAK ADA peserta/pesan/aktivitas palsu: peserta hanya "Saya (Guest)" + tab
//   perangkat yang sama yang benar-benar bergabung.
export const ROOM_CHANNEL='tradingwise-room-v1';
export const ROOM_VOICE_STATUS='Beta — butuh signaling server, belum tersambung';
export const ROOM_CHAT_STATUS='Chat lokal (perangkat ini) — butuh signaling server untuk peserta lain';

export function generateRoomCode(random=Math.random){
 const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
 let code='';
 for(let i=0;i<6;i++)code+=alphabet[Math.floor(random()*alphabet.length)];
 return code;
}

export function isValidRoomCode(code){
 return typeof code==='string'&&/^[A-Z0-9]{6}$/.test(code.trim().toUpperCase());
}

export function createRoomState(){
 return {
  room:null, // {code, hostName, symbol, tf, createdAt, isHost}
  participants:[], // [{id, name, isHost, isMe}]
  messages:[], // [{id, author, text, mentions, at}]
  sync:{symbol:null,tf:null},
  voice:{mic:false,connected:false,error:''},
  channelConnected:false,
 };
}

export function createRoom(state,{symbol,tf,hostName='Saya (Guest)',now=()=>Date.now()}={}){
 const code=generateRoomCode();
 const room={code,hostName,symbol:symbol||null,tf:tf||null,createdAt:now(),isHost:true};
 return {
  ...state,
  room,
  participants:[{id:'me',name:hostName,isHost:true,isMe:true}],
  sync:{symbol:room.symbol,tf:room.tf},
  messages:[{id:'sys-'+code,author:'Sistem',text:`Room ${code} dibuat. Bagikan kode ini — peserta di perangkat lain butuh signaling server (belum tersedia).`,mentions:[],at:now(),system:true}],
 };
}

export function joinRoom(state,code,{symbol,tf,now=()=>Date.now()}={}){
 const clean=String(code||'').trim().toUpperCase();
 if(!isValidRoomCode(clean))return {state,error:'Kode room harus 6 karakter (huruf/angka).'};
 const room={code:clean,hostName:'Host',symbol:symbol||null,tf:tf||null,createdAt:now(),isHost:false};
 return {state:{
  ...state,room,
  participants:[{id:'me',name:'Saya (Guest)',isHost:false,isMe:true}],
  sync:{symbol:room.symbol,tf:room.tf},
  messages:[{id:'sys-'+clean,author:'Sistem',text:`Bergabung ke room ${clean} (mode lokal). ${ROOM_CHAT_STATUS}.`,mentions:[],at:now(),system:true}],
 },error:''};
}

export function leaveRoom(state){
 return {...state,room:null,participants:[],messages:[],sync:{symbol:null,tf:null},voice:{mic:false,connected:false,error:''}};
}

// Pesan sinkronisasi host→peserta (siap dikirim via BroadcastChannel / signaling).
export function roomSyncMessage(room,{symbol,tf,now=()=>Date.now()}={}){
 if(!room)return null;
 return {type:'room-sync',code:room.code,symbol:symbol??room.symbol,tf:tf??room.tf,at:now()};
}
export function roomChatMessage(room,{author,text,now=()=>Date.now()}={}){
 if(!room)return null;
 return {type:'room-chat',code:room.code,author,text,at:now()};
}

export function applyRoomMessage(state,message){
 if(!message||!state.room||message.code!==state.room.code)return {state,applied:false};
 if(message.type==='room-sync'){
  const sync={symbol:message.symbol??state.sync.symbol,tf:message.tf??state.sync.tf};
  return {state:{...state,sync},applied:true,changed:sync};
 }
 if(message.type==='room-chat'){
  const {state:next}=addChatMessage(state,{author:message.author||'Peserta',text:message.text||'',at:message.at});
  return {state:next,applied:true};
 }
 return {state,applied:false};
}

// @mention: pecah teks menjadi segmen teks/mention; mention dikenali dari @nama.
export function parseMentions(text){
 const input=String(text||'');
 const segments=[];
 const re=/@([A-Za-z0-9_À-ÿ.-]{1,32})/g;
 let last=0,match;
 while((match=re.exec(input))){
  if(match.index>last)segments.push({type:'text',value:input.slice(last,match.index)});
  segments.push({type:'mention',value:match[1]});
  last=match.index+match[0].length;
 }
 if(last<input.length)segments.push({type:'text',value:input.slice(last)});
 if(!segments.length)segments.push({type:'text',value:''});
 return segments;
}

export function extractMentions(text){
 return parseMentions(text).filter(s=>s.type==='mention').map(s=>s.value);
}

export function addChatMessage(state,{author='Saya (Guest)',text='',at=Date.now(),id}={}){
 const clean=String(text||'').trim().slice(0,500);
 if(!clean)return {state,error:'Pesan kosong.'};
 const message={id:id||`m-${at}-${Math.random().toString(36).slice(2,7)}`,author,text:clean,mentions:extractMentions(clean),at};
 return {state:{...state,messages:[...state.messages,message].slice(-200)},message,error:''};
}

export function mentionsForMe(state,myNames=['Saya','Guest']){
 const names=new Set([...myNames,'all','semua']);
 return state.messages.filter(m=>m.mentions.some(name=>names.has(name)||names.has(name.toLowerCase())));
}

// Voice: hanya state + guard. RTCPeerConnection dibuat oleh UI bila ada signaling;
// tanpa signaling, connected tetap false dan status beta ditampilkan.
export function toggleMic(state){
 if(!state.room)return {state,error:'Buat atau gabung room dulu.'};
 const mic=!state.voice.mic;
 return {state:{...state,voice:{...state.voice,mic,error:mic?ROOM_VOICE_STATUS:''}},mic,error:mic?ROOM_VOICE_STATUS:''};
}
