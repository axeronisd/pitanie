// Печать без скачивания: бланк раскладывается на листы А4: поперёк, а месячный акт и таблицы состава — вдоль. Длинная ведомость делится на две стороны, как бумажная.
(function (root) {
  const LONG = 1060, SHORT = 728, box = () => document.getElementById('print'); // поле листа 281 × 193 мм в точках экрана
  const name = document.title; // к нему возвращаемся после печати, даже если бланков было несколько подряд
  let asked = false;

  // Один лист: убираем подсказки экрана и подбираем масштаб, при котором бланк занимает лист целиком
  function page(html, draft, keep, see) {
    const g = document.createElement('div'); g.className = 'pg'; g.innerHTML = html;
    const p = g.querySelector('.paper'), up = p.matches('.act,.food'), W = up ? SHORT : LONG, H = up ? LONG : SHORT; g.replaceChildren(p); if (up) g.className = 'pg up'; p.querySelectorAll('tr.new').forEach(x => x.remove());
    p.querySelectorAll('.add, span.err').forEach(x => x.replaceWith(''));
    p.querySelectorAll('.err').forEach(x => x.classList.remove('err'));
    p.querySelectorAll('td.x').forEach(x => x.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 10 10" preserveAspectRatio="none"><path d="M0 10L10 0"/></svg>')); // линия вместо фона: фон принтеры теряют
    if (draft) p.insertAdjacentHTML('beforebegin', '<p class="dr">ЧЕРНОВИК</p>');
    if (keep) { const b = p.querySelector('tbody'), r = [...b.rows]; b.replaceChildren(...r.filter((x, i) => keep(i, r.length))); }
    box().append(g);
    const top = Math.min(1.1, W / (+p.dataset.min || 1)); let a = 0.4, b = top; // data-min — ширина, уже которой слова в шапке не помещаются
    for (let i = 0; i < 9; i++) { const z = (a + b) / 2; p.style.width = W / z + 'px'; if (p.getBoundingClientRect().height * z <= H) a = z; else b = z; }
    p.style.width = W / a + 'px'; if (see) see(g, p, a, up); else p.style.zoom = a;
    return top < 1.1 && a > top - 0.02 ? 1 : a; // лист ограничен шириной — делить его на две стороны незачем
  }
  function lay(html, draft) {
    const x = box(); x.replaceChildren(); if (!html) return;
    const clean = () => { x.innerHTML = `<style>@page{size:A4 ${/class="paper (act|food)\b/.test(html) ? 'portrait' : 'landscape'};margin:0}</style>`; };
    x.className = 'm'; clean();
    if (page(html, draft) < 0.7 && x.querySelector('.ved,.act,.food')) { clean(); page(html, draft, (i, n) => i < Math.ceil(n / 2)); page(html, draft, (i, n) => i >= Math.ceil(n / 2)); }
    x.className = '';
  }
  // Те же листы без масштаба — для PDF: see получает лист, бланк, масштаб и положение
  function sheets(html, draft, see) {
    const x = box(), got = [], half = (i, n) => i < Math.ceil(n / 2), take = (...a) => got.push(a); x.className = 'm'; x.replaceChildren();
    if (page(html, draft, null, take) < 0.7 && x.querySelector('.ved,.act,.food')) { got.length = 0; x.replaceChildren(); page(html, draft, half, take); page(html, draft, (i, n) => !half(i, n), take); }
    got.forEach(a => see(...a)); x.replaceChildren(); x.className = '';
  }
  async function ready() {
    const f = document.fonts, need = ['700 14px Tinos', 'italic 400 14px Tinos', 'italic 700 14px Tinos', '700 14px Carlito', '500 14px "Golos Text"'];
    if (f && f.load) await Promise.race([Promise.all(need.map(n => f.load(n, 'Яaү'))).catch(() => 0), new Promise(r => setTimeout(r, 1500))]);
  }
  async function print(html, title, draft) {
    await ready(); lay(html, draft); asked = true; document.title = title; root.print();
  }
  root.addEventListener('afterprint', () => { document.title = name; asked = false; });
  // Печать из меню браузера даёт тот же лист, что и кнопка
  const watch = now => root.addEventListener('beforeprint', () => { if (!asked) { const n = now() || {}; lay(n.html, n.draft); } });
  root.Print = { print, lay, watch, ready, sheets };
})(self);
