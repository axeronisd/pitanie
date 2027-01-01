// Собирает сайт в web/: та же страница плюс вход. node tools/web.js <адрес Supabase> <публичный ключ>
const fs = require('fs'), path = require('path'), cp = require('child_process'), R = path.join(__dirname, '..'), at = (...p) => path.join(R, ...p), [url, key, out = at('web'), site = ''] = process.argv.slice(2); // site — адрес страницы со слешем: нужен картинке в ссылках
if (!/^https?:\/\//.test(url || '') || !key || /^sb_secret_|service_role/.test(key)) throw new Error('Нужны адрес и публичный ключ');
for (const d of ['lib', 'fonts', 'img']) fs.mkdirSync(path.join(out, d), { recursive: true });
for (const f of ['core.js', 'fooddb.js', 'food.js', 'docs.js', 'print.js', 'topdf.js', 'pdf.js', ...fs.readdirSync(at('site/fonts')).map(f => 'fonts/' + f), 'app.js', 'style.css', 'lib/pdf.min.js', 'lib/pdf.worker.min.js']) fs.copyFileSync(at('site', f), path.join(out, f));
for (const f of ['access.js', 'cloud.js', 'cloud.css']) fs.copyFileSync(at('cloud', f), path.join(out, f));
for (const f of fs.readdirSync(at('cloud/img'))) fs.copyFileSync(at('cloud/img', f), path.join(out, 'img', f));
for (const f of ['supabase.js', 'exceljs.min.js']) fs.copyFileSync(at('cloud/lib', f), path.join(out, 'lib', f));
const swap = (s, a, b) => { if (s.split(a).length !== 2) throw new Error('Не нашлось место: ' + a); return s.replace(a, () => b); };
fs.writeFileSync(path.join(out, 'excel.js'), swap(fs.readFileSync(at('site/excel.js'), 'utf8'), 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js', 'lib/exceljs.min.js'));
const host = new URL(url).host, ws = url.replace(/^http/, 'ws'), csp = `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob: ${url}; connect-src 'self' ${url} ${ws}; base-uri 'none'; form-action 'self'`;
let h = fs.readFileSync(at('site/index.html'), 'utf8'); h = h.replace(/<meta name="claude:search"[^>]*>\s*/, '');
h = swap(h, '<meta name="viewport"', `<meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="robots" content="noindex"><meta name="viewport"`);
h = swap(h, '</head>', '<link rel="stylesheet" href="cloud.css"><link rel="icon" href="img/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="img/icon-180.png"><link rel="manifest" href="site.webmanifest"><meta name="theme-color" content="#0f3d32"><meta property="og:type" content="website"><meta property="og:title" content="Питание детского сада"><meta property="og:description" content="Меню, требования, накладные и ведомости детского сада">' + (site ? `<meta property="og:url" content="${site}"><meta property="og:image" content="${site}img/share.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">` : '') + '</head>');
const art = cp.execFileSync('python3', [at('tools/art.py'), 'tall'], { encoding: 'utf8' }).trim();
h = swap(h, '<dialog id="dlg">', `<div id="gate" hidden><div class="g-card">${art}<form id="g-form"></form></div></div>\n<dialog id="dlg">`);
h = swap(h, '<script src="core.js">', '<script src="lib/supabase.js"></script><script src="config.js"></script><script src="access.js"></script><script src="cloud.js"></script><script src="core.js">');
fs.writeFileSync(path.join(out, 'index.html'), h); fs.writeFileSync(path.join(out, 'config.js'), `// Публичный ключ: данные закрыты правилами доступа в базе\nwindow.SITE = ${JSON.stringify({ url, key })};\n`);
fs.writeFileSync(path.join(out, 'site.webmanifest'), JSON.stringify({ name: 'Питание детского сада', short_name: 'Питание', lang: 'ru', start_url: '.', display: 'browser', background_color: '#dfe7e0', theme_color: '#0f3d32', icons: [{ src: 'img/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'img/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }] }));
fs.writeFileSync(path.join(out, '.nojekyll'), '');
console.log('готово:', out);
