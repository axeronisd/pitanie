// Версия для своего сайта: вход, база и страницы документов через Supabase.
// Даёт страницам тот же набор, что claude.use внутри Claude, поэтому app.js один на обе версии.
{
  const $ = s => document.querySelector(s), esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const sb = supabase.createClient(SITE.url, SITE.key, { auth: { storageKey: 'pitanie-auth' } });
  const hash = new URLSearchParams(location.hash.slice(1)); let me = null, garden = null, open; const inside = new Promise(r => open = r);

  // ——— вход
  const tel = s => { s = s.trim().toLowerCase(); if (s.includes('@')) return s; let d = s.replace(/\D/g, ''); if (d.length === 10 && d[0] === '0') d = '996' + d.slice(1); else if (d.length === 9) d = '996' + d; return d.length >= 11 && d.length <= 15 ? d + '@tel.invalid' : ''; };
  const show = l => l.endsWith('@tel.invalid') ? '+' + l.split('@')[0] : l;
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
    const { data, error } = await sb.from('members').select('garden, name, role, login, gardens(name)').eq('uid', session.user.id).limit(1);
    if (error) return gate(SAY.net); if (!data.length) { await sb.auth.signOut({ scope: 'local' }); return gate('Для этого входа нет доступа ни к одному саду'); }
    me = { ...data[0], uid: session.user.id }; garden = me.garden; const w = $('#who'); w.value = me.name; w.readOnly = true;
    if (location.hash.startsWith('#i=')) history.replaceState(null, '', location.pathname); $('#gate').hidden = true; delete document.body.dataset.gate; open();
  }
  const out = async () => { await sb.auth.signOut({ scope: 'local' }); location.reload(); };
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

  // ——— настройки: кто имеет доступ
  const ROLE = { admin: 'даёт доступ', edit: 'вносит данные' };
  async function access(main) {
    const s = document.createElement('section'); s.id = 'access'; main.prepend(s);
    const head = `<div class="row"><h2 class="grow">Доступ</h2><button id="a-out">Выйти</button></div><p class="mut" style="margin:4px 0 12px">Вы вошли как ${esc(me.name)}, ${esc(show(me.login))}</p>`; s.innerHTML = head;
    const admin = me.role === 'admin'; let team = [], inv = [];
    const draw = async () => {
      const [a, b] = await Promise.all([sb.from('members').select('uid, name, login, role').eq('garden', garden).order('created_at'), admin ? sb.from('invites').select('id, name, role, expires_at').eq('garden', garden).is('used_at', null).gt('expires_at', new Date().toISOString()) : { data: [] }]); if (a.error || b.error) return; team = a.data; inv = b.data;
      s.innerHTML = head + `<table><tbody>${team.map(m => `<tr><td>${esc(m.name)}<small>${esc(show(m.login))}</small></td><td>${ROLE[m.role]}</td><td class="n">${admin && m.uid !== me.uid ? `<button class="txt" data-new="${m.uid}">Новый пароль</button> <button class="txt" data-del="${m.uid}">Убрать</button>` : ''}</td></tr>`).join('')}${inv.map(i => `<tr><td>${esc(i.name)}<small>код до ${new Date(i.expires_at).toLocaleDateString('ru-RU')}</small></td><td>приглашение</td><td class="n"><button class="txt" data-inv="${i.id}">Отозвать</button></td></tr>`).join('')}</tbody></table>${admin ? '<button class="main" id="a-add" style="margin-top:14px">Пригласить</button>' : ''}`;
    };
    const dlg = html => new Promise(ok => { const d = $('#dlg'); d.innerHTML = `<form method="dialog">${html}</form>`; d.returnValue = ''; d.onclose = () => ok(d.returnValue === 'ok' ? Object.fromEntries([...d.querySelectorAll('input,select')].map(i => [i.name, i.value.trim()])) : null); d.showModal(); });
    s.onclick = async e => {
      const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); if (b.id === 'a-out') return out();
      if (b.dataset.del) { const m = team.find(x => x.uid === b.dataset.del); if (await dlg(`<h2>Убрать доступ?</h2><p>${esc(m.name)} больше не сможет войти. Записи останутся.</p><div class="row"><button class="main" value="ok">Убрать</button><button value="">Отмена</button></div>`)) { await sb.from('members').delete().eq('garden', garden).eq('uid', m.uid); draw(); } }
      if (b.dataset.inv) { await sb.from('invites').delete().eq('id', b.dataset.inv); draw(); }
      if (b.id === 'a-add' || b.dataset.new) {
        const old = team.find(x => x.uid === b.dataset.new);
        const r = old ? await dlg(`<h2>Новый пароль?</h2><p>${esc(old.name)} получит ссылку и придумает новый пароль. Телефон или почту нужно вписать прежние: ${esc(show(old.login))}.</p><div class="row"><button class="main" value="ok">Создать ссылку</button><button value="">Отмена</button></div>`) && { name: old.name, role: old.role } : await dlg(`<h2>Пригласить</h2><label class="f">Имя и должность, так будет в журнале<input name="name" required maxlength="80" placeholder="Айгуль, медсестра"></label><label class="f">Что может<select name="role"><option value="edit">Вносит данные</option><option value="admin">Вносит данные и даёт доступ</option></select></label><div class="row"><button class="main" value="ok">Создать код</button><button value="" formnovalidate>Отмена</button></div>`); if (!r || !r.name) return;
        const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', code = [...crypto.getRandomValues(new Uint8Array(12))].map(x => abc[x % 32]).join(''), h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code)))].map(x => x.toString(16).padStart(2, '0')).join('');
        const { error } = await sb.from('invites').insert({ garden, name: r.name, role: r.role, hash: h }), link = location.href.split('#')[0] + '#i=' + code; if (error) { console.error(error); return dlg('<h2>Код не создан</h2><p>Проверьте связь и повторите.</p><button class="main" value="">Понятно</button>'); }
        draw(); const copyIt = navigator.clipboard ? '<button type="button" class="main" id="a-copy">Скопировать ссылку</button>' : ''; const shown = dlg(`<h2>${esc(r.name)}</h2><p>Отправьте эту ссылку лично. Она откроет вход один раз, в течение 7 дней. Потом её не посмотреть, только создать новую.</p><input readonly value="${esc(link)}" aria-label="Ссылка"><div class="row">${copyIt}<button value="">Готово</button></div>`); const c = $('#a-copy'); if (c) c.onclick = () => navigator.clipboard.writeText(link).then(() => c.textContent = 'Скопировано'); await shown;
      }
    };
    draw();
  }
  window.Cloud = { access }; enter();
}
