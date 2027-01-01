// Проверка математики независимой моделью. node test/math.js [число прогонов]
// Модель — настоящий склад в граммах: привезли, взяли, испортилось, взвесили. Программа видит только документы,
// внесённые в разное время, и обязана прийти к тому же остатку, тем же суммам и тем же замечаниям.
require('../site/core.js'); require('../site/docs.js');
const C = globalThis.Core, Docs = globalThis.Docs, RUNS = +process.argv[2] || 600; let n = 0, bad = 0;
const ok = (t, v, x) => { n++; if (!v) { bad++; if (bad < 25) console.log('ОШИБКА', t, x === undefined ? '' : JSON.stringify(x).slice(0, 400)); } }, near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
let seed = 1; const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, int = (a, b) => a + Math.floor(rand() * (b - a + 1)), pick = a => a[int(0, a.length - 1)], yes = p => rand() < p;
const P = { muka: { n: 'Мука', u: 'кг', o: 1 }, moloko: { n: 'Молоко', u: 'л', o: 2 }, yaico: { n: 'Яйцо', u: 'шт', o: 3 }, sol: { n: 'Соль', u: 'кг', o: 4 } }, ALL = Object.keys(P), pcs = p => P[p].u === 'шт';
const blank = () => ({ products: JSON.parse(JSON.stringify(P)), dishes: {}, settings: {}, months: {}, log: {}, counts: {}, invoices: {}, days: {}, today: '2027-12-31' });

// 1. Требование: норма × дети, целыми граммами
for (let i = 0; i < RUNS * 5; i++) {
  const S = blank(), s = int(0, 150), y = int(0, 40), w = int(0, 9), items = ALL.filter(() => yes(.7)).map(p => pcs(p) ? { p, s: int(1, 20) / 10, y: int(1, 20) / 10 } : { p, s: int(1, 2500) / 10, y: int(1, 2500) / 10 });
  S.dishes.a = { n: 'А', items }; S.dishes.b = { n: 'Б', items: items.slice(0, 2) }; const D = { date: '2027-01-04', status: 'draft', kids: { s, y }, staff: w, meals: { b: ['a'], l: ['b', 'a'], t: [] } }, L = C.build(D, S), T = C.total(L), want = {};
  for (const d of ['a', 'b', 'a']) for (const it of S.dishes[d].items) { const ten = Math.round(it.s * 10) * (s + w) + Math.round(it.y * 10) * y; // десятые доли грамма или штуки
    const q = pcs(it.p) ? Math.ceil(ten / 10) : ten ? Math.max(1, Math.floor((ten + 50) / 100)) : 0; want[it.p] = (want[it.p] || 0) + q; }
  for (const p in want) ok('норма × дети', near(T[p] || 0, pcs(p) ? want[p] : want[p] / 100), { p, got: T[p], want: want[p], s, y, w });
  const F = Docs.req(D, S); for (const p in F.t) { ok('итог на одного', !(s + y + w) || near(F.one[p] * (s + y + w), F.t[p], 1e-9)); ok('итог = сумма строк', near(F.t[p], F.lines.filter(l => l.p === p).reduce((a, l) => a + l.q, 0), 1e-6)); }
}

