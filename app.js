/* =====================================================================
   CARAVEL — paper trading on live crypto prices
   Fleet × Meridian redesign (Dec 2026): phone-first, liquid glass dock,
   swipe-open side drawer, Home · Perps · League · Profile.
   Live data: Binance public REST + WebSocket; coins Binance doesn't list come from Gate.io's public API. Account: localStorage "nova.v1"
   (same key and shape as before, so saved accounts and cloud sync carry over).
   ===================================================================== */
'use strict';
const LC = window.LightweightCharts;
const FEE = 0.001, FEE_PERP = 0.0005, MMR = 0.005, MAX_LEV = 40, START_CASH = 10000;
const DEFAULT_WATCH = ['BTCUSDT','ETHUSDT','SOLUSDT','BNBUSDT','XRPUSDT','ADAUSDT','DOGEUSDT','AVAXUSDT','LINKUSDT','DOTUSDT'];
const NAMES = {BTC:'Bitcoin',ETH:'Ethereum',SOL:'Solana',BNB:'BNB',XRP:'XRP',ADA:'Cardano',DOGE:'Dogecoin',AVAX:'Avalanche',LINK:'Chainlink',DOT:'Polkadot',LTC:'Litecoin',TRX:'TRON',PEPE:'Pepe',SUI:'Sui',TON:'Toncoin',SHIB:'Shiba Inu',NEAR:'NEAR',APT:'Aptos',ARB:'Arbitrum',OP:'Optimism',UNI:'Uniswap',ATOM:'Cosmos',POL:'Polygon',BCH:'Bitcoin Cash',ETC:'Ethereum Classic',FIL:'Filecoin',INJ:'Injective',WIF:'dogwifhat',BONK:'Bonk',FET:'Fetch.ai',RENDER:'Render',AAVE:'Aave',HBAR:'Hedera',XLM:'Stellar',ICP:'Internet Computer',SEI:'Sei',TIA:'Celestia',ENA:'Ethena',TAO:'Bittensor',ONDO:'Ondo',HYPE:'Hyperliquid',TRUMP:'Official Trump',FDUSD:'First Digital USD',USDC:'USD Coin'};
const REST = ['https://api.binance.com','https://data-api.binance.vision'];
const WSS = ['wss://stream.binance.com:9443','wss://data-stream.binance.vision'];
const FAPI = 'https://fapi.binance.com';
// Second source for the coins Binance doesn't list (public API, no key, allows browser calls)
const GATE = 'https://api.gateio.ws/api/v4', GWS = 'wss://api.gateio.ws/ws/v4/';
const GMIN_VOL = 1e4;      // skip Gate.io coins that trade less than $10k a day: their prices aren't reliable
// Coins you can trade with leverage here, and the most leverage each allows
const PERPS = ['BTC','ETH','SOL','XRP','DOGE','BNB','SUI','ADA','LINK','AVAX','LTC','TON','PEPE','NEAR','APT','ARB','OP','WIF','DOT','TRX','ENA','AAVE'];
const LEVCAP = {BTC:40, ETH:25, SOL:20, XRP:20, DOGE:20, BNB:20};
const levCap = a => LEVCAP[a] || 10;
const STABLE = /^(USDC|FDUSD|TUSD|USDP|DAI|EUR|EURI|BUSD|USD1|XUSD|BFUSD|AEUR|PAXG|WBTC|WBETH)$/;
const G = '#3dd68c', R = '#ff6b6b';
let ACC = '#efc458';  // accent colour, chosen in Appearance

/* ---------------- Utilities ---------------- */
const $ = s => document.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const base = s => s.replace(/USDT$/, '');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function prec(p){ p = Math.abs(+p); if (p >= 100) return 2; if (p >= 1) return 4; if (p >= 0.01) return 5; return 8; }
const nf = (v, d) => (+v).toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d});
const fmtP = p => (p == null || isNaN(p)) ? '—' : nf(p, prec(p));
const fmtQ = q => (q == null || isNaN(q)) ? '—' : (+q).toLocaleString('en-US', {maximumFractionDigits: q >= 1000 ? 2 : q >= 1 ? 4 : 8});
const fmtUSD = v => (v == null || isNaN(v)) ? '—' : (v < 0 ? '-$' : '$') + nf(Math.abs(v), 2);
const fmtSigned = v => (v >= 0 ? '+' : '-') + '$' + nf(Math.abs(v), 2);
const fmtPct = v => (v == null || isNaN(v)) ? '—' : (v >= 0 ? '+' : '') + nf(v, 2) + '%';
function fmtBig(v){ v = +v; const a = Math.abs(v); if (a >= 1e9) return nf(v / 1e9, 2) + 'B'; if (a >= 1e6) return nf(v / 1e6, 2) + 'M'; if (a >= 1e3) return nf(v / 1e3, 1) + 'K'; return nf(v, 0); }
const fmtTime = ts => new Date(ts).toLocaleString('en-GB', {day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'});
const fmtDay = ts => new Date(ts).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'});
const cls = v => v >= 0 ? 'up' : 'down';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const nameOf = a => NAMES[a] || GMETA.n[a] || a;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const T = ms => Math.floor(ms / 1000) - new Date(ms).getTimezoneOffset() * 60;  // chart shows local time
const ICON = {
  fx: '<svg viewBox="0 0 24 24"><path d="M14 4h-1.5A2.5 2.5 0 0 0 10 6.5V20M7 10h6"/><path d="m15 12 5 6m0-6-5 6"/></svg>',
  pencil: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeoff: '<svg viewBox="0 0 24 24"><path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7c1.7 0 3.2-.5 4.5-1.2"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
  brush: '<svg viewBox="0 0 24 24"><path d="M9.5 14.5 19 5a2 2 0 0 1 2.8 2.8l-9.5 9.5"/><path d="M7.5 14.5c-2 0-3.5 1.6-3.5 3.5 0 1.2-.7 2-2 2.5 1 .8 2.6 1.5 4.5 1.5 2.8 0 4.5-2 4.5-4.5a3 3 0 0 0-3.5-3z"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 15V3m0 0-4 4m4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>',
  repeat: '<svg viewBox="0 0 24 24"><path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/></svg>',
  limit: '<svg viewBox="0 0 24 24"><path d="M3 12h4l3-7 4 14 3-7h4"/></svg>',
  candle: '<svg viewBox="0 0 24 24"><path d="M7 3v4m0 10v4m10-18v6m0 8v4"/><rect x="4.5" y="7" width="5" height="10" rx="1"/><rect x="14.5" y="9" width="5" height="8" rx="1"/></svg>',
  line: '<svg viewBox="0 0 24 24"><path d="m3 17 6-6 4 4 8-8"/></svg>',
  buy: '<svg viewBox="0 0 24 24"><path d="M12 19V5m0 0-6 6m6-6 6 6"/></svg>',
  sell: '<svg viewBox="0 0 24 24"><path d="M12 5v14m0 0-6-6m6 6 6-6"/></svg>',
  arrow: '<svg viewBox="0 0 24 24"><path d="M5 12h14m0 0-6-6m6 6-6 6"/></svg>',
  del: '<svg viewBox="0 0 24 24"><path d="M21 5H9l-6 7 6 7h12z"/><path d="m16 9-5 6m0-6 5 6"/></svg>',
  stats: '<svg viewBox="0 0 24 24"><path d="M4 20V10m6 10V4m6 16v-7m6 7H2"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  list: '<svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg>',
  cloud: '<svg viewBox="0 0 24 24"><path d="M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 10 4 4 0 0 1 18 18z"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  chart: '<svg viewBox="0 0 24 24"><path d="M3 3v18h18"/><path d="m7 14 4-4 3 3 5-6"/></svg>',
  help: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  wallet: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="14" rx="3"/><path d="M16 13h2M3 10h18"/></svg>',
  bolt: '<svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
  trophy: '<svg viewBox="0 0 24 24"><path d="M8 21h8M12 17v4M7 4h10v4a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  link: '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
  cal: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/></svg>',
  reset: '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
  note: '<svg viewBox="0 0 24 24"><path d="M4 4h16v12l-4 4H4z"/><path d="M16 20v-4h4M8 9h8M8 13h5"/></svg>',
};

/* iPhone home-screen app: make the app fill the whole screen (else a strip is left under the dock) */
if (navigator.standalone){
  const fixH = () => { const h = innerWidth < innerHeight && innerHeight < screen.height ? screen.height + 'px' : ''; document.documentElement.style.height = document.body.style.height = h; };
  fixH(); addEventListener('resize', fixH); addEventListener('orientationchange', () => setTimeout(fixH, 300));
}
/* ---------------- Toasts & sheets (cloud.js uses toast/openModal/closeModal) ---------------- */
/* Notifications (option D):
   - trade events, warnings and errors: a glass banner at the top (icon, title, detail, timer line)
   - quick confirmations and anything with Undo: a white pill just above the dock, under your thumb
   One of each at a time. The first " · " part is the title, the rest the detail line. Tap or swipe away to dismiss. */
const NT_IC = {ok: '<path d="M6 12.5l4 4 8-9"/>', err: '<path d="M7 7l10 10M17 7 7 17"/>', warn: '<path d="M12 7v6M12 17h.01"/>', '': '<path d="M12 8h.01M12 11v6"/>'};
function toast(msg, type = ''){
  msg = String(msg);
  const act = (msg.match(/<button[^>]*class="tundo"[\s\S]*?<\/button>/) || [''])[0];
  const text = msg.replace(act, '').trim();
  const snack = !!act || (type === 'ok' && !text.includes(' · '));
  const box = $(snack ? '#snack' : '#toasts');
  const old = box.firstElementChild; if (old){ clearTimeout(old._t); old.remove(); }
  const el = document.createElement('div'), dur = act ? 5000 : snack ? 2600 : 4200;
  el.setAttribute('role', type === 'err' ? 'alert' : 'status');
  if (snack){ el.className = 'snk'; el.innerHTML = `<span class="snk-t">${text.replace(' · ', ' ')}</span>${act}`; }
  else {
    const parts = text.split(' · ');
    el.className = 'nt glass ' + type; el.style.setProperty('--d', dur + 'ms');
    el.innerHTML = `<span class="nt-ic"><svg viewBox="0 0 24 24">${NT_IC[type] ?? NT_IC['']}</svg></span><span class="nt-t"><b>${parts[0]}</b>${parts.length > 1 ? `<small>${parts.slice(1).join(' · ')}</small>` : ''}</span><i class="nt-bar"></i>`;
  }
  box.appendChild(el);
  if (type === 'err') haptic(20); else if (!snack) haptic(8);
  const bye = () => { if (el.classList.contains('out')) return; clearTimeout(el._t); el.classList.add('out'); setTimeout(() => el.remove(), 380); };
  el._t = setTimeout(bye, dur);
  let y0 = null;
  el.addEventListener('pointerdown', e => { y0 = e.clientY; });
  el.addEventListener('pointerup', e => { if (y0 == null) return; const dy = e.clientY - y0; y0 = null;
    if ((snack ? dy > 20 : dy < -20) || (!e.target.closest('button') && Math.abs(dy) < 6)) bye(); });
}
let HAP_EL = null;
function haptic(ms = 8){
  try {
    if (S.look.hap === false) return;
    if (navigator.vibrate) return navigator.vibrate(ms);
    // iPhone: Safari has no vibrate(), but tapping a native switch gives a light tap (iOS 18 and later)
    if (!HAP_EL){ HAP_EL = document.createElement('label'); HAP_EL.setAttribute('aria-hidden', 'true'); HAP_EL.style.cssText = 'position:fixed;left:-99px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
      HAP_EL.innerHTML = '<input type="checkbox" switch tabindex="-1">'; document.body.appendChild(HAP_EL); }
    HAP_EL.click();
  } catch {}
}

const LAYERS = [];  // open pages and sheets, top last
function layerChanged(){ document.body.classList.toggle('layer-open', LAYERS.length > 0); document.body.classList.toggle('page-open', LAYERS.some(l => l.kind === 'page')); }
function openSheet(html, {full = false, lock = false, cls: extra = '', onMount, onClose} = {}){
  const w = document.createElement('div');
  w.className = 'sheet-wrap';
  w.innerHTML = `<div class="sheet-bg"></div><div class="sheet${full ? ' full' : ''} ${extra}" role="dialog" aria-modal="true">${full ? '' : '<div class="grab"></div>'}${html}</div>`;
  const L = {el: w, kind: 'sheet', lock, onClose};
  w.addEventListener('click', e => {
    if (e.target.classList.contains('sheet-bg') && !L.lock) closeLayer(L);
    else if (e.target.closest('[data-close]')) closeLayer(L);
  });
  if (!full) sheetDrag(w.querySelector('.sheet'), () => !L.lock && closeLayer(L));
  $('#layers').appendChild(w); LAYERS.push(L); layerChanged();
  requestAnimationFrame(() => requestAnimationFrame(() => w.classList.add('in')));
  onMount && onMount(w, L);
  return L;
}
function openPage(html, {onMount, onClose} = {}){
  const w = document.createElement('div');
  w.className = 'page';
  w.innerHTML = `<div class="pg">${html}</div>`;
  const L = {el: w, kind: 'page', onClose};
  w.addEventListener('click', e => { if (e.target.closest('[data-back]')) closeLayer(L); });
  pageSwipeBack(w.firstElementChild, () => closeLayer(L));
  $('#layers').appendChild(w); LAYERS.push(L); layerChanged();
  requestAnimationFrame(() => requestAnimationFrame(() => w.classList.add('in')));
  onMount && onMount(w, L);
  return L;
}
function closeLayer(L = LAYERS[LAYERS.length - 1]){
  if (!L || L.closing) return;
  L.closing = true;
  const i = LAYERS.indexOf(L); if (i >= 0) LAYERS.splice(i, 1);
  layerChanged();
  L.el.classList.add('out'); L.el.classList.remove('in');
  try { L.onClose && L.onClose(); } catch (e){ console.warn(e); }
  setTimeout(() => L.el.remove(), 360);
  if (!LAYERS.length) setTimeout(() => { if (!LAYERS.length) renderAll(); }, 380);  // after the slide-out, so it stays smooth
}
const topLayer = () => LAYERS[LAYERS.length - 1];
// Drag a sheet down to dismiss it
function sheetDrag(sheet, close){
  let y0 = null, dy = 0;
  sheet.addEventListener('touchstart', e => { if (sheet.scrollTop > 0 || e.target.closest('input,textarea,.slide,.pad,.levrow')) return; y0 = e.touches[0].clientY; dy = 0; }, {passive: true});
  sheet.addEventListener('touchmove', e => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); sheet.style.transition = 'none'; sheet.style.transform = `translateY(${dy}px)`; }, {passive: true});
  sheet.addEventListener('touchend', () => { if (y0 == null) return; y0 = null; sheet.style.transition = ''; sheet.style.transform = ''; if (dy > 110) close(); });
}
// Swipe from the left edge of a page to go back
function pageSwipeBack(pg, close){
  let x0 = null, dx = 0, y0 = 0, on = false;
  pg.addEventListener('touchstart', e => { const t = e.touches[0]; if (t.clientX - pg.getBoundingClientRect().left > 28) return; x0 = t.clientX; y0 = t.clientY; dx = 0; on = false; }, {passive: true});
  pg.addEventListener('touchmove', e => { if (x0 == null) return; const t = e.touches[0]; dx = Math.max(0, t.clientX - x0);
    if (!on && Math.abs(t.clientY - y0) > 24 && dx < 12){ x0 = null; return; }
    if (dx > 8) on = true; if (on){ pg.style.transition = 'none'; pg.style.transform = `translateX(${dx}px)`; behind(dx / pg.clientWidth); } }, {passive: true});
  pg.addEventListener('touchend', () => { if (x0 == null) return; x0 = null; pg.style.transition = ''; pg.style.transform = ''; behind(null); if (on && dx > 90) close(); });
  // the screen underneath follows the finger, like iOS
  const behind = f => { if (LAYERS.filter(l => l.kind === 'page').length !== 1) return; const v = $('#views');
    if (f == null){ v.style.transition = ''; v.style.transform = ''; } else { v.style.transition = 'none'; v.style.transform = `translateX(${(-24 + 24 * Math.min(1, f)).toFixed(2)}%)`; } };
}
// Modal API kept for cloud.js (account & sync sheet, data conflict question)
let MODAL = null;
function openModal(html, onMount){
  closeModal();
  MODAL = openSheet(html, {onMount: w => onMount && onMount(w), onClose: () => { MODAL = null; }});
  return MODAL.el;
}
function closeModal(){ if (MODAL) closeLayer(MODAL); MODAL = null; }

/* ---------------- Saved state ---------------- */
const STORE = 'nova.v1';
/* ---------- Appearance (backgrounds, accent, chart look, Home layout, text, sounds) ---------- */
const LOOK_DEF = () => ({bg: 'glow', acc: 'gold', line: 'area', candle: 'candles', w: 2, lcol: 'white', grid: true, cs: 'classic',
  home: [['cash', true], ['league', true], ['alloc', true], ['tokens', true], ['perps', true], ['mood', true], ['watch', true]], hide: false,
  banLive: false, ring: true, fs: 'M', dense: false, snd: 'soft', hap: true});
const ACCENTS = {gold: ['Gold', '#efc458', '#f7d57a'], mint: ['Mint', '#5ee6b0', '#8ff0c9'], ice: ['Ice', '#7cc4ff', '#a9d8ff'], violet: ['Violet', '#b49bff', '#cdbdff'], rose: ['Rose', '#ff8fb1', '#ffb3c9'], white: ['White', '#f5f5f7', '#ffffff']};
const BGS = Object.assign({}, window.CaravelBG ? CaravelBG.scenes : {}, {none: 'Pure black'});
const CANDLE_SETS = {classic: ['Green / red', '#3dd68c', '#ff6b6b'], cb: ['Blue / orange', '#4ea4ff', '#ff9f40'], mono: ['Mono', '#f5f5f7', '#5c5c61'], hollow: ['Hollow', '#3dd68c', '#ff6b6b']};
const HOME_BLOCKS = {cash: 'Cash & perps cards', league: 'League', alloc: 'Allocation bar', tokens: 'Your tokens', perps: 'Open perps', mood: 'Market mood', watch: 'Watchlist'};
const FS = {S: .92, M: 1, L: 1.08, XL: 1.16};
function applyLook(){
  const L = S.look, a = ACCENTS[L.acc] || ACCENTS.gold, root = document.documentElement.style, b = document.body;
  ACC = a[1]; root.setProperty('--acc', a[1]); root.setProperty('--acc2', a[2]);
  try { ALC[0] = ACC; } catch {}
  if (!BGS[L.bg]) L.bg = 'none';
  window.CaravelBG && CaravelBG.set(L.bg, ACC);
  root.setProperty('--fs', FS[L.fs] || 1);
  b.classList.toggle('dense', !!L.dense); b.classList.toggle('no-ring', !L.ring);
}

const defaultState = () => ({
  cash: START_CASH, holdings: {}, orders: [], history: [], alerts: [], alertLog: [], drawings: {},
  watch: [...DEFAULT_WATCH], symbol: 'BTCUSDT', interval: '1h',
  studies: [{id: 's-ema20', type: 'ema', p: {len: 20}, color: '#f5b041', on: true}, {id: 's-ema50', type: 'ema', p: {len: 50}, color: '#5dade2', on: true}, {id: 's-vol', type: 'vol', p: {}, color: '#9aa4b2', on: true}],
  osc: {id: 'osc', type: 'rsi', p: {len: 14}, color: '#a78bfa', on: true},
  ctype: 'line', scale: 'normal', theme: 'dark', positions: [], mode: 'spot', lev: 10, eqHist: [], pnlRange: '1D',
  smart: [], streak: {n: 0, last: '', best: 0}, badges: [], league: [], calm: false,
  recurring: [], notes: {}, mini: {ema20: false, ema50: false, bb: false, vol: false}, recent: [], range: '1D', sound: true,
  look: {}
});
let S;
try { S = Object.assign(defaultState(), JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { S = defaultState(); }
(function migrate(){
  for (const k of ['positions', 'eqHist', 'league', 'orders', 'history', 'recurring', 'watch', 'badges', 'smart']) if (!Array.isArray(S[k])) S[k] = [];
  if (!S.holdings || typeof S.holdings !== 'object') S.holdings = {};
  if (!S.notes || typeof S.notes !== 'object' || Array.isArray(S.notes)) S.notes = {};
  if (!S.mini || typeof S.mini !== 'object') S.mini = defaultState().mini;
  if (!Array.isArray(S.recent)) S.recent = [];
  if (!S.drawings || typeof S.drawings !== 'object' || Array.isArray(S.drawings)) S.drawings = {};
  if (!['Live', '1H', '1D', '1W', '1M', '1Y'].includes(S.range)) S.range = '1D';
  if (!['Live', '1D', '1W', '1M', 'All'].includes(S.pnlRange)) S.pnlRange = '1D';
  if (!S.watch.length) S.watch = [...DEFAULT_WATCH];
  S.orders = S.orders.filter(o => !o.oco); // spot TP / SL was removed (perps only)
  // positions on the same coin and side used to stay separate: join them
  S.positions = S.positions.reduce((out, p) => { const o = out.find(x => x.sym === p.sym && x.side === p.side);
    if (o) mergeInto(o, p); else out.push(p); return out; }, []);
  S.lev = clamp(Math.round(+S.lev) || 10, 1, MAX_LEV);
  S.look = Object.assign(LOOK_DEF(), S.look && typeof S.look === 'object' ? S.look : {});
  if (S.look.bgv !== 2){ S.look.bg = 'glow'; S.look.bgv = 2; }  // the first set of backgrounds was replaced
  if (!Array.isArray(S.look.home)) S.look.home = LOOK_DEF().home;
  for (const k of LOOK_DEF().home.map(x => x[0])) if (!S.look.home.some(x => x[0] === k)) S.look.home.push([k, true]);
  if (S.sound === false && !S.look.sndSet){ S.look.snd = 'off'; S.look.sndSet = true; }
  if (!S.profile) S.profile = {name: 'Trader', handle: 'caravel', emoji: ''};
  const pr = S.profile;
  pr.name = pr.name || 'Trader'; pr.handle = pr.handle || 'caravel';
  pr.bio = pr.bio || ''; pr.loc = pr.loc || ''; pr.link = pr.link || ''; pr.coins = Array.isArray(pr.coins) ? pr.coins : [];
  if (!pr.joined){ const ts = [Date.now(), ...S.history.map(h => h.ts), ...(S.eqHist[0] ? [S.eqHist[0][0]] : [])]; pr.joined = Math.min(...ts); }
})();
applyLook();
function save(){
  try { localStorage.setItem(STORE, JSON.stringify(S)); }
  catch { toast('Your browser storage is full. Try a smaller profile picture.', 'err'); }
}
const freshAccount = () => !S.history.length && !S.positions.length && !Object.keys(S.holdings).length && !S.orders.length && Math.abs(S.cash - START_CASH) < 1e-6;
const levOn = () => S.showLev != null ? !!S.showLev : S.level !== 'new';

/* ---------------- Market data ---------------- */
const tickers = {};      // 'BTCUSDT' -> {last, open, high, low, qv, chg}
let ALL = null, allAt = 0;     // every USDT pair (search, explore)
const FUT = {};          // futures extras: 'BTCUSDT' -> {qv, chg, funding, long, short}
let futOK = null;        // null = not tried, true/false after first try
let restIdx = 0, wsIdx = 0;
async function api(path){
  let last;
  for (let k = 0; k < REST.length; k++){
    const i = (restIdx + k) % REST.length;
    try { const r = await fetch(REST[i] + path); if (!r.ok){ const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; } restIdx = i; return await r.json(); }
    catch (e){ last = e; if (e.status === 400) throw e; }
  }
  throw last;
}
function setTick(sym, last, open, high, low, qv){
  const t = tickers[sym] || (tickers[sym] = {});
  t.last = last; if (open) t.open = open; if (high) t.high = high; if (low) t.low = low; if (qv) t.qv = qv;
  t.chg = t.open ? (t.last / t.open - 1) * 100 : 0;
}
/* ---- Gate.io: the coins Binance doesn't list ---- */
const SRC = {};            // 'KASUSDT' -> 'g' when the coin's data comes from Gate.io (else Binance)
const isG = s => SRC[s] === 'g';
const gp = s => base(s) + '_USDT';
const gsym = p => p.slice(0, -5) + 'USDT';
const GSRC_KEY = 'caravel.gsrc', GMETA_KEY = 'caravel.gmeta';
try { for (const s of JSON.parse(localStorage.getItem(GSRC_KEY) || '[]')) SRC[s] = 'g'; } catch {}
const saveGSrc = () => { try { localStorage.setItem(GSRC_KEY, JSON.stringify(Object.keys(SRC).filter(isG))); } catch {} };
// Coin names and the Gate.io listings that aren't crypto coins (tokenized stocks, indices, metals...). Refreshed weekly.
let GMETA = {at: 0, x: [], n: {}, s: null}, GX = new Set(), GSTOCK = new Set();
try { GMETA = Object.assign(GMETA, JSON.parse(localStorage.getItem(GMETA_KEY) || '{}')); GX = new Set(GMETA.x); GSTOCK = new Set(GMETA.s || []); if (!GMETA.s) GMETA.at = 0; } catch {}
async function gget(path){ const r = await fetch(GATE + path); if (!r.ok){ const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; } return r.json(); }
let gmetaP = null, gAt = 0;
function ensureGMeta(){
  if (Date.now() - GMETA.at < 7 * 864e5) return Promise.resolve();
  return gmetaP || (gmetaP = gget('/spot/currencies').then(rows => {
    const x = [], n = {}, st = new Set();
    for (const c of rows){
      const a = c.currency;
      // Tokenized stocks/ETFs (NVDAG, NVDAX, MSFTON…): remember the stock ticker, so Binance's versions (NVDAB, SOXLB) can be left out too
      if (c.category && c.category.length) st.add(a.replace(/(ON|G|X)$/, ''));
      if ((c.category && c.category.length) || c.delisted || c.trade_disabled || /\dx ?(long|short)/i.test(c.name || '')) { x.push(a); continue; }
      if (c.name && c.name !== a && c.name.length <= 28 && /^[\x20-\x7e]+$/.test(c.name)) n[a] = c.name;
    }
    GMETA = {at: Date.now(), x, n, s: [...st]}; GX = new Set(x); GSTOCK = st;
    try { localStorage.setItem(GMETA_KEY, JSON.stringify(GMETA)); } catch {}
    if (ALL){ ALL = ALL.filter(s => !notCoin(base(s), tickers[s])); dirty(); }
  }).catch(e => console.warn('gate meta', e)).finally(() => { gmetaP = null; }));
}
// Leveraged tokens (BTC3L, SOL5S), stablecoins and non-crypto listings are left out
const gSkip = a => /\d[LS]$/.test(a) || /USD|^EUR/.test(a) || STABLE.test(a) || GX.has(a);
// Things that aren't crypto coins, from either source: stablecoins (they sit at $1 all day, e.g. United Stables "U")
// and Binance's tokenized stocks (a stock ticker + B, e.g. NVDAB, SOXLB)
const pegged = t => t && t.high > 0 && t.high < 1.006 && t.low > 0.994;   // a whole day within 0.6% of $1
const notCoin = (a, t) => STABLE.test(a) || /USD/.test(a) || pegged(t) || (/B$/.test(a) && GSTOCK.has(a.slice(0, -1)));
function setGTick(s, x){
  const last = +x.last, chg = +x.change_percentage || 0;
  setTick(s, last, last / (1 + chg / 100), +x.high_24h, +x.low_24h, +x.quote_volume);
}
async function loadAll(force){
  if (ALL && !force && Date.now() - allAt < 60000) return ALL;
  // Gate.io's list is big (2,000+ coins), so it's refreshed every 5 minutes at most; live prices come over the socket
  const gNow = force || !gAt || Date.now() - gAt > 300000;
  const gate = gNow ? Promise.all([gget('/spot/tickers'), GMETA.at ? null : ensureGMeta()]) : null;
  let bOK = false;
  try {
    const rows = await api('/api/v3/ticker/24hr?type=MINI');
    const list = rows.filter(r => r.symbol.endsWith('USDT') && +r.quoteVolume > 0)
      .map(r => { const s = r.symbol; delete SRC[s]; setTick(s, +r.lastPrice, +r.openPrice, +r.highPrice, +r.lowPrice, +r.quoteVolume); return s; })
      .filter(s => !notCoin(base(s), tickers[s]));
    ALL = [...list, ...(ALL || []).filter(isG)].sort((a, b) => (tickers[b]?.qv || 0) - (tickers[a]?.qv || 0));
    allAt = Date.now(); bOK = true; dirty();
  } catch (e){ console.warn('tickers', e); }
  if (!gate) return ALL || [];
  try {
    const [rows] = await gate, onB = new Set((ALL || []).filter(s => !isG(s)));
    const add = [];
    for (const x of rows){
      const p = x.currency_pair; if (!p.endsWith('_USDT')) continue;
      const s = gsym(p), a = base(s);
      if (onB.has(s) || (!bOK && !isG(s)) || +x.quote_volume < GMIN_VOL || gSkip(a)) continue;
      SRC[s] = 'g'; setGTick(s, x); if (!notCoin(a, tickers[s])) add.push(s);
    }
    ALL = [...onB, ...add].sort((a, b) => (tickers[b]?.qv || 0) - (tickers[a]?.qv || 0));
    allAt = gAt = Date.now(); saveGSrc(); dirty();
    ensureGMeta();
  } catch (e){ console.warn('gate tickers', e); }
  return ALL || [];
}
// One ticker from Gate.io; also how we find a coin that Binance doesn't know
async function loadGTicker(s){
  const [x] = await gget('/spot/tickers?currency_pair=' + gp(s));
  if (!x) throw new Error('unknown');
  const fresh = !isG(s); SRC[s] = 'g'; setGTick(s, x); dirty();
  if (fresh){ saveGSrc(); mKey = ''; syncStream(); }
}
// Candles in Binance's shape [openTimeMs, open, high, low, close, volume], from whichever source has the coin
const GIV = {'1s': '10s', '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '4h': '4h', '1d': '1d', '1w': '7d'};
const IVSEC = {'1s': 10, '1m': 60, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '4h': 14400, '1d': 86400, '1w': 604800};
async function klines(sym, iv, limit, endTime){
  if (!isG(sym)) return api(`/api/v3/klines?symbol=${sym}&interval=${iv}&limit=${limit}${endTime ? '&endTime=' + endTime : ''}`);
  let q = `currency_pair=${gp(sym)}&interval=${GIV[iv] || iv}`;
  if (endTime){ const to = Math.floor(endTime / 1000); q += `&from=${to - IVSEC[iv] * limit}&to=${to}`; } else q += `&limit=${limit}`;
  return (await gget('/spot/candlesticks?' + q)).map(x => [x[0] * 1000, x[5], x[3], x[4], x[2], x[6]]);
}
async function loadTickers(syms){
  syms = [...new Set(syms)].filter(Boolean);
  for (const s of syms.filter(isG)) loadGTicker(s).catch(() => {});
  syms = syms.filter(s => !isG(s)); if (!syms.length) return;
  try {
    const rows = await api('/api/v3/ticker/24hr?type=MINI&symbols=' + encodeURIComponent(JSON.stringify(syms)));
    for (const r of rows) setTick(r.symbol, +r.lastPrice, +r.openPrice, +r.highPrice, +r.lowPrice, +r.quoteVolume);
    dirty();
  } catch (e){
    // one unknown symbol fails the whole request: fall back to one by one
    if (e.status === 400) for (const s of syms) api('/api/v3/ticker/24hr?type=MINI&symbol=' + s).then(r => { setTick(s, +r.lastPrice, +r.openPrice, +r.highPrice, +r.lowPrice, +r.quoteVolume); dirty(); })
      .catch(err => { if (err.status === 400) loadGTicker(s).catch(() => {}); });
  }
}
// Futures data (24h volume, funding, long/short ratio). Optional: if the browser blocks it we just hide those bits.
async function loadFutures(){
  if (futOK === false) return;
  try {
    const r = await fetch(FAPI + '/fapi/v1/ticker/24hr'); if (!r.ok) throw 0;
    for (const x of await r.json()) if (x.symbol.endsWith('USDT')) (FUT[x.symbol] = FUT[x.symbol] || {}).qv = +x.quoteVolume;
    futOK = true;
    fetch(FAPI + '/fapi/v1/premiumIndex').then(r => r.json()).then(rows => { for (const x of rows) if (FUT[x.symbol]) FUT[x.symbol].funding = +x.lastFundingRate; dirty(); }).catch(() => {});
    dirty();
  } catch { futOK = false; }
}
const SENTI_AT = {};
async function loadSentiment(sym){
  if (futOK === false || Date.now() - (SENTI_AT[sym] || 0) < 300000) return;
  SENTI_AT[sym] = Date.now();
  try {
    const r = await fetch(`${FAPI}/futures/data/globalLongShortAccountRatio?symbol=${sym}&period=1h&limit=1`); if (!r.ok) throw 0;
    const [x] = await r.json(); if (!x) return;
    const f = FUT[sym] = FUT[sym] || {}; f.long = +x.longAccount * 100; f.short = +x.shortAccount * 100; dirty();
  } catch {}
}
function moodOf(long){
  if (long == null) return null;
  if (long >= 65) return ['bull', 'Very bullish']; if (long >= 55) return ['bull', 'Bullish'];
  if (long <= 35) return ['bear', 'Very bearish']; if (long <= 45) return ['bear', 'Bearish'];
  return ['flat', 'Neutral'];
}

/* Live prices over WebSocket, for the coins on screen and in the account */
class Stream {
  constructor(streams, onMsg){ this.streams = streams; this.onMsg = onMsg; this.closed = false; this.fails = 0; this.open(); }
  open(){
    const ws = this.ws = new WebSocket(WSS[wsIdx] + '/stream?streams=' + this.streams.join('/'));
    let opened = false;
    ws.onopen = () => { opened = true; this.fails = 0; };
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.data) this.onMsg(m.stream, m.data); };
    ws.onclose = () => { if (this.closed) return; if (!opened){ this.fails++; wsIdx = (wsIdx + 1) % WSS.length; } setTimeout(() => !this.closed && this.open(), Math.min(1000 * 2 ** this.fails, 15000)); };
    ws.onerror = () => { try { ws.close(); } catch {} };
  }
  close(){ this.closed = true; try { this.ws.close(); } catch {} }
}
// Same idea for Gate.io: one socket, subscriptions sent on open. subs = [[channel, payload], ...]
class GStream {
  constructor(subs, onMsg){ this.subs = subs; this.onMsg = onMsg; this.closed = false; this.fails = 0; this.open(); }
  open(){
    const ws = this.ws = new WebSocket(GWS), now = () => Math.floor(Date.now() / 1000);
    let opened = false;
    ws.onopen = () => { opened = true; this.fails = 0;
      for (const [channel, payload] of this.subs) ws.send(JSON.stringify({time: now(), channel, event: 'subscribe', payload}));
      this.ping = setInterval(() => { try { ws.send(JSON.stringify({time: now(), channel: 'spot.ping'})); } catch {} }, 20000); };
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.event === 'update' && m.result) this.onMsg(m.channel, m.result); };
    ws.onclose = () => { clearInterval(this.ping); if (this.closed) return; if (!opened) this.fails++; setTimeout(() => !this.closed && this.open(), Math.min(1000 * 2 ** this.fails, 15000)); };
    ws.onerror = () => { try { ws.close(); } catch {} };
  }
  close(){ this.closed = true; clearInterval(this.ping); try { this.ws.close(); } catch {} }
}
let mStream = null, gStream = null, mKey = '';
const EXTRA = new Set();   // symbols a screen wants live right now
function accountSymbols(){
  return [...new Set([...S.watch, ...Object.keys(S.holdings).map(a => a + 'USDT'), ...S.positions.map(p => p.sym), ...S.orders.map(o => o.sym), ...S.recurring.map(r => r.sym), ...EXTRA])];
}
function syncStream(){
  const syms = accountSymbols().slice(0, 150), key = syms.join(',');
  if (key === mKey) return; mKey = key;
  if (mStream) mStream.close(); if (gStream) gStream.close(); mStream = gStream = null;
  loadTickers(syms.filter(s => !tickers[s]));
  const bs = syms.filter(s => !isG(s)), gs = syms.filter(isG);
  if (bs.length) mStream = new Stream(bs.map(s => s.toLowerCase() + '@miniTicker'), (st, d) => {
    setTick(d.s, +d.c, +d.o, +d.h, +d.l, +d.q);
    onPrice(d.s, +d.c);
  });
  if (gs.length) gStream = new GStream([['spot.tickers', gs.map(gp)]], (ch, d) => {
    if (!d.currency_pair) return; const s = gsym(d.currency_pair);
    setGTick(s, d); onPrice(s, +d.last);
  });
}
const priceOf = s => tickers[s]?.last;
const pricesReady = () => Object.keys(S.holdings).every(a => priceOf(a + 'USDT') != null) && S.positions.every(p => priceOf(p.sym) != null);

