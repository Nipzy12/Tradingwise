// Session notification log for the desktop Notifications panel.
// Only records events the app actually produced: local price-alert triggers, server SMC alert events,
// market connection changes and data errors. Kept in memory for the current tab session.
export const NOTIFICATION_KINDS=Object.freeze(['alert','server','connection','system']);
export const NOTIFICATION_LEVELS=Object.freeze(['info','success','warning','error']);

export function createNotificationLog({limit=150,now=()=>Date.now()}={}){
 let items=[],seq=0,unread=0;
 return {
  push(entry={}){
   const kind=NOTIFICATION_KINDS.includes(entry.kind)?entry.kind:'system';
   const level=NOTIFICATION_LEVELS.includes(entry.level)?entry.level:'info';
   const title=String(entry.title||'').slice(0,160);if(!title)return null;
   const detail=String(entry.detail||'').slice(0,300);
   const key=entry.key?String(entry.key):'';
   if(key&&items.some(x=>x.key===key))return null; // e.g. the same server event loaded twice
   const head=items[0];
   if(head&&head.kind===kind&&head.title===title&&head.detail===detail)return null; // collapse immediate repeats
   const item={id:++seq,kind,level,title,detail,key,time:Number.isFinite(entry.time)?entry.time:now(),read:false};
   items=[item,...items].slice(0,limit);unread=items.filter(x=>!x.read).length;return item;
  },
  list(kind='all'){return kind==='all'?[...items]:items.filter(x=>x.kind===kind)},
  markAllRead(){items=items.map(x=>({...x,read:true}));unread=0},
  clear(){items=[];unread=0},
  get unread(){return unread},
  get size(){return items.length}
 };
}

// Turn a market stream status change into a log entry. Transient 'connecting' states are ignored.
export function connectionEvent(previous,next,{provider='',symbol='',reason=''}={}){
 if(previous===next)return null;
 const label=[provider,symbol].filter(Boolean).join(' · ');
 if(next==='connected')return {kind:'connection',level:'success',title:'Stream terhubung',detail:label};
 if(next==='reconnecting'&&previous==='connected')return {kind:'connection',level:'warning',title:'Stream terputus, menyambung ulang',detail:[label,reason].filter(Boolean).join(' · ')};
 if(next==='reconnecting'&&previous!=='reconnecting')return {kind:'connection',level:'warning',title:'Stream belum tersambung, mencoba lagi',detail:[label,reason].filter(Boolean).join(' · ')};
 if(next==='error')return {kind:'connection',level:'error',title:'Stream error',detail:[label,reason].filter(Boolean).join(' · ')};
 return null;
}
