// @ts-check
// 共有 URL と、開いたときの読み出しの一覧を作る（docs/architecture.md 4.16、TST-03）。
//
// 使い方: node scripts/write-urls.mjs tests/urls/v1.0.0.txt
// 公開した版の一覧は書き直さない（SHR-01）。あるファイルには書かないので、公開の前に作り直すときは、先に消す。
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';

/** @param {number} angle */
const a = (angle) => /** @type {const} */ ({ by: 'angle', angle });
/** @param {number} phase */
const p = (phase) => /** @type {const} */ ({ by: 'phase', phase });

/**
 * 実験の名前、素子の数、間隔、いまの向き、切り替えの前の向き。
 * 5 つの実験、範囲の端、2 つの操作のしかた、もう 1 本のビームが出る境目、2 進数で割り切れない間隔が、どれも入るようにする。
 */
const RUNS = /** @type {const} */ ([
  // 5 つの実験のまま
  ['front-1', 8, 0.5, a(0), a(-45)],
  ['steer-30-1', 8, 0.5, a(30), p(-90)],
  ['wide-1', 4, 1.2, a(0), a(12)],
  ['cancel-1', 2, 0.5, p(180), p(0)],
  ['switch-1', 8, 0.5, a(30), a(0)],
  // 範囲の端
  ['front-1', 2, 0.25, a(-60), a(60)],
  ['front-1', 12, 1.5, a(60), p(180)],
  ['wide-1', 12, 0.25, p(-180), a(-60)],
  ['wide-1', 2, 1.5, p(179), p(-179)],
  // もう 1 本のビームが出る境目の、両側と、ちょうど
  ['wide-1', 8, 0.76, a(18), a(-18)],
  ['wide-1', 8, 0.77, a(18), a(17)],
  ['wide-1', 6, 1, a(0), a(1)],
  ['wide-1', 5, 0.75, p(90), p(-90)],
  // ビームが無い、広い、2 本
  ['steer-30-1', 4, 0.25, p(180), a(0)],
  ['steer-30-1', 3, 0.3, a(60), a(-1)],
  ['cancel-1', 10, 0.5, p(180), a(30)],
  // 2 進数で割り切れない間隔と、半端な向き
  ['switch-1', 7, 0.29, a(-37), p(41)],
  ['switch-1', 9, 0.57, a(23), a(-52)],
  ['switch-1', 11, 1.13, p(-77), p(133)],
  ['cancel-1', 5, 0.83, p(1), a(-60)],
]);

const [, , file] = process.argv;
if (file === undefined) throw new Error('書き出すファイルを書いてください');

// 画面と同じコードを、Vite に読ませる
const server = await createServer({ configFile: false, appType: 'custom', logLevel: 'error', server: { middlewareMode: true, watch: null, hmr: false, ws: false } });
const [{ endOfSwitch }, { encodeShare }, { FIGURES, SHOWS, TABS }, { readingsOf }] = await Promise.all(['src/engine/index', 'src/share/url', 'src/share/view', 'tests/readings'].map((name) => server.ssrLoadModule(`/${name}.ts`)));
const LOOKS = ['beam', 'zero', 'side', -90, 0, 90, 37, -8];

const lines = [`# ${process.arch}（Node.js ${process.version}、${process.platform}）`];
for (const [experiment, elements, spacing, steer, from] of RUNS) {
  const setting = { elements, spacing, steer };
  const end = endOfSwitch(setting);
  const states = [
    // 落ち着いた波: 初め、周期の終わり、素子 1 個、途中まで
    { active: elements, tick: 0, switching: null },
    { active: elements, tick: 63, switching: null },
    { active: 1, tick: 5, switching: null },
    { active: Math.ceil(elements / 2), tick: 16, switching: null },
    // 切り替え: 初め、すぐ後、途中、終わる直前
    ...[0, 1, Math.round(end * 0.37), end - 1].map((elapsed) => ({ active: elements, tick: (elapsed * 7 + elements) % 64, switching: { from, elapsed } })),
  ];
  for (const its of states) {
    const at = lines.length - 1;
    const state = { setting, ...its };
    const view = { figure: FIGURES[at % 3], show: SHOWS[(at >> 1) % 2], look: LOOKS[(at + (at >> 3)) % LOOKS.length], tab: TABS[(at >> 2) % 3] };
    const units = its.switching === null ? ['sixteenth', 'element'] : ['period', 'sixteenth', 'element'];
    lines.push(`${encodeShare({ experiment, state, view, unit: units[(at >> 1) % units.length] })}\t${JSON.stringify(readingsOf(state, view.look))}`);
  }
}
await server.close();
writeFileSync(file, `${lines.join('\n')}\n`, { flag: 'wx' });
console.log(`${file} に、${lines.length - 1} 行を書きました（${process.arch}）`);