/* ---------------- Paper trading engine (same rules as before) ---------------- */
const reservedCash = () => S.orders.filter(o => o.side === 'buy').reduce((a, o) => a + o.qty * o.price * (1 + FEE), 0);
const freeCash = () => Math.max(0, S.cash - reservedCash());
const reservedQty = a => S.orders.filter(o => o.side === 'sell' && !o.oco && base(o.sym) === a).reduce((s, o) => s + o.qty, 0);
const freeQty = a => Math.max(0, (S.holdings[a]?.qty || 0) - reservedQty(a));
const posUpnl = (p, px = priceOf(p.sym)) => px == null ? 0 : (px - p.entry) * p.qty * (p.side === 'long' ? 1 : -1);
const liqPrice = (pside, entry, lev) => pside === 'long' ? entry * (1 - 1 / lev + MMR) : entry * (1 + 1 / lev - MMR);
const holdValue = () => Object.entries(S.holdings).reduce((v, [a, h]) => v + h.qty * (priceOf(a + 'USDT') ?? h.cost / h.qty), 0);
const perpValue = () => S.positions.reduce((v, p) => v + p.margin + posUpnl(p), 0);
const equity = () => S.cash + holdValue() + perpValue();
function logHist(rec){ S.history.unshift({id: uid(), ts: Date.now(), ...rec}); if (S.history.length > 300) S.history.length = 300; }
function execute(sd, sym, qty, price, type){
  const a = base(sym); let rec;
  if (sd === 'buy'){
    let cost = qty * price * (1 + FEE);
    if (cost > S.cash){ qty = S.cash / (price * (1 + FEE)); cost = S.cash; }
    if (qty <= 0) return null;
    const h = S.holdings[a] || {qty: 0, cost: 0};
    h.qty += qty; h.cost += cost; S.holdings[a] = h; S.cash -= cost;
    rec = {side: 'buy', qty, price, total: cost, fee: qty * price * FEE, pnl: null};
  } else {
    const h = S.holdings[a]; if (!h || h.qty <= 0) return null;
    qty = Math.min(qty, h.qty);
    const proceeds = qty * price * (1 - FEE), basis = h.cost * (qty / h.qty);
    h.qty -= qty; h.cost -= basis;
    if (h.qty < 1e-10){ delete S.holdings[a]; S.orders = S.orders.filter(o => !(o.oco && base(o.sym) === a)); }
    S.cash += proceeds;
    rec = {side: 'sell', qty, price, total: proceeds, fee: qty * price * FEE, pnl: proceeds - basis, entry: basis / qty};
  }
  logHist({sym, type, ...rec});
  return rec;
}
// Average entry, summed size and margin; leverage = size / margin; one liquidation price for the whole position
function mergeInto(p, n){
  const notional = p.qty * p.entry + n.qty * n.entry, qty = p.qty + n.qty, margin = p.margin + n.margin, lev = notional / margin;
  p.qty = qty; p.entry = notional / qty; p.margin = margin; p.fee = (p.fee || 0) + (n.fee || 0);
  p.lev = Math.round(lev * 10) / 10; p.liq = p.side === 'long' ? p.entry * (1 - 1 / lev + MMR) : p.entry * (1 + 1 / lev - MMR);  // same formula as liqPrice (not yet defined when state loads)
  if (n.tp) p.tp = n.tp; if (n.sl) p.sl = n.sl;
  if (p.sl && (p.side === 'long' ? p.sl <= p.liq : p.sl >= p.liq)) p.sl = null;  // a stop past the new liquidation would never fire
  return p;
}
function openPosition(pside, sym, qty, price, lev, tp, sl){
  const notional = qty * price, margin = notional / lev, fee = notional * FEE_PERP;
  S.cash -= margin + fee;
  // A second position on the same coin and side adds to the first one (like an exchange in one-way mode)
  const old = S.positions.find(x => x.sym === sym && x.side === pside);
  let p;
  if (old){ p = mergeInto(old, {qty, entry: price, margin, fee, tp, sl}); p.added = true; }
  else { p = {id: uid(), ts: Date.now(), sym, side: pside, qty, entry: price, lev, margin, fee, tp, sl, liq: liqPrice(pside, price, lev)}; S.positions.unshift(p); }
  logHist({sym, type: 'perp', act: 'open', pside, lev, side: pside === 'long' ? 'buy' : 'sell', qty, price, total: notional, fee, pnl: null});
  return p;
}
function closePosition(p, price, act = 'close', frac = 1){
  // frac < 1 closes part of the position: qty, margin and the opening fee shrink in proportion
  let q = p;
  if (act === 'close' && frac < .999){
    q = {...p, qty: p.qty * frac, margin: p.margin * frac, fee: (p.fee || 0) * frac};
    p.qty -= q.qty; p.margin -= q.margin; p.fee = (p.fee || 0) - q.fee;
  } else S.positions = S.positions.filter(x => x.id !== p.id);
  const liq = act === 'liq', pnl = posUpnl(q, price), fee = liq ? 0 : q.qty * price * FEE_PERP;
  const back = liq ? 0 : Math.max(0, q.margin + pnl - fee);
  S.cash += back;
  const realized = back - q.margin - (q.fee || 0);
  logHist({sym: p.sym, type: 'perp', act, pside: p.side, lev: p.lev, side: p.side === 'long' ? 'sell' : 'buy', qty: q.qty, price, total: q.qty * price, fee, pnl: realized, part: q !== p ? Math.round(frac * 100) : undefined,
    entry: p.entry, opened: p.ts, tp: p.tp, sl: p.sl, liq: p.liq, margin: q.margin, ofee: q.fee || 0});  // kept for the ghost trade
  return realized;
}
const ACT_LABEL = {open: 'Open', close: 'Close', tp: 'Take profit', sl: 'Stop loss', liq: 'Liquidated'};
const SOUNDS = {soft: 'Soft', chime: 'Chime', sonar: 'Sonar', off: 'Off'};
let AC = null;
function beep(style = S.look.snd){
  if (!style || style === 'off') return;
  try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const t0 = AC.currentTime;
    const note = (f, at, len, type = 'sine', vol = .06) => { const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(.0001, t0 + at); g.gain.exponentialRampToValueAtTime(vol, t0 + at + .012); g.gain.exponentialRampToValueAtTime(.0001, t0 + at + len);
      o.connect(g); g.connect(AC.destination); o.start(t0 + at); o.stop(t0 + at + len + .02); };
    if (style === 'chime'){ note(1046.5, 0, .5); note(1568, .09, .6, 'sine', .045); }
    else if (style === 'sonar'){ note(620, 0, .9, 'sine', .07); note(1240, 0, .25, 'triangle', .02); }
    else note(880, 0, .35); } catch {}
}
// Every live price: fill limit orders, hit TP / SL / liquidation
function onPrice(sym, price){
  let changed = false;
  for (const o of S.orders.filter(o => o.sym === sym && !o.oco)){
    let fill = null;
    if (o.type === 'limit'){ if (o.side === 'buy' && price <= o.price) fill = o.price; if (o.side === 'sell' && price >= o.price) fill = o.price; }
    else { if (o.side === 'buy' && price >= o.price) fill = price; if (o.side === 'sell' && price <= o.price) fill = price; }
    if (fill == null) continue;
    S.orders = S.orders.filter(x => x.id !== o.id && !(o.oco && x.oco === o.oco));
    const q = o.all ? (S.holdings[base(sym)]?.qty || 0) : o.qty;
    const r = q > 0 ? execute(o.side, sym, q, fill, o.tag || o.type) : null; changed = true;
    if (r) toast(`${o.tag === 'tp' ? 'Take profit hit' : o.tag === 'sl' ? 'Stop loss hit' : 'Limit order filled'} · ${o.side === 'buy' ? 'bought' : 'sold'} <b>${fmtQ(r.qty)} ${base(sym)}</b> at $${fmtP(fill)}${r.pnl != null ? ` · <span class="${cls(r.pnl)}">${fmtSigned(r.pnl)}</span>` : ''}`, o.tag === 'sl' ? 'warn' : 'ok');
    else toast(`${base(sym)} order cancelled: not enough balance.`, 'err');
  }
  for (const p of S.positions.filter(p => p.sym === sym)){
    const long = p.side === 'long'; let act = null, px = price;
    if (long ? price <= p.liq : price >= p.liq){ act = 'liq'; px = p.liq; }
    else if (p.sl && (long ? price <= p.sl : price >= p.sl)) act = 'sl';
    else if (p.tp && (long ? price >= p.tp : price <= p.tp)) act = 'tp';
    if (!act) continue;
    const r = closePosition(p, px, act); changed = true;
    const what = `${base(sym)} ${p.side} ${p.lev}x`;
    if (act === 'liq'){ toast(`<b>Liquidated</b> · ${what} at $${fmtP(px)} · margin lost ${fmtUSD(p.margin)}`, 'err'); beep(); }
    else { toast(`<b>${ACT_LABEL[act]}</b> · ${what} closed at $${fmtP(px)} · <span class="${cls(r)}">${fmtSigned(r)}</span>`, act === 'tp' ? 'ok' : 'warn'); beep(); }
  }
  if (changed){ save(); syncStream(); recordEquity(true); }
  dirty();
}
/* Recurring buys: run when due, while Caravel is open (one catch-up buy if a date was missed) */
const FREQ = {daily: ['Daily', 86400000], weekly: ['Weekly', 604800000], monthly: ['Monthly', 2592000000]};
function runRecurring(){
  const now = Date.now(); let changed = false;
  for (const r of S.recurring){
    if (r.paused || r.next > now) continue;
    const px = priceOf(r.sym); if (!px) continue;
    while (r.next <= now) r.next += FREQ[r.freq][1];
    changed = true;
    if (freeCash() < r.usd){ toast(`Recurring buy of ${base(r.sym)} skipped: not enough cash.`, 'warn'); continue; }
    const q = execute('buy', r.sym, r.usd / (px * (1 + FEE)), px, 'recurring');
    if (q){ r.runs = (r.runs || 0) + 1; toast(`Recurring buy · <b>${fmtUSD(r.usd)}</b> of ${base(r.sym)} at $${fmtP(px)}`, 'ok'); }
  }
  if (changed){ save(); recordEquity(true); dirty(); }
}
setInterval(runRecurring, 20000);

/* Equity history (home chart, stats, league) */
let lastEqRec = 0;
function recordEquity(force){
  const now = Date.now();
  if (!pricesReady() || (!force && now - lastEqRec < 30000)) return;
  lastEqRec = now;
  const h = S.eqHist, v = +equity().toFixed(2);
  if (h.length && now - h[h.length - 1][0] < 2000) h[h.length - 1] = [now, v]; else h.push([now, v]);
  if (h.length > 5000){
    const cut = now - 86400000, out = []; let bucket = null;
    for (const pt of h){ if (pt[0] >= cut){ out.push(pt); continue; } const b = Math.floor(pt[0] / 900000); if (b !== bucket){ out.push(pt); bucket = b; } }
    S.eqHist = out.slice(-5000);
  }
  save();
}
setInterval(() => recordEquity(false), 5000);

/* Stats used by Profile, Stats and League */
function myStats(){
  const eq = equity(), ret = (eq / START_CASH - 1) * 100;
  let peak = START_CASH, dd = 0;
  for (const [, v] of [...S.eqHist, [Date.now(), eq]]){ peak = Math.max(peak, v); dd = Math.max(dd, (peak - v) / peak * 100); }
  const n = S.history.filter(h => h.pnl != null).length;
  return {h: S.profile.handle, r: +ret.toFixed(2), d: +dd.toFixed(2), n, t: Date.now()};
}
function tradeStats(){
  const closed = S.history.filter(h => h.pnl != null), wins = closed.filter(h => h.pnl > 0), losses = closed.filter(h => h.pnl <= 0);
  const sum = a => a.reduce((s, h) => s + h.pnl, 0);
  const gw = sum(wins), gl = -sum(losses);
  return {n: closed.length, win: closed.length ? wins.length / closed.length * 100 : null, realized: sum(closed),
    best: closed.reduce((m, h) => Math.max(m, h.pnl), -Infinity), worst: closed.reduce((m, h) => Math.min(m, h.pnl), Infinity),
    avgW: wins.length ? gw / wins.length : null, avgL: losses.length ? gl / losses.length : null, pf: gl > 0 ? gw / gl : null,
    fees: S.history.reduce((s, h) => s + (h.fee || 0), 0)};
}
const lgScore = x => +(x.r - 0.5 * x.d).toFixed(2);
const lgCode = () => 'CRV-' + btoa(unescape(encodeURIComponent(JSON.stringify(myStats())))).replace(/=+$/, '');
function leagueRows(){
  const me = {...myStats(), me: true};
  const soc = (window.SOCIAL_ROWS || []).filter(x => x.h !== me.h), seen = new Set(soc.map(x => x.h));  // people you follow (social.js) win over old codes
  return [me, ...S.league.filter(x => x.h !== me.h && !seen.has(x.h)), ...soc].sort((a, b) => lgScore(b) - lgScore(a));
}
function addLeagueCode(code){
  code = (code || '').trim().replace(/^CRV-/i, '');
  try {
    const x = JSON.parse(decodeURIComponent(escape(atob(code))));
    if (typeof x.h !== 'string' || !isFinite(x.r) || !isFinite(x.d)) throw 0;
    const e = {h: x.h.replace(/[^\w.]/g, '').slice(0, 20) || 'friend', r: +x.r, d: Math.max(0, +x.d), n: +x.n || 0, t: +x.t || Date.now()};
    if (e.h === S.profile.handle){ toast('That’s your own code.', 'warn'); return false; }
    S.league = S.league.filter(y => y.h !== e.h); S.league.push(e); save();
    toast(`Added <b>@${esc(e.h)}</b> to your league.`, 'ok'); return true;
  } catch { toast('That code doesn’t look right. Ask your friend to copy it again.', 'err'); return false; }
}

/* ---------------- Avatars, coins, banners ---------------- */
function coinColor(a){ let h = 0; for (const c of a) h = (h * 31 + c.charCodeAt(0)) % 360; return `linear-gradient(135deg,hsl(${h} 70% 55%),hsl(${(h + 40) % 360} 70% 42%))`; }
/* Coin logos. First choice: CoinGecko's logo for that ticker (the map is built in the background from its public
   market list, top ~5,000 coins by market cap, refreshed weekly and kept in localStorage). Then two icon packs. */
const CG_IMG = 'https://coin-images.coingecko.com/coins/images/', CGI_KEY = 'caravel.cgicons', CGI_PAGES = 20;
let CGI = {at: 0, page: 0, m: {}};
try { CGI = Object.assign(CGI, JSON.parse(localStorage.getItem(CGI_KEY) || '{}')); } catch {}
const cgIcon = k => { const v = CGI.m[k]; return v ? (v.startsWith('http') ? v : CG_IMG + v) : null; };
const ICON_SRC = [cgIcon, k => `https://cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons@master/128/color/${k}.png`, k => `https://assets.coincap.io/assets/icons/${k}@2x.png`];
const ICON_OK = new Set(), ICON_STEP = {};
const iconAt = (k, i) => { while (i < ICON_SRC.length){ const u = ICON_SRC[i](k); if (u) return [i, u]; i++; } return [i, null]; };
let cgiBusy = false;
async function loadCgIcons(){
  if (cgiBusy) return;
  const fresh = Date.now() - CGI.at < 7 * 864e5;
  if (fresh && CGI.page >= CGI_PAGES) return;
  cgiBusy = true;
  if (!fresh){ CGI.page = 0; CGI.at = Date.now(); }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  try {
    while (CGI.page < CGI_PAGES){
      const r = await fetch(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=${CGI.page + 1}&sparkline=false`);
      if (r.status === 429){ await wait(60000); continue; }   // free API: about 10 calls a minute
      if (!r.ok) break;
      const rows = await r.json(); let added = 0;
      for (const x of rows){
        const k = (x.symbol || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        if (!k || CGI.m[k] || !x.image || /missing/.test(x.image)) continue;   // same ticker twice: the bigger coin wins
        CGI.m[k] = x.image.replace(CG_IMG, '').replace(/\?.*$/, '');
        if (ICON_STEP[k] && !ICON_OK.has(k)) delete ICON_STEP[k];   // had no logo before: try again
        added++;
      }
      CGI.page++;
      try { localStorage.setItem(CGI_KEY, JSON.stringify(CGI)); } catch {}
      if (added) dirty();
      if (rows.length < 250) { CGI.page = CGI_PAGES; break; }
      await wait(6500);
    }
  } catch (e){ console.warn('coin icons', e); }
  cgiBusy = false;
}
function coinHTML(a, sm){
  const k = a.toLowerCase().replace(/[^a-z0-9]/g, ''), [i, u] = iconAt(k, ICON_STEP[k] || 0);
  const img = u ? `<img src="${u}" data-i="${i}" alt="" loading="lazy" decoding="async" onload="coinOk(this)" onerror="coinErr(this)">` : '';
  return `<div class="coin${sm ? ' sm' : ''}${ICON_OK.has(k) ? ' img' : ''}" data-a="${k}" style="--cg:${coinColor(a)}"><span>${esc(a.slice(0, 4))}</span>${img}</div>`;
}
function coinOk(img){ const el = img.parentNode; if (!el) return; el.classList.add('img'); ICON_OK.add(el.dataset.a); }
function coinErr(img){
  const el = img.parentNode; if (!el) return;
  const k = el.dataset.a, next = +img.dataset.i + 1;
  ICON_STEP[k] = Math.max(ICON_STEP[k] || 0, next);
  const [i, u] = iconAt(k, next);
  if (u){ img.dataset.i = i; img.src = u; } else img.remove();
}
const BANNERS = {
  dusk: `url(data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20viewBox%3D%270%200%20360%20140%27%20preserveAspectRatio%3D%27xMidYMid%20slice%27%3E%3Cpath%20d%3D%27M210%2020V110H160Z%27%20fill%3D%27%23efc458%27%20fill-opacity%3D%27.2%27%2F%3E%3Cpath%20d%3D%27M222%2034C262%2056%20262%2092%20222%20110Z%27%20fill%3D%27%23efc458%27%20fill-opacity%3D%27.13%27%2F%3E%3Cpath%20d%3D%27M0%20118H360%27%20stroke%3D%27%23efc458%27%20stroke-opacity%3D%27.35%27%2F%3E%3C%2Fsvg%3E) center/cover no-repeat,linear-gradient(135deg,#2a2208,#000 70%)`,
  sea: 'radial-gradient(120% 140% at 20% 120%,rgba(47,211,176,.5),transparent 55%),radial-gradient(90% 120% at 90% -20%,rgba(62,166,255,.45),transparent 60%),#05090c',
  ember: 'radial-gradient(120% 160% at 50% 130%,rgba(255,92,60,.6),transparent 55%),radial-gradient(70% 100% at 0% 0%,rgba(239,196,88,.35),transparent 60%),#0c0604',
  noir: 'linear-gradient(135deg,#1c1c1e,#000 60%),#000',
  aurora: 'radial-gradient(80% 120% at 0% 100%,rgba(255,92,138,.45),transparent 60%),radial-gradient(80% 120% at 100% 0%,rgba(47,211,176,.45),transparent 60%),radial-gradient(60% 90% at 50% 50%,rgba(155,123,255,.35),transparent 70%),#06060a'};
if (!BANNERS[S.profile.bannerStyle]) S.profile.bannerStyle = 'dusk';
function avatarHTML(pr = S.profile){
  const ini = ((pr.name || '').trim()[0] || 'C').toUpperCase();
  return pr.avatar ? `<img class="av-img" src="${pr.avatar}" alt="">` : `<span class="av-ini">${esc(ini)}</span>`;
}
const bannerCSS = (pr = S.profile) => pr.banner ? `background:#111 url(${pr.banner}) center/cover no-repeat` : `background:${BANNERS[pr.bannerStyle] || BANNERS.dusk}`;
function loadImage(file, w, h){
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const k = Math.max(w / img.width, h / img.height), sw = w / k, sh = h / k;
      c.getContext('2d').drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, w, h);
      URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => rej(); img.src = url;
  });
}
let imgCb = null;
function pickImage(w, h, cb){ imgCb = {w, h, cb}; const f = $('#img-file'); f.value = ''; f.click(); }
$('#img-file').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f || !imgCb) return;
  try { imgCb.cb(await loadImage(f, imgCb.w, imgCb.h)); } catch { toast('That picture could not be read. Try another one.', 'err'); }
});

/* ---------------- Render scheduling ---------------- */
let isDirty = true, lastTouch = 0;
const dirty = () => { isDirty = true; };
['touchstart', 'pointerdown', 'scroll'].forEach(ev => document.addEventListener(ev, () => { lastTouch = Date.now(); }, {passive: true, capture: true}));
/* =====================================================================
   Tabs: Home · Perps · League · Profile, the floating dock and the drawer
   ===================================================================== */
