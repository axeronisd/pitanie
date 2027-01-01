// Кто имеет доступ: список людей сада в «Настройках» и отдельный экран разработчика, который заводит сады.
window.Access = (sb, out) => {
  const $ = s => document.querySelector(s), esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const show = l => l.endsWith('@tel.invalid') ? '+' + l.split('@')[0] : l, ROLE = { admin: 'даёт доступ', edit: 'вносит данные' };
  const dlg = html => new Promise(ok => { const d = $('#dlg'); d.innerHTML = `<form method="dialog">${html}</form>`; d.returnValue = ''; d.onclose = () => ok(d.returnValue === 'ok' ? Object.fromEntries([...d.querySelectorAll('input,select')].map(i => [i.name, i.value.trim()])) : null); d.showModal(); });
  const fail = e => { console.error(e); return dlg('<h2>Не получилось</h2><p>Проверьте связь и повторите.</p><button class="main" value="">Понятно</button>'); };
  const PERSON = '<label class="f">Имя и должность, так будет в журнале<input name="name" required maxlength="80" placeholder="Айгуль, медсестра"></label>', okNo = t => `<div class="row"><button class="main" value="ok">${t}</button><button value="" formnovalidate>Отмена</button></div>`;

  // Код знает только тот, кому его отправили: в базу уходит отпечаток
  async function ticket() {
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', code = [...crypto.getRandomValues(new Uint8Array(12))].map(x => abc[x % 32]).join('');
    return { code, h: [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code)))].map(x => x.toString(16).padStart(2, '0')).join('') };
  }
  async function give(name, code) {
    const link = location.href.split('#')[0] + '#i=' + code, shown = dlg(`<h2>${esc(name)}</h2><p>Отправьте эту ссылку лично. По ней человек впишет свой телефон и придумает пароль. Она работает один раз, в течение 7 дней. Потом её не посмотреть, только создать новую.</p><input readonly value="${esc(link)}" aria-label="Ссылка"><div class="row">${navigator.clipboard ? '<button type="button" class="main" id="a-copy">Скопировать ссылку</button>' : ''}<button value="">Готово</button></div>`), c = $('#a-copy');
    if (c) c.onclick = () => navigator.clipboard.writeText(link).then(() => c.textContent = 'Скопировано'); await shown;
  }
  async function invite(garden, r, draw) { const t = await ticket(), { error } = await sb.from('invites').insert({ garden, name: r.name, role: r.role, hash: t.h }); if (error) return fail(error); draw(); await give(r.name, t.code); }
  const askNew = m => dlg(`<h2>Новый пароль?</h2><p>${esc(m.name)} получит ссылку и придумает новый пароль. Телефон или почту нужно вписать прежние: ${esc(show(m.login))}.</p>${okNo('Создать ссылку')}`).then(r => r && { name: m.name, role: m.role });
  const askWho = () => dlg(`<h2>Пригласить</h2>${PERSON}<label class="f">Что может<select name="role"><option value="edit">Вносит данные</option><option value="admin">Вносит данные и даёт доступ</option></select></label>${okNo('Создать ссылку')}`).then(r => r && r.name ? r : null);
  const table = (team, inv, can) => `<table><tbody>${team.map(m => `<tr><td>${esc(m.name)}<small>${esc(show(m.login))}</small></td><td>${ROLE[m.role]}</td><td class="n">${can(m, 'new') ? `<button class="txt" data-new="${m.uid}">Новый пароль</button>` : ''} ${can(m, 'del') ? `<button class="txt" data-del="${m.uid}">Убрать</button>` : ''}</td></tr>`).join('')}${inv.map(i => `<tr><td>${esc(i.name)}<small>ссылка до ${new Date(i.expires_at).toLocaleDateString('ru-RU')}</small></td><td>ещё не входил</td><td class="n"><button class="txt" data-inv="${i.id}">Отозвать</button></td></tr>`).join('')}</tbody></table>`;
  const waiting = q => q.is('used_at', null).gt('expires_at', new Date().toISOString()).order('created_at');

  // ——— в «Настройках» сада
  async function team(main, me) {
    const s = document.createElement('section'), garden = me.garden, admin = me.role === 'admin'; s.id = 'access'; main.prepend(s); let all = [];
    const head = `<div class="row"><h2 class="grow">Доступ</h2><button id="a-out">Выйти</button></div><p class="mut" style="margin:4px 0 12px">Вы вошли как ${esc(me.name)}, ${esc(show(me.login))}</p>`; s.innerHTML = head;
    const draw = async () => {
      const [a, b] = await Promise.all([sb.from('members').select('uid, name, login, role').eq('garden', garden).order('created_at'), admin ? waiting(sb.from('invites').select('id, name, role, expires_at').eq('garden', garden)) : { data: [] }]); if (a.error || b.error) return; all = a.data;
      s.innerHTML = head + table(all, b.data, m => admin && m.uid !== me.uid) + (admin ? '<button class="main" id="a-add" style="margin-top:14px">Пригласить</button>' : '');
    };
    s.onclick = async e => {
      const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); if (b.id === 'a-out') return out();
      if (b.dataset.del) { const m = all.find(x => x.uid === b.dataset.del); if (await dlg(`<h2>Убрать доступ?</h2><p>${esc(m.name)} больше не сможет войти. Записи останутся.</p>${okNo('Убрать')}`)) { await sb.from('members').delete().eq('garden', garden).eq('uid', m.uid); draw(); } }
      else if (b.dataset.inv) { await sb.from('invites').delete().eq('id', b.dataset.inv); draw(); }
      else if (b.dataset.new || b.id === 'a-add') { const r = await (b.dataset.new ? askNew(all.find(x => x.uid === b.dataset.new)) : askWho()); if (r) await invite(garden, r, draw); }
    };
    draw();
  }

  // ——— экран разработчика: сады и входы в них, без документов
  async function desk(login) {
    const d = document.createElement('main'); d.className = 'wrap'; d.id = 'desk'; $('#main').before(d); document.body.dataset.desk = '1'; $('#org').textContent = 'Детские сады и их входы'; let people = [];
    const head = `<section><div class="row"><h2 class="grow">Детские сады</h2><button class="main" id="d-add">Добавить сад</button><button id="a-out">Выйти</button></div><p class="mut" style="margin-top:6px">Вы вошли как ${esc(show(login))}. Сады вас не видят, а их документы закрыты и для вас.</p></section>`;
    const draw = async () => {
      const [g, m, i] = await Promise.all([sb.from('gardens').select('id, name').order('created_at'), sb.from('members').select('garden, uid, name, login, role').order('created_at'), waiting(sb.from('invites').select('id, garden, name, role, expires_at'))]), bad = g.error || m.error || i.error;
      if (bad) { console.error(bad); d.innerHTML = head + '<section><p>Список не загрузился. Проверьте связь и откройте страницу ещё раз.</p></section>'; return; } people = m.data;
      d.innerHTML = head + g.data.map(x => { const t = people.filter(y => y.garden === x.id), w = i.data.filter(y => y.garden === x.id); return `<section data-g="${x.id}"><div class="row"><h3 class="grow">${esc(x.name)}</h3><button data-add="1">Создать вход</button></div>${t.length + w.length ? table(t, w, (y, k) => k === 'new') : '<p class="mut">Входа пока ни у кого нет.</p>'}</section>`; }).join('');
    };
    d.onclick = async e => {
      const b = e.target.closest('button'); if (!b) return; if (b.id === 'a-out') return out(); const s = b.closest('[data-g]'), garden = s && s.dataset.g;
      if (b.id === 'd-add') {
        const r = await dlg(`<h2>Новый сад</h2><label class="f">Название сада<input name="title" required maxlength="120" placeholder="Детский сад № 5"></label><p class="mut">Первый человек сада. Он вносит данные и сам приглашает остальных.</p>${PERSON}${okNo('Создать сад')}`); if (!r || !r.title || !r.name) return;
        const t = await ticket(), { error } = await sb.rpc('new_garden', { title: r.title, person: r.name, h: t.h }); if (error) return fail(error); draw(); await give(r.name, t.code);
      } else if (b.dataset.inv) { await sb.from('invites').delete().eq('id', b.dataset.inv); draw(); }
      else if (b.dataset.new) { const r = await askNew(people.find(x => x.uid === b.dataset.new && x.garden === garden)); if (r) await invite(garden, r, draw); }
      else if (b.dataset.add) { const first = !people.some(x => x.garden === garden), r = await (first ? dlg(`<h2>Создать вход</h2><p class="mut">Первый человек сада. Он вносит данные и сам приглашает остальных.</p>${PERSON}${okNo('Создать ссылку')}`).then(x => x && x.name ? { name: x.name, role: 'admin' } : null) : askWho()); if (r) await invite(garden, r, draw); }
    };
    d.innerHTML = head; await draw(); document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && !$('#dlg').open && draw());
  }
  return { team, desk };
};
