// Markdown tables of the JSON of `bench/bench.js --json FILE`: the numbers
// of the first build (median, min of the passes) and the paired change of
// every other build
//   node bench/tables.js FILE
import fs from 'node:fs';

const r = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const [first, ...others] = r.builds.map(b => b.label);
const s = r.summary;
const f = v => v === null || v === undefined ? '' : v >= 100 ? v.toFixed(0) : v.toFixed(1);
const kinds = ['cold', 'warm', 'resize', 'global', 'toggle', 'hover'];
const main = Object.keys(s[first]).filter(n => !n.startsWith('ex:'));
console.log(`### ${first}: median (min) of ${r.passes} passes, ms\n`);
console.log(`| case | ${kinds.join(' | ')} |\n|---|${kinds.map(() => '---:').join('|')}|`);
main.forEach(n => console.log(`| ${n} | ${kinds.map(k => s[first][n][k] ? `${f(s[first][n][k].median)} (${f(s[first][n][k].min)})` : '').join(' | ')} |`));
const ex = Object.entries(s[first]).filter(([n]) => n.startsWith('ex:'));
console.log(`\n### the slowest ten examples (${first}, warm), ms\n\n| example | cold | warm | resize | hover |\n|---|---:|---:|---:|---:|`);
[...ex].sort((a, b) => b[1].warm.median - a[1].warm.median).slice(0, 10)
    .forEach(([n, v]) => console.log(`| ${n.slice(3)} | ${f(v.cold?.median)} | ${f(v.warm?.median)} | ${f(v.resize?.median)} | ${f(v.hover?.median)} |`));
const sorted = k => ex.map(([, v]) => v[k]?.median).filter(x => x != null).sort((a, b) => a - b);
for (const k of ['cold', 'warm']) {
    const v = sorted(k);
    console.log(`\n${k}: per example median ${f(v[v.length >> 1])}, p10 ${f(v[Math.floor(v.length * 0.1)])}, p90 ${f(v[Math.floor(v.length * 0.9)])}, n ${v.length}`);
}
console.log(`\n### the change of each build against ${first}: median of the paired ratios per pass (min … max), %\n`);
for (const k of kinds) {
    const rows = main.filter(n => s[first][n][k]);
    if (!rows.length) continue;
    console.log(`\n**${k}**\n\n| case | ${others.join(' | ')} |\n|---|${others.map(() => '---:').join('|')}|`);
    const pc = x => `${x >= 1 ? '+' : ''}${((x - 1) * 100).toFixed(1)}`;
    rows.forEach(n => console.log(`| ${n} | ${others.map(b => { const v = s[b][n]?.[k]; return v?.ratio ? `${pc(v.ratio)} (${pc(v.ratioMin)} … ${pc(v.ratioMax)})` : ''; }).join(' | ')} |`));
}
