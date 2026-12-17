/* Caravel cloud: sign-in by email and sync of the saved app state across devices.
 *
 * How it works
 * - The app keeps everything in localStorage key "nova.v1" (the object S). This file never
 *   touches S directly: it watches writes to that key and mirrors them to one row per user
 *   in the Supabase table public.user_state. localStorage stays the offline cache.
 * - Conflicts: optimistic, by the row's updated_at. Before pushing we check that nobody else
 *   wrote since our last sync. Equity-history ticks alone (saved every 5 s) don't count as a
 *   real change, so an idle open tab never overwrites trades made on another device.
 * - Security: only the publishable key is here (it is public by design). Row-level security in
 *   the database lets each signed-in user read and write only their own row.
 */
(() => {
  const SUPABASE_URL = 'https://cipvxrcjxraxdvtgrmcy.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_soBhS6ZQjFS2IhMmJSqlxw_WtOe3rFX';
  const KEY = 'nova.v1', META = 'caravel.sync', APPLYING = 'caravel.applying';
  const PUSH_DELAY = 8000, IDLE_PUSH = 5 * 60000;

  if (!window.supabase || !window.localStorage) return;
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce'}
  });

  const nativeSet = Storage.prototype.setItem;
  const rawGet = () => localStorage.getItem(KEY) || '{}';
  const rawSet = v => nativeSet.call(localStorage, KEY, v);
  const meta = () => { try { return JSON.parse(localStorage.getItem(META) || '{}'); } catch { return {}; } };
  const setMeta = m => nativeSet.call(localStorage, META, JSON.stringify(m));
  const T = s => (typeof toast === 'function' ? toast(s.msg, s.type || '') : null);
  const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

  // Fingerprint of the state without the equity-history ticks: tells real changes from noise.
  function fingerprint(raw){
    try { const o = JSON.parse(raw); delete o.eqHist; delete o.pnlRange; const s = JSON.stringify(o);
      let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return String(h);
    } catch { return ''; }
  }

  // A device that never traded (fresh install) has nothing worth keeping over the cloud copy.
  function isBlank(raw){
    try { const o = JSON.parse(raw);
      return !(o.history || []).length && !(o.positions || []).length && !(o.orders || []).length && !Object.keys(o.holdings || {}).length;
    } catch { return true; }
  }

  let user = null, timer = null, busy = false, lastPush = 0;

  // Watch the app's saves. While a cloud copy is being applied, block the app's own writes so a
  // final save from the old page can't overwrite it before the reload.
  Storage.prototype.setItem = function(k, v){
    if (this === localStorage && k === KEY){
      if (sessionStorage.getItem(APPLYING)) return;
      nativeSet.call(this, k, v);
      if (user) schedule();
      return;
    }
    return nativeSet.call(this, k, v);
  };

  function isDirty(){ const m = meta(); return m.uid === user?.id && fingerprint(rawGet()) !== m.fp; }

  function schedule(){
    if (timer) return;
    const wait = isDirty() ? PUSH_DELAY : Math.max(PUSH_DELAY, IDLE_PUSH - (Date.now() - lastPush));
    timer = setTimeout(() => { timer = null; sync('push'); }, wait);
  }

  async function remoteRow(full){
    const {data, error} = await sb.from('user_state').select(full ? 'state, updated_at' : 'updated_at').eq('user_id', user.id).maybeSingle();
    if (error) throw error;
    return data;
  }

  async function push(){
    const raw = rawGet();
    if (raw === '{}') return;  // nothing saved on this device yet: never upload an empty account
    const {data, error} = await sb.from('user_state').upsert({user_id: user.id, state: JSON.parse(raw)}).select('updated_at').single();
    if (error) throw error;
    setMeta({uid: user.id, at: data.updated_at, fp: fingerprint(raw)});
    lastPush = Date.now(); paint();
  }

  function apply(row){
    const raw = JSON.stringify(row.state || {});
    sessionStorage.setItem(APPLYING, '1');
    rawSet(raw);
    setMeta({uid: user.id, at: row.updated_at, fp: fingerprint(raw)});
    location.reload();
  }

  // mode: 'start' (page load / sign-in), 'focus' (came back to the tab), 'push' (after local saves)
  async function sync(mode){
    if (!user || busy || !navigator.onLine) return;
    busy = true;
    try {
      const m = meta(), firstTime = m.uid !== user.id;
      const head = await remoteRow(false);
      if (!head){ await push(); if (firstTime) T({msg: 'Your account is now saved to the cloud.', type: 'ok'}); return; }
      const remoteNewer = firstTime || new Date(head.updated_at) > new Date(m.at || 0);
      if (!remoteNewer){ if (mode === 'push' || isDirty()) await push(); return; }
      // Someone (another device) wrote since our last sync.
      if (firstTime){ const row = await remoteRow(true); isBlank(rawGet()) ? apply(row) : choose(row); return; }
      if (!isDirty()){ apply(await remoteRow(true)); return; }
      choose(await remoteRow(true));
    } catch (err){
      console.warn('[cloud]', err);
    } finally { busy = false; }
  }

  // Both this device and the cloud have changes: let the person pick.
  function choose(row){
    if (typeof openModal !== 'function'){ apply(row); return; }
    const when = new Date(row.updated_at).toLocaleString();
    openModal(`<header><h2>Which data should we keep?</h2></header><div class="mbody" style="display:grid;gap:12px;padding:18px">
      <p class="muted">Your cloud account and this device have different data. The cloud copy was last saved ${e(when)}.</p>
      <button class="pr-row" data-cl="cloud"><b>Use the cloud copy</b><small class="muted">&nbsp;recommended if you traded on another device</small></button>
      <button class="pr-row" data-cl="local"><b>Keep this device's data</b><small class="muted">&nbsp;replaces the cloud copy</small></button></div>`, bg => {
      bg.addEventListener('click', async ev => {
        const b = ev.target.closest('[data-cl]'); if (!b) return;
        if (b.dataset.cl === 'cloud') apply(row);
        else { closeModal(); try { await push(); T({msg: 'Cloud copy replaced with this device.', type: 'ok'}); } catch (err){ console.warn(err); } }
      });
    });
  }

  /* ---------- Account sheet ---------- */
  let sent = '';
  function sheetHTML(){
    if (user) return `
      <div class="pr-group"><div class="pr-row"><span class="pr-l">Signed in as <b>${e(user.email)}</b><br><small class="muted" id="cl-st"></small></span></div></div>
      <div class="pr-group">
        <button class="pr-row" data-cl-act="sync"><span class="pr-l">Sync now</span></button>
        <button class="pr-row" data-cl-act="export"><span class="pr-l">Download my data (JSON)</span></button>
        <button class="pr-row" data-cl-act="out"><span class="pr-l">Sign out</span></button></div>
      <div class="pr-group"><button class="pr-row" data-cl-act="delete"><span class="pr-l down">Delete my cloud account</span></button></div>
      <p class="pr-foot">Data stored in the EU (Frankfurt). <a href="/privacy.html" target="_blank" rel="noopener">Privacy</a></p>`;
    if (sent) return `
      <p class="muted" style="padding:0 4px">We sent an email to <b>${e(sent)}</b>. Tap the link in it, or type the 6-digit code here.</p>
      <div class="pr-group" style="padding:14px"><input id="cl-code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="123456" style="width:100%;font-size:20px;letter-spacing:4px;background:transparent;border:0;color:inherit;outline:0"></div>
      <div class="pr-group"><button class="pr-row" data-cl-act="verify"><span class="pr-l"><b>Sign in</b></span></button>
      <button class="pr-row" data-cl-act="back"><span class="pr-l muted">Use another email</span></button></div>`;
    return `
      <p class="muted" style="padding:0 4px">Sign in to save your account to the cloud and use it on your Mac and iPhone. No password: we email you a sign-in link and code.</p>
      <div class="pr-group" style="padding:14px"><input id="cl-email" type="email" autocomplete="email" placeholder="you@example.com" style="width:100%;font-size:17px;background:transparent;border:0;color:inherit;outline:0"></div>
      <div class="pr-group"><button class="pr-row" data-cl-act="send"><span class="pr-l"><b>Email me a sign-in code</b></span></button></div>
      <p class="pr-foot">We only store your email and your Caravel data, in the EU. <a href="/privacy.html" target="_blank" rel="noopener">Privacy</a></p>`;
  }
  function paint(){
    const st = document.getElementById('cl-st'); if (!st) return;
    const m = meta(); st.textContent = m.at ? 'Last synced ' + new Date(m.at).toLocaleString() : 'Not synced yet';
  }
  function render(){ const b = document.getElementById('cl-body'); if (b){ b.innerHTML = sheetHTML(); paint(); } }

  function open(){
    if (typeof openModal !== 'function') return;
    openModal(`<header><h2>Account &amp; sync</h2><button class="x-btn" data-close aria-label="Close">×</button></header><div class="mbody pr-modal"><div class="pr" id="cl-body"></div></div>`, bg => {
      render();
      bg.addEventListener('click', onClick);
      bg.addEventListener('keydown', ev => { if (ev.key === 'Enter'){ const a = document.querySelector('[data-cl-act="send"],[data-cl-act="verify"]'); a && a.click(); } });
    });
  }

  async function onClick(ev){
    const a = ev.target.closest('[data-cl-act]'); if (!a) return;
    const k = a.dataset.clAct;
    try {
      if (k === 'send'){
        const email = (document.getElementById('cl-email').value || '').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return T({msg: 'Type a valid email.', type: 'warn'});
        a.disabled = true;
        const {error} = await sb.auth.signInWithOtp({email, options: {emailRedirectTo: location.origin + location.pathname}});
        a.disabled = false;
        if (error) return T({msg: e(error.message), type: 'err'});
        sent = email; render();
      } else if (k === 'verify'){
        const token = (document.getElementById('cl-code').value || '').replace(/\D/g, '');
        const {error} = await sb.auth.verifyOtp({email: sent, token, type: 'email'});
        if (error) return T({msg: 'That code didn’t work. Check the latest email.', type: 'err'});
        sent = '';
      } else if (k === 'back'){ sent = ''; render(); }
      else if (k === 'sync'){ await sync('push'); paint(); T({msg: 'Synced.', type: 'ok'}); }
      else if (k === 'export'){
        const blob = new Blob([JSON.stringify({exported: new Date().toISOString(), email: user?.email || null, state: JSON.parse(rawGet())}, null, 2)], {type: 'application/json'});
        const url = URL.createObjectURL(blob), l = document.createElement('a');
        l.href = url; l.download = 'caravel-data.json'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else if (k === 'out'){
        await sb.auth.signOut(); T({msg: 'Signed out. Your data stays on this device.', type: 'ok'});
      } else if (k === 'delete'){
        if (!confirm('Delete your cloud account and all data saved in the cloud? This cannot be undone. The copy on this device stays.')) return;
        const {error} = await sb.rpc('delete_my_account');
        if (error) return T({msg: e(error.message), type: 'err'});
        await sb.auth.signOut(); setMeta({});
        T({msg: 'Cloud account deleted.', type: 'ok'});
      }
    } catch (err){ console.warn('[cloud]', err); T({msg: 'Something went wrong. Try again.', type: 'err'}); }
  }

  /* ---------- Start ---------- */
  sessionStorage.removeItem(APPLYING);
  sb.auth.onAuthStateChange((event, session) => {
    const was = user?.id; user = session?.user || null;
    render();
    if (user && user.id !== was) setTimeout(() => sync('start'), 0);
  });
  document.addEventListener('visibilitychange', () => {
    if (!user) return;
    if (document.visibilityState === 'visible') sync('focus');
    else if (isDirty()){ clearTimeout(timer); timer = null; sync('push'); }
  });
  window.addEventListener('online', () => user && sync('focus'));

  window.CaravelCloud = {open, signedIn: () => !!user};
})();
