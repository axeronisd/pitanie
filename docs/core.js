// Расчёты без привязки к экрану: требование, склад, проверки.
(function (root) {
  // Приёмы пищи и рабочие дни у каждого сада свои: settings.meals и settings.week, здесь обычный набор.
  // n — строка требования, kg и ru — строка меню, rows — строк под блюда на бланке, set — что ставит программа
  const MEALS = [
    { k: 'b', n: 'Завтрак', kg: 'Эртең мененки тамак', ru: 'Завтрак', time: '09:00-09:30', rows: 4, set: ['kasha', 'bread', 'drink', 'add'] },
    { k: 'b2', n: 'Второй завтрак', kg: 'Экинчи эртең мененки тамак', ru: 'Второй завтрак', time: '10:30-10:45', rows: 2, set: ['bake'], off: true },
    { k: 'l', n: 'обед', kg: 'Түшкү тамак', ru: 'Обед', time: '12:00-12:30', rows: 5, set: ['soup', 'main', 'salad', 'bread', 'drink'] },
    { k: 't', n: 'Вечерний чай', kg: 'Түштөн кийинки чай', ru: 'Вечерний чай', time: '15:00-15:30', rows: 3, set: ['bake', 'drink'] },
    { k: 'd', n: 'Ужин', kg: 'Кечки тамак', ru: 'Ужин', time: '17:30-18:00', rows: 4, set: ['main', 'bread', 'drink'], off: true }];
  const COURSE = ['kasha', 'soup', 'main', 'salad', 'bake', 'bread', 'drink', 'add']; // порядок, в котором блюда встают в приём
  // Все приёмы сада по порядку, вместе с убранными: убранный остаётся в прошлых требованиях под своим именем
  const everyMeal = S => { const s = S.settings || {}, a = (Array.isArray(s.meals) ? s.meals : []).filter(x => x && x.k); return a.some(x => !x.off) ? a : MEALS.map(x => ({ ...x, time: (s.times || {})[x.k] || x.time })); };
  const meals = S => everyMeal(S).filter(x => !x.off);
  const mealsOf = (S, day) => { const on = (day || {}).meals || {}, all = everyMeal(S), has = k => (on[k] || []).length; return [...all.filter(x => !x.off || has(x.k)), ...Object.keys(on).filter(k => has(k) && !all.some(x => x.k === k)).map(k => MEALS.find(x => x.k === k) || { k, n: 'Другое', kg: 'Башка', ru: 'Другое', time: '', rows: 2, set: [] })]; };
  const rnd = (x, n = 3) => { const k = 10 ** n; return Math.round((x + 1e-9 * Math.sign(x)) * k) / k; };
  const num = (x, n = 3) => x == null || isNaN(x) ? '' : rnd(x, n).toLocaleString('ru-RU', { maximumFractionDigits: n }).replace(/\u00a0/g, '\u202f');
  const ru = d => d ? d.slice(8, 10) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4) : '';
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const at = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  const plus = (s, n) => { const d = at(s); d.setDate(d.getDate() + n); return iso(d); };
  // Постоянные праздники, пока сад не завёл свой список (settings.hol); переносы и айты медсестра вписывает сама
  const HOL = ['01-01', '01-07', '02-23', '03-08', '03-21', '04-07', '05-01', '05-05', '05-09', '08-31', '11-07', '11-08'];
  const wday = s => at(s).getDay() || 7, list = x => Array.isArray(x) ? x : null, daysOff = S => list((S.settings || {}).hol) || HOL, workWeek = S => { const w = (list((S.settings || {}).week) || []).filter(x => x >= 1 && x <= 7); return w.length ? w : [1, 2, 3, 4, 5]; };
  // Работает ли сад в этот день: рабочая суббота важнее выходного, праздник важнее рабочей недели
  const closed = (S, s) => daysOff(S).some(h => h === s || h === s.slice(5)), works = (S, s) => (list((S.settings || {}).work) || []).includes(s) || (workWeek(S).includes(wday(s)) && !closed(S, s));
  // Дни недели на бланке и на экране: рабочие и те, за которые уже есть меню или выдача
  const week = (S, mon, also) => { const w = workWeek(S), more = list((S.settings || {}).work) || []; return [0, 1, 2, 3, 4, 5, 6].map(i => plus(mon, i)).filter(x => { const d = (S.days || {})[x]; return x === also || w.includes(wday(x)) || more.includes(x) || (d && (d.status !== 'draft' || Object.values(d.meals || {}).flat().length)); }); };
  const nextWork = (S, s) => { for (let i = 0; i < 400 && !works(S, s); i++) s = plus(s, 1); return s; };
  const monday = s => { const w = at(s).getDay(); return plus(s, w ? 1 - w : -6); };
  // Единица учёта и единица нормы. Кг и л раскладываются граммами и миллилитрами, пачка — граммами, если известен её вес, штука — штуками
  const piece = u => !/^(кг|л)$/.test(u), whole = u => /^(шт|пуч\.|бул\.)$/.test(u), per = x => !piece(x.u) ? 1000 : +x.g > 0 ? +x.g : 1;
  const nu = x => x.u === 'л' || (piece(x.u) && x.g > 0 && x.gu === 'мл') ? 'мл' : x.u === 'кг' || x.g > 0 ? 'г' : x.u;
  const amount = (x, v) => whole(x.u) ? Math.ceil(v / per(x) - 1e-9) : v && Math.max(0.01, rnd(v / per(x), 2));

  // Строки требования: блюдо × продукт. q === null, если в техкарте нет нормы.
  function build(day, S) {
    const k = day.kids || {}, big = (+k.s || 0) + (+day.staff || 0), small = +k.y || 0, out = [];
    for (const { k: m } of mealsOf(S, day)) for (const d of (day.meals || {})[m] || []) {
      const dish = S.dishes[d]; if (!dish) continue;
      // правки этого дня поверх техкарты: q — взято на всех, s — норма на одного, 0 — не кладём
      const fix = (day.over || []).filter(o => o.m === m && o.d === d), items = dish.items.map(it => fix.find(o => o.p === it.p) || it).concat(fix.filter(o => !dish.items.some(it => it.p === o.p)));
      for (const it of items) {
        const pr = S.products[it.p]; if (!pr || it.q === 0 || (it.q == null && it.s === 0)) continue;
        if (it.q != null) { const l = { m, d, p: it.p, q: it.q, f: 1 }; if (big + small) l.pc = rnd(it.q / (big + small), 5); out.push(l); continue; }
        const y = it.y == null ? it.s : it.y;
        let q = null;
        if (it.s != null) {
          q = it.s * big + y * small;
          q = amount(pr, q);
        }
        out.push({ m, d, p: it.p, s: it.s, y, q, pc: it.s == null ? null : rnd(it.s / per(pr), 6) });
      }
    }
    return out;
  }
  function total(lines) {
    const t = {};
    for (const l of lines) if (l.q != null) t[l.p] = rnd((t[l.p] || 0) + l.q);
    return t;
  }

  // Видел ли пересчёт эту выдачу или накладную. Что внесли после него, то меняет уже пересчитанный остаток.
  const sawDay = (c, d) => c.seen ? !!c.seen.day : !!d && d.status !== 'draft', sawInv = (c, id) => !c.seen || (c.seen.inv || []).includes(id);

  // Движение по складу. Цена списания — средняя по остатку; возраст остатка — по очереди поставок.
  // Внутри дня: накладные, выдача, пересчёт, затем внесённое после пересчёта.
  function ledger(S, from, to, opt = {}) {
    const ev = [], on = {}, L = {};
    for (const c of Object.values(S.counts)) if (!(opt.skip === c.date && sawDay(c, S.days[c.date]))) (on[c.date] = on[c.date] || []).push(c);
    const slot = (date, saw) => { const a = on[date] || [], i = a.findIndex(saw); return 3 * (i < 0 ? a.length : i); };
    for (const id of Object.keys(S.products)) L[id] = { open: 0, in: 0, inSum: 0, out: 0, outSum: 0, adj: 0, adjSum: 0, end: 0, price: S.products[id].price || 0, neg: null, lots: [], since: '', moved: false, at: {}, openP: 0 };
    for (const a of Object.values(on)) { a.sort((x, y) => (x.at || '') < (y.at || '') ? -1 : 1);
      a.forEach((c, n) => { for (const [p, q] of Object.entries(c.items)) { const price = (c.prices || {})[p]; ev.push({ p, date: c.date, k: 2, o: 3 * n + 2, q, price, start: c.start }); } }); }
    for (const c of Object.values(S.counts)) if (c.start) for (const [p, v] of Object.entries(c.prices || {})) if (L[p] && !L[p].price) L[p].price = v; // цена начального остатка известна с первого дня
    for (const x of Object.values(L)) x.p0 = x.price;
    for (const [id, i] of Object.entries(S.invoices)) { const o = slot(i.date, c => sawInv(c, id)); for (const l of i.lines) if (l.p) {
      const q = l.qty * (l.k || 1); if (q) ev.push({ p: l.p, date: i.date, k: 0, o, q, price: l.sum / q });
    } }
    for (const d of Object.values(S.days)) if (d.date !== opt.skip && (d.status !== 'draft' || (opt.drafts && d.date >= (S.today || '')))) { const o = 1 + slot(d.date, c => sawDay(c, d));
      for (const [p, q] of Object.entries(d.status === 'draft' ? total(build(d, S)) : d.issue || {})) if (q) ev.push({ p, date: d.date, k: 1, o, q, price: d.status !== 'draft' && (d.price || {})[p] }); }
    ev.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.o - b.o);
    for (const e of ev) {
      const x = L[e.p]; if (!x || (to && e.date > to)) continue;
      const inside = !from || e.date >= from;
      const first = !x.since || (e.start && x.since === e.date && (!x.moved || e.q > x.end)); x.since = x.since || e.date; if (e.k < 2) x.moved = true;
      if (e.k === 0) {
        if (e.price) x.price = x.end > 0 && x.price ? (x.end * x.price + e.q * e.price) / (x.end + e.q) : e.price;
        x.end = rnd(x.end + e.q); x.lots.push({ date: e.date, q: e.q });
        if (inside) { x.in = rnd(x.in + e.q); x.inSum += e.q * e.price; } else { x.open = x.end; x.openP = x.price; }
        continue;
      }
      let q = e.k === 1 ? e.q : rnd(x.end - e.q);
      if (e.k === 2 && e.start && first && q < 0 && x.p0) x.price = x.end > 0 && x.price ? (x.end * x.price - q * x.p0) / (x.end - q) : x.p0;
      x.end = rnd(x.end - q);
      if (e.k === 1) {
        // проведённый день держит цену своего бланка, чтобы ведомость сходилась с требованиями
        if (inside) { x.out = rnd(x.out + q); x.outSum += q * (e.price ? rnd(e.price, 2) : x.price); } x.at[e.date] = x.price;
        if (x.end < -0.0005 && !x.neg) x.neg = { date: e.date, q: x.end };
      } else {
        x.neg = null; if (e.price && !x.price) x.price = e.price;
        // первый остаток — это начало учёта, а не излишек; в тот же день его можно поправить
        if (inside && e.start && first) { x.open = rnd(x.open - q); x.openP = x.p0 || x.price; } else if (inside) { x.adj = rnd(x.adj - q); x.adjSum -= q * x.price; }
        if (q < 0) { x.lots.push({ date: e.date, q: -q }); q = 0; }
      }
      if (!inside) { x.open = x.end; x.openP = x.price; }
      while (q > 0.0005 && x.lots.length) { const t = Math.min(q, x.lots[0].q); x.lots[0].q = rnd(x.lots[0].q - t); q = rnd(q - t); if (x.lots[0].q < 0.0005) x.lots.shift(); }
    }
    return L;
  }

  const inMonth = (d, ym) => d && d.slice(0, 7) === ym;
  const monthEnd = ym => iso(new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0));
  const normUnit = u => { const s = (u || '').toLowerCase().trim().replace(/\.$/, ''); return /^(килограмм|кг|kg)/.test(s) ? 'кг' : /^(литр|л$|l$)/.test(s) ? 'л' : 'шт'; };
  const accUnit = u => piece(u) ? 'шт' : u;
  // Накладная в килограммах, а учёт в пачках с известным весом: сколько пачек в одном килограмме
  const inOne = (unit, x) => x && piece(x.u) && x.g > 0 && normUnit(unit) === (x.gu === 'мл' ? 'л' : 'кг') ? rnd(1000 / x.g, 6) : null;

  // Ошибки одной накладной
  function checkInvoice(i, S) {
    const r = [], add = (lvl, text) => r.push({ lvl, text });
    if (!i.no) add('bad', 'нет номера');
    if (!i.date || i.noDay) add('bad', 'нет дня поставки');
    if (i.date && S.today && i.date > S.today) add('bad', 'день поставки ещё не наступил');
    if (!i.basis) add('warn', 'не указано основание (договор или счёт-фактура)');
    let t = 0;
    for (const l of i.lines) {
      t += +l.sum || 0;
      if (!(l.qty > 0)) add('bad', `${l.name || 'строка ' + (i.lines.indexOf(l) + 1)}: не указано количество`); else if (!(l.sum > 0)) add('bad', `${l.name || 'строка ' + (i.lines.indexOf(l) + 1)}: не указана цена`);
      if (Math.abs(l.qty * l.price - l.sum) > 0.5) add('bad', `${l.name}: ${num(l.qty)} × ${num(l.price)} = ${num(l.qty * l.price, 2)}, а записано ${num(l.sum, 2)}`);
      if (!l.p) add('bad', `${l.name || 'строка ' + (i.lines.indexOf(l) + 1)}: не выбран продукт для склада`);
      if (l.calc) add('warn', `${l.name}: ${l.calc === 'sum' ? 'суммы' : 'цены'} в документе нет, посчитана программой`);
    }
    if (i.total != null && Math.abs(t - i.total) > 0.5) add('bad', `сумма строк ${num(t, 2)}, а в итоге ${num(i.total, 2)}`);
    const u = i.lines.filter(l => l.p && S.products[l.p] && !(l.k && l.k !== 1) && !l.okUnit && inOne(l.unit, S.products[l.p]) !== 1 && normUnit(l.unit) !== accUnit(S.products[l.p].u));
    if (u.length) add('warn', 'единица не та: ' + u.map(l => `${l.name} — «${l.unit}», учёт в «${S.products[l.p].u}»`).join('; '));
    return r;
  }

  function checkDay(d, S) {
    const r = [], add = (lvl, text) => r.push({ lvl, text }), nm = p => S.products[p] ? S.products[p].n : p;
    const k = d.kids || {};
    if (!((+k.s || 0) + (+k.y || 0))) add('bad', 'не указано число детей');
    const hole = {};
    if (d.lines) for (const l of d.lines) if (l.q == null) (hole[l.d] = hole[l.d] || []).push(nm(l.p));
    for (const [id, ps] of Object.entries(hole)) add('bad', `${S.dishes[id] ? S.dishes[id].n : id}: не записано, сколько взято — ${ps.join(', ')}`);
    if (d.lines && d.status === 'paper') {
      const w = d.lines.filter(l => l.pc && l.q), rs = w.map(l => l.q / l.pc).sort((a, b) => a - b), med = rs[rs.length >> 1];
      for (const l of w) if (Math.abs(Math.log(l.q / l.pc / med)) > 0.7) add('bad', `${S.dishes[l.d].n}, ${nm(l.p)}: на всех ${num(l.q)}, на ребёнка ${num(l.pc, 5)} — не сходится с остальными строками (должно быть около ${num(l.q / med, 4)})`);
      const t = total(d.lines);
      for (const [p, v] of Object.entries(d.paper || {})) {
        if (v.q != null && Math.abs(v.q - (t[p] || 0)) > 0.005) add('bad', `${nm(p)}: по блюдам ${num(t[p] || 0)}, в итоге ${num(v.q)}`);
        if (v.one != null && med) { const e = v.q / med, dec = (String(v.one).split('.')[1] || '').length; if (Math.abs(v.one - e) > 0.501 * 10 ** -dec) add('bad', `${nm(p)}: итого на одного ${num(v.one, 4)}, а должно быть ${num(e, 3)}`); }
        if (v.sum != null && Math.abs(v.q * v.price - v.sum) > 0.5) add('bad', `${nm(p)}: сумма ${num(v.sum, 2)}, а должно быть ${num(v.q * v.price, 2)}`);
      }
    }
    // блюдо по техкарте требует продукт, а в списании дня его нет
    if (d.status === 'paper' && !d.lines && d.meals) {
      const skip = new Set(((S.months[d.date.slice(0, 7)] || {}).partial) || []);
      for (const id of Object.values(d.meals).flat()) for (const it of (S.dishes[id] || { items: [] }).items)
        if (it.s && !skip.has(it.p) && !(d.issue || {})[it.p]) add('bad', `${S.dishes[id].n}: по техкарте нужно «${nm(it.p)}», а в списании за день его нет`);
    }
    return r;
  }

  // Продукты, по которым часть списания не внесена и склад с тех пор не пересчитан
  function unknown(S, ym) {
    const r = new Set();
    for (const [m, x] of Object.entries(S.months)) if (m <= ym) for (const p of x.partial || [])
      if (!Object.values(S.counts).some(c => p in c.items && c.date.slice(0, 7) >= m && c.date.slice(0, 7) <= ym)) r.add(p);
    return r;
  }

  function audit(S, ym, today) {
    const R = [], add = (lvl, area, text, go) => R.push({ lvl, area, text, go }), nm = p => S.products[p] ? S.products[p].n : p;
    const from = ym + '-01', end = monthEnd(ym), to = end < today ? end : today, M = S.months[ym] || {};
    const L = ledger(S, from, end), skip = unknown(S, ym);
    const inv = Object.entries(S.invoices).filter(([, i]) => inMonth(i.date, ym)), days = Object.values(S.days).filter(d => inMonth(d.date, ym)).sort((a, b) => a.date < b.date ? -1 : 1);
    const made = days.filter(d => d.status !== 'draft'), last0 = (made[made.length - 1] || {}).date;
    for (const [id, i] of inv) for (const c of checkInvoice(i, S)) add(c.lvl, 'Накладные', `${i.no ? `№ ${i.no}` : i.noDay ? 'За месяц' : `От ${ru(i.date)}`}: ${c.text}`, { v: 'nakladnye', id });
    const nk = made.filter(d => !((+((d.kids || {}).s) || 0) + (+((d.kids || {}).y) || 0)));
    if (nk.length) add('bad', 'Меню-требования', nk.length === 1 ? `${ru(nk[0].date)}: не указано число детей` : `Не указано число детей: ${nk.length} дн. (${nk.slice(0, 3).map(d => ru(d.date).slice(0, 5)).join(', ')}${nk.length > 3 ? '…' : ''})`, { v: 'den', date: nk[0].date });
    for (const d of made) for (const c of checkDay(d, S)) if (c.text !== 'не указано число детей') add(c.lvl, 'Меню-требования', `${ru(d.date).slice(0, 5)}: ${c.text}`, { v: 'den', date: d.date });
    const nil = p => made.find(d => (d.issue || {})[p] && !L[p].at[d.date] && !(d.price || {})[p]), free = Object.keys(L).filter(p => !skip.has(p) && (nil(p) || (L[p].end > 0 && !L[p].price)));
    if (free.length) add('bad', 'Склад', `Нет цены, расход считается по 0 сом: ${free.slice(0, 5).map(nm).join(', ')}${free.length > 5 ? ` и ещё ${free.length - 5}` : ''}. Откройте требование, нажмите на графу «Цена» и впишите`, { v: 'den', date: (free.map(nil).find(Boolean) || {}).date || last0 });
    const last = made.length ? made[made.length - 1].date : null;
    if (last) { const gap = []; const begin = [...Object.values(S.days).filter(d => d.status !== 'draft'), ...Object.values(S.counts).filter(c => !c.start)].map(d => d.date).sort()[0]; for (let x = from > begin ? from : begin; x <= (to < last ? to : last); x = plus(x, 1)) if (works(S, x) && !made.some(d => d.date === x)) gap.push(x); if (gap.length) add('warn', 'Меню-требования', `Рабочие дни без выдачи: ${gap.map(x => ru(x).slice(0, 5)).join(', ')}. Если сад не работал, приложите приказ`, { v: 'den', date: gap[0] }); }
    for (const d of made) { const c = Object.entries(d.price || {}).filter(([p, v]) => v && L[p] && L[p].at[d.date] && Math.abs(rnd(v, 2) - rnd(L[p].at[d.date], 2)) > 0.005); if (c.length) add('warn', 'Меню-требования', `${ru(d.date).slice(0, 5)}: после выдачи внесли или исправили накладную, цена изменилась: ${c.slice(0, 4).map(([p, v]) => `${nm(p)} ${num(v, 2)} → ${num(L[p].at[d.date], 2)}`).join(', ')}${c.length > 4 ? ` и ещё ${c.length - 4}` : ''}. Нажмите «Исправить», сохраните и подшейте новый бланк`, { v: 'den', date: d.date }); }
    const uns = made.filter(d => !d.signed);
    if (uns.length) add('warn', 'Меню-требования', `Нет отметки, что подписанный бланк подшит: ${uns.length} из ${made.length}`, { v: 'den', date: uns[0].date });
    for (const [p, x] of Object.entries(L)) if (x.neg && inMonth(x.neg.date, ym)) add('bad', 'Склад', `${nm(p)}: списано больше, чем получено. С ${ru(x.neg.date).slice(0, 5)} минус, на конец месяца ${num(x.end)} ${S.products[p].u}`, { v: 'sklad' });
    for (const [p, x] of Object.entries(L)) {
      const sh = S.products[p].shelf; if (!sh || skip.has(p) || x.end <= 0 || !x.lots.length) continue;
      const age = Math.round((at(to) - at(x.lots[0].date)) / 864e5);
      if (age > sh) add('bad', 'Склад', `${nm(p)}: по книге лежит ${num(x.end)} ${S.products[p].u}, самая старая поставка — ${age} дн. назад (условный срок ${sh} дн.)`, { v: 'sklad' });
    }
    const known = Object.entries(L).filter(([p]) => !skip.has(p)), rest = known.reduce((a, [, x]) => a + x.end * x.price, 0), got = known.reduce((a, [, x]) => a + x.inSum, 0);
    const cnt = Object.values(S.counts).filter(c => inMonth(c.date, ym)).sort((a, b) => a.date < b.date ? 1 : -1)[0];
    if (!cnt && (got || made.length)) add('bad', 'Склад', `Нет пересчёта склада за месяц. По книге должно лежать продуктов на ${num(rest, 0)} сом — подтвердите актом`, { v: 'sklad', count: 1 });
    if (cnt) for (const [p, x] of Object.entries(L)) if (Math.abs(x.adj) > 0.005) add('warn', 'Склад', `${nm(p)}: при пересчёте ${x.adj < 0 ? 'не хватило' : 'излишек'} ${num(Math.abs(x.adj))} ${S.products[p].u} (${num(Math.abs(x.adjSum), 0)} сом). Нужно объяснение в акте`, { v: 'sklad' });
    for (const [p, v] of Object.entries(M.paper || {})) {
      const s = rnd(days.reduce((a, d) => a + ((d.issue || {})[p] || 0), 0)), pr = L[p] ? L[p].price : v.price;
      if (Math.abs(s - v.q) > 0.05) add('warn', 'Ведомость на бумаге', `${nm(p)}: по дням ${num(s)}, в графе «к-во» ${num(v.q)}`, { v: 'vedomost' });
      if (Math.abs(v.q * v.price - v.sum) > 0.5) add('bad', 'Ведомость на бумаге', `${nm(p)}: ${num(v.q)} × ${num(v.price)} = ${num(v.q * v.price, 2)}, а записано ${num(v.sum, 2)}`, { v: 'vedomost' });
      if (Math.abs(pr - v.price) > 0.5) add('bad', 'Ведомость на бумаге', `${nm(p)}: цена ${num(v.price)}, а по накладной ${num(pr, 2)}`, { v: 'vedomost' });
    }
    for (const d of made) for (const [p, v] of Object.entries(d.paper || {})) { const pr = L[p] && L[p].price; if (pr && v.price && Math.abs(pr - v.price) > 0.5) add('bad', 'Меню-требования', `${ru(d.date).slice(0, 5)}: ${nm(p)} — цена ${num(v.price)}, а по накладной ${num(pr, 2)} за ${S.products[p].u}`, { v: 'den', date: d.date }); }
    for (const n of M.notes || []) add(n.lvl || 'warn', n.area || 'Исправления на бумаге', n.t, n.date ? { v: 'den', date: n.date } : null);
    if (skip.size) add('warn', 'Склад', `Ноябрь внесён только по лицевой стороне ведомости: по ${skip.size} продуктам остаток неизвестен, пока их не пересчитают`, { v: 'sklad' });
    const used = new Set(days.flatMap(d => Object.values(d.meals || {}).flat())), dr = [...used].filter(id => S.dishes[id] && !S.dishes[id].ok);
    if (dr.length) add('warn', 'Техкарты', `Не утверждены техкарты блюд из меню: ${dr.length}`, { v: 'tehkarty' });
    return R.sort((a, b) => (a.lvl === 'bad' ? 0 : 1) - (b.lvl === 'bad' ? 0 : 1));
  }

  // На сколько детей хватит склада для блюда
  function portions(dish, have, S) {
    let min = Infinity, who = null;
    for (const it of dish.items) if (it.s) { const n = Math.max(0, have[it.p] || 0) * per(S.products[it.p]) / it.s; if (n < min) { min = n; who = it.p; } }
    return { n: min === Infinity ? null : Math.floor(min + 1e-6), who };
  }

  // Чего не хватит на запланированные меню
  function order(S, today) {
    const need = {}, dd = Object.values(S.days).filter(d => d.status === 'draft' && d.date >= today && Object.values(d.meals || {}).flat().length).sort((a, b) => a.date < b.date ? -1 : 1);
    for (const d of dd) for (const [p, q] of Object.entries(total(build(d, S)))) need[p] = rnd((need[p] || 0) + q);
    const L = ledger(S), rows = [];
    for (const [p, q] of Object.entries(need)) { const have = Math.max(0, L[p].end); if (q > have + 0.0005) rows.push({ p, need: q, have, buy: Math.ceil(rnd((q - have) * (piece(S.products[p].u) ? 1 : 2))) / (piece(S.products[p].u) ? 1 : 2), price: L[p].price }); }
    return { days: dd, rows };
  }

  // Составляет меню на пустые дни: привычный порядок дня, без повторов рядом, из того, что есть на складе.
  // only — составить один приём пищи, остальные блюда дня остаются
  function plan(dates, S, base, avoid = {}, only) {
    const T = { ...S, days: { ...S.days } }, out = {}, all = Object.entries(S.dishes).filter(([, x]) => !x.off && x.items.length && x.items.every(i => i.s != null)), days = d => Math.round(at(d) / 864e5);
    const ids = d => Object.values(d.meals || {}).flat(), meat = x => (x.items.find(i => i.p === 'govyadina') || { s: 0 }).s;
    // Завтрак, обед и полдник берут свои блюда; для ужина и других приёмов своих техкарт может не быть, тогда подходят любые этого вида
    const list0 = meals(S), base3 = ['b', 'l', 't'], kind = (c, m) => { const a = all.filter(([, x]) => x.kind === c), own = a.filter(([, x]) => x.meal === m || x.meal === 'any'); return base3.includes(m) && own.length ? own : a; };
    const core = x => x.items.reduce((a, i) => ['moloko', 'kartofel', 'sahar', 'rmaslo'].includes(i.p) || i.s < (a ? a.s : 0) ? a : i, null);
    for (const date of [...dates].sort()) {
      const D = base(date), k = D.kids || {}, n = (+k.s || 0) + (+k.y || 0) + (+D.staff || 0), L = ledger(T, null, date, { skip: date, drafts: true }), have = Object.fromEntries(Object.entries(L).map(([p, x]) => [p, x.end]));
      const hist = Object.values(T.days).filter(d => d.date !== date && ids(d).length), used = {}, near = {}; for (const d of hist) for (const id of new Set(ids(d))) { used[id] = (used[id] || 0) + 1; const g = Math.abs(days(d.date) - days(date)); if (!(near[id] <= g)) near[id] = g; }
      const gap = id => Math.min(near[id] == null ? 21 : near[id], 21), on = Object.fromEntries(list0.map(x => [x.k, []])), today = [], ok = x => portions(x, have, S).n >= n;
      const add = (m, id) => { if (!id) return; on[m].push(id); today.push(id); for (const i of S.dishes[id].items) have[i.p] -= i.s * n / per(S.products[i.p]); };
      const far = (c, m) => Math.min(21, ...kind(c, m).map(([id]) => gap(id)));
      const best = (c, m, test = () => true, extra) => { const r = kind(c, m).filter(([id, x]) => test(id, x) && !today.includes(id)).map(([id, x]) => {
        const q = portions(x, have, S).n, g = gap(id), big = core(x); let s = g; if (!base3.includes(m) && x.meal === m) s += 8;
        if (g < 5) s -= 50; if (g % 7 === 0 && near[id] != null) s += 3; if ((avoid[date] || []).includes(id)) s -= 30;
        const buy = x.items.reduce((a, i) => { const need = i.s * n / per(S.products[i.p]); return a + Math.max(0, need - Math.max(0, have[i.p])) * L[i.p].price; }, 0) / (n || 1);
        s += q < n ? -40 - 3 * buy : Math.min(6, Math.log2(q / (n || 1) + 0.01) * 2); // не хватает: берём то, что дешевле докупить
        if (big && today.some(t => { const b = core(S.dishes[t]); return b && b.p === big.p && b.p !== 'muka'; })) s -= 30;
        if (meat(x) >= 20 && hist.some(d => Math.abs(days(d.date) - days(date)) < 6 && ids(d).some(t => S.dishes[t] && meat(S.dishes[t]) >= 20))) s -= 40;
        if (meat(x) && today.some(t => meat(S.dishes[t]))) s -= 15;
        return [s, id]; }).sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : 1)); return r.length && (!extra || r[0][0] > 0) ? r[0][1] : null; };
      const usual = (c, m, test = () => true) => (kind(c, m).filter(([id, x]) => test(id, x)).sort((a, b) => (base3.includes(m) ? 0 : (b[1].meal === m) - (a[1].meal === m)) || (used[b[0]] || 0) - (used[a[0]] || 0) || (a[0] < b[0] ? -1 : 1))[0] || [])[0];
      const drink = m => best('drink', m, (id, x) => id !== usual('drink', m) && id !== usual('drink', 'b', (_, y) => y.meal === 'b') && gap(id) > 6 && ok(x)) || usual('drink', m);
      const fill = ({ k: m, set }) => { let main = null; for (const c of COURSE) if ((set || []).includes(c)) {
        if (c === 'soup' && set.includes('main')) { main = best('main', m); if (main) today.push(main); const soup = best('soup', m); if (main) today.pop(); add(m, soup); } // второе выбирается первым: оно дороже
        else if (c === 'main') add(m, main || best('main', m));
        else if (c === 'salad' || c === 'add') { if (far(c, m) > 1) add(m, best(c, m, (_, x) => ok(x), true)); }
        else if (c === 'bread') add(m, usual('bread', m));
        else if (c === 'drink') add(m, m === 'b' ? usual('drink', 'b', (_, x) => x.meal === 'b') || usual('drink', 'b') : drink(m));
        else add(m, best(c, m)); } };
      if (only) for (const [m, a] of Object.entries(D.meals || {})) if (m !== only) { on[m] = []; for (const id of a) if (S.dishes[id]) add(m, id); else on[m].push(id); }
      for (const x of list0) if (!only || x.k === only) fill(x);
      out[date] = on; T.days[date] = { ...D, meals: on };
    }
    return out;
  }

  root.Core = { sawDay, sawInv, whole, per, nu, amount, inOne, plan, MEALS, COURSE, everyMeal, meals, mealsOf, daysOff, workWeek, wday, closed, works, week, nextWork, rnd, num, ru, iso, at, plus, monday, piece, build, total, ledger, checkInvoice, checkDay, audit, unknown, portions, order, monthEnd, normUnit, inMonth };
})(typeof self !== 'undefined' ? self : globalThis);
