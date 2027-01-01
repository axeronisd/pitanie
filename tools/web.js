// Собирает сайт в web/: та же страница плюс вход. node tools/web.js <адрес Supabase> <публичный ключ>
const fs = require('fs'), path = require('path'), cp = require('child_process'), R = path.join(__dirname, '..'), at = (...p) => path.join(R, ...p), [url, key, out = at('web')] = process.argv.slice(2);
if (!/^https?:\/\//.test(url || '') || !key || /^sb_secret_|service_role/.test(key)) throw new Error('Нужны адрес и публичный ключ');
fs.mkdirSync(path.join(out, 'lib'), { recursive: true });
for (const f of ['core.js', 'docs.js', 'print.js', 'pdf.js', 'app.js', 'style.css', 'lib/pdf.min.js', 'lib/pdf.worker.min.js']) fs.copyFileSync(at('site', f), path.join(out, f));
for (const f of ['access.js', 'cloud.js', 'cloud.css']) fs.copyFileSync(at('cloud', f), path.join(out, f));
for (const f of ['supabase.js', 'exceljs.min.js']) fs.copyFileSync(at('cloud/lib', f), path.join(out, 'lib', f));
const swap = (s, a, b) => { if (s.split(a).length !== 2) throw new Error('Не нашлось место: ' + a); return s.replace(a, () => b); };
fs.writeFileSync(path.join(out, 'excel.js'), swap(fs.readFileSync(at('site/excel.js'), 'utf8'), 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js', 'lib/exceljs.min.js'));
const host = new URL(url).host, ws = url.replace(/^http/, 'ws'), csp = `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob: ${url}; connect-src 'self' ${url} ${ws}; base-uri 'none'; form-action 'self'`;
let h = fs.readFileSync(at('site/index.html'), 'utf8'); h = h.replace(/<meta name="claude:search"[^>]*>\s*/, '');
h = swap(h, '<meta name="viewport"', `<meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="robots" content="noindex"><meta name="viewport"`);
h = swap(h, '</head>', '<link rel="stylesheet" href="cloud.css"><link rel="icon" href="icon.svg"></head>');
const art = cp.execFileSync('python3', [at('tools/art.py'), 'tall'], { encoding: 'utf8' }).trim();
h = swap(h, '<dialog id="dlg">', `<div id="gate" hidden><div class="g-card">${art}<form id="g-form"></form></div></div>\n<dialog id="dlg">`);
h = swap(h, '<script src="core.js">', '<script src="lib/supabase.js"></script><script src="config.js"></script><script src="access.js"></script><script src="cloud.js"></script><script src="core.js">');
fs.writeFileSync(path.join(out, 'index.html'), h); fs.writeFileSync(path.join(out, 'config.js'), `// Публичный ключ: данные закрыты правилами доступа в базе\nwindow.SITE = ${JSON.stringify({ url, key })};\n`);
fs.writeFileSync(path.join(out, 'icon.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="18" fill="#0f3d32"/><path d="M20 24c8-6 16-2 17 6L50 52 28 41c-8-1-12-9-8-17z" fill="#f59247"/><path d="M21 25C12 24 9 17 10 11c7 0 12 5 11 14zM22 24c-2-9 3-14 9-15 1 7-2 13-9 15z" fill="#63bb8f"/></svg>\n'); fs.writeFileSync(path.join(out, '.nojekyll'), '');
console.log('готово:', out);
