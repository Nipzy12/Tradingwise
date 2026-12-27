// Desktop right sidebar panels (icon rail). Pure data + helpers, shared by app.js, ui-preferences.js and node:test.
// `source` documents where each panel's content comes from; 'none' panels render an honest empty state.
export const RIGHT_PANELS=Object.freeze([
 {id:'watchlist',title:'Watchlist saya',label:'Watchlist & detail simbol',icon:'list',source:'market'},
 {id:'alerts',title:'Alerts',label:'Alerts',icon:'alarm',source:'alerts'},
 {id:'objects',title:'Object Tree',label:'Object tree & data window',icon:'layers',source:'chart'},
 {id:'hotlists',title:'Hotlists',label:'Hotlists: top gainers, losers, paling aktif',icon:'flame',source:'binance-24h'},
 {id:'calendar',title:'Kalender',label:'Kalender ekonomi',icon:'calendar',source:'econ-calendar'},
 {id:'news',title:'Berita',label:'Berita',icon:'news',source:'market-news'},
 {id:'notifications',title:'Notifikasi',label:'Notifikasi & log',icon:'bell',source:'session-log'},
 {id:'signal',title:'Signal',label:'Signal',icon:'signal',source:'signal-engine'},
 {id:'copilot',title:'AI Copilot',label:'AI Copilot (pakai API key sendiri)',icon:'sparkle',source:'byok-ai'}
].map(Object.freeze));
export const RIGHT_PANEL_IDS=Object.freeze(RIGHT_PANELS.map(p=>p.id));
export const DEFAULT_RIGHT_PANEL='watchlist';
export function normalizeRightPanel(id){return RIGHT_PANEL_IDS.includes(id)?id:DEFAULT_RIGHT_PANEL}
export function rightPanel(id){return RIGHT_PANELS.find(p=>p.id===normalizeRightPanel(id))}
export function rightViewId(id){const p=normalizeRightPanel(id);return p==='watchlist'?'watchlistView':p+'View'}
// Arrow-key navigation along the rail, wrapping at both ends.
export function stepRightPanel(id,delta){const i=RIGHT_PANEL_IDS.indexOf(normalizeRightPanel(id)),n=RIGHT_PANEL_IDS.length;return RIGHT_PANEL_IDS[((i+Math.trunc(delta))%n+n)%n]}
// Clicking the active rail button of an open sidebar collapses it (desktop behaviour); any other click opens that panel.
export function railClick({current,target,collapsed}){const next=normalizeRightPanel(target);if(!collapsed&&normalizeRightPanel(current)===next)return {panel:next,collapsed:true};return {panel:next,collapsed:false}}
