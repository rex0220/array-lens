// 集める距離が「遠く」のとき（周波数と端の強さを変えたものも）、タグ v1.4.0 のエンジンと、ビットまで同じ値になるかを確かめる（要件 TST-08、設計書 9.11、付録 I.1・B.32）
// 使い方: node prototypes/phase5/check-same.mjs（15 秒ほど。タグ v1.4.0 が要る）
// 1. readingOf と nullsOf を、DEF-01 の刻みの全部で（素子の数 11 × 間隔 126 × 向き 482）。出している数は、全部と、1 つ少ないもの、2 個、1 個を、順に当てる。周波数は、半分は 0%、半分は −20〜+20%、端の強さは、3 つに 1 つを 20〜99% にする
// 2. 放射パターン・矢印・点の波を、間引いた設定で
// 3. 格子の値と、届き始め・届き終わりの目盛りを、製品の大きさで。新しいほうには、1 つごとに、近くに集めた設定をはさむ
import '../phase1/hooks.mjs';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const folder = mkdtempSync(join(tmpdir(), 'array-lens-v1.4.0-'));
execFileSync('tar', ['-x', '-C', folder], { input: execFileSync('git', ['archive', 'v1.4.0', 'src/engine'], { cwd: root, maxBuffer: 1e8 }) });
writeFileSync(join(folder, 'package.json'), '{"type":"module"}');
const old = await import(pathToFileURL(join(folder, 'src/engine/index.ts')).href);
const now = await import('../../src/engine/index.ts');
rmSync(folder, { recursive: true });
if ('atFar' in old || !('atFar' in now)) throw new Error('くらべるものが、v1.4.0 と、いまのエンジンになっていない');

/** 中まで、まったく同じか。0 と -0 も分ける */
const isSame = (a, b) => {
  if (typeof a !== 'object' || a === null || b === null) return Object.is(a, b);
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && isSame(a[key], b[key]));
};
const isSameArray = (a, b) => Buffer.from(a.buffer).equals(Buffer.from(b.buffer));
const counts = {};
let bad = 0;
function see(kind, same, about) {
  counts[kind] = (counts[kind] ?? 0) + 1;
  if (same) return;
  bad += 1;
  if (bad <= 10) console.log('違う', kind, JSON.stringify(about));
}

const angles = Array.from({ length: 121 }, (_, i) => ({ by: 'angle', angle: i - 60 }));
const phases = Array.from({ length: 361 }, (_, i) => ({ by: 'phase', phase: i - 180 }));
let turn = 0;
for (let elements = 2; elements <= 12; elements += 1) for (let hundredths = 25; hundredths <= 150; hundredths += 1) for (const steer of [...angles, ...phases]) {
  turn += 1;
  const frequency = turn % 2 === 0 ? 0 : (turn % 41) - 20;
  const emission = { setting: { elements, spacing: hundredths / 100, steer, ...(frequency === 0 ? {} : { frequency }), ...(turn % 3 === 0 ? { edge: 20 + (turn % 80) } : {}) }, active: [elements, elements - 1, elements, 2, elements, 1, elements][turn % 7] };
  see('読み出し', isSame(old.readingOf(emission), now.readingOf(emission)), emission);
  see('消える向き', isSame(old.nullsOf(emission), now.nullsOf(emission)), emission);
}
const some = [...[-60, -45, -30, -7, 0, 1, 30, 44, 60].map((angle) => ({ by: 'angle', angle })), ...[-180, -90, 0, 1, 77, 120, 180].map((phase) => ({ by: 'phase', phase }))];
for (let elements = 2; elements <= 12; elements += 1) for (const spacing of [0.25, 0.45, 0.5, 0.8, 1, 1.2, 1.5]) for (const steer of some) for (const active of new Set([1, 2, elements - 1, elements])) {
  turn += 1;
  const frequency = turn % 2 === 0 ? 0 : (turn % 41) - 20;
  const emission = { setting: { elements, spacing, steer, ...(frequency === 0 ? {} : { frequency }), ...(turn % 3 === 0 ? { edge: 20 + (turn % 80) } : {}) }, active };
  see('放射パターン', isSameArray(old.patternOf(emission), now.patternOf(emission)), emission);
  for (const degrees of [-90, -31, 0, 45, 90]) see('矢印', isSame(old.arrowsAt(emission, degrees), now.arrowsAt(emission, degrees)), { ...emission, degrees });
  for (const [x, y] of [[0, 0], [3.3, 7], [-13, 19], [5e4, 8e4]]) see('点の波', isSame(old.fieldAt({ ...emission, tick: 5, switching: null }, x, y), now.fieldAt({ ...emission, tick: 5, switching: null }, x, y)), { ...emission, x, y });
}

const [before, after] = [old.createFieldGrid(540, 400), now.createFieldGrid(540, 400)];
let focus = 4;
for (const elements of [2, 7, 12]) for (const spacing of [0.25, 0.45, 1.5]) for (const angle of [0, 45, -60]) for (const [frequency, switching] of [[0, null], [-20, null], [13, null], [0, { from: { by: 'angle', angle: 20 }, elapsed: 500 }]]) {
  const state = { setting: { elements, spacing, steer: { by: 'angle', angle }, ...(frequency === 0 ? {} : { frequency }) }, active: elements, tick: 0, switching };
  after.update({ ...state, switching: null, setting: { elements, spacing, steer: { by: 'angle', angle }, focus } });
  focus = focus === 20 ? 4 : focus + 1;
  before.update(state);
  after.update(state);
  for (const key of switching === null ? ['cos', 'sin'] : ['cos', 'sin', 'first', 'last']) see('格子', isSameArray(before[key], after[key]), { ...state, key });
}
console.log(`くらべた数 ${Object.values(counts).reduce((sum, count) => sum + count, 0)}（${Object.entries(counts).map(([kind, count]) => `${kind} ${count}`).join('、')}）。違い ${bad}`);
process.exitCode = bad === 0 ? 0 : 1;
