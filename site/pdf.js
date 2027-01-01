// Накладная из PDF. Текст раскладывается по строкам и колонкам прямо на странице, файл никуда не отправляется.
// Расположение граф у поставщиков разное, поэтому колонки ищем по арифметике: количество × цена = сумма.
(function (root) {
  const LIB = 'lib/';
  let wait = null; const js = f => new Promise((ok, no) => { const s = document.createElement('script'); s.src = LIB + f; s.onload = ok; s.onerror = () => no({ code: 'lib' }); document.head.append(s); });
  const load = () => root.pdfjsLib ? Promise.resolve() : wait || (wait = js('pdf.worker.min.js').then(() => js('pdf.min.js')).catch(e => { wait = null; throw e; }));
  const norm = x => String(x || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-яңөү0-9]+/g, ' ').trim();
  // «1 234,50», «1,234.50», «250.00 сом»
  function num(s) {
    s = String(s).replace(/\s*(сом|som|kgs|с)\.?$/i, '').replace(/[\s\u00a0\u202f']/g, ''); if (!/^\d[\d.,]*$/.test(s)) return null;
    const a = s.lastIndexOf(','), b = s.lastIndexOf('.'); if (a >= 0 && b >= 0) s = a > b ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, ''); else s = s.replace(',', '.');
    return /^\d+(\.\d+)?\.?$/.test(s) ? parseFloat(s) : null;
  }
  const UNIT = /^(кг|килограмм[а-я]*|г|гр|грамм[а-я]*|л|литр[а-я]*|мл|шт|штук[а-я]*|пач[а-я]*|бут[а-я]*|упак[а-я]*|уп|бан[а-я]*|меш[а-я]*|кор|короб[а-я]*|ящ[а-я]*|пакет[а-я]*|даана|кут[а-яү]*)\.?$/i, UEND = /^(.*[^\d\s.,])\s+(кг|килограмм|литр|л|шт|штука|пач|пачка|бут|бутылка|уп|упак|упаковка|банка|мешок|кор|коробка|ящик|даана)\.?$/i, QU = /^(\d[\d\s.,]*)\s*(кг|л|шт)\.?$/i;
  const TOTAL = /(^|\s)(итого|всего|к оплате|жалпы|жыйынтыгы|бардыгы)/i, LET = /[a-zа-яёңөү]/i;

  async function open(file) {
    await load(); let d;
    try { d = await root.pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise; } catch (e) { throw { code: e && e.name === 'PasswordException' ? 'password' : 'broken' }; }
    if (d.numPages > 10) throw { code: 'long' }; const pages = [];
    for (let n = 1; n <= d.numPages; n++) pages.push(await d.getPage(n)); pages.close = () => d.destroy(); return pages;
  }
  async function words(page) { // буквы страницы сверху вниз, с учётом поворота листа
    const v = page.getViewport({ scale: 1 }), t = await page.getTextContent({ disableCombineTextItems: false });
    return t.items.filter(i => i.str !== undefined).map(i => { const m = root.pdfjsLib.Util.transform(v.transform, i.transform); return { s: i.str, x: m[4], y: m[5], w: i.width, h: Math.hypot(m[2], m[3]) || i.height || 8 }; });
  }
  // Страница картинкой. toDataURL, а не toBlob: тот в фоновой вкладке откладывается на секунды; intent print не ждёт кадров экрана
  async function picture(page) {
    const a = page.getViewport({ scale: 1 }), v = page.getViewport({ scale: Math.min(4, 2200 / Math.max(a.width, a.height)) }), c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await page.render({ canvasContext: g, viewport: v, intent: 'print' }).promise;
    const s = atob(c.toDataURL('image/jpeg', .85).split(',')[1]), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); c.width = 0; return new Blob([b], { type: 'image/jpeg' });
  }

  // ——— строки листа: соседние кусочки одной ячейки склеиваются
  function lines(items) {
    const L = []; for (const i of items.filter(i => i.s.trim()).sort((a, b) => a.y - b.y || a.x - b.x)) { const l = L.slice(-4).find(l => Math.abs(l.y - i.y) < .45 * Math.min(l.h, i.h)); if (l) l.t.push(i); else L.push({ y: i.y, h: i.h, t: [i] }); }
    for (const l of L) {
      const o = []; for (const i of l.t.sort((a, b) => a.x - b.x)) { const p = o[o.length - 1], gap = p ? i.x - p.r : 9e9, s = i.s.replace(/_+/g, ' '); if (!s.trim()) continue;
        const sp = p && (/\s$/.test(p.s) || /^\s/.test(s) || items.some(e => !e.s.trim() && e.w > 0 && Math.abs(e.y - l.y) < 2 && e.x >= p.r - 1 && e.x + e.w <= i.x + 1));
        if (p && (gap < .12 * l.h || (sp && gap < .5 * l.h))) { p.s += (sp && !/\s$/.test(p.s) ? ' ' : '') + s; p.r = i.x + i.w; } else o.push({ s, x: i.x, r: i.x + i.w }); }
      l.t = o.map(c => ({ ...c, s: c.s.replace(/\s+/g, ' ').trim(), ...(QU.test(c.s.trim()) ? { n: num(c.s.trim().match(QU)[1]), u: c.s.trim().match(QU)[2] } : { n: num(c.s.trim()) }) })).filter(c => c.s && !/^[|.,:;\-–—]+$/.test(c.s)); l.text = l.t.map(c => c.s).join(' ');
    }
    return L.filter(l => l.t.length);
  }

  function table(L) {
    const isNo = l => { const a = l.t.map(c => c.n); return a.length > 3 && a.every((x, i) => x === i + 1); }; // строка с номерами граф
    const rows = L.filter(l => !isNo(l) && !TOTAL.test(l.text) && l.t.filter(c => c.n != null).length > 1); if (!rows.length) return null;
    const cols = []; for (const c of rows.flatMap(l => l.t.filter(c => c.n != null)).sort((a, b) => a.x - b.x)) { const k = cols.find(k => Math.min(k.r, c.r) - Math.max(k.x, c.x) > -1); if (k) { k.x = Math.min(k.x, c.x); k.r = Math.max(k.r, c.r); } else cols.push({ x: c.x, r: c.r }); }
    const at = (l, k) => { const c = l.t.find(c => c.n != null && Math.min(k.r, c.r) - Math.max(k.x, c.x) > -1); return c ? c.n : null; };
    // заголовки над колонками: первые строки до таблицы
    const i0 = L.indexOf(rows[0]), head = L.slice(0, i0).filter((l, i) => i >= i0 - 7), gap = (k, c) => Math.max(k.x, c.x) - Math.min(k.r, c.r), cap = k => head.flatMap(l => l.t.filter(c => c.n == null && (gap(k, c) < -1 || (!cols.some(o => gap(o, c) < -1) && gap(k, c) < 14 && gap(k, c) === Math.min(...cols.map(o => gap(o, c)))))).map(c => c.s)).join(' ').toLowerCase();
    cols.forEach((k, i) => { k.cap = cap(k); k.i = i; k.is = /цен|баас/.test(k.cap) && !/сумм|стоим|кол/.test(k.cap) ? 'p' : /отпущ|кол|саны/.test(k.cap) ? 'q' : /выпис/.test(k.cap) ? 'q0' : /сумм|ст-ть|стоим|суммасы/.test(k.cap) ? 's' : ''; });
    let best = null;
    for (const a of cols) for (const b of cols) if (a.i < b.i) for (const c of cols) if (c !== a && c !== b) {
      let n = 0, all = 0; for (const l of rows) { const x = at(l, a), y = at(l, b), z = at(l, c); if (x == null || y == null || z == null) continue; all++; if (z && Math.abs(x * y - z) <= Math.max(.51, z * .002)) n += x === 1 || y === 1 ? .3 : 1; }
      if (!n) continue; const pq = a.is === 'p' || b.is === 'q' ? [b, a] : [a, b], sc = n + (pq[0].is === 'q' ? .2 : 0) + (pq[1].is === 'p' ? .2 : 0) + (c.is === 's' && !/ндс/.test(c.cap.replace(/без ндс|с ндс/g, '')) ? .2 : 0) - (/с ндс/.test(c.cap) ? 0 : .05) + a.i * .01; if (!best || sc > best.sc) best = { q: pq[0], p: pq[1], s: c, sc, n, all };
    }
    if (!best || best.all < rows.length * .4) { const f = k => cols.find(c => c.is === k), h = { q: f('q') || f('q0'), p: f('p'), s: f('s'), n: 0, all: 0 }; if (h.q && (h.p || h.s)) best = h; else if (!best) return null; }
    const { q, p, s } = best, used = [q, p, s].filter(Boolean), val = (l, k) => k ? at(l, k) : null, data = rows.filter(l => used.filter(k => val(l, k) != null).length > 1);
    if (!data.length) return null;
    // название: самая широкая текстовая колонка; единица: короткое слово из списка
    const d0 = L.indexOf(data[0]), d1 = L.indexOf(data[data.length - 1]), HEAD = /наимен|товар|аталыш|ед\.|изм|сорт|размер/i, tx = []; for (const c of L.slice(Math.max(0, d0 - 2), d1 + 3).filter(l => !isNo(l) && !TOTAL.test(l.text) && !HEAD.test(l.text)).flatMap(l => l.t.filter(c => c.n == null && LET.test(c.s) && !UNIT.test(c.s)))) { const k = tx.find(k => Math.min(k.r, c.r) - Math.max(k.x, c.x) > 0); if (k) { k.x = Math.min(k.x, c.x); k.r = Math.max(k.r, c.r); k.len += c.s.length; } else tx.push({ x: c.x, r: c.r, len: c.s.length }); }
    const left = Math.min(...used.map(k => k.x)); let nc = tx.sort((a, b) => b.len - a.len)[0]; if (!nc) return null;
    const ul = L.flatMap(l => l.t.filter(c => UNIT.test(c.s) && c.x > nc.x + 5)).map(c => c.x).sort((a, b) => a - b), ux = ul.length ? ul[Math.floor(ul.length / 2)] : null, edge = Math.min(...[ux, ...cols.map(k => k.x), left].filter(x => x != null && x > nc.x + 20), 9e9);
    const inName = c => c.x >= nc.x - 8 && c.x < edge - 2, isUnit = c => UNIT.test(c.s) && c.x >= edge - 8, lh = data.reduce((a, l) => a + l.h, 0) / data.length;
    const first = L.indexOf(data[0]), last = L.indexOf(data[data.length - 1]), body = L.filter((l, i) => i >= first - 3 && i <= last + 3 && !isNo(l) && !TOTAL.test(l.text) && (data.includes(l) || l.t.every(c => inName(c) || isUnit(c))) && (i >= first || !HEAD.test(l.text)));
    // перенесённые строки названия прилипают к ближайшей строке с числами
    const grp = pick => { const g = body.map((l, i) => ({ i, l, a: data.includes(l) ? l : null, m: [l] })), of = g.map((x, i) => g[i]), e = []; for (let i = 1; i < body.length; i++) if (body[i].page === body[i - 1].page) e.push([body[i].y - body[i - 1].y, i]);
      for (const [d, i] of e.sort((x, y) => x[0] - y[0])) { const A = of[i - 1], B = of[i]; if (A === B || d > lh * 2.4 || (A.a && B.a)) continue; A.a = A.a || B.a; A.m.push(...B.m); of.forEach((x, j) => { if (x === B) of[j] = A; }); }
      return l => { const G = of[body.indexOf(l)]; return G.m.sort((x, y) => x.y - y.y).flatMap(x => x.t.filter(pick)).map(c => c.s).join(' ').trim(); }; };
    const name = grp(inName), unit = grp(isUnit), capU = (q.cap.match(/(?:^|[\s,(])(кг|л|шт)(?:$|[\s,.)])/) || [])[1];
    const out = data.map(l => { let n = name(l).replace(/^\d+[.)]?\s+(?=\D)/, ''), u = unit(l); if (!u) { const m = n.match(UEND); if (m) { n = m[1]; u = m[2]; } else { const c = l.t.find(c => c.u); u = c ? c.u : capU || ''; } } return { name: n, unit: u, qty: val(l, q), price: val(l, p), sum: val(l, s) }; }).filter(r => LET.test(r.name));
    return { lines: out, right: out.filter(r => r.qty && r.price && r.sum && Math.abs(r.qty * r.price - r.sum) <= Math.max(.51, r.sum * .002)).length, last: L[last] };
  }

  const MON = ['янв', 'фев', 'мар', 'апр', 'ма', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  function date(t) {
    let m = t.match(/(?:^|\D)(\d{1,2})[./-](\d{1,2})[./-](20\d\d|\d\d)(?!\d)/); if (m && +m[1] <= 31 && +m[2] <= 12 && +m[1] && +m[2]) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    m = t.match(/(20\d\d)-(\d\d)-(\d\d)/); if (m) return m[0];
    m = t.toLowerCase().match(/(\d{1,2})["»”“\s]+([а-я]{3,9})\.?\s+(20\d\d)/); const k = m ? MON.findIndex(x => m[2].startsWith(x)) : -1; return k >= 0 && +m[1] && +m[1] <= 31 ? `${m[3]}-${String(k + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
  }
  function parse(pages) {
    const L = pages.flatMap((p, i) => lines(p).map(l => ({ ...l, page: i, y: l.y + i * 1e4 }))), text = L.map(l => l.text).join('\n'); if (text.replace(/\s/g, '').length < 20) return { text: '', lines: [], sure: false };
    const T = table(L), top = T && T.lines.length ? L.slice(0, L.findIndex(l => l.text.includes(T.lines[0].name.split(' ')[0]) && l.t.some(c => c.n != null))) : L, find = (re, a = L) => { for (const l of a) { const m = l.text.match(re); if (m && m[1] && m[1].trim()) return m[1].trim().replace(/^[:\s]+|[,;\s]+$/g, ''); } return null; };
    const no = find(/(?:накладн|сч[её]т|фактур|чек|ттн|упд)[^№#\n]{0,40}(?:№|#|N[oº]?\s)\s*([a-zа-я0-9/-]*\d[a-zа-я0-9/-]*)/i, top), tl = top.find(l => /накладн|сч[её]т|фактур|чек|ттн|упд/i.test(l.text) && date(l.text) && !/договор|основан|доверен/i.test(l.text)), dl = tl || top.find(l => date(l.text) && !/договор|основан|доверен|срок/i.test(l.text));
    const cut = s => s && s.replace(/\s*(инн|покупатель|получатель|адрес|тел\.?|бик|р\/с)[\s:].*$/i, '').replace(/^и адрес\s*/i, '').replace(/[,;\s]+$/, '') || null;
    const sup = cut(find(/(?:поставщик|грузоотправитель|отправитель|продавец|жөнөтүүчү|сатуучу)(?:\s*\([^)]*\))?\s*:?\s+(.+)/i, top)), basis = find(/основание\s*:?\s+(.*[\dа-я].*)/i, top) || find(/((?:договор|контракт)\s.*\d.*)/i, top);
    const tot = L.filter(l => TOTAL.test(l.text) && !/^(итого\s+)?ндс/i.test(l.text)).flatMap(l => [...l.t.map(c => c.n), num((l.text.match(/(?:на сумму|итого|всего|к оплате)[^\d\n]{0,20}(\d[\d\s.,]*\d)/i) || [])[1] || '')]).filter(x => x != null), sum = T ? T.lines.reduce((a, r) => a + (r.sum || (r.qty || 0) * (r.price || 0)), 0) : 0;
    const total = tot.length ? tot.find(x => Math.abs(x - sum) < .51) ?? Math.max(...tot) : null, ls = T ? T.lines : [];
    return { no, date: dl ? date(dl.text) : null, sup, basis: basis && /[0-9a-zа-я]{2}/i.test(basis.replace(/сч\/ф|№|от|20\d\dг?/gi, '')) ? basis : null, total, pay: T && /с ндс/i.test(text) && tot.length && Math.max(...tot) > total + .5 ? Math.max(...tot) : null, lines: ls, text, sure: ls.length > 0 && (T.right >= ls.length * .6 || (total != null && Math.abs(total - sum) < .51)) };
  }

  // ——— какой это продукт склада: по словам названия
  const SYN = [[/подсолн|растит/, 'растительное'], [/мяс[оа]|говяж/, 'говядина'], [/картош/, 'картофель'], [/яиц/, 'яйцо'], [/рожк|рожки/, 'макароны'], [/манка/, 'манная'], [/бурак/, 'свекла'], [/помидор|томат[ыо]в?$/, 'помидоры']], SKIP = /^(крупа|кислота|фруктовый|свежий|столовая)$/;
  function match(name, products) {
    let t = norm(name); if (/сгущ|сух(ое|ая) моло/.test(t)) return ''; for (const [re, w] of SYN) if (t.split(' ').some(x => re.test(x))) t += ' ' + w; const ws = t.split(' '), pos = w => w.length < 5 ? ws.indexOf(w) : ws.findIndex(x => x.startsWith(w.slice(0, Math.max(4, Math.min(6, w.length - 2)))));
    const hit = Object.entries(products).map(([p, x]) => { const k = norm(x.n.replace(/\(.*\)/, '')).split(' ').filter(w => !SKIP.test(w)), i = k.map(pos); return k.length && i.every(j => j >= 0) ? { p, n: k.join('').length * (k.length > 1 ? 2 : 1), i: Math.min(...i), c: k.length } : null; }).filter(Boolean).sort((a, b) => b.c - a.c || a.i - b.i);
    return hit.length ? hit[0].p : '';
  }
  // «дрожжи 100 г», единица штука, учёт в кг: в одной штуке 0,1
  function pack(name, unit, u) { if (!unit || /^(кг|кило|л$|л\.|литр)/i.test(unit)) return 1; const m = String(name).toLowerCase().match(/(\d+(?:[.,]\d+)?)\s*(кг|гр|г|мл|л)(?![а-я])/); if (!m) return 1; const v = parseFloat(m[1].replace(',', '.')); return u === 'кг' && m[2] === 'кг' || u === 'л' && m[2] === 'л' ? v : u === 'кг' && /^г/.test(m[2]) || u === 'л' && m[2] === 'мл' ? v / 1000 : 1; }

  root.Pdf = { open, words, picture, parse, match, pack };
  if (typeof module !== 'undefined') module.exports = root.Pdf;
})(typeof self !== 'undefined' ? self : globalThis);