let TAB = 'home';
const VIEWS = {home: '#v-home', perps: '#v-perps', league: '#v-league', profile: '#v-profile'};
function setTab(t, quiet){
  if (!VIEWS[t]) t = 'home';
  if (t === TAB && !quiet){ const v = $(VIEWS[t]); v.scrollTo({top: 0, behavior: 'smooth'}); return; }
  TAB = t;
  for (const [k, sel] of Object.entries(VIEWS)) $(sel).classList.toggle('on', k === t);
  document.body.classList.toggle('tab-profile', t === 'profile');
  $$('.dock-pill button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  moveBlob(); haptic(6);
  if (t === 'perps'){ loadAll(); loadFutures(); }
  renderTab(true);
}
function moveBlob(){
  const b = $(`.dock-pill button[data-tab="${TAB}"]`), blob = $('#dock-blob'); if (!b) return;
  blob.style.width = b.offsetWidth + 'px';
  blob.style.transform = `translateX(${b.offsetLeft - 6}px)`;
}
addEventListener('resize', moveBlob);
/* Slide a finger along the dock: the glass bubble lifts, follows the finger and lands on the tab you let go on */
let DOCK_DRAG = 0;
(function dockDrag(){
  const pill = $('.dock-pill'), blob = $('#dock-blob'); let st = null;
  const btns = () => [...pill.querySelectorAll('button[data-tab]')];
  const at = x => { const bs = btns(); let k = bs[0], d = Infinity; for (const b of bs){ const r = b.getBoundingClientRect(), c = r.left + r.width / 2; if (Math.abs(c - x) < d){ d = Math.abs(c - x); k = b; } } return k; };
  pill.addEventListener('pointerdown', e => { if (e.button > 0) return; st = {x0: e.clientX, on: false, id: e.pointerId, hov: null}; });
  pill.addEventListener('pointermove', e => {
    if (!st || e.pointerId !== st.id) return;
    if (!st.on){ if (Math.abs(e.clientX - st.x0) < 6) return; st.on = true; pill.classList.add('drag'); try { pill.setPointerCapture(e.pointerId); } catch {} }
    const pr = pill.getBoundingClientRect(), w = blob.offsetWidth;
    const x = clamp(e.clientX - pr.left - w / 2, 6, pr.width - w - 6) - 6;
    blob.style.transform = `translateX(${x}px) scale(1.14, 1.18)`;
    const h = at(e.clientX);
    if (h !== st.hov){ st.hov?.classList.remove('hov'); h.classList.add('hov'); if (st.hov) haptic(5); st.hov = h; }
  });
  const end = e => {
    if (!st || (e && e.pointerId !== st.id)) return; const s = st; st = null;
    if (!s.on) return;
    DOCK_DRAG = Date.now(); pill.classList.remove('drag'); s.hov?.classList.remove('hov');
    const t = s.hov?.dataset.tab;
    if (t && t !== TAB) setTab(t); else moveBlob();
  };
  pill.addEventListener('pointerup', end); pill.addEventListener('pointercancel', end);
})();
$('#dock').addEventListener('click', e => {
  if (Date.now() - DOCK_DRAG < 350) return;
  const b = e.target.closest('[data-tab]'); if (b) return setTab(b.dataset.tab);
  if (e.target.closest('#dock-search')) openSearch();
});
function paintDock(){ $('#dock-av').innerHTML = avatarHTML(); }

function renderTab(force){
  const v = $(VIEWS[TAB]);
  if (SCRUB || SWIPING) return false;
  if (!force && (Date.now() - lastTouch < 700 || v.contains(document.activeElement) && document.activeElement.tagName === 'INPUT')) return false;
  const fn = {home: renderHome, perps: renderPerps, league: renderLeague, profile: renderProfile}[TAB];
  if (!v.firstChild){ fn(v); return true; }
  // render off-screen, then change only what differs: images, scroll positions and running animations are kept
  const tmp = document.createElement('div'); fn(tmp); morph(v, tmp);
  return true;
}
function morph(a, b){
  const ac = a.childNodes, bc = [...b.childNodes];
  for (let i = 0; i < bc.length; i++){
    const x = ac[i], y = bc[i];
    if (!x){ a.appendChild(y); continue; }
    if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName || (x.nodeType === 1 && x.dataset.k !== y.dataset.k)){ a.replaceChild(y, x); continue; }
    if (x.nodeType !== 1){ if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; continue; }
    if (x.isEqualNode(y) || x.hasAttribute('data-keep')) continue;  // data-keep: filled in later by its owner (social.js), leave it alone
    for (const at of [...x.attributes]) if (!y.hasAttribute(at.name)) x.removeAttribute(at.name);
    for (const at of y.attributes) if (x.getAttribute(at.name) !== at.value) x.setAttribute(at.name, at.value);
    if (x.tagName === 'IMG' || x.tagName === 'INPUT') continue;
    morph(x, y);
  }
  while (ac.length > bc.length) a.removeChild(a.lastChild);
}
function renderAll(){ isDirty = false; renderTab(true); paintDock(); renderDrawer(); }
setInterval(() => {
  if (!isDirty) return;
  if (LAYERS.length){ const L = topLayer(); if (L.live && L.live() !== false) isDirty = false; return; }
  if (renderTab(false)) isDirty = false;
}, 1000);

/* ---------- Shared bits ---------- */
function sparkSVG(vals, {w = 400, h = 130, pad = 12, color = ACC, area = true, id = 'g'} = {}){
  if (vals.length < 2) vals = [vals[0] ?? 1, vals[0] ?? 1];
  const mn = Math.min(...vals), mx = Math.max(...vals), rg = mx - mn, iw = w - 12;
  const pts = vals.map((v, i) => [i / (vals.length - 1) * iw, rg ? pad + (1 - (v - mn) / rg) * (h - pad * 2) : h * .62]);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
  const last = pts[pts.length - 1];
  return {svg: `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".22"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>${area ? `<path d="${d}L${w} ${h}L0 ${h}Z" fill="url(#${id})"/>` : ''}<path d="${d}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/></svg>`,
    x: last[0] / w * 100, y: last[1] / h * 100, ys: pts.map(p => [p[0] / w * 100, p[1] / h * 100])};
}
const SPANS = {Live: 300000, '1D': 86400000, '1W': 604800000, '1M': 2592000000, All: Infinity};
/* Live: equity sampled every second in memory (last 5 minutes), not saved */
const LIVE_EQ = [];
setInterval(() => {
  if (document.hidden || !pricesReady()) return;
  const now = Date.now(); LIVE_EQ.push([now, equity()]);
  while (LIVE_EQ.length && now - LIVE_EQ[0][0] > SPANS.Live) LIVE_EQ.shift();
  if (S.pnlRange === 'Live' && TAB === 'home' && !LAYERS.length) dirty();
}, 1000);
function eqSeries(range){
  if (range === 'Live'){
    const now = Date.now(), pts = LIVE_EQ.map(p => [p[0], p[1]]);
    if (pricesReady()) pts.push([now, equity()]); else if (!pts.length) pts.push([now, START_CASH]);
    return {vals: pts.map(p => p[1]), pts, startV: pts[0][1]};
  }
  const now = Date.now(), span = SPANS[range] || SPANS['1D'];
  const pts = S.eqHist.filter(([t]) => now - t <= span).map(p => [p[0], p[1]]);
  if (pricesReady()) pts.push([now, equity()]);
  if (!pts.length) pts.push([now, START_CASH]);
  if (range === 'All' && pts[0][1] !== START_CASH) pts.unshift([Math.min(S.profile.joined || pts[0][0], pts[0][0]), START_CASH]);
  const startV = range === 'All' ? START_CASH : pts[0][1];
  return {vals: pts.map(p => p[1]), pts, startV};
}
function balParts(v){ const [i, d] = nf(v, 2).split('.'); return `$${i}<span>.${d}</span>`; }
function rowCoin(sym, {sub, right, rsub, rank, lev, tap = 'coin', spark} = {}){
  const a = base(sym), t = tickers[sym];
  return `<button class="row" data-${tap}="${sym}">
    ${rank ? `<span class="cw">${coinHTML(a)}<span class="rank">${rank}</span></span>` : coinHTML(a)}
    <span class="nm"><b>${esc(nameOf(a))}${lev ? ` <span class="lev">${lev}x</span>` : ''}</b><small>${sub ?? esc(a)}</small></span>${spark ? miniSpark(sym) : ''}
    <span class="vl num"><b>${right ?? (t ? '$' + fmtP(t.last) : '—')}</b><small class="${rsub == null && t ? cls(t.chg) : ''}">${rsub ?? (t ? fmtPct(t.chg) : '')}</small></span></button>`;
}
/* 24h mini chart for a watchlist row (hourly closes, cached 10 min) */
const SPK = {};
function miniSpark(sym){
  const c = SPK[sym];
  if (!c || (!c.busy && Date.now() - c.t > 600000)){
    SPK[sym] = {...(c || {}), busy: true, t: Date.now()};
    klines(sym, '1h', 24).then(k => { SPK[sym] = {t: Date.now(), vals: k.map(x => +x[4])}; dirty(); }).catch(() => { SPK[sym] = {t: Date.now() - 540000, vals: c?.vals}; });
  }
  const vals = SPK[sym]?.vals; if (!vals || vals.length < 2) return '<span class="msp"></span>';
  const v = [...vals]; const px = priceOf(sym); if (px) v[v.length - 1] = px;
  return `<span class="msp">${sparkSVG(v, {w: 120, h: 40, pad: 4, area: false, color: v[v.length - 1] >= v[0] ? G : R}).svg}</span>`;
}
/* Swipe a row left to reveal an action (remove from watchlist, close a position) */
const swipeRow = (html, act, label, kind = '') => `<div class="swr ${kind}" data-sw="${act}"><span class="swa">${label}</span>${html}</div>`;
let SWIPED = 0, SWIPING = false;
(function rowSwipe(){
  let st = null;
  const views = document.getElementById('views');
  views.addEventListener('pointerdown', e => { const w = e.target.closest('.swr'); if (!w || e.button > 0) return; st = {w, row: w.querySelector('.row'), x0: e.clientX, y0: e.clientY, dx: 0, on: false, id: e.pointerId}; });
  addEventListener('pointermove', e => {
    if (!st || e.pointerId !== st.id) return;
    const dx = e.clientX - st.x0, dy = e.clientY - st.y0;
    if (!st.on){ if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)){ st = null; return; } if (dx < -10 && Math.abs(dx) > Math.abs(dy)){ st.on = true; SWIPING = true; st.w.classList.add('sw-on'); lastTouch = Date.now(); } else return; }
    lastTouch = Date.now(); st.dx = Math.min(0, dx); const W = st.w.offsetWidth;
    const d = st.dx < -W * .35 ? -W * .35 + (st.dx + W * .35) * .35 : st.dx;
    st.row.style.transition = 'none'; st.row.style.transform = `translateX(${d}px)`;
    const arm = st.dx < -90; if (arm !== st.w.classList.contains('armed')){ st.w.classList.toggle('armed', arm); haptic(6); }
  });
  const end = () => {
    if (!st) return; const s = st; st = null; if (!s.on) return; SWIPING = false;
    SWIPED = Date.now(); s.row.style.transition = ''; s.w.classList.remove('sw-on');
    if (s.dx < -90){ s.row.style.transform = 'translateX(-100%)'; setTimeout(() => swipeAct(s.w.dataset.sw, s.w), 180); }
    else { s.row.style.transform = ''; s.w.classList.remove('armed'); }
  };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
  // a swipe must not also count as a tap
  views.addEventListener('click', e => { if (Date.now() - SWIPED < 400 && e.target.closest('.swr')){ e.stopPropagation(); e.preventDefault(); } }, true);
})();
function swipeAct(act, w){
  const [k, v] = act.split(':');
  if (k === 'unwatch'){
    const i = S.watch.indexOf(v); if (i < 0) return renderTab(true);
    S.watch.splice(i, 1); save(); syncStream(); w.classList.add('gone');
    setTimeout(() => renderTab(true), 220);
    toast(`${esc(base(v))} removed from your watchlist <button class="tundo" data-undo="${v}:${i}">Undo</button>`, 'ok');
  } else if (k === 'close'){
    const p = S.positions.find(x => x.id === v); renderTab(true); if (p) openClosePos(p);
  }
}
document.getElementById('snack').addEventListener('click', e => {
  const u = e.target.closest('[data-undo]'); if (!u) return;
  const [sym, i] = u.dataset.undo.split(':'); if (!S.watch.includes(sym)) S.watch.splice(+i, 0, sym);
  save(); syncStream(); renderTab(true); u.closest('.snk')?.remove();
});
function posRow(p){
  const a = base(p.sym), u = posUpnl(p), pct = u / p.margin * 100;
  return `<button class="row" data-pos="${p.id}">${coinHTML(a)}
    <span class="nm"><b>${esc(a)} <span class="lev">${p.lev}x</span></b><small class="${p.side === 'long' ? 'up' : 'down'}">${p.side === 'long' ? 'Long' : 'Short'} · ${fmtUSD(p.margin)}</small></span>
    <span class="vl num"><b class="${cls(u)}">${fmtSigned(u)}</b><small class="${cls(u)}">${fmtPct(pct)}</small></span></button>`;
}
function sentiCard(sym){
  const f = FUT[sym], a = base(sym), m = moodOf(f?.long); if (!m) return '';
  return `<button class="senti" data-perp="${sym}"><div class="t">${coinHTML(a, true)}<span><b>${esc(a)}</b><small>Traders on Binance Futures</small></span><i class="mood ${m[0]}">${m[1]}</i></div>
    <div class="ls num"><span class="up">${nf(f.long, 0)}% Long</span><span class="bar"><i style="width:${f.long.toFixed(1)}%"></i></span><span class="down">${nf(f.short, 0)}% Short</span></div></button>`;
}
function leaguePill(){
  if (!S.league.length) return '';
  const rows = leagueRows(), i = rows.findIndex(x => x.me), top = Math.max(1, Math.round((i + 1) / rows.length * 100));
  return `<button class="lgpill" data-tab-go="league">${ICON.trophy}<span><small>Your league</small><b>#${i + 1} of ${rows.length}</b></span><em>Top ${top}%</em></button>`;
}

/* Allocation: share of the account in each coin, perps and cash */
let ALC_ANIM = false; // grow the bar once, not on every refresh
const ALC = [ACC, '#9db7f5', '#a8e0c5', '#f2a7b8', '#c9b6f5'];
function allocHTML(holds, pv, eq){
  if (!(eq > 0) || (!holds.length && !S.positions.length)) return '';
  const parts = holds.slice(0, 4).map((x, i) => ({k: x.a, v: x.v, c: ALC[i]}));
  const rest = holds.slice(4).reduce((s, x) => s + x.v, 0);
  if (rest > 0) parts.push({k: 'Other', v: rest, c: ALC[4]});
  if (pv > 0) parts.push({k: 'Perps', v: pv, c: '#ff9f5a'});
  const cash = Math.max(0, eq - holds.reduce((s, x) => s + x.v, 0) - pv);
  if (cash > 0) parts.push({k: 'Cash', v: cash, c: '#4a4a4f'});
  const tot = parts.reduce((s, x) => s + x.v, 0) || 1;
  return `<div class="alloc"><div class="al-h"><b>Allocation</b><small>${parts.length} ${parts.length === 1 ? 'part' : 'parts'}</small></div>
    <div class="al-bar${ALC_ANIM ? '' : ' anim'}">${parts.map(x => `<i style="flex:${x.v / tot};background:${x.c}"></i>`).join('')}</div>
    <div class="al-leg">${(ALC_ANIM = true, '')}${parts.map(x => `<span><i style="background:${x.c}"></i>${esc(x.k)}<b class="num">${nf(x.v / tot * 100, x.v / tot < .1 ? 1 : 0)}%</b></span>`).join('')}</div></div>`;
}

/* ---------- Home ---------- */
function renderHome(v){
  const ready = pricesReady(), eq = equity(), {vals, pts, startV} = eqSeries(S.pnlRange), chg = eq - startV, pct = startV ? chg / startV * 100 : 0;
  if (pts.length === 1) pts.unshift([pts[0][0] - 1, pts[0][1]]);
  const sp = sparkSVG(pts.map(p => p[1]), {id: 'hg'});
  HOME_SER = {pts, startV, rlabel: null, ys: sp.ys};
  const holds = Object.entries(S.holdings).map(([a, h]) => ({a, h, v: h.qty * (priceOf(a + 'USDT') ?? h.cost / h.qty)})).sort((x, y) => y.v - x.v);
  const rlabel = {Live: 'past 5 min', '1D': 'today', '1W': 'this week', '1M': 'this month', All: 'all time'}[S.pnlRange];
  const pv = perpValue(), pu = S.positions.reduce((s, p) => s + posUpnl(p), 0);
  const sent = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'].map(s => { loadSentiment(s); return sentiCard(s); }).join('');
  const hide = S.look.hide, blocks = {
    cash: () => `<div class="bal2">
      <button data-go="cash"><small>${ICON.wallet}Cash</small><b class="num">${hide ? '•••••' : fmtUSD(freeCash())}</b></button>
      <button data-tab-go="perps"><small>${ICON.bolt}Perps</small><b class="num">${hide ? '•••••' : fmtUSD(pv)}</b>${S.positions.length && !hide ? `<small class="num ${cls(pu)}">${fmtSigned(pu)}</small>` : ''}</button>
    </div>`,
    league: () => leaguePill(),
    alloc: () => ready ? allocHTML(holds, pv, eq) : '',
    tokens: () => `<h2 class="h2">Tokens</h2>
    ${holds.length ? holds.map(({a, h, v: val}) => { const pnl = val - h.cost;
      return rowCoin(a + 'USDT', {sub: hide ? esc(a) : `${fmtQ(h.qty)} ${esc(a)}`, right: hide ? '•••••' : fmtUSD(val), rsub: `<span class="${cls(pnl)}">${hide ? fmtPct(h.cost ? pnl / h.cost * 100 : 0) : fmtSigned(pnl)}</span>`}); }).join('')
      : `<button class="row" data-quick="BTCUSDT">${coinHTML('BTC')}<span class="nm"><b>Buy $100 of Bitcoin</b><small>Your first trade, with paper money</small></span><span class="vl"><b class="gold">${ICON.chev.replace('<svg', '<svg style="width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.4"')}</b></span></button>`}`,
    perps: () => S.positions.length ? `<h2 class="h2">Perps<small>${S.positions.length} open</small></h2>${S.positions.map(p => swipeRow(posRow(p), 'close:' + p.id, 'Close', 'red')).join('')}` : '',
    mood: () => sent ? `<h2 class="h2">Market mood</h2><div class="hscroll">${sent}</div>` : '',
    watch: () => `<h2 class="h2">Watchlist<small>${S.watch.length}</small></h2>
    ${S.watch.map(s => swipeRow(rowCoin(s, {spark: true}), 'unwatch:' + s, 'Remove', 'red')).join('')}
    ${S.watch.length ? '<p class="sw-hint">Swipe a row left to remove it.</p>' : ''}`
  };
  v.innerHTML = `
    <div class="hero">
      <small>Total balance <button class="eye" data-hide aria-label="${hide ? 'Show' : 'Hide'} balances">${hide ? ICON.eyeoff : ICON.eye}</button></small>
      <div class="bal num">${hide ? '<span class="masked">••••••</span>' : ready ? balParts(eq) : '<span>$—</span>'}</div>
      <div class="chg num">${hide ? '' : `<span class="${cls(chg)}">${fmtSigned(chg)}</span>`}<span class="pill ${cls(chg)}">${fmtPct(pct)}</span><span class="muted" style="font-weight:500">${rlabel}</span></div>
    </div>
    <div class="spark" id="spark">${sp.svg}<b class="sc-line"></b><i style="left:calc(${sp.x}% - 4.5px);top:calc(${sp.y}% - 4.5px)"></i></div>
    <div class="ranges">${Object.keys(SPANS).map(r => `<button data-prange="${r}" class="${r === S.pnlRange ? 'on' : ''}${r === 'Live' ? ' live' : ''}">${r === 'Live' ? '<i class="ldot"></i>' : ''}${r}</button>`).join('')}</div>
    ${S.look.home.filter(([, on]) => on).map(([k]) => blocks[k] ? blocks[k]() : '').join('\n')}
    <button class="pillbtn home-edit" data-look-home>Edit Home</button>
    <p class="pr-foot" style="margin-top:22px">Paper money only. Prices live from Binance.</p>`;
}
document.getElementById('views').addEventListener('click', e => {
  const t = e.target;
  if (t.closest('[data-hide]')){ S.look.hide = !S.look.hide; save(); haptic(); return renderTab(true); }
  if (t.closest('[data-look-home]')) return openHomeLayout();
  const r = t.closest('[data-prange]'); if (r){ S.pnlRange = r.dataset.prange; save(); return renderTab(true); }
  const tg = t.closest('[data-tab-go]'); if (tg) return setTab(tg.dataset.tabGo);
  const c = t.closest('[data-coin]'); if (c) return openToken(c.dataset.coin);
  const p = t.closest('[data-perp]'); if (p) return openPerp(p.dataset.perp);
  const ps = t.closest('[data-pos]'); if (ps){ const x = S.positions.find(y => y.id === ps.dataset.pos); return x && openPerp(x.sym); }
  const q = t.closest('[data-quick]'); if (q) return openTrade(q.dataset.quick, 'buy', {amount: 100});
  const g = t.closest('[data-go]'); if (g && g.dataset.go === 'cash') return openSearch();
  onPerpsClick(e); onLeagueClick(e); onProfileClick(e);
});

/* Drag a finger along the portfolio line to see past values */
let HOME_SER = null, SCRUB = false;
(function homeScrub(){
  const views = document.getElementById('views');
  const at = (e, sp) => {
    const r = sp.getBoundingClientRect(), H = HOME_SER; if (!H) return;
    const n = H.ys.length, fx = clamp((e.clientX - r.left) / r.width * 100, 0, 100);
    let k = 0; for (let i = 1; i < n; i++) if (Math.abs(H.ys[i][0] - fx) < Math.abs(H.ys[k][0] - fx)) k = i;
    const [t, v] = H.pts[k], [x, y] = H.ys[k], chg = v - H.startV, pct = H.startV ? chg / H.startV * 100 : 0;
    const hero = $('#v-home .hero');
    if (!S.look.hide) hero.querySelector('.bal').innerHTML = balParts(v);
    hero.querySelector('.chg').innerHTML = `<span class="${cls(chg)}">${fmtSigned(chg)}</span><span class="pill ${cls(chg)}">${fmtPct(pct)}</span><span class="muted" style="font-weight:500">${k === n - 1 ? 'now' : (S.pnlRange === 'Live' ? new Date(t).toLocaleTimeString('en-GB') : new Date(t).toLocaleString('en-GB', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}))}</span>`;
    sp.querySelector('i').style.cssText = `left:calc(${x}% - 4.5px);top:calc(${y}% - 4.5px)`;
    const ln = sp.querySelector('.sc-line'); ln.style.left = x + '%'; ln.style.opacity = 1;
    if (k !== at.k){ at.k = k; haptic(3); }
  };
  views.addEventListener('pointerdown', e => { const sp = e.target.closest('#spark'); if (!sp) return; SCRUB = true; sp.classList.add('scrub'); at(e, sp); });
  views.addEventListener('pointermove', e => { if (!SCRUB) return; const sp = $('#spark'); sp && at(e, sp); });
  const end = () => { if (!SCRUB) return; SCRUB = false; renderTab(true); };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
})();

