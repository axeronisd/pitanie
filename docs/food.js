// Калории, белки, жиры, углеводы и витамины: справочник, свои значения сада и рацион каждого ребёнка за день.
(function (root) {
  const C = root.Core, DB = root.FoodDB;
  // Столбцы: ключ, полное название, единица, знаков после запятой. Первые четыре есть всегда, остальные сад выбирает сам
  const NUT = [['k', 'Калорийность', 'ккал', 0], ['p', 'Белки', 'г', 1], ['f', 'Жиры', 'г', 1], ['u', 'Углеводы', 'г', 1], ['a', 'Витамин A', 'мкг', 0], ['b1', 'Витамин B1', 'мг', 2], ['b2', 'Витамин B2', 'мг', 2], ['c', 'Витамин C', 'мг', 1], ['d', 'Витамин D', 'мкг', 1], ['e', 'Витамин E', 'мг', 1], ['pp', 'Витамин PP', 'мг', 1], ['ca', 'Кальций', 'мг', 0], ['fe', 'Железо', 'мг', 1]];
  const KEYS = NUT.map(x => x[0]), BASE = KEYS.slice(0, 4), USUAL = ['a', 'b1', 'b2', 'c'];
  const cols = S => { const v = (S.settings || {}).vits, on = Array.isArray(v) ? v : USUAL; return NUT.filter(([k]) => BASE.includes(k) || on.includes(k)); };
  const words = s => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-яңөү0-9]+/g, ' ').trim().split(' ');
  const known = {}, find = name => name in known ? known[name] : (known[name] = (w => DB.find(r => r[2].split('|').some(a => a.split('+').every(t => t[0] === '=' ? w.includes(t.slice(1)) : w.some(x => x.startsWith(t))))) || null)(words(name)));
  const byKey = k => DB.find(r => r[0] === k) || null, off = x => x == null || isNaN(x);
  // Запись справочника как состав продукта: на 100 г, для жидкостей на 100 мл
  const fromRef = (r, ml) => { const [key, n, , a, o, src] = r, q = ml && o.d ? o.d : 1; return { per: '100', un: ml ? 'мл' : 'г', w: o.w || null, x: o.x || 0, key, n, src, vary: !!o.v, v: Object.fromEntries(KEYS.map((k, i) => [k, off(a[i]) ? null : C.rnd(a[i] * q, NUT[i][3])])) }; };
  // Состав продукта: вписанный садом важнее справочника. null — данных нет
  function of(pr) {
    const r = find(pr.n), ml = C.nu(pr) === 'мл', o = pr.food, ref = r ? fromRef(r, ml) : null;
    if (!o || !o.v || off(o.v.k) || (o.per === '1' && !C.piece(pr.u))) return ref && { ...ref, own: false }; // учёт перевели со штук на вес — значения «на штуку» больше не подходят
    return { per: o.per === '1' ? '1' : '100', un: o.un || 'г', w: +o.w || null, x: +o.x || 0, v: Object.fromEntries(KEYS.map(k => [k, off(o.v[k]) ? null : o.v[k]])), own: true, n: r && r[1], ref };
  }
  const label = (pr, f) => f.per === '1' ? `1 ${pr.u}` : `100 ${f.un}`, unit = pr => C.piece(pr.u) && !(pr.g > 0), empty = f => KEYS.every(k => !f.v[k]);
  // Во сколько раз умножить состав, если взяли q единиц учёта; null — неизвестен вес одной штуки
  function times(pr, f, q) {
    if (empty(f)) return 0; if (f.per === '1') return q;
    const one = !C.piece(pr.u) ? 1000 : pr.g > 0 ? +pr.g : f.w; if (!one) return null;
    const ml = C.nu(pr) === 'мл', r = find(pr.n), d = r && r[4].d || 1, same = ml === (f.un === 'мл') ? 1 : ml ? d : 1 / d;
    return q * one * same / 100 * (1 - Math.min(100, f.x) / 100);
  }
  const calc = v => C.rnd((v.p || 0) * 4 + (v.f || 0) * 9 + (v.u || 0) * 4, 0); // сколько ккал выходит из белков, жиров и углеводов

  // Список продуктов: все или только те, что были в накладных
  function list(S, bought) {
    const inv = new Set(Object.values(S.invoices).flatMap(i => i.lines.map(l => l.p))), rows = Object.entries(S.products).filter(([p, x]) => bought ? inv.has(p) : !x.off).sort((a, b) => a[1].o - b[1].o).map(([p, pr]) => { const f = of(pr); return { p, pr, f, old: !f && !!(pr.food && pr.food.v), heavy: !!f && unit(pr) && f.per !== '1' && !f.w && !empty(f) }; });
    return { rows, none: rows.filter(r => !r.f), heavy: rows.filter(r => r.heavy), vary: rows.filter(r => r.f && !r.f.own && r.f.vary), cols: cols(S), bought };
  }

  // Что съедает один ребёнок за день. Выданное на блюдо делится на детей сада, детей яслей и сотрудников так, как относятся их нормы в техкарте:
  // сотрудники получают порцию сада, правка «взято на всех» меняет каждую порцию во столько же раз. Пока не выдано — по составленному меню
  const GROUPS = [['s', 'Сад'], ['y', 'Ясли']], zero = () => Object.fromEntries(KEYS.map(x => [x, 0])), sum = (a, g) => a.reduce((t, x) => { for (const k of KEYS) t[k] += x.v[g][k]; return t; }, zero());
  function day(D, S) {
    const live = D.status === 'draft' || !!D.over, lines = live ? C.build(D, S) : D.lines || [], k = D.kids || {}, kid = { s: +k.s || 0, y: +k.y || 0 }, staff = +D.staff || 0;
    const rows = lines.length || live ? lines.filter(l => l.q) : Object.entries(D.issue || {}).filter(([, q]) => q).map(([p, q]) => ({ p, q })); // внесены только итоги дня — без блюд
    const pcs = rows.filter(l => l.pc).map(l => l.q / l.pc).sort((a, b) => a - b), all = kid.s + kid.y + staff || Math.round(pcs[pcs.length >> 1] || 0); if (!(kid.s + kid.y)) kid.s = all - staff; // на бумаге без числа детей — по остальным строкам
    const pair = x => x && x.s > 0 | x.y > 0 ? [+x.s || 0, x.y == null ? +x.s || 0 : +x.y] : null, tech = (d, p) => pair(((S.dishes[d] || { items: [] }).items).find(x => x.p === p));
    const usual = {}, like = d => usual[d] = usual[d] || (a => { const s = a.reduce((t, x) => t + x[0], 0); return s ? [1, a.reduce((t, x) => t + x[1], 0) / s] : [1, 1]; })(((S.dishes[d] || { items: [] }).items).map(pair).filter(Boolean));
    const miss = new Set(), part = new Set(), show = cols(S).map(x => x[0]), dishes = [];
    for (const l of rows) {
      const pr = S.products[l.p]; if (!pr) continue; const [a, b] = pair(l) || tech(l.d, l.p) || like(l.d), den = a * (kid.s + staff) + b * kid.y; if (!(den > 0)) continue;
      const f = of(pr), m = f ? times(pr, f, l.q) : null, q = { s: l.q * a / den, y: l.q * b / den }; if (m == null) miss.add(l.p); else if (m && show.some(x => f.v[x] == null)) part.add(l.p);
      const one = w => Object.fromEntries(KEYS.map(x => [x, m ? (f.v[x] || 0) * m * w / den : 0])); let d = dishes.find(x => x.m === l.m && x.d === l.d); if (!d) dishes.push(d = { m: l.m, d: l.d, parts: [] });
      d.parts.push({ p: l.p, q, no: m == null, v: { s: one(a), y: one(b) } });
    }
    for (const d of dishes) d.v = { s: sum(d.parts, 's'), y: sum(d.parts, 'y') };
    const meals = [...new Set(dishes.map(d => d.m))].map(m => { const a = dishes.filter(d => d.m === m); return { m, dishes: a, v: { s: sum(a, 's'), y: sum(a, 'y') } }; });
    const groups = GROUPS.filter(([g]) => kid[g] > 0).map(([g, t]) => ({ g, t, n: kid[g], v: sum(dishes, g) }));
    return { date: D.date, n: kid.s + kid.y, staff, groups, meals, miss: [...miss], part: [...part], plan: D.status === 'draft', same: groups.length > 1 && lines.length > 0 && Math.abs(groups[0].v.k - groups[1].v.k) < 0.5, any: rows.length + lines.length > 0, cols: cols(S), norm: norms(S) };
  }
  const norms = S => { const n = (S.settings || {}).norm || {}; return { s: n.s || {}, y: n.y || {} }; }, share = (v, n) => v != null && n > 0 ? v / n * 100 : null;
  function month(ym, S) {
    const rows = Object.values(S.days).filter(d => C.inMonth(d.date, ym)).sort((a, b) => a.date < b.date ? -1 : 1).map(d => day(d, S)).filter(r => r.any), norm = norms(S), uniq = k => [...new Set(rows.flatMap(r => r[k]))];
    const groups = GROUPS.map(([g, t]) => { const days = rows.flatMap(r => r.groups.filter(x => x.g === g).map(x => ({ date: r.date, plan: r.plan, n: x.n, v: x.v }))); return { g, t, days, avg: Object.fromEntries(KEYS.map(k => [k, days.length ? days.reduce((a, r) => a + r.v[k], 0) / days.length : null])) }; }).filter(x => x.days.length);
    return { ym, rows, groups, norm, cols: cols(S), miss: uniq('miss'), part: uniq('part'), same: rows.some(r => r.same), dark: rows.filter(r => !r.n).map(r => r.date) };
  }
  root.Food = { NUT, KEYS, BASE, USUAL, cols, find, byKey, fromRef, of, label, unit, times, calc, list, day, month, norms, share, GROUPS };
})(typeof self !== 'undefined' ? self : globalThis);
