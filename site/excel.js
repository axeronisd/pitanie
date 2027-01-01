// Бланки в Excel. Библиотека грузится только при выгрузке.
(function (root) {
  const C = root.Core, LIB = 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js';
  const MON = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
  const thin = { style: 'thin', color: { argb: 'FF444444' } }, box = { top: thin, left: thin, bottom: thin, right: thin };
  const mname = ym => MON[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4);
  let wait;
  const load = () => root.ExcelJS ? Promise.resolve() : wait || (wait = new Promise((ok, no) => { const s = document.createElement('script'); s.src = LIB; s.onload = ok; s.onerror = () => { wait = null; no(new Error('Не загрузилась библиотека Excel')); }; document.head.append(s); }));
  function sheet(wb, name, land, widths) {
    const ws = wb.addWorksheet(name.slice(0, 31), { pageSetup: { paperSize: 9, orientation: land ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: .4, right: .4, top: .5, bottom: .5, header: .2, footer: .2 } } });
    widths.forEach((w, i) => ws.getColumn(i + 1).width = w); return ws;
  }
  const put = (ws, r, c, v, o = {}) => { const x = ws.getCell(r, c); x.value = v === undefined ? null : v; if (!(v && v.richText)) x.font = { name: 'Times New Roman', size: o.size || 11, bold: !!o.b }; x.alignment = { wrapText: o.wrap !== false, vertical: 'middle', horizontal: o.h || (typeof v === 'number' || (v && v.formula) ? 'right' : 'left'), textRotation: o.rot || 0 }; if (o.box) x.border = box; return x; };
  const line = (ws, r, a, o = {}) => a.forEach((v, i) => put(ws, r, i + 1, v, { box: true, ...o }));
  const wide = (ws, r, n, v, o) => { ws.mergeCells(r, 1, r, n); put(ws, r, 1, v, { wrap: false, ...o }); };
  const name = (S, p) => S.products[p] ? S.products[p].n : p;

  const BLUE = { argb: 'FF1C3F95' }, ink = x => { x.font = { ...x.font, color: BLUE }; return x; }, D = root.Docs;
  const rich = (a, size = 11) => ({ richText: a.map(([text, o = {}]) => ({ text, font: { name: 'Times New Roman', size, bold: o.b !== false, italic: !!o.i, underline: !!o.u, ...(o.v ? { color: BLUE } : {}) } })) });
  const gap = (v, n) => { const k = Math.max(0, n - String(v || '').length), l = k >> 1; return '\u00a0'.repeat(l) + (v || '') + '\u00a0'.repeat(k - l); };
  const note = (ws, r, n, d) => { if (d) wide(ws, r, n, 'Внесено в программу с бумажного бланка. Подлинник — бумажный бланк с подписями.', { size: 8 }); };

  // Меню-требование: графы как на бланке сада
  function request(wb, d, S) {
    const F = D.req(d, S), { cols, t } = F, n = cols.length + 1, k = d.kids || {};
    const ws = sheet(wb, 'Требование ' + C.ru(d.date).slice(0, 5), true, [27, ...cols.map(() => 6.4)]), e = n - 4; let r = 1;
    const top = (v, right) => { ws.mergeCells(r, 1, r, e); put(ws, r, 1, v, { b: 1, wrap: false }); ws.mergeCells(r, e + 1, r, n); put(ws, r, e + 1, right, { b: 1, wrap: false }); r++; };
    top('Наименование учреждение', 'Утверждаю');
    top(rich([[D.head(S, 'reqName') + 'МЕНЮ-ТРЕБОВАНИЕ на выдачу продуктов питания'], [gap(C.ru(d.date).slice(0, 5), 14), { u: 1, v: 1 }], ['20'], [gap(d.date.slice(2, 4), 4), { u: 1, v: 1 }], ['год']]), 'Директор д/с');
    top(rich([['Количество довольствующихся воспитанников'], [gap(F.kids ? F.kids + (+k.y && +k.s ? ` (${+k.s}+${+k.y})` : '') : '', 10), { u: 1, v: 1 }], ['чел.Сотрудников'], [gap(+d.staff || '', 10), { u: 1, v: 1 }], ['чел.']]), d.status === 'draft' ? 'ЧЕРНОВИК' : null);
    ws.mergeCells(r, 1, r + 1, 1); put(ws, r, 1, 'Меню', { b: 1, size: 13, h: 'center', box: true }); ws.mergeCells(r, 2, r, n); put(ws, r, 2, 'Наименование продуктов,подлежащих закладке в котел', { b: 1, size: 10, h: 'center', box: true }); r++;
    cols.forEach((c, i) => { const x = put(ws, r, i + 2, c ? c.label : null, { b: 1, size: 10, box: true, rot: 90, h: 'center' }); if (c && !c.print) ink(x); }); ws.getCell(r, 1).border = box; ws.getRow(r++).height = 50;
    for (const s of F.parts) {
      put(ws, r, 1, s.title, { b: 1, h: 'center', box: true }); ws.mergeCells(r, 2, r, n); put(ws, r, 2, null, { box: true }); r++;
      s.rows.forEach((w, i) => {
        const x = put(ws, r, 1, null, { box: true }); x.value = rich([[`${i + 1}.  `], [w.name, { b: false, v: 1 }]]);
        cols.forEach((c, j) => { const l = c && w.cells[c.p], y = put(ws, r, j + 2, !l ? null : l.q == null ? '?' : `${C.num(l.q)}\n${gap('', Math.max(1, 9 - C.num(l.pc, 5).length))}${C.num(l.pc, 5)}`, { size: 8, box: true, h: 'left' }); if (l && l.q != null) { ink(y).border = { ...box, diagonal: { up: true, down: false, style: 'thin', color: { argb: 'FF444444' } } }; } });
        ws.getRow(r++).height = 24;
      });
    }
    line(ws, r, Array(n).fill(null)); ws.getRow(r++).height = 9;
    const row = (title, f) => { put(ws, r, 1, title, { b: 1, box: true }); cols.forEach((c, j) => ink(put(ws, r, j + 2, c && t[c.p] ? f(c.p, j) : null, { size: 10, h: 'center', box: true }))); ws.getRow(r++).height = 17; };
    row('Итого на одного человека', p => C.rnd(F.one[p], F.one[p] < 0.001 ? 4 : 3)); row('Итого к выдаче', p => t[p]); row('Цена', p => F.price[p]);
    row('На сумму', (p, j) => { const c = ws.getColumn(j + 2).letter; return { formula: `ROUND(${c}${r - 2}*${c}${r - 1},2)`, result: F.sum[p] }; });
    r += 1; put(ws, r, 2, 'выдал:', { b: 1, wrap: false }); put(ws, r, 12, 'принял:', { b: 1, wrap: false }); r += 2; note(ws, r, n, d.status === 'paper');
    return ws;
  }

  // Накопительная ведомость: строки и графы как на бланке сада
  function month(wb, ym, S) {
    const V = D.ved(ym, S), n = V.cols + 5, ws = sheet(wb, 'Накопительная ведомость', true, [4, 21, ...Array(V.cols).fill(4.7), 7.5, 7, 9]); let r = 1;
    wide(ws, r++, n, 'Накопительная  ведомость', { b: 1, size: 13, h: 'center' });
    wide(ws, r++, n, rich([[D.head(S, 'vedName') + '      “'], [gap('', 6), { u: 1 }], ['”'], [gap(V.month, 22), { u: 1, v: 1 }], [`${V.year}-ж.`]], 12), { h: 'center' }); r++;
    line(ws, r, ['№', 'Наименнование продуктов', ...Array(V.cols).fill(null), 'к-во', 'цена', 'сумма'], { b: 1, h: 'center' }); V.days.forEach((d, i) => ink(put(ws, r, i + 3, +d.date.slice(8), { h: 'center', box: true }))); ws.getRow(r++).height = 32;
    const A = ws.getColumn(3).letter, Z = ws.getColumn(V.cols + 2).letter, Q = ws.getColumn(n - 2).letter, P = ws.getColumn(n - 1).letter;
    V.rows.forEach((x, i) => {
      put(ws, r, 1, i + 1, { b: 1, h: 'center', box: true }); put(ws, r, 2, x.label, { b: 1, box: true });
      for (let j = 0; j < V.cols; j++) ink(put(ws, r, j + 3, V.days[j] ? (V.days[j].issue || {})[x.p] || null : null, { size: 10, h: 'center', box: true }));
      ink(put(ws, r, n - 2, x.out ? { formula: `ROUND(SUM(${A}${r}:${Z}${r}),3)`, result: x.out } : null, { h: 'center', box: true })); ink(put(ws, r, n - 1, x.price, { h: 'center', box: true })); ink(put(ws, r, n, x.out ? { formula: `ROUND(${Q}${r}*${P}${r},2)`, result: x.sum } : null, { h: 'center', box: true })); ws.getRow(r++).height = 17;
    });
    note(ws, r + 1, n, V.days.some(d => d.status === 'paper'));
  }

  // Акт списания с отчётом: вдоль листа, графы как на бланке сада
  function report(wb, ym, S, today) {
    const A = D.act(ym, S, [], today), s = S.settings, n = 14, ws = sheet(wb, 'Акт списания', false, [4.5, 17, ...['', '', '', ''].flatMap(() => [7.5, 6.8, 9.5])]), nm = `«${D.head(S, 'actName')}»`, who = k => [s[k] || gap('', 16), s[k] ? {} : { u: 1 }]; let r = 1;
    wide(ws, r++, n, `Акт списания продуктов питания д/с ${nm}`, { b: 1, size: 13, h: 'center' });
    ws.mergeCells(r, 1, r, n); put(ws, r, 1, rich([['Мы нижеподписавщиеся комиссия в составе: представитель профкомитета '], who('actUnion'), [', медсестра '], who('nurse'), [' и повар '], who('cook'), [' председатель родительского комитета '], who('actParents'), [' составили настоящий акт, в том, что действительно были списаны нижеследующие продукты питания из бюджетных/внебюджетных средств за'], [gap(A.month, 12), { u: 1, v: 1 }], [`${A.year} г.`]], 10.5), { h: 'center' }); ws.getRow(r++).height = 44;
    wide(ws, r++, n, 'Отчет', { b: 1, size: 13, h: 'center' }); wide(ws, r++, n, rich([[`${nm}  д/с`], [gap('', 10), { u: 1 }], ['за'], [gap(A.month, 16), { u: 1, v: 1 }], [`${A.year} г.`]], 12), { h: 'center' }); r++;
    const t = { b: 1, h: 'center', box: true, size: 10.5 }; ws.mergeCells(r, 1, r + 1, 1); put(ws, r, 1, '№', t); ws.mergeCells(r, 2, r + 1, 2); put(ws, r, 2, 'наименование продуктов', t);
    [`Остаток на ${C.ru(A.from).slice(0, 5)}`, 'Приход', 'Расход', `Остаток на ${C.ru(A.till).slice(0, 5)}`].forEach((x, i) => { ws.mergeCells(r, 3 + i * 3, r, 5 + i * 3); put(ws, r, 3 + i * 3, x, t); ['к-во', 'цена', 'сумма'].forEach((y, j) => put(ws, r + 1, 3 + i * 3 + j, y, t)); }); for (const c of [1, 2]) ws.getCell(r + 1, c).border = box; r += 2; const top = r;
    A.rows.forEach((x, i) => {
      put(ws, r, 1, i + 1, t); put(ws, r, 2, x.label, t); const o = { h: 'center', box: true, size: 10 };
      ['o', 'i', 'e', 'z'].forEach((g, j) => { const c = 3 + j * 3, v = x[g], q = ws.getColumn(c).letter + r, p = ws.getColumn(c + 1).letter + r;
        ink(put(ws, r, c, !v ? null : g === 'z' ? { formula: `ROUND(C${r}+F${r}-I${r}${x.adj ? (x.adj > 0 ? '+' : '') + x.adj : ''},3)`, result: v.q } : v.q, o)); ink(put(ws, r, c + 1, v ? v.price : null, o)); ink(put(ws, r, c + 2, !v ? null : g === 'i' ? v.sum : { formula: `ROUND(${q}*${p},2)`, result: v.sum }, o)); });
      ws.getRow(r++).height = 17;
    });
    if (A.adj.length) { r++; ws.mergeCells(r, 1, r, n); put(ws, r, 1, `По пересчёту склада: ${A.adj.join(', ')}.`, { size: 10 }); ws.getRow(r++).height = 15 * Math.ceil(A.adj.join(', ').length / 95 + .3); }
    ws.pageSetup.printTitlesRow = `${top - 2}:${top - 1}`; note(ws, r + 1, n, Object.values(S.days).some(d => C.inMonth(d.date, ym) && d.status === 'paper'));
  }

  function stock(wb, ym, S) {
    const L = C.ledger(S, ym + '-01', C.monthEnd(ym)), un = C.unknown(S, ym), ps = Object.keys(S.products).filter(p => L[p].open || L[p].in || L[p].out || L[p].adj).sort((a, b) => S.products[a].o - S.products[b].o);
    const ws = sheet(wb, 'Движение продуктов', true, [4, 26, 6, 11, 11, 11, 13, 11, 12, 30]); let r = 1;
    wide(ws, r++, 10, `Движение продуктов за ${mname(ym)} г. ${S.settings.name || ''}`, { b: 1, size: 13, h: 'center' });
    line(ws, r++, ['№', 'Продукт', 'Ед.', 'Остаток на начало', 'Приход', 'Расход', 'Пересчёт (+/−)', 'Остаток на конец', 'Сумма остатка, сом', 'Примечание'], { b: 1, h: 'center', size: 10 });
    ps.forEach((p, i) => { const x = L[p]; line(ws, r, [i + 1, name(S, p), S.products[p].u, x.open, x.in, x.out, x.adj, { formula: `ROUND(D${r}+E${r}-F${r}+G${r},3)`, result: x.end }, C.rnd(x.end * x.price, 2), un.has(p) ? 'Расход внесён не полностью' : x.end < 0 ? 'Списано больше, чем получено' : null], { size: 10 }); r++; }); r++;
    wide(ws, r, 10, 'Составил: ____________________');
  }

  function invoice(wb, i, S, k) {
    const ws = sheet(wb, 'Накладная ' + k, false, [4, 34, 13, 10, 10, 12, 26]); let r = 1;
    wide(ws, r++, 7, `Накладная № ${i.no || '____'} от ${i.noDay ? '____ ' + mname(i.date.slice(0, 7)) : C.ru(i.date)} г.`, { b: 1, size: 13 }); wide(ws, r++, 7, `Поставщик: ${i.sup || '____'}   Основание: ${i.basis || '____'}`);
    line(ws, r++, ['№', 'Товар', 'Ед.', 'Кол-во', 'Цена', 'Сумма', 'Продукт на складе'], { b: 1, h: 'center' }); const a = r;
    i.lines.forEach((l, j) => line(ws, r++, [j + 1, l.name, l.unit, l.qty, l.price, l.sum, l.p ? name(S, l.p) + (l.k && l.k !== 1 ? ` (×${C.num(l.k)} ${S.products[l.p].u})` : '') : '—'], { size: 10 }));
    line(ws, r, [null, 'Итого', null, null, null, { formula: `SUM(F${a}:F${r - 1})`, result: C.rnd(i.lines.reduce((x, l) => x + (+l.sum || 0), 0), 2) }, null], { b: 1 });
  }

  // Недельное меню: как утверждает директор
  function menu(wb, mon, S) {
    const M = D.menu(mon, S), g = S.settings; if (!M.days.some(x => x.day && x.day.meals && Object.values(x.day.meals).flat().length)) return;
    const n = M.days.length, w = Math.max(20, Math.round(145 / n)), e = Math.max(6, n + 1), ws = sheet(wb, 'Меню ' + C.ru(mon).slice(0, 5), true, [13, ...M.days.map(() => w)]); let r = 1;
    const right = v => { ws.mergeCells(r, e - 1, r, e); put(ws, r++, e - 1, v, { b: 1, size: 12, h: 'center' }); };
    right(M.W.ok); right(D.head(S, 'menuHead')); ws.getRow(r - 1).height = 32; right('___________' + (g.director || ''));
    wide(ws, r++, n + 1, M.title, { b: 1, size: 14, h: 'center' });
    line(ws, r, [M.W.time, ...M.days.map(x => x.title)], { b: 1, size: 12, h: 'center' }); ws.getRow(r++).height = 30;
    for (const x of M.rows) {
      put(ws, r, 1, `${x.title.join('\n')}\n${x.time}`, { b: 1, size: 11, h: 'center', rot: 90, box: true });
      x.cells.forEach((c, i) => { const y = put(ws, r, i + 2, null, { h: 'center', box: true }); if (c.length) y.value = rich(c.flatMap((z, j) => [[z.name + ' ', { i: 1 }], [z.out + (j < c.length - 1 ? '\n' : ''), { b: false, i: 1 }]]), 12); });
      ws.getRow(r++).height = Math.max(96, ...x.cells.map(c => c.reduce((a, z) => a + Math.ceil((z.name.length + z.out.length + 1) / (w - 2)) * 16.5, 8)));
    }
    r++; for (const [t, v] of [[M.W.nurse, g.nurse], [M.W.cook, g.cook]]) { ws.mergeCells(r, 2, r, 3); put(ws, r, 2, t, { b: 1, size: 12, h: 'center' }); ws.mergeCells(r, 4, r, 5); put(ws, r++, 4, v || null, { b: 1, size: 12 }); }
  }

  function act(wb, c, S) {
    const L = C.ledger(S, null, c.date), base = 'Пересчёт ' + C.ru(c.date).slice(0, 5), twin = wb.worksheets.filter(w => w.name.startsWith(base)).length, ws = sheet(wb, base + (twin ? ` (${twin + 1})` : ''), false, [4, 28, 7, 13, 13, 13, 14]); let r = 1;
    wide(ws, r++, 7, `Акт пересчёта продуктов на складе от ${C.ru(c.date)} г.`, { b: 1, size: 13, h: 'center' }); wide(ws, r++, 7, S.settings.name || '', { h: 'center' });
    line(ws, r++, ['№', 'Продукт', 'Ед.', 'По книге', 'Фактически', 'Разница', 'Сумма, сом'], { b: 1, h: 'center' });
    Object.keys(c.items).sort((a, b) => S.products[a].o - S.products[b].o).forEach((p, i) => { const b = (c.book || {})[p] != null ? c.book[p] : L[p].end; line(ws, r, [i + 1, name(S, p), S.products[p].u, b, c.items[p], { formula: `ROUND(E${r}-D${r},3)`, result: C.rnd(c.items[p] - b) }, C.rnd((c.items[p] - b) * (L[p].price || (c.prices || {})[p] || 0), 2)], { size: 10 }); r++; });
    r++; wide(ws, r++, 7, `Причина расхождений: ${c.why || '________________________________________'}`); r++; wide(ws, r++, 7, 'Комиссия: ____________________   ____________________   ____________________');
  }

  // Раскладка всех блюд для проверки и подписи
  function cards(wb, S) {
    const ws = sheet(wb, 'Техкарты', false, [26, 14, 26, 12, 14, 40]); ws.pageSetup.fitToPage = false; ws.pageSetup.scale = 66; let r = 1, pt = 110; const PAGE = 1080, K = [['kasha', 'Каши'], ['soup', 'Супы'], ['main', 'Вторые блюда'], ['salad', 'Салаты'], ['bake', 'Выпечка и фрукты'], ['drink', 'Напитки'], ['bread', 'Хлеб'], ['add', 'Добавки']];
    wide(ws, r++, 6, 'Утверждаю. Директор ____________________  «___» ____________ 20___ г.', { h: 'right' }); wide(ws, r++, 6, 'Техкарты: раскладка продуктов на одного ребёнка, брутто', { b: 1, size: 13, h: 'center' }); wide(ws, r++, 6, S.settings.name || '', { h: 'center' });
    line(ws, r, ['Блюдо', 'Выход', 'Продукт', 'На одного', 'На 100 детей', 'Откуда нормы'], { b: 1, h: 'center' }); ws.views = [{ state: 'frozen', ySplit: r }]; ws.pageSetup.printTitlesRow = `${r}:${r}`; r++;
    for (const [k, t] of K) {
      const a = Object.values(S.dishes).filter(x => !x.off && (x.kind || 'main') === k).sort((x, y) => x.n.localeCompare(y.n, 'ru')); if (!a.length) continue;
      const tall = d => Math.max(d.items.length * 15, Math.ceil(String(d.src || '').length / 42) * 13 + 2 * d.items.length), next = h => { if (pt + h > PAGE) { ws.getRow(r - 1).addPageBreak(); pt = 30; } pt += h; };
      next(15 + tall(a[0])); pt -= tall(a[0]); ws.mergeCells(r, 1, r, 6); put(ws, r++, 1, t, { b: 1, box: true });
      for (const d of a) { next(tall(d)); const from = r; for (const i of d.items) { const pr = S.products[i.p], u = C.nu(pr); line(ws, r++, [d.n, d.out, pr.n + (i.e ? ' *' : ''), i.s == null ? '' : `${C.num(i.s)}${i.y != null && i.y !== i.s ? '/' + C.num(i.y) : ''} ${u}`, i.s == null ? '' : `${C.num(i.s * 100 / C.per(pr))} ${pr.u}`, d.src], { size: 10 }); }
        if (r - from > 1) for (const c of [1, 2, 6]) ws.mergeCells(from, c, r - 1, c); const need = Math.ceil(String(d.src || '').length / 42) * 13; if (need > (r - from) * 15) for (let q = from; q < r; q++) ws.getRow(q).height = need / (r - from) + 2; else for (let q = from; q < r; q++) ws.getRow(q).height = 15; }
    }
    r++; wide(ws, r++, 6, '* Расчётная норма: в документах сада её не было, подобрана по расходу и закупке за ноябрь 2026 г.', { size: 9 }); r++; wide(ws, r++, 6, 'Медсестра ____________________        Старший повар ____________________');
  }

  function notes(wb, ym, S, today) {
    const ws = sheet(wb, 'Замечания', false, [4, 14, 24, 80]); let r = 1; wide(ws, r++, 4, `Проверка перед ревизией, ${mname(ym)} г.`, { b: 1, size: 13 });
    line(ws, r++, ['№', 'Важность', 'Раздел', 'Что не так'], { b: 1 }); C.audit(S, ym, today).forEach((x, i) => line(ws, r++, [i + 1, x.lvl === 'bad' ? 'исправить' : 'проверить', x.area, x.text], { size: 10 }));
    const lg = Object.values((S.log[ym] || {}).items || {}).concat(Object.entries(S.log).filter(([m]) => m !== ym).flatMap(([, x]) => Object.values(x.items || {}).filter(e => e.ym === ym))).sort((a, b) => a.at < b.at ? -1 : 1);
    const w2 = sheet(wb, 'Журнал изменений', false, [18, 24, 70, 40]); line(w2, 1, ['Когда', 'Кто', 'Что', 'Причина'], { b: 1 }); lg.forEach((e, i) => line(w2, i + 2, [new Date(e.at).toLocaleString('ru-RU'), e.who, e.what, e.why || ''], { size: 10 }));
  }

  // Состав продуктов и рацион на одного человека в день
  const NH = ([, t, u]) => `${t.replace('Витамин ', 'Вит. ').replace('Калорийность', 'Калории')}, ${u}`, NF = n => n ? '0.' + '0'.repeat(n) : '0', numf = (x, n) => { x.numFmt = NF(n); return x; };
  function food(wb, L, S) {
    const Fd = root.Food, n = L.cols.length + 4, ws = sheet(wb, 'Состав продуктов', false, [5, 27, 12, ...L.cols.map(() => 9.5), 9]); let r = 1;
    wide(ws, r++, n, 'Пищевая ценность продуктов', { b: 1, size: 13, h: 'center' }); wide(ws, r++, n, `${S.settings.name ? S.settings.name + '. ' : ''}На 100 г (100 мл) съедобной части`, { h: 'center' });
    line(ws, r, ['№', 'Продукт', 'На сколько', ...L.cols.map(NH), 'Отходы, %'], { b: 1, h: 'center', size: 10 }); ws.getRow(r).height = 30; ws.views = [{ state: 'frozen', ySplit: r, xSplit: 2 }]; ws.pageSetup.printTitlesRow = `${r}:${r}`; r++;
    L.rows.forEach(({ p, pr, f }, i) => { put(ws, r, 1, i + 1, { box: true, size: 10 }); put(ws, r, 2, pr.n + (f && f.own ? '*' : ''), { box: true, size: 10 }); put(ws, r, 3, f ? Fd.label(pr, f) + (Fd.unit(pr) && f.per !== '1' && f.w ? ` (1 ${pr.u} — ${C.num(f.w)} ${f.un})` : '') : '', { box: true, size: 10, h: 'center' });
      L.cols.forEach(([k, , , d], j) => { const x = f && f.v[k], c = put(ws, r, 4 + j, x == null ? null : x, { box: true, size: 10, h: 'center' }); numf(c, d); if (f && f.own && (!f.ref || x !== f.ref.v[k])) ink(c); }); put(ws, r, n, f && f.per !== '1' && f.x ? f.x : null, { box: true, size: 10, h: 'center' }); r++; });
    r++; wide(ws, r++, n, 'Справочные значения: USDA National Nutrient Database for Standard Reference, Release 28. Углеводы без клетчатки.', { size: 9 }); if (L.rows.some(x => x.f && x.f.own)) wide(ws, r++, n, '* состав вписал или сверил с упаковкой сад', { size: 9 }); r++; wide(ws, r++, n, `Медсестра ____________________ ${S.settings.nurse || ''}`);
  }
  function diet(wb, M, S) {
    const Fd = root.Food, one = !!M.date, n = M.cols.length + 2, ws = sheet(wb, one ? `Рацион ${C.ru(M.date)}` : `Рацион ${M.ym}`, false, [one ? 30 : 18, 9, ...M.cols.map(() => 10)]), L = i => ws.getColumn(i).letter; let r = 1;
    const o = { box: true, size: 10, h: 'center' }, head = (t, b) => { ws.mergeCells(r, 1, r, 2); put(ws, r, 1, t, { b, box: true, size: 10 }); ws.getCell(r, 2).border = box; }, row = (t, f, b = 1) => { head(t, b); M.cols.forEach((c, j) => f(c, j)); return r++; };
    const calc = (j, f, x, d, b) => numf(put(ws, r, 3 + j, x == null ? null : { formula: f, result: C.rnd(x, d) }, { ...o, b }), d), num = (j, x, d, b) => numf(ink(put(ws, r, 3 + j, x == null ? null : C.rnd(x, d), { ...o, b })), d);
    wide(ws, r++, n, one ? 'Что получает ребёнок за день' : 'Что получает ребёнок в день', { b: 1, size: 13, h: 'center' }); wide(ws, r++, n, `${S.settings.name ? S.settings.name + ', ' : ''}${one ? C.ru(M.date) : mname(M.ym)} г.${one && M.plan ? ' (по меню)' : ''}`, { h: 'center' });
    line(ws, r, [one ? 'Приём пищи, блюдо' : 'Дата', one ? '' : 'Детей', ...M.cols.map(NH)], { b: 1, h: 'center', size: 10 }); if (one) ws.mergeCells(r, 1, r, 2); ws.getRow(r).height = 30; ws.views = [{ state: 'frozen', ySplit: r }]; ws.pageSetup.printTitlesRow = `${r}:${r}`; r++;
    const title = m => { const x = C.everyMeal(S).find(x => x.k === m); return m ? (x ? x.n : m).replace(/^./, c => c.toUpperCase()) : 'Все продукты дня'; };
    for (const x of M.groups) { const g = x.g; let v, at; ws.mergeCells(r, 1, r, n); put(ws, r, 1, (g === 's' ? 'Ребёнок сада' : 'Ребёнок яслей') + (one ? `, детей: ${x.n}` : ''), { b: 1, box: true, size: 11 }); r++;
      if (one) { v = x.v; const tops = []; for (const m of M.meals) { const top = r, k = m.m ? m.dishes.length : 0; tops.push(top); row(title(m.m), ([c, , , d], j) => k ? calc(j, `SUM(${L(3 + j)}${top + 1}:${L(3 + j)}${top + k})`, m.v[g][c], d, 1) : num(j, m.v[g][c], d, 1)); if (k) for (const y of m.dishes) row('   ' + (S.dishes[y.d] || { n: y.d }).n, ([c, , , d], j) => num(j, y.v[g][c], d + 1), 0); }
        at = row('Всего за день', ([c, , , d], j) => calc(j, tops.map(t => L(3 + j) + t).join('+'), v[c], d, 1)); }
      else { v = x.avg; const a = r; for (const y of x.days) { put(ws, r, 1, C.ru(y.date) + (y.plan ? ' (по меню)' : ''), { box: true, size: 10 }); put(ws, r, 2, y.n, o); M.cols.forEach(([c, , , d], j) => num(j, y.v[c], d)); r++; } const b = r - 1; at = row('В среднем за день', ([c, , , d], j) => calc(j, `AVERAGE(${L(3 + j)}${a}:${L(3 + j)}${b})`, v[c], d, 1)); }
      const nr = row('Норма', ([c], j) => ink(put(ws, r, 3 + j, M.norm[g][c] > 0 ? M.norm[g][c] : null, o))); row('Выполнение нормы, %', ([c], j) => calc(j, `${L(3 + j)}${at}/${L(3 + j)}${nr}*100`, Fd.share(v[c], M.norm[g][c]), 0, 1)); }
    const list = a => a.map(p => name(S, p).toLowerCase()).join(', '); r++; wide(ws, r++, n, 'Посчитано по продуктам требования и порциям техкарт, отходы при чистке вычтены. Потери при варке не учтены.', { size: 9 });
    if (M.miss.length) wide(ws, r++, n, `Не вошли, нет данных о составе: ${list(M.miss)}.`, { size: 9 }); if (M.part.length) wide(ws, r++, n, `Состав известен не полностью: ${list(M.part)}.`, { size: 9 }); r++; wide(ws, r++, n, `Медсестра ____________________ ${S.settings.nurse || ''}`);
  }

  async function make(fill) { await load(); const wb = new root.ExcelJS.Workbook(); fill(wb); return new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }); }
  root.Excel = {
    day: (d, S) => make(wb => request(wb, d, S)),
    week: (mon, S) => make(wb => menu(wb, mon, S)),
    month: (ym, S, today) => make(wb => { report(wb, ym, S, today); month(wb, ym, S); stock(wb, ym, S); }),
    act: (c, S) => make(wb => act(wb, c, S)), cards: S => make(wb => cards(wb, S)),
    food: (L, S) => make(wb => food(wb, L, S)), diet: (M, S) => make(wb => diet(wb, M, S)),
    pack: (ym, S, today) => make(wb => {
      notes(wb, ym, S, today); report(wb, ym, S, today); month(wb, ym, S); stock(wb, ym, S);
      Object.values(S.invoices).filter(i => C.inMonth(i.date, ym)).sort((a, b) => a.date < b.date ? -1 : 1).forEach((i, k) => invoice(wb, i, S, k + 1));
      for (let m = C.monday(ym + '-01'); m <= C.monthEnd(ym); m = C.plus(m, 7)) menu(wb, m, S);
      Object.values(S.days).filter(d => C.inMonth(d.date, ym) && d.status !== 'draft' && d.lines).sort((a, b) => a.date < b.date ? -1 : 1).forEach(d => request(wb, d, S));
      Object.values(S.counts).filter(c => C.inMonth(c.date, ym)).forEach(c => act(wb, c, S));
    }), mname
  };
})(self);
