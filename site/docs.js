// Бланки сада: те же графы, порядок и подписи, что на бумаге. Одна модель для экрана и для Excel.
(function (root) {
  const C = root.Core;
  // Печатные графы меню-требования; остальные продукты дня встают в пустые графы
  const REQ = [['muka', 'мука'], ['chai', 'чай'], ['sol', 'соль'], ['sahar', 'сахар'], ['slmaslo', 'Масло сл'], ['rmaslo', 'Масло раст'], ['moloko', 'Молоко'], ['kartofel', 'Картоф'], ['luk', 'лук'], ['yaico', 'яйцо'], ['morkov', 'морковь'], ['suhofr', 'Сухоф.'], ['drozhzhi', 'дрожж'], ['kitlap', 'китлап']];
  const REQX = { govyadina: 'мясо', makarony: 'рожки', tomat: 'томат', manka: 'манка', perlovka: 'перловка' }, REQN = 21;
  // Печатные строки накопительной ведомости
  const VED = [['muka', 'Мука'], ['moloko', 'Молоко'], ['yaico', 'Яйцо'], ['govyadina', 'Мясо'], ['sahar', 'Сахар песок'], ['ris', 'Рис'], ['grechka', 'Гречка'], ['vermishel', 'Вермищель'], ['kitlap', 'Китлап'], ['chechevica', 'Чечевица'], ['perlovka', 'Перловка'], ['manka', 'Крупа манная'], ['suhofr', 'Сухофрукты'], ['rmaslo', 'Рафинированное'], ['slmaslo', 'Сливочное масло'], ['chai', 'Чай черный'], ['sol', 'Соль'], ['kisel', 'Кисель фруктовый'], ['kartofel', 'Картошка'], ['vanilin', 'Ванилин'], ['fasol', 'фасоль']], VEDN = 23;
  // Печатные строки месячного акта списания с отчётом
  const ACT = [['sahar', 'Сахар'], ['ris', 'Рис'], ['vermishel', 'Вермишель'], ['kitlap', 'Китлап'], ['makarony', 'Рожки'], ['muka', 'Мука'], ['testo', 'Сл тесто'], ['banan', 'Аксы б.б (банан)'], ['rmaslo', 'Раф масло'], ['yaico', 'Яйцо'], ['chai', 'Черный чай'], ['sol', 'Соль'], ['drozhzhi', 'Дрожжи'], ['govyadina', 'Мясо'], ['suhofr', 'Сух. Фрукт'], ['perlovka', 'Перловка'], ['chechevica', 'Чечевица'], ['psheno', 'Пшено'], ['goroh', 'Горох'], ['manka', 'Крупа ман'], ['grechka', 'Гречка'], ['fasol', 'Фасоль'], ['kartofel', 'Картошка'], ['morkov', 'Марковь'], ['luk', 'Лук'], ['svekla', 'Свекла']];
  const MON = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  const KG = ['Дүйшөмбү', 'Шейшемби', 'Шаршемби', 'Бейшемби', 'Жума', 'Ишемби', 'Жекшемби'];
  // Меню печатается на языке сада: слова бланка на кыргызском и на русском
  const WORDS = { kg: { ok: 'Бекитемин', week: (a, b) => `Жумалык меню \u00a0 ${a} ж - ${b}-ж`, time: 'Убактысы', days: KG, nurse: 'Медайым', cook: 'Башкы ашпозчу' }, ru: { ok: 'Утверждаю', week: (a, b) => `Меню на неделю \u00a0 ${a} – ${b}`, time: 'Время', days: ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'], nurse: 'Медсестра', cook: 'Старший повар' } };
  // Печатная строка бланка: продукт, который сад не использует, не занимает место; переименованный стоит под своим именем
  const line = (S, used) => ([p]) => S.products[p] && (!S.products[p].off || used(p)), label0 = (S, p, t) => S.products[p].own ? S.products[p].n : t;
  // Название приёма в меню стоит боком в две строки: перенос у пробела, ближайшего к середине
  const halves = t => { const a = [...t.matchAll(/ /g)].map(x => x.index).sort((x, y) => Math.abs(x - t.length / 2) - Math.abs(y - t.length / 2))[0]; return a ? [t.slice(0, a), t.slice(a + 1)] : [t]; };
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const quoted = S => { const a = [S.settings.nameKg, S.settings.vedName, S.settings.name].map(x => /[“«"„]([^”»"“]+)[”»"“]/.exec(x || '')).find(Boolean); return a ? a[1].trim() : S.settings.name; };
  const head = (S, k) => S.settings[k] || { actName: quoted(S), reqName: S.settings.name && S.settings.name + ' ', vedName: S.settings.nameKg || S.settings.name, menuHead: S.settings.menuLang === 'ru' ? `Директор ${S.settings.name || ''}` : S.settings.nameKg || S.settings.name }[k] || '';
  const portion = s => { const m = /^([\d.,/ ]+)\s*([^\d]*)$/.exec(s || ''); return !s ? '' : m ? m[1].trim().split('/').map(x => `(${x.trim()}${m[2].trim()})`).join(' ') : `(${s})`; };
  const live = D => D.status === 'draft' || !!D.over;

  function req(D, S) {
    const only = !live(D) && !D.lines, lines = only ? [] : live(D) ? C.build(D, S) : D.lines, t = only ? D.issue || {} : C.total(lines);
    const L = C.ledger(S, null, D.date, { skip: D.date }), k = D.kids || {}, kids = (+k.s || 0) + (+k.y || 0), n = kids + (+D.staff || 0), fixed = REQ.map(x => x[0]);
    const more = [...new Set([...lines.map(l => l.p), ...Object.keys(t), ...(D.cols || [])])].filter(p => !fixed.includes(p) && S.products[p]), by = D.cols || [];
    const rank = p => { const i = Object.keys(REQX).indexOf(p); return by.includes(p) ? 1e6 + by.indexOf(p) : i < 0 ? 1e3 + S.products[p].o : i; };
    more.sort((a, b) => rank(a) - rank(b));
    const cols = [...REQ.filter(line(S, p => t[p] || by.includes(p))).map(([p, x]) => ({ p, label: label0(S, p, x), print: true })), ...more.map(p => ({ p, label: label0(S, p, REQX[p] || S.products[p].n).toLowerCase() }))];
    while (cols.length < REQN) cols.push(null);
    const parts = C.mealsOf(S, D).map(({ k: m, n: title, rows: least }) => { const ids = (D.meals || {})[m] || [], rows = [];
      for (let i = 0; i < Math.max(+least || 1, ids.length); i++) rows.push({ id: ids[i], name: ids[i] ? (S.dishes[ids[i]] || { n: ids[i] }).n : '', cells: Object.fromEntries(lines.filter(l => l.m === m && l.d === ids[i]).map(l => [l.p, l])) });
      return { m, title, rows }; });
    const one = {}, price = {}, sum = {}, rs = lines.filter(l => l.pc && l.q).map(l => l.q / l.pc).sort((a, b) => a - b), heads = n || rs[rs.length >> 1]; // на бумаге без числа детей — по остальным строкам
    for (const p of Object.keys(t)) { one[p] = heads ? t[p] / heads : null; price[p] = C.rnd((D.price || {})[p] && !live(D) ? D.price[p] : L[p].price, 2); sum[p] = C.rnd(t[p] * price[p], 2); }
    return { D, only, lines, t, L, n, kids, cols, parts, one, price, sum, all: C.rnd(Object.values(sum).reduce((a, x) => a + x, 0), 2) };
  }

  function ved(ym, S, extra = []) {
    const days = Object.values(S.days).filter(d => C.inMonth(d.date, ym) && d.status !== 'draft').sort((a, b) => a.date < b.date ? -1 : 1), L = C.ledger(S, ym + '-01', C.monthEnd(ym)), fixed = VED.map(x => x[0]);
    const more = Object.keys(S.products).filter(p => !fixed.includes(p) && (L[p].out || extra.includes(p))).sort((a, b) => S.products[a].o - S.products[b].o);
    const rows = [...VED.filter(line(S, p => L[p].out || extra.includes(p))), ...more.map(p => [p, S.products[p].n])].map(([p, x]) => { const label = label0(S, p, x), out = L[p].out, price = out ? C.rnd(L[p].outSum / out, 2) : null; return { p, label, out, price, sum: out ? C.rnd(out * price, 2) : null }; });
    return { ym, days, rows, cols: Math.max(VEDN, days.length), all: C.rnd(rows.reduce((a, r) => a + (r.sum || 0), 0), 2), month: MON[+ym.slice(5, 7) - 1], year: ym.slice(0, 4) };
  }

  // Акт списания с отчётом: остаток, приход, расход, остаток. Приход — точно по накладным, остальное — к-во × цена
  function act(ym, S, extra = [], today) {
    const from = ym + '-01', end = C.monthEnd(ym), L = C.ledger(S, from, end), hide = C.unknown(S, ym), fixed = ACT.map(x => x[0]), moved = p => L[p].open || L[p].in || L[p].out || L[p].adj || L[p].end;
    const more = Object.keys(S.products).filter(p => !fixed.includes(p) && (moved(p) || extra.includes(p))).sort((a, b) => S.products[a].o - S.products[b].o);
    const part = (q, price, sum) => q ? { q, price: C.rnd(price, 2), sum: C.rnd(sum == null ? q * C.rnd(price, 2) : sum, 2) } : null;
    const rows = [...ACT.filter(line(S, p => moved(p) || extra.includes(p))), ...more.map(p => [p, S.products[p].n])].map(([p, t]) => { const label = label0(S, p, t), x = L[p], no = hide.has(p); return { p, label, adj: x.adj, o: part(x.open, x.openP || x.price), i: part(x.in, x.inSum / x.in, x.inSum), e: no ? null : part(x.out, x.outSum / x.out), z: no ? null : part(x.end, x.price), no }; });
    const sum = k => C.rnd(rows.reduce((a, r) => a + (r[k] ? r[k].sum : 0), 0), 2);
    return { ym, rows, from, till: today && today < end && today >= from ? today : end, month: MON[+ym.slice(5, 7) - 1], year: ym.slice(0, 4), all: { o: sum('o'), i: sum('i'), e: sum('e'), z: sum('z') }, any: rows.some(r => r.o || r.i || r.e), adj: rows.filter(r => r.adj && !r.no).map(r => `${S.products[r.p].n.toLowerCase()} ${r.adj > 0 ? '+' : '−'}${C.num(Math.abs(r.adj))} ${S.products[r.p].u}`) };
  }

  function menu(mon, S) {
    const lang = S.settings.menuLang === 'ru' ? 'ru' : 'kg', W = WORDS[lang], days = C.week(S, mon).map(date => ({ date, title: `${W.days[C.wday(date) - 1]}  ${C.ru(date).slice(0, 5)}`, day: S.days[date] })), on = {};
    for (const x of days) for (const [m, a] of Object.entries((x.day || {}).meals || {})) on[m] = [...(on[m] || []), ...a];
    return { mon, days, W, title: W.week(C.ru(days[0].date), C.ru(days[days.length - 1].date)), rows: C.mealsOf(S, { meals: on }).map(({ k: m, n, time, ...x }) => ({ m, title: halves(x[lang] || n), time: time || '', cells: days.map(x => ((((x.day || {}).meals) || {})[m] || []).map(id => { const z = S.dishes[id] || { n: id }; return { id, name: lang === 'kg' && z.kg || z.n, out: portion(z.out) }; })) })) };
  }

  // ——— на экране
  const val = (x, n) => C.num(x, n), td = (key, cls, html, title) => `<td data-c="${esc(key)}" tabindex="-1" class="${cls}"${title ? ` title="${esc(title)}"` : ''}>${html}</td>`;
  const html = {
    req(F, S, o = {}) {
      const { D, cols, t } = F, k = D.kids || {}, blank = v => `<b class="ln v">${v || '&nbsp;'}</b>`;
      const row = (title, key, f, bad) => `<tr class="sum"><th class="nm" scope="row">${title}</th>${cols.map(c => c ? td(`${key}|${c.p}`, 'v' + (bad && bad(c.p) ? ' err' : ''), t[c.p] || (F.only && t[c.p]) ? f(c.p) : '') : td('col|', '', '')).join('')}</tr>`;
      return `<div class="sheet"><div class="paper req"><div class="ph"><div><p>Наименование учреждение</p><p><span data-c="h|reqName" tabindex="-1">${esc(head(S, 'reqName'))}</span>МЕНЮ-ТРЕБОВАНИЕ на выдачу продуктов питания<span data-c="date" tabindex="-1">${blank(C.ru(D.date).slice(0, 5))}20${blank(D.date.slice(2, 4))}год</span></p>
        <p data-c="k" tabindex="-1">Количество довольствующихся воспитанников${blank(F.kids ? F.kids + (+k.y && +k.s ? ` (${+k.s}+${+k.y})` : '') : o.need ? '<span class="err">?</span>' : '')}чел.Сотрудников${blank(+D.staff || '')}чел.</p></div><div><p>Утверждаю</p><p>Директор д/с</p></div></div>
        <table><colgroup><col class="c0">${cols.map(() => '<col>').join('')}</colgroup><thead><tr><th class="nm" rowspan="2"><big>Меню</big></th><th colspan="${cols.length}" class="cap">Наименование продуктов,подлежащих закладке в котел</th></tr>
        <tr>${cols.map((c, i) => c ? `<th class="up" ${c.print ? '' : `data-c="col|${c.p}" tabindex="-1"`}><span class="${c.print ? '' : 'v'}">${esc(c.label)}</span></th>` : `<th class="up" data-c="col|" tabindex="-1" aria-label="Добавить продукт"></th>`).join('')}</tr></thead><tbody>
        ${F.parts.map(s => `<tr class="mt"><th class="nm" data-c="meal|${esc(s.m)}" tabindex="-1" scope="rowgroup">${esc(s.title)}</th><td colspan="${cols.length}"></td></tr>${s.rows.map((r, i) => `<tr><th class="nm dish" data-c="d|${s.m}|${i}" tabindex="-1" scope="row"><i>${i + 1}.</i><span class="v">${esc(r.name)}</span></th>${cols.map(c => { if (!c) return td('col|', '', ''); const l = r.cells[c.p], key = `c|${s.m}|${i}|${c.p}`; return !l ? td(key, '', '') : l.q == null ? td(key, 'err', '?', 'Нет нормы') : td(key, 'x v', `<i>${val(l.q)}</i><u>${val(l.pc, 5)}</u>`); }).join('')}</tr>`).join('')}`).join('')}
        <tr class="gap"><th class="nm"></th>${cols.map(() => '<td></td>').join('')}</tr>
        ${row('Итого на одного человека', 'one', p => val(F.one[p], F.one[p] < 0.001 ? 4 : 3))}${row('Итого к выдаче', 'sum', p => val(t[p]), p => o.short && o.short(p))}${row('Цена', 'price', p => val(F.price[p], 2))}${row('На сумму', 'money', p => val(F.sum[p], 2))}
        </tbody></table><div class="pf"><span>выдал:</span><span>принял:</span></div></div></div>`;
    },
    act(A, S) {
      const s = S.settings, who = k => `<span data-c="h|${k}" tabindex="-1">${esc(s[k]) || '<b class="ln">&nbsp;</b>'}</span>`, name = `<span data-c="h|actName" tabindex="-1">«${esc(head(S, 'actName'))}»</span>`, G = ['o', 'i', 'e', 'z'];
      return `<div class="sheet"><div class="paper act"><h3>Акт списания продуктов питания д/с ${name}</h3><p class="sub">Мы нижеподписавщиеся комиссия в составе: представитель профкомитета ${who('actUnion')}, медсестра ${who('nurse')} и повар ${who('cook')} председатель родительского комитета ${who('actParents')} составили настоящий акт, в том, что действительно были списаны нижеследующие продукты питания из бюджетных/внебюджетных средств за<b class="ln v">${A.month}</b>${A.year} г.</p>
        <h4>Отчет</h4><p class="sub2">${name}&nbsp; д/с<b class="ln">&nbsp;</b>за<b class="ln v w">${A.month}</b>${A.year} г.</p>
        <table><colgroup><col class="c0"><col class="c1">${G.map(() => '<col class="c2"><col class="c3"><col class="c4">').join('')}</colgroup><thead><tr><th rowspan="2">№</th><th rowspan="2" class="nm">наименование продуктов</th><th colspan="3">Остаток на <span class="v">${C.ru(A.from).slice(0, 5)}</span></th><th colspan="3">Приход</th><th colspan="3">Расход</th><th colspan="3">Остаток на <span class="v">${C.ru(A.till).slice(0, 5)}</span></th></tr><tr>${G.map(() => '<th>к-во</th><th>цена</th><th>сумма</th>').join('')}</tr></thead><tbody>
        ${A.rows.map((r, i) => `<tr><th>${i + 1}</th><th class="nm" scope="row" data-c="p|${esc(r.p)}" tabindex="-1">${esc(r.label)}</th>${G.map(g => { const x = r[g] || {}; return td(`a${g}|${r.p}`, 'v' + (x.q < 0 ? ' err' : ''), val(x.q)) + td(`ap|${r.p}|${g}`, 'v', val(x.price, 2)) + td(`as|${r.p}|${g}`, 'v', val(x.sum, 2)); }).join('')}</tr>`).join('')}
        <tr class="new"><th>${A.rows.length + 1}</th><th class="nm" data-c="vadd" tabindex="-1" aria-label="Добавить продукт"></th>${Array(12).fill('<td></td>').join('')}</tr></tbody></table>${A.adj.length ? `<p class="adj">По пересчёту склада: ${esc(A.adj.join(', '))}.</p>` : ''}</div></div>`;
    },
    ved(V, S) {
      const pad = Array(V.cols - V.days.length).fill(0);
      return `<div class="sheet"><div class="paper ved"><h3>Накопительная&nbsp; ведомость</h3><p class="sub"><span data-c="h|vedName" tabindex="-1">${esc(head(S, 'vedName'))}</span> &emsp;&emsp;“<b class="ln">&nbsp;</b>”<b class="ln v w">${V.month}</b>${V.year}-ж.</p>
        <table><colgroup><col class="c0"><col class="c1">${Array(V.cols).fill('<col>').join('')}<col class="c2"><col class="c2"><col class="c3"></colgroup><thead><tr><th>№</th><th class="nm">Наименнование продуктов</th>${V.days.map(d => `<th class="v dd" data-c="day|${d.date}" tabindex="-1">${+d.date.slice(8)}</th>`).join('')}${pad.map(() => '<th data-c="vno" tabindex="-1"></th>').join('')}<th>к-во</th><th>цена</th><th>сумма</th></tr></thead><tbody>
        ${V.rows.map((r, i) => `<tr><th>${i + 1}</th><th class="nm l" scope="row" data-c="p|${esc(r.p)}" tabindex="-1">${esc(r.label)}</th>${V.days.map(d => td(`v|${d.date}|${r.p}`, 'v', val((d.issue || {})[r.p]))).join('')}${pad.map(() => td('vno', '', '')).join('')}${td(`vq|${r.p}`, 'v', val(r.out) || '')}${td(`vp|${r.p}`, 'v', val(r.price, 2))}${td(`vs|${r.p}`, 'v', val(r.sum, 2))}</tr>`).join('')}
        <tr class="new"><th>${V.rows.length + 1}</th><th class="nm l" data-c="vadd" tabindex="-1" aria-label="Добавить продукт"></th>${Array(V.cols + 3).fill('<td></td>').join('')}</tr></tbody></table></div></div>`;
    },
    // Состав продуктов: чёрным — справочник, синим и со звёздочкой — вписано садом
    food(L, S) {
      const F = root.Food, sign = `<div class="fs"><p>Медсестра ____________________ <span data-c="h|nurse" tabindex="-1">${esc(S.settings.nurse) || '&emsp;&emsp;&emsp;'}</span></p></div>`, own = L.rows.some(r => r.f && r.f.own);
      const row = ({ p, pr, f, heavy }, i) => `<tr><th>${i + 1}</th><th class="nm" scope="row" data-c="f|${esc(p)}|n" tabindex="-1">${esc(pr.n)}${f && f.own ? '*' : ''}</th>${td(`f|${p}|per`, 'per', f ? `${esc(F.label(pr, f))}${F.unit(pr) && f.per !== '1' && f.w ? `<small>1 ${esc(pr.u)} — ${C.num(f.w)} ${f.un}</small>` : heavy ? `<small class="ask">вес 1 ${esc(pr.u)}?</small>` : ''}` : '')}${L.cols.map(([k, , , n]) => { const x = f && f.v[k], r = f && f.ref && f.ref.v[k]; return td(`f|${p}|${k}`, f && f.own && (!f.ref || x !== r || f.per !== f.ref.per) ? 'v' : 'pr', f ? x == null ? '—' : C.num(x, n) || '0' : F.BASE.includes(k) ? '<span class="err">?</span>' : ''); }).join('')}${td(`f|${p}|x`, f && f.own && (!f.ref || f.x !== f.ref.x) ? 'v' : 'pr', f && f.per !== '1' && f.x ? C.num(f.x) : '')}</tr>`;
      return `<div class="sheet"><div class="paper food" style="--n:${L.cols.length}" data-min="${308 + 64 * (L.cols.length + 1)}"><h3>Пищевая ценность продуктов</h3><p class="sub">${esc(S.settings.name || '')}${S.settings.name ? '. ' : ''}На 100 г (100 мл) съедобной части</p>
        <table><colgroup><col class="c0"><col class="c1"><col class="c2">${L.cols.map(() => '<col>').join('')}<col></colgroup><thead><tr><th>№</th><th class="nm">Продукт</th><th>На сколько</th>${L.cols.map(([, t, u]) => `<th>${t.replace('Витамин ', 'Вит. ').replace('Калорийность', 'Калории')}<small>${u}</small></th>`).join('')}<th>Отходы<small>%</small></th></tr></thead><tbody>
        ${L.rows.map(row).join('')}<tr class="new"><th>${L.rows.length + 1}</th><th class="nm" data-c="fadd" tabindex="-1" aria-label="Добавить продукт"></th>${Array(L.cols.length + 2).fill('<td></td>').join('')}</tr></tbody></table>
        <p class="note">Значения справочные: USDA National Nutrient Database for Standard Reference, Release 28. Углеводы без клетчатки.${own ? ' Звёздочкой отмечены продукты, состав которых вписал или сверил с упаковкой сад.' : ''}</p>${sign}</div></div>`;
    },
    // Рацион на одного человека по дням месяца
    // Рацион: месяц по дням или один день по блюдам. В обоих — сначала ребёнок сада, потом ребёнок яслей
    diet(M, S) {
      const F = root.Food, one = !M.groups.some(x => x.days), num = (x, n) => x == null ? '' : C.num(x, n) || '0', w = M.cols.length + 2;
      const row = (t, g, key, f, c = 'sum') => `<tr class="${c}"><th class="nm" colspan="2" scope="row">${t}</th>${M.cols.map(([k, , , n]) => td(`${key}|${g}|${k}`, 'v', f(k, n))).join('')}</tr>`;
      const norm = (g, v) => row('Норма', g, 'norm', (k, n) => M.norm[g][k] > 0 ? num(M.norm[g][k], n) : '') + row('Выполнение нормы, %', g, 'share', k => num(F.share(v[k], M.norm[g][k]), 0));
      const title = m => { const x = C.everyMeal(S).find(x => x.k === m); return m ? (x ? x.n : m).replace(/^./, c => c.toUpperCase()) : 'Все продукты дня'; };
      const body = M.groups.map(({ g, t, n, v, days, avg }) => `<tr class="gr"><th colspan="${w}" scope="rowgroup">${t === 'Сад' ? 'Ребёнок сада' : 'Ребёнок яслей'}${one ? `, детей: ${n}` : ''}</th></tr>` + (one
        ? M.meals.map(x => row(`${title(x.m)}${v.k ? ` <small>${C.num(x.v[g].k / v.k * 100, 0) || 0} % калорий</small>` : ''}`, g, `eat|${M.date}|${x.m || ''}|`, (k, n) => num(x.v[g][k], n), 'meal') + (x.m ? x.dishes.map(d => row(esc((S.dishes[d.d] || { n: d.d }).n), g, `eat|${M.date}|${x.m}|${d.d}`, (k, n) => num(d.v[g][k], n), 'ds')).join('') : '')).join('') + row('Всего за день', g, `eat|${M.date}||`, (k, n) => num(v[k], n)) + norm(g, v)
        : days.map(r => `<tr><th class="nm" scope="row" data-c="day|${r.date}" tabindex="-1"><span class="v">${C.ru(r.date).slice(0, 5)}</span>${r.plan ? ' <small>по меню</small>' : ''}</th>${td(`day|${r.date}|${g}|n`, 'v', r.n)}${M.cols.map(([k, , , n]) => td(`day|${r.date}|${g}|${k}`, 'v', num(r.v[k], n))).join('')}</tr>`).join('') + row('В среднем за день', g, 'avg', (k, n) => num(avg[k], n)) + norm(g, avg))).join('');
      const list = a => esc(a.map(p => S.products[p].n.toLowerCase()).join(', '));
      return `<div class="sheet"><div class="paper food diet" style="--n:${M.cols.length}" data-min="${214 + 64 * M.cols.length}"><h3>${one ? 'Что получает ребёнок за день' : 'Что получает ребёнок в день'}</h3><p class="sub">${esc(S.settings.name || '')}${S.settings.name ? ', ' : ''}<b class="ln v w">${one ? C.ru(M.date).slice(0, 5) : MON[+M.ym.slice(5, 7) - 1].toLowerCase()}</b>${(M.date || M.ym).slice(0, 4)} г.${one && M.plan ? ' (по меню)' : ''}</p>
        <table><colgroup><col class="c1"><col class="c2">${M.cols.map(() => '<col>').join('')}</colgroup><thead><tr>${one ? '<th class="nm" colspan="2">Приём пищи, блюдо</th>' : '<th class="nm">Дата</th><th>Детей</th>'}${M.cols.map(([, t, u]) => `<th>${t.replace('Витамин ', 'Вит. ').replace('Калорийность', 'Калории')}<small>${u}</small></th>`).join('')}</tr></thead><tbody>${body}</tbody></table>
        <p class="note">Посчитано по продуктам требования и порциям техкарт, отходы при чистке вычтены. Потери при варке не учтены.${M.miss.length ? ` Не вошли, нет данных о составе: ${list(M.miss)}.` : ''}${M.part.length ? ` Состав известен не полностью: ${list(M.part)}.` : ''}</p><div class="fs"><p>Медсестра ____________________ <span data-c="h|nurse" tabindex="-1">${esc(S.settings.nurse) || '&emsp;&emsp;&emsp;'}</span></p></div></div></div>`;
    },
    menu(M, S) {
      const s = S.settings;
      return `<div class="sheet"><div class="paper menu"><div class="ap"><p>${M.W.ok}</p><p data-c="h|menuHead" tabindex="-1">${esc(head(S, 'menuHead'))}</p><p>___________<span data-c="h|director" tabindex="-1">${esc(s.director) || '&emsp;&emsp;&emsp;'}</span></p></div>
        <h3>${M.title}</h3><table><colgroup><col class="c0">${M.days.map(() => '<col>').join('')}</colgroup><thead><tr><th class="nm">${M.W.time}</th>${M.days.map(d => `<th data-c="day|${d.date}" tabindex="-1">${d.title}</th>`).join('')}</tr></thead><tbody>
        ${M.rows.map(r => `<tr><th class="nm up3" data-c="meal|${esc(r.m)}" tabindex="-1"><span>${r.title.map(esc).join('<br>')}<br>${esc(r.time)}</span></th>${r.cells.map((c, i) => td(`w|${M.days[i].date}|${r.m}`, '', c.map(x => `<p><b>${esc(x.name)}</b> ${esc(x.out)}</p>`).join('') || '<p class="add">+</p>')).join('')}</tr>`).join('')}</tbody></table>
        <div class="sg"><p>${M.W.nurse} <span data-c="h|nurse" tabindex="-1">${esc(s.nurse) || '&emsp;&emsp;&emsp;'}</span></p><p>${M.W.cook} <span data-c="h|cook" tabindex="-1">${esc(s.cook) || '&emsp;&emsp;&emsp;'}</span></p></div></div></div>`;
    }
  };
  root.Docs = { req, ved, act, menu, html, head, portion, live, MON };
})(typeof self !== 'undefined' ? self : globalThis);
