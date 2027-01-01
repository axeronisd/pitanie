// Экраны. Данные лежат в общей базе страницы, расчёты — в core.js.
{
  const C = Core, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), clone = o => JSON.parse(JSON.stringify(o));
  const val = s => { s = String(s == null ? '' : s).replace(/[\s'’]/g, ''); if (/,.*\./.test(s)) s = s.replace(/,/g, ''); else if (/\..*,/.test(s)) s = s.replace(/\./g, ''); s = s.replace(',', '.'); return /^-?(\d+\.?\d*|\.\d+)/.test(s) ? parseFloat(s) : null; }, pos = s => { const x = val(s); return x == null || x < 0 ? null : x; };
  const uid = k => k + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); // два человека могут вносить одновременно
  const today = () => C.iso(new Date()), main = $('#main');
  const S = { products: {}, dishes: {}, settings: {}, invoices: {}, days: {}, counts: {}, months: {}, log: {} };
  const TABS = [['segodnya', 'Сегодня'], ['menu', 'Меню'], ['den', 'Требование'], ['vedomost', 'Ведомость'], ['nakladnye', 'Накладные'], ['sklad', 'Склад'], ['tehkarty', 'Техкарты'], ['reviziya', 'Ревизия'], ['nastroiki', 'Настройки']];
  let ST = { v: 'segodnya', date: null, D: null, edit: false, reason: '', ym: null, inv: null, cnt: null, dish: null };
  let db = null, files = null, assets = null, ready = false, late = false;
  const KEY = 'pitanie-who'; if (!window.Cloud) try { $('#who').value = localStorage.getItem(KEY) || ''; } catch (e) {}
  $('#who').addEventListener('change', e => { try { localStorage.setItem(KEY, e.target.value.trim()); } catch (x) {} });

  let tt; const toast = t => { $('#toast').textContent = t; clearTimeout(tt); tt = setTimeout(() => $('#toast').textContent = '', 4500); };
  const nm = p => S.products[p] ? S.products[p].n : p, un = p => S.products[p] ? S.products[p].u : '';
  const prods = (...keep) => Object.entries(S.products).filter(([p, x]) => !x.off || keep.includes(p)).sort((a, b) => a[1].o - b[1].o);
  const WD = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'], li = (x, go) => `<li class="${x.lvl}">${esc(x.text)}${go != null ? `<br><button class="txt" data-go="${go}">Открыть</button>` : ''}</li>`;
  const needWho = () => { const w = $('#who').value.trim(); if (!w) { toast('Сначала впишите вверху, кто вносит данные'); $('#who').focus(); scrollTo(0, 0); } return w; };

  // Пока палец или кнопка мыши нажаты, страница не перерисовывается: иначе нажатие пропадёт
  let held = 0; const down = () => held && Date.now() - held < 2000;
  addEventListener('pointerdown', () => { held = Date.now(); }, true); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => setTimeout(() => { held = 0; if (late && ready) soft(); }, 60), true);

  // ——— запись
  let tail = Promise.resolve(), busy = 0;
  function write(fn, ok) { const p = tail.then(() => run(fn, ok)); tail = p; return p; }
  async function run(fn, ok) {
    if (!db) { toast('База недоступна: данные не сохранить'); return false; }
    busy++; $$('button[data-w]').forEach(b => b.disabled = true);
    try { await fn(); if (ok) toast(ok); return true; }
    catch (e) { toast(e && e.code === 'invalid_argument' ? 'Нет права на изменение. Попросите владельца дать доступ редактора' : 'Не сохранилось. Проверьте связь и повторите'); console.error(e); return false; }
    finally { busy--; if (!$('#dlg').open) { if (down()) late = true; else render(); } }
  }
  // Запись журнала создаётся сразу, отправляется вместе с документом; повтор не задваивает её
  let seq = 0;
  function entry(what, why, ym) {
    const now = new Date(), m = C.iso(now).slice(0, 7), e = { at: now.toISOString(), who: $('#who').value.trim(), what, why: why || '', ym: ym || m }, k = 't' + now.getTime() + '_' + seq++;
    return async () => { const ref = db.doc('log/' + m); if (!S.log[m] && !(await ref.get()).exists) await ref.set({ items: { [k]: e } }); else await ref.update({ items: { [k]: e } }); };
  }
  const log = (...a) => entry(...a)();
  async function save(blob, filename) {
    if (!files) return toast('Скачивание доступно только при открытии страницы в Claude');
    try { await files.save({ filename, data: blob }); toast('Файл готов'); } catch (e) { if (e.code !== 'declined') toast('Файл не сохранился'); }
  }
  const excel = async (b, mk, name) => { b.disabled = true; try { await save(await mk(), name); } catch (e) { console.error(e); toast(e.message || 'Не получилось собрать файл'); } b.disabled = false; };
  const topdf = (b, list, name) => excel(b, () => ToPdf.make(list, name, (i, n) => { if (n > 2) toast(`Собираю PDF: лист ${i + 1} из ${n}`); }), name + '.pdf');
  // Все бланки месяца одним файлом: меню по неделям, требования, накопительная ведомость, акт с отчётом
  function monthForms(ym) {
    const list = [], days = Object.values(S.days).filter(d => C.inMonth(d.date, ym)).sort((a, b) => a.date < b.date ? -1 : 1), V = Docs.ved(ym, S), T = Docs.act(ym, S, [], today());
    for (let m = C.monday(ym + '-01'); m <= C.monthEnd(ym); m = C.plus(m, 7)) { const M = Docs.menu(m, S); if (M.days.some(x => C.inMonth(x.date, ym) && ids(S.days[x.date]).length)) list.push({ html: Docs.html.menu(M, S) }); }
    for (const d of days) if (d.status !== 'draft' && d.lines) list.push({ html: Docs.html.req(Docs.req(d, S), S) });
    if (V.days.length) list.push({ html: Docs.html.ved(V, S) }); if (T.any) list.push({ html: Docs.html.act(T, S) }); return list;
  }
  function ask(title, body, okText) {
    return new Promise(res => { const d = $('#dlg'); d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2>${body}<div class="row"><button class="main" value="ok">${esc(okText)}</button><button value="" formnovalidate>Отмена</button></div></form>`; d.returnValue = '';
      d.onclose = () => res(d.returnValue === 'ok' ? Object.fromEntries($$('input,textarea,select', d).map(i => [i.name, i.value.trim()])) : null); d.showModal(); });
  }
  const askWhy = t => ask(t, '<label class="f">Причина исправления<textarea name="why" id="f-why" rows="3" required></textarea></label><p class="mut">Причина, старое и новое значение останутся в журнале.</p>', 'Исправить');

  // ——— дни: меню, требование, ведомость
  // Число детей, пока его не вписали на день, берётся с последнего дня, где оно известно, или из настроек, если их меняли позже
  const heads = date => { const s = S.settings, p = Object.values(S.days).filter(d => d.date < date && (d.status === 'done' || d.set)).sort((a, b) => a.date < b.date ? 1 : -1)[0], x = p && !((s.kidsAt || '') > (p.at || p.date + 'T99')) ? p : s; return { kids: clone(x.kids || { s: 0, y: 0 }), staff: +x.staff || 0 }; };
  const level = () => { S.today = today(); for (const d of Object.values(S.days)) if (d.status === 'draft' && !d.set) { const h = heads(d.date); if (JSON.stringify([h.kids, h.staff]) !== JSON.stringify([d.kids, +d.staff || 0])) S.days = { ...S.days, [d.date]: { ...d, ...h } }; } };
  const none = () => Object.fromEntries(C.meals(S).map(x => [x.k, []])), cap = t => String(t || '').replace(/^./, x => x.toUpperCase()), mealName = k => cap((C.everyMeal(S).find(x => x.k === k) || { n: k }).n);
  const fresh = date => ({ date, status: 'draft', ...heads(date), meals: none(), signed: false });
  const cur = () => ST.D ? clone(ST.D) : clone(S.days[ST.date] || fresh(ST.date));
  const open = date => { ST.date = date; ST.D = null; ST.edit = false; ST.reason = ''; };
  const kidsOf = d => (+((d.kids || {}).s) || 0) + (+((d.kids || {}).y) || 0), ids = d => Object.values((d || {}).meals || {}).flat(), short = d => C.ru(d).slice(0, 5);
  function like(date) { const w = C.at(date).getDay(); const d = Object.values(S.days).filter(x => x.date < date && ids(x).length && C.at(x.date).getDay() === w).sort((a, b) => a.date < b.date ? 1 : -1)[0]; return d && Object.fromEntries(C.meals(S).map(x => [x.k, clone(d.meals[x.k] || [])])); }

  // Дни сохраняются сами, по очереди; неотправленное не теряется при обрыве связи
  const pend = {}, jobs = []; let going = false, fail = false;
  const mark = () => { const e = $('#sv'); if (e) e.innerHTML = fail ? '<span class="red">Не сохранено</span> <button class="txt" id="again">Повторить</button>' : jobs.length ? 'Сохраняю…' : 'Сохранено'; };
  function put(d, after) { S.days = { ...S.days, [d.date]: d }; pend[d.date] = d; jobs.push({ d, after }); pump(); }
  async function pump() {
    if (going) return; going = true; fail = false; mark();
    while (jobs.length) { const j = jobs[0]; if (!j.after && pend[j.d.date] !== j.d) { jobs.shift(); continue; }
      try { await db.doc('days/' + j.d.date).set(j.d); if (j.after) await j.after(); jobs.shift(); if (pend[j.d.date] === j.d) delete pend[j.d.date]; }
      catch (e) { console.error(e); fail = true; toast(e && e.code === 'invalid_argument' ? 'Нет права на изменение. Попросите владельца дать доступ редактора' : 'Не сохранилось. Проверьте связь и нажмите «Повторить»'); break; } }
    going = false; mark();
  }

  // Проведённый день правится копией: строки документа становятся правками поверх техкарт
  function reopen(d) {
    d = clone(d); if (!d.lines) return d;
    const k = d.kids || {}, same = l => S.products[l.p] && Math.abs(C.amount(S.products[l.p], l.s * ((+k.s || 0) + (+d.staff || 0)) + (l.y == null ? l.s : l.y) * (+k.y || 0)) - l.q) < 0.0005;
    d.over = d.lines.filter(l => l.q != null).map(l => d.status === 'done' && l.s != null && !l.f && same(l) ? { m: l.m, d: l.d, p: l.p, s: l.s, y: l.y } : { m: l.m, d: l.d, p: l.p, q: l.q });
    for (const [m, on] of Object.entries(d.meals || {})) for (const id of on) for (const it of (S.dishes[id] || { items: [] }).items) if (!d.lines.some(l => l.m === m && l.d === id && l.p === it.p)) d.over.push({ m, d: id, p: it.p, s: 0 });
    return d;
  }
  const setOver = (D, m, d, p, x) => { D.over = (D.over || []).filter(o => !(o.m === m && o.d === d && o.p === p)); if (x) D.over.push({ m, d, p, ...x }); };
  // «Итого к выдаче» поправили: раскладываем по блюдам в той же пропорции
  function spread(D, p, v) {
    const ls = C.build(D, S).filter(l => l.p === p && l.q); if (!ls.length) return false; const sum = ls.reduce((a, l) => a + l.q, 0); let left = v;
    ls.forEach((l, i) => { const q = Math.max(0, i === ls.length - 1 ? C.rnd(left) : Math.min(C.rnd(left), C.rnd(l.q * v / sum, C.whole(un(p)) ? 0 : 3))); left -= q; setOver(D, l.m, l.d, p, v ? { q } : { s: 0 }); }); return true;
  }
  function seal(D) {
    const d = clone(D), L = C.ledger(S, null, d.date, { skip: d.date }); d.at = new Date().toISOString();
    if (Docs.live(d)) { d.lines = C.build(d, S); d.issue = C.total(d.lines); d.price = Object.fromEntries(Object.keys(d.issue).map(p => [p, C.rnd(L[p].price, 4)])); } else for (const p of Object.keys(d.issue || {})) if (!d.issue[p]) delete d.issue[p];
    delete d.over; delete d.cols; delete d.paper; d.by = $('#who').value.trim(); return d;
  }
  function diff(a, b) {
    const r = [], names = d => ids(d).map(id => (S.dishes[id] || { n: id }).n).join(', '); if (kidsOf(a) !== kidsOf(b)) r.push(`детей ${kidsOf(a) || '—'} → ${kidsOf(b) || '—'}`); if ((+a.staff || 0) !== (+b.staff || 0)) r.push(`сотрудников ${+a.staff || 0} → ${+b.staff || 0}`);
    if (names(a) !== names(b)) r.push(`меню: ${names(a) || '—'} → ${names(b) || '—'}`);
    for (const p of new Set([...Object.keys(a.issue || {}), ...Object.keys(b.issue || {})])) { const x = (a.issue || {})[p] || 0, y = (b.issue || {})[p] || 0; if (Math.abs(x - y) > 0.0005) r.push(`${nm(p)} ${C.num(x) || 0} → ${C.num(y) || 0}`); }
    for (const [p, v] of Object.entries(a.paper || {})) { const x = (b.price || {})[p]; if (x != null && v.price != null && Math.abs(x - v.price) > 0.5) r.push(`${nm(p)}: цена ${C.num(v.price)} → ${C.num(x, 2)}`); }
    for (const [p, v] of Object.entries(a.price || {})) { const x = (b.price || {})[p]; if (v && x && Math.abs(C.rnd(x, 2) - C.rnd(v, 2)) > 0.005) r.push(`${nm(p)}: цена ${C.num(v, 2)} → ${C.num(x, 2)}`); }
    if (!r.length && JSON.stringify((a.lines || []).map(l => [l.d, l.p, l.q])) !== JSON.stringify((b.lines || []).map(l => [l.d, l.p, l.q]))) r.push('изменена раскладка по блюдам'); return r;
  }

  const NOKIDS = 'Укажите число детей';
  function calc(D) {
    const F = Docs.req(D, S), all = C.ledger(S, null, D.date, { skip: D.date, drafts: true }), stop = [], short = new Set();
    if (!F.lines.length) stop.push('Меню на день не составлено'); else if (!F.kids) stop.push(NOKIDS);
    const holes = F.lines.filter(l => l.q == null); if (holes.length) stop.push(`В техкартах нет нормы: ${[...new Set(holes.map(h => `${S.dishes[h.d].n} — ${nm(h.p).toLowerCase()}`))].join('; ')}. Нажмите на «?» и впишите`);
    const dark = Object.values(S.counts).some(c => c.date === D.date && c.start && C.sawDay(c, S.days[D.date]));
    if (!dark) for (const p of Object.keys(F.t)) if (F.t[p] > F.L[p].end + 0.0005) { short.add(p); stop.push(`${nm(p)}: нужно ${C.num(F.t[p])}, а на складе ${C.num(Math.max(0, F.L[p].end)) || 0} ${un(p)}`); }
    return { F, all, stop, short };
  }

  // Окно правки рядом с ячейкой, на телефоне — по центру
  function pop(el, title, body, o = {}) {
    return new Promise(res => { const d = $('#dlg'), ok = o.ok === undefined ? 'Готово' : o.ok; d.innerHTML = `<form method="dialog"><h3>${esc(title)}</h3>${body}<div class="row">${ok ? `<button class="main" value="ok">${esc(ok)}</button>` : ''}${o.more || ''}<button value="" formnovalidate>${ok ? 'Отмена' : 'Закрыть'}</button></div></form>`;
      const r = el && el.isConnected && innerWidth > 720 && el.getBoundingClientRect(), place = () => { if (!r) return; const w = d.offsetWidth, h = d.offsetHeight; d.style.cssText = `margin:0;left:${Math.max(8, Math.min(r.left, innerWidth - w - 8))}px;top:${Math.max(8, r.bottom + 6 + h < innerHeight ? r.bottom + 6 : Math.min(Math.max(8, r.top - h - 6), innerHeight - h - 8))}px`; }, then = f => f ? e => { f(e); place(); } : null; // окно меняет размер — остаётся на экране целиком
      d.returnValue = ''; d.oninput = then(o.input); d.onchange = then(o.change); d.onclick = o.click || null;
      d.onclose = () => { d.oninput = d.onclick = d.onchange = null; d.removeAttribute('style'); res(d.returnValue ? { act: d.returnValue, ...Object.fromEntries($$('input,select,textarea', d).map(i => [i.name, i.type === 'checkbox' ? i.checked : i.value.trim()])) } : null); };
      d.showModal(); if (o.start) o.start(); place();
      const f = $('input,select,textarea', d); if (f) { f.focus(); if (o.key) { f.value = o.key; f.dispatchEvent(new Event('input', { bubbles: true })); } else if (f.select) f.select(); } });
  }
  const fld = (n, t, v, a = '') => `<label class="f">${t}<input name="${n}" id="e-${n}" value="${esc(v)}" ${a}></label>`, dec = 'inputmode="decimal" autocomplete="off"';
  const dishOpt = (m, D, sel) => { const have = Object.fromEntries(Object.entries(C.ledger(S, null, D.date, { skip: D.date, drafts: true })).map(([p, x]) => [p, x.end])); return Object.entries(S.dishes).sort((a, b) => ((b[1].meal === m) - (a[1].meal === m)) || a[1].n.localeCompare(b[1].n, 'ru')).filter(([id, x]) => id === sel || (!x.off && !((D.meals || {})[m] || []).includes(id))).map(([id, x]) => { const q = C.portions(x, have, S); return `<option value="${esc(id)}" ${id === sel ? 'selected' : ''}>${esc(x.n)}${q.n == null ? '' : ` — хватит на ${C.num(q.n)}`}${x.items.some(i => i.s == null) ? ' (не все нормы)' : ''}</option>`; }).join(''); };

  // Начать правку: черновик сразу, проведённый документ — после причины
  async function begin() {
    const d = cur(); if (d.status === 'draft' || ST.edit) return d; if (!needWho()) return null;
    const r = await ask(`Исправить документ за ${C.ru(d.date)}`, `<label class="f">Причина исправления<textarea name="why" id="f-why" rows="2" required>${esc(ST.why || '')}</textarea></label><p class="mut">Старое и новое значение останутся в журнале.</p>`, 'Исправлять');
    if (!r) return null; ST.why = r.why; ST.edit = true; ST.reason = r.why; ST.D = reopen(S.days[d.date]); render(); return cur();
  }
  const keep = D => { if (D.status === 'draft') put(D); else ST.D = D; render(); };

  async function tapReq(key, chr) {
    const [t, a, b, c] = key.split('|'), el = () => $(`[data-c="${CSS.escape(key)}"]`);
    if (t === 'h') return tapHead(a, el()); if (t === 'date') { const r = await pop(el(), 'Требование на другой день', `<label class="f">Дата<input type="date" name="v" id="e-v" value="${ST.date}" required></label>`, { ok: 'Открыть' }); if (r && r.v && r.v !== ST.date && leave()) { open(r.v); render(); } return; }
    if (t === 'meal') return tapMeal(a, el());
    if (t === 'price' || t === 'money' || t === 'one') { if (!a) return; if (t !== 'price') return toast(t === 'one' ? 'Считается сама: к выдаче ÷ число людей' : 'Считается сама: к выдаче × цена'); return tapPrice(a, el()); }
    const D = await begin(); if (!D) return; const only = !Docs.live(D) && !D.lines;
    if (t === 'k') { const r = await pop(el(), 'Сколько человек питается', kidsForm(D)); if (!r) return; setKids(D, r); return keep(D); }
    if (t === 'd') { const m = a, i = +b, list = ((D.meals = D.meals || none())[m] = D.meals[m] || []), old = list[i], r = await pop(el(), `${mealName(m)}, ${old ? 'блюдо ' + (i + 1) : 'новое блюдо'}`, `<label class="f">Блюдо из техкарт<select name="d" id="e-d"><option value="">выбрать…</option>${dishOpt(m, D, old)}</select></label>`, { more: old ? '<button value="del" formnovalidate>Убрать блюдо</button>' : '' });
      if (!r || (r.act === 'ok' && (!r.d || r.d === old))) return; if (r.act === 'del') list.splice(i, 1); else if (old) list[i] = r.d; else list.push(r.d); if (D.over) D.over = D.over.filter(o => o.m !== m || list.includes(o.d)); return keep(D); }
    if (only && t !== 'sum') return toast('За этот день внесены только итоги из ведомости. Правьте строку «Итого к выдаче»');
    if (t === 'col') { if (!a && !ids(D).length) return toast('Сначала выберите блюда: продукты к ним встанут в графы сами'); const r = await pop(el(), a ? nm(a) : 'Добавить продукт', `<label class="f">Продукт в этой графе<select name="p" id="e-p"><option value="">выбрать…</option>${prods(a).filter(([p]) => p === a || !$(`[data-c="sum|${CSS.escape(p)}"]`)).map(([p, x]) => `<option value="${esc(p)}" ${p === a ? 'selected' : ''}>${esc(x.n)}, ${esc(x.u)}</option>`).join('')}</select></label>`); if (!r || !r.p || r.p === a) return; D.cols = (D.cols || []).filter(x => x !== a).concat(r.p); return keep(D); }
    if (t === 'sum') { const p = a, now = only ? (D.issue || {})[p] : C.total(C.build(D, S))[p]; if (!now && !only) return toast('Сначала впишите продукт к блюду'); const r = await pop(el(), `${nm(p)}: итого к выдаче`, fld('q', un(p), C.num(now), dec) + (only ? '' : '<p class="mut">Разница распределится между блюдами пропорционально.</p>'), { key: chr }); if (!r) return; const v = Math.max(0, val(r.q) || 0); if (only) (D.issue = D.issue || {})[p] = v; else spread(D, p, v); return keep(D); }
    if (t === 'c') return tapCell(D, a, +b, c, el(), chr);
  }
  async function tapCell(D, m, i, p, el, chr) {
    const id = ((D.meals || {})[m] || [])[i]; if (!id) return toast('Сначала выберите блюдо в этой строке');
    if (D.status === 'draft' && !kidsOf(D) && !+D.staff) { const k = await pop(el, 'Сначала число детей', kidsForm(D), { ok: 'Дальше' }); if (!k) return; setKids(D, k); keep(D); if (!kidsOf(D)) return toast(NOKIDS); el = $(`[data-c="${CSS.escape(`c|${m}|${i}|${p}`)}"]`); }
    const l = C.build(D, S).find(x => x.m === m && x.d === id && x.p === p), it = S.dishes[id].items.find(x => x.p === p), big = (+(D.kids || {}).s || 0) + (+D.staff || 0), small = +(D.kids || {}).y || 0, f = C.per(S.products[p]), rate = l && l.s ? (l.y == null ? 1 : l.y / l.s) : it && it.s ? (it.y == null ? 1 : it.y / it.s) : 1, eff = big + small * rate; let last = 'o';
    const r = await pop(el, `${S.dishes[id].n}: ${nm(p).toLowerCase()}`, `<div class="fields two">${fld('q', `На всех, ${un(p)}`, l && l.q ? C.num(l.q) : '', dec)}${fld('o', `На одного, ${un(p)}`, l && l.pc ? C.num(l.pc, 6) : '', dec)}</div><label class="c"><input type="checkbox" name="mem" id="e-mem" ${l && l.q != null ? '' : 'checked'}> Запомнить норму в техкарте</label>`, { key: eff ? chr : '', more: l ? '<button value="del" formnovalidate>Не кладём</button>' : '',
      input: e => { const v = val(e.target.value); if (e.target.name === 'q') { last = 'q'; $('#e-o').value = v == null || !eff ? '' : C.num(v / eff, 6); } if (e.target.name === 'o') { last = 'o'; $('#e-q').value = v == null || !eff ? '' : C.num(C.whole(un(p)) ? Math.ceil(v * eff - 1e-9) : v * eff, 2); } } });
    if (!r) return; const q = val(r.q), o = val(r.o); if (r.act === 'del') { setOver(D, m, id, p, { s: 0 }); return keep(D); } if (!(o > 0) && !(q > 0)) return toast('Впишите количество числом');
    if (!(o > 0) && !eff) { setOver(D, m, id, p, { q }); return keep(D); }
    const s = C.rnd((o > 0 ? o : q / eff) * f, 4), y = C.rnd(s * rate, 4);
    if (r.mem) { if (!needWho()) return; const z = clone(S.dishes[id]); z.items = it ? z.items.map(x => x.p === p ? { p, s, y } : x) : z.items.concat({ p, s, y }); S.dishes = { ...S.dishes, [id]: z }; setOver(D, m, id, p, last === 'q' && D.status !== 'draft' ? { q } : D.status !== 'draft' ? { s, y } : null); keep(D); const e = entry(`Техкарта «${z.n}»: ${nm(p)} ${it && it.s != null ? C.num(it.s, 4) : '—'} → ${C.num(s, 4)} ${C.nu(S.products[p])}`); return write(async () => { await db.doc('ref/dishes').update({ items: { [id]: z } }); await e(); }, 'Норма записана в техкарту'); }
    setOver(D, m, id, p, last === 'q' ? { q } : { s, y }); keep(D);
  }
  async function tapPrice(p, el) {
    const i = Object.entries(S.invoices).filter(([, x]) => x.lines.some(l => l.p === p)).sort((a, b) => a[1].date < b[1].date ? 1 : -1)[0], x = C.ledger(S)[p];
    if (!i || Object.values(x.at).some(v => !v)) { // остаток, который был до накладных
      const r = await pop(el, `${nm(p)}: цена`, fld('v', `Сом за ${esc(un(p))}`, x.price && !i ? C.num(x.price, 2) : '', dec) + `<p class="mut">${i ? 'Продукт выдали раньше первой накладной.' : 'Накладной с этим продуктом ещё нет.'} Впишите цену, по которой он куплен. Дальше цены берутся из накладных.</p>`); if (!r) return;
      const v = pos(r.v); if (!v) return toast('Впишите цену числом'); if (!needWho()) return; S.products = { ...S.products, [p]: { ...S.products[p], price: v } }; const e = entry(`${nm(p)}: цена начального остатка ${C.num(v, 2)} сом за ${un(p)}`);
      return write(async () => { await db.doc('ref/products').update({ items: { [p]: { price: v } } }); await e(); }, 'Цена записана');
    }
    const r = await pop(el, `${nm(p)}: цена`, `<p>${i ? `Берётся из накладных: ${i[1].lines.filter(l => l.p === p).map(l => `${C.num(l.sum / (l.qty * (l.k || 1)), 2)} сом за ${esc(un(p))}`).join(', ')}. Если цена неверная, исправьте накладную, и все документы пересчитаются.` : 'Накладной с этим продуктом ещё нет.'}</p>`, { ok: null, more: i ? '<button class="main" value="go">Открыть накладную</button>' : '' });
    if (r && r.act === 'go') { ST.inv = { id: i[0], edit: false, data: clone(i[1]) }; go('nakladnye'); }
  }
  // Продукт: единица учёта, название, срок. Количество в готовых документах при смене единицы не меняется
  const UNITS = [['кг', 'килограмм'], ['л', 'литр'], ['шт', 'штука'], ['пач.', 'пачка'], ['упак.', 'упаковка'], ['бан.', 'банка'], ['бут.', 'бутылка'], ['пуч.', 'пучок'], ['бул.', 'булка'], ['дес.', 'десяток']];
  async function tapProd(p, el, name = '') {
    const was = S.products[p], x = was || { n: name, u: 'кг' }, list = UNITS.some(a => a[0] === x.u) ? UNITS : [...UNITS, [x.u, x.u]], gram = a => !C.piece(a.u) || +a.g > 0, liq = C.nu(x) === 'мл', gr = liq ? 'миллилитров' : 'граммов';
    const nI = Object.values(S.invoices).filter(i => i.lines.some(l => l.p === p)).length, nD = Object.values(S.days).filter(d => d.status !== 'draft' && (d.issue || {})[p]).length, nC = Object.values(S.counts).filter(c => p in c.items).length, used = was && nI + nD + nC, eg = Object.values(S.dishes).map(d => [d.n, d.items.find(i => i.p === p && i.s)]).find(a => a[1]);
    // как новая единица меняет норму: f — во сколько раз меняется число в техкарте
    const plan = (u, g) => { const now = C.piece(u) ? { u, g: g || 0, gu: liq ? 'мл' : 'г' } : { u, g: 0, gu: '' }, f = gram(x) === gram(now) ? 1 : gram(now) ? g || 0 : 1 / (x.g || 1); return { now, f }; };
    const ask1 = u => C.piece(u) ? 2 - !C.piece(x.u) : gram(x) ? 0 : 1; // 1 — вес нужен обязательно, 2 — по желанию, 0 — не нужен
    const paint = () => { let u = $('#e-u').value; $('#w-u2').style.display = u === '+' ? '' : 'none'; $('#e-u2').required = u === '+'; if (u === '+') u = $('#e-u2').value.trim() || '…'; const a = ask1(u), g = pos($('#e-g').value), full = (UNITS.find(z => z[0] === (C.piece(u) ? u : x.u)) || [0, C.piece(u) ? u : x.u])[1]; $('#w-g').style.display = a ? '' : 'none'; $('#e-g').required = a === 1; $('#t-g').textContent = `Сколько ${gr} в одной единице «${full}»${a === 2 ? ', если известно' : ''}`;
      const { now, f } = plan(u, g), t = []; if (was && eg && u !== x.u && (a !== 1 || g)) { const s = eg[1].s * 100, b = C.amount(x, s), c = C.amount(now, s * f); t.push(`«${eg[0]}» на 100 детей: было ${C.num(b)} ${x.u}, станет ${C.num(c)} ${now.u}`); }
      if (used && u !== x.u) t.push(`Этот продукт уже есть в документах (${[nI && `накладных ${nI}`, nD && `выдач ${nD}`, nC && `пересчётов ${nC}`].filter(Boolean).join(', ')}). Количество в них останется прежним, сменится только единица: 4,2 ${x.u} станет 4,2 ${u}. Если нужно другое количество, добавьте новый продукт и замените его в техкартах`); $('#n-u').textContent = t.map(z => z.replace(/\.?$/, '.')).join(' '); };
    const fU = `<label class="f">Единица учёта<select name="u" id="e-u">${list.map(([v, t]) => `<option value="${esc(v)}" ${v === x.u ? 'selected' : ''}>${esc(t)}${t === v ? '' : `, ${esc(v)}`}</option>`).join('')}<option value="+">другая…</option></select></label><label class="f" id="w-u2" style="display:none">Своя единица<input name="u2" id="e-u2" maxlength="12"></label><label class="f" id="w-g" style="display:none"><span id="t-g"></span><input name="g" id="e-g" ${dec} value="${x.g || ''}"></label>`, fN = `<label class="f">Название<input name="n" id="e-n" required value="${esc(x.n)}"></label>`;
    const wait = pop(el, was ? x.n : 'Новый продукт', (was ? fU + fN : fN + fU) + fld('sh', 'Срок хранения, дней (если скоропортится)', x.shelf || '', 'inputmode="numeric"') + (was ? `<label class="f">В списках и бланках<select name="off" id="e-off"><option value="">показывать</option><option value="1" ${x.off ? 'selected' : ''}>убрать, не используем</option></select></label>` : '') + '<p class="mut" id="n-u"></p>', { ok: was ? 'Сохранить' : 'Добавить', input: paint, change: paint, start: paint }); const r = await wait; if (!r) return null;
    const u = r.u === '+' ? r.u2 : r.u, { now, f } = plan(u, pos(r.g)), d = { n: r.n, ...now, shelf: pos(r.sh) || 0, off: !!r.off }; if (!r.n || !u) return null; if (was && (was.own || was.n !== r.n)) d.own = true;
    const twin = Object.entries(S.products).find(([k, z]) => k !== p && norm(z.n) === norm(r.n) && z.u === u); if (twin) { toast(`Продукт «${twin[1].n}, ${u}» уже есть`); return was ? null : { id: twin[0], f: 1 }; }
    if (was && ['n', 'u', 'g', 'shelf', 'off'].every(k => (was[k] || 0) === (d[k] || 0))) return null; if (!needWho()) return null;
    const id = was ? p : uid('p'), m = v => v == null ? v : C.rnd(v * f, 4), fix = {}; if (!was) d.o = 1 + Math.max(0, ...Object.values(S.products).map(z => z.o || 0));
    if (f !== 1) for (const [k, z] of Object.entries(S.dishes)) if (z.items.some(i => i.p === p)) fix[k] = { items: z.items.map(i => i.p === p ? { ...i, s: m(i.s), y: m(i.y) } : i) };
    const e = entry(was ? `Продукт «${was.n}»: ${[was.n !== d.n && `название ${d.n}`, was.u !== d.u && `единица ${was.u} → ${d.u}`, (was.g || 0) !== d.g && d.g && `в одной ${d.g} ${d.gu}`, (was.shelf || 0) !== d.shelf && `срок хранения ${d.shelf || '—'}`, !was.off !== !d.off && (d.off ? 'убран из списков' : 'возвращён в списки')].filter(Boolean).join(', ')}` : `Новый продукт: ${d.n}, ${d.u}`);
    const back = [S.products, S.dishes]; S.products = { ...S.products, [id]: { ...was, ...d } }; S.dishes = { ...S.dishes, ...Object.fromEntries(Object.entries(fix).map(([k, z]) => [k, { ...S.dishes[k], ...z }])) };
    if (!await write(async () => { if (Object.keys(fix).length) await db.doc('ref/dishes').update({ items: fix }); await db.doc('ref/products').update({ items: { [id]: d } }); await e(); }, was ? 'Продукт изменён' : 'Продукт добавлен')) { [S.products, S.dishes] = back; render(); return null; }
    if (f !== 1) for (const z of Object.values(S.days)) if (z.status === 'draft' && (z.over || []).some(o => o.p === p && o.s)) put({ ...z, over: z.over.map(o => o.p === p && o.s ? { ...o, s: m(o.s), y: m(o.y) } : o) });
    return { id, f };
  }
  async function tapHead(k, el) {
    const t = { reqName: 'Название в меню-требовании', vedName: 'Название в ведомости', menuHead: 'Шапка недельного меню', director: 'Директор', nurse: 'Медсестра', cook: 'Старший повар', actName: 'Название сада в акте, без кавычек', actUnion: 'Представитель профкомитета', actParents: 'Председатель родительского комитета' }[k], r = await pop(el, t, fld('v', 'Текст на бланке', Docs.head(S, k))); if (!r || r.v === Docs.head(S, k)) return; if (!needWho()) return;
    S.settings = { ...S.settings, [k]: r.v }; const e = entry(`Бланк, ${t.toLowerCase()}: ${r.v}`); await write(async () => { await db.doc('ref/settings').update({ [k]: r.v }); await e(); }, 'Бланк изменён');
  }
  // Ячейки: мышь, палец, стрелки, Enter или сразу цифра
  function cells(tap) {
    const hit = e => e.target.closest('[data-c]'), run = async (k, chr) => { ST.f = k; await tap(k, chr); const el = $(`[data-c="${CSS.escape(ST.f)}"]`); if (el && !$('#dlg').open) el.focus({ preventScroll: true }); };
    main.onkeydown = e => { const c = hit(e); if (!c) return; if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); return run(c.dataset.c); } if (/^[\d,.]$/.test(e.key) && !e.ctrlKey && !e.metaKey) { e.preventDefault(); return run(c.dataset.c, e.key); }
      const s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!s) return; e.preventDefault(); let tr = c.closest('tr'), n = null; if (!tr) return; if (s[0]) { n = c; do n = s[0] > 0 ? n.nextElementSibling : n.previousElementSibling; while (n && !n.dataset.c); } else while ((tr = s[1] > 0 ? tr.nextElementSibling : tr.previousElementSibling)) { const x = tr.cells[c.cellIndex]; if (x && x.dataset.c) { n = x; break; } } if (n) { n.focus(); n.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } };
    return e => { const c = hit(e); if (c) { run(c.dataset.c); return true; } if (e.target.closest('.paper')) toast('Это печатная часть бланка, она всегда одинаковая'); };
  }

  // ——— меню-требование
  const LAB = { done: 'выдано', paper: 'с бумаги' }, stat = x => { const d = S.days[x]; return LAB[(d || {}).status] || (ids(d).length ? 'заполнено' : C.works(S, x) ? 'пусто' : 'закрыто'); };
  function vDen() {
    const D = cur(), ro = D.status !== 'draft' && !ST.edit, K = calc(D), F = K.F, wk = C.week(S, C.monday(ST.date), ST.date), un0 = C.unknown(S, D.date.slice(0, 7));
    const msgs = ro || (ST.edit && D.status === 'paper') ? C.checkDay(ro ? D : { ...D, lines: F.only ? undefined : F.lines }, S) : K.stop.map(t => ({ lvl: 'bad', text: t }));
    if (ro) for (const [p, v] of Object.entries(D.paper || {})) if (v.price != null && Math.abs(F.price[p] - v.price) > 0.5) msgs.push({ lvl: 'bad', text: `${nm(p)}: на бумаге цена ${C.num(v.price)}, а по накладной ${C.num(F.price[p], 2)} за ${un(p)}` });
    if (D.status === 'draft') { const old = Object.entries(K.all).filter(([p, x]) => S.products[p].shelf && x.end > 0 && x.lots.length && !un0.has(p) && (C.at(D.date) - C.at(x.lots[0].date)) / 864e5 > S.products[p].shelf); if (old.length) msgs.push({ lvl: 'warn', text: `Проверьте срок и используйте первым: ${old.map(([p, x]) => `${nm(p)} ${C.num(x.end)} ${un(p)}`).join(', ')}` }); }
    const act = ro ? `<label class="c"><input type="checkbox" id="signed" ${D.signed ? 'checked' : ''}> Подписанный бланк подшит</label>${F.only ? '' : `<button id="pr" ${D.status === 'done' ? 'class="main"' : ''}>Распечатать</button><button id="pd">Скачать PDF</button><button id="xl">Скачать Excel</button>`}<button id="fix">Исправить</button>`
      : ST.edit ? `<button class="main ${D.status === 'done' && K.stop.length ? 'no' : ''}" id="post">Сохранить исправление</button><button id="undo">Отменить</button>`
        : `<button class="main ${K.stop.some(t => t !== NOKIDS) ? 'no' : ''}" id="post">Провести выдачу</button>${ids(D).length ? '<button id="pr">Распечатать</button><button id="pd">Скачать PDF</button><button id="xl">Скачать Excel</button><button id="none">Очистить день</button>' :'<button id="auto">Составить меню на день</button>'}`;
    main.innerHTML = `<section><div class="bar"><div class="row"><button data-wk="-7" aria-label="Предыдущая неделя">←</button><label class="f" style="width:160px"><input type="date" id="jump" value="${ST.date}" aria-label="Дата"></label><button data-wk="7" aria-label="Следующая неделя">→</button></div>
      <div class="week" style="--n:${wk.length}">${wk.map(x => `<button data-day="${x}" aria-pressed="${x === ST.date}"><span>${WD[C.at(x).getDay()]}</span><span>${short(x)}</span><small>${stat(x)}</small></button>`).join('')}</div></div></section>
      <section><div class="row"><div class="grow"><h2>Меню-требование${D.no ? ` № ${D.no}` : ''} на ${C.ru(ST.date)}</h2><p class="mut">${F.all ? `${C.num(F.all, 2)} сом${F.kids ? `, на ребёнка ${C.num(F.all / F.kids, 2)} сом` : ''}. ` : ''}${ro ? (F.only ? 'Внесены только итоги из ведомости, разбивки по блюдам нет.' : '') : ST.edit ? 'Исправление ещё не сохранено.' : `Заполнено по меню и техкартам. <span id="sv">${jobs.length ? 'Сохраняю…' : ''}</span>`}</p></div>${act}</div>
      ${!msgs.length ? '' : ro ? `<details class="found"><summary>${D.status === 'paper' ? 'Расхождения в бумажном бланке' : 'Проверьте'}: ${msgs.length}</summary><ul class="msgs" id="msgs">${msgs.map(x => li(x)).join('')}</ul></details>` : `<ul class="msgs" id="msgs" style="margin-top:12px">${msgs.map(x => li(x)).join('')}</ul>`}</section>
      <section>${Docs.html.req(F, S, { short: p => !ro && K.short.has(p), need: !ro })}<p class="mut" style="margin-top:8px">Чтобы исправить, нажмите на ячейку. В ячейке сверху — на всех, снизу — на одного.</p></section>`;
    const cell = cells(tapReq); main.oninput = null;
    main.onchange = e => { const t = e.target; if (t.id === 'jump' && t.value && leave()) { open(t.value); render(); }
      if (t.id === 'signed') { if (!needWho()) return t.checked = !t.checked; const on = t.checked, d = { ...clone(S.days[ST.date]), signed: on }; put(d, entry(`${C.ru(ST.date)}: ${on ? 'отмечено, что подписанный бланк подшит' : 'снята отметка о подписанном бланке'}`, '', ST.date.slice(0, 7))); } };
    main.onclick = async e => { const b = e.target.closest('button'); if (!b) return cell(e); const x = b.dataset;
      if (x.day || x.wk) { if (leave()) { open(x.day || C.plus(ST.date, +x.wk)); render(); } }
      else if (b.id === 'auto') { autoplan([ST.date]); render(); }
      else if (b.id === 'none') { if (await pop(b, `Очистить ${short(ST.date)}?`, '<p>Блюда этого дня уберутся, выдачи не будет. Так отмечают день, когда сад не работал.</p>', { ok: 'Очистить' })) { const d = cur(); d.meals = none(); delete d.over; delete d.cols; put(d); render(); } }
      else if (b.id === 'pr') Print.print(Docs.html.req(F, S), `Меню-требование ${C.ru(ST.date)}`, D.status === 'draft');
      else if (b.id === 'pd') topdf(b, [{ html: Docs.html.req(F, S), draft: D.status === 'draft' }], `Меню-требование ${C.ru(ST.date)}`);
      else if (b.id === 'xl') excel(b, () => Excel.day(cur(), S), `Меню-требование ${C.ru(ST.date)}.xlsx`);
      else if (b.id === 'fix') begin(); else if (b.id === 'undo') { open(ST.date); render(); } else if (b.id === 'again') pump(); else if (b.id === 'post') post(); };
  }
  // В этот день склад уже пересчитали: до или после него взяли или привезли продукты, знает только человек
  async function versus(date, ps, saw, text) {
    const cs = Object.entries(S.counts).filter(([, c]) => c.date === date && !saw(c) && ps.some(p => p in c.items)); if (!cs.length) return [];
    const r = await pop(null, `${short(date)} склад уже пересчитали`, `<p>${text}</p>`, { ok: 'После пересчёта', more: '<button value="was">До пересчёта</button>' }); return r && (r.act === 'was' ? cs : []);
  }
  const invOn = date => Object.keys(S.invoices).filter(k => S.invoices[k].date === date);
  const seeing = (cs, add) => { const z = Object.fromEntries(cs.map(([id, c]) => { const s = c.seen || { day: false, inv: invOn(c.date) }; return [id, { ...c, seen: { ...s, ...add(s) } }]; })); S.counts = { ...S.counts, ...z }; return async () => { for (const [id, c] of Object.entries(z)) await db.doc('counts/' + id).set(c); }; };
  const leave = () => { if (!ST.edit || !diff(S.days[ST.date], seal(ST.D)).length || ST.warned === ST.date) { ST.warned = null; return true; } ST.warned = ST.date; toast('Исправление не сохранено. Нажмите ещё раз, чтобы уйти без сохранения'); return false; };
  // Единственное, что нужно вписать каждый день, — число детей
  const kidsForm = D => { const k = D.kids || {}; return `<div class="fields three">${fld('s', 'Дети, сад', k.s || '', 'inputmode="numeric"')}${fld('y', 'Дети, ясли', k.y || '', 'inputmode="numeric"')}${fld('w', 'Сотрудники', D.staff || '', 'inputmode="numeric"')}</div>`; }, setKids = (D, r) => { const n = x => Math.max(0, Math.round(val(x) || 0)); D.kids = { s: n(r.s), y: n(r.y) }; D.staff = n(r.w); D.set = true; D.at = new Date().toISOString(); };
  async function post() {
    if (!needWho()) return; const D = cur(), was = S.days[D.date], had = S.counts; let more = null; const no = t => { toast(t); const m = $('#msgs'); if (m) m.scrollIntoView({ block: 'center' }); };
    if (D.status === 'draft') { const s = calc(D).stop.filter(t => t !== NOKIDS); if (s.length) return no(s[0]); const r = await pop($('#post'), `Сколько детей ${C.ru(D.date).slice(0, 5)}`, kidsForm(D), { ok: 'Провести выдачу' }); if (!r) return; setKids(D, r); S.days = { ...S.days, [D.date]: D };
      const c = await versus(D.date, Object.keys(C.total(C.build(D, S))), c => C.sawDay(c, was), 'Продукты на этот день взяли со склада до пересчёта или после него?'); if (!c) return keep(D); if (c.length) more = seeing(c, () => ({ day: true }));
      if (calc(D).stop.length) { S.counts = had; keep(D); return no(calc(D).stop[0]); } }
    const K = calc(D); if (D.status !== 'paper' && K.stop.length) return no(K.stop[0]); const d = seal(D);
    if (ST.edit) { const ch = diff(was, d); if (!ch.length) { open(D.date); render(); return toast('Ничего не изменилось'); } d.signed = false; put(d, entry(`${C.ru(d.date)}: исправлено. ${ch.join('; ')}`, ST.reason, d.date.slice(0, 7))); toast('Исправлено. Подшейте новый подписанный бланк'); }
    else { d.status = 'done'; if (!d.no) d.no = 1 + Math.max(0, ...Object.values(S.days).filter(x => x.date.slice(0, 4) === d.date.slice(0, 4)).map(x => x.no || 0)); const e = entry(`${C.ru(d.date)}: проведена выдача, требование № ${d.no}, детей ${kidsOf(d)}`, '', d.date.slice(0, 7)); put(d, more ? async () => { await more(); await e(); } : e); toast('Выдача проведена, склад и ведомость обновлены'); }
    open(d.date); render();
  }

  // ——— недельное меню
  const blanks = a => a.filter(x => x >= (Object.values(S.days).some(z => z.status !== 'draft') ? '' : S.settings.start || '') && (x >= today() || a[a.length - 1] < today()) && C.works(S, x) && !ids(S.days[x]).length && !LAB[(S.days[x] || {}).status]);
  // Меню составляет программа; при «заново» прежние блюда этих дней не повторяются
  function autoplan(dates, redo) {
    const avoid = {}, days = { ...S.days }; if (redo) for (const x of dates) { avoid[x] = ids(S.days[x]); delete days[x]; }
    const P = C.plan(dates, { ...S, days }, x => ({ ...fresh(x), ...(S.days[x] ? { kids: S.days[x].kids, staff: S.days[x].staff } : {}) }), avoid);
    for (const x of dates) { const d = clone(S.days[x] || fresh(x)); d.meals = P[x]; delete d.over; delete d.cols; put(d); }
  }
  async function askPlan(wk, el) {
    const month = []; for (let x = wk[0]; x <= C.monthEnd(wk[wk.length - 1].slice(0, 7)); x = C.plus(x, 1)) month.push(x);
    const a = blanks(wk), m = blanks(month), redo = wk.filter(x => ids(S.days[x]).length && S.days[x].status === 'draft'), last = a.filter(like);
    const opts = [a.length && ['week', `На эту неделю, пустых дней: ${a.length}`], m.length > a.length && ['month', `До конца месяца, пустых дней: ${m.length}`], redo.length && ['redo', `Эту неделю заново, другие блюда: ${redo.length} дн.`], last.length && ['like', 'Повторить прошлую неделю']].filter(Boolean);
    if (!opts.length) return toast('На этой неделе всё уже составлено или проведено');
    const r = await pop(el, 'Составить меню', `<label class="f">На какие дни<select name="w" id="e-w">${opts.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label><p class="mut">Блюда берутся из техкарт: в привычном порядке, без повторов рядом и сначала из того, что есть на складе. Праздники пропускаются.</p>`, { ok: 'Составить' });
    if (!r) return; const dates = { week: a, month: m, redo, like: last }[r.w]; if (r.w === 'like') for (const x of dates) put({ ...clone(S.days[x] || fresh(x)), meals: like(x) }); else autoplan(dates, r.w === 'redo'); render(); toast(`Составлено дней: ${dates.length}`);
  }
  function vMenu() {
    const mon = C.monday(ST.date), M = Docs.menu(mon, S), wk = M.days.map(x => x.date), empty = blanks(wk), buy = C.order(S, today()).rows.length;
    main.innerHTML = `<section><div class="row"><button data-wk="-7" aria-label="Предыдущая неделя">←</button><h2 class="grow">Меню на ${short(wk[0])} – ${C.ru(wk[wk.length - 1])}</h2><button data-wk="7" aria-label="Следующая неделя">→</button>${mon === C.monday(today()) ? '' : '<button id="now">Эта неделя</button>'}</div>
      <div class="row" style="margin-top:12px"><p class="mut grow">Программа составит меню сама, медсестра проверит. Чтобы заменить блюдо, нажмите на клетку; чтобы изменить приём пищи или время — на его название. Требования заполнятся по этому меню. <span id="sv">${jobs.length ? 'Сохраняю…' : ''}</span></p><button id="auto" ${empty.length ? 'class="main"' : ''}>Составить меню</button><button id="pr" ${empty.length ? '' : 'class="main"'}>Распечатать</button><button id="pd">Скачать PDF</button><button id="xl">Скачать Excel</button></div></section>
      <section>${Docs.html.menu(M, S)}</section>
      <section><h3 style="margin-bottom:8px">Требования на эту неделю</h3><div class="list">${wk.map(x => { const d = S.days[x]; if (!ids(d).length) return `<button data-day="${x}"><span><b>${WD[C.at(x).getDay()]} ${short(x)}</b> <span class="mut">${LAB[(d || {}).status] || (C.works(S, x) ? 'меню не составлено' : 'сад закрыт')}</span></span></button>`; const K = calc(d), bad = d.status === 'draft' ? K.stop : []; return `<button data-day="${x}"><span><b>${WD[C.at(x).getDay()]} ${short(x)}</b> <span class="mut">${LAB[d.status] || (bad.length ? '' : 'готово к выдаче')}</span>${bad.length ? `<br><span class="red" style="font-size:14px">${esc(bad.join('. '))}</span>` : ''}</span><span class="n">${C.num(K.F.all, 2)} сом</span></button>`; }).join('')}</div>${buy ? `<p style="margin-top:12px">На составленное меню не хватает продуктов: ${buy}. <button class="txt" id="buy">Открыть заявку поставщику</button></p>` : ''}</section>`;
    const cell = cells(tapMenu); main.oninput = main.onchange = null;
    main.onclick = e => { const b = e.target.closest('button'); if (!b) return cell(e); const x = b.dataset;
      if (x.wk) { if (leave()) { open(C.plus(ST.date, +x.wk)); render(); } } else if (x.day) { if (leave()) { open(x.day); go('den'); } } else if (b.id === 'again') pump();
      else if (/^(pr|pd|xl)$/.test(b.id)) { if (!wk.some(x => ids(S.days[x]).length)) return toast('Меню на эту неделю ещё пустое'); if (b.id === 'pr') Print.print(Docs.html.menu(M, S), `Меню ${C.ru(mon)}`); else if (b.id === 'pd') topdf(b, [{ html: Docs.html.menu(M, S) }], `Меню ${C.ru(mon)}`); else excel(b, () => Excel.week(mon, S), `Меню ${C.ru(mon)}.xlsx`); }
      else if (b.id === 'now') { if (leave()) { open(today()); render(); } } else if (b.id === 'auto') askPlan(wk, b); else if (b.id === 'buy') go('sklad'); };
  }
  async function tapMenu(key) {
    const [t, date, m] = key.split('|'), el = $(`[data-c="${CSS.escape(key)}"]`); if (t === 'h') return tapHead(date, el); if (t === 'day') { if (leave()) { open(date); go('den'); } return; }
    if (t === 'meal') return tapMeal(date, el);
    const D = clone(S.days[date] || fresh(date));
    if (D.status !== 'draft') { const r = await pop(el, `${WD[C.at(date).getDay()]} ${short(date)}`, '<p>День уже проведён. Блюда меняют в самом требовании, с указанием причины.</p>', { ok: null, more: '<button class="main" value="go">Открыть требование</button>' }); if (r) { open(date); go('den'); } return; }
    const list = [...(D.meals[m] || [])], draw = () => `<div class="chips">${list.map((d, i) => `<span class="chip">${esc((S.dishes[d] || { n: d }).n)}<button type="button" data-x="${i}" aria-label="Убрать">×</button></span>`).join('') || '<span class="mut">Блюд пока нет</span>'}</div><label class="f">Добавить блюдо<select id="e-add"><option value="">выбрать…</option>${dishOpt(m, { ...D, meals: { ...D.meals, [m]: list } })}</select></label>`;
    const r = await pop(el, `${mealName(m)}, ${WD[C.at(date).getDay()]} ${short(date)}`, `<div id="e-l" class="ed">${draw()}</div>`, { more: '<button value="new" formnovalidate>Новая техкарта</button>', change: e => { if (e.target.id === 'e-add' && e.target.value) { list.push(e.target.value); $('#e-l').innerHTML = draw(); $('#e-add').focus(); } }, click: e => { const b = e.target.closest('[data-x]'); if (b) { list.splice(+b.dataset.x, 1); $('#e-l').innerHTML = draw(); } } });
    if (!r) return; if (JSON.stringify(list) !== JSON.stringify(D.meals[m] || [])) { D.meals[m] = list; if (D.over) D.over = D.over.filter(o => o.m !== m || list.includes(o.d)); put(D); } if (r.act === 'new') { ST.dish = newDish(m); return go('tehkarty'); } render();
  }

  // ——— приёмы пищи и рабочие дни: у каждого сада свои
  const later = f => Object.values(S.days).filter(d => d.status === 'draft' && d.date >= today() && f(d)).map(d => d.date).sort(), days3 = a => a.slice(0, 3).map(short).join(', ') + (a.length > 3 ? ` и ещё ${a.length - 3}` : '');
  async function tapMeal(k, el) {
    const all = C.everyMeal(S), i = all.findIndex(x => x.k === k), x = all[i] || { k: uid('m'), n: '', kg: '', ru: '', time: '', rows: 3, set: [] }, isNew = i < 0 || !!x.off, lang = S.settings.menuLang === 'ru' ? 'ru' : 'kg', on = all.filter(y => !y.off && y.k !== x.k), prev = (i < 0 ? on : all.slice(0, i).filter(y => !y.off)).slice(-1)[0];
    const r = await pop(el, isNew ? (x.n ? `Добавить: ${cap(x.n)}` : 'Новый приём пищи') : cap(x.n), `${fld('n', 'Название в требовании', x.n, 'required')}${fld('m', `Название в меню, ${lang === 'ru' ? 'на русском' : 'на кыргызском'}`, x[lang])}<div class="fields two">${fld('t', 'Время', x.time)}${fld('r', 'Строк под блюда', x.rows, 'inputmode="numeric"')}</div>
      <label class="f">Место на бланке<select name="a" id="e-a"><option value="">первым</option>${on.map(y => `<option value="${esc(y.k)}" ${prev && prev.k === y.k ? 'selected' : ''}>после: ${esc(cap(y.n))}</option>`).join('')}</select></label>
      <fieldset><legend>Что ставить, когда меню составляет программа</legend>${KIND.map(([c, t]) => `<label class="c"><input type="checkbox" name="c-${c}" ${(x.set || []).includes(c) ? 'checked' : ''}> ${t}</label>`).join('')}</fieldset>`, { ok: isNew ? 'Добавить' : 'Сохранить', more: isNew ? '' : '<button value="del" formnovalidate>Убрать приём</button>' });
    if (!r) return; if (r.act === 'del') {
      if (!on.length) return toast('Хотя бы один приём пищи нужен'); if (!needWho()) return; const a = later(d => (d.meals[x.k] || []).length);
      if (!await pop(el, `Убрать «${cap(x.n)}»?`, `<p>${a.length ? `В составленном меню его блюда уберутся: ${days3(a)}. ` : ''}В проведённых требованиях он останется.</p>`, { ok: 'Убрать' })) return;
      for (const t of a) { const d = clone(S.days[t]); d.meals[x.k] = []; if (d.over) d.over = d.over.filter(o => o.m !== x.k); put(d); } return setup({ meals: all.map(y => y.k === x.k ? { ...y, off: true } : y) }, `Приём пищи убран: ${cap(x.n)}`);
    }
    if (!r.n) return toast('Впишите название'); if (on.some(y => y.n.toLowerCase() === r.n.toLowerCase())) return toast('Такой приём пищи уже есть');
    const y = { ...x, n: r.n, [lang]: r.m || cap(r.n), time: r.t, rows: Math.min(12, Math.max(1, Math.round(val(r.r)) || 3)), set: C.COURSE.filter(c => r['c-' + c]) }; delete y.off; for (const l of ['kg', 'ru']) y[l] = y[l] || cap(r.n);
    // место не меняли — строка остаётся где была; новый приём после последнего встаёт в самый конец, за убранными
    const rest = all.filter(z => z.k !== x.k); rest.splice(i >= 0 && r.a === (prev ? prev.k : '') ? i : !r.a ? 0 : i < 0 && r.a === on[on.length - 1].k ? rest.length : rest.findIndex(z => z.k === r.a) + 1, 0, y); if (JSON.stringify(rest) === JSON.stringify(all) || !needWho()) return;
    await setup({ meals: rest }, `Приём пищи ${isNew ? 'добавлен' : 'изменён'}: ${cap(y.n)}${y.time ? ', ' + y.time : ''}`);
    const a = isNew && y.set.length ? later(d => ids(d).length && !(d.meals[y.k] || []).length) : []; if (!a.length || !await pop(null, `Составить «${cap(y.n)}» на готовые дни?`, `<p>Меню уже есть на ${days3(a)}. Программа добавит только этот приём, остальные блюда не изменятся.</p>`, { ok: 'Составить' })) return;
    const P = C.plan(a, S, t => S.days[t], {}, y.k); for (const t of a) { const d = clone(S.days[t]); d.meals[y.k] = P[t][y.k]; put(d); } render(); toast(`Дополнено дней: ${a.length}`);
  }
  // Меняют рабочую неделю или праздники: с дней, которые стали закрытыми, меню предлагается убрать
  async function setDays(d, what) {
    if (!needWho()) return render(); const was = later(x => ids(x).length && C.works(S, x.date)); await setup(d, what); const a = was.filter(x => !C.works(S, x));
    if (a.length && await pop(null, 'Убрать меню с закрытых дней?', `<p>Меню уже составлено на ${days3(a)}.</p>`, { ok: 'Убрать' })) { for (const t of a) { const x = clone(S.days[t]); x.meals = none(); delete x.over; delete x.cols; put(x); } render(); }
  }
  const dayText = h => h.length > 5 ? C.ru(h) : `${+h.slice(3)} ${MG[+h.slice(0, 2) - 1]}`;
  function daysCard() {
    const M = C.meals(S), w = C.workWeek(S), kinds = Object.fromEntries(KIND), chips = (a, k) => a.map(h => `<span class="chip">${dayText(h)}<button type="button" data-rmday="${k}|${h}" aria-label="Убрать ${dayText(h)}">×</button></span>`).join(''), work = [...(S.settings.work || [])].sort();
    return `<section><h2>Приёмы пищи</h2><p class="mut" style="margin:6px 0 12px">Так они стоят в меню и в требовании. Нажмите, чтобы изменить название, время, порядок и блюда или убрать.</p><div class="list">${M.map(x => `<button data-meal="${esc(x.k)}"><span><b>${esc(cap(x.n))}</b> <span class="mut">${esc(x.time)}</span><br><span class="mut">${(x.set || []).length ? `программа ставит: ${x.set.map(c => (kinds[c] || c).toLowerCase()).join(', ')}` : 'блюда вписывает медсестра'}</span></span><span class="n">Изменить</span></button>`).join('')}</div><div class="row" style="margin-top:12px"><span class="mut">Добавить:</span>${C.everyMeal(S).filter(x => x.off).map(x => `<button data-meal="${esc(x.k)}">${esc(cap(x.n))}</button>`).join('')}<button data-meal="">Другой…</button></div></section>
      <section><h2>Рабочие дни</h2><p class="mut" style="margin:6px 0 12px">На эти дни составляется меню, они же стоят в недельном бланке.</p><div class="week seven">${[1, 2, 3, 4, 5, 6, 7].map(n => `<button data-wd="${n}" aria-pressed="${w.includes(n)}" aria-label="${DAY[n % 7]}"><span>${WD[n % 7]}</span></button>`).join('')}</div>
      <h3 style="margin:18px 0 8px">Праздники и закрытые дни</h3><div class="chips">${chips([...C.daysOff(S)].sort((a, b) => a.slice(-5) < b.slice(-5) ? -1 : 1), 'hol') || '<span class="mut">Нет</span>'}</div>${work.length ? `<h3 style="margin:18px 0 8px">Рабочие выходные</h3><div class="chips">${chips(work, 'work')}</div>` : ''}<div class="row" style="margin-top:12px"><button id="addday">Добавить дату</button></div></section>`;
  }
  // Нажатия в разделах «Приёмы пищи» и «Рабочие дни»; true — нажатие разобрано
  function tapDays(e) {
    const b = e.target.closest('button'), x = b && b.dataset; if (!b) return false;
    if (x.meal != null) tapMeal(x.meal, b);
    else if (x.wd) { const n = +x.wd, w = C.workWeek(S), to = w.includes(n) ? w.filter(y => y !== n) : [...w, n].sort(); if (!to.length) toast('Хотя бы один рабочий день нужен'); else setDays({ week: to }, `Рабочие дни: ${to.map(y => WD[y % 7]).join(', ')}`); }
    else if (x.rmday) { const [k, h] = x.rmday.split('|'), a = k === 'hol' ? C.daysOff(S) : S.settings.work || []; setDays({ [k]: a.filter(y => y !== h) }, `${k === 'hol' ? 'Больше не закрытый день' : 'Больше не рабочий выходной'}: ${dayText(h)}`); }
    else if (b.id === 'addday') pop(b, 'Особый день', `${fld('d', 'Дата', '', 'required type="date"')}<label class="f">В этот день<select name="k" id="e-k"><option value="once">сад закрыт</option><option value="year">сад закрыт каждый год</option><option value="work">сад работает, хотя это выходной</option></select></label>`, { ok: 'Добавить' }).then(r => {
      if (!r || !/^20\d\d-\d\d-\d\d$/.test(r.d)) return; const h = r.k === 'year' ? r.d.slice(5) : r.d, hol = C.daysOff(S), work = S.settings.work || [], add = (a, v) => [...a.filter(y => y !== v), v];
      if (r.k === 'work') setDays({ work: add(work, h), hol: hol.filter(y => y !== h) }, `Рабочий выходной: ${dayText(h)}`); else setDays({ hol: add(hol, h), work: work.filter(y => y !== r.d) }, `Сад закрыт: ${dayText(h)}${r.k === 'year' ? ', каждый год' : ''}`); });
    else return false; return true;
  }

  // ——— накладные
  const invSum = i => i.lines.reduce((a, l) => a + (+l.sum || 0), 0);
  function vNak() {
    if (ST.inv) return vInv();
    const list = Object.entries(S.invoices).sort((a, b) => a[1].date < b[1].date ? 1 : -1);
    main.innerHTML = `<section><div class="row"><h2 class="grow">Накладные</h2><label><input type="file" id="pdf" accept="application/pdf,.pdf" multiple><span class="btn" style="background:var(--yel);color:#1a1a1a;border-color:var(--yel);font-weight:600">Внести из PDF</span></label><button id="new">Внести вручную</button></div>
      <p class="mut" style="margin:6px 0 14px">Выберите PDF от поставщика, строки заполнятся сами. Можно выбрать несколько файлов сразу. Сверьте количество с тем, что привезли, и сохраните.</p>
      <div class="list">${list.map(([id, i]) => { const c = C.checkInvoice(i, S).length; return `<button data-inv="${esc(id)}"><span><b>${i.no ? '№ ' + esc(i.no) : 'Без номера'}</b> ${i.noDay ? 'за ' + Excel.mname(i.date.slice(0, 7)) : 'от ' + C.ru(i.date)}<br><span class="mut">${i.lines.length} строк${c ? `, <span class="red">замечаний: ${c}</span>` : ', без замечаний'}</span></span><b class="n">${C.num(invSum(i), 2)} сом</b></button>`; }).join('') || '<p class="load mut">Накладных пока нет</p>'}</div></section>`;
    main.oninput = null; main.onchange = e => { if (e.target.id === 'pdf' && e.target.files.length) { const a = [...e.target.files], d = a.filter(isPdf); if (d.length < a.length) toast('Нужен файл PDF'); else pdf(d[0], d.slice(1)); } };
    main.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'new') ST.inv = { id: uid('i'), isNew: true, edit: true, data: { no: '', date: today(), basis: '', sup: '', total: null, lines: [blank()] } }; else if (b.dataset.inv) ST.inv = { id: b.dataset.inv, edit: false, data: clone(S.invoices[b.dataset.inv]) }; render(); scrollTo(0, 0); };
  }
  const blank = () => ({ p: '', name: '', unit: 'Килограмм', qty: 0, price: 0, sum: 0, k: 1, auto: true });
  // Товар уже приходил под таким названием: берём прежний продукт и пересчёт единиц
  const norm = x => String(x || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-яңөү0-9]+/g, ' ').trim();
  function known(name, unit) { const k = norm(name); if (!k) return null; const a = Object.values(S.invoices).sort((x, y) => x.date < y.date ? 1 : -1).flatMap(i => i.lines).filter(l => l.p && S.products[l.p] && norm(l.name) === k), o = a.find(l => norm(l.unit) === norm(unit)); return o ? { p: o.p, k: o.k, same: true } : a[0] ? { p: a[0].p } : null; }
  // Прочитанное → черновик накладной, который человек сверяет и сохраняет
  function draft(r, photo, src, note, rest) {
    const ls = (Array.isArray(r.lines) ? r.lines : []).map(l => { const o = known(l.name, l.unit), x = { p: o ? o.p : S.products[l.p] ? l.p : '', name: String(l.name || ''), unit: String(l.unit || ''), qty: val(l.qty) || 0, price: val(l.price) || 0, sum: val(l.sum) || 0, k: o && o.same ? o.k || 1 : val(l.k) > 0 ? val(l.k) : 1 }; if (x.k === 1) x.k = C.inOne(x.unit, S.products[x.p]) || 1;
      if (!x.sum && x.qty && x.price) { x.sum = C.rnd(x.qty * x.price, 2); x.calc = 'sum'; } else if (!x.price && x.qty && x.sum) { x.price = C.rnd(x.sum / x.qty, 4); x.calc = 'price'; } return x; });
    const ok = /^\d{4}-\d\d-\d\d$/.test(r.date || ''); ST.inv = { id: uid('i'), isNew: true, edit: true, photo, note, rest, read: ls.length, data: { no: String(r.no || ''), date: ok ? r.date : today(), noDay: !ok, sup: String(r.sup || ''), basis: String(r.basis || ''), total: val(r.total), lines: ls.length ? ls : [blank()], src } };
  }
  const isPdf = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '');
  // Текст PDF читается здесь же, на странице. Если внутри снимок листа, строки вписывают вручную, глядя на него
  async function pdf(f, rest) {
    main.onclick = main.onchange = main.oninput = null; main.innerHTML = '<div class="load"><h2>Читаю PDF</h2><p class="mut" style="margin:10px 0">Обычно это несколько секунд.</p></div>';
    try {
      const pages = await Pdf.open(f), t = [], pic = []; for (const p of pages) t.push(await Pdf.words(p));
      const r = Pdf.parse(t); for (const p of pages) pic.push(await Pdf.picture(p)); pages.close();
      const n = r.lines.length; draft({ ...r, lines: r.lines.map(l => { const p = Pdf.match(l.name, S.products); return { ...l, p, k: Pdf.pack(l.name, l.unit, (S.products[p] || {}).u) }; }) }, pic, 'PDF', n ? `Из PDF прочитано строк: ${n}. Сверьте количество с тем, что привезли.${r.pay ? ` Цены внесены без НДС, к оплате с НДС ${C.num(r.pay, 2)} сом.` : ''}` : 'В этом PDF снимок листа, а не текст, прочитать его нельзя. Впишите строки вручную, документ показан ниже.', rest);
    } catch (e) { console.error(e); toast({ password: 'PDF закрыт паролем, попросите файл без пароля', long: 'В файле больше 10 страниц, выберите только накладную', lib: 'Нет связи, попробуйте ещё раз' }[e && e.code] || 'Этот PDF не открылся, попросите прислать его ещё раз'); }
    render(); scrollTo(0, 0);
  }
  function vInv() {
    const V = ST.inv, i = V.data, ro = !V.edit, doc = V.photo ? `<section ${V.read === 0 ? 'class="scan"' : ''}><details ${V.read === 0 ? 'open' : ''}><summary>Показать документ</summary>${(V.urls = V.urls || V.photo.map(b => URL.createObjectURL(b))).map(u => `<img src="${u}" alt="Страница документа" style="width:100%;border-radius:14px;margin-top:12px">`).join('')}</details></section>` : '';
    const opt = l => `<option value="">— выбрать —</option>${prods(l.p).map(([p, x]) => `<option value="${p}" ${p === l.p ? 'selected' : ''}>${esc(x.n)}, ${esc(x.u)}</option>`).join('')}<option value="+">+ новый продукт</option>`, FULL = { 'кг': 'Килограмм', 'л': 'Литр', 'шт': 'Штука' };
    main.innerHTML = `<section><button class="txt" id="back">← Все накладные</button><h2 style="margin:6px 0 14px">${V.isNew ? 'Новая накладная' : 'Накладная'}</h2>${V.note || (V.rest || []).length ? `<p class="mut" style="margin:-8px 0 14px">${esc(V.note || '')}${(V.rest || []).length ? ` Ещё файлов в очереди: ${V.rest.length}.` : ''}</p>` : ''}
      <div class="fields">${[['no', 'Номер'], ['date', 'Дата поставки', 'date'], ['sup', 'Поставщик'], ['basis', 'Договор или счёт-фактура'], ['total', 'Итог на бумаге']].map(([k, t, y]) => `<label class="f">${t}<input id="h-${k}" data-h="${k}" ${y ? `type="${y}"` : ''} ${ro ? 'readonly' : ''} value="${k === 'date' && i.noDay ? '' : esc(k === 'total' && i.total != null ? i.total : i[k] || '')}"></label>`).join('')}</div></section>
      <section id="chk"></section>
      ${V.read === 0 ? doc : ''}
      <section>${ro ? `<div class="scroll"><table><thead><tr><th class="name">Товар</th><th>Ед.</th><th class="n">Кол-во</th><th class="n">Цена</th><th class="n">Сумма</th></tr></thead><tbody>${i.lines.map(l => `<tr><td class="name">${esc(l.name)}<small>на склад: ${esc(nm(l.p))}${l.k && l.k !== 1 ? `, ${C.num(l.qty * l.k)} ${esc(un(l.p))}` : ''}</small></td><td>${esc(l.unit)}</td><td class="n">${C.num(l.qty)}</td><td class="n">${C.num(l.price, 2)}</td><td class="n">${C.num(l.sum, 2)}</td></tr>`).join('')}</tbody></table></div>`
        : i.lines.map((l, n) => `<div class="line"><label class="f w">Товар как на бумаге<input id="l-${n}-name" data-l="${n},name" value="${esc(l.name)}"></label><label class="f h">Продукт на складе<select id="l-${n}-p" data-l="${n},p">${opt(l)}</select>${l.p ? `<button type="button" class="txt" data-prod="${esc(l.p)}">учёт: ${esc(un(l.p))}, изменить</button>` : ''}</label><label class="f h">Ед. на бумаге<input id="l-${n}-unit" data-l="${n},unit" value="${esc(l.unit)}"></label>${[['qty', 'Кол-во'], ['price', 'Цена'], ['sum', 'Сумма'], ['k', 'В 1 ед.']].map(([k, t]) => `<label class="f">${t}<input id="l-${n}-${k}" data-l="${n},${k}" inputmode="decimal" value="${l[k] || ''}"></label>`).join('')}<button class="txt" data-rm="${n}" aria-label="Убрать строку">Убрать</button></div>`).join('') + '<div class="row" style="margin-top:12px"><button id="addl">Добавить строку</button><span class="mut">«В 1 ед.» — сколько единиц учёта в одной единице накладной. Учёт в кг, а привезли пачки по 100 г: 0,1.</span></div>'}</section>
      ${V.read === 0 ? '' : doc}
      ${(i.photos || []).length ? `<section><h3>Документ</h3><div class="row">${i.photos.map(p => `<a data-pic="${esc(p)}" target="_blank" rel="noopener"><img alt="Страница накладной" style="height:160px;border-radius:14px"></a>`).join('')}</div></section>` : ''}
      <div class="row ${ro ? '' : 'stick'}" style="margin-top:20px">${ro ? '<button id="fixi">Исправить</button>' : '<button class="main" id="savei" data-w>Сохранить накладную</button><button id="undoi">Отменить</button>'}<b class="end n" id="isum"></b></div>`;
    const chk = () => { const c = C.checkInvoice(i, S), sum = invSum(i), twin = V.isNew && Object.values(S.invoices).find(x => x.date === i.date && ((i.no && String(x.no) === String(i.no)) || (sum && x.lines.length === i.lines.length && Math.abs(invSum(x) - sum) < .01))); if (twin) c.unshift({ lvl: 'bad', text: `похоже, эта накладная уже внесена: ${twin.no ? '№ ' + twin.no + ' ' : ''}от ${C.ru(twin.date)}` }); $('#chk').innerHTML = `<ul class="msgs">${c.map(x => li(x)).join('') || '<li class="good">Суммы и единицы сходятся</li>'}</ul>`; $('#isum').textContent = C.num(invSum(i), 2) + ' сом'; }; chk();
    main.oninput = e => { const t = e.target; if (t.dataset.h) { const k = t.dataset.h; i[k] = k === 'total' ? val(t.value) : t.value; if (k === 'date') { i.noDay = !t.value; if (!t.value) i.date = today(); } chk(); }
      if (t.dataset.l) { const [n, k] = t.dataset.l.split(','), l = i.lines[n]; if (k === 'p') return; l[k] = ['name', 'unit'].includes(k) ? t.value : pos(t.value) || 0; if (k === 'name' && !l.p) { const o = known(l.name, l.unit); if (o) { l.p = o.p; if (o.same && o.k) { l.k = o.k; $(`#l-${n}-k`).value = o.k; } $(`#l-${n}-p`).value = o.p; } } if (k === 'unit' && (l.k || 1) === 1) { const z = C.inOne(l.unit, S.products[l.p]); if (z && z !== 1) { l.k = z; $(`#l-${n}-k`).value = z; } } if (k === 'price' || k === 'sum') delete l.calc; if (k === 'k' && !l.k) l.k = 1; if (k === 'sum') l.auto = false; if (l.auto && (k === 'qty' || k === 'price')) { l.sum = C.rnd(l.qty * l.price, 2); $(`#l-${n}-sum`).value = l.sum || ''; } chk(); } };
    main.onchange = async e => { const t = e.target; if (!t.dataset.l || !t.dataset.l.endsWith(',p')) return; const l = i.lines[+t.dataset.l.split(',')[0]];
      const set = p => { l.p = p; if (!p) return; if (!l.name) l.name = nm(p); if (l.auto && !l.qty && l.unit === 'Килограмм') l.unit = FULL[un(p)] || (UNITS.find(a => a[0] === un(p)) || [0, un(p)])[1]; if ((l.k || 1) === 1) l.k = C.inOne(l.unit, S.products[p]) || 1; };
      if (t.value !== '+') { set(t.value); return render(); }
      const r = await tapProd('', t, l.name); if (r) set(r.id); render(); };
    main.onclick = async e => { const b = e.target.closest('button') || (ro && e.target.closest('[data-h],tbody tr') && $('#fixi')); if (!b) return; if (b.dataset.prod) { if (await tapProd(b.dataset.prod, b)) { for (const l of i.lines) if (l.p === b.dataset.prod && (l.k || 1) === 1) l.k = C.inOne(l.unit, S.products[l.p]) || 1; render(); } return; }
      if (b.id === 'back' || b.id === 'undoi') { ST.inv = null; render(); } else if (b.id === 'addl') { i.lines.push(blank()); render(); } else if (b.dataset.rm) { i.lines.splice(+b.dataset.rm, 1); render(); }
      else if (b.id === 'fixi') { if (!needWho()) return; const r = await askWhy('Исправить накладную'); if (r) { V.edit = true; V.reason = r.why; render(); } }
      else if (b.id === 'savei') { if (!needWho()) return; if (!i.lines.length || i.lines.some(l => !l.p)) return toast('Выберите продукт на складе в каждой строке'); const d = clone(i); d.lines.forEach(l => delete l.auto); d.by = $('#who').value.trim(); const was = S.invoices[V.id]; let lost = false, more = null;
        if (!was || was.date !== d.date) { const c = await versus(d.date, d.lines.map(l => l.p), c => C.sawInv(c, V.id), 'Эти продукты привезли до пересчёта или после него? До — значит, они уже лежали на складе, когда вы его считали.'); if (!c) return; if (c.length) more = seeing(c, s => ({ inv: [...(s.inv || []), V.id] })); }
        const ch = was ? [...['no', 'date', 'sup', 'basis', 'total'].filter(k => String(was[k] || '') !== String(d[k] || '')).map(k => ({ no: 'номер', date: 'дата', sup: 'поставщик', basis: 'основание', total: 'итог' }[k] + ` ${was[k] || '—'} → ${d[k] || '—'}`)), ...d.lines.flatMap((l, n) => { const o = was.lines[n]; return !o ? [`добавлено: ${l.name}`] : ['name', 'unit', 'p', 'qty', 'price', 'sum', 'k'].filter(k => String(o[k] || '') !== String(l[k] || '')).map(k => `${o.name}: ${o[k] || '—'} → ${l[k] || '—'}`); }), ...(was.lines.length > d.lines.length ? [`убрано строк: ${was.lines.length - d.lines.length}`] : [])] : [];
        if (await write(async () => { if (V.photo && assets) try { d.photos = []; for (const p of V.photo) d.photos.push((await assets.upload(p)).id); } catch (x) { console.error(x); lost = true; } if (more) await more(); await db.doc('invoices/' + V.id).set(d); await log(was ? `Накладная ${d.no || 'без номера'} исправлена. ${ch.join('; ')}` : `Внесена накладная ${d.no ? '№ ' + d.no : 'без номера'} на ${C.num(invSum(d), 2)} сом`, V.reason, d.date.slice(0, 7)); }, 'Накладная сохранена, склад обновлён')) { const q = V.rest || []; ST.inv = null; if (lost) toast('Накладная сохранена, но страницы документа не загрузились'); if (q.length) pdf(q[0], q.slice(1)); else render(); } } };
  }

  // ——— склад
  const months = () => { const s = new Set([...Object.values(S.days), ...Object.values(S.invoices), ...Object.values(S.counts)].map(x => x.date.slice(0, 7))); s.add(ST.ym); return [...s].sort().reverse(); };
  const pick = () => `<label class="f" style="width:190px"><select id="ym" aria-label="Месяц">${months().map(m => `<option value="${m}" ${m === ST.ym ? 'selected' : ''}>${Excel.mname(m)}</option>`).join('')}</select></label>`;
  const onYm = e => { if (e.target.id === 'ym') { ST.ym = e.target.value; ST.cnt = null; render(); return true; } };
  function vSklad() {
    const L = C.ledger(S, ST.ym + '-01', C.monthEnd(ST.ym)), U = C.unknown(S, ST.ym), N = ST.cnt, O = C.order(S, today()), fut = Object.values(S.days).filter(d => C.inMonth(d.date, ST.ym) && d.status !== 'draft').length;
    const have = Object.keys(L).filter(p => L[p].open || L[p].in || L[p].out || L[p].adj || L[p].end), ask = N && prods(...have).some(([p]) => !N.known[p]);
    const ps = prods(...have).filter(([p]) => N || L[p].open || L[p].in || L[p].out || L[p].adj), worth = ps.reduce((a, [p]) => a + (U.has(p) ? 0 : L[p].end * L[p].price), 0);
    main.innerHTML = `<section><div class="row"><h2 class="grow">${N ? 'Пересчёт склада' : 'Склад'}</h2>${N ? `<label class="f" style="width:170px"><input type="date" id="cdate" value="${N.date}" aria-label="Дата пересчёта"></label>` : pick() + '<button class="main" id="cnt">Пересчитать склад</button><button id="xlm">Скачать</button>'}</div>
      <p class="mut" style="margin:8px 0 14px">${N ? `Взвесьте продукты и впишите, сколько лежит на самом деле. Пустую строку программа не тронет.${ask ? ' Где цены ещё нет, впишите её из последней накладной.' : ''}` : `По сверенным продуктам числится на ${C.num(worth, 0)} сом.${U.size ? ` Ещё ${U.size} не сверены: расход внесён не полностью.` : ''}`}</p>
      <table${ask ? ' class="cnt"' : ''}><thead><tr><th>Продукт</th><th class="n">${N ? 'По книге' : 'Остаток'}</th><th class="n">${N ? 'Фактически' : 'На сумму'}</th>${ask ? '<th class="n">Цена за единицу</th>' : ''}<th class="n">${N ? 'Разница' : 'Хватит, дней'}</th></tr></thead><tbody>${ps.map(([p, x]) => { const z = L[p], avg = z.out && fut ? z.out / fut : 0, bk = N ? N.book[p] : 0, c = N && N.items[p];
        return `<tr class="${!N && z.end < 0 ? 'bad' : ''}"><td>${esc(x.n)}<small>${N ? `<button class="txt" data-prod="${esc(p)}" aria-label="${esc(x.n)}: изменить единицу">${esc(x.u)}</button>` : [z.open && `было ${C.num(z.open)}`, z.in && `приход ${C.num(z.in)}`, z.out && `расход ${C.num(z.out)}`, z.adj && `пересчёт ${z.adj > 0 ? '+' : ''}${C.num(z.adj)}`, U.has(p) && 'не сверен'].filter(Boolean).join(', ')}</small></td><td class="n">${N ? C.num(bk) || 0 : `<b>${C.num(z.end) || 0}</b> ${esc(x.u)}`}</td>${N ? `<td class="n"><input id="c-${p}" data-c="${p}" inputmode="decimal" style="width:96px;text-align:right" aria-label="${esc(x.n)}, фактически" value="${c == null ? '' : c}"></td>${!ask ? '' : `<td class="n">${N.known[p] ? C.num(N.known[p], 2) : `<input id="p-${p}" data-pr="${p}" inputmode="decimal" style="width:96px;text-align:right" aria-label="${esc(x.n)}, цена" value="${N.prices[p] || ''}">`}</td>`}<td class="n" id="d-${p}">${c == null ? '' : C.num(c - bk) || 0}</td>` : `<td class="n">${C.num(z.end * z.price, 0) || 0}</td><td class="n">${U.has(p) ? '?' : avg && z.end > 0 ? C.num(z.end / avg, 0) : '—'}</td>`}</tr>`; }).join('')}</tbody></table>
      ${N ? `<label class="f" style="margin-top:16px">Причина расхождений<input id="cwhy" value="${esc(N.why)}"></label><div class="row stick"><button class="main" id="csave" data-w>Сохранить пересчёт</button><button id="cstop">Отменить</button></div>` : ''}</section>
      ${N ? '' : `<section><h2>Заявка поставщику</h2><p class="mut" style="margin:6px 0 12px">${O.days.length ? `На меню: ${O.days.map(d => C.ru(d.date).slice(0, 5)).join(', ')}. Учтён текущий остаток, запас не заложен.` : 'Сохраните меню на следующие дни, и здесь появится, чего не хватит.'}</p>${O.rows.length ? `<table><thead><tr><th>Продукт</th><th class="n">Нужно</th><th class="n">Есть</th><th class="n">Заказать</th></tr></thead><tbody>${O.rows.map(r => `<tr><td>${esc(nm(r.p))}</td><td class="n">${C.num(r.need)}</td><td class="n">${C.num(r.have) || 0}</td><td class="n"><b>${C.num(r.buy)}</b> ${esc(un(r.p))}</td></tr>`).join('')}</tbody></table><div class="row" style="margin-top:12px"><button id="copy">Скопировать заявку</button></div>` : O.days.length ? '<ul class="msgs"><li class="good">На запланированные меню продуктов хватает</li></ul>' : ''}</section>
      <section><div class="row"><h2 class="grow">Продукты и единицы</h2><button id="newp">Новый продукт</button></div><p class="mut" style="margin:6px 0 12px">Нажмите на продукт, чтобы изменить единицу учёта, название или убрать его из списков.</p><div class="row chips">${prods().map(([p, x]) => `<button data-prod="${esc(p)}">${esc(x.n)}, ${esc(x.u)}</button>`).join('')}</div>${Object.values(S.products).some(x => x.off) ? `<p class="mut" style="margin:16px 0 8px">Не используются, в списках и бланках их нет:</p><div class="row chips">${Object.entries(S.products).filter(([, x]) => x.off).map(([p, x]) => `<button data-prod="${esc(p)}">${esc(x.n)}</button>`).join('')}</div>` : ''}</section>`}`;
    main.oninput = e => { const p = e.target.dataset.c, r = e.target.dataset.pr; if (r) { const v = pos(e.target.value); if (v > 0) N.prices[r] = v; else delete N.prices[r]; } if (p) { const v = pos(e.target.value); if (v == null) delete N.items[p]; else N.items[p] = v; $('#d-' + p).textContent = v == null ? '' : C.num(v - N.book[p]) || 0; } if (e.target.id === 'cwhy') N.why = e.target.value; };
    const book = d => { const e = Object.entries(C.ledger(S, null, d)); return { book: Object.fromEntries(e.map(([p, x]) => [p, x.end])), known: Object.fromEntries(e.map(([p, x]) => [p, x.price])) }; };
    const begins = d => !Object.values(S.days).some(x => x.status !== 'draft' && x.date <= d); // выдач ещё не было, значит, это начало учёта
    main.onchange = e => { if (onYm(e)) return; if (e.target.id === 'cdate' && e.target.value) { N.date = e.target.value; Object.assign(N, book(N.date)); render(); } };
    main.onclick = async e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.prod || b.id === 'newp') return tapProd(b.dataset.prod || '', b);
      if (b.id === 'cnt') { const all = Object.values(S.days).filter(d => d.status !== 'draft').map(d => d.date).sort(), d = ST.ym === today().slice(0, 7) ? today() : all.filter(x => C.inMonth(x, ST.ym)).pop() || C.monthEnd(ST.ym); ST.cnt = { date: d, items: {}, prices: {}, why: begins(d) ? 'Начальный остаток' : '', ...book(d) }; render(); }
      else if (b.id === 'cstop') { ST.cnt = null; render(); } else if (b.id === 'xlm') excel(b, () => Excel.month(ST.ym, S, today()), `Ведомость и склад ${ST.ym}.xlsx`);
      else if (b.id === 'copy') navigator.clipboard.writeText('Заявка на продукты\n' + O.rows.map(r => `${nm(r.p)} — ${C.num(r.buy)} ${un(r.p)}`).join('\n')).then(() => toast('Заявка скопирована'), () => toast('Не скопировалось, выделите таблицу вручную'));
      else if (b.id === 'csave') { const k = Object.keys(N.items); if (!k.length) return toast('Впишите хотя бы один остаток'); if (!needWho()) return; if (N.date > today()) return toast('Эта дата ещё не наступила'); const df = k.filter(p => Math.abs(N.items[p] - N.book[p]) > 0.0005); if (df.length && !N.why.trim()) { toast('Есть расхождения: впишите причину'); return $('#cwhy').focus(); }
        let id = N.date; for (let n = 2; S.counts[id]; n++) id = `${N.date}_${n}`;
        const doc = { date: N.date, at: new Date().toISOString(), seen: { day: !!S.days[N.date] && S.days[N.date].status !== 'draft', inv: invOn(N.date) }, ...(begins(N.date) ? { start: true } : {}), items: N.items, book: Object.fromEntries(k.map(p => [p, N.book[p]])), prices: Object.fromEntries(k.filter(p => N.prices[p] && !N.known[p]).map(p => [p, N.prices[p]])), why: N.why.trim(), by: $('#who').value.trim() }; if (await write(async () => { await db.doc('counts/' + id).set(doc); await log(`Пересчёт склада на ${C.ru(N.date)}: ${k.length} продуктов, расхождений ${df.length}${df.length ? `. ${df.map(p => `${nm(p)} ${C.num(N.book[p]) || 0} → ${C.num(N.items[p]) || 0}`).join('; ')}` : ''}`, doc.why, N.date.slice(0, 7)); }, 'Пересчёт сохранён')) { ST.cnt = null; render(); } } };
  }

  // ——— ведомость: акт с отчётом за месяц и накопительная по дням
  function vVed() {
    const days = ST.form === 'days', V = Docs.ved(ST.ym, S, ST.vx || []), T = Docs.act(ST.ym, S, ST.vx || [], today()), on = days ? V.days.length : T.any, M = S.months[ST.ym] || {}, A = C.audit(S, ST.ym, today()).filter(x => x.area === 'Ведомость на бумаге'), part = (M.partial || []).length, sv = `<span id="sv">${jobs.length ? 'Сохраняю…' : ''}</span>`;
    main.innerHTML = `<section><div class="row"><div class="grow"><h2>${days ? 'Накопительная ведомость' : 'Акт списания и отчёт'}</h2><p class="mut">${!on ? days ? 'Заполнится, когда проведёте первую выдачу месяца.' : 'Заполнится сам из остатков, накладных и требований. Начните с первой графы: остаток на начало месяца.' : days ? `Заполняется сама из требований, дней: ${V.days.length}. Списано на ${C.num(V.all, 2)} сом. ${sv}` : `Заполняется сам. Приход ${C.num(T.all.i, 2) || 0}, расход ${C.num(T.all.e, 2) || 0}, остаток ${C.num(T.all.z, 2) || 0} сом. ${sv}`}</p></div>${pick()}<button id="pr" class="main ${on ? '' : 'no'}">Распечатать</button><button id="pd" class="${on ? '' : 'no'}">Скачать PDF</button><button id="xlm" class="${on ? '' : 'no'}">Скачать Excel</button></div>
      <div class="week two" role="group" aria-label="Вид ведомости"><button data-form="act" aria-pressed="${!days}"><span>За месяц</span><small>остаток, приход, расход</small></button><button data-form="days" aria-pressed="${days}"><span>По дням</span><small>накопительная</small></button></div></section>
      <section>${days ? Docs.html.ved(V, S) : Docs.html.act(T, S)}<p class="mut" style="margin-top:8px">${days ? 'Нажмите на ячейку, чтобы исправить количество: вместе с ним изменится требование за этот день. Количество, цена и сумма справа считаются сами.' : 'Нажмите на ячейку, чтобы увидеть, откуда число, и исправить его. Остаток на начало вписывают один раз, дальше он переходит из месяца в месяц.'}</p></section>
      ${part ? `<section><ul class="msgs"><li>Пока внесена только лицевая сторона бумажной ведомости. Продукты с оборота добавьте нажатием на последнюю строку.<br><button class="txt" id="full">Оборот внесён полностью</button></li></ul></section>` : ''}
      ${A.length ? `<section><h3 style="margin-bottom:8px">Расхождения с бумажной ведомостью</h3><ul class="msgs">${A.map(x => li(x)).join('')}</ul></section>` : ''}`;
    const cell = cells(days ? tapVed : tapAct), sheetOf = () => days ? [Docs.html.ved(V, S), `Накопительная ведомость ${ST.ym}`] : [Docs.html.act(T, S), `Акт списания ${ST.ym}`]; main.oninput = null; main.onchange = e => { if (e.target.id === 'ym') ST.vx = []; onYm(e); };
    main.onclick = e => { const b = e.target.closest('button'); if (!b) return cell(e); if (b.dataset.form) { ST.form = b.dataset.form; return render(); } if (b.className.includes('no') && /^(pr|pd|xlm)$/.test(b.id)) return toast(days ? 'Ведомость заполнится, когда проведёте первую выдачу месяца' : 'Сначала впишите остаток на начало или внесите накладную'); if (b.id === 'pr') Print.print(...sheetOf()); else if (b.id === 'pd') { const [html, t] = sheetOf(); topdf(b, [{ html }], t); } else if (b.id === 'xlm') excel(b, () => Excel.month(ST.ym, S, today()), `Ведомость ${ST.ym}.xlsx`); else if (b.id === 'again') pump(); else if (b.id === 'full' && needWho()) { const ym = ST.ym, x = entry(`Ведомость за ${Excel.mname(ym)}: отмечено, что оборот внесён полностью`, '', ym); write(async () => { await db.doc('months/' + ym).update({ partial: [] }); await x(); }, 'Отмечено'); } };
  }
  async function addRow(el, pre) { const have = $$(`[data-c^="${pre}|"]`).map(x => x.dataset.c.slice(pre.length + 1)), r = await pop(el, 'Добавить продукт', `<label class="f">Строка ведомости<select name="p" id="e-p"><option value="">выбрать…</option>${prods().filter(([p]) => !have.includes(p)).map(([p, x]) => `<option value="${esc(p)}">${esc(x.n)}, ${esc(x.u)}</option>`).join('')}</select></label>`); if (r && r.p) { ST.vx = (ST.vx || []).concat(r.p); render(); } }
  // Остаток на начало вписывают прямо в бланк, пока это первый месяц учёта; дальше он переходит сам
  async function tapOpen(p, el, chr) {
    const from = ST.ym + '-01', x = C.ledger(S, from, C.monthEnd(ST.ym))[p], early = [...Object.values(S.invoices), ...Object.values(S.counts), ...Object.values(S.days).filter(d => d.status !== 'draft')].some(d => d.date < from);
    if (early) { const r = await pop(el, `${nm(p)}: остаток на ${short(from)}`, `<p>${x.open ? `${C.num(x.open)} ${esc(un(p))} перешло` : 'Ничего не перешло'} из прошлого месяца. Если на складе лежит другое количество, сделайте пересчёт.</p>`, { ok: null, more: '<button class="main" value="go">Открыть склад</button>' }); if (r) go('sklad'); return; }
    const r = await pop(el, `${nm(p)}: остаток на ${short(from)}`, `<div class="fields two">${fld('q', `К-во, ${un(p)}`, x.open ? C.num(x.open) : '', dec + ' required')}${fld('v', `Цена за ${un(p)}`, x.openP ? C.num(x.openP, 2) : '', dec)}</div><p class="mut">Возьмите из последнего отчёта на бумаге, из графы «Остаток на».</p>`, { ok: 'Сохранить', key: chr, input: () => { $('#e-v').required = pos($('#e-q').value) > 0; } }); if (!r) return;
    const q = pos(r.q), v = pos(r.v); if (q == null) return toast('Впишите количество числом'); if (q && !v) return toast('Впишите цену, по ней считается расход'); if (Math.abs(q - x.open) < 0.0005 && Math.abs((v || 0) - x.openP) < 0.005) return; if (!needWho()) return;
    const has = Object.entries(S.counts).filter(([, c]) => c.start && p in c.items).sort((a, b) => a[1].date < b[1].date ? -1 : 1)[0], id = has ? has[0] : Object.keys(S.counts).find(k => S.counts[k].start && S.counts[k].date === from) || (S.counts[from] ? from + '_0' : from);
    const c = S.counts[id] || { date: from, at: '', start: true, seen: { day: false, inv: [] }, items: {}, book: {}, prices: {}, why: 'Начальный остаток', by: $('#who').value.trim() }, doc = { ...c, items: { ...c.items, [p]: Math.max(0, C.rnd((has ? c.items[p] : 0) + q - (has ? x.open : 0))) }, prices: { ...c.prices, ...(v ? { [p]: v } : {}) } };
    S.counts = { ...S.counts, [id]: doc }; if (v && (S.products[p] || {}).price) S.products = { ...S.products, [p]: { ...S.products[p], price: v } };
    const e = entry(`Остаток на ${C.ru(from)}: ${nm(p)} ${C.num(x.open) || 0} → ${C.num(q) || 0} ${un(p)}${v ? `, цена ${C.num(v, 2)}` : ''}`, '', ST.ym), pr = (S.products[p] || {}).price; render(); return write(async () => { await db.doc('counts/' + id).set(doc); if (v && pr) await db.doc('ref/products').update({ items: { [p]: { price: v } } }); await e(); }, 'Остаток записан');
  }
  async function tapAct(key, chr) {
    const [t, p, g] = key.split('|'), el = $(`[data-c="${CSS.escape(key)}"]`), from = ST.ym + '-01', u = un(p);
    if (t === 'h') return tapHead(p, el); if (t === 'p') return tapProd(p, el); if (t === 'vadd') return addRow(el, 'ao'); if (t === 'as') return toast(g === 'i' ? 'Сумма по накладным месяца' : 'Считается сама: к-во × цена');
    if (t === 'ao' || (t === 'ap' && g === 'o')) return tapOpen(p, el, t === 'ao' ? chr : ''); if (t === 'ap') return tapPrice(p, el);
    if (t === 'ai') { const a = Object.entries(S.invoices).filter(([, i]) => C.inMonth(i.date, ST.ym) && i.lines.some(l => l.p === p)).sort((x, y) => x[1].date < y[1].date ? -1 : 1), r = await pop(el, `${nm(p)}: приход`, `<p>${a.length ? 'Берётся из накладных. Откройте нужную, чтобы исправить.' : 'Накладных с этим продуктом в этом месяце нет.'}</p>`, { ok: null, more: a.map(([id, i]) => `<button value="${esc(id)}">${i.no ? '№ ' + esc(i.no) + ' ' : ''}от ${short(i.date)}: ${C.num(i.lines.filter(l => l.p === p).reduce((x, l) => x + l.qty * (l.k || 1), 0))} ${esc(u)}</button>`).join('') + '<button class="main" value="+">Внести накладную</button>' }); if (!r) return; if (r.act === '+') ST.inv = { id: uid('i'), isNew: true, edit: true, data: { no: '', date: today(), basis: '', sup: '', total: null, lines: [blank()] } }; else ST.inv = { id: r.act, edit: false, data: clone(S.invoices[r.act]) }; return go('nakladnye'); }
    if (t === 'ae') { const a = Object.values(S.days).filter(d => C.inMonth(d.date, ST.ym) && d.status !== 'draft' && (d.issue || {})[p]).sort((x, y) => x.date < y.date ? -1 : 1), r = await pop(el, `${nm(p)}: расход`, `<p>${a.length ? `По дням: ${a.map(d => `${short(d.date)} — ${C.num(d.issue[p])}`).join(', ')} ${esc(u)}. Исправьте нужный день, и сумма изменится сама.` : 'В этом месяце продукт ещё не выдавали. Расход появится из требований.'}</p>`, { ok: null, more: `<button class="main" value="go">${a.length ? 'Открыть по дням' : 'Открыть требование'}</button>` }); if (!r) return; if (!a.length) return go('den'); ST.form = 'days'; ST.f = `v|${a[0].date}|${p}`; return render(); }
    if (t === 'az') { const r = await pop(el, `${nm(p)}: остаток на конец`, '<p>Считается сам: остаток на начало + приход − расход. Если на складе лежит другое количество, сделайте пересчёт: программа покажет недостачу или излишек.</p>', { ok: null, more: '<button class="main" value="go">Открыть склад</button>' }); if (r) go('sklad'); }
  }
  async function tapVed(key, chr) {
    const [t, a, p] = key.split('|'), el = $(`[data-c="${CSS.escape(key)}"]`);
    if (t === 'h') return tapHead(a, el); if (t === 'day') { open(a); return go('den'); } if (t === 'vno') return toast('Этот столбец займёт следующий день с выдачей'); if (t === 'vp') return tapPrice(a, el); if (t === 'vq') return toast('Считается сама: сумма по дням'); if (t === 'vs') return toast('Считается сама: к-во × цена');
    if (t === 'p') return tapProd(a, el); if (t === 'vadd') return addRow(el, 'vq');
    const was = S.days[a], now = (was.issue || {})[p] || 0;
    if (was.lines && !was.lines.some(l => l.p === p && l.q)) { const r = await pop(el, `${nm(p)}, ${short(a)}`, '<p>В требовании за этот день такого продукта нет. Впишите его там к нужному блюду, и он появится в ведомости.</p>', { ok: null, more: '<button class="main" value="go">Открыть требование</button>' }); if (r) { open(a); go('den'); } return; }
    if (!needWho()) return; const r = await pop(el, `${nm(p)}, ${short(a)}`, fld('q', `Выдано, ${un(p)}`, C.num(now), dec) + `<label class="f">Причина<input name="why" id="e-why" required value="${esc(ST.why || '')}"></label>`, { key: chr }); if (!r) return;
    ST.why = r.why; const v = Math.max(0, val(r.q) || 0); if (Math.abs(v - now) < 0.0005) return; const D = reopen(was); if (D.over) spread(D, p, v); else (D.issue = D.issue || {})[p] = v; const d = seal(D); d.signed = false;
    put(d, entry(`${C.ru(a)}: исправлено. ${diff(was, d).join('; ')}`, r.why, a.slice(0, 7))); const n = el.nextElementSibling; if (n && n.dataset.c) ST.f = n.dataset.c; render();
  }

  // ——— ревизия
  function vRev() {
    const A = C.audit(S, ST.ym, today()), bad = A.filter(x => x.lvl === 'bad').length, made = Object.values(S.days).filter(d => C.inMonth(d.date, ST.ym) && d.status !== 'draft'), inv = Object.values(S.invoices).filter(i => C.inMonth(i.date, ST.ym)), cnt = Object.values(S.counts).filter(c => C.inMonth(c.date, ST.ym));
    const lg = Object.values(S.log).flatMap(m => Object.values(m.items || {})).filter(e => e.ym === ST.ym || C.inMonth(e.at, ST.ym)).sort((a, b) => a.at < b.at ? 1 : -1);
    const doc = [[inv.length, `Накладные: ${inv.length}, с документом ${inv.filter(i => (i.photos || []).length).length}`], [made.length && made.every(d => d.lines), `Меню-требования: ${made.filter(d => d.lines).length} из ${made.length} дн. по блюдам`], [made.length && made.every(d => d.signed), `Подписанные бланки подшиты: ${made.filter(d => d.signed).length} из ${made.length}`], [made.length, 'Акт списания с отчётом, накопительная ведомость, движение продуктов'], [cnt.length, `Акты пересчёта склада: ${cnt.length}`]];
    main.innerHTML = `<section><div class="row"><h2 class="grow">Проверка перед ревизией</h2>${pick()}<button class="main" id="packp">Всё за месяц в PDF</button><button id="pack">Всё в Excel</button></div>
      <div class="nums" style="margin:16px 0"><div><b class="${bad ? 'red' : 'ok'}">${bad}</b><span>исправить</span></div><div><b>${A.length - bad}</b><span>проверить</span></div></div></section>
      <section class="cols"><div>${[...new Set(A.map(x => x.area))].map(a => `<h3 style="margin:0 0 8px">${esc(a)}</h3><ul class="msgs" style="margin-bottom:20px">${A.map((x, n) => x.area === a ? li(x, x.go ? n : null) : '').join('')}</ul>`).join('') || '<ul class="msgs"><li class="good">Замечаний нет</li></ul>'}</div>
      <div><h3 style="margin-bottom:8px">Что будет в папке</h3><ul class="msgs">${doc.map(([ok, t]) => `<li class="${ok ? 'good' : ''}">${ok ? '' : '<b>Не полностью.</b> '}${t}</li>`).join('')}</ul><p class="mut" style="margin:10px 0 24px">В PDF идут готовые бланки: меню, требования, ведомость, акт. Накладные, движение склада и акты пересчёта есть в Excel. Договор, бракеражный журнал, суточные пробы и табель посещаемости храните отдельно: их программа не ведёт.</p>
      <h3 style="margin-bottom:8px">Журнал изменений</h3><ul class="msgs">${lg.slice(0, 40).map(e => `<li class="good"><span class="mut">${new Date(e.at).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' })}, ${esc(e.who)}</span><br>${esc(e.what)}${e.why ? `<br><span class="mut">Причина: ${esc(e.why)}</span>` : ''}</li>`).join('') || '<li class="good">Изменений за месяц не было</li>'}</ul></div></section>`;
    main.oninput = null; main.onchange = onYm;
    main.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'packp') { const list = monthForms(ST.ym); if (!list.length) return toast('За этот месяц пока нет ни меню, ни выдач'); topdf(b, list, `Питание ${ST.ym}`); } else if (b.id === 'pack') excel(b, () => Excel.pack(ST.ym, S, today()), `Питание ${ST.ym}.xlsx`); else if (b.dataset.go) { const g = A[+b.dataset.go].go; if (g.date) open(g.date); ST.inv = g.id ? { id: g.id, edit: false, data: clone(S.invoices[g.id]) } : null; ST.cnt = null; go(g.v); } };
  }

  // ——— техкарты
  const newDish = meal => ({ id: uid('d'), data: { n: '', kg: '', kind: ((C.everyMeal(S).find(x => x.k === meal) || {}).set || [])[0] || 'main', meal, out: '200/150 г', items: [{ p: '', s: null, y: null }], src: '', ok: false } });
  function vTeh() {
    if (ST.dish) return vDish();
    const all = Object.entries(S.dishes).sort((a, b) => a[1].n.localeCompare(b[1].n, 'ru')), L = C.ledger(S);
    main.innerHTML = `<section><div class="row"><h2 class="grow">Техкарты</h2><button id="newd" class="main">Новое блюдо</button><button id="xlt">Скачать для печати</button>${all.some(x => !x[1].ok) ? '<button id="okall">Утвердить все</button>' : ''}</div><p class="mut" style="margin:6px 0 14px">Утверждено ${all.filter(x => x[1].ok).length} из ${all.length}. Нормы взяты из ваших документов, недостающие рассчитаны по расходу и закупке за ноябрь и отмечены в карте.</p>
      <div class="list">${all.map(([d, x]) => { const h = x.items.filter(i => i.s == null).length, c = x.items.reduce((a, i) => a + (i.s || 0) / (S.products[i.p] ? C.per(S.products[i.p]) : 1) * (L[i.p] ? L[i.p].price : 0), 0); return `<button data-dish="${d}"><span><b>${esc(x.n)}</b>${x.kg && x.kg !== x.n ? ` <span class="mut">${esc(x.kg)}</span>` : ''}<br><span class="mut">${x.ok ? 'утверждена' : 'не утверждена'}${h ? `, <span class="red">без нормы: ${h}</span>` : ''}${x.items.some(i => i.e) ? `, расчётных норм: ${x.items.filter(i => i.e).length} из ${x.items.length}` : ''}</span></span><span class="n">${h ? 'от ' : ''}${C.num(c, 2)} сом</span></button>`; }).join('')}</div></section>`;
    main.oninput = main.onchange = null; main.onclick = async e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'xlt') return excel(b, () => Excel.cards(S), 'Техкарты.xlsx');
      if (b.id === 'okall') { const a = all.filter(x => !x[1].ok && x[1].items.every(i => i.s != null)); if (!needWho() || !await pop(b, `Утвердить техкарты: ${a.length}`, '<p>Сначала скачайте раскладку, проверьте её с поваром и подпишите у директора. Отметка попадёт в журнал с вашим именем.</p>', { ok: 'Утвердить' })) return; return write(async () => { await db.doc('ref/dishes').update({ items: Object.fromEntries(a.map(([d]) => [d, { ok: true }])) }); await log(`Утверждены техкарты: ${a.length}`); }, 'Техкарты утверждены'); }
      ST.dish = b.id === 'newd' ? newDish('l') : { id: b.dataset.dish, data: clone(S.dishes[b.dataset.dish]) }; render(); scrollTo(0, 0); };
  }
  const KIND = [['kasha', 'Каша'], ['soup', 'Суп'], ['main', 'Второе'], ['salad', 'Салат'], ['bread', 'Хлеб'], ['drink', 'Напиток'], ['bake', 'Выпечка, фрукты'], ['add', 'Добавка']];
  function vDish() {
    const d = ST.dish.data; for (const i of d.items) i.was = i.s;
    main.innerHTML = `<section><button class="txt" id="back">← Все техкарты</button><h2 style="margin:6px 0 14px">${esc(d.n || 'Новое блюдо')}</h2><div class="fields"><label class="f">Название<input id="t-n" data-t="n" value="${esc(d.n)}"></label><label class="f">Название по-кыргызски<input id="t-kg" data-t="kg" value="${esc(d.kg)}"></label><label class="f">Выход порции<input id="t-out" data-t="out" value="${esc(d.out)}"></label><label class="f">Когда дают<select id="t-meal" data-t="meal">${[...C.everyMeal(S).filter(x => !x.off || x.k === d.meal).map(x => [x.k, cap(x.n)]), ['any', 'В любое время']].map(([k, t]) => `<option value="${k}" ${d.meal === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label class="f">Вид блюда<select id="t-kind" data-t="kind">${KIND.map(([k, t]) => `<option value="${k}" ${d.kind === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>${S.dishes[ST.dish.id] ? '' : `<label class="f" style="margin-top:14px">Взять за основу похожее блюдо<select id="t-base"><option value="">выбрать…</option>${Object.entries(S.dishes).sort((a, b) => a[1].n.localeCompare(b[1].n, 'ru')).map(([k, x]) => `<option value="${k}">${esc(x.n)}</option>`).join('')}</select></label><p class="mut" style="margin-top:6px">Продукты и нормы скопируются, останется поправить отличия.</p>`}</section>
      <section><h3>Закладка на одного ребёнка, брутто</h3><table><thead><tr><th>Продукт</th><th class="n">Сад</th><th class="n">Ясли</th><th></th></tr></thead><tbody>${d.items.map((i, n) => `<tr><td><select id="i-${n}-p" data-i="${n},p" aria-label="Продукт"><option value="">выбрать…</option>${prods(i.p).map(([p, x]) => `<option value="${p}" ${p === i.p ? 'selected' : ''}>${esc(x.n)}, ${esc(C.nu(x))}</option>`).join('')}</select>${i.p && S.products[i.p] ? `<small><button class="txt" data-prod="${esc(i.p)}">учёт: ${esc(un(i.p))}, изменить</button></small>` : ''}${i.e ? '<small>расчётная норма</small>' : ''}</td>${['s', 'y'].map(k => `<td class="n"><input id="i-${n}-${k}" data-i="${n},${k}" inputmode="decimal" style="width:72px;text-align:right" aria-label="${k === 's' ? 'Сад' : 'Ясли'}" value="${i[k] == null ? '' : i[k]}"></td>`).join('')}<td><button class="txt" data-rmi="${n}" aria-label="Убрать продукт">×</button></td></tr>`).join('')}</tbody></table><button id="addi" style="margin-top:12px">Добавить продукт</button></section>
      <section><label class="f">Откуда нормы<input id="t-src" data-t="src" value="${esc(d.src)}"></label><label class="c"><input type="checkbox" id="t-ok" ${d.ok ? 'checked' : ''}> Техкарта утверждена</label><div class="row stick"><button class="main" id="saved" data-w>Сохранить техкарту</button><button id="undod">Отменить</button></div></section>`;
    main.oninput = e => { const t = e.target; if (t.dataset.t) d[t.dataset.t] = t.value; if (t.dataset.i) { const [n, k] = t.dataset.i.split(','); d.items[n][k] = k === 'p' ? t.value : pos(t.value); if (k === 's' && d.items[n].y === d.items[n].was) { d.items[n].y = d.items[n].s; $(`#i-${n}-y`).value = t.value; } d.items[n].was = d.items[n].s; delete d.items[n].e; } if (t.id === 't-ok') d.ok = t.checked; };
    main.onchange = e => { const x = e.target.id === 't-base' && S.dishes[e.target.value]; if (!x) return; Object.assign(d, { kind: x.kind, meal: x.meal, out: x.out, src: `За основу взята техкарта «${x.n}»`, items: x.items.map(i => ({ p: i.p, s: i.s, y: i.y, e: 1 })), ok: false }); render(); };
    main.onclick = async e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.prod) { const r = await tapProd(b.dataset.prod, b); if (r) { if (r.f !== 1) for (const i of d.items) if (i.p === r.id) { for (const k of ['s', 'y']) if (i[k] != null) i[k] = C.rnd(i[k] * r.f, 4); } render(); } return; } if (b.id === 'back' || b.id === 'undod') { ST.dish = null; render(); } else if (b.id === 'addi') { d.items.push({ p: '', s: null, y: null }); render(); } else if (b.dataset.rmi) { d.items.splice(+b.dataset.rmi, 1); render(); }
      else if (b.id === 'saved') { d.items = d.items.filter(i => i.p).map(i => ({ p: i.p, s: i.s, y: i.y == null ? i.s : i.y, ...(i.e ? { e: 1 } : {}) })); if (!d.n.trim() || !d.items.length) return toast('Нужны название и хотя бы один продукт'); const two = d.items.find((i, n) => d.items.findIndex(x => x.p === i.p) !== n); if (two) return toast(`${nm(two.p)}: продукт указан дважды, оставьте одну строку`); if (d.ok && d.items.some(i => i.s == null)) return toast('Нельзя утвердить: не у всех продуктов есть норма'); if (!needWho()) return; const id = ST.dish.id, was = S.dishes[id], f = x => x ? x.items.map(i => `${nm(i.p)} ${i.s == null ? '—' : C.num(i.s)}${i.y !== i.s ? '/' + C.num(i.y) : ''}`).join(', ') : ''; if (await write(async () => { await db.doc('ref/dishes').update({ items: { [id]: d } }); await log(`Техкарта «${d.n}»${d.ok ? ' (утверждена)' : ''}: ${was && f(was) !== f(d) ? `было ${f(was)}; стало ${f(d)}` : f(d)}`); }, 'Техкарта сохранена')) { ST.dish = null; render(); } } };
  }

  // ——— настройки
  function vSet() {
    const s = S.settings;
    main.innerHTML = `<section><h2 style="margin-bottom:14px">Настройки</h2><div class="fields roomy">${[['name', 'Название сада'], ['director', 'Директор'], ['nurse', 'Медсестра'], ['cook', 'Старший повар'], ['actUnion', 'Представитель профкомитета'], ['actParents', 'Председатель родительского комитета']].map(([k, t]) => `<label class="f">${t}<input id="s-${k}" value="${esc(s[k])}"></label>`).join('')}<label class="f">Язык меню<select id="s-menuLang"><option value="kg">кыргызский</option><option value="ru" ${s.menuLang === 'ru' ? 'selected' : ''}>русский</option></select></label><label class="f">Детей обычно, сад<input id="s-ks" inputmode="numeric" value="${(s.kids || {}).s || ''}"></label><label class="f">Детей обычно, ясли<input id="s-ky" inputmode="numeric" value="${(s.kids || {}).y || ''}"></label></div>${s.kidsNote ? `<p class="mut" style="margin-top:8px">Число детей — ${esc(s.kidsNote.charAt(0).toLowerCase() + s.kidsNote.slice(1))}. Впишите настоящее.</p>` : ''}<button class="main" id="saves" data-w style="margin-top:14px">Сохранить</button></section>
      ${daysCard()}
      <section><h2>Продукты</h2><p class="mut" style="margin:6px 0 12px">Сроки хранения условные. Поставьте срок с упаковки; пусто — срок не проверяется.</p><table><thead><tr><th>Продукт</th><th>Учёт в</th><th class="n">Срок, дней</th></tr></thead><tbody>${prods().map(([p, x]) => `<tr><td>${esc(x.n)}</td><td><button class="txt" data-prod="${esc(p)}" aria-label="${esc(x.n)}: изменить единицу">${esc(x.u)}</button></td><td class="n"><input id="sh-${p}" data-sh="${p}" inputmode="numeric" style="width:84px;text-align:right" aria-label="Срок, ${esc(x.n)}" value="${x.shelf || ''}"></td></tr>`).join('')}</tbody></table></section>`;
    for (const [id, v] of Object.entries(ST.set || {})) if ($('#' + id)) $('#' + id).value = v; // набранное, но не сохранённое переживает перерисовку
    main.oninput = e => { if (/^s-/.test(e.target.id)) ST.set = { ...ST.set, [e.target.id]: e.target.value }; }; main.onchange = async e => { const p = e.target.dataset.sh; if (!p) return; const v = Math.max(0, val(e.target.value) || 0); await write(() => db.doc('ref/products').update({ items: { [p]: { shelf: v } } }), 'Срок сохранён'); };
    main.onclick = async e => { if (tapDays(e)) return; const u = e.target.closest('[data-prod]'); if (u) return tapProd(u.dataset.prod, u); if (!e.target.closest('#saves') || !needWho()) return; const g = k => $('#s-' + k).value.trim(), d = { name: g('name'), director: g('director'), nurse: g('nurse'), cook: g('cook'), actUnion: g('actUnion'), actParents: g('actParents'), menuLang: g('menuLang'), kids: { s: Math.round(pos(g('ks')) || 0), y: Math.round(pos(g('ky')) || 0) }, kidsNote: '' }; if (d.kids.s !== (+(s.kids || {}).s || 0) || d.kids.y !== (+(s.kids || {}).y || 0)) d.kidsAt = new Date().toISOString(); ST.set = null; S.settings = { ...s, ...d }; level(); await write(async () => { await db.doc('ref/settings').update(d); await log('Изменены настройки'); }, 'Настройки сохранены'); };
  }

  // ——— сегодня: что сделать сейчас
  const DAY = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'], MG = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const setup = async (d, what) => { if (!needWho()) return; S.settings = { ...S.settings, ...d }; level(); const e = entry(what); render(); await write(async () => { await db.doc('ref/settings').update(d); await e(); }, 'Записано'); };
  function vHome() {
    const begin = !Object.values(S.days).some(x => x.status !== 'draft'), first = begin && S.settings.start || '', d = C.nextWork(S, first > today() ? first : today());
    const off = d !== today(), D = clone(S.days[d] || fresh(d)), has = ids(D).length, F = has ? calc(D) : null, out = D.status !== 'draft', O = C.order(S, today()), owe = Object.values(S.days).filter(x => x.status === 'draft' && x.date < today() && ids(x).length).map(x => x.date).sort(), wk = C.week(S, C.monday(d));
    const stop = F && !out ? F.stop.filter(t => t !== NOKIDS) : [], last = Object.values(S.invoices).sort((a, b) => a.date < b.date ? 1 : -1)[0], past = Object.values(S.days).filter(x => x.status !== 'draft').map(x => x.date).sort().pop(), ym = (past || d).slice(0, 7), A = C.audit(S, ym, today()), bad = A.filter(x => x.lvl === 'bad').length, V = Docs.ved(ym, S, []), k = D.kids || {};
    // Пока не проведена первая выдача, главный экран ведёт по шагам
    const sk = S.settings.kids || {}, kn = (+sk.s || 0) + (+sk.y || 0), nc = new Set(Object.values(S.counts).flatMap(c => Object.keys(c.items))).size, steps = [[S.settings.name && S.settings.director && S.settings.nurse, 'Сад и подписи', S.settings.director && S.settings.nurse ? `директор ${esc(S.settings.director)}, медсестра ${esc(S.settings.nurse)}. Приёмов пищи: ${C.meals(S).length}, рабочих дней: ${C.workWeek(S).length}` : 'название, подписи, приёмы пищи и рабочие дни: они стоят на бланках', 'st-sad'], [kn, 'Число детей', kn ? `${kn}, дальше меняется на каждый день` : 'по нему считаются все продукты', 'st-kids'], [nc, 'Остатки на складе', nc ? `вписано продуктов: ${nc}` : 'из последнего отчёта на бумаге: к-во и цена', 'st-stock'], [first, 'Первый рабочий день', first ? `${+first.slice(8)} ${MG[+first.slice(5, 7) - 1]}` : 'с него начнутся меню и требования', 'st-day'], [has, 'Меню', has ? 'составлено' : 'программа составит, медсестра проверит', '']], guide = begin && steps.some(x => !x[0]);
    const lead = guide ? `<div class="day"><div><h2>С чего начать</h2><p class="mut" style="margin-top:6px">Пять шагов, дальше бланки заполняются сами</p></div><ol class="steps">${steps.map(([ok, t, x, id], i) => `<li class="${ok ? 'on' : ''}"><i>${ok ? '✓' : i + 1}</i><div><b>${t}</b><br><span>${x}</span></div>${id ? `<button id="${id}" aria-label="${t}: ${ok ? 'изменить' : 'вписать'}">${ok ? 'Изменить' : 'Вписать'}</button>` : ''}</li>`).join('')}</ol>
      <div class="row">${has ? `<button class="go ${stop.length ? 'no' : ''}" id="h-post">Провести выдачу</button><button id="h-req">Открыть требование</button>` : '<button class="go" id="h-auto">Составить меню</button>'}</div></div>` : `<div class="day"><div><h2>${DAY[C.at(d).getDay()]}, ${+d.slice(8)}\u00a0${MG[+d.slice(5, 7) - 1]}</h2><p class="mut" style="margin-top:6px">${out ? `Выдано${D.no ? `, требование № ${D.no}` : ''}` : off ? 'Сегодня выходной, это ближайший рабочий день' : has ? 'Меню готово' : 'Меню ещё не составлено'}</p></div>
      ${has ? `<ul>${C.mealsOf(S, D).map(({ k: m, n }) => `<li><span>${esc(cap(n))}</span><div>${esc((D.meals[m] || []).map(i => (S.dishes[i] || { n: i }).n).join(', ')) || '—'}</div></li>`).join('')}</ul>${stop.length ? `<p class="mut">${esc(stop[0])}${stop.length > 1 ? ` и ещё ${stop.length - 1}` : ''}</p>` : ''}` : '<p style="max-width:34em;font-size:17px">Программа выберет блюда из техкарт и остатков на складе, а меню-требование заполнит сама. Останется проверить.</p>'}
      ${owe.length ? `<p class="mut">Не проведена выдача за ${owe.slice(0, 3).map(short).join(', ')}${owe.length > 3 ? ` и ещё ${owe.length - 3}` : ''}. <button class="txt" id="h-owe" style="color:inherit">Открыть</button></p>` : ''}<div class="row">${!has ? '<button class="go" id="h-auto">Составить меню</button>' : out ? (F.F.only ? '' : '<button class="go" id="h-print">Распечатать требование</button>') : `<button class="go ${stop.length ? 'no' : ''}" id="h-post">Провести выдачу</button>`}${has ? '<button id="h-req">Открыть требование</button>' : ''}</div></div>`;
    main.innerHTML = `<div class="home">${lead}
      <div class="kids"><h3>Детей на питании</h3><div class="big">${kidsOf(D) || '—'}</div><p class="mut">${+k.y ? `Сад ${+k.s || 0}, ясли ${+k.y}. ` : ''}${F && F.F.all && kidsOf(D) ? `На ребёнка ${C.num(F.F.all / kidsOf(D), 2)} сом, на всех ${C.num(F.F.all, 0)} сом` : 'По этому числу считаются все продукты'}</p>${out ? '' : '<div class="row"><button id="h-kids">Изменить число</button></div>'}</div>
      <div class="buy"><h3>${O.rows.length ? `Докупить на составленное меню: ${O.rows.length}` : 'Закупка'}</h3>${O.rows.length ? `<ul>${O.rows.slice(0, 3).map(r => `<li><span>${esc(nm(r.p))}</span><b>${C.num(r.buy)} ${esc(un(r.p))}</b></li>`).join('')}</ul>` : `<p class="mut">${O.days.length ? (kidsOf(D) ? 'На составленное меню всего хватает.' : 'Впишите число детей, и программа посчитает, что докупить.') : 'Когда меню составлено, здесь видно, чего не хватит.'}</p>`}<div class="row"><button id="h-buy">${O.rows.length ? 'Заявка поставщику' : 'Открыть склад'}</button></div></div>
      <div><h3>Накладная</h3><p class="mut">${last ? `Последняя: ${last.noDay ? 'за ' + Excel.mname(last.date.slice(0, 7)) : 'от ' + C.ru(last.date)}, ${C.num(last.total || last.lines.reduce((a, l) => a + l.sum, 0), 0)} сом.` : 'Ни одной накладной ещё нет.'} PDF от поставщика заполнится сам.</p><div class="row"><button class="main" id="h-inv">Внести накладную</button></div></div>
      <div><h3>Ведомость за ${Excel.mname(ym)}</h3><div class="num">${C.num(V.all, 0) || 0} сом</div><p class="mut">Списано за дней: ${V.days.length}. Заполняется сама.</p><div class="row"><button id="h-ved">Открыть ведомость</button></div></div>
      <div class="rev"><h3>К ревизии, ${Excel.mname(ym)}</h3><div class="num">${A.length ? bad : 'Всё чисто'}</div><p class="mut">${A.length ? `исправить. Ещё проверить: ${A.length - bad}` : 'Замечаний нет.'}</p><div class="row"><button id="h-rev">Показать список</button></div></div></div>`;
    main.oninput = main.onchange = null;
    main.onclick = async e => { const b = e.target.closest('button') || (e.target.closest('.kids .big') && $('#h-kids')); if (!b) return; const at = (v, m) => { if (m) ST.ym = m; go(v); };
      if (b.id === 'h-auto') askPlan(wk, b); else if (b.id === 'h-print') Print.print(Docs.html.req(F.F, S), `Меню-требование ${C.ru(d)}`); else if (b.id === 'h-req') { if (leave()) { open(d); go('den'); } } else if (b.id === 'h-owe') { if (leave()) { open(owe[0]); go('den'); } } else if (b.id === 'h-post') { if (leave()) { open(d); if (stop.length) { go('den'); return toast(stop[0]); } post(); } } else if (b.id === 'h-buy') at('sklad'); else if (b.id === 'h-inv') at('nakladnye'); else if (b.id === 'h-ved') at('vedomost', ym); else if (b.id === 'h-rev') at('reviziya', ym); else if (b.id === 'st-sad') at('nastroiki'); else if (b.id === 'st-stock') { ST.form = 'act'; ST.ym = Object.values(S.counts).map(c => c.date).sort()[0]?.slice(0, 7) || (first || today()).slice(0, 7); go('vedomost'); }
      else if (b.id === 'st-kids') { const r = await pop(b, 'Сколько детей питается', `<div class="fields two">${fld('s', 'Дети, сад', sk.s || '', 'inputmode="numeric"')}${fld('y', 'Дети, ясли', sk.y || '', 'inputmode="numeric"')}</div><p class="mut">Обычное число. В день выдачи программа спросит, сколько пришло.</p>`); if (!r) return; const n = x => Math.max(0, Math.round(val(x) || 0)), kids = { s: n(r.s), y: n(r.y) }; if (!kids.s && !kids.y) return toast('Впишите число детей'); await setup({ kids, kidsNote: '', kidsAt: new Date().toISOString() }, `Число детей: сад ${kids.s}, ясли ${kids.y}`); }
      else if (b.id === 'st-day') { const r = await pop(b, 'Первый рабочий день', fld('d', 'Дата', first || d, 'required type="date"')); if (!r || !/^20\d\d-\d\d-\d\d$/.test(r.d)) return; if (r.d < today()) return toast('Выберите сегодняшний или будущий день'); ST.date = r.d; ST.D = null; await setup({ start: r.d }, `Первый рабочий день: ${C.ru(r.d)}`); }
      else if (b.id === 'h-kids') { const r = await pop(b, `Сколько детей ${short(d)}`, kidsForm(D)); if (r) { setKids(D, r); put(D); render(); } } };
  }

  // ——— каркас
  const VIEW = { segodnya: vHome, menu: vMenu, den: vDen, nakladnye: vNak, sklad: vSklad, vedomost: vVed, reviziya: vRev, tehkarty: vTeh, nastroiki: vSet };
  let drawn = '';
  // Страницы документа: в Claude адрес постоянный, на сайте — временная закрытая ссылка
  const pics = () => $$('[data-pic]', main).forEach(async a => { try { a.href = a.firstElementChild.src = assets && assets.url ? await assets.url(a.dataset.pic) : '/_blob/' + encodeURIComponent(a.dataset.pic); } catch (e) { a.textContent = 'Фото не открылось'; } });
  function render() {
    document.body.dataset.v = ST.v;
    $('#tabs').innerHTML = TABS.map(([k, t]) => `<a href="#${k}" ${k === ST.v ? 'aria-current="page"' : ''}>${t}</a>`).join('');
    if (S.settings.name) $('#org').textContent = S.settings.name; if (!ready) return; late = false; level();
    const a = document.activeElement, id = a && main.contains(a) ? a.id : null; const sh = $('.sheet', main), sl = sh && drawn === ST.v ? sh.scrollLeft : 0; main.onkeydown = null; VIEW[ST.v](); drawn = ST.v; pics(); if (window.Cloud && ST.v === 'nastroiki') Cloud.access(main); if (sl && $('.sheet', main)) $('.sheet', main).scrollLeft = sl; if (id && $('#' + CSS.escape(id))) $('#' + CSS.escape(id)).focus({ preventScroll: true });
  }
  const go = v => { ST.v = v; ST.set = null; if (location.hash.slice(1) !== v) location.hash = v; else render(); scrollTo(0, 0); };
  addEventListener('hashchange', () => { const v = location.hash.slice(1); if (VIEW[v]) { ST.v = v; render(); const c = $('#tabs [aria-current]'); if (c) c.scrollIntoView({ inline: 'center', block: 'nearest' }); } });
  const soft = () => { const a = document.activeElement; if (busy || down() || (a && main.contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) || $('#dlg').open || ST.inv || ST.dish || ST.cnt) late = true; else render(); };
  main.addEventListener('focusout', () => setTimeout(() => late && !ST.inv && !ST.dish && !ST.cnt && soft(), 0));

  Print.watch(() => { const p = ready && $('.paper', main); return p && { html: p.outerHTML, draft: ST.v === 'den' && (ST.edit || cur().status === 'draft') }; });

  async function boot(keep) {
    if (keep && keep.v) ST = { ...ST, ...keep }; if (VIEW[location.hash.slice(1)]) ST.v = location.hash.slice(1); render();
    const use = n => window.claude && claude.use ? claude.use(n).catch(() => null) : Promise.resolve(null);
    use('downloads').then(x => files = x); use('assets').then(x => assets = x);
    db = await use('db'); if (!db) { $('#load').textContent = 'Данные недоступны. Войдите в Claude и откройте страницу ещё раз.'; return; }
    const need = new Set(['ref', 'days', 'invoices', 'counts', 'months', 'log']), tm = setTimeout(() => { if (!ready) $('#load').textContent = 'Связь медленная, данные ещё загружаются…'; }, 10000);
    const on = (c, f) => db.collection(c).onSnapshot(q => { f(Object.fromEntries(q.docs.map(d => [d.id, d.data()]))); need.delete(c); if (!need.size && !ready) { clearTimeout(tm); start(); } else if (ready) soft(); }, e => { console.error(e); if (!ready) $('#load').textContent = 'Не удалось загрузить данные. Откройте страницу ещё раз.'; else toast('Связь с базой потеряна. Откройте страницу ещё раз'); });
    on('ref', r => { S.products = (r.products || {}).items || {}; S.dishes = (r.dishes || {}).items || {}; S.settings = r.settings || {}; });
    for (const c of ['days', 'invoices', 'counts', 'months', 'log']) on(c, r => S[c] = c === 'days' ? { ...r, ...pend } : r);
  }
  function start() {
    ready = true; const d = Object.values(S.days).map(x => x.date).sort(), t = today();
    if (!ST.date) ST.date = S.days[t] ? t : d.find(x => S.days[x].status === 'draft' && ids(S.days[x]).length) || d[d.length - 1] || (S.settings.start > t ? S.settings.start : t); if (!ST.ym) ST.ym = ST.date.slice(0, 7); render();
  }
  const keepable = () => { const k = clone({ ...ST, inv: ST.inv ? { ...ST.inv, photo: undefined, urls: undefined, rest: undefined } : null }); return k; };
  if (window.claude && claude.hot) { claude.hot.snapshot(keepable); claude.hot.ready(boot); } else boot({});
}