// 2. Настоящий склад против книги
function world() {
  const S = blank(), real = {}, later = [], loss = {}, per = {}; let at = 0, no = 0; for (const p of ALL) { real[p] = 0; loss[p] = 0; }
  const stamp = () => String(++at).padStart(6, '0'), unit = p => pcs(p) ? 1 : 10, kg = (p, g) => pcs(p) ? g : g / 1000, t0 = '2027-01-04', N = int(6, 45), posted = d => S.days[d] && S.days[d].status !== 'draft';
  const count = (date, ps) => { const k = Object.keys(S.counts).filter(x => x.startsWith(date)).length, start = !Object.values(S.days).some(d => d.date <= date), L = C.ledger(S, null, date);
    S.counts[date + (k ? '_' + (k + 1) : '')] = { date, at: stamp(), ...(start ? { start } : {}), seen: { day: !!posted(date), inv: Object.keys(S.invoices).filter(i => S.invoices[i].date === date) }, items: Object.fromEntries(ps.map(p => [p, kg(p, real[p])])), prices: Object.fromEntries(ps.filter(p => !L[p].price).map(p => [p, int(100, 9000) / 100])) }; return Object.keys(S.counts).pop(); };
  const tell = (date, before, f) => { for (const [id, c] of Object.entries(S.counts)) if (c.date === date && before.includes(id)) f(c.seen); }; // ответ на вопрос «до пересчёта или после»
  const isBefore = date => { const was = Object.keys(S.counts).filter(k => S.counts[k].date === date); return () => Object.keys(S.counts).filter(k => S.counts[k].date === date && !was.includes(k)); };
  for (let i = 0, d = t0; i < N; i++, d = C.plus(d, 1)) {
    const date = d, acts = [];
    if (i === 0) { for (const p of ALL) real[p] = int(0, 900) * unit(p); count(date, ALL); } // начальный остаток утром первого дня
    if (yes(.3)) acts.push(() => { const id = 'i' + ++no, ps = ALL.filter(() => yes(.6)), lines = ps.map(p => { const g = int(1, 600) * unit(p), k = yes(.2) ? .5 : 1; real[p] += g; return { p, name: P[p].n, unit: P[p].u === 'шт' ? 'шт' : P[p].u, qty: kg(p, g) / k, k, price: 0, sum: int(100, 500000) / 100 }; }); if (!ps.length) return;
      const after = isBefore(date), put = () => { S.invoices[id] = { no: String(no), date, basis: 'д', lines }; tell(date, after(), s => s.inv.push(id)); }; yes(.25) ? later.push([int(1, 5), put]) : put(); });
    if (yes(.8)) acts.push(() => { const issue = {}; for (const p of ALL) if (yes(.8)) { const g = Math.min(real[p], int(1, 120) * unit(p)); if (g) { issue[p] = kg(p, g); real[p] -= g; } }
      const after = isBefore(date), put = () => { const L = C.ledger(S, null, date, { skip: date }); S.days[date] = { date, status: 'done', issue, kids: { s: 50, y: 0 }, price: Object.fromEntries(Object.keys(issue).map(p => [p, C.rnd(L[p].price, 4)])) }; tell(date, after(), s => { s.day = true; }); }; yes(.15) ? later.push([int(1, 3), put]) : put(); });
    if (i && yes(.12)) acts.push(() => { const p = pick(ALL), g = Math.min(real[p], int(1, 60) * unit(p)); real[p] -= g; loss[p] += g; }); // испортилось или украли; в первый день повторный пересчёт правит начальный остаток
    if (yes(.15)) acts.push(() => count(date, ALL.filter(() => yes(.7)).concat(pick(ALL)).filter((x, j, a) => a.indexOf(x) === j)));
    acts.sort(() => rand() - .5).forEach(f => f());
    for (const x of later.slice()) if (x[0]-- <= 0) { x[1](); later.splice(later.indexOf(x), 1); }
  }
  for (const x of later) x[1](); const end = C.plus(t0, N); count(end, ALL); return { S, real, loss, kg, end, t0 };
}
for (let r = 0; r < RUNS; r++) { seed = r + 1; const { S, real, loss, kg, end, t0 } = world(), L = C.ledger(S);
  // последний пересчёт совпадает всегда; важнее, что без него книга сходится со складом с точностью до порчи
  for (const p of ALL) { ok('остаток = на весах', near(L[p].end, kg(p, real[p])), { r, p }); ok('пересчёты нашли ровно порчу', near(L[p].adj, -kg(p, loss[p]), 2e-3), { r, p, adj: L[p].adj, loss: kg(p, loss[p]) }); ok('книга не уходит в минус', !L[p].neg || loss[p], { r, p, neg: L[p].neg }); }
  let prev = null; for (let ym = t0.slice(0, 7); ym <= end.slice(0, 7); ym = C.plus(C.monthEnd(ym), 1).slice(0, 7)) { const M = C.ledger(S, ym + '-01', C.monthEnd(ym)), V = Docs.ved(ym, S), days = Object.values(S.days).filter(d => C.inMonth(d.date, ym)); let gap = 0, sum = 0;
    for (const p of ALL) { const x = M[p], iss = days.reduce((a, d) => a + (d.issue[p] || 0), 0); ok('начало + приход − расход ± пересчёт = конец', near(x.open + x.in - x.out + x.adj, x.end, 2e-3), { r, ym, p, x }); ok('начало месяца = конец прошлого', !prev || near(prev[p].end, x.open), { r, ym, p }); ok('к-во в ведомости = сумма по дням', near(x.out, iss, 1e-3)); gap += .005 * x.out + .01; }
    for (const d of days) { const F = Docs.req({ ...d, lines: undefined }, S); sum += F.all; gap += .005 * ALL.length; for (const p in F.t) ok('сумма = к-во × цена', near(F.sum[p], F.t[p] * F.price[p], .0051)); }
    ok('ведомость = сумма требований', near(V.all, sum, gap), { r, ym, ved: V.all, sum, gap }); ok('итог ведомости = сумма строк', near(V.all, V.rows.reduce((a, x) => a + (x.sum || 0), 0), .006)); prev = M; }
}