/* ---------- Perps tab ---------- */
let PSEG = 'perps', PCHIP = 'traded', PMORE = false, TCHIP = 'trending';
function perpList(){
  const list = PERPS.map(a => a + 'USDT').filter(s => tickers[s]);
  const vol = s => FUT[s]?.qv ?? tickers[s]?.qv ?? 0;
  if (PCHIP === 'star') return list.filter(s => S.watch.includes(s));
  if (PCHIP === 'gainers') return list.sort((a, b) => tickers[b].chg - tickers[a].chg);
  if (PCHIP === 'losers') return list.sort((a, b) => tickers[a].chg - tickers[b].chg);
  return list.sort((a, b) => vol(b) - vol(a));
}
function tokenList(){
  const list = (ALL || accountSymbols()).filter(s => tickers[s] && tickers[s].qv > 2e6);
  if (TCHIP === 'star') return S.watch.filter(s => tickers[s]);
  if (TCHIP === 'gainers') return [...list].sort((a, b) => tickers[b].chg - tickers[a].chg).slice(0, 25);
  if (TCHIP === 'losers') return [...list].sort((a, b) => tickers[a].chg - tickers[b].chg).slice(0, 25);
  return list.slice(0, 25);
}
function renderPerps(v){
  if (!ALL) loadAll();
  if (futOK == null) loadFutures();
  const seg = `<div class="ptop"><div class="seg2"><button data-pseg="perps" class="${PSEG === 'perps' ? 'on' : ''}">Perps</button><button data-pseg="tokens" class="${PSEG === 'tokens' ? 'on' : ''}">Tokens</button></div></div>`;
  if (PSEG === 'tokens'){
    const list = tokenList();
    v.innerHTML = seg + `<div class="chips">${[['trending', 'Trending'], ['gainers', 'Top gainers'], ['losers', 'Top losers'], ['star', '★ Watchlist']].map(([k, l]) => `<button data-tchip="${k}" class="${TCHIP === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${list.length ? list.map((s, i) => rowCoin(s, {rank: TCHIP === 'trending' && i < 3 ? i + 1 : 0, sub: 'Vol $' + fmtBig(tickers[s].qv)})).join('') : skeletonRows()}`;
    return;
  }
  const list = perpList(), shown = PMORE ? list : list.slice(0, 8), pv = perpValue(), pu = S.positions.reduce((s, p) => s + posUpnl(p), 0);
  const sent = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XRPUSDT'].map(s => { loadSentiment(s); return sentiCard(s); }).join('');
  v.innerHTML = seg + `
    <div class="hero" style="padding-top:0"><small>Perps balance</small><div class="bal num" style="font-size:40px">${balParts(pv)}</div>
      ${S.positions.length ? `<div class="chg num"><span class="${cls(pu)}">${fmtSigned(pu)}</span><span class="muted" style="font-weight:500">unrealized</span></div>` : `<div class="chg muted" style="font-weight:500">Go long or short with up to 40x leverage</div>`}</div>
    ${S.positions.length ? `<h2 class="h2">Your positions${S.positions.length > 1 ? `<button class="h2-act" data-closeall>Close all</button>` : `<small>1</small>`}</h2>${S.positions.map(p => swipeRow(posRow(p), 'close:' + p.id, 'Close', 'red')).join('')}` : ''}
    <h2 class="h2">Explore perps</h2>
    <div class="chips">${[['star', '★'], ['traded', 'Most traded'], ['gainers', 'Top gainers'], ['losers', 'Top losers']].map(([k, l]) => `<button data-pchip="${k}" class="${PCHIP === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    ${shown.length ? shown.map((s, i) => rowCoin(s, {tap: 'perp', lev: levCap(base(s)), rank: PCHIP === 'traded' && i < 3 ? i + 1 : 0, sub: 'Vol $' + fmtBig(FUT[s]?.qv ?? tickers[s].qv)})).join('') : PCHIP === 'star' ? '<div class="empty">Star a coin to see it here.</div>' : skeletonRows()}
    ${list.length > 8 ? `<button class="more" data-pmore>${PMORE ? 'Show less' : 'Show more'}</button>` : ''}
    ${sent ? `<h2 class="h2">Market mood</h2><div class="hscroll">${sent}</div>` : ''}
    <button class="learn" data-learn><b>New to perps?</b><small>Learn the basics of leverage, liquidation and funding in two minutes.</small><em>Learn the basics →</em></button>`;
}
const skeletonRows = () => Array.from({length: 5}, () => '<div class="skel" style="height:64px;margin-top:8px;border-radius:20px"></div>').join('');
function onPerpsClick(e){
  const t = e.target;
  const s = t.closest('[data-pseg]'); if (s){ PSEG = s.dataset.pseg; return renderTab(true); }
  const c = t.closest('[data-pchip]'); if (c){ PCHIP = c.dataset.pchip; PMORE = false; return renderTab(true); }
  const tc = t.closest('[data-tchip]'); if (tc){ TCHIP = tc.dataset.tchip; return renderTab(true); }
  if (t.closest('[data-pmore]')){ PMORE = !PMORE; return renderTab(true); }
  if (t.closest('[data-closeall]')) return openCloseAll();
  if (t.closest('[data-learn]')) openLearn();
}
function openLearn(){
  openSheet(`<header><h2>Perps in two minutes</h2><button class="x-btn" data-close aria-label="Close">×</button></header><div class="mbody">
    <div class="ob-li"><b>Long or short</b><span>Go long if you think the price will rise, short if you think it will fall. You can make money both ways.</span></div>
    <div class="ob-li"><b>Leverage</b><span>10x leverage means $100 of your money controls a $1,000 position. Gains and losses are 10 times bigger.</span></div>
    <div class="ob-li"><b>Liquidation</b><span>If the price moves against you by about 1 ÷ leverage (10% at 10x), the position closes and you lose the money you put in.</span></div>
    <div class="ob-li"><b>Take profit &amp; stop loss</b><span>Set a price to close automatically in profit, and another to cap your loss. A stop loss is your seat belt.</span></div>
    <div class="ob-li"><b>Here it’s practice</b><span>Caravel uses live prices and real fees (0.05% per side) but paper money. Funding payments are not charged.</span></div>
    <button class="btn gold wide" data-close>Got it</button></div>`);
}

/* ---------- League ---------- */
const LCOL = ['#9db7f5', '#f2a7b8', '#a8e0c5', '#c9b6f5', '#f5c99d'];
const lav = (x, big) => x.me ? `<span class="lav${big ? ' big' : ''}">${avatarHTML()}</span>` : x.av ? `<span class="lav${big ? ' big' : ''}"><img class="av-img" src="${x.av}" alt=""></span>` : `<span class="lav${big ? ' big' : ''}" style="--c:${LCOL[[...x.h].reduce((a, c) => a + c.charCodeAt(0), 0) % 5]}">${esc((x.h[0] || '?').toUpperCase())}</span>`;
function renderLeague(v){
  const rows = leagueRows();
  const podium = rows.length > 1 ? `<div class="podium">${[1, 0, 2].filter(i => rows[i]).map(i => `<div class="pod p${i + 1}">${lav(rows[i], i === 0)}<b>${rows[i].me ? 'You' : '@' + esc(rows[i].h)}</b><span class="num ${cls(rows[i].r)}">${fmtPct(rows[i].r)}</span><div class="step num">${i + 1}</div></div>`).join('')}</div>` : '';
  v.innerHTML = `<h2 class="h2 lg-title">League</h2>
    <p class="lg-intro">Everyone starts with the same $10,000. Ranked by return minus half of the worst drop, so steady beats lucky.</p>
    ${podium}
    <div style="margin-top:${podium ? 0 : 14}px">${rows.map((x, i) => `<div class="lrow${x.me ? ' me' : ''}"${x.social ? ` data-u="${esc(x.h)}"` : ''}><span class="rk num${i === 0 ? ' g' : ''}">${i + 1}</span>${lav(x)}<span class="nm"><b>${x.me ? 'You' : '@' + esc(x.h)}</b><small class="num">${x.n} trades · worst drop ${x.d.toFixed(1)}%</small></span><span class="r num ${cls(x.r)}">${fmtPct(x.r)}</span>${x.me || x.social ? '<span class="del"></span>' : `<button class="del" data-lgdel="${esc(x.h)}" aria-label="Remove @${esc(x.h)}">×</button>`}</div>`).join('')}</div>
    ${rows.length < 2 ? '<div class="empty"><b>Just you so far</b>Invite friends below and see who trades best.</div>' : ''}
    <div class="invite"><b>Invite friends</b><small>Send your code. They paste it in their Caravel, and you paste theirs here. Send a fresh code to update your score.</small>
      <button class="btn gold" data-lgcopy>Copy my code</button>
      <div class="in"><input id="lg-in" autocomplete="off" placeholder="Paste a friend’s code (CRV-…)"><button class="btn dark" data-lgadd style="height:46px">Add</button></div></div>`;
  window.Social && Social.league(v);
}
function onLeagueClick(e){
  const t = e.target;
  if (t.closest('[data-lgcopy]')){
    const code = lgCode(), txt = `Join my Caravel paper league! Paste my code in the League tab: ${code}`;
    if (navigator.share) navigator.share({text: txt}).catch(() => {});
    else navigator.clipboard?.writeText(txt).then(() => toast('Code copied. Send it to a friend.', 'ok'), () => toast(code));
    return;
  }
  if (t.closest('[data-lgadd]')){ if (addLeagueCode($('#lg-in').value)) renderTab(true); return; }
  const d = t.closest('[data-lgdel]'); if (d){ S.league = S.league.filter(x => x.h !== d.dataset.lgdel); save(); renderTab(true); }
}

/* ---------- Profile (Fleet style) ---------- */
let PTAB = 'open';
function renderProfile(v){
  const pr = S.profile, st = myStats(), ts = tradeStats(), rows = leagueRows(), rk = rows.findIndex(x => x.me);
  const top = rows.length > 1 ? Math.max(1, Math.round((rk + 1) / rows.length * 100)) : null;
  let tab = '';
  if (PTAB === 'open'){
    const holds = Object.entries(S.holdings);
    tab = holds.length || S.positions.length ? holds.map(([a, h]) => { const val = h.qty * (priceOf(a + 'USDT') ?? h.cost / h.qty), pnl = val - h.cost;
      return rowCoin(a + 'USDT', {sub: `${fmtQ(h.qty)} ${esc(a)}`, right: fmtUSD(val), rsub: `<span class="${cls(pnl)}">${fmtPct(pnl / h.cost * 100)}</span>`}); }).join('') + S.positions.map(posRow).join('')
      : '<div class="empty"><b>No open positions</b>Your coins and perps show here.</div>';
  } else if (PTAB === 'closed'){
    const c = S.history.filter(h => h.pnl != null).slice(0, 40);
    tab = c.length ? c.map(histRow).join('') : '<div class="empty"><b>No closed trades yet</b>Sell a coin or close a perp to see your results.</div>';
  } else {
    const all = Object.entries(S.notes).flatMap(([s, arr]) => arr.map(n => ({...n, s}))).sort((a, b) => b.ts - a.ts);
    tab = all.length ? all.map(n => `<button class="note" data-coin="${n.s}" style="display:block;width:100%;text-align:left"><div class="meta">${coinHTML(base(n.s), true)}<b style="color:var(--text)">${esc(base(n.s))}</b> · ${fmtTime(n.ts)}</div><p>${esc(n.t)}</p></button>`).join('')
      : '<div class="empty"><b>No notes yet</b>Add a note on any coin page to remember why you traded.</div>';
  }
  const pb = document.getElementById('pbg'), pcss = bannerCSS();
  if (pb && pb.dataset.css !== pcss){ pb.dataset.css = pcss; pb.setAttribute('style', pcss); }  // the page behind the profile: the banner, blurred
  v.innerHTML = `<div class="px"><div class="px-banner${S.look.banLive && !pr.banner ? ' live' : ''}" style="${bannerCSS()}">${S.look.banLive && !pr.banner ? '<i></i><i></i>' : ''}</div>
    <div class="px-head">
      <div class="px-row1"><button class="px-av" data-pedit aria-label="Edit profile">${avatarHTML()}</button>
        <span class="px-acts"><button class="px-ic" data-pshare aria-label="Share profile">${ICON.share}</button><button class="px-edit" data-pedit>Edit profile</button></span></div>
      <div class="px-name">${esc(pr.name)}${top ? `<span class="tbadge">Top ${top}%</span>` : ''}</div>
      <div class="px-handle">@${esc(pr.handle)}</div>
      ${pr.bio ? `<div class="px-bio">${esc(pr.bio)}</div>` : ''}
      <div class="px-meta">${pr.loc ? `<span>${ICON.pin}${esc(pr.loc)}</span>` : ''}${pr.link ? `<a href="${esc(/^https?:/.test(pr.link) ? pr.link : 'https://' + pr.link)}" target="_blank" rel="noopener">${ICON.link}${esc(pr.link.replace(/^https?:\/\//, ''))}</a>` : ''}<span>${ICON.cal}Joined ${new Date(pr.joined).toLocaleDateString('en-GB', {month: 'long', year: 'numeric'})}</span></div>
      <div class="kpis"><div><span>Return</span><b class="num ${cls(st.r)}">${fmtPct(st.r)}</b></div><div><span>Win rate</span><b class="num">${ts.win == null ? '—' : nf(ts.win, 0) + '%'}</b></div><div><span>Trades</span><b class="num">${S.history.length}</b></div></div>
    </div>
    <div class="px-tabs"><div class="seg2">${[['open', 'Open'], ['closed', 'Closed'], ['notes', 'Notes']].map(([k, l]) => `<button data-ptab="${k}" class="${PTAB === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <div style="padding:12px 16px 0">${tab}</div></div>`;
  window.Social && Social.profile(v);
}
function histRow(h){
  const a = base(h.sym), perp = h.type === 'perp';
  const what = perp ? `${ACT_LABEL[h.act] || 'Trade'}${h.part ? ' ' + h.part + '%' : ''} ${h.pside} ${h.lev}x` : `${h.side === 'buy' ? 'Bought' : 'Sold'}${({recurring: ' · recurring', limit: ' · limit', tp: ' · take profit', sl: ' · stop loss'})[h.type] || ''}`;
  const tag = h.pnl != null ? `button class="hist" data-ghost="${h.id}"` : 'div class="hist"';
  return `<${tag}><span class="ic">${h.side === 'buy' ? ICON.buy : ICON.sell}</span><span class="nm"><b>${esc(a)} · ${what}</b><small>${fmtTime(h.ts)} · ${fmtQ(h.qty)} at $${fmtP(h.price)}</small></span>
    <span class="vl num">${h.pnl != null ? `<span class="${cls(h.pnl)}">${fmtSigned(h.pnl)}</span>` : fmtUSD(h.total)}<small>${h.pnl != null ? fmtUSD(h.total) : 'fee ' + fmtUSD(h.fee)}</small></span></${h.pnl != null ? 'button' : 'div'}>`;
}

/* ---------- Ghost trade: what a closed trade would have done if you had held it, or let TP / SL work ---------- */
document.addEventListener('click', e => { const g = e.target.closest('[data-ghost]'); if (g) openGhost(g.dataset.ghost); });
const GIVS = [['1m', 6e4], ['5m', 3e5], ['15m', 9e5], ['1h', 36e5], ['4h', 144e5], ['1d', 864e5]];
function ghostSim(h, bars, now){
  const perp = h.type === 'perp', dir = perp && h.pside === 'short' ? -1 : 1, exit = h.price, q = h.qty;
  const at = lvl => h.pnl + dir * q * (lvl - exit);
  const liq = perp ? (h.liq ?? (h.entry && h.lev ? liqPrice(h.pside, h.entry, h.lev) : null)) : null;
  const after = bars.filter(b => b.t >= h.ts);
  const hitLiq = b => liq != null && (dir > 0 ? b.l <= liq : b.h >= liq);
  const lost = () => h.margin != null ? -(h.margin + (h.ofee || 0)) : at(liq);   // liquidation loses the whole margin
  // held until now
  let held = {pnl: at(now), px: now, end: 'now'};
  for (const b of after) if (hitLiq(b)){ held = {pnl: lost(), px: liq, t: b.t, end: 'liq'}; break; }
  // let TP / SL do the work (only when you closed by hand and had set them)
  let plan = null;
  if (perp && h.act === 'close' && (h.tp || h.sl)){
    plan = {pnl: at(now), px: now, end: 'open'};
    for (const b of after){
      const sl = h.sl && (dir > 0 ? b.l <= h.sl : b.h >= h.sl), tp = h.tp && (dir > 0 ? b.h >= h.tp : b.l <= h.tp);
      if (sl){ plan = {pnl: at(h.sl), px: h.sl, t: b.t, end: 'sl'}; break; }   // both in one candle: assume the stop came first
      if (tp){ plan = {pnl: at(h.tp), px: h.tp, t: b.t, end: 'tp'}; break; }
      if (hitLiq(b)){ plan = {pnl: lost(), px: liq, t: b.t, end: 'liq'}; break; }
    }
  }
  return {held, plan, liq};
}
function ghostSVG(h, bars, g){
  const W = 360, H = 170, P = 12, t0 = bars[0].t, t1 = bars[bars.length - 1].t;
  const vis = [...bars.flatMap(b => [b.h, b.l]), h.price, ...(h.entry && h.opened >= t0 ? [h.entry] : [])];
  let mn = Math.min(...vis), mx = Math.max(...vis);
  const span0 = mx - mn;
  for (const x of [h.tp, h.sl, g.liq]) if (x > 0 && x > mn - span0 * .6 && x < mx + span0 * .6){ mn = Math.min(mn, x); mx = Math.max(mx, x); }
  const rg = mx - mn || 1, X = t => P + (t - t0) / (t1 - t0 || 1) * (W - P * 2), Y = v => P + (1 - (v - mn) / rg) * (H - P * 2);
  const path = bs => bs.map((b, i) => (i ? 'L' : 'M') + X(b.t).toFixed(1) + ' ' + Y(b.c).toFixed(1)).join('');
  const before = bars.filter(b => b.t <= h.ts), after = bars.filter(b => b.t >= h.ts);
  const hl = (v, c, l) => v != null && v >= mn && v <= mx ? `<line x1="${P}" x2="${W - P}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="${c}" stroke-width="1" stroke-dasharray="3 4" opacity=".7" vector-effect="non-scaling-stroke"/>` : '';
  const lab = (v, c, l) => v != null && v >= mn && v <= mx ? `<span class="gh-lab" style="top:${(Y(v) / H * 100).toFixed(1)}%;color:${c}">${l}</span>` : '';
  const dot = (t, v, c, r = 4.5, ring = '#000') => `<i class="gh-dot" style="left:${(X(t) / W * 100).toFixed(2)}%;top:${(Y(v) / H * 100).toFixed(2)}%;--c:${c};--r:${r}px;--ring:${ring}"></i>`;
  const end = g.plan && g.plan.t ? g.plan : g.held.t ? g.held : null;
  return `<div class="gh-svgw"><svg class="gh-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
    ${hl(h.tp, G)}${hl(h.sl, R)}${hl(g.liq, '#ff9f43')}
    <path d="${path([...before, {t: h.ts, c: h.price}])}" fill="none" stroke="${ACC}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
    <path class="gh-line" d="${path([{t: h.ts, c: h.price}, ...after])}" fill="none" stroke="rgba(235,235,245,.6)" stroke-width="2" stroke-dasharray="4 5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>
    ${lab(h.tp, G, 'TP')}${lab(h.sl, R, 'SL')}${lab(g.liq, '#ff9f43', 'Liq')}
    ${h.opened >= t0 && h.entry ? dot(h.opened, h.entry, '#f5f5f7', 4) : ''}
    ${end ? dot(end.t, end.px, end.end === 'tp' ? G : R, 4) : ''}
    ${dot(h.ts, h.price, ACC, 5.5)}${dot(t1, bars[bars.length - 1].c, 'rgba(235,235,245,.8)', 3.5)}</div>`;
}
async function openGhost(id){
  const h = S.history.find(x => x.id === id); if (!h) return;
  const a = base(h.sym), perp = h.type === 'perp', name = perp ? `${h.pside} ${h.lev}x` : 'sell';
  const L = openSheet(`<header><h2>Ghost trade</h2><button class="x-btn" data-close aria-label="Close">×</button></header>
    <div class="gh"><p class="sub">${esc(a)} ${name} · closed ${fmtTime(h.ts)} at $${fmtP(h.price)}</p><div class="gh-ch"><div class="gh-wait"></div></div><div class="gh-body"></div></div>`);
  const w = L.el;
  try {
    const now = Date.now(), el = Math.max(now - h.ts, 6e4);
    const start = Math.max(Math.min(h.opened || Infinity, h.ts - Math.max(el * .5, 36e5)), h.ts - 30 * 864e5);
    const [iv, ms] = GIVS.find(([, m]) => (now - start) / m <= 900) || GIVS[GIVS.length - 1];
    const k = await klines(h.sym, iv, Math.min(1000, Math.ceil((now - start) / ms) + 2));
    const bars = k.map(r => ({t: +r[0], h: +r[2], l: +r[3], c: +r[4]})).filter(b => b.t >= start - ms);
    const px = priceOf(h.sym) ?? bars[bars.length - 1]?.c;
    if (bars.length < 2 || px == null) throw 0;
    if (bars[bars.length - 1].t < now - ms) bars.push({t: now, h: px, l: px, c: px}); else bars[bars.length - 1].c = px;
    const g = ghostSim(h, bars, px), real = h.pnl;
    const END = {now: 'If you had held', liq: 'If you had held: liquidated', open: 'With your TP / SL: still open', tp: 'With your TP / SL: take profit', sl: 'With your TP / SL: stop loss'};
    const row = (l, v, sub, real) => `<div class="gh-row${real ? ' real' : ''}"><span>${l}${sub ? `<small>${sub}</small>` : ''}</span><b class="num ${cls(v)}">${fmtSigned(v)}</b></div>`;
    const alts = [['held', g.held], ...(g.plan ? [['plan', g.plan]] : [])];
    const best = alts.reduce((b, x) => x[1].pnl > b[1].pnl ? x : b, alts[0]), diff = best[1].pnl - real;
    const verdict = Math.abs(diff) < Math.max(.5, Math.abs(real) * .02) ? 'About the same as what you did.'
      : diff > 0 ? `${best[0] === 'plan' ? 'Letting your TP / SL work' : 'Holding'} would have made <b class="up">${fmtUSD(diff)}</b> more.`
      : `Good call: closing when you did saved you <b class="up">${fmtUSD(-diff)}</b>.`;
    w.querySelector('.gh-ch').innerHTML = ghostSVG(h, bars, g) + `<div class="gh-leg"><span><i style="background:${ACC}"></i>What happened</span><span><i class="dash"></i>Ghost after you closed</span></div>`;
    w.querySelector('.gh-body').innerHTML = `<p class="gh-v">${verdict}</p>
      <div class="gh-rows">${row('You closed', real, `at $${fmtP(h.price)}`, true)}
      ${row(END[g.held.end], g.held.pnl, g.held.end === 'liq' ? `at $${fmtP(g.held.px)} · ${fmtTime(g.held.t)}` : `price now $${fmtP(px)}`)}
      ${g.plan ? row(END[g.plan.end], g.plan.pnl, g.plan.t ? `at $${fmtP(g.plan.px)} · ${fmtTime(g.plan.t)}` : `TP ${h.tp ? '$' + fmtP(h.tp) : 'none'} · SL ${h.sl ? '$' + fmtP(h.sl) : 'none'} · value now`) : ''}</div>
      <p class="gh-note">Ghost results use ${iv} candles and leave out fees and funding after the close.</p>`;
  } catch {
    w.querySelector('.gh-ch').innerHTML = '<p class="sub">Could not load prices for this trade. Check your connection.</p>';
  }
}

function onProfileClick(e){
  const t = e.target;
  const pt = t.closest('[data-ptab]'); if (pt){ PTAB = pt.dataset.ptab; return renderTab(true); }
  if (t.closest('[data-pedit]')) return openEditProfile();
  if (t.closest('[data-pshare]')) return shareProfile();
}
function shareProfile(){
  const st = myStats(), txt = `I'm @${S.profile.handle} on Caravel: ${fmtPct(st.r)} on paper since ${fmtDay(S.profile.joined)}. Join my league with code ${lgCode()}`;
  if (navigator.share) navigator.share({text: txt, url: location.origin}).catch(() => {});
  else navigator.clipboard?.writeText(txt).then(() => toast('Copied to share.', 'ok'));
}
function openEditProfile(){
  const d = {...S.profile};
  const paint = w => {
    w.querySelector('#pe-prev').innerHTML = `<div class="px-banner" style="${bannerCSS(d)};height:120px;border-radius:20px"></div>
      <button class="px-av" data-pe="av" style="margin:-40px 0 0 14px;position:relative;width:76px;height:76px">${avatarHTML(d)}</button>`;
    w.querySelectorAll('[data-ban]').forEach(b => b.classList.toggle('on', !d.banner && d.bannerStyle === b.dataset.ban));
  };
  openSheet(`<header><h2>Edit profile</h2><button class="x-btn" data-close aria-label="Close">×</button></header>
    <div class="mbody"><div id="pe-prev"></div>
      <div style="display:flex;gap:8px"><button class="btn dark" data-pe="av" style="flex:1;height:44px;font-size:14px">Change photo</button><button class="btn dark" data-pe="ban" style="flex:1;height:44px;font-size:14px">Banner photo</button></div>
      <div class="sw-row">${Object.entries(BANNERS).map(([k, b]) => `<button data-ban="${k}" style="background:${b}" aria-label="${k} banner"></button>`).join('')}</div>
      <label class="f"><span>Name</span><input id="pe-name" maxlength="30" value="${esc(d.name)}"></label>
      <label class="f"><span>Username</span><input id="pe-handle" maxlength="20" autocapitalize="off" spellcheck="false" value="${esc(d.handle)}"></label>
      <label class="f"><span>Bio</span><textarea id="pe-bio" rows="3" maxlength="160">${esc(d.bio)}</textarea></label>
      <label class="f"><span>Location</span><input id="pe-loc" maxlength="30" value="${esc(d.loc)}"></label>
      <label class="f"><span>Website</span><input id="pe-link" maxlength="60" inputmode="url" autocapitalize="off" value="${esc(d.link)}"></label>
      ${d.avatar ? '<button class="btn red" data-pe="rmav" style="height:44px;font-size:14px">Remove photo</button>' : ''}
      <button class="btn gold wide" data-pe="save">Save</button></div>`, {onMount: w => {
    paint(w);
    w.addEventListener('click', e => {
      const b = e.target.closest('[data-ban]'); if (b){ d.bannerStyle = b.dataset.ban; d.banner = null; return paint(w); }
      const a = e.target.closest('[data-pe]'); if (!a) return;
      const k = a.dataset.pe;
      if (k === 'av') pickImage(256, 256, url => { d.avatar = url; paint(w); });
      else if (k === 'ban') pickImage(900, 350, url => { d.banner = url; paint(w); });
      else if (k === 'rmav'){ d.avatar = null; a.remove(); paint(w); }
      else if (k === 'save'){
        const name = w.querySelector('#pe-name').value.trim(), handle = w.querySelector('#pe-handle').value.replace(/[^\w.]/g, '').slice(0, 20);
        if (!name) return toast('Type a name.', 'warn');
        Object.assign(d, {name, handle: handle || S.profile.handle, bio: w.querySelector('#pe-bio').value.trim(), loc: w.querySelector('#pe-loc').value.trim(), link: w.querySelector('#pe-link').value.trim()});
        const old = S.profile; S.profile = d;
        try { localStorage.setItem(STORE, JSON.stringify(S)); } catch { S.profile = old; return toast('Those pictures are too big to save. Try smaller ones.', 'err'); }
        closeLayer(); toast('Profile saved.', 'ok');
      }
    });
  }});
}

/* Last time this device synced with the cloud (cloud.js keeps it in caravel.sync) */
function syncedAgo(){
  let at = 0; try { at = Date.parse(JSON.parse(localStorage.getItem('caravel.sync') || '{}').at) || 0; } catch {}
  if (!at) return 'On';
  const m = Math.round((Date.now() - at) / 60000);
  return m < 1 ? 'Synced now' : m < 60 ? `Synced ${m}m ago` : m < 1440 ? `Synced ${Math.round(m / 60)}h ago` : `Synced ${Math.round(m / 1440)}d ago`;
}
/* ---------- Side drawer (swipe from the left edge, or tap the logo) ---------- */
function renderDrawer(){
  const pr = S.profile, it = (k, ic, l, em = '') => `<button class="dr-it" data-dr="${k}">${ICON[ic]}<span>${l}</span>${em ? `<em>${em}</em>` : ''}</button>`;
  const signed = window.CaravelCloud && CaravelCloud.signedIn();
  $('#drawer').innerHTML = `
    <div class="dr-brand">${MARK}<span>caravel</span></div>
    <button class="dr-me" data-dr="profile"><span class="av">${avatarHTML()}</span><span><b>${esc(pr.name)}</b><small>@${esc(pr.handle)}</small></span></button>
    <div class="dr-sec">Trading</div>
    ${it('stats', 'stats', 'Stats')}${it('history', 'clock', 'History', S.history.length || '')}${it('recurring', 'repeat', 'Recurring buys', S.recurring.length || '')}${it('orders', 'limit', 'Open orders', S.orders.length || '')}${it('watch', 'star', 'Watchlist', S.watch.length)}
    <div class="dr-sec">App</div>
    ${it('cloud', 'cloud', 'Account & sync', signed ? syncedAgo() : '')}${it('look', 'brush', 'Appearance')}${it('settings', 'gear', 'Settings')}
    <div class="dr-sec">Help</div>
    ${it('learn', 'help', 'How perps work')}${it('help', 'help', 'Help & FAQ')}${it('privacy', 'lock', 'Privacy')}
    <div class="dr-foot"><span class="muted" style="font-size:12.5px">Caravel · paper trading</span><button class="pillbtn" data-dr="reset">Reset</button></div>`;
}
function openDrawer(){ renderDrawer(); document.body.classList.add('drawer-open'); $('#drawer').setAttribute('aria-hidden', 'false'); haptic(6); }
function closeDrawer(){ document.body.classList.remove('drawer-open'); $('#drawer').setAttribute('aria-hidden', 'true'); }
$('#brand').onclick = openDrawer;
$('#drawer-bg').onclick = closeDrawer;
$('#drawer').addEventListener('click', e => {
  const b = e.target.closest('[data-dr]'); if (!b) return;
  const k = b.dataset.dr; closeDrawer();
  setTimeout(() => ({
    profile: () => setTab('profile'), stats: openStats, history: openHistory, recurring: openRecurringList, orders: openOrders,
    watch: openWatchlist, cloud: () => window.CaravelCloud ? CaravelCloud.open() : toast('Sync is not available right now.', 'warn'),
    settings: openSettings, look: openAppearance, learn: openLearn, help: openHelp,
    privacy: () => { location.href = 'privacy.html'; }, reset: confirmReset
  })[k]?.(), 120);
});
// Finger drag: from the left edge to open, on the drawer to close
(function drawerGestures(){
  const dr = $('#drawer'), bg = $('#drawer-bg');
  let x0 = null, y0 = 0, w = 0, mode = '', dx = 0, decided = false;
  const start = (e, m) => { if (LAYERS.length) return; const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; w = dr.offsetWidth; mode = m; dx = 0; decided = false; };
  const move = e => {
    if (x0 == null) return; const t = e.touches[0]; dx = t.clientX - x0;
    if (!decided){ if (Math.abs(t.clientY - y0) > 14 && Math.abs(dx) < 14){ x0 = null; return; } if (Math.abs(dx) < 8) return; decided = true; dr.classList.add('drag'); bg.classList.add('drag'); }
    const pos = mode === 'open' ? clamp(dx - w, -w, 0) : clamp(dx, -w, 0);
    dr.style.transform = `translateX(${pos}px)`; bg.style.opacity = 1 + pos / w; bg.style.pointerEvents = 'auto';
  };
  const end = () => {
    if (x0 == null) return; x0 = null;
    dr.classList.remove('drag'); bg.classList.remove('drag'); dr.style.transform = ''; bg.style.opacity = ''; bg.style.pointerEvents = '';
    if (!decided) return;
    if (mode === 'open') (dx > w * .3 ? openDrawer : closeDrawer)(); else (dx < -w * .25 ? closeDrawer : openDrawer)();
  };
  $('#edge').addEventListener('touchstart', e => start(e, 'open'), {passive: true});
  dr.addEventListener('touchstart', e => start(e, 'close'), {passive: true});
  bg.addEventListener('touchstart', e => start(e, 'close'), {passive: true});
  for (const el of [$('#edge'), dr, bg]){ el.addEventListener('touchmove', move, {passive: true}); el.addEventListener('touchend', end); el.addEventListener('touchcancel', end); }
  // also allow the swipe anywhere on the left 24px of the app, under the views
  document.getElementById('views').addEventListener('touchstart', e => { if (e.touches[0].clientX - $('#shell').getBoundingClientRect().left < 24) start(e, 'open'); }, {passive: true});
  document.getElementById('views').addEventListener('touchmove', move, {passive: true});
  document.getElementById('views').addEventListener('touchend', end);
})();
addEventListener('keydown', e => { if (e.key === 'Escape'){ if (document.body.classList.contains('drawer-open')) closeDrawer(); else if (LAYERS.length && !topLayer().lock) closeLayer(); } });

/* ---------- Drawer screens ---------- */
function openStats(){
  const st = myStats(), ts = tradeStats(), eq = equity();
  const kv = (k, v, c = '') => `<div class="kv"><span>${k}</span><b class="num ${c}">${v}</b></div>`;
  openSheet(`<header><h2>Stats</h2><button class="x-btn" data-close aria-label="Close">×</button></header><div class="mbody">
    <div class="pr-group" style="padding:8px 16px">${kv('Account value', fmtUSD(eq))}${kv('Total return', fmtPct(st.r), cls(st.r))}${kv('Profit / loss', fmtSigned(eq - START_CASH), cls(eq - START_CASH))}${kv('Worst drop from a peak', nf(st.d, 1) + '%')}</div>
    <div class="pr-group" style="padding:8px 16px">${kv('Closed trades', ts.n)}${kv('Win rate', ts.win == null ? '—' : nf(ts.win, 0) + '%')}${kv('Realized profit', fmtSigned(ts.realized), cls(ts.realized))}${kv('Average win', ts.avgW == null ? '—' : fmtUSD(ts.avgW), 'up')}${kv('Average loss', ts.avgL == null ? '—' : '-' + fmtUSD(ts.avgL), 'down')}${kv('Profit factor', ts.pf == null ? '—' : nf(ts.pf, 2))}${kv('Best trade', ts.n ? fmtSigned(ts.best) : '—')}${kv('Worst trade', ts.n ? fmtSigned(ts.worst) : '—')}${kv('Fees paid', fmtUSD(ts.fees))}</div>
    <p class="pr-foot">Profit factor = total won ÷ total lost. Above 1 means your wins outweigh your losses.</p>
    ${calHTML()}</div>`, {onMount: w => w.addEventListener('click', e => {
      const d = e.target.closest('[data-cd]'); if (!d) return;
      w.querySelectorAll('.cal .on').forEach(x => x.classList.remove('on')); d.classList.add('on');
      const v = d.dataset.cv, cap = w.querySelector('.cal-cap');
      cap.innerHTML = `${fmtDay(+d.dataset.cd)} · ${v === '' ? '<span class="muted">no data</span>' : `<b class="num ${cls(+v)}">${fmtSigned(+v)}</b>`}`;
    })});
}
/* Daily profit / loss: change of the account value from one day's close to the next */
function dailyPnl(){
  const day = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return +d; };
  const close = new Map();
  for (const [t, v] of S.eqHist) close.set(day(t), v);
  if (pricesReady()) close.set(day(Date.now()), equity());
  const out = new Map(); let prev = START_CASH;
  for (const [d, v] of [...close.entries()].sort((a, b) => a[0] - b[0])){ out.set(d, v - prev); prev = v; }
  return out;
}
function calHTML(){
  const pnl = dailyPnl(), today = new Date(); today.setHours(0, 0, 0, 0);
  const start = new Date(today); start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - 7 * 5); // 6 weeks, Monday first
  const vals = [...pnl.values()].map(Math.abs), mx = Math.max(1, ...vals);
  let cells = '', days = 0, up = 0, sum = 0;
  for (let d = new Date(start); d <= today || d.getDay() !== 1; d.setDate(d.getDate() + 1)){
    const t = +d, v = pnl.get(t), fut = t > +today;
    if (v != null && !fut){ days++; if (v > 0) up++; sum += v; }
    const a = v == null ? 0 : .18 + .82 * Math.min(1, Math.abs(v) / mx);
    const bg = v == null || fut ? '' : `background:${v >= 0 ? `rgba(61,214,140,${a.toFixed(2)})` : `rgba(255,107,107,${a.toFixed(2)})`}`;
    cells += fut ? '<i class="fut"></i>' : `<button data-cd="${t}" data-cv="${v == null ? '' : v.toFixed(2)}" class="${t === +today ? 'today' : ''}" style="${bg}" aria-label="${fmtDay(t)}"><span>${d.getDate()}</span></button>`;
  }
  return `<h3 class="cal-t">Daily profit / loss<small>last 6 weeks</small></h3>
    <div class="cal"><div class="cal-w">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<span>${x}</span>`).join('')}</div><div class="cal-g">${cells}</div>
    <p class="cal-cap">${days ? `${up} of ${days} days green · <b class="num ${cls(sum)}">${fmtSigned(sum)}</b>` : 'Days fill in as you use Caravel.'}</p></div>`;
}
function openHistory(){
  openSheet(`<header><h2>History</h2><button class="x-btn" data-close aria-label="Close">×</button></header><div>${S.history.length ? S.history.slice(0, 150).map(histRow).join('') : '<div class="empty"><b>No trades yet</b>Your buys, sells and perps show here.</div>'}</div>`);
}
function openOrders(){
  const paint = w => { w.querySelector('#ol').innerHTML = S.orders.length ? S.orders.map(o => `<div class="hist"><span class="ic">${o.side === 'buy' ? ICON.buy : ICON.sell}</span><span class="nm"><b>${o.side === 'buy' ? 'Buy' : 'Sell'} ${esc(base(o.sym))} at $${fmtP(o.price)}</b><small>${fmtQ(o.qty)} ${esc(base(o.sym))} · ${fmtTime(o.ts)}</small></span><button class="pillbtn btn dark" style="height:36px;padding:0 14px;font-size:13px" data-ocancel="${o.id}">Cancel</button></div>`).join('') : '<div class="empty"><b>No open orders</b>Limit orders wait here until the price is reached.</div>'; };
  openSheet(`<header><h2>Open orders</h2><button class="x-btn" data-close aria-label="Close">×</button></header><div id="ol"></div>`, {onMount: w => { paint(w);
    w.addEventListener('click', e => { const c = e.target.closest('[data-ocancel]'); if (!c) return; S.orders = S.orders.filter(o => o.id !== c.dataset.ocancel); save(); syncStream(); paint(w); toast('Order cancelled.', 'ok'); }); }});
}
function openRecurringList(){
  const paint = w => { w.querySelector('#rl').innerHTML = S.recurring.length ? S.recurring.map(r => `<div class="hist">${coinHTML(base(r.sym), true)}<span class="nm"><b>${fmtUSD(r.usd)} of ${esc(base(r.sym))} · ${FREQ[r.freq][0]}</b><small>${r.paused ? 'Paused' : 'Next ' + fmtTime(r.next)} · ${r.runs || 0} buys so far</small></span><button class="btn dark" style="height:36px;padding:0 12px;font-size:13px" data-rpause="${r.id}">${r.paused ? 'Resume' : 'Pause'}</button><button class="x-btn" style="width:36px;height:36px;font-size:18px" data-rdel="${r.id}" aria-label="Delete">×</button></div>`).join('')
    : '<div class="empty"><b>No recurring buys</b>Open a coin, tap Buy, and pick Recurring to buy a fixed amount every day, week or month.</div>'; };
  openSheet(`<header><h2>Recurring buys</h2><button class="x-btn" data-close aria-label="Close">×</button></header><div id="rl"></div><p class="pr-foot" style="margin-top:12px">Buys run while Caravel is open. If you were away on a buy date, it runs once when you come back.</p>`, {onMount: w => { paint(w);
    w.addEventListener('click', e => {
      const p = e.target.closest('[data-rpause]'), d = e.target.closest('[data-rdel]');
      if (p){ const r = S.recurring.find(x => x.id === p.dataset.rpause); r.paused = !r.paused; if (!r.paused && r.next < Date.now()) r.next = Date.now() + FREQ[r.freq][1]; save(); paint(w); }
      if (d){ S.recurring = S.recurring.filter(x => x.id !== d.dataset.rdel); save(); syncStream(); paint(w); toast('Recurring buy deleted.', 'ok'); }
    }); }});
}
function openWatchlist(){
  const paint = w => { w.querySelector('#wl').innerHTML = S.watch.map((s, i) => `<div class="hist">${coinHTML(base(s), true)}<span class="nm"><b>${esc(nameOf(base(s)))}</b><small>${esc(base(s))}</small></span><button class="x-btn" style="width:36px;height:36px;font-size:16px" data-wup="${i}" aria-label="Move up">↑</button><button class="x-btn" style="width:36px;height:36px;font-size:18px" data-wdel="${s}" aria-label="Remove">×</button></div>`).join('') || '<div class="empty">Your watchlist is empty. Tap ★ on any coin.</div>'; };
  openSheet(`<header><h2>Watchlist</h2><button class="x-btn" data-close aria-label="Close">×</button></header><div id="wl"></div><button class="btn dark wide" style="margin-top:12px" data-wadd>Add a coin</button>`, {onMount: w => { paint(w);
    w.addEventListener('click', e => {
      const u = e.target.closest('[data-wup]'), d = e.target.closest('[data-wdel]');
      if (u){ const i = +u.dataset.wup; if (i > 0){ [S.watch[i - 1], S.watch[i]] = [S.watch[i], S.watch[i - 1]]; save(); paint(w); } }
      if (d){ S.watch = S.watch.filter(s => s !== d.dataset.wdel); save(); syncStream(); paint(w); }
      if (e.target.closest('[data-wadd]')){ closeLayer(); openSearch(); }
    }); }});
}
function openSettings(){
  const tg = (k, l, sub, on) => `<button class="pr-row" data-set="${k}"><span class="pr-l">${l}<small>${sub}</small></span><span class="toggle${on ? ' on' : ''}"><i></i></span></button>`;
  const lvl = {new: 'Beginner', some: 'Some experience', pro: 'Regular trader'}[S.level] || 'Not set';
  openSheet(`<header><h2>Settings</h2><button class="x-btn" data-close aria-label="Close">×</button></header><div class="pr">
    <div class="pr-group">${tg('lev', 'Leverage (perps)', 'Show long / short with leverage', levOn())}</div>
    <div class="pr-group"><button class="pr-row" data-set="look"><span class="pr-l">Appearance<small>Background, colours, chart style, text size, sounds</small></span>${ICON.chev.replace('<svg', '<svg style="width:18px;height:18px;fill:none;stroke:var(--muted);stroke-width:2.2"')}</button></div>
    <div class="pr-group"><button class="pr-row" data-set="level"><span class="pr-l">Experience<small>${lvl}</small></span>${ICON.chev.replace('<svg', '<svg style="width:18px;height:18px;fill:none;stroke:var(--muted);stroke-width:2.2"')}</button>
      <button class="pr-row" data-set="cloud"><span class="pr-l">Account &amp; sync<small>Save your account to the cloud and use it on every device</small></span></button></div>
    <div class="pr-group"><button class="pr-row" data-set="reset"><span class="pr-l down">Reset paper account</span></button></div>
    <p class="pr-foot">Caravel uses paper money and live Binance prices. Nothing here is financial advice.</p></div>`, {onMount: w => w.addEventListener('click', e => {
    const b = e.target.closest('[data-set]'); if (!b) return;
    const k = b.dataset.set;
    if (k === 'lev'){ S.showLev = !levOn(); save(); b.querySelector('.toggle').classList.toggle('on', levOn()); }
    else if (k === 'look'){ closeLayer(); openAppearance(); }
    else if (k === 'level'){ closeLayer(); openLevel(); }
    else if (k === 'cloud'){ closeLayer(); window.CaravelCloud && CaravelCloud.open(); }
    else if (k === 'reset'){ closeLayer(); confirmReset(); }
  })});
}
/* ---------- Appearance screen ---------- */
function lookPreview(){
  const L = S.look, [, up, dn] = CANDLE_SETS[L.cs] || CANDLE_SETS.classic, cl = [40, 46, 43, 52, 49, 58, 55, 63, 60, 68, 64, 72, 70, 78];
  const y = v => 92 - (v - 34) * 1.6, grid = L.grid ? [25, 50, 75].map(g => `<path d="M0 ${g}H320" stroke="rgba(255,255,255,.06)"/>`).join('') : '';
  if (S.ctype === 'candles'){
    let po = 0, pc = 0;
    const c = cl.map((v, i) => { const o = i ? cl[i - 1] : v - 4, h = Math.max(o, v) + 3, l = Math.min(o, v) - 3; if (L.candle !== 'ha') return [o, h, l, v];
      const hc = (o + h + l + v) / 4, ho = i ? (po + pc) / 2 : (o + v) / 2; po = ho; pc = hc; return [ho, Math.max(h, ho, hc), Math.min(l, ho, hc), hc]; });
    return `<svg viewBox="0 0 320 100">${grid}${c.map(([o, h, l, v], i) => { const x = 14 + i * 21.5, col = v >= o ? up : dn, hol = L.cs === 'hollow' && v >= o;
      return `<path d="M${x} ${y(h)}V${y(l)}" stroke="${col}" stroke-width="1.5"/><rect x="${x - 6}" y="${y(Math.max(o, v))}" width="12" height="${Math.max(2, Math.abs(y(o) - y(v)))}" rx="2" fill="${hol ? 'none' : col}" stroke="${col}" stroke-width="${hol ? 1.5 : 0}"/>`; }).join('')}</svg>`;
  }
  const col = L.lcol === 'acc' ? ACC : L.lcol === 'trend' ? G : '#f5f5f7', pts = cl.map((v, i) => `${(i / (cl.length - 1) * 320).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 320 100"><defs><linearGradient id="lpg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".22"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>${grid}
    ${L.line === 'area' ? `<polygon points="0,100 ${pts} 320,100" fill="url(#lpg)"/>` : ''}<polyline points="${pts}" fill="none" stroke="${col}" stroke-width="${L.w}" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
/* ---------- Appearance: themes on top, then one tidy list; each topic opens its own page ---------- */
const THEMES = [['classic', 'Classic', 'glow', 'gold'], ['horizon', 'Horizon', 'horizon', 'gold'], ['meridian', 'Meridian', 'globe', 'gold'], ['deep', 'Deep sea', 'swell', 'ice'],
  ['silk', 'Silk', 'silk', 'rose'], ['night', 'Night', 'stars', 'white'], ['north', 'Aurora', 'aurora', 'mint'], ['nebula', 'Liquid', 'liquid', 'violet'], ['ember', 'Embers', 'embers', 'gold'], ['black', 'Pure black', 'none', 'white']];
const LOOK_PAGES = {
  bg: ['Background', L => BGS[L.bg] || 'Pure black'],
  acc: ['Accent colour', L => `<i class="lk-dot" style="background:${(ACCENTS[L.acc] || ACCENTS.gold)[1]}"></i>${(ACCENTS[L.acc] || ACCENTS.gold)[0]}`],
  chart: ['Chart', L => S.ctype === 'candles' ? (L.candle === 'ha' ? 'Heikin-Ashi' : 'Candles') : (L.line === 'line' ? 'Line' : 'Area')],
  home: ['Home', L => L.hide ? 'Balances hidden' : `${L.home.filter(x => x[1]).length} blocks`],
  profile: ['Profile', L => [L.banLive && 'Animated', L.ring && 'Ring'].filter(Boolean).join(' · ') || 'Simple'],
  text: ['Text', L => ({S: 'Small', M: 'Default', L: 'Large', XL: 'Larger'})[L.fs] + (L.dense ? ' · Compact' : '')],
  sound: ['Sounds & haptics', L => SOUNDS[L.snd] + (L.hap ? ' · Haptics' : '')]
};
function lookBody(key){
  const L = S.look, chev = ICON.chev.replace('<svg', '<svg style="width:18px;height:18px;fill:none;stroke:var(--muted);stroke-width:2.2"');
  const seg = (k, opts, cur) => `<div class="seg2 lk-seg">${Object.entries(opts).map(([v, l]) => `<button data-lk="${k}" data-v="${v}" class="${String(cur) === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const tg = (k, l, sub, on) => `<button class="pr-row" data-lkt="${k}"><span class="pr-l">${l}<small>${sub}</small></span><span class="toggle${on ? ' on' : ''}"><i></i></span></button>`;
  const sub = t => `<div class="lk-sub">${t}</div>`;
  if (key === 'bg') return `<div class="lk-bgs">${Object.entries(BGS).map(([k, l]) => `<button data-lk="bg" data-v="${k}" class="${L.bg === k ? 'on' : ''}"><span class="lk-bgp">${k === 'none' ? '' : `<canvas data-bgthumb="${k}"></canvas>`}</span><small>${l}</small></button>`).join('')}</div>
    <p class="lk-note">Moves slowly behind your main screens. It stops when the app is in the background or a page is open, and stays still if Reduce Motion is on.</p>`;
  if (key === 'acc') return `<div class="lk-accs">${Object.entries(ACCENTS).map(([k, [l, c]]) => `<button data-lk="acc" data-v="${k}" class="${L.acc === k ? 'on' : ''}" aria-label="${l}"><i style="background:${c}"></i><small>${l}</small></button>`).join('')}</div>
    <p class="lk-note">Used for buttons, your portfolio line, highlights and the background.</p>`;
  if (key === 'chart') return `<div class="lk-prev">${lookPreview()}</div>
    ${seg('ctype', {area: 'Area', line: 'Line', candles: 'Candles', ha: 'Heikin-Ashi'}, S.ctype === 'candles' ? (L.candle === 'ha' ? 'ha' : 'candles') : L.line)}
    ${S.ctype === 'candles' ? sub('Candle colours') + seg('cs', Object.fromEntries(Object.entries(CANDLE_SETS).map(([k, v]) => [k, v[0]])), L.cs)
      : sub('Line colour') + seg('lcol', {white: 'White', acc: 'Accent', trend: 'Up / down'}, L.lcol) + sub('Thickness') + seg('w', {1: 'Thin', 2: 'Regular', 3: 'Bold', 4: 'Heavy'}, L.w)}
    <div class="pr-group" style="margin-top:16px">${tg('grid', 'Grid lines', 'Faint price lines across the chart', L.grid)}</div>`;
  if (key === 'home') return `<div class="pr-group">${tg('hide', 'Hide balances', 'Show ••••• instead of amounts', L.hide)}<button class="pr-row" data-lkgo="home"><span class="pr-l">Arrange blocks<small>Show, hide and reorder</small></span>${chev}</button></div>`;
  if (key === 'profile') return `<div class="pr-group">${tg('banLive', 'Animated banner', 'Colours drift slowly (not with your own photo)', L.banLive)}${tg('ring', 'Accent ring', 'A ring around your picture', L.ring)}</div>`;
  if (key === 'text') return `${sub('Size')}${seg('fs', {S: 'Small', M: 'Default', L: 'Large', XL: 'Larger'}, L.fs)}<div class="pr-group" style="margin-top:16px">${tg('dense', 'Compact lists', 'Smaller rows, more coins on screen', L.dense)}</div>`;
  if (key === 'sound') return `${sub('Alert sound')}${seg('snd', SOUNDS, L.snd)}<p class="lk-note">Plays when a stop, target or liquidation hits.</p><div class="pr-group" style="margin-top:16px">${tg('hap', 'Haptics', 'A light tap on actions (iOS 18 or later, Android)', L.hap)}</div>`;
  // main page
  const cur = THEMES.find(([, , b, a]) => b === L.bg && a === L.acc);
  return `<div class="lk-themes">${THEMES.map(([k, n, b, a]) => `<button data-theme="${k}" class="${cur && cur[0] === k ? 'on' : ''}"><span class="lk-th">${b === 'none' ? '' : `<canvas data-bgthumb="${b}" data-acc="${ACCENTS[a][1]}"></canvas>`}<i style="background:${ACCENTS[a][1]}"></i></span><small>${n}</small></button>`).join('')}</div>
    <div class="pr-group lk-list">${Object.entries(LOOK_PAGES).map(([k, [t, val]]) => `<button class="pr-row" data-lkpage="${k}"><span class="pr-l">${t}</span><span class="lk-val">${val(L)}</span>${chev}</button>`).join('')}</div>
    <button class="lk-reset" data-lkreset>Reset to default</button>`;
}
function openAppearance(key = ''){
  const title = key ? LOOK_PAGES[key][0] : 'Appearance';
  const html = () => `<div class="pg-top"><button class="ib" data-back aria-label="Back">${ICON.back}</button><span class="pg-title"><b>${title}</b>${key ? '' : '<small>Themes, colours, chart and more</small>'}</span><span style="width:40px"></span></div>
    <div class="lk">${key ? '' : '<h3 class="lk-h">Themes</h3>'}${lookBody(key)}${key ? '' : ''}</div>`;
  openPage(html(), {cls: 'look-pg', onMount: w => {
    const pg = w.querySelector('.pg') || w, thumbs = () => pg.querySelectorAll('[data-bgthumb]').forEach(c => CaravelBG.thumb(c, c.dataset.bgthumb, c.dataset.acc || ACC)),
      redraw = () => { const top = pg.scrollTop, sx = pg.querySelector('.lk-themes')?.scrollLeft; pg.innerHTML = html(); pg.scrollTop = top; if (sx != null && pg.querySelector('.lk-themes')) pg.querySelector('.lk-themes').scrollLeft = sx; thumbs(); };
    requestAnimationFrame(thumbs);
    const done = () => { save(); applyLook(); dirty(); redraw(); };
    w.addEventListener('look-changed', redraw);
    w.addEventListener('click', e => {
      if (e.target.closest('[data-back]')){ if (key) setTimeout(() => LAYERS.forEach(l => l.el.dispatchEvent(new Event('look-changed'))), 0); return; }
      const b = e.target.closest('[data-lk]'), t = e.target.closest('[data-lkt]'), th = e.target.closest('[data-theme]'), pgo = e.target.closest('[data-lkpage]');
      if (th){ const [, , bg, acc] = THEMES.find(x => x[0] === th.dataset.theme); S.look.bg = bg; S.look.acc = acc; haptic(6); return done(); }
      if (pgo) return openAppearance(pgo.dataset.lkpage);
      if (b){ const k = b.dataset.lk, v = b.dataset.v; haptic(6);
        if (k === 'ctype'){ if (v === 'candles' || v === 'ha'){ S.ctype = 'candles'; S.look.candle = v; } else { S.ctype = 'line'; S.look.line = v; } }
        else S.look[k] = k === 'w' ? +v : v;
        if (k === 'snd') beep(v);
        return done(); }
      if (t){ const k = t.dataset.lkt; S.look[k] = !S.look[k]; haptic(6); return done(); }
      if (e.target.closest('[data-lkgo]')) return openHomeLayout();
      if (e.target.closest('[data-lkreset]')){ const keepHome = S.look.home; S.look = Object.assign(LOOK_DEF(), {home: keepHome, bgv: 2}); S.ctype = 'line'; toast('Appearance reset.', 'ok'); return done(); }
    });
  }});
}
function openHomeLayout(){
  const paint = w => { w.querySelector('#hl').innerHTML = S.look.home.map(([k, on], i) => `<div class="hist hl-row${on ? '' : ' off'}"><span class="nm"><b>${HOME_BLOCKS[k]}</b></span>
    <button class="x-btn" style="width:36px;height:36px;font-size:16px" data-hup="${i}" aria-label="Move up">↑</button><button class="toggle${on ? ' on' : ''}" data-hon="${i}" aria-label="Show ${HOME_BLOCKS[k]}"><i></i></button></div>`).join(''); };
  openSheet(`<header><h2>Arrange Home</h2><button class="x-btn" data-close aria-label="Close">×</button></header><p class="muted" style="margin:-4px 0 10px;font-size:14px">Your balance and chart always stay on top.</p><div id="hl"></div>`, {onMount: w => { paint(w);
    w.addEventListener('click', e => {
      const u = e.target.closest('[data-hup]'), o = e.target.closest('[data-hon]'), H = S.look.home;
      if (u){ const i = +u.dataset.hup; if (i > 0){ [H[i - 1], H[i]] = [H[i], H[i - 1]]; } }
      else if (o){ const i = +o.dataset.hon; H[i][1] = !H[i][1]; }
      else return;
      haptic(6); save(); paint(w); dirty();
    }); }});
}
function openLevel(){
  openSheet(`<header><h2>How much have you traded?</h2><button class="x-btn" data-close aria-label="Close">×</button></header><div>${levelOpts()}</div>`, {onMount: w => w.addEventListener('click', e => {
    const b = e.target.closest('[data-lv]'); if (!b) return; S.level = b.dataset.lv; S.showLev = null; delete S.showLev; save(); closeLayer(); toast('Saved.', 'ok');
  })});
}
const levelOpts = () => [['new', 'Never', 'Show me the basics first'], ['some', 'A little', 'I know how buying and selling works'], ['pro', 'I trade regularly', 'Give me everything, leverage included']]
  .map(([k, b, s]) => `<button class="opt${S.level === k ? ' on' : ''}" data-lv="${k}"><span><b>${b}</b><small>${s}</small></span><i></i></button>`).join('');
function confirmReset(){
  openSheet(`<header><h2>Reset paper account?</h2><button class="x-btn" data-close aria-label="Close">×</button></header><div class="mbody">
    <p class="muted">Your cash goes back to $10,000. Coins, perps, orders, recurring buys and history are deleted. Your profile, notes, watchlist and league stay.</p>
    <button class="btn red wide" data-reset>Reset account</button><button class="btn dark wide" data-close>Cancel</button></div>`, {onMount: w => w.querySelector('[data-reset]').onclick = () => {
    Object.assign(S, {cash: START_CASH, holdings: {}, orders: [], history: [], positions: [], eqHist: [], recurring: []});
    save(); syncStream(); closeLayer(); toast('Account reset. You have $10,000 again.', 'ok');
  }});
}
function openHelp(){
  const q = (a, b) => `<div class="ob-li"><b>${a}</b><span>${b}</span></div>`;
  openSheet(`<header><h2>Help &amp; FAQ</h2><button class="x-btn" data-close aria-label="Close">×</button></header><div class="mbody">
    ${q('Is this real money?', 'No. Everyone starts with $10,000 of paper money. Prices are real and live from Binance.')}
    ${q('What are the fees?', '0.1% per buy or sell, and 0.05% per side on perps, close to real exchanges.')}
    ${q('How do I open the side menu?', 'Slide your finger from the left edge of the screen, or tap the Caravel logo.')}
    ${q('Where are the indicators?', 'Open a coin and tap ⋯ to switch on EMA, Bollinger Bands or volume.')}
    ${q('Do limit orders and recurring buys work when the app is closed?', 'They are checked while Caravel is open. Recurring buys catch up once when you come back.')}
    ${q('How do I use my account on another device?', 'Side menu → Account & sync. Sign in with your email on both devices.')}
    ${q('How do I add Caravel to my home screen?', 'iPhone: Share → Add to Home Screen. Android: menu → Install app.')}</div>`);
}
/* =====================================================================
   Coin page, perp page, keypad trade sheets, share card, search, onboarding
   ===================================================================== */
const RANGES = {Live: ['1s', 300], '1H': ['1m', 60], '1D': ['5m', 288], '1W': ['1h', 168], '1M': ['4h', 180], '1Y': ['1d', 365]};
const RANGE_WORD = {Live: 'past 5 min', '1H': 'past hour', '1D': 'today', '1W': 'past week', '1M': 'past month', '1Y': 'past year'};

/* ---------- Chart (lightweight-charts) ---------- */
function makeChart(box, msg, sym, onRange){
  if (!LC){ msg.textContent = 'Chart unavailable offline.'; return {destroy(){}, set(){}, load(){}, toggle(){}, repaint(){}, setLevels(){}, data: []}; }
  const ch = LC.createChart(box, {autoSize: true,
    layout: {background: {type: 'solid', color: 'transparent'}, textColor: '#8e8e93', fontFamily: '-apple-system, BlinkMacSystemFont, system-ui, sans-serif', fontSize: 11, attributionLogo: false},
    grid: {vertLines: {visible: false}, horzLines: {visible: S.look.grid !== false, color: 'rgba(255,255,255,.05)'}},
    rightPriceScale: {visible: true, borderVisible: false, scaleMargins: {top: .1, bottom: .08}},
    timeScale: {visible: true, borderVisible: false, rightOffset: 4, timeVisible: true, secondsVisible: false, fixLeftEdge: false},
    // magnet: the crosshair sticks to the closing price, so a finger reads the exact value of each bar
    crosshair: {mode: 1, vertLine: {color: 'rgba(255,255,255,.28)', width: 1, style: 0, labelVisible: false}, horzLine: {color: 'rgba(255,255,255,.18)', style: 2, labelBackgroundColor: '#2c2c2e'}},
    // pinch or scroll wheel to zoom, drag sideways to move back in time, long-press to read a price
    handleScroll: {mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false},
    handleScale: {mouseWheel: true, pinch: true, axisPressedMouseMove: {time: true, price: true}, axisDoubleClickReset: true},
    kineticScroll: {touch: true, mouse: false}});
  // dragging the price axis up/down stretches or squeezes the chart; "Auto" puts it back
  const legend = document.createElement('div'); legend.className = 'ind-legend'; box.appendChild(legend);
  legend.addEventListener('click', e => { if (e.target.closest('[data-indchip]')){ e.stopPropagation(); box.dispatchEvent(new CustomEvent('open-ind', {bubbles: true})); } });
  const ax = document.createElement('button'); ax.className = 'ax-auto'; ax.textContent = 'Auto'; ax.hidden = true; box.appendChild(ax);
  let yz = 1;  // touch stretch of the price axis (the mouse uses the chart's own axis drag)
  const axCheck = () => { ax.hidden = ch.priceScale('right').options().autoScale !== false && Math.abs(yz - 1) < .01; };
  const rescale = () => main && main.applyOptions({autoscaleInfoProvider: autoscale});
  ax.addEventListener('click', e => { e.stopPropagation(); yz = 1; ch.priceScale('right').applyOptions({autoScale: true}); rescale(); ax.hidden = true; haptic(); });
  // phones: a finger on the price axis, moved up or down, stretches or squeezes the chart
  const axT = document.createElement('div'); axT.className = 'ax-touch'; box.appendChild(axT);
  let axD = null;
  axT.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; e.preventDefault(); e.stopPropagation(); axT.setPointerCapture(e.pointerId); axD = {y: e.clientY, z: yz}; ch.priceScale('right').applyOptions({autoScale: true}); });
  axT.addEventListener('pointermove', e => { if (!axD) return; e.preventDefault(); yz = clamp(axD.z * Math.exp((e.clientY - axD.y) / 160), .05, 20); rescale(); });
  const axUp = () => { if (!axD) return; axD = null; axCheck(); };
  axT.addEventListener('pointerup', axUp); axT.addEventListener('pointercancel', axUp);
  box.addEventListener('pointerup', () => setTimeout(axCheck, 30)); box.addEventListener('touchend', () => setTimeout(axCheck, 30)); box.addEventListener('dblclick', () => setTimeout(axCheck, 30));
  // phones: a finger on the time axis, moved sideways, zooms in or out on time (like pinching)
  const atT = document.createElement('div'); atT.className = 'at-touch'; box.appendChild(atT);
  let atD = null;
  atT.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; e.preventDefault(); e.stopPropagation(); atT.setPointerCapture(e.pointerId); atD = {x: e.clientX, bs: ch.timeScale().options().barSpacing}; });
  atT.addEventListener('pointermove', e => { if (!atD) return; e.preventDefault(); ch.timeScale().applyOptions({barSpacing: clamp(atD.bs * Math.exp((atD.x - e.clientX) / -140), .5, 60)}); });
  const atUp = () => { atD = null; };
  atT.addEventListener('pointerup', atUp); atT.addEventListener('pointercancel', atUp);
  // double tap (or double click) on the chart: back to the whole range and the automatic price scale
  const reset = () => { yz = 1; ch.priceScale('right').applyOptions({autoScale: true}); rescale(); ch.timeScale().fitContent(); axCheck(); haptic(); };
  let lastTap = null;
  box.addEventListener('touchend', e => {
    if (e.touches.length || e.changedTouches.length !== 1 || e.target.closest('.ax-touch,.at-touch,.ax-auto,.to-now')) return;
    const t = e.changedTouches[0], ms = Date.now();
    if (lastTap && ms - lastTap.t < 300 && Math.hypot(t.clientX - lastTap.x, t.clientY - lastTap.y) < 30){ lastTap = null; reset(); }
    else lastTap = {t: ms, x: t.clientX, y: t.clientY};
  });
  box.addEventListener('touchmove', () => { lastTap = null; }, {passive: true});
  box.addEventListener('dblclick', e => { if (!e.target.closest('.ax-auto,.to-now')) reset(); });
  // scrolled back in time: a button jumps to the latest bar
  const toNow = document.createElement('button'); toNow.className = 'to-now'; toNow.setAttribute('aria-label', 'Back to now'); toNow.hidden = true;
  toNow.innerHTML = '<svg viewBox="0 0 24 24"><path d="m6 6 6 6-6 6M13 6l6 6-6 6"/></svg>'; box.appendChild(toNow);
  toNow.addEventListener('click', e => { e.stopPropagation(); ch.timeScale().scrollToRealTime(); haptic(); });
  // a light tap each time the finger moves the crosshair onto another bar
  let tick = null, fingers = 0;
  box.addEventListener('touchstart', e => { fingers = e.touches.length; }, {passive: true});
  box.addEventListener('touchend', e => { fingers = e.touches.length; }, {passive: true});
  box.addEventListener('touchcancel', () => { fingers = 0; }, {passive: true});
  ch.subscribeCrosshairMove(p => {
    const t = p && p.point && p.time != null ? p.time : null;
    if (fingers === 1 && t != null && tick != null && t !== tick) haptic(3);
    tick = t;
  });
  let main = null, extra = [], data = [], ws = null, iv = '1h', ctype = S.ctype === 'candles' ? 'candles' : 'line', gen = 0, older = false, noMore = false;
  let getLevels = () => [];
  const autoscale = orig => {
    const r = orig(); if (!r || !r.priceRange) return r;
    for (const l of getLevels()) if (l.fit){ r.priceRange.minValue = Math.min(r.priceRange.minValue, l.price); r.priceRange.maxValue = Math.max(r.priceRange.maxValue, l.price); }
    if (yz !== 1){ const {minValue: a, maxValue: b} = r.priceRange, m = (a + b) / 2, h = (b - a) / 2 * yz; r.priceRange = {minValue: m - h, maxValue: m + h}; }
    return r;
  };
  const build = () => {
    if (main) ch.removeSeries(main); extra.forEach(s => ch.removeSeries(s)); extra = [];
    const L = S.look, [, up, dn] = CANDLE_SETS[L.cs] || CANDLE_SETS.classic, hollow = L.cs === 'hollow', common = {priceLineVisible: false, lastValueVisible: true, autoscaleInfoProvider: autoscale};
    if (ctype === 'candles') main = ch.addCandlestickSeries({...common, upColor: hollow ? 'rgba(0,0,0,0)' : up, downColor: dn, borderVisible: hollow, borderUpColor: up, borderDownColor: dn, wickUpColor: up, wickDownColor: dn});
    else {
      const lw = clamp(+L.w || 2, 1, 4), mk = {lastPriceAnimation: 1, crosshairMarkerRadius: 5, crosshairMarkerBackgroundColor: ACC, crosshairMarkerBorderColor: '#000'};
      main = L.line === 'line' ? ch.addLineSeries({...common, ...mk, color: '#f5f5f7', lineWidth: lw}) : ch.addAreaSeries({...common, ...mk, lineColor: '#f5f5f7', topColor: 'rgba(245,245,247,.16)', bottomColor: 'rgba(245,245,247,0)', lineWidth: lw});
    }
    paint(true);
  };
  const paint = fit => {
    if (!main || !data.length) return;
    const keep = fit ? null : ch.timeScale().getVisibleLogicalRange();
    const pd = prec(data[data.length - 1].c); main.applyOptions({priceFormat: {type: 'price', precision: pd, minMove: 10 ** -pd}});  // small coins need more decimals on the price axis
    main.setData(bars());
    if (ctype !== 'candles') lineColour();
    extra.forEach(s => ch.removeSeries(s)); extra = [];
    const cl = data.map(c => c.c), m = S.mini, t = i => data[i].time;
    const line = (vals, color, w = 1.5, scale) => { const s = ch.addLineSeries({color, lineWidth: w, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, ...(scale ? {priceScaleId: scale} : {})});
      s.setData(vals.map((v, i) => v == null ? null : {time: t(i), value: v}).filter(Boolean)); extra.push(s); return s; };
    for (const d of IND.filter(d => !d.pane && m[d.k])){
      if (d.k === 'bb'){ const b = bbArr(cl, 20, 2); line(b.up, d.c, 1); line(b.mid, d.c + '80', 1); line(b.lo, d.c, 1); }
      else if (d.k === 'vwap') line(vwapArr(data), d.c);
      else line(d.ma === 'sma' ? smaArr(cl, d.nn) : emaArr(cl, d.nn), d.c);
    }
    if (m.vol){ const s = ch.addHistogramSeries({priceScaleId: 'vol', priceFormat: {type: 'volume'}, priceLineVisible: false, lastValueVisible: false});
      s.setData(data.map(c => ({time: c.time, value: c.v, color: c.c >= c.o ? 'rgba(61,214,140,.35)' : 'rgba(255,107,107,.35)'}))); extra.push(s); }
    // RSI and MACD sit in their own band under the price, one band each
    const panes = IND.filter(d => d.pane && m[d.k]);
    box.parentNode.style.height = panes.length ? 340 + panes.length * 80 + 'px' : '';  // each band under the price adds height, the price keeps its room
    const band = panes.length ? 80 / (340 + panes.length * 80) : 0, low = panes.length * band;
    ch.priceScale('right').applyOptions({scaleMargins: {top: .1, bottom: (m.vol ? .1 : .08) + low}});
    if (m.vol) ch.priceScale('vol').applyOptions({scaleMargins: {top: 1 - low - .14, bottom: low + .01}});
    panes.forEach((d, j) => {
      const id = 'p_' + d.k, margins = {top: 1 - (j + 1) * band + .03, bottom: j * band};
      if (d.k === 'rsi'){
        const s = line(rsiArr(cl, 14), d.c, 1.5, id); s.applyOptions({autoscaleInfoProvider: () => ({priceRange: {minValue: 0, maxValue: 100}})});
        for (const v of [30, 70]) s.createPriceLine({price: v, color: 'rgba(255,255,255,.18)', lineWidth: 1, lineStyle: 2, axisLabelVisible: false});
      } else {
        const md = macdArr(cl), h = ch.addHistogramSeries({priceScaleId: id, priceLineVisible: false, lastValueVisible: false});
        h.setData(md.hist.map((v, i) => v == null ? null : {time: t(i), value: v, color: v >= 0 ? 'rgba(61,214,140,.5)' : 'rgba(255,107,107,.5)'}).filter(Boolean)); extra.push(h);
        line(md.macd, d.c, 1.5, id); line(md.sig, '#c39bd3', 1.2, id);
      }
      ch.priceScale(id).applyOptions({scaleMargins: margins, visible: false});
    });
    legend.innerHTML = IND.filter(d => m[d.k]).map(d => `<button class="ind-chip" data-indchip="${d.k}"><i style="background:${d.c}"></i>${d.short || d.n}</button>`).join('');
    if (fit) ch.timeScale().fitContent(); else if (keep) ch.timeScale().setVisibleLogicalRange(keep);
  };
  // Heikin-Ashi smooths candles: each one averages the last, so trends read more clearly
  const bars = () => {
    if (ctype !== 'candles') return data.map(c => ({time: c.time, value: c.c}));
    if (S.look.candle !== 'ha') return data.map(c => ({time: c.time, open: c.o, high: c.h, low: c.l, close: c.c}));
    let po = 0, pc = 0;
    return data.map((c, i) => { const cl = (c.o + c.h + c.l + c.c) / 4, op = i ? (po + pc) / 2 : (c.o + c.c) / 2; po = op; pc = cl;
      return {time: c.time, open: op, high: Math.max(c.h, op, cl), low: Math.min(c.l, op, cl), close: cl}; });
  };
  const lineColour = () => {
    const lc = S.look.lcol, col = lc === 'acc' ? ACC : lc === 'trend' ? (data[data.length - 1].c >= data[0].c ? G : R) : '#f5f5f7';
    const rgb = col.match(/\w\w/g).map(h => parseInt(h, 16)).join(',');
    main.applyOptions(S.look.line === 'line' ? {color: col} : {lineColor: col, topColor: `rgba(${rgb},.18)`, bottomColor: `rgba(${rgb},0)`});
  };
  const toBar = r => ({ms: r[0], time: T(r[0]), o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5]});
  // Scrolled to the left edge: fetch the candles before the first one
  async function loadOlder(){
    if (older || noMore || !data.length) return;
    older = true; const my = gen;
    try {
      const k = await klines(sym, iv, 300, data[0].ms - 1);
      if (my !== gen) return;
      if (!k.length){ noMore = true; return; }
      const add = k.map(toBar).filter(c => c.time < data[0].time), r = ch.timeScale().getVisibleLogicalRange();
      data = [...add, ...data]; if (data.length > 3000) noMore = true;
      paint(false);
      if (r) ch.timeScale().setVisibleLogicalRange({from: r.from + add.length, to: r.to + add.length});
    } catch {} finally { older = false; }
  }
  ch.timeScale().subscribeVisibleLogicalRangeChange(r => { if (r && r.from < 8) loadOlder(); toNow.hidden = !r || !data.length || r.to > data.length + 1; });
  async function load(range){
    const [i, n] = RANGES[range] || RANGES['1D'], my = ++gen; iv = i; noMore = false; older = false;
    ch.applyOptions({timeScale: {secondsVisible: i === '1s'}});
    msg.textContent = 'Loading chart…'; msg.hidden = false;
    try {
      const k = await klines(sym, i, isG(sym) && i === '1s' ? 30 : n);  // Gate's smallest bar is 10s
      if (my !== gen) return;
      data = k.map(toBar);
      msg.hidden = true; paint(true); onRange && onRange(data);
      if (ws) ws.close();
      const onBar = (ms, o, h, l, cl, v) => {
        const t = T(ms), c = {ms, time: t, o: +o, h: +h, l: +l, c: +cl, v: +v};
        const last = data[data.length - 1]; if (!last) return;
        if (t === last.time) data[data.length - 1] = c; else if (t > last.time) data.push(c); else return;
        if (ctype === 'candles' && S.look.candle === 'ha'){ const hb = bars(); main.update(hb[hb.length - 1]); }
        else main.update(ctype === 'candles' ? {time: t, open: c.o, high: c.h, low: c.l, close: c.c} : {time: t, value: c.c});
        onRange && onRange(data, true);
      };
      ws = isG(sym)
        ? new GStream([['spot.candlesticks', [GIV[i] || i, gp(sym)]]], (ch, d) => { if (d.n && d.n.endsWith(gp(sym))) onBar(+d.t * 1000, d.o, d.h, d.l, d.c, d.a); })
        : new Stream([`${sym.toLowerCase()}@kline_${i}`], (st, d) => { const b = d.k; onBar(b.t, b.o, b.h, b.l, b.c, b.v); });
    } catch (e){ if (my === gen){ msg.textContent = 'Could not load the chart. Check your connection.'; msg.hidden = false; } }
  }

  /* ---- Price levels drawn over the chart: entry, TP, SL, liquidation, orders. TP/SL can be dragged. ---- */
  const ov = document.createElement('div'); ov.className = 'ov'; box.parentNode.appendChild(ov);
  let sig = '', drag = null, raf = 0;
  const yOf = p => main ? main.priceToCoordinate(p) : null;
  const pOf = y => main ? main.coordinateToPrice(y) : null;
  const paneH = () => box.clientHeight - (ch.timeScale().height() || 0);
  function rebuild(lv){
    ov.innerHTML = lv.map(l => `<div class="lv lv-${l.kind}" data-lv="${l.id}" style="--c:${l.color}">
      <i class="lv-line"></i>
      <span class="lv-row"><span class="lv-pill${l.drop ? ' drag' : ''}${l.tap ? ' tap' : ''}" data-lvp="${l.id}">${l.drop ? '<em class="grip"></em>' : ''}<span class="lv-t">${l.label}</span>${l.remove ? `<button class="lv-x" data-lvx="${l.id}" aria-label="Remove">×</button>` : ''}</span>
      ${(l.chips || []).map(c => `<span class="lv-chip lv-chip-${c.k}" data-lvc="${l.id}:${c.k}" style="--c:${c.color}"><em class="grip"></em>${c.label}</span>`).join('')}</span>
      <span class="lv-tag num">${fmtP(l.price)}</span></div>`).join('');
  }
  function place(){
    raf = requestAnimationFrame(place);
    const lv = getLevels(), s2 = lv.map(l => l.id + ':' + (l.chips || []).map(c => c.k).join('') + (l.remove ? 'x' : '')).join('|');
    if (!drag && s2 !== sig){ sig = s2; rebuild(lv); }
    const H = paneH(), W = box.clientWidth - (ch.priceScale('right').width() || 0);
    ov.style.setProperty('--pw', W + 'px');
    axT.style.cssText = `width:${box.clientWidth - W}px;height:${H}px`;
    atT.style.cssText = `width:${W}px;height:${box.clientHeight - H}px`;
    box.style.setProperty('--pw-r', (box.clientWidth - W) + 'px');
    for (const l of lv){
      const el = ov.querySelector(`[data-lv="${CSS.escape(l.id)}"]`); if (!el) continue;
      if (drag && drag.id === l.id) continue;
      const y = yOf(l.price);
      el.hidden = y == null || y < -2 || y > H + 2;
      if (y != null) el.style.transform = `translateY(${y.toFixed(1)}px)`;
      const t = el.querySelector('.lv-t'); if (t.innerHTML !== l.label) t.innerHTML = l.label;
      el.querySelector('.lv-tag').textContent = fmtP(l.price);
    }
  }
  raf = requestAnimationFrame(place);
  // Drag a TP / SL line, or pull a TP / SL chip off the entry line
  ov.addEventListener('pointerdown', e => {
    const pill = e.target.closest('[data-lvp]'), chip = e.target.closest('[data-lvc]');
    if (e.target.closest('[data-lvx]')) return;
    const lv = getLevels();
    if (chip){
      const [id, k] = chip.dataset.lvc.split(':'), l = lv.find(x => x.id === id), c = l && (l.chips || []).find(x => x.k === k); if (!c) return;
      const ghost = document.createElement('div'); ghost.className = 'lv lv-ghost'; ghost.style.setProperty('--c', c.color);
      ghost.innerHTML = `<i class="lv-line"></i><span class="lv-row"><span class="lv-pill drag"><em class="grip"></em><span class="lv-t">${c.label}</span></span></span><span class="lv-tag num"></span>`;
      ov.appendChild(ghost); chip.style.visibility = 'hidden';
      drag = {id: 'ghost', el: ghost, drop: c.drop, preview: c.preview, label: c.label, chip};
    } else if (pill){
      const l = lv.find(x => x.id === pill.dataset.lvp); if (!l) return;
      if (!l.drop){ if (l.tap){ drag = {tap: l.tap, x: e.clientX, y: e.clientY, id: null}; } return; }
      drag = {id: l.id, el: pill.closest('.lv'), drop: l.drop, preview: l.preview, label: l.labelBase || ''};
    } else return;
    e.preventDefault(); e.stopPropagation();
    try { (chip || pill).setPointerCapture(e.pointerId); } catch {} drag.el && drag.el.classList.add('on'); haptic(6);
    move(e);
  });
  function move(e){
    if (!drag || !drag.el) return;
    const r = box.getBoundingClientRect(), y = clamp(e.clientY - r.top, 0, paneH()), p = pOf(y);
    if (p == null) return;
    drag.price = p;
    drag.el.style.transform = `translateY(${y}px)`;
    drag.el.querySelector('.lv-tag').textContent = fmtP(p);
    drag.el.querySelector('.lv-t').innerHTML = drag.preview ? drag.preview(p) : fmtP(p);
  }
  const onMove = e => { if (drag && drag.el){ e.preventDefault(); move(e); } };
  addEventListener('pointermove', onMove, {passive: false});
  const up = e => {
    if (!drag) return; const d = drag; drag = null; sig = '';
    if (d.tap){ if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) d.tap(); return; }
    if (d.id === 'ghost'){ d.el.remove(); d.chip.style.visibility = ''; }
    if (d.price != null) d.drop(+d.price.toPrecision(10));
  };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  ov.addEventListener('click', e => { const x = e.target.closest('[data-lvx]'); if (!x) return; const l = getLevels().find(y => y.id === x.dataset.lvx); l && l.remove(); sig = ''; });

  build();
  return {
    load, ch, get data(){ return data; }, get main(){ return main; }, get ctype(){ return ctype; },
    toggle(){ ctype = ctype === 'line' ? 'candles' : 'line'; S.ctype = ctype; save(); build(); },
    repaint: () => paint(false),
    setLevels(fn){ getLevels = () => { try { return fn() || []; } catch (e){ console.warn(e); return []; } }; sig = ''; },
    destroy(){ gen++; cancelAnimationFrame(raf); removeEventListener('pointermove', onMove); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); if (ws) ws.close(); try { ch.remove(); } catch {} }
  };
}
function emaArr(v, n){ const o = new Array(v.length).fill(null), k = 2 / (n + 1); let p = null, s = 0;
  for (let i = 0; i < v.length; i++){ if (p == null){ s += v[i]; if (i === n - 1){ p = s / n; o[i] = p; } } else { p = v[i] * k + p * (1 - k); o[i] = p; } } return o; }
