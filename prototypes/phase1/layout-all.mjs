// 並びの検査を、指とマウス、文字 100% と 200% の全部の組で、同時に動かす（設計書 4.16、付録 B.13）。動かす時の決まりも 4.16
// 使い方: check-screen.mjs と同じように配っておき、 node prototypes/phase1/layout-all.mjs [quick]。quick は、代表の窓だけ。NEW=1 を付けると、「集める」の欄と、集めた場面だけ
// ほかの Lens の重いテストと、同時に動かさない
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
const isQuick = process.argv[2] === 'quick';
if (process.argv.length > 3 || (process.argv[2] !== undefined && !isQuick)) throw new Error('書けるのは quick だけ');
/** 代表の窓。並びの決まり（layout.css）ごとに 1 つずつ: 横長、横長のいちばん低い窓、2 列のいちばん小さい窓、縦長の 2 列、横向きのスマートフォン、縦のスマートフォン、いちばん狭い窓。1280×800 は、「集める」の欄が、送らずに全部見えると決めた、いちばん小さい窓（9.6） */
const QUICK = '1366x768 1280x800 1280x600 768x680 820x1180 480x272 390x844 320x544';
const PARTS = isQuick ? 8 : 13, HELP_PARTS = 3;
const jobs = [];
for (const percent of [100, 200]) for (const touch of ['', '1']) for (let part = 0; part < PARTS; part += 1) jobs.push({ group: `画面・${touch ? '指' : 'マウス'}・${percent}%`, args: ['check-screen.mjs', part, PARTS, percent], env: { TOUCH: touch, ONLY: isQuick ? QUICK : '' } });
if (!isQuick) for (const percent of [100, 200]) for (let part = 0; part < HELP_PARTS; part += 1) jobs.push({ group: `案内・指・${percent}%`, args: ['check-help.mjs', part, HELP_PARTS, percent], env: { TOUCH: '1' } });

const groups = new Map(jobs.map(({ group }) => [group, { count: 0, found: 0, broken: 0, lines: [] }])), start = Date.now();
const run = ({ group, args: [tool, ...rest], env }) => new Promise((ok) => {
  const child = spawn(process.execPath, [fileURLToPath(new URL(tool, import.meta.url)), ...rest.map(String)], { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] }), into = groups.get(group); let text = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => { text += data; });
  child.on('close', (code) => {
    const total = /^(\d+) 通り、見つかったもの (\d+)/m.exec(text);
    if (total) { into.count += Number(total[1]); into.found += Number(total[2]); }
    // 終わりまで動かなかった組と、画面の間違いも、合格にしない
    if (!total || (code !== 0 && total[2] === '0')) { into.broken += 1; into.lines.push(`${tool} ${rest.join(' ')}: ${/^\w*Error: .*/m.exec(text)?.[0] ?? text.trim().slice(-300)}`); }
    let size = '';
    for (const line of text.split('\n')) { if (/^\d+×\d+/.test(line)) [size] = line.split(/ [{い]/); else if (/^   .*: \d+ 例/.test(line)) into.lines.push(`${size}${line}`); }
    ok();
  });
});
const queue = [...jobs];
await Promise.all(Array.from({ length: Math.max(2, availableParallelism() - 2) }, async () => { for (let job = queue.shift(); job; job = queue.shift()) await run(job); }));
let bad = 0;
for (const [group, { count, found, broken, lines }] of groups) { bad += found + broken; console.log(`${group}: ${count} 通り、見つかったもの ${found}${broken ? `、終わらなかった組 ${broken}` : ''}`); for (const line of lines) console.log(`   ${line}`); }
console.log(`${[...groups.values()].reduce((sum, { count }) => sum + count, 0)} 通り、${((Date.now() - start) / 1000).toFixed(0)} 秒`);
process.exitCode = bad === 0 ? 0 : 1;