// 3. Средняя цена: своя бухгалтерия по деньгам, документы внесены вовремя
for (let r = 0; r < RUNS; r++) { seed = 7000 + r; const S = blank(); let q = 0, v = 0, d = '2027-01-04'; for (let i = 0; i < int(5, 40); i++, d = C.plus(d, 1)) {
  if (yes(.4) || !i) { const g = int(1, 500) / 10, s = int(100, 90000) / 100; S.invoices['i' + i] = { date: d, lines: [{ p: 'muka', qty: g, k: 1, sum: s }] }; q += g; v += s; } const pr = q > 1e-9 ? v / q : 0, out = Math.min(Math.floor(q * 100) / 100, int(0, 300) / 100); if (out && pr) { S.days[d] = { date: d, status: 'done', issue: { muka: out }, kids: { s: 1 } }; v -= out * pr; q -= out; if (q < 5e-4) { q = 0; v = 0; } }
  const L = C.ledger(S).muka; ok('средняя цена', !q || near(L.price, v / q, 1e-3 * (1 + v / q)), { r, i, got: L.price, want: v / q, q }); ok('деньги на складе', near(L.end * L.price, v, .02 + 2e-3 * Math.abs(v)), { r, i }); } }

// Начальный остаток смешивается с накладной того же дня по деньгам: 30 кг по 40 и 70 кг по 36,5
{ const S = blank(); S.invoices.i = { date: '2027-01-04', lines: [{ p: 'muka', qty: 30, k: 1, sum: 1200 }] }; S.counts.c = { date: '2027-01-04', at: '1', start: true, seen: { day: false, inv: ['i'] }, items: { muka: 100 }, prices: { muka: 36.5 } }; const x = C.ledger(S).muka; ok('цена смешанного начала', near(x.price, (30 * 40 + 70 * 36.5) / 100) && x.end === 100 && x.open === 70 && !x.adj, x); }

// 4. Закупка: с ней хватает, без неё нет
for (let r = 0; r < RUNS; r++) { seed = 20000 + r; const S = blank(); S.today = '2027-01-04'; S.dishes.a = { n: 'А', items: ALL.map(p => ({ p, s: pcs(p) ? 1 : int(1, 200), y: 1 })) }; S.counts.c = { date: '2027-01-04', at: '1', start: true, seen: { day: false, inv: [] }, items: Object.fromEntries(ALL.map(p => [p, pcs(p) ? int(0, 300) : int(0, 3000) / 100])), prices: {} };
  for (const d of ['2026-12-30', '2027-01-04', '2027-01-05', '2027-01-06']) S.days[d] = { date: d, status: 'draft', kids: { s: int(0, 90), y: 0 }, meals: { b: ['a'], l: [], t: [] } };
  const O = C.order(S, S.today), left = add => { S.invoices = add ? { z: { date: '2027-01-04', lines: O.rows.map(x => ({ p: x.p, qty: x.buy, k: 1, sum: 1 })) } } : {}; return C.ledger(S, null, null, { drafts: true }); }; ok('прошедший день в заявку не входит', O.days.length === 3);
  const a = left(false), b = left(true); for (const p of ALL) { ok('заказано то, чего не хватает', (a[p].end < -.0005) === O.rows.some(x => x.p === p), { r, p, end: a[p].end }); ok('с заявкой хватает', b[p].end > -.0005, { r, p }); ok('лишнего не больше полкило', !O.rows.some(x => x.p === p) || b[p].end < (pcs(p) ? 1 : .5)); } }

