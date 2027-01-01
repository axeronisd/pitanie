// Печать бланков: node test/print.js <папка для PDF>. Берёт начальную часть test/ui.js (сервер, данные, подмену базы)
const fs = require('fs'), path = require('path'), src = fs.readFileSync(path.join(__dirname, 'ui.js'), 'utf8'), at = src.indexOf('  const m = await page(390, 844);');
if (at < 0) throw new Error('В test/ui.js изменилось начало');
module._compile(src.slice(0, at).replace(/8123/g, '8124') + `
  const go = async (p, v, sel) => { await p.evaluate(v => { location.hash = v; }, v); await p.waitForSelector(sel); await p.waitForTimeout(80); };
  const arm = p => p.evaluate(() => { window.__n = 0; window.print = () => { window.__n++; window.__t = document.title; }; });
  const info = p => p.evaluate(() => { const g = [...document.querySelectorAll('#print .pg')]; return { n: window.__n, t: window.__t, pages: g.length, rows: g.map(x => x.querySelectorAll('tbody tr').length), zoom: g.map(x => +x.querySelector('.paper').style.zoom), junk: document.querySelectorAll('#print .err, #print .add').length, draft: !!document.querySelector('#print .dr') }; });
  const tap = async (p, s) => { const was = await p.evaluate(() => window.__n); await p.click(s); await p.waitForFunction(w => window.__n > w, was); return info(p); };
  const pdf = async (p, name) => { const b = await p.pdf({ path: out + '/' + name + '.pdf', preferCSSPageSize: true, printBackground: false }); return [...b.toString('latin1').matchAll(/\\/Type\\s*\\/Page\\b/g)].length; };
  const box = (b, name) => { const s = fs.readFileSync(out + '/' + name + '.pdf', 'latin1').match(/\\/MediaBox\\s*\\[([^\\]]+)\\]/)[1].trim().split(/\\s+/).map(Number); return Math.abs(s[2] - 842) < 2 && Math.abs(s[3] - 595) < 2; };
  const clip = p => p.evaluate(() => { const s = document.querySelector('main .sheet'); return s.scrollHeight <= s.clientHeight + 1 && getComputedStyle(s).position === 'static'; });
  const run = async (w, h, tag) => {
    const p = await page(w, h); await arm(p); await p.fill('#who', 'Тест, медсестра');
    await p.click('#h-auto'); await p.click('#dlg .main'); await p.waitForSelector('#h-post'); ok(tag + ': до выдачи на главном печати нет', !(await p.$('#h-print')));
    await p.click('#h-req'); await p.waitForSelector('.paper.req'); ok(tag + ': требование видно целиком', await clip(p)); let i = await tap(p, '#pr'); ok(tag + ': черновик помечен', i.draft && i.pages === 1 && !i.junk);
    await go(p, 'segodnya', '#h-post'); await p.click('#h-post'); await p.click('#dlg .main'); await p.waitForSelector('#h-print'); i = await tap(p, '#h-print'); ok(tag + ': требование с главного экрана, один лист', i.pages === 1 && !i.draft && !i.junk && /^Меню-требование \\d\\d\\.\\d\\d/.test(i.t)); ok(tag + ': масштаб требования читаемый', i.zoom[0] >= 0.7);
    ok(tag + ': требование — один лист А4 поперёк', await pdf(p, tag + '-req') === 1 && box(0, tag + '-req'));
    await p.evaluate(() => dispatchEvent(new Event('afterprint'))); ok(tag + ': заголовок страницы вернулся', await p.title() === 'Питание детского сада');
    await go(p, 'menu', '.paper.menu'); ok(tag + ': меню видно целиком', await clip(p)); i = await tap(p, '#pr'); ok(tag + ': меню — один лист', i.pages === 1 && !i.junk && await pdf(p, tag + '-menu') === 1);
    await p.evaluate(() => dispatchEvent(new Event('afterprint'))); await go(p, 'vedomost', '.act'); await p.selectOption('#ym', '2026-11'); await p.waitForTimeout(80); const ra = await p.locator('main .act tbody tr').count() - 1; i = await tap(p, '#pr'); ok(tag + ': акт — лист А4 вдоль, масштаб ' + i.zoom[0].toFixed(2), i.pages === 1 && i.rows[0] === ra && i.zoom[0] >= 0.7 && await pdf(p, tag + '-act') === 1 && !box(0, tag + '-act')); await p.evaluate(() => dispatchEvent(new Event('afterprint'))); await p.click('[data-form="days"]');  ok(tag + ': ведомость видна целиком', await clip(p)); const all = await p.locator('main .ved tbody tr').count() - 1; i = await tap(p, '#pr'); ok(tag + ': ведомость без потери строк, листов ' + i.pages + ', масштаб ' + i.zoom.map(x => x.toFixed(2)), i.rows.reduce((a, x) => a + x, 0) === all && i.zoom.every(z => z >= 0.7) && await pdf(p, tag + '-ved') === i.pages);
    await p.evaluate(() => { dispatchEvent(new Event('afterprint')); dispatchEvent(new Event('beforeprint')); }); ok(tag + ': печать из меню браузера даёт тот же бланк', (await info(p)).pages === i.pages);
    const long = await p.evaluate(() => { const t = document.querySelector('main .ved tbody'); t.append(...[...t.rows].map(x => x.cloneNode(true))); dispatchEvent(new Event('beforeprint')); return t.querySelectorAll('tr:not(.new)').length; }); i = await info(p); ok(tag + ': длинная ведомость на двух сторонах', i.pages === 2 && i.rows[0] + i.rows[1] === long && i.zoom.every(z => z >= 0.7) && await pdf(p, tag + '-ved2') === 2);
    await p.evaluate(() => dispatchEvent(new Event('afterprint'))); await go(p, 'sklad', '#cnt'); await p.evaluate(() => dispatchEvent(new Event('beforeprint'))); ok(tag + ': другие экраны печатаются как есть', (await info(p)).pages === 0);
    await p.close();
  };
  await Promise.all([run(1280, 900, 'd'), run(390, 844, 'm')]);
  ok('ошибок в консоли нет', !errs.length); errs.forEach(e => console.log('  ', e)); console.log('проверок:', n); await b.close(); srv.close(); process.exit();
})().catch(e => { console.error(e); process.exit(1); });`, __filename);
