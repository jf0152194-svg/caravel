/* Caravel social: public profiles, follows and shareable trade ideas.
 *
 * - Tables (supabase/02_social.sql): profiles (public page at ?u=handle), follows (the League ranks you
 *   against the people you follow) and ideas (chart snapshot + side + levels + note, link ?i=id).
 * - Everyone can read; only the signed-in owner can write (row-level security).
 * - Uses the Supabase client from cloud.js and the UI helpers from app.js (openPage, openSheet, toast, esc…).
 * - If the tables are not there yet, every social part stays hidden and the app works as before.
 */
(() => {
  const C = () => window.CaravelCloud;
  const sb = () => C() && C().sb;
  const me = () => (C() && C().user && C().user()) || null;
  const BASE = location.origin + location.pathname.replace(/[^/]*$/, '');
  let missing = false, myRow = null, follow = new Set(), feedKind = 'following', pubTimer = 0;
  window.SOCIAL_ROWS = [];

  const isMissing = e => /relation .* does not exist|schema cache|Could not find the table|PGRST205|42P01/i.test((e && (e.message || e.code)) || '');
  async function run(make){
    if (!sb()) throw new Error('offline');
    const r = await make(sb());
    if (r.error){ if (isMissing(r.error)) missing = true; throw r.error; }
    return r.data;
  }
  const okAvatar = a => typeof a === 'string' && a.length < 80000 && /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/.test(a) ? a : null;
  const num = x => (isFinite(+x) ? +x : null);
  const ago = ts => { const m = Math.max(0, Math.round((Date.now() - Date.parse(ts)) / 60000));
    return m < 1 ? 'now' : m < 60 ? m + 'm' : m < 1440 ? Math.round(m / 60) + 'h' : m < 43200 ? Math.round(m / 1440) + 'd' : fmtDay(Date.parse(ts)); };
  const av = (p, cls = '') => { const a = okAvatar(p && p.avatar), ini = esc(((p && (p.name || p.handle)) || '?').trim()[0]?.toUpperCase() || '?');
    return `<span class="so-av ${cls}">${a ? `<img src="${a}" alt="">` : `<span>${ini}</span>`}</span>`; };
  const handleOk = h => /^[a-z0-9_.]{2,20}$/.test(h || '');
  async function shareLink(url, text){
    try { if (navigator.share){ await navigator.share({url, text}); return; } } catch (e){ if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); toast('Link copied.', 'ok'); } catch { toast(url); }
  }

  /* ---------- My public profile ---------- */
  function myStatsPublic(){
    const s = myStats(), t = tradeStats();
    return {r: s.r, d: s.d, n: s.n, win: t.win == null ? null : +t.win.toFixed(1), joined: S.profile.joined || null};
  }
  async function publish(quiet = true){
    const u = me(); if (!u || !S.pub || missing) return false;
    const h = (S.profile.handle || '').toLowerCase();
    if (!handleOk(h)){ if (!quiet) toast('Your @handle needs 2 to 20 letters, numbers, dots or underscores. Change it in Edit profile.', 'warn'); return false; }
    try {
      myRow = await run(c => c.from('profiles').upsert({user_id: u.id, handle: h, name: (S.profile.name || '').slice(0, 40), bio: (S.profile.bio || '').slice(0, 200), avatar: okAvatar(S.profile.avatar), stats: myStatsPublic()}).select().single());
      return true;
    } catch (e){
      if (e && e.code === '23505'){ S.pub = false; save(); toast(`@${esc(h)} is already taken. Pick another handle in Edit profile, then make your profile public again.`, 'warn'); }
      else if (!quiet && !missing) toast('Could not publish your profile. Try again in a moment.', 'err');
      return false;
    }
  }
  async function unpublish(){
    const u = me(); if (!u) return;
    try { await run(c => c.from('profiles').delete().eq('user_id', u.id)); myRow = null; } catch { toast('Could not make your profile private. Try again.', 'err'); }
  }

  /* ---------- Who I follow, and their scores for the League ---------- */
  async function refresh(){
    const u = me();
    if (!u){ follow = new Set(); window.SOCIAL_ROWS = []; repaint(); return; }
    try {
      const mine = await run(c => c.from('profiles').select('*').eq('user_id', u.id).maybeSingle());
      myRow = mine; if (mine && !S.pub){ S.pub = true; save(); }
      if (S.pub) publish();
      const f = await run(c => c.from('follows').select('followee').eq('follower', u.id));
      follow = new Set(f.map(x => x.followee));
      const ps = follow.size ? await run(c => c.from('profiles').select('user_id,handle,name,avatar,stats').in('user_id', [...follow])) : [];
      window.SOCIAL_ROWS = ps.map(p => ({h: p.handle, r: num(p.stats && p.stats.r) || 0, d: Math.max(0, num(p.stats && p.stats.d) || 0), n: num(p.stats && p.stats.n) || 0, social: true, uid: p.user_id, av: okAvatar(p.avatar)}));
    } catch {}
    repaint();
  }
  function repaint(){ ver++; try { if (!LAYERS.length && (TAB === 'league' || TAB === 'profile')) renderTab(true); } catch {} }
  async function setFollow(uid, on){
    const u = me(); if (!u){ C() && C().open(); return false; }
    try {
      if (on) await run(c => c.from('follows').insert({follower: u.id, followee: uid}));
      else await run(c => c.from('follows').delete().eq('follower', u.id).eq('followee', uid));
      on ? follow.add(uid) : follow.delete(uid); haptic(); refresh(); return true;
    } catch (e){ if (!(e && e.code === '23505')) toast('Could not update. Try again.', 'err'); return false; }
  }

  /* ---------- Idea chart: a small SVG from the saved closes, with entry / target / stop ---------- */
  function ideaSVG(i, h = 120){
    const pts = (Array.isArray(i.points) ? i.points : []).map(p => [num(p[0]), num(p[1])]).filter(p => p[0] != null && p[1] != null);
    if (pts.length < 2) return `<div class="so-nochart" style="height:${h}px"></div>`;
    const W = 320, lv = [['entry', i.entry, 'var(--text)'], ['tp', i.tp, 'var(--g)'], ['sl', i.sl, 'var(--r)']].filter(l => num(l[1]) != null);
    const ys = [...pts.map(p => p[1]), ...lv.map(l => +l[1])], lo = Math.min(...ys), hi = Math.max(...ys), pad = (hi - lo) * .08 || 1;
    const t0 = pts[0][0], t1 = pts[pts.length - 1][0] || t0 + 1, X = t => (t - t0) / (t1 - t0 || 1) * (W - 46), Y = v => h - 6 - (v - lo + pad) / (hi - lo + 2 * pad) * (h - 12);
    const d = pts.map((p, k) => (k ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('');
    const up = pts[pts.length - 1][1] >= pts[0][1], col = i.side === 'short' ? 'var(--r)' : i.side === 'long' ? 'var(--g)' : up ? 'var(--g)' : 'var(--r)';
    return `<svg class="so-chart" viewBox="0 0 ${W} ${h}" preserveAspectRatio="none" style="height:${h}px">
      <path d="${d}L${X(t1).toFixed(1)} ${h}L0 ${h}Z" fill="${col}" opacity=".1"/><path d="${d}" fill="none" stroke="${col}" stroke-width="2" vector-effect="non-scaling-stroke"/>
      ${lv.map(([k, v, c]) => `<line x1="0" x2="${W - 46}" y1="${Y(+v)}" y2="${Y(+v)}" stroke="${c}" stroke-dasharray="4 4" stroke-width="1" vector-effect="non-scaling-stroke"/><text x="${W - 2}" y="${Y(+v) + 3}" text-anchor="end" fill="${c}">${k === 'entry' ? 'Entry' : k.toUpperCase()}</text>`).join('')}</svg>`;
  }
  const sideTag = s => s === 'long' ? '<span class="so-side long">Long</span>' : s === 'short' ? '<span class="so-side short">Short</span>' : '<span class="so-side">Idea</span>';
  function ideaCard(i, p){
    return `<button class="so-idea" data-idea="${esc(i.id)}">
      <div class="so-ih">${av(p)}<span class="so-who"><b>${esc((p && p.name) || '@' + ((p && p.handle) || '?'))}</b><small>@${esc((p && p.handle) || '?')} · ${ago(i.created_at)}</small></span>${sideTag(i.side)}</div>
      <div class="so-sym"><b>${esc(i.sym)}</b>${i.perp ? ' <span class="lev">Perp</span>' : ''} <small>${esc(i.range)}</small></div>
      ${ideaSVG(i)}${i.note ? `<p class="so-note">${esc(i.note)}</p>` : ''}</button>`;
  }
  async function ideasWithAuthors(query){
    const ideas = await run(query);
    const ids = [...new Set(ideas.map(i => i.user_id))];
    const ps = ids.length ? await run(c => c.from('profiles').select('user_id,handle,name,avatar').in('user_id', ids)) : [];
    const by = Object.fromEntries(ps.map(p => [p.user_id, p]));
    return ideas.map(i => [i, by[i.user_id]]);
  }

  /* ---------- Share an idea from a coin's chart ---------- */
  function shareIdea(sym, perp, chart){
    if (missing) return toast('Ideas are not switched on yet.', 'warn');
    if (!me()){ toast('Sign in to share ideas.', 'warn'); C() && C().open(); return; }
    if (!S.pub){ toast('Make your profile public first (Profile → Public profile).', 'warn'); return; }
    const px = priceOf(sym) || (chart.data.length ? chart.data[chart.data.length - 1].c : null);
    let side = 'long';
    openSheet(`<header><h2>Share an idea</h2><button class="x-btn" data-close aria-label="Close">×</button></header>
      <div class="so-form">
        <div class="seg-chips" id="si-side">${[['long', 'Long'], ['short', 'Short'], ['none', 'Just a note']].map(([k, l]) => `<button data-sd="${k}" class="${k === side ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="so-preview">${ideaSVG({points: chart.data.slice(-240).map(c => [c.time, c.c]), side, entry: px}, 110)}</div>
        <div class="so-lv"><label class="f"><span>Entry</span><input id="si-e" inputmode="decimal" value="${px ? fmtP(px).replace(/,/g, '') : ''}"></label>
          <label class="f"><span>Target</span><input id="si-tp" inputmode="decimal" placeholder="Optional"></label>
          <label class="f"><span>Stop</span><input id="si-sl" inputmode="decimal" placeholder="Optional"></label></div>
        <label class="f"><span>Why?</span><textarea id="si-n" rows="3" maxlength="600" placeholder="What do you see on this chart?"></textarea></label>
        <button class="btn gold" id="si-go" style="width:100%;margin-top:12px">Publish and copy link</button>
        <p class="muted" style="font-size:12px;text-align:center;margin-top:8px">Anyone with the link can see it, and it shows on your public profile. Paper trading, not advice.</p></div>`, {onMount: w => {
      const pv = () => { const n = id => num(w.querySelector(id).value.replace(/[^\d.]/g, '')) || null;
        w.querySelector('.so-preview').innerHTML = ideaSVG({points: chart.data.slice(-240).map(c => [c.time, c.c]), side, entry: n('#si-e'), tp: n('#si-tp'), sl: n('#si-sl')}, 110); };
      w.querySelector('#si-side').addEventListener('click', e => { const b = e.target.closest('[data-sd]'); if (!b) return; side = b.dataset.sd; w.querySelectorAll('[data-sd]').forEach(x => x.classList.toggle('on', x === b)); pv(); });
      w.querySelectorAll('.so-lv input').forEach(x => x.addEventListener('input', pv));
      w.querySelector('#si-go').addEventListener('click', async e => {
        const b = e.currentTarget; if (b.disabled) return; b.disabled = true; b.textContent = 'Publishing…';
        const n = id => num(w.querySelector(id).value.replace(/[^\d.]/g, '')) || null;
        try {
          await publish();
          const row = await run(c => c.from('ideas').insert({user_id: me().id, sym: base(sym), perp: !!perp, side, range: S.range || '1D', entry: n('#si-e'), tp: n('#si-tp'), sl: n('#si-sl'),
            note: w.querySelector('#si-n').value.trim().slice(0, 600), points: chart.data.slice(-240).map(c => [c.time, +c.c.toPrecision(7)])}).select('id').single());
          closeLayer(); haptic(); toast('Idea published.', 'ok');
          shareLink(BASE + '?i=' + row.id, `My ${base(sym)} idea on Caravel`);
        } catch { b.disabled = false; b.textContent = 'Publish and copy link'; toast('Could not publish. Try again.', 'err'); }
      });
    }});
  }

  /* ---------- Public pages ---------- */
  async function openIdea(id){
    const L = openPage(`<div class="pg-top"><button class="ib" data-back aria-label="Back">${ICON.back}</button><span class="pg-title"><b>Idea</b></span><button class="ib" data-sh aria-label="Share">${ICON.share || '↗'}</button></div><div id="so-i">${skeletonRows()}</div>`);
    const box = L.el.querySelector('#so-i');
    try {
      const [[i, p] = []] = await ideasWithAuthors(c => c.from('ideas').select('*').eq('id', id).limit(1));
      if (!i){ box.innerHTML = '<div class="empty"><b>Idea not found</b>It may have been deleted.</div>'; return; }
      const sym = i.sym + 'USDT', mine = me() && me().id === i.user_id;
      box.innerHTML = `<button class="so-ih so-author" data-u="${esc(p ? p.handle : '')}">${av(p, 'big')}<span class="so-who"><b>${esc((p && p.name) || '')}</b><small>@${esc(p ? p.handle : '?')} · ${ago(i.created_at)}</small></span>${sideTag(i.side)}</button>
        <div class="so-sym big"><b>${esc(i.sym)}</b>${i.perp ? ' <span class="lev">Perp</span>' : ''} <small>${esc(i.range)} chart</small></div>
        <div class="so-big">${ideaSVG(i, 220)}</div>
        <div class="so-levels">${[['Entry', i.entry], ['Target', i.tp], ['Stop', i.sl]].filter(x => num(x[1]) != null).map(([l, v]) => `<div><small>${l}</small><b class="num">$${fmtP(+v)}</b></div>`).join('')}</div>
        ${i.note ? `<p class="so-note big">${esc(i.note)}</p>` : ''}
        <button class="btn gold" data-open style="width:100%;margin-top:16px">Open ${esc(i.sym)} chart</button>
        ${mine ? '<button class="btn dark" data-del style="width:100%;margin-top:8px">Delete idea</button>' : ''}`;
      L.el.addEventListener('click', async e => {
        if (e.target.closest('[data-sh]')) shareLink(BASE + '?i=' + i.id, `${i.sym} idea on Caravel`);
        else if (e.target.closest('[data-open]')){ closeLayer(L); setTimeout(() => (i.perp && PERPS.includes(i.sym) ? openPerp : openToken)(sym), 60); }
        else if (e.target.closest('[data-u]')){ const h = e.target.closest('[data-u]').dataset.u; if (h) openProfile(h); }
        else if (e.target.closest('[data-del]')){ try { await run(c => c.from('ideas').delete().eq('id', i.id)); toast('Idea deleted.', 'ok'); closeLayer(L); } catch { toast('Could not delete.', 'err'); } }
      });
    } catch { box.innerHTML = `<div class="empty"><b>Could not load this idea</b>${missing ? 'Ideas are not switched on yet.' : 'Check your connection.'}</div>`; }
  }
  async function openProfile(handle){
    handle = String(handle || '').toLowerCase().replace(/^@/, '');
    const L = openPage(`<div class="pg-top"><button class="ib" data-back aria-label="Back">${ICON.back}</button><span class="pg-title"><b>@${esc(handle)}</b></span><button class="ib" data-sh aria-label="Share">${ICON.share || '↗'}</button></div><div id="so-p">${skeletonRows()}</div>`);
    const box = L.el.querySelector('#so-p');
    try {
      const p = await run(c => c.from('profiles').select('*').eq('handle', handle).maybeSingle());
      if (!p){ box.innerHTML = '<div class="empty"><b>No public profile</b>This trader has not made a profile public.</div>'; return; }
      const [ideas, fol] = await Promise.all([run(c => c.from('ideas').select('*').eq('user_id', p.user_id).order('created_at', {ascending: false}).limit(30)),
        sb().from('follows').select('follower', {count: 'exact', head: true}).eq('followee', p.user_id)]);
      const st = p.stats || {}, mine = me() && me().id === p.user_id;
      const paint = () => { box.innerHTML = `<div class="so-prof">${av(p, 'xl')}<b class="so-pn">${esc(p.name || '@' + p.handle)}</b><small class="muted">@${esc(p.handle)}${st.joined ? ' · joined ' + fmtDay(st.joined) : ''}</small>
          ${p.bio ? `<p class="so-bio">${esc(p.bio)}</p>` : ''}
          <div class="so-stats"><div><b class="num ${cls(num(st.r) || 0)}">${fmtPct(num(st.r) || 0)}</b><small>Return</small></div><div><b class="num">${st.win == null ? '—' : Math.round(st.win) + '%'}</b><small>Win rate</small></div><div><b class="num">${num(st.n) || 0}</b><small>Trades</small></div><div><b class="num">${fol.count ?? 0}</b><small>Followers</small></div></div>
          ${mine ? '' : `<button class="btn ${follow.has(p.user_id) ? 'dark' : 'gold'}" data-fol style="width:100%;margin-top:14px">${follow.has(p.user_id) ? 'Following' : 'Follow'}</button>`}</div>
        <h2 class="h2">Ideas</h2>${ideas.length ? ideas.map(i => ideaCard(i, p)).join('') : '<div class="empty"><b>No ideas yet</b></div>'}`; };
      paint();
      L.el.addEventListener('click', async e => {
        if (e.target.closest('[data-sh]')) shareLink(BASE + '?u=' + p.handle, `@${p.handle} on Caravel`);
        else if (e.target.closest('[data-fol]')){ const on = !follow.has(p.user_id); if (await setFollow(p.user_id, on)){ fol.count = (fol.count || 0) + (on ? 1 : -1); paint(); } }
        else if (e.target.closest('[data-idea]')) openIdea(e.target.closest('[data-idea]').dataset.idea);
      });
    } catch { box.innerHTML = `<div class="empty"><b>Could not load this profile</b>${missing ? 'Profiles are not switched on yet.' : 'Check your connection.'}</div>`; }
  }

  /* ---------- Sections added to the League and Profile tabs ---------- */
  // The League tab is re-rendered off-screen and merged into the page, so this section is a kept
  // placeholder (data-keep) that is filled only once it is the live one. A new key forces a fresh fill.
  let ver = 0;
  function league(v){
    if (missing || !sb()) return;
    const ph = document.createElement('div'); ph.className = 'so-sec'; ph.setAttribute('data-keep', ''); ph.dataset.k = `so-lg-${me() ? me().id : 'anon'}-${ver}`;
    v.appendChild(ph);
    requestAnimationFrame(() => { const live = document.querySelector(`#v-league [data-k="${ph.dataset.k}"]`); if (live && !live.dataset.filled){ live.dataset.filled = '1'; fillLeague(live); } });
  }
  function fillLeague(sec){
    if (!me()){
      sec.innerHTML = `<div class="invite"><b>Follow real traders</b><small>Sign in to follow people, rank yourself against them here and share your trade ideas by link.</small><button class="btn gold" data-sosign>Sign in</button></div>`;
    } else {
      sec.innerHTML = `<h2 class="h2">Find traders</h2><label class="srch"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="so-q" placeholder="Search by @handle" autocomplete="off" autocapitalize="none" spellcheck="false"></label><div id="so-res"></div>
        <h2 class="h2">Ideas</h2><div class="seg-chips" id="so-fk">${[['following', 'Following'], ['all', 'Everyone']].map(([k, l]) => `<button data-fk="${k}" class="${k === feedKind ? 'on' : ''}">${l}</button>`).join('')}</div><div id="so-feed">${skeletonRows()}</div>`;
    }
    if (!me()) return;
    const res = sec.querySelector('#so-res'), feed = sec.querySelector('#so-feed');
    const people = async q => {
      try {
        q = q.toLowerCase().replace(/[^a-z0-9_.]/g, '');
        const rows = await run(c => { let x = c.from('profiles').select('user_id,handle,name,avatar,stats').neq('user_id', me().id).limit(8); return q ? x.ilike('handle', `%${q}%`) : x.order('updated_at', {ascending: false}); });
        res.innerHTML = rows.map(p => `<div class="so-person" data-u="${esc(p.handle)}">${av(p)}<span class="so-who"><b>${esc(p.name || '@' + p.handle)}</b><small>@${esc(p.handle)} · <span class="${cls(num(p.stats && p.stats.r) || 0)}">${fmtPct(num(p.stats && p.stats.r) || 0)}</span></small></span><button class="so-fbtn${follow.has(p.user_id) ? ' on' : ''}" data-f="${esc(p.user_id)}">${follow.has(p.user_id) ? 'Following' : 'Follow'}</button></div>`).join('') || (q ? '<p class="muted" style="padding:8px 4px">Nobody with that handle yet.</p>' : '');
      } catch {}
    };
    const loadFeed = async () => {
      try {
        const ids = [...follow, me().id];
        const list = await ideasWithAuthors(c => { const x = c.from('ideas').select('*').order('created_at', {ascending: false}).limit(20); return feedKind === 'following' ? x.in('user_id', ids) : x; });
        feed.innerHTML = list.length ? list.map(([i, p]) => ideaCard(i, p)).join('') : `<div class="empty"><b>No ideas yet</b>${feedKind === 'following' ? 'Follow traders, or share one from any chart (⋯ → Share an idea).' : 'Be the first: open a chart, ⋯ → Share an idea.'}</div>`;
      } catch { feed.innerHTML = ''; }
    };
    let qt = 0; sec.querySelector('#so-q').addEventListener('input', e => { clearTimeout(qt); qt = setTimeout(() => people(e.target.value), 250); });
    sec.querySelector('#so-fk').addEventListener('click', e => { const b = e.target.closest('[data-fk]'); if (!b) return; feedKind = b.dataset.fk; sec.querySelectorAll('[data-fk]').forEach(x => x.classList.toggle('on', x === b)); feed.innerHTML = skeletonRows(); loadFeed(); });
    people(''); loadFeed();
  }
  function profile(v){
    if (missing || !sb()) return;
    const sec = document.createElement('div'); sec.className = 'so-sec so-pub';
    const on = !!(S.pub && me()), h = (S.profile.handle || '').toLowerCase();
    sec.innerHTML = `<div class="pr-group"><button class="pr-row" data-sopub><span class="pr-l">Public profile<small>${!me() ? 'Sign in to get a public page and share ideas' : on ? `Anyone can see your stats and ideas at /?u=${esc(h)}` : 'Off: only you see your profile'}</small></span><span class="toggle${on ? ' on' : ''}"><i></i></span></button>
      ${on ? '<button class="pr-row" data-solink><span class="pr-l">Share my profile link</span></button><button class="pr-row" data-someview><span class="pr-l">See my public page</span></button>' : ''}</div>`;
    v.appendChild(sec);
  }
  document.addEventListener('click', async e => {
    const t = e.target;
    if (t.closest('[data-sosign]')){ C() && C().open(); return; }
    const f = t.closest('[data-f]');
    if (f){ e.stopPropagation(); const on = !follow.has(f.dataset.f); if (await setFollow(f.dataset.f, on)){ f.classList.toggle('on', on); f.textContent = on ? 'Following' : 'Follow'; } return; }
    const u = t.closest('[data-u]'); if (u && u.closest('.so-sec,.lrow')){ openProfile(u.dataset.u); return; }
    const i = t.closest('[data-idea]'); if (i && i.closest('.so-sec')){ openIdea(i.dataset.idea); return; }
    if (t.closest('[data-solink]')) return shareLink(BASE + '?u=' + (S.profile.handle || '').toLowerCase(), `@${S.profile.handle} on Caravel`);
    if (t.closest('[data-someview]')) return openProfile(S.profile.handle);
    if (t.closest('[data-sopub]')){
      if (!me()){ C() && C().open(); return; }
      if (!S.pub){ S.pub = true; save(); if (await publish(false)){ toast('Your profile is public.', 'ok'); } else { S.pub = false; save(); } repaint(); return; }
      openSheet(`<header><h2>Make profile private?</h2><button class="x-btn" data-close aria-label="Close">×</button></header><p class="muted">Your public page, your shared ideas and your followers will be deleted. Your trades and stats on this device stay.</p>
        <button class="btn gold" data-sopriv style="width:100%;margin-top:14px">Make private</button>`, {onMount: w => w.querySelector('[data-sopriv]').addEventListener('click', async () => { S.pub = false; save(); await unpublish(); closeLayer(); toast('Your profile is private.', 'ok'); repaint(); })});
    }
  });

  /* ---------- Start: links ?u=handle and ?i=idea open their page ---------- */
  const qs = new URLSearchParams(location.search), qu = qs.get('u'), qi = qs.get('i');
  if (qu || qi){
    history.replaceState(null, '', location.pathname + location.hash);
    setTimeout(() => (qi ? openIdea(qi) : openProfile(qu)), document.getElementById('splash') ? 1600 : 300);
  }
  window.addEventListener('caravel-auth', () => refresh());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && me() && S.pub) publish(); });
  clearInterval(pubTimer); pubTimer = setInterval(() => { if (me() && S.pub) publish(); }, 10 * 60000);
  setTimeout(refresh, 1200);

  window.Social = {league, profile, shareIdea, openProfile, openIdea, refresh, get on(){ return !missing && !!sb(); }};
})();