function smaArr(v, n){ const o = new Array(v.length).fill(null); let s = 0;
  for (let i = 0; i < v.length; i++){ s += v[i]; if (i >= n) s -= v[i - n]; if (i >= n - 1) o[i] = s / n; } return o; }
function vwapArr(d){ let pv = 0, vv = 0; return d.map(c => { const tp = (c.h + c.l + c.c) / 3; pv += tp * c.v; vv += c.v; return vv ? pv / vv : null; }); }
function rsiArr(v, n){ const o = new Array(v.length).fill(null); let g = 0, l = 0;
  for (let i = 1; i < v.length; i++){ const d = v[i] - v[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= n){ g += up / n; l += dn / n; if (i < n) continue; } else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; }
    o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } return o; }
function macdArr(v){ const a = emaArr(v, 12), b = emaArr(v, 26), macd = v.map((_, i) => a[i] != null && b[i] != null ? a[i] - b[i] : null);
  const st = macd.findIndex(x => x != null), sg = st < 0 ? [] : emaArr(macd.slice(st), 9), sig = macd.map((_, i) => i >= st && st >= 0 ? sg[i - st] : null);
  return {macd, sig, hist: macd.map((x, i) => x != null && sig[i] != null ? x - sig[i] : null)}; }
/* Indicators: hidden until you add one from the chart's fx button. pane = drawn in its own band under the price. */
const IND = [
  {k: 'sma20', n: 'Simple moving average 20', short: 'SMA 20', ma: 'sma', nn: 20, c: '#f7dc6f', g: 'Trend', d: 'Average of the last 20 closes. Price above it often means an uptrend.'},
  {k: 'ema20', n: 'Exponential moving average 20', short: 'EMA 20', nn: 20, c: '#f5b041', g: 'Trend', d: 'Like the SMA, but recent prices count more, so it reacts faster.'},
  {k: 'ema50', n: 'Exponential moving average 50', short: 'EMA 50', nn: 50, c: '#5dade2', g: 'Trend', d: 'The medium-term trend.'},
  {k: 'ema200', n: 'Exponential moving average 200', short: 'EMA 200', nn: 200, c: '#af7ac5', g: 'Trend', d: 'The long-term trend many traders watch.'},
  {k: 'bb', n: 'Bollinger Bands', short: 'BB', c: '#7f9cf5', g: 'Volatility', d: 'A band 2 standard deviations around the 20-bar average. Wide bands mean big moves.'},
  {k: 'vwap', n: 'VWAP', short: 'VWAP', c: '#48c9b0', g: 'Volume', d: 'Average price weighted by volume, over the range on screen.'},
  {k: 'vol', n: 'Volume', short: 'Vol', c: '#8e8e93', g: 'Volume', d: 'How much was traded in each bar.'},
  {k: 'rsi', n: 'Relative strength index (RSI 14)', short: 'RSI', pane: true, c: '#f5b041', g: 'Momentum', d: 'From 0 to 100. Above 70 is often called overbought, under 30 oversold.'},
  {k: 'macd', n: 'MACD (12, 26, 9)', short: 'MACD', pane: true, c: '#5dade2', g: 'Momentum', d: 'Gap between a fast and a slow average. Crossing its signal line hints at a change in momentum.'},
];
function bbArr(v, n, m){ const mid = [], up = [], lo = [];
  for (let i = 0; i < v.length; i++){ if (i < n - 1){ mid.push(null); up.push(null); lo.push(null); continue; }
    const w = v.slice(i - n + 1, i + 1), a = w.reduce((s, x) => s + x, 0) / n, sd = Math.sqrt(w.reduce((s, x) => s + (x - a) ** 2, 0) / n);
    mid.push(a); up.push(a + m * sd); lo.push(a - m * sd); } return {mid, up, lo}; }

