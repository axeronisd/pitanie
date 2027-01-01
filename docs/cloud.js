// Версия для своего сайта: вход, база и страницы документов через Supabase.
// Даёт страницам тот же набор, что claude.use внутри Claude, поэтому app.js один на обе версии.
{
  const $ = s => document.querySelector(s), esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const sb = supabase.createClient(SITE.url, SITE.key, { auth: { storageKey: 'pitanie-auth' } });
  const hash = new URLSearchParams(location.hash.slice(1)); let me = null, garden = null, open; const inside = new Promise(r => open = r);

  // ——— вход
  const tel = s => { s = s.trim().toLowerCase(); if (s.includes('@')) return s; let d = s.replace(/\D/g, ''); if (d.length === 10 && d[0] === '0') d = '996' + d.slice(1); else if (d.length === 9) d = '996' + d; return d.length >= 11 && d.length <= 15 ? d + '@tel.invalid' : ''; };
  const SAY = { code: 'Код не подошёл: он уже использован или прошло 7 дней. Попросите новый', login: 'Проверьте номер телефона или почту', password: 'Пароль слишком простой: нужно не меньше 8 знаков', exists: 'Этот номер уже занят. Войдите со своим паролем, а если он забыт, попросите ссылку для нового пароля', net: 'Нет связи. Проверьте интернет и повторите' };
  let join = hash.has('i');
  function gate(err) {
    $('#gate').hidden = false; document.body.dataset.gate = '1';
    $('#g-form').innerHTML = `<h1>Питание</h1><p class="mut">${join ? 'Первый вход по коду приглашения' : 'Учёт продуктов детского сада'}</p>
      ${join ? `<label class="f">Код приглашения<input id="g-c" autocomplete="off" autocapitalize="characters" required value="${esc(hash.get('i') || '')}"></label>` : ''}
      <label class="f">Телефон или почта<input id="g-l" name="username" autocomplete="username" inputmode="email" placeholder="0700 123 456" required></label>
      <label class="f">${join ? 'Придумайте пароль, от 8 знаков' : 'Пароль'}<input id="g-p" type="password" autocomplete="${join ? 'new-password' : 'current-password'}" required ${join ? 'minlength="8"' : ''}></label>
      <p class="red" id="g-e" role="alert">${esc(err || '')}</p><button class="main" id="g-ok">${join ? 'Создать вход' : 'Войти'}</button>
      <button type="button" class="txt" id="g-sw">${join ? 'У меня уже есть пароль' : 'У меня код приглашения'}</button>${join ? '' : '<p class="mut">Забыли пароль? Попросите новый код у того, кто давал доступ.</p>'}`;
  }
  $('#g-form').addEventListener('click', e => { if (e.target.id === 'g-sw') { join = !join; gate(); } });
  $('#g-form').addEventListener('submit', async e => {
    e.preventDefault(); const b = $('#g-ok'), email = tel($('#g-l').value), password = $('#g-p').value, fail = t => { $('#g-e').textContent = t; b.disabled = false; };
    if (!email) return fail(SAY.login); b.disabled = true; $('#g-e').textContent = '';
    try {
      if (join) {
        const r = await fetch(SITE.url + '/functions/v1/join', { method: 'POST', headers: { apikey: SITE.key, 'content-type': 'application/json' }, body: JSON.stringify({ code: $('#g-c').value, login: email, password }) });
        if (!r.ok) return fail(SAY[(await r.json().catch(() => ({}))).error] || 'Не получилось создать вход. Повторите через минуту');
        hash.delete('i'); join = false;
      }
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) return fail(error.status === 400 ? 'Телефон или пароль не подходят' : error.status === 429 ? 'Слишком много попыток. Подождите несколько минут' : SAY.net);
      await enter();
    } catch (x) { console.error(x); fail(SAY.net); }
  });
  async function enter() {
    const { data: { session } } = await sb.auth.getSession(); if (!session) return gate();
    const [{ data, error }, own] = await Promise.all([sb.from('members').select('garden, name, role, login').eq('uid', session.user.id).limit(1), sb.from('owners').select('login').eq('uid', session.user.id).maybeSingle()]);
    if (error || own.error) return gate(SAY.net); if (location.hash.startsWith('#i=')) history.replaceState(null, '', location.pathname);
    if (own.data) { me = own.data; $('#gate').hidden = true; delete document.body.dataset.gate; return who.desk(me.login); }
    if (!data.length) { await sb.auth.signOut({ scope: 'local' }); return gate('Для этого входа нет доступа ни к одному саду'); }
    me = { ...data[0], uid: session.user.id }; garden = me.garden; const w = $('#who'); w.value = me.name; w.readOnly = true;
    $('#gate').hidden = true; delete document.body.dataset.gate; open();
  }
  const out = async () => { await sb.auth.signOut({ scope: 'local' }); location.reload(); };
  const who = Access(sb, out);
  sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT' && me) location.reload(); });

  // ——— база: всё читается один раз, дальше приходят только изменения
  const store = new Map(), subs = []; let last = '', loading = null;
  const copy = o => JSON.parse(JSON.stringify(o)), snap = (id, r) => ({ id, exists: !!r, data: () => r && copy(r.data) });
  const fire = c => { const q = { docs: [...(store.get(c) || [])].map(([id, r]) => snap(id, r)) }; subs.filter(s => s.c === c).forEach(s => s.f(q)); };
  function put(r) { if (!store.has(r.col)) store.set(r.col, new Map()); const c = store.get(r.col), o = c.get(r.id); if (o && o.at >= r.updated_at) return false; c.set(r.id, { data: r.data, at: r.updated_at }); if (r.updated_at > last) last = r.updated_at; return true; }
  async function pull(since) {
    const hit = new Set();
    for (let from = 0; ; from += 1000) {
      let q = sb.from('docs').select('col, id, data, updated_at').eq('garden', garden).order('col').order('id').range(from, from + 999); if (since) q = q.gt('updated_at', since);
      const { data, error } = await q; if (error) throw error; for (const r of data) if (put(r)) hit.add(r.col); if (data.length < 1000) return hit;
    }
  }
  const catchUp = async () => { if (last) try { (await pull(new Date(Date.parse(last) - 60000).toISOString())).forEach(fire); } catch (e) { console.error(e); } };
  const start = () => loading = loading || pull().then(() => {
    sb.channel('docs').on('postgres_changes', { event: '*', schema: 'public', table: 'docs', filter: 'garden=eq.' + garden }, p => p.new && p.new.id && (p.new.data ? put({ ...p.new, updated_at: p.new.updated_at }) && fire(p.new.col) : catchUp())).subscribe(s => s === 'SUBSCRIBED' && catchUp());
    addEventListener('online', catchUp); document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && catchUp());
  });
  const call = async (fn, a) => { const { data, error } = await sb.rpc(fn, a).single(); if (error) throw Object.assign(new Error(error.message), { code: error.code === '42501' ? 'invalid_argument' : error.code }); if (put(data)) fire(data.col); };
  const db = {
    collection: c => ({ onSnapshot: (f, bad) => { const s = { c, f }; subs.push(s); start().then(() => f({ docs: [...(store.get(c) || [])].map(([id, r]) => snap(id, r)) }), bad); return () => subs.splice(subs.indexOf(s), 1); } }),
    doc: p => { const [c, i] = p.split('/'), a = { g: garden, c, i }; return {
      get: async () => { const { data, error } = await sb.from('docs').select('data').eq('garden', garden).eq('col', c).eq('id', i).maybeSingle(); if (error) throw error; return snap(i, data); },
      set: d => c === 'log' ? call('patch_doc', { ...a, d, make: true }) : call('put_doc', { ...a, d }), update: d => call('patch_doc', { ...a, d }) }; }
  };

  // ——— файлы и страницы документов
  const downloads = { save: async ({ filename, data }) => { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return { status: 'saved' }; } };
  const assets = {
    upload: async b => { const id = `${garden}/${crypto.randomUUID()}.jpg`, { error } = await sb.storage.from('photos').upload(id, b, { contentType: 'image/jpeg' }); if (error) throw error; return { id }; },
    url: async id => { const { data, error } = await sb.storage.from('photos').createSignedUrl(id, 3600); if (error) throw error; return data.signedUrl; }
  };
  const kit = { db, downloads, assets }; window.claude = { use: async n => { await inside; return kit[n] || null; } };

  window.Cloud = { access: main => who.team(main, me) }; enter();
}
