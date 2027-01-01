// Печатает SQL: сад, его документы и первое приглашение. node tools/seed.js <отпечаток кода> <имя>
const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '../data/seed'), [hash, who] = process.argv.slice(2), q = s => `'${String(s).replace(/'/g, "''")}'`;
if (!/^[0-9a-f]{64}$/.test(hash || '') || !who) throw new Error('Нужны отпечаток кода и имя');
const COL = { ref: 'ref', day: 'days', inv: 'invoices', month: 'months' }, rows = fs.readdirSync(dir).map(f => { const [, k, id] = f.match(/^([a-z]+)_(.+)\.json$/); return [COL[k], k === 'inv' ? 'i' + id : id, fs.readFileSync(path.join(dir, f), 'utf8')]; });
const name = JSON.parse(fs.readFileSync(path.join(dir, 'ref_settings.json'))).name;
console.log(`with g as (insert into public.gardens (name) values (${q(name)}) returning id), d as (insert into public.docs (garden, col, id, data) select g.id, v.c, v.i, v.d::jsonb from g, (values\n${rows.map(r => `(${r.map(q).join(', ')})`).join(',\n')}\n) v(c, i, d) returning 1)\ninsert into public.invites (garden, name, role, hash) select id, ${q(who)}, 'admin', ${q(hash)} from g;`);