// 5. Ревизия: чистый месяц без замечаний, каждая ошибка называется
const clean = () => { const S = blank(); S.today = '2027-02-01'; S.dishes.a = { n: 'Хлеб', ok: true, items: [{ p: 'muka', s: 20, y: 20 }] };
  S.counts['2027-01-04'] = { date: '2027-01-04', at: '1', start: true, seen: { day: false, inv: [] }, items: { muka: 10 }, prices: { muka: 36 } }; S.invoices.i1 = { no: '1', date: '2027-01-06', basis: 'Договор', total: 1800, lines: [{ p: 'muka', name: 'Мука', unit: 'Килограмм', qty: 50, price: 36, sum: 1800, k: 1 }] };
  for (let d = '2027-01-04'; d <= '2027-01-29'; d = C.plus(d, 1)) if (C.isWork(d) && !C.isHoliday(d)) { const D = { date: d, status: 'done', kids: { s: 50, y: 0 }, meals: { b: ['a'], l: [], t: [] }, signed: true }; D.lines = C.build(D, S); D.issue = C.total(D.lines); D.price = { muka: 36 }; S.days[d] = D; }
  S.counts['2027-01-29'] = { date: '2027-01-29', at: '2', seen: { day: true, inv: [] }, items: { muka: C.ledger(S).muka.end } }; return S; }, aud = S => C.audit(S, '2027-01', '2027-02-01');
{ const a = aud(clean()); ok('чистый месяц без замечаний', !a.length, a); }
for (const [t, f, re] of [
  ['нет номера', S => { S.invoices.i1.no = ''; }, /нет номера/], ['арифметика накладной', S => { S.invoices.i1.lines[0].sum = 1900; S.invoices.i1.total = 1900; }, /× 36 = 1.800/], ['итог накладной', S => { S.invoices.i1.total = 1700; }, /сумма строк/], ['строка без цены', S => { S.invoices.i1.lines[0].sum = 0; S.invoices.i1.lines[0].price = 0; S.invoices.i1.total = 0; }, /не указана цена/], ['строка без количества', S => { S.invoices.i1.lines[0].qty = 0; }, /не указано количество/],
  ['пропущенный день', S => { delete S.days['2027-01-13']; }, /без выдачи: 13\.01/], ['нет детей', S => { S.days['2027-01-13'].kids = { s: 0 }; }, /не указано число детей/], ['бланк не подшит', S => { S.days['2027-01-13'].signed = false; }, /1 из 19/], ['списали больше остатка', S => { S.days['2027-01-05'].issue.muka = 30; delete S.counts['2027-01-29']; }, /списано больше, чем получено/], ['недостача', S => { S.counts['2027-01-29'].items.muka -= 2; }, /не хватило 2 кг \(72 сом\)/], ['излишек', S => { S.counts['2027-01-29'].items.muka += 2; }, /излишек 2 кг/],
  ['нет пересчёта', S => { S.counts = { s: { ...S.counts['2027-01-04'], date: '2026-12-31' } }; }, /Нет пересчёта/], ['нет цены', S => { S.counts['2027-01-04'].prices = {}; S.days['2027-01-04'].price = {}; }, /Нет цены.*Мука/], ['накладную внесли задним числом', S => { S.invoices.i2 = { ...S.invoices.i1, no: '2', date: '2027-01-11', total: 5000, lines: [{ ...S.invoices.i1.lines[0], price: 100, sum: 5000 }] }; }, /цена изменилась: Мука 36 → /], ['техкарта не утверждена', S => { S.dishes.a.ok = false; }, /Не утверждены техкарты/], ['единица не та', S => { S.invoices.i1.lines[0].unit = 'мешок'; }, /единица не та/]])
{ const S = clean(); f(S); const a = aud(S); ok('ревизия: ' + t, a.some(x => re.test(x.text)), a.map(x => x.text)); }

console.log(bad ? `ОШИБОК: ${bad} из ${n}` : `ok  все проверки сошлись: ${n}`); process.exitCode = bad ? 1 : 0;