/* Shared top of a market page: price that follows the finger on the chart */
function marketTop(sym, perp){
  const a = base(sym), watched = S.watch.includes(sym);
  return `<div class="pg-top"><button class="ib" data-back aria-label="Back">${ICON.back}</button>
    <span class="pg-title"><b>${esc(nameOf(a))}${perp ? ` <span class="lev">${levCap(a)}x</span>` : ''}</b><small>${esc(a)}${perp ? ' · Perp' : ''}</small></span>
    <button class="ib" data-mk="star" aria-label="Watchlist" style="${watched ? 'color:var(--acc)' : ''}">${ICON.star.replace('<svg', `<svg style="fill:${watched ? 'currentColor' : 'none'}"`)}</button>
    <button class="ib" data-mk="more" aria-label="More">${ICON.more}</button></div>
    <div id="mk-px"><div class="big-price num">${priceOf(sym) ? '$' + fmtP(priceOf(sym)) : '$—'}</div><div class="chg num" style="font-weight:600;margin-top:2px">&nbsp;</div></div>
    <div class="chart-box"><div class="ch"></div><div class="chart-msg">Loading chart…</div><div class="draw-bar" hidden></div></div>
    <div class="ch-bar">${Object.keys(RANGES).map(r => `<button data-rg="${r}" class="${r === S.range ? 'on' : ''}${r === 'Live' ? ' live' : ''}">${r === 'Live' ? '<i class="ldot"></i>' : ''}${r}</button>`).join('')}<span class="sp"></span><button class="ico${IND.some(d => S.mini[d.k]) ? ' on' : ''}" data-mk="ind" aria-label="Indicators">${ICON.fx}</button><button class="ico" data-mk="draw" aria-label="Draw on the chart">${ICON.pencil}</button><button class="ico" data-mk="ctype" aria-label="Line or candles">${S.ctype === 'candles' ? ICON.line : ICON.candle}</button></div>
    <p class="chart-hint">Pinch or drag the time scale to zoom · swipe sideways to go back · drag the price scale to stretch · hold to read a price · double tap to reset</p>`;
}
function wireMarket(w, L, sym, perp, paintLive){
  const box = w.querySelector('.chart-box .ch'), msg = w.querySelector('.chart-msg'), px = w.querySelector('#mk-px');
  let hover = false;
  const showPx = () => {
    if (hover) return;
    const d = chart.data, last = priceOf(sym) ?? d[d.length - 1]?.c; if (last == null) return;
    const first = d[0]?.o, ch = first ? last - first : 0, pct = first ? ch / first * 100 : 0;
    px.querySelector('.big-price').textContent = '$' + fmtP(last);
    px.querySelector('.chg').innerHTML = first ? `<span class="${cls(ch)}">${ch >= 0 ? '+' : '-'}$${fmtP(Math.abs(ch))} (${fmtPct(pct)})</span> <span class="muted" style="font-weight:500">${RANGE_WORD[S.range]}</span>` : '&nbsp;';
  };
  const chart = makeChart(box, msg, sym, showPx);
  chart.ch && chart.ch.subscribeCrosshairMove(p => {
    const d = chart.data;
    if (!p || p.time == null || !p.point || p.point.x < 0){ hover = false; return showPx(); }
    const c = d.find(x => x.time === p.time); if (!c) return;
    hover = true;
    const first = d[0].o, ch = c.c - first;
    px.querySelector('.big-price').textContent = '$' + fmtP(c.c);
    px.querySelector('.chg').innerHTML = `<span class="${cls(ch)}">${fmtPct(ch / first * 100)}</span> <span class="muted" style="font-weight:500">${new Date((c.time + new Date().getTimezoneOffset() * 60) * 1000).toLocaleString('en-GB', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'})}</span>`;
  });
  box.addEventListener('touchend', () => { hover = false; setTimeout(showPx, 50); });
  chart.load(S.range);
  const draw = drawLayer(chart, box, w.querySelector('.draw-bar'), sym);
  const indBtn = w.querySelector('[data-mk="ind"]'), openInd = () => indicatorSheet(chart, () => indBtn.classList.toggle('on', IND.some(d => S.mini[d.k])));
  box.addEventListener('open-ind', openInd);
  EXTRA.add(sym); syncStream();
  L.onClose = () => { draw.destroy(); chart.destroy(); EXTRA.delete(sym); syncStream(); };
  L.live = () => { showPx(); paintLive(); };
  w.addEventListener('click', e => {
    const rg = e.target.closest('[data-rg]');
    if (rg){ S.range = rg.dataset.rg; save(); w.querySelectorAll('[data-rg]').forEach(b => b.classList.toggle('on', b === rg)); chart.load(S.range); return; }
    const mk = e.target.closest('[data-mk]'); if (!mk) return;
    const k = mk.dataset.mk;
    if (k === 'ctype'){ chart.toggle(); mk.innerHTML = chart.ctype === 'candles' ? ICON.line : ICON.candle; }
    else if (k === 'ind') openInd();
    else if (k === 'draw'){ const on = draw.toggle(); mk.classList.toggle('on', on); }
    else if (k === 'star'){
      const on = !S.watch.includes(sym); S.watch = on ? [...S.watch, sym] : S.watch.filter(s => s !== sym); save();
      mk.style.color = on ? 'var(--acc)' : ''; mk.querySelector('svg').style.fill = on ? 'currentColor' : 'none'; haptic(); toast(on ? `${base(sym)} added to your watchlist.` : `${base(sym)} removed from your watchlist.`, 'ok');
    } else if (k === 'more') chartMenu(sym, perp, chart);
  });
  return chart;
}
function chartMenu(sym, perp, chart){
  const a = base(sym), m = S.mini;
  openSheet(`<header><h2>${esc(a)} chart</h2><button class="x-btn" data-close aria-label="Close">×</button></header><div class="pr">
    <div class="pr-group"><button class="pr-row" data-cm="idea"><span class="pr-l">Share an idea<small>Your chart, a side and a note, by link</small></span></button></div>
    <div class="pr-group"><button class="pr-row" data-cm="ind"><span class="pr-l">Indicators<small>${IND.filter(d => m[d.k]).map(d => d.short).join(', ') || 'None on the chart'}</small></span></button></div>
    <div class="pr-group"><button class="pr-row" data-cm="swap"><span class="pr-l">${perp ? `Buy or sell ${esc(a)} (spot)` : `Trade ${esc(a)} with leverage`}<small>${perp ? 'Own the coin, no leverage' : PERPS.includes(a) ? 'Long or short, up to ' + levCap(a) + 'x' : 'Not available for this coin'}</small></span></button></div></div>`,
  {onMount: w => w.addEventListener('click', e => {
    const c = e.target.closest('[data-cm]'); if (!c) return;
    if (c.dataset.cm === 'ind'){ closeLayer(); setTimeout(() => indicatorSheet(chart), 60); }
    else if (c.dataset.cm === 'idea'){ closeLayer(); setTimeout(() => window.Social ? Social.shareIdea(sym, perp, chart) : toast('Sign in to share ideas.', 'warn'), 60); }
    else if (perp){ closeLayer(); openToken(sym); }
    else if (PERPS.includes(a)){ closeLayer(); openPerp(sym); }
  })});
}

/* ---------- Indicators sheet: search, short explanation, one switch each ---------- */
function indicatorSheet(chart, onChange){
  const m = S.mini;
  const row = d => `<button class="pr-row ind-row" data-ind="${d.k}"><i class="ind-dot" style="background:${d.c}"></i><span class="pr-l">${d.n}<small>${d.d}</small></span><span class="toggle${m[d.k] ? ' on' : ''}"><i></i></span></button>`;
  openSheet(`<header><h2>Indicators</h2><button class="x-btn" data-close aria-label="Close">×</button></header>
    <label class="srch" style="margin:4px 0 12px"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="iq" placeholder="Search indicators" autocomplete="off" spellcheck="false"></label>
    <div class="pr" id="il"></div>`, {onMount: w => {
    const list = w.querySelector('#il'), q = w.querySelector('#iq');
    const paint = () => {
      const t = q.value.trim().toLowerCase(), hit = IND.filter(d => !t || (d.n + ' ' + d.short + ' ' + d.g + ' ' + d.d).toLowerCase().includes(t));
      const groups = [...new Set(hit.map(d => d.g))];
      list.innerHTML = groups.length ? groups.map(g => `<h3 class="pr-h">${g}</h3><div class="pr-group">${hit.filter(d => d.g === g).map(row).join('')}</div>`).join('') : `<div class="empty"><b>No indicator found</b>Try RSI, EMA or volume.</div>`;
    };
    q.addEventListener('input', paint); paint();
    list.addEventListener('click', e => {
      const i = e.target.closest('[data-ind]'); if (!i) return;
      m[i.dataset.ind] = !m[i.dataset.ind]; save(); haptic();
      i.querySelector('.toggle').classList.toggle('on', m[i.dataset.ind]); chart.repaint(); onChange && onChange();
    });
  }});
}

