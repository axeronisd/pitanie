const fs = require('fs'); require('../site/core.js'); const C = globalThis.Core, dir = __dirname + '/../data/seed/';
const J = n => JSON.parse(fs.readFileSync(dir + n + '.json'));
const S = { products: J('ref_products').items, dishes: J('ref_dishes').items, settings: J('ref_settings'), invoices: { a: J('inv_2026-11') }, days: {}, counts: {}, months: { '2026-11': J('month_2026-11') }, log: {} };
for (const f of fs.readdirSync(dir)) if (f.startsWith('day_')) { const d = J(f.slice(0, -5)); S.days[d.date] = d; }
module.exports = S; if (require.main !== module) return;
const ok = (n, a, b) => { const g = Math.abs(a - b) < 0.011; console.log(g ? 'ok ' : 'ОШИБКА', n, a, b); if (!g) process.exitCode = 1; };
const L = C.ledger(S, '2026-11-01', '2026-11-30'), sk = new Set(S.months['2026-11'].partial), K = Object.entries(L).filter(([p]) => !sk.has(p));
ok('приход всего', Object.values(L).reduce((a, x) => a + x.inSum, 0), 106024);
ok('приход 21', K.reduce((a, [, x]) => a + x.inSum, 0), 79411);
ok('говядина остаток', L.govyadina.end, 17); ok('молоко', L.moloko.end, 105); ok('фасоль', L.fasol.end, -2); ok('перловка', L.perlovka.end, -0.3); ok('яйцо', L.yaico.end, 140);
const t = C.total(C.build({ meals: S.days['2026-12-01'].meals, kids: { s: 100 } }, S)), pap = S.days['2026-12-01'].issue;
for (const p of Object.keys(pap)) ok('01.12 по нормам ' + p, t[p], pap[p]);
const X = JSON.parse(JSON.stringify(S)); X.counts.c = { date: '2026-11-30', items: { govyadina: 16, moloko: 0 } }; const Y = C.ledger(X, '2026-11-01', '2026-12-31'); ok('после пересчёта', Y.govyadina.end, 15); ok('недостача молока', Y.moloko.adj, -105); ok('дек. остаток на начало', C.ledger(X, '2026-12-01', '2026-12-31').govyadina.open, 16);
for (const ym of ['2026-11', '2026-12']) { const a = C.audit(S, ym, '2027-01-01'); console.log('\n' + ym, a.length); for (const r of a) console.log(r.lvl, '|', r.area, '|', r.text); }
