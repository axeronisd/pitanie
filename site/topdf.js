// Готовый PDF прямо в браузере: бланк раскладывается тем же кодом, что и печать, а сюда переносятся его линии и слова. Текст остаётся текстом, сторонних библиотек нет
(function (root) {
  const FONT = { tinos: 'tinos.ttf', 'tinos-b': 'tinos-b.ttf', 'tinos-i': 'tinos-i.ttf', 'tinos-bi': 'tinos-bi.ttf', carlito: 'carlito-b.ttf', golos: 'golos.ttf', 'golos-b': 'golos-b.ttf' };
  const MM = 96 / 25.4, PT = 0.75, n = v => String(+v.toFixed(3)), enc = new TextEncoder(), hex = v => v.toString(16).padStart(4, '0').toUpperCase(), got = {};

  // Шрифт: номера знаков, их ширина и высота строки
  function parse(buf, key) {
    const d = new DataView(buf), T = {}; for (let i = 0, k = d.getUint16(4); i < k; i++) { const o = 12 + i * 16; T[String.fromCharCode(...new Uint8Array(buf, o, 4))] = d.getUint32(o + 8); }
    const em = d.getUint16(T.head + 18), asc = d.getInt16(T.hhea + 4), desc = d.getInt16(T.hhea + 6), long = d.getUint16(T.hhea + 34), count = d.getUint16(T.maxp + 4), bbox = [36, 38, 40, 42].map(o => Math.round(d.getInt16(T.head + o) * 1000 / em)), map = new Map();
    for (let i = 0, k = d.getUint16(T.cmap + 2); i < k; i++) { const s = T.cmap + d.getUint32(T.cmap + 8 + i * 8); if (d.getUint16(s) !== 4) continue; const c = d.getUint16(s + 6) / 2; for (let j = 0; j < c; j++) { const end = d.getUint16(s + 14 + j * 2), a = d.getUint16(s + 16 + (c + j) * 2), delta = d.getUint16(s + 16 + (2 * c + j) * 2), at = s + 16 + (3 * c + j) * 2, off = d.getUint16(at); for (let u = a; u <= end && u < 0xffff; u++) { const g = off ? d.getUint16(at + off + (u - a) * 2) : u; if (g) map.set(u, (g + delta) & 0xffff); } } }
    return { key, buf, map, count, bbox, asc: asc * 1000 / em, desc: desc * 1000 / em, adv: g => d.getUint16(T.hmtx + Math.min(g, long - 1) * 4) * 1000 / em, used: new Map() };
  }
  const load = key => got[key] || (got[key] = fetch('fonts/' + FONT[key]).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => parse(b, key)).catch(() => { delete got[key]; throw new Error('Не загрузился шрифт для PDF. Проверьте интернет и нажмите ещё раз'); }));
  const pick = s => { const f = s.fontFamily, w = +s.fontWeight || 400, i = s.fontStyle === 'italic'; return /^"?Tinos/.test(f) ? 'tinos' + (w >= 600 || i ? '-' : '') + (w >= 600 ? 'b' : '') + (i ? 'i' : '') : /^"?Carlito/.test(f) ? 'carlito' : w >= 600 ? 'golos-b' : 'golos'; };

  // Один блок листа: рамки ячеек, диагонали, слова на своих местах
  function draw(el, o, F, out) {
    const { k, x0, y0, H } = o, X = x => x0 + x * k, Y = y => H - (y0 + y * k), b0 = el.getBoundingClientRect(), L = b0.left, T = b0.top, color = c => { const m = c.match(/[\d.]+/g).map(Number); return m.length > 3 && !m[3] ? null : m.slice(0, 3).map(v => n(v / 255)).join(' ') + ' rg'; }, seen = new Map(), css = e => seen.get(e) || (seen.set(e, getComputedStyle(e)), seen.get(e));
    let ink = ''; const paint = c => { if (c !== ink) out.push(ink = c); }, rect = (x, y, w, h) => out.push(`${n(X(x))} ${n(Y(y + h))} ${n(w * k)} ${n(h * k)} re f`);
    for (const e of [el, ...el.querySelectorAll('*')]) {
      if (e.tagName === 'path' || e.tagName === 'COL' || e.tagName === 'BR') continue;
      if (e.tagName === 'svg') { const r = e.getBoundingClientRect(); out.push(`0.33 G ${n(k)} w ${n(X(r.left - L))} ${n(Y(r.bottom - T))} m ${n(X(r.right - L))} ${n(Y(r.top - T))} l S`); continue; }
      const s = css(e), w = ['Top', 'Right', 'Bottom', 'Left'].map(a => s[`border${a}Style`] === 'none' ? 0 : parseFloat(s[`border${a}Width`]) || 0); if (!w.some(Boolean)) continue;
      const r = e.getBoundingClientRect(), x = r.left - L, y = r.top - T, side = (a, v, ...z) => { const c = v && color(s[`border${a}Color`]); if (c) { paint(c); rect(...z); } };
      side('Top', w[0], x, y, r.width, w[0]); side('Right', w[1], x + r.width - w[1], y, w[1], r.height); side('Bottom', w[2], x, y + r.height - w[2], r.width, w[2]); side('Left', w[3], x, y, w[3], r.height);
    }
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let t; (t = walk.nextNode());) {
      if (!/\S/.test(t.data)) continue; const s = css(t.parentElement), key = pick(s), f = F[key], size = parseFloat(s.fontSize) * k, up = /^vertical/.test(s.writingMode), skew = s.fontStyle === 'italic' && !key.startsWith('tinos') ? 0.2 : 0, c = color(s.color); if (!c || !size) continue;
      const word = (a, b) => {
        range.setStart(t, a); range.setEnd(t, b); const R = [...range.getClientRects()].filter(r => r.width && r.height); if (!R.length) return; if (R.length > 1 && b - a > 1) { for (let i = a; i < b; i++) word(i, i + 1); return; }
        const r = R[0], text = t.data.slice(a, b), g = [...text].map(ch => { const q = f.map.get(ch.codePointAt(0)); if (q) f.used.set(q, ch); return q; }).filter(Boolean), nat = g.reduce((z, q) => z + f.adv(q), 0) / 1000 * size; if (!nat) return;
        const line = (up ? r.height : r.width) * k, part = f.asc / (f.asc - f.desc), x = r.left - L, y = r.top - T, m = up ? `0 1 -1 ${skew} ${n(X(x + r.width * part))} ${n(Y(y + r.height))}` : `1 0 ${skew} 1 ${n(X(x))} ${n(Y(y + r.height * part))}`;
        paint(c); out.push(`BT /${f.id} ${n(size)} Tf ${n(line / nat * 100)} Tz ${m} Tm <${g.map(hex).join('')}> Tj ET`);
      };
      for (const m of t.data.matchAll(/\S+/g)) word(m.index, m.index + m[0].length);
    }
  }

  const zip = async bytes => { if (!root.CompressionStream) return null; try { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()); } catch { return null; } };
  // Список бланков [{ html, draft }] → один файл; у каждого листа своё положение: вдоль или поперёк
  async function make(list, title, step) {
    await root.Print.ready(); const keys = Object.keys(FONT), F = Object.fromEntries((await Promise.all(keys.map(load))).map((f, i) => [f.key, Object.assign(f, { id: 'F' + i, used: new Map() })]));
    const sheets = []; for (const [i, a] of list.entries()) { if (step) step(i, list.length); await new Promise(r => setTimeout(r)); root.Print.sheets(a.html, a.draft, (pg, p, z, tall) => { const W = tall ? 210 : 297, H = tall ? 297 : 210, out = [], h = H * MM * PT; draw(p, { k: z * PT, x0: 8 * MM * PT, y0: 8 * MM * PT, H: h }, F, out); const d = pg.querySelector('.dr'); if (d) { const a = pg.getBoundingClientRect(), b = d.getBoundingClientRect(); draw(d, { k: PT, x0: (b.left - a.left) * PT, y0: (b.top - a.top) * PT, H: h }, F, out); } sheets.push({ W: W * MM * PT, H: h, body: out.join('\n') }); }); }
    if (!sheets.length) throw new Error('Нечего сохранять: бланки ещё пустые');
    const obj = [], add = (dict, data) => obj.push([dict, data]), put = async (dict, bytes) => { const z = await zip(bytes), b = z && z.length < bytes.length ? z : bytes; return add(`<< ${dict} ${b === z ? '/Filter /FlateDecode ' : ''}/Length ${b.length} >>`, b); };
    add('<< /Type /Catalog /Pages 2 0 R /Lang (ru-RU) >>'); add(''); const fonts = [];
    for (const f of Object.values(F).filter(f => f.used.size)) {
      const name = 'PIT' + f.id.slice(1).replace(/\d/, c => 'ABCDEFGHIJ'[c]) + 'AA+' + f.key.replace(/\W/g, ''), g = [...f.used].sort((a, b) => a[0] - b[0]), file = await put(`/Length1 ${f.buf.byteLength}`, new Uint8Array(f.buf)); let cm = ''; for (let i = 0; i < g.length; i += 100) { const q = g.slice(i, i + 100); cm += `${q.length} beginbfchar\n${q.map(([a, ch]) => `<${hex(a)}> <${hex(ch.charCodeAt(0))}>`).join('\n')}\nendbfchar\n`; }
      const uni = await put('', enc.encode(`/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def /CMapName /Adobe-Identity-UCS def /CMapType 2 def\n1 begincodespacerange <0000> <FFFF> endcodespacerange\n${cm}endcmap CMapName currentdict /CMap defineresource pop end end`));
      const desc = add(`<< /Type /FontDescriptor /FontName /${name} /Flags 4 /FontBBox [${f.bbox.join(' ')}] /ItalicAngle ${/i$/.test(f.key) ? -12 : 0} /Ascent ${Math.round(f.asc)} /Descent ${Math.round(f.desc)} /CapHeight 700 /StemV 80 /FontFile2 ${file} 0 R >>`), cid = add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${desc} 0 R /CIDToGIDMap /Identity /DW 500 /W [${g.map(([a]) => `${a} [${Math.round(f.adv(a))}]`).join(' ')}] >>`);
      fonts.push(`/${f.id} ${add(`<< /Type /Font /Subtype /Type0 /BaseFont /${name} /Encoding /Identity-H /DescendantFonts [${cid} 0 R] /ToUnicode ${uni} 0 R >>`)} 0 R`);
    }
    const kids = []; for (const s of sheets) { const c = await put('', enc.encode(s.body)); kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(s.W)} ${n(s.H)}] /Contents ${c} 0 R /Resources << /Font << ${fonts.join(' ')} >> >> >>`)); }
    obj[1][0] = `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map(k => k + ' 0 R').join(' ')}] >>`; const info = add(`<< /Title <FEFF${[...title].map(ch => hex(ch.charCodeAt(0))).join('')}> >>`);
    const parts = [], pos = []; let at = 0; const w = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); at += b.length; }; w('%PDF-1.7\n'); w(new Uint8Array([37, 226, 227, 207, 211, 10]));
    obj.forEach(([d, data], i) => { pos.push(at); w(`${i + 1} 0 obj\n${d}\n`); if (data) { w('stream\n'); w(data); w('\nendstream\n'); } w('endobj\n'); });
    const x = at; w(`xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${pos.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${obj.length + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${x}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  }
  root.ToPdf = { make };
})(self);