/* ---------- Drawings: horizontal line, trend line and box, saved per coin (S.drawings) ---------- */
const DRAW_TOOLS = [['h', 'Line', '<svg viewBox="0 0 24 24"><path d="M3 12h18"/><circle cx="12" cy="12" r="2"/></svg>'], ['trend', 'Trend', '<svg viewBox="0 0 24 24"><path d="M4 19 20 5"/><circle cx="4" cy="19" r="2"/><circle cx="20" cy="5" r="2"/></svg>'], ['rect', 'Box', '<svg viewBox="0 0 24 24"><rect x="4" y="6" width="16" height="12" rx="1.5"/></svg>']];
function drawLayer(chart, box, bar, sym){
  if (!chart.ch) return {toggle(){ return false; }, destroy(){}};
  const ts = chart.ch.timeScale(), NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'draw-svg'); box.appendChild(svg);
  const list = () => (S.drawings[sym] = (Array.isArray(S.drawings[sym]) ? S.drawings[sym] : []).filter(d => d && ['h', 'trend', 'rect'].includes(d.k)));
  let tool = null, open = false, temp = null, a = null, raf = 0;
  // time <-> x through the bar index, so a drawing stays put when you change the range
  const xOf = t => { const d = chart.data; if (!d.length) return null;
    let lo = 0, hi = d.length - 1; while (lo < hi){ const mid = (lo + hi + 1) >> 1; if (d[mid].time <= t) lo = mid; else hi = mid - 1; }
    const step = d.length > 1 ? d[d.length - 1].time - d[d.length - 2].time : 60, nx = d[lo + 1] ? d[lo + 1].time - d[lo].time : step;
    return ts.logicalToCoordinate(lo + (t - d[lo].time) / (nx || step)); };
  const tOf = x => { const d = chart.data, lg = ts.coordinateToLogical(x); if (lg == null || !d.length) return null;
    const i = clamp(Math.floor(lg), 0, d.length - 1), step = d.length > 1 ? d[d.length - 1].time - d[d.length - 2].time : 60; return d[i].time + (lg - i) * step; };
  const yOf = p => chart.main ? chart.main.priceToCoordinate(p) : null, pOf = y => chart.main ? chart.main.coordinateToPrice(y) : null;
  const shape = (d, preview) => {
    const W = box.clientWidth - (chart.ch.priceScale('right').width() || 0), y1 = yOf(d.p1);
    if (y1 == null) return '';
    const st = `stroke="${preview ? 'var(--acc2)' : 'var(--acc)'}"`;
    if (d.k === 'h') return `<line x1="0" x2="${W}" y1="${y1}" y2="${y1}" ${st} stroke-width="1.5"/><text x="${W - 4}" y="${y1 - 5}" text-anchor="end">${fmtP(d.p1)}</text>`;
    const x1 = xOf(d.t1), x2 = xOf(d.t2), y2 = yOf(d.p2); if (x1 == null || x2 == null || y2 == null) return '';
    if (d.k === 'trend') return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${st} stroke-width="2" stroke-linecap="round"/>${open ? `<circle cx="${x1}" cy="${y1}" r="4"/><circle cx="${x2}" cy="${y2}" r="4"/>` : ''}`;
    return `<rect x="${Math.min(x1, x2)}" y="${Math.min(y1, y2)}" width="${Math.abs(x2 - x1)}" height="${Math.abs(y2 - y1)}" ${st} stroke-width="1.5" fill="rgba(239,196,88,.1)" rx="2"/>`;
  };
  let last = '';
  const frame = () => { raf = requestAnimationFrame(frame); const ds = S.drawings[sym]; if (!temp && !(ds && ds.length) && !last) return;
    const h = list().map(d => shape(d)).join('') + (temp ? shape(temp, true) : ''); if (h !== last){ svg.innerHTML = h; last = h; } };
  raf = requestAnimationFrame(frame);
  const paintBar = () => {
    bar.innerHTML = DRAW_TOOLS.map(([k, l, ic]) => `<button data-dt="${k}" class="${tool === k ? 'on' : ''}" aria-label="${l}">${ic}<span>${l}</span></button>`).join('')
      + `<button data-dt="undo" aria-label="Undo"${list().length ? '' : ' disabled'}><svg viewBox="0 0 24 24"><path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/></svg><span>Undo</span></button>`
      + `<button data-dt="clear" aria-label="Clear"${list().length ? '' : ' disabled'}><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg><span>Clear</span></button>`;
    svg.classList.toggle('on', !!tool);
  };
  bar.addEventListener('click', e => {
    const b = e.target.closest('[data-dt]'); if (!b) return; e.stopPropagation(); haptic();
    const k = b.dataset.dt;
    if (k === 'undo'){ list().pop(); save(); }
    else if (k === 'clear'){ S.drawings[sym] = []; save(); toast('Drawings cleared.', 'ok'); }
    else tool = tool === k ? null : k;
    paintBar();
  });
  const pt = e => { const r = box.getBoundingClientRect(); return {x: e.clientX - r.left, y: e.clientY - r.top}; };
  svg.addEventListener('pointerdown', e => {
    if (!tool) return; e.preventDefault(); e.stopPropagation(); svg.setPointerCapture(e.pointerId);
    const p = pt(e), t = tOf(p.x), pr = pOf(p.y); if (pr == null) return;
    a = {x: p.x, y: p.y}; temp = {k: tool, t1: t, p1: pr, t2: t, p2: pr};
  });
  svg.addEventListener('pointermove', e => { if (!temp) return; e.preventDefault(); const p = pt(e), t = tOf(p.x), pr = pOf(p.y); if (pr == null) return;
    if (temp.k === 'h') temp.p1 = pr; else { temp.t2 = t; temp.p2 = pr; } });
  const end = e => {
    if (!temp) return; const d = temp, p = pt(e); temp = null;
    if (d.k !== 'h' && Math.hypot(p.x - a.x, p.y - a.y) < 12) return;
    const keep = {k: d.k, p1: +d.p1.toPrecision(8)}; if (d.k !== 'h') Object.assign(keep, {t1: Math.round(d.t1), t2: Math.round(d.t2), p2: +d.p2.toPrecision(8)});
    list().push(keep); save(); haptic(); tool = null; paintBar();  // one drawing per pick, then the chart moves again
  };
  svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', () => { temp = null; });
  return {
    toggle(){ open = !open; bar.hidden = !open; if (!open) tool = null; paintBar(); return open; },
    destroy(){ cancelAnimationFrame(raf); }
  };
}

/* ---------- Lines on the chart (entry, TP, SL, liquidation, orders) ---------- */
const LV_BUY = '#7f9cf5', LV_SELL = '#c39bd3';
function spotLevels(sym){
  const a = base(sym);
  return () => {
    const h = S.holdings[a], px = priceOf(sym), out = [];
    const res = p => h ? h.qty * p - h.cost : 0;
    const pv = t => p => `${t} <b class="${cls(res(p))}">${fmtSigned(res(p))}</b>`;
    if (h){
      const pnl = px ? res(px) : 0;
      // TP / SL is a perps feature only: spot shows your average entry, no TP / SL chips
      out.push({id: 'avg', kind: 'entry', price: h.cost / h.qty, color: ACC, fit: true, label: `${fmtQ(h.qty)} ${esc(a)} <b class="${cls(pnl)}">${fmtSigned(pnl)}</b>`});
    }
    for (const o of S.orders.filter(o => o.sym === sym && !o.oco)){
      const t = o.tag, lab = t ? pv(t.toUpperCase()) : p => `${o.side === 'buy' ? 'Buy' : 'Sell'} ${fmtUSD(o.qty * p)}`;
      out.push({id: o.id, kind: t || 'order', price: o.price, color: t === 'tp' ? G : t === 'sl' ? R : o.side === 'buy' ? LV_BUY : LV_SELL, fit: true,
        label: lab(o.price), preview: lab, drop: p => moveOrder(o.id, p), remove: () => { S.orders = S.orders.filter(x => x.id !== o.id); save(); syncStream(); toast(t ? `${t === 'tp' ? 'Take profit' : 'Stop loss'} removed.` : 'Order cancelled.', 'ok'); dirty(); }});
    }
    return out;
  };
}
function moveOrder(id, p){
  const o = S.orders.find(x => x.id === id), m = priceOf(o?.sym); if (!o || !m) return;
  const above = o.tag === 'tp' || (!o.tag && o.side === 'sell');
  if (above && p <= m) return toast(`${o.tag ? 'Take profit' : 'A sell limit'} must be above the current price.`, 'err');
  if (!above && p >= m) return toast(`${o.tag ? 'Stop loss' : 'A buy limit'} must be below the current price.`, 'err');
  o.price = p; save(); dirty(); haptic(12);
  toast(`${o.tag === 'tp' ? 'Take profit' : o.tag === 'sl' ? 'Stop loss' : 'Order'} moved to $${fmtP(p)}.`, 'ok');
}
function perpLevels(sym){
  return () => {
    const out = [];
    for (const p of S.positions.filter(x => x.sym === sym)){
      const dir = p.side === 'long' ? 1 : -1, res = x => (x - p.entry) * p.qty * dir, u = posUpnl(p);
      const pv = t => x => `${t} <b class="${cls(res(x))}">${fmtSigned(res(x))}</b>`;
      out.push({id: 'e' + p.id, kind: 'entry', price: p.entry, color: ACC, fit: true, tap: () => openTpSl(p),
        label: `${p.side === 'long' ? 'Long' : 'Short'} ${p.lev}x <b class="${cls(u)}">${fmtSigned(u)}</b>`,
        chips: [!p.tp && {k: 'tp', label: 'TP', color: G, preview: pv('TP'), drop: x => setPerpLevel(p, 'tp', x)},
                !p.sl && {k: 'sl', label: 'SL', color: R, preview: pv('SL'), drop: x => setPerpLevel(p, 'sl', x)}].filter(Boolean)});
      for (const k of ['tp', 'sl']) if (p[k]) out.push({id: k + p.id, kind: k, price: p[k], color: k === 'tp' ? G : R, fit: true, label: pv(k.toUpperCase())(p[k]), preview: pv(k.toUpperCase()),
        drop: x => setPerpLevel(p, k, x), remove: () => { p[k] = null; save(); dirty(); toast(`${k === 'tp' ? 'Take profit' : 'Stop loss'} removed.`, 'ok'); }});
      out.push({id: 'l' + p.id, kind: 'liq', price: p.liq, color: R, label: 'Liquidation'});
    }
    return out;
  };
}
function setPerpLevel(p, k, x){
  const long = p.side === 'long', m = priceOf(p.sym) ?? p.entry;
  if (!S.positions.includes(p)) return;
  if (k === 'tp' && (long ? x <= m : x >= m)) return toast(`Take profit must be ${long ? 'above' : 'below'} the current price.`, 'err');
  if (k === 'sl' && (long ? x >= m : x <= m)) return toast(`Stop loss must be ${long ? 'below' : 'above'} the current price.`, 'err');
  if (k === 'sl' && (long ? x <= p.liq : x >= p.liq)) return toast('Stop loss is past the liquidation price, so it would never fire.', 'err');
  p[k] = x; save(); dirty(); haptic(12);
  const r = (x - p.entry) * p.qty * (long ? 1 : -1);
  toast(`${k === 'tp' ? 'Take profit' : 'Stop loss'} at $${fmtP(x)} · <span class="${cls(r)}">${fmtSigned(r)}</span>`, 'ok');
}

/* ---------- Coin page (spot) ---------- */
function openToken(sym){
  if (!sym) return;
  const a = base(sym);
  if (!tickers[sym]) loadTickers([sym]);
  openPage(`${marketTop(sym, false)}<div id="tp-live"></div>
    <h2 class="h2">Notes</h2><div class="note-in"><input id="tp-note" maxlength="280" placeholder="Add a trade note" enterkeyhint="done"><button data-tp="note">Add</button></div><div id="tp-notes"></div>
    <h2 class="h2">History</h2><div id="tp-hist"></div><div class="pg-foot" id="tp-foot"></div>`, {onMount: (w, L) => {
    const paintNotes = () => { const n = S.notes[sym] || [];
      w.querySelector('#tp-notes').innerHTML = n.map(x => `<div class="note"><div class="meta">${fmtTime(x.ts)}<button data-ndel="${x.id}" aria-label="Delete note">×</button></div><p>${esc(x.t)}</p></div>`).join('') || '<p class="sub" style="margin:8px 2px 0">Why are you buying? Write it down. Future you will thank you.</p>'; };
    const paintLive = () => {
      const t = tickers[sym], h = S.holdings[a], px = priceOf(sym);
      const realized = S.history.filter(x => x.sym === sym && x.type !== 'perp' && x.pnl != null).reduce((s, x) => s + x.pnl, 0);
      let pos = '';
      if (h){ const val = h.qty * (px ?? h.cost / h.qty), pnl = val - h.cost, today = t?.open ? h.qty * (px - t.open) : 0;
        pos = `<div class="pos"><div class="pos-h">Your position<span class="dot">Open</span></div>
          <div class="pos-m"><div><b class="num">${fmtUSD(val)}</b><small class="num">${fmtQ(h.qty)} ${esc(a)}</small></div><div class="r"><b class="num ${cls(pnl)}">${fmtSigned(pnl)}</b><small class="num ${cls(pnl)}">${fmtPct(pnl / h.cost * 100)}</small></div></div>
          <div style="padding-top:8px"><div class="kv"><span>Today’s return</span><b class="num ${cls(today)}">${fmtSigned(today)}</b></div><div class="kv"><span>Amount invested</span><b class="num">${fmtUSD(h.cost)}</b></div><div class="kv"><span>Average entry</span><b class="num">$${fmtP(h.cost / h.qty)}</b></div><div class="kv"><span>Realized</span><b class="num ${realized ? cls(realized) : ''}">${realized ? fmtSigned(realized) : '$0.00'}</b></div></div></div>`; }
      const orders = S.orders.filter(o => o.sym === sym), rec = S.recurring.filter(r => r.sym === sym);
      w.querySelector('#tp-live').innerHTML = `
        <div class="stats3"><div><small>24h high</small><b class="num">${t?.high ? '$' + fmtP(t.high) : '—'}</b></div><div><small>24h low</small><b class="num">${t?.low ? '$' + fmtP(t.low) : '—'}</b></div><div><small>24h volume</small><b class="num">${t?.qv ? '$' + fmtBig(t.qv) : '—'}</b></div></div>
        ${pos}
        <div class="acts3"><button data-tp="share">${ICON.share}Share</button><button data-tp="recurring">${ICON.repeat}Recurring</button><button data-tp="limit">${ICON.limit}Limit order</button></div>
        ${orders.length ? `<h2 class="h2">Open orders</h2>${orders.map(o => `<div class="hist"><span class="ic">${o.side === 'buy' ? ICON.buy : ICON.sell}</span><span class="nm"><b>${o.side === 'buy' ? 'Buy' : 'Sell'} at $${fmtP(o.price)}</b><small>${fmtQ(o.qty)} ${esc(a)} · ${fmtUSD(o.qty * o.price)}</small></span><button class="btn dark" style="height:36px;padding:0 14px;font-size:13px" data-ocancel="${o.id}">Cancel</button></div>`).join('')}` : ''}
        ${rec.length ? `<h2 class="h2">Recurring</h2>${rec.map(r => `<div class="hist"><span class="ic">${ICON.repeat}</span><span class="nm"><b>${fmtUSD(r.usd)} ${FREQ[r.freq][0].toLowerCase()}</b><small>${r.paused ? 'Paused' : 'Next ' + fmtTime(r.next)}</small></span><button class="x-btn" style="width:36px;height:36px;font-size:18px" data-rdel="${r.id}" aria-label="Delete">×</button></div>`).join('')}` : ''}`;
      const hist = S.history.filter(x => x.sym === sym).slice(0, 30);
      w.querySelector('#tp-hist').innerHTML = hist.length ? hist.map(histRow).join('') : '<p class="sub" style="margin:4px 2px">No trades in this coin yet.</p>';
      w.querySelector('#tp-foot').innerHTML = h ? `<button class="btn dark" data-tp="sell">Sell</button><button class="btn gold" data-tp="buy">Buy more</button>` : `<button class="btn gold" data-tp="buy">Buy ${esc(a)}</button>`;
    };
    const chart = wireMarket(w, L, sym, false, paintLive);
    chart.setLevels(spotLevels(sym));
    paintLive(); paintNotes();
    const addNote = () => { const i = w.querySelector('#tp-note'), t = i.value.trim(); if (!t) return; (S.notes[sym] = S.notes[sym] || []).unshift({id: uid(), ts: Date.now(), t}); i.value = ''; i.blur(); save(); paintNotes(); toast('Note saved.', 'ok'); };
    w.querySelector('#tp-note').addEventListener('keydown', e => { if (e.key === 'Enter') addNote(); });
    w.addEventListener('click', e => {
      const b = e.target.closest('[data-tp]');
      const nd = e.target.closest('[data-ndel]'); if (nd){ S.notes[sym] = (S.notes[sym] || []).filter(x => x.id !== nd.dataset.ndel); if (!S.notes[sym].length) delete S.notes[sym]; save(); return paintNotes(); }
      const oc = e.target.closest('[data-ocancel]'); if (oc){ S.orders = S.orders.filter(o => o.id !== oc.dataset.ocancel); save(); syncStream(); toast('Order cancelled.', 'ok'); return paintLive(); }
      const rd = e.target.closest('[data-rdel]'); if (rd){ S.recurring = S.recurring.filter(r => r.id !== rd.dataset.rdel); save(); toast('Recurring buy deleted.', 'ok'); return paintLive(); }
      if (!b) return;
      const k = b.dataset.tp;
      if (k === 'note') addNote();
      else if (k === 'buy') openTrade(sym, 'buy');
      else if (k === 'sell') openTrade(sym, 'sell');
      else if (k === 'recurring') openTrade(sym, 'buy', {mode: 'recurring'});
      else if (k === 'limit') openTrade(sym, S.holdings[a] ? null : 'buy', {mode: 'limit'});
      else if (k === 'share'){
        const h = S.holdings[a], px = priceOf(sym);
        if (h && px){ const val = h.qty * px; shareCard({sym, title: `${nameOf(a)} position`, pct: (val / h.cost - 1) * 100, pnl: val - h.cost, l1: ['Avg entry', '$' + fmtP(h.cost / h.qty)], l2: ['Price now', '$' + fmtP(px)]}); }
        else if (px){ const t = tickers[sym]; shareCard({sym, title: nameOf(a), pct: t?.chg || 0, pnl: null, l1: ['Price', '$' + fmtP(px)], l2: ['24h volume', '$' + fmtBig(t?.qv || 0)]}); }
      }
    });
  }});
}

/* ---------- Perp page ---------- */
function openPerp(sym){
  const a = base(sym);
  if (!tickers[sym]) loadTickers([sym]);
  loadSentiment(sym); if (futOK == null) loadFutures();
  openPage(`${marketTop(sym, true)}<div id="pp-live"></div><div class="pg-foot" id="pp-foot"></div>`, {onMount: (w, L) => {
    const paintLive = () => {
      const t = tickers[sym], f = FUT[sym], mine = S.positions.filter(p => p.sym === sym), px = priceOf(sym);
      w.querySelector('#pp-live').innerHTML = `
        <div class="stats3"><div><small>24h volume</small><b class="num">${f?.qv || t?.qv ? '$' + fmtBig(f?.qv ?? t.qv) : '—'}</b></div><div><small>Funding (8h)</small><b class="num">${f?.funding != null ? (f.funding * 100).toFixed(4) + '%' : '—'}</b></div><div><small>Max leverage</small><b class="num gold">${levCap(a)}x</b></div></div>
        ${mine.map(p => { const u = posUpnl(p), pct = u / p.margin * 100, long = p.side === 'long';
          return `<div class="pos"><div class="pos-h"><span class="${long ? 'up' : 'down'}">${long ? 'Long' : 'Short'} ${p.lev}x</span><span class="dot">Open</span></div>
            <div class="pos-m"><div><b class="num">${fmtUSD(p.margin + u)}</b><small class="num">${fmtQ(p.qty)} ${esc(a)} · size ${fmtUSD(p.qty * (px || p.entry))}</small></div><div class="r"><b class="num ${cls(u)}">${fmtSigned(u)}</b><small class="num ${cls(u)}">${fmtPct(pct)}</small></div></div>
            <div style="padding-top:8px"><div class="kv"><span>Entry price</span><b class="num">$${fmtP(p.entry)}</b></div><div class="kv"><span>Mark price</span><b class="num">$${fmtP(px)}</b></div><div class="kv"><span>Liquidation price</span><b class="num down">$${fmtP(p.liq)}</b></div>
            <div class="kv"><span>Take profit</span><b class="num">${p.tp ? '$' + fmtP(p.tp) : 'None'}</b></div><div class="kv"><span>Stop loss</span><b class="num">${p.sl ? '$' + fmtP(p.sl) : 'None'}</b></div><div class="kv"><span>Margin</span><b class="num">${fmtUSD(p.margin)}</b></div></div>
            <div class="pos-acts"><button data-pp="tpsl" data-id="${p.id}">TP / SL</button><button data-pp="share" data-id="${p.id}">Share</button><button data-pp="close" data-id="${p.id}" style="color:var(--r)">Close</button></div></div>`; }).join('')}
        ${sentiCard(sym) ? `<h2 class="h2">Market mood</h2><div>${sentiCard(sym).replace('class="senti"', 'class="senti" style="width:100%;max-width:none"')}</div>` : ''}
        ${!mine.length ? `<div class="learn" style="cursor:default"><b>How this works</b><small>Pick long if you think ${esc(a)} goes up, short if you think it goes down. Leverage multiplies both gains and losses. Practice money only.</small></div>` : ''}
        <h2 class="h2">History</h2>${S.history.filter(x => x.sym === sym && x.type === 'perp').slice(0, 20).map(histRow).join('') || '<p class="sub" style="margin:4px 2px">No perp trades in this coin yet.</p>'}`;
      w.querySelector('#pp-foot').innerHTML = levOn() || mine.length ? `<button class="btn red" data-pp="short">Short</button><button class="btn gold" data-pp="long">Long</button>` : `<button class="btn gold wide" data-pp="enable">Turn on leverage</button>`;
    };
    const chart = wireMarket(w, L, sym, true, paintLive);
    chart.setLevels(perpLevels(sym));
    paintLive();
    w.addEventListener('click', e => {
      const b = e.target.closest('[data-pp]'); if (!b) return;
      const k = b.dataset.pp, p = S.positions.find(x => x.id === b.dataset.id);
      if (k === 'long' || k === 'short') openPerpTrade(sym, k);
      else if (k === 'enable'){ S.showLev = true; save(); paintLive(); toast('Leverage is on. You can turn it off in Settings.', 'ok'); }
      else if (k === 'tpsl' && p) openTpSl(p);
      else if (k === 'close' && p) openClosePos(p);
      else if (k === 'share' && p){ const u = posUpnl(p); shareCard({sym, title: `${a} ${p.side === 'long' ? 'Long' : 'Short'} ${p.lev}x`, pct: u / p.margin * 100, pnl: u, l1: ['Entry', '$' + fmtP(p.entry)], l2: ['Mark', '$' + fmtP(priceOf(p.sym))]}); }
    });
  }});
}

/* ---------- Slide to confirm ---------- */
function makeSlide(el, onDone){
  const knob = el.querySelector('.knob'), fill = el.querySelector('.fill'), lbl = el.querySelector('.lbl');
  let x0 = null, x = 0, max = 0;
  const set = v => { x = v; knob.style.transform = `translateX(${v}px)`; fill.style.width = (v + 58) + 'px'; lbl.style.opacity = 1 - v / max; };
  knob.addEventListener('pointerdown', e => { if (el.classList.contains('off')) return; x0 = e.clientX - x; max = el.offsetWidth - 62; el.classList.add('dragging'); knob.setPointerCapture(e.pointerId); });
  knob.addEventListener('pointermove', e => { if (x0 == null) return; set(clamp(e.clientX - x0, 0, max)); });
  const up = () => {
    if (x0 == null) return; x0 = null; el.classList.remove('dragging');
    if (x > max * .82){ set(max); haptic(20); el.classList.add('off'); setTimeout(() => onDone(() => { el.classList.remove('off'); set(0); }), 120); }
    else { fill.style.transition = 'width .35s var(--spring)'; set(0); setTimeout(() => fill.style.transition = '', 360); }
  };
  knob.addEventListener('pointerup', up); knob.addEventListener('pointercancel', up);
  // keyboard / mouse users: Enter on the knob confirms
  knob.tabIndex = 0; knob.addEventListener('keydown', e => { if (e.key === 'Enter' && !el.classList.contains('off')){ max = el.offsetWidth - 62; set(max); el.classList.add('off'); onDone(() => { el.classList.remove('off'); set(0); }); } });
}
const slideHTML = (label, kind = '') => `<div class="slide ${kind}"><div class="fill"></div><div class="lbl">${label}</div><div class="knob" role="button" aria-label="${label}">${ICON.arrow}</div></div>`;
const padHTML = () => `<div class="pad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'].map(k => `<button data-key="${k}" aria-label="${k === 'del' ? 'Delete' : k}">${k === 'del' ? ICON.del : k}</button>`).join('')}</div>`;
function typeKey(str, k, maxDec = 2){
  if (k === 'del') return str.slice(0, -1);
  if (k === '.') return str.includes('.') ? str : (str || '0') + '.';
  if (str.includes('.') && str.split('.')[1].length >= maxDec) return str;
  if (str === '0') return k;
  if (str.replace('.', '').length >= 12) return str;
  return str + k;
}
const showAmt = s => { if (!s) return '$0'; const [i, d] = s.split('.'); return '$' + (+i).toLocaleString('en-US') + (d != null ? '.' + d : ''); };

/* ---------- Spot trade sheet: Market · Limit · Recurring ---------- */
function openTrade(sym, side, {amount, mode = 'market'} = {}){
  const a = base(sym);
  const st = {side: side || 'buy', mode, amt: amount ? String(amount) : '', px: '', freq: 'weekly', field: 'amt', all: false};
  if (st.mode === 'recurring') st.side = 'buy';
  if (st.mode === 'limit' && priceOf(sym)) st.px = String(+(+priceOf(sym)).toFixed(prec(priceOf(sym))));
  openSheet(`<div class="tk" id="tk"></div>`, {full: true, onMount: (w, L) => {
    EXTRA.add(sym); syncStream();
    const prevClose = L.onClose; L.onClose = () => { EXTRA.delete(sym); syncStream(); prevClose && prevClose(); };
    const el = w.querySelector('#tk');
    const calc = () => {
      const mkt = priceOf(sym), price = st.mode === 'limit' ? +st.px : mkt, usd = +st.amt || 0;
      const maxUsd = st.side === 'buy' ? freeCash() : freeQty(a) * (price || 0);
      let err = '', info = '';
      if (!price) err = st.mode === 'limit' ? 'Type a limit price' : 'Waiting for the price…';
      else if (usd > 0 && st.side === 'buy' && usd > maxUsd + 1e-9) err = 'Not enough cash';
      else if (usd > 0 && st.side === 'sell' && usd > maxUsd + 0.005) err = `You have ${fmtUSD(maxUsd)} of ${a}`;
      else if (usd > 0 && usd < 1) err = 'Minimum is $1';
      else if (st.mode === 'limit' && mkt && st.side === 'buy' && price >= mkt) err = 'A buy limit must be below the current price';
      else if (st.mode === 'limit' && mkt && st.side === 'sell' && price <= mkt) err = 'A sell limit must be above the current price';
      const qty = price ? (st.side === 'buy' ? usd / (price * (1 + FEE)) : (st.all ? freeQty(a) : usd / price)) : 0;
      if (!err && usd > 0) info = `≈ ${fmtQ(qty)} ${a}${st.mode === 'limit' ? ` when ${a} reaches $${fmtP(price)}` : ` at $${fmtP(price)}`} · fee ${fmtUSD(usd * FEE)}`;
      return {price, usd, qty, maxUsd, err, info, ok: !err && usd >= 1};
    };
    const paint = (bump) => {
      const c = calc(), verb = st.side === 'buy' ? 'Buy' : 'Sell';
      const modeL = {market: 'Market', limit: 'Limit', recurring: 'Recurring'}[st.mode];
      el.innerHTML = `
        <div class="tk-top"><button class="ib" data-close aria-label="Close">${ICON.back.replace('M15 5l-7 7 7 7', 'M6 6l12 12M18 6 6 18')}</button>
          <span class="pg-title"><b>${verb} ${esc(a)}</b><small class="num">${priceOf(sym) ? '$' + fmtP(priceOf(sym)) : '…'}</small></span>
          ${S.holdings[a] && st.mode !== 'recurring' ? `<button class="ot" data-t="side">${st.side === 'buy' ? 'Sell instead' : 'Buy instead'}</button>` : ''}
          <button class="ot" data-t="mode">${modeL}${ICON.down}</button></div>
        <div class="tk-amt"><div class="v num${st.amt ? '' : ' zero'}${bump ? ' bump' : ''}">${showAmt(st.amt)}</div><small class="${c.err && st.amt ? 'err' : ''}">${st.amt && c.err ? esc(c.err) : c.info || (st.mode === 'recurring' ? 'Amount per buy' : 'Enter amount')}</small></div>
        ${st.mode === 'limit' ? `<button class="tk-field${st.field === 'px' ? ' on' : ''}" data-t="fpx"><span>Limit price</span><b class="num">${st.px ? '$' + st.px : 'Tap to type'}</b></button>${st.field === 'px' ? '' : ''}` : ''}
        ${st.mode === 'recurring' ? `<button class="tk-field" data-t="freq"><span>Repeat</span><b>${FREQ[st.freq][0]} ${ICON.down.replace('<svg', '<svg style="width:12px;height:12px;fill:none;stroke:currentColor;stroke-width:2.6;vertical-align:-1px"')}</b></button>` : ''}
        ${st.mode === 'limit' ? `<button class="tk-field${st.field === 'amt' ? ' on' : ''}" data-t="famt"><span>Amount</span><b class="num">${showAmt(st.amt)}</b></button>` : ''}
        <div class="tk-src"><span>${st.side === 'buy' ? 'Cash available' : `${esc(a)} you hold`}</span><b class="num">${fmtUSD(c.maxUsd)}</b></div>
        <div class="pcts"><button data-pct="25">25%</button><button data-pct="50">50%</button><button data-pct="100">Max</button></div>
        ${padHTML()}
        ${slideHTML(st.mode === 'recurring' ? 'Slide to start' : st.mode === 'limit' ? 'Slide to place order' : `Slide to ${st.side}`, (st.side === 'sell' ? 'sell' : '') + (c.ok ? '' : ' off'))}
        <p class="pr-foot" style="margin-top:8px">${st.mode === 'recurring' ? `First buy now, then ${FREQ[st.freq][0].toLowerCase()} while Caravel is open.` : st.mode === 'limit' ? 'Fills automatically when the price is reached, while Caravel is open.' : 'Paper money · fills at the live market price.'}</p>`;
      makeSlide(el.querySelector('.slide'), confirm);
    };
    const confirm = reset => {
      const c = calc(); if (!c.ok){ reset(); return; }
      if (st.mode === 'limit'){
        S.orders.unshift({id: uid(), ts: Date.now(), sym, side: st.side, type: 'limit', qty: c.qty, price: c.price});
        save(); syncStream(); closeLayer(); dirty(); openDone({title: 'Limit order placed', sub: `${st.side === 'buy' ? 'Buys' : 'Sells'} ${fmtQ(c.qty)} ${esc(a)} when the price reaches $${fmtP(c.price)}.`, rows: [['Amount', fmtUSD(c.usd)], ['Price now', '$' + fmtP(priceOf(sym))]]}); return;
      }
      const r = execute(st.side, sym, c.qty, c.price, st.mode === 'recurring' ? 'recurring' : 'market');
      if (!r){ toast('Trade failed: not enough balance.', 'err'); reset(); return; }
      if (st.mode === 'recurring') S.recurring.push({id: uid(), ts: Date.now(), sym, usd: c.usd, freq: st.freq, next: Date.now() + FREQ[st.freq][1], runs: 1});
      save(); syncStream(); recordEquity(true); closeLayer(); dirty();
      const h = S.holdings[a], t = tickers[sym];
      openDone({title: st.mode === 'recurring' ? `Recurring buy set` : `${st.side === 'buy' ? 'Bought' : 'Sold'} ${fmtQ(r.qty)} ${a}`,
        sub: st.mode === 'recurring' ? `${fmtUSD(c.usd)} of ${esc(a)} ${FREQ[st.freq][0].toLowerCase()}. First buy done.` : '', pnl: r.pnl,
        rows: [['Price', '$' + fmtP(r.price)], [st.side === 'buy' ? 'Total paid' : 'You got', fmtUSD(r.total)], ['Fee', fmtUSD(r.fee)], ...(h ? [['You now hold', `${fmtQ(h.qty)} ${esc(a)}`]] : [])],
        share: r.pnl != null ? {sym, title: `Sold ${nameOf(a)}`, pct: r.pnl / (r.total - r.pnl) * 100, pnl: r.pnl, l1: ['Sold at', '$' + fmtP(r.price)], l2: ['Amount', fmtUSD(r.total)]}
          : {sym, title: `Bought ${nameOf(a)}`, big: 'BUY ' + a, pct: t?.chg || 0, pnl: null, l1: ['Entry', '$' + fmtP(r.price)], l2: ['24h change', fmtPct(t?.chg || 0)]}});
    };
    el.addEventListener('click', e => {
      const k = e.target.closest('[data-key]');
      if (k){ haptic(4); if (st.mode === 'limit' && st.field === 'px') st.px = typeKey(st.px, k.dataset.key, 8); else { st.amt = typeKey(st.amt, k.dataset.key); st.all = false; } return paint(true); }
      const p = e.target.closest('[data-pct]');
      if (p){ const c = calc(), v = Math.floor(c.maxUsd * +p.dataset.pct / 100 * 100) / 100; st.amt = v > 0 ? String(v) : ''; st.all = st.side === 'sell' && p.dataset.pct === '100'; st.field = 'amt'; haptic(); return paint(true); }
      const t = e.target.closest('[data-t]'); if (!t) return;
      const kk = t.dataset.t;
      if (kk === 'side'){ st.side = st.side === 'buy' ? 'sell' : 'buy'; st.amt = ''; st.all = false; if (st.mode === 'limit' && priceOf(sym)) st.px = String(+(+priceOf(sym)).toFixed(prec(priceOf(sym)))); paint(); }
      else if (kk === 'fpx'){ st.field = 'px'; paint(); }
      else if (kk === 'famt'){ st.field = 'amt'; paint(); }
      else if (kk === 'freq'){ const ks = Object.keys(FREQ); st.freq = ks[(ks.indexOf(st.freq) + 1) % ks.length]; paint(); }
      else if (kk === 'mode') openSheet(`<header><h2>Order type</h2><button class="x-btn" data-close aria-label="Close">×</button></header><div>
          ${[['market', 'Market', 'Buy or sell now at the live price'], ['limit', 'Limit', 'Set your price and wait for it'], ['recurring', 'Recurring', 'Buy a fixed amount every day, week or month']].filter(([k2]) => !(k2 === 'recurring' && st.side === 'sell'))
            .map(([k2, b, s]) => `<button class="opt${st.mode === k2 ? ' on' : ''}" data-mode="${k2}"><span><b>${b}</b><small>${s}</small></span><i></i></button>`).join('')}</div>`, {onMount: (w2, L2) => w2.addEventListener('click', e2 => {
          const m = e2.target.closest('[data-mode]'); if (!m) return;
          st.mode = m.dataset.mode; st.field = st.mode === 'limit' ? 'px' : 'amt';
          if (st.mode === 'limit' && !st.px && priceOf(sym)) st.px = String(+(+priceOf(sym)).toFixed(prec(priceOf(sym))));
          closeLayer(L2); paint();
        })});
    });
    L.live = () => { if (!el.querySelector('.slide.dragging')) { const v = el.querySelector('.tk-amt small'), c = calc(); if (v && st.amt) v.textContent = c.err || c.info; const pb = el.querySelector('.tk-top small'); if (pb && priceOf(sym)) pb.textContent = '$' + fmtP(priceOf(sym)); el.querySelector('.slide')?.classList.toggle('off', !c.ok); } };
    paint();
  }});
}

/* ---------- Perp trade sheet: long / short with leverage, TP / SL ---------- */
function openPerpTrade(sym, pside){
  const a = base(sym), cap = levCap(a);
  const st = {side: pside, amt: '', lev: clamp(S.lev, 1, cap), tp: '', sl: '', field: 'amt'};
  openSheet(`<div class="tk" id="tk"></div>`, {full: true, onMount: (w, L) => {
    const el = w.querySelector('#tk');
    const calc = () => {
      const px = priceOf(sym), m = +st.amt || 0, size = m * st.lev, fee = size * FEE_PERP, long = st.side === 'long';
      const tp = +st.tp || null, sl = +st.sl || null, cur = S.positions.find(x => x.sym === sym && x.side === st.side);
      // adding to an open position: show the liquidation of the combined position
      const liq = !px ? null : cur && m > 0 ? mergeInto({...cur}, {qty: m * st.lev / px, entry: px, margin: m, fee: 0}).liq : liqPrice(st.side, px, st.lev);
      let err = '';
      if (!px) err = 'Waiting for the price…';
      else if (m > 0 && m + fee > freeCash() + 1e-9) err = 'Not enough cash';
      else if (m > 0 && m < 1) err = 'Minimum margin is $1';
      else if (tp && (long ? tp <= px : tp >= px)) err = `Take profit must be ${long ? 'above' : 'below'} the price`;
      else if (sl && (long ? sl >= px : sl <= px)) err = `Stop loss must be ${long ? 'below' : 'above'} the price`;
      else if (sl && liq && (long ? sl <= liq : sl >= liq)) err = 'Stop loss is past the liquidation price';
      return {px, m, size, fee, liq, tp, sl, err, ok: !err && m >= 1, qty: px ? size / px : 0, max: Math.max(0, freeCash() / (1 + st.lev * FEE_PERP))};
    };
    const paint = bump => {
      const c = calc(), long = st.side === 'long', fld = (k, l) => `<button class="tk-field${st.field === k ? ' on' : ''}" data-t="f${k}"><span>${l}</span><b class="num">${st[k] ? '$' + st[k] : 'None'}</b></button>`;
      el.innerHTML = `
        <div class="tk-top"><button class="ib" data-close aria-label="Close">${ICON.back.replace('M15 5l-7 7 7 7', 'M6 6l12 12M18 6 6 18')}</button>
          <span class="pg-title"><b>${esc(a)} perp</b><small class="num">${c.px ? '$' + fmtP(c.px) : '…'}</small></span></div>
        <div class="lsw" style="margin-top:10px"><button class="l${long ? ' on' : ''}" data-t="long">Long</button><button class="s${!long ? ' on' : ''}" data-t="short">Short</button></div>
        <div class="tk-amt" style="min-height:110px"><div class="v num${st.amt ? '' : ' zero'}${bump ? ' bump' : ''}">${showAmt(st.amt)}</div>
          <small class="${c.err && st.amt ? 'err' : ''}">${st.amt && c.err ? esc(c.err) : st.amt ? `Size ${fmtUSD(c.size)} · liq. $${fmtP(c.liq)} · fee ${fmtUSD(c.fee)}` : 'Margin (your money in this trade)'}</small></div>
        <div class="levrow"><span>Leverage</span><input type="range" min="1" max="${cap}" step="1" value="${st.lev}" id="lev" aria-label="Leverage"><b class="num" id="lev-v">${st.lev}x</b></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${fld('tp', 'Take profit')}${fld('sl', 'Stop loss')}</div>
        ${st.field !== 'amt' ? `<button class="tk-field" data-t="famt" style="margin-top:-2px"><span>Margin</span><b class="num">${showAmt(st.amt)}</b></button>` : ''}
        <div class="tk-src"><span>Cash available</span><b class="num">${fmtUSD(freeCash())}</b></div>
        <div class="pcts"><button data-pct="25">25%</button><button data-pct="50">50%</button><button data-pct="100">Max</button></div>
        ${padHTML()}
        ${slideHTML(`Slide to ${long ? 'long' : 'short'}`, (long ? 'long' : 'short') + (c.ok ? '' : ' off'))}`;
      makeSlide(el.querySelector('.slide'), confirm);
      const r = el.querySelector('#lev');
      r.oninput = () => { st.lev = +r.value; el.querySelector('#lev-v').textContent = st.lev + 'x'; const c2 = calc(), s = el.querySelector('.tk-amt small');
        if (st.amt) { s.className = c2.err ? 'err' : ''; s.textContent = c2.err || `Size ${fmtUSD(c2.size)} · liq. $${fmtP(c2.liq)} · fee ${fmtUSD(c2.fee)}`; } el.querySelector('.slide').classList.toggle('off', !c2.ok); };
      r.onchange = () => { haptic(); S.lev = st.lev; save(); };
    };
    const confirm = reset => {
      const c = calc(); if (!c.ok){ reset(); return; }
      const p = openPosition(st.side, sym, c.qty, c.px, st.lev, c.tp, c.sl);
      S.lev = st.lev; save(); syncStream(); recordEquity(true); closeLayer();
      dirty();
      const added = !!p.added; delete p.added; save();
      openDone({title: added ? `Added to your ${a} ${st.side}` : `${st.side === 'long' ? 'Long' : 'Short'} ${a} ${st.lev}x opened`, sub: added ? `Now ${p.lev}x on ${fmtUSD(p.qty * p.entry)}, at an average entry of $${fmtP(p.entry)}` : '',
        rows: [[added ? 'Average entry' : 'Entry', '$' + fmtP(p.entry)], ['Margin', fmtUSD(p.margin)], ['Size', fmtUSD(added ? p.qty * p.entry : c.size)], ['Liquidation', '$' + fmtP(p.liq), 'down'], ...(p.tp ? [['Take profit', '$' + fmtP(p.tp), 'up']] : []), ...(p.sl ? [['Stop loss', '$' + fmtP(p.sl), 'down']] : [])],
        share: {sym, title: `${nameOf(a)} perp`, big: `${st.side === 'long' ? 'LONG' : 'SHORT'} ${st.lev}x`, bigCol: st.side === 'long' ? G : R, pct: 0, pnl: null, l1: ['Entry', '$' + fmtP(p.entry)], l2: ['Leverage', st.lev + 'x']}});
    };
    el.addEventListener('click', e => {
      const k = e.target.closest('[data-key]');
      if (k){ haptic(4); if (st.field === 'amt') st.amt = typeKey(st.amt, k.dataset.key); else st[st.field] = typeKey(st[st.field], k.dataset.key, 8); return paint(true); }
      const p = e.target.closest('[data-pct]');
      if (p){ const v = Math.floor(calc().max * +p.dataset.pct / 100 * 100) / 100; st.amt = v > 0 ? String(v) : ''; st.field = 'amt'; haptic(); return paint(true); }
      const t = e.target.closest('[data-t]'); if (!t) return;
      const kk = t.dataset.t;
      if (kk === 'long' || kk === 'short'){ st.side = kk; st.tp = ''; st.sl = ''; haptic(); paint(); }
      else if (kk === 'ftp' || kk === 'fsl' || kk === 'famt'){ const f = kk.slice(1); st.field = st.field === f && f !== 'amt' ? 'amt' : f; paint(); }
    });
    L.live = () => { if (el.querySelector('.slide.dragging')) return; const pb = el.querySelector('.tk-top small'); if (pb && priceOf(sym)) pb.textContent = '$' + fmtP(priceOf(sym)); el.querySelector('.slide')?.classList.toggle('off', !calc().ok); };
    paint();
  }});
}
function openTpSl(p){
  const long = p.side === 'long', a = base(p.sym);
  openSheet(`<header><h2>TP / SL · ${esc(a)} ${long ? 'Long' : 'Short'} ${p.lev}x</h2><button class="x-btn" data-close aria-label="Close">×</button></header><div class="mbody">
    <div class="pr-group" style="padding:8px 16px"><div class="kv"><span>Entry</span><b class="num">$${fmtP(p.entry)}</b></div><div class="kv"><span>Mark</span><b class="num">$${fmtP(priceOf(p.sym))}</b></div><div class="kv"><span>Liquidation</span><b class="num down">$${fmtP(p.liq)}</b></div></div>
    <label class="f"><span>Take profit (${long ? 'above' : 'below'} the price)</span><input id="tp" inputmode="decimal" placeholder="None" value="${p.tp ? +(+p.tp).toFixed(8) : ''}"></label>
    <label class="f"><span>Stop loss (${long ? 'below' : 'above'} the price)</span><input id="sl" inputmode="decimal" placeholder="None" value="${p.sl ? +(+p.sl).toFixed(8) : ''}"></label>
    <p class="sub" style="margin:0 2px">Leave a field empty to remove it.</p><button class="btn gold wide" data-save>Save</button></div>`, {onMount: (w, L) => w.querySelector('[data-save]').onclick = () => {
    const num = v => parseFloat(String(v).replace(/[\s,$]/g, '')) || null;
    const tp = num(w.querySelector('#tp').value), sl = num(w.querySelector('#sl').value), m = priceOf(p.sym) ?? p.entry;
    if (tp && (long ? tp <= m : tp >= m)) return toast(`Take profit must be ${long ? 'above' : 'below'} the price.`, 'err');
    if (sl && (long ? sl >= m : sl <= m)) return toast(`Stop loss must be ${long ? 'below' : 'above'} the price.`, 'err');
    p.tp = tp; p.sl = sl; save(); closeLayer(L); toast('TP / SL updated.', 'ok'); dirty();
  }});
}
function openClosePos(p, frac = 1){
  const a = base(p.sym);
  openSheet(`<header><h2>Close ${esc(a)} ${p.side} ${p.lev}x</h2><button class="x-btn" data-close aria-label="Close">×</button></header><div class="mbody">
    <div class="pcts cp-pct">${[25, 50, 100].map(n => `<button data-cpf="${n}">${n === 100 ? 'All' : n + '%'}</button>`).join('')}</div>
    <div class="pr-group" style="padding:8px 16px" id="cp"></div>${slideHTML('Slide to close', 'sell')}</div>`, {onMount: (w, L) => {
    const paint = () => { const px = priceOf(p.sym), u = posUpnl(p) * frac, fee = px ? p.qty * frac * px * FEE_PERP : 0;
      w.querySelectorAll('[data-cpf]').forEach(b => b.classList.toggle('on', +b.dataset.cpf === Math.round(frac * 100)));
      w.querySelector('.slide .lbl') && (w.querySelector('.slide .lbl').textContent = frac < 1 ? `Slide to close ${Math.round(frac * 100)}%` : 'Slide to close');
      w.querySelector('#cp').innerHTML = `<div class="kv"><span>Close price (market)</span><b class="num">$${fmtP(px)}</b></div><div class="kv"><span>Size closed</span><b class="num">${fmtQ(p.qty * frac)} ${esc(a)}</b></div><div class="kv"><span>Profit / loss</span><b class="num ${cls(u)}">${fmtSigned(u)}</b></div><div class="kv"><span>Closing fee</span><b class="num">${fmtUSD(fee)}</b></div><div class="kv"><span>You get back</span><b class="num">${fmtUSD(Math.max(0, p.margin * frac + u - fee))}</b></div>${frac < 1 ? `<div class="kv"><span>Stays open</span><b class="num">${fmtUSD(p.margin * (1 - frac))} margin</b></div>` : ''}`; };
    paint(); L.live = paint;
    w.addEventListener('click', e => { const b = e.target.closest('[data-cpf]'); if (!b) return; frac = +b.dataset.cpf / 100; haptic(); paint(); });
    makeSlide(w.querySelector('.slide'), reset => {
      const px = priceOf(p.sym); if (!px || !S.positions.includes(p)){ reset(); return; }
      const u = posUpnl(p) * frac, m = p.margin * frac, f = frac;
      const r = closePosition(p, px, 'close', frac); save(); syncStream(); recordEquity(true); closeLayer(L); dirty();
      openDone({title: f < 1 ? `Closed ${Math.round(f * 100)}% of ${a} ${p.side}` : `${a} ${p.side} closed`, pnl: r,
        rows: [['Close price', '$' + fmtP(px)], ['Leverage', p.lev + 'x'], ['Realized', fmtSigned(r), cls(r)], ...(f < 1 ? [['Still open', fmtUSD(p.margin) + ' margin']] : [])],
        share: {sym: p.sym, title: `${a} ${p.side === 'long' ? 'Long' : 'Short'} ${p.lev}x`, pct: m ? u / m * 100 : 0, pnl: r, l1: ['Entry', '$' + fmtP(p.entry)], l2: ['Closed at', '$' + fmtP(px)]}});
    });
  }});
}
function openCloseAll(){
  if (!S.positions.length) return;
  openSheet(`<header><h2>Close all positions</h2><button class="x-btn" data-close aria-label="Close">×</button></header><div class="mbody">
    <div class="pr-group" style="padding:8px 16px" id="ca"></div>${slideHTML('Slide to close all', 'sell')}</div>`, {onMount: (w, L) => {
    const paint = () => { const u = S.positions.reduce((s, p) => s + posUpnl(p), 0), fee = S.positions.reduce((s, p) => s + p.qty * (priceOf(p.sym) || 0) * FEE_PERP, 0);
      w.querySelector('#ca').innerHTML = S.positions.map(p => { const x = posUpnl(p); return `<div class="kv"><span>${esc(base(p.sym))} ${p.side} ${p.lev}x</span><b class="num ${cls(x)}">${fmtSigned(x)}</b></div>`; }).join('')
        + `<div class="kv" style="border-top:1px solid var(--line);margin-top:4px;padding-top:9px"><span>Closing fees</span><b class="num">${fmtUSD(fee)}</b></div><div class="kv"><span>Total profit / loss</span><b class="num ${cls(u)}">${fmtSigned(u)}</b></div>`; };
    paint(); L.live = paint;
    makeSlide(w.querySelector('.slide'), reset => {
      const ps = S.positions.filter(p => priceOf(p.sym)); if (!ps.length){ reset(); return; }
      const m = ps.reduce((s, p) => s + p.margin, 0); let r = 0;
      for (const p of ps) r += closePosition(p, priceOf(p.sym), 'close');
      save(); syncStream(); recordEquity(true); closeLayer(L); dirty();
      openDone({title: `${ps.length} position${ps.length > 1 ? 's' : ''} closed`, pnl: r, rows: [['Margin released', fmtUSD(m)], ['Realized', fmtSigned(r), cls(r)]],
        share: {sym: ps[0].sym, title: 'Closed all perps', pct: m ? r / m * 100 : 0, pnl: r, l1: ['Positions', String(ps.length)], l2: ['Margin', fmtUSD(m)]}});
    });
  }});
}

/* ---------- Success screen after a trade ---------- */
function openDone({title, sub = '', pnl = null, rows = [], share = null}){
  haptic([10, 40, 18]); beep();
  const big = pnl != null ? `<div class="dn-pnl num ${cls(pnl)}">${fmtSigned(pnl)}</div>` : '';
  openSheet(`<div class="done">
    <svg class="dn-check" viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="44"/><path d="M29 49l13 13 26-28"/></svg>
    <h2>${esc(title)}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}${big}
    ${rows.length ? `<div class="pr-group dn-rows">${rows.map(([k, v, c = '']) => `<div class="kv"><span>${esc(k)}</span><b class="num ${c}">${v}</b></div>`).join('')}</div>` : ''}
    <div class="dn-btns">${share ? `<button class="btn dark" data-dshare>${ICON.share || ''}Share</button>` : ''}<button class="btn gold" data-close>Done</button></div></div>`,
  {cls: 'done-sheet', onMount: w => { const b = w.querySelector('[data-dshare]'); if (b) b.onclick = () => shareCard(share); }});
}


/* ---------- Share card (image) ---------- */
function shareCard({sym, title, pct, pnl, l1, l2, big, bigCol}){
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), up = pct >= 0, col = up ? G : R, F = '-apple-system, BlinkMacSystemFont, system-ui, Helvetica, Arial, sans-serif';
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const rg = g.createRadialGradient(W * .8, 0, 0, W * .8, 0, W); rg.addColorStop(0, 'rgba(239,196,88,.28)'); rg.addColorStop(1, 'rgba(239,196,88,0)'); g.fillStyle = rg; g.fillRect(0, 0, W, H);
  // logo
  g.fillStyle = ACC; roundRect(g, 80, 80, 96, 96, 24); g.fill();
  g.strokeStyle = '#000'; g.lineWidth = 4.5; g.lineJoin = g.lineCap = 'round';
  g.save(); g.translate(80, 80); g.scale(1.5, 1.5); g.beginPath(); g.moveTo(30, 11); g.lineTo(30, 43); g.lineTo(14, 43); g.closePath(); g.stroke();
  g.beginPath(); g.moveTo(35, 16); g.bezierCurveTo(46, 23, 46, 36, 35, 43); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(11, 50); g.lineTo(53, 50); g.stroke(); g.restore();
  g.fillStyle = '#f5f5f7'; g.font = `700 54px ${F}`; g.fillText('caravel', 200, 146);
  g.fillStyle = '#8e8e93'; g.font = `500 44px ${F}`; g.fillText(title, 80, 400);
  if (big){ g.fillStyle = bigCol || ACC; let fs = 190; g.font = `600 ${fs}px ${F}`; while (g.measureText(big).width > W - 160 && fs > 80){ fs -= 10; g.font = `600 ${fs}px ${F}`; } g.fillText(big, 74, 600); }
  else { g.fillStyle = col; g.font = `300 210px ${F}`; g.fillText((up ? '+' : '') + nf(pct, 2) + '%', 70, 610); }
  if (pnl != null){ g.font = `600 64px ${F}`; g.fillText(fmtSigned(pnl), 80, 710); }
  // mini line
  g.strokeStyle = col; g.lineWidth = 6; g.beginPath();
  for (let i = 0; i <= 40; i++){ const x = 80 + i * (W - 160) / 40, y = 930 - (up ? i : 40 - i) * 3.2 - Math.sin(i * .9) * 22; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
  g.font = `500 38px ${F}`; g.fillStyle = '#8e8e93'; g.fillText(l1[0], 80, 1080); g.fillText(l2[0], W / 2, 1080);
  g.font = `600 52px ${F}`; g.fillStyle = '#f5f5f7'; g.fillText(l1[1], 80, 1145); g.fillText(l2[1], W / 2, 1145);
  g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(80, 1210, W - 160, 2);
  g.font = `600 40px ${F}`; g.fillStyle = '#f5f5f7'; g.fillText('@' + S.profile.handle, 80, 1275);
  g.font = `500 34px ${F}`; g.fillStyle = '#8e8e93'; g.textAlign = 'right'; g.fillText('Paper trading · ' + fmtDay(Date.now()), W - 80, 1275);
  c.toBlob(blob => {
    const url = URL.createObjectURL(blob), file = new File([blob], `caravel-${base(sym).toLowerCase()}.png`, {type: 'image/png'});
    openSheet(`<header><h2>Share</h2><button class="x-btn" data-close aria-label="Close">×</button></header><div class="mbody"><img class="share-prev" src="${url}" alt="Share card">
      <div style="display:flex;gap:10px"><a class="btn dark" style="flex:1;text-decoration:none" href="${url}" download="${file.name}">Save image</a>${navigator.canShare && navigator.canShare({files: [file]}) ? '<button class="btn gold" style="flex:1" data-sh>Share</button>' : ''}</div></div>`,
    {onMount: w => { const b = w.querySelector('[data-sh]'); if (b) b.onclick = () => navigator.share({files: [file], text: 'My trade on Caravel'}).catch(() => {}); }, onClose: () => setTimeout(() => URL.revokeObjectURL(url), 1000)});
  }, 'image/png');
}
function roundRect(g, x, y, w, h, r){ g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

/* ---------- Search: coins and perps in one list ---------- */
function openSearch(){
  let kind = 'all';
  openSheet(`<div class="pg-top" style="margin:0 -16px 6px"><button class="ib" data-close aria-label="Close">${ICON.back}</button><label class="srch" style="flex:1"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="sq" placeholder="Search coins and perps" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="search"></label></div>
    <div class="seg-chips" id="sk">${[['all', 'All'], ['coin', 'Coins'], ['perp', 'Perps']].map(([k, l]) => `<button data-sk="${k}" class="${k === kind ? 'on' : ''}">${l}</button>`).join('')}</div><div id="sr"></div>`, {full: true, onMount: w => {
    const inp = w.querySelector('#sq'), out = w.querySelector('#sr');
    const perpRow = s => rowCoin(s, {lev: levCap(base(s)), sub: esc(base(s)) + ' · Perp', tap: 'perp'});
    const rows = (s, perp) => perp ? perpRow(s) : rowCoin(s);
    const paint = () => {
      const q = inp.value.trim().toUpperCase(), all = ALL || accountSymbols(), wantC = kind !== 'perp', wantP = kind !== 'coin';
      const perps = PERPS.map(x => x + 'USDT');
      if (!q){
        const rec = S.recent.filter(r => r.p ? wantP : wantC).slice(0, 6);
        const pool = kind === 'perp' ? perps : all;
        const top = pool.filter(s => tickers[s]).sort((a, b) => kind === 'perp' ? tickers[b].qv - tickers[a].qv : 0).slice(0, 12), gain = [...pool].filter(s => tickers[s]?.qv > 5e6).sort((a, b) => tickers[b].chg - tickers[a].chg).slice(0, 5);
        out.innerHTML = (rec.length ? `<h2 class="h2 sr-h" style="margin-top:10px">Recent <button data-sclear>Clear</button></h2>${rec.map(r => rows(r.s, r.p)).join('')}` : '')
          + `<h2 class="h2" style="margin-top:10px">${kind === 'perp' ? 'Most traded perps' : 'Trending'}</h2>${top.length ? top.map((s, i) => kind === 'perp' ? perpRow(s) : rowCoin(s, {rank: i < 3 ? i + 1 : 0, sub: 'Vol $' + fmtBig(tickers[s].qv)})).join('') : skeletonRows()}
          ${gain.length ? `<h2 class="h2">Top gainers</h2>${gain.map(s => rows(s, kind === 'perp')).join('')}` : ''}`;
        return;
      }
      const hit = s => base(s).includes(q) || nameOf(base(s)).toUpperCase().includes(q);
      const rank = (a, b) => (base(b) === q) - (base(a) === q) || base(b).startsWith(q) - base(a).startsWith(q) || (tickers[b]?.qv || 0) - (tickers[a]?.qv || 0);
      const syms = [...new Set([...(wantC ? all : []), ...(wantP ? perps : [])])].filter(hit).sort(rank).slice(0, 30);
      // a coin and its perp sit next to each other
      const html = syms.flatMap(s => [wantC && all.includes(s) ? rowCoin(s) : '', wantP && PERPS.includes(base(s)) ? perpRow(s) : '']).join('');
      out.innerHTML = html || `<div class="empty"><b>Nothing found</b>Try a ticker like BTC or a name like Solana.</div>`;
    };
    inp.addEventListener('input', paint);
    w.querySelector('#sk').addEventListener('click', e => { const b = e.target.closest('[data-sk]'); if (!b) return; kind = b.dataset.sk; w.querySelectorAll('[data-sk]').forEach(x => x.classList.toggle('on', x === b)); haptic(); paint(); });
    out.addEventListener('click', e => {
      if (e.target.closest('[data-sclear]')){ S.recent = []; save(); paint(); return; }
      const c = e.target.closest('[data-coin],[data-perp]'); if (!c) return;
      const perp = 'perp' in c.dataset, s = perp ? c.dataset.perp : c.dataset.coin;
      S.recent = [{s, p: perp}, ...S.recent.filter(r => !(r.s === s && r.p === perp))].slice(0, 12); save();
      closeLayer(); setTimeout(() => (perp ? openPerp : openToken)(s), 60);
    });
    paint(); loadAll().then(paint); Promise.resolve(loadTickers(PERPS.map(x => x + 'USDT'))).catch(() => {});
    setTimeout(() => inp.focus(), 350);
  }});
}

/* ---------- First run ---------- */
const slug = x => (x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '').slice(0, 14);
const MARK = '<svg class="mark" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16" fill="#efc458"/><g fill="none" stroke="#000" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"><path d="M30 11V43H14z"/><path d="M35 16c11 7 11 20 0 27z"/><path d="M11 50h42"/></g></svg>';
function openOnboarding(){
  let step = 0; const d = {name: '', handle: ''};
  openSheet(`<div class="ob" id="ob"></div>`, {lock: true, onMount: (w, L) => {
    const el = w.querySelector('#ob');
    const dots = () => `<div class="dots">${[0, 1, 2].map(i => `<i class="${i === step ? 'on' : ''}"></i>`).join('')}</div>`;
    const paint = () => {
      if (step === 0) el.innerHTML = `${dots()}${MARK}<h2>Learn to trade crypto without risking a cent</h2><p>You get <b style="color:var(--text)">$10,000 of paper money</b> to practise with.</p>
        <div class="ob-li"><b>Real prices</b><span>Live from Binance, second by second</span></div><div class="ob-li"><b>Zero risk</b><span>No deposits, no real money, ever</span></div><div class="ob-li"><b>Compete with friends</b><span>A league where steady beats lucky</span></div>
        <button class="btn gold wide" data-ob="next">Get started</button>`;
      else if (step === 1) el.innerHTML = `${dots()}<h2>What should we call you?</h2><p>Friends see this in your league. You can change it later.</p>
        <label class="f"><span>Name</span><input id="ob-name" maxlength="30" placeholder="Your name" autocomplete="given-name" value="${esc(d.name)}"></label>
        <label class="f"><span>Username</span><input id="ob-handle" maxlength="20" placeholder="username" autocapitalize="off" autocomplete="off" spellcheck="false" value="${esc(d.handle)}"></label>
        <button class="btn gold wide" data-ob="next">Continue</button><button class="btn dark wide" data-ob="skip">Skip for now</button>`;
      else el.innerHTML = `${dots()}<h2>How much have you traded before?</h2><p>We’ll set Caravel up to match. You can change this in Settings.</p><div>${levelOpts()}</div>`;
      const n = el.querySelector('#ob-name'), h = el.querySelector('#ob-handle');
      if (n){ setTimeout(() => n.focus(), 300); n.oninput = () => { d.name = n.value; if (!h.dataset.touched){ d.handle = slug(n.value); h.value = d.handle; } }; h.oninput = () => { h.dataset.touched = 1; d.handle = h.value; }; }
    };
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-ob]');
      if (b){
        if (b.dataset.ob === 'skip'){ d.name = ''; d.handle = ''; step = 2; return paint(); }
        if (step === 1 && !d.name.trim()) return toast('Type a name, or tap Skip for now.', 'warn');
        step++; return paint();
      }
      const lv = e.target.closest('[data-lv]'); if (!lv) return;
      const pr = S.profile;
      if (d.name.trim()) pr.name = d.name.trim().slice(0, 30);
      const hd = (d.handle || '').replace(/[^\w.]/g, '').slice(0, 20);
      if (hd) pr.handle = hd; else if (pr.handle === 'caravel') pr.handle = (slug(pr.name) || 'trader') + Math.floor(100 + Math.random() * 900);
      S.level = lv.dataset.lv; S.onboarded = true; save();
      L.lock = false; closeLayer(L);
      toast(S.level === 'new' ? 'You have <b>$10,000</b> of paper money. Try a small Bitcoin buy.' : 'All set. Your <b>$10,000</b> is ready.', 'ok');
    });
    paint();
  }});
}

/* ---------- Start ---------- */
(function start(){
  paintDock(); renderDrawer();
  const sp = document.getElementById('splash'); if (sp) setTimeout(() => sp.remove(), 2000);
  setTab('home', true);
  requestAnimationFrame(moveBlob);
  document.fonts && document.fonts.ready.then(moveBlob);
  syncStream();
  loadTickers(accountSymbols());
  loadFutures();
  setTimeout(runRecurring, 4000);
  setTimeout(loadCgIcons, 2500);
  setInterval(() => { if (TAB === 'perps' || LAYERS.length) loadAll(); }, 60000);
  if (S.onboarded == null){ S.onboarded = !(freshAccount() && S.profile.handle === 'caravel'); save(); }
  if (!S.onboarded && !/access_token|type=magiclink/.test(location.hash) && !/[?&][ui]=/.test(location.search)) setTimeout(openOnboarding, document.getElementById('splash') ? 1700 : 450);
})();
