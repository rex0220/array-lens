// @ts-check
// 共有 URL と、開いたときの読み出しの一覧を作る（docs/architecture.md 4.16、TST-03）。
//
// 使い方: node scripts/write-urls.mjs tests/urls/v1.3.0.txt
// 公開した版の一覧は書き直さない（SHR-01）。あるファイルには書かないので、公開の前に作り直すときは、先に消す。
// v1.2.0 の一覧は、v1.0.0 と同じ設定の URL（版 1）の後ろに、周波数・6 つめの実験・「周波数」の欄を使う URL（版 2）を足したもの。
// v1.3.0 の一覧は、さらにその後ろに、端の強さ・7 つめの実験・「強さ」の欄を使う URL（版 3）を足したもの。前の一覧にある行は、同じ文字になる。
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

/**
 * 周波数を変えた設定（版 2）: 実験の名前、素子の数、間隔、向き、周波数の増減（%）、途中まで出す数。
 * もとのビームのゆくえ（動く・ほとんど動かない・正面のまま・無くなる・別の向きだけ残る・できる・もとから無い）と、範囲の端が、どれも入るようにする。
 */
const SHIFTED = /** @type {const} */ ([
  // 6 つめの実験のまま、見どころのとおり、逆へ
  ['squint-1', 12, 0.45, a(45), 0, 6],
  ['squint-1', 12, 0.45, a(45), 20, 7],
  ['squint-1', 12, 0.45, a(-45), -20, 11],
  // 範囲の端
  ['front-1', 12, 1.5, a(-60), 20, 3],
  ['front-1', 2, 0.25, p(-180), -20, 2],
  // ほとんど動かない、正面のまま
  ['steer-30-1', 8, 0.5, a(3), 1, 4],
  ['wide-1', 4, 1.2, a(0), 20, 2],
  // 真横を越える手前、越えて無くなる、別の向きだけが残る
  ['steer-30-1', 8, 0.5, a(60), -13, 5],
  ['steer-30-1', 8, 0.5, a(60), -14, 5],
  ['steer-30-1', 8, 0.8, a(60), -20, 7],
  // 左右に 2 つ、無かったビームができる、どちらにも無い
  ['cancel-1', 2, 0.5, p(180), 20, 2],
  ['steer-30-1', 8, 0.45, p(180), 20, 3],
  ['front-1', 4, 0.25, p(180), 5, 3],
  // 左右で「まとまる」が分かれる（2B-01）、半端な値
  ['cancel-1', 12, 1.07, p(180), -15, 11],
  ['switch-1', 9, 0.57, p(-77), -7, 4],
]);
/** 周波数はもとのまま、「周波数」の欄だけを開いた URL（版 2）。切り替えの途中も入れる */
const OPENED = /** @type {const} */ ([
  ['front-1', 8, 0.5, a(0), null],
  ['switch-1', 8, 0.5, a(30), a(0)],
  ['wide-1', 7, 0.29, a(-37), p(41)],
]);

/**
 * 端を弱めた設定（版 3）: 実験の名前、素子の数、間隔、向き、端の強さ（%）、周波数の増減（%）、途中まで出す数。
 * サイドローブ（弱まる・無くなる）、消える向きとサイドローブの有る無しの境目、出かかり、まとまるかの境目、別の向きのビーム、ビームが無いもの、周波数との組み合わせと、範囲の端が、どれも入るようにする。
 */
const TAPERED = /** @type {const} */ ([
  // 7 つめの実験を、見どころのとおり、いちばん下、いちばん上
  ['taper-1', 8, 0.5, a(0), 40, 0, 5],
  ['taper-1', 8, 0.5, a(0), 20, 0, 7],
  ['taper-1', 8, 0.5, a(30), 99, 0, 4],
  // 範囲の端
  ['front-1', 12, 1.5, a(-60), 20, 20, 3],
  ['front-1', 2, 0.25, p(-180), 20, -20, 2],
  ['cancel-1', 2, 0.5, p(180), 60, 0, 2],
  // 消える向きが 2 つ減る境目、180° でちょうど 0、サイドローブが無くなる境目、どちらも無い
  ['steer-30-1', 8, 0.5, a(30), 31, 0, 6],
  ['steer-30-1', 8, 0.5, a(30), 32, 0, 6],
  ['wide-1', 3, 0.8, a(-20), 50, 0, 2],
  ['wide-1', 4, 0.6, a(10), 27, 0, 3],
  ['wide-1', 4, 0.6, a(10), 28, 0, 3],
  ['front-1', 5, 0.5, a(0), 20, 0, 4],
  // 広がったすそが端に掛かる、別の向きのビーム、まとまるかの境目（3A-02）、ビームが無い
  ['steer-30-1', 8, 0.56, a(30), 40, 0, 5],
  ['wide-1', 4, 1.2, a(0), 40, 0, 2],
  ['wide-1', 8, 1.2, a(0), 27, 0, 3],
  ['wide-1', 8, 1.2, a(0), 28, 0, 3],
  ['steer-30-1', 4, 0.25, p(180), 70, 0, 2],
  // 周波数も変える: 動く、逆へ動く、無くなる、別の向きだけが残る、半端な値
  ['squint-1', 12, 0.45, a(45), 40, 20, 7],
  ['squint-1', 12, 0.45, a(-45), 65, -20, 11],
  ['steer-30-1', 8, 0.5, a(60), 50, -14, 5],
  ['steer-30-1', 8, 0.8, a(60), 33, -20, 7],
  ['switch-1', 9, 0.57, p(-77), 85, -7, 4],
  ['cancel-1', 11, 1.13, p(180), 99, 3, 10],
]);
/** 端を弱めたままの切り替え（版 3）: 実験の名前、素子の数、間隔、いまの向き、切り替えの前の向き、端の強さ（%） */
const SWITCHED = /** @type {const} */ ([
  ['switch-1', 8, 0.5, a(30), a(0), 40],
  ['switch-1', 12, 0.5, a(-45), a(0), 20],
  ['steer-30-1', 6, 0.72, a(-45), p(-22), 99],
  ['cancel-1', 5, 0.83, p(133), a(-60), 57],
]);
/** 7 つめの実験の初めと見どころ、端の強さは 100% のまま「強さ」の欄だけを開いた URL（版 3）。切り替えの途中と、周波数を変えたものも入れる */
const WEIGHED = /** @type {const} */ ([
  ['taper-1', { elements: 8, spacing: 0.5, steer: a(0) }, null, 21, 'mean'],
  ['taper-1', { elements: 8, spacing: 0.5, steer: a(0), edge: 40 }, null, 21, 'mean'],
  ['front-1', { elements: 8, spacing: 0.5, steer: a(0) }, null, 'beam', 'wave'],
  ['switch-1', { elements: 8, spacing: 0.5, steer: a(30) }, a(0), 'beam', 'wave'],
  ['squint-1', { elements: 12, spacing: 0.45, steer: a(45), frequency: 10 }, null, 45, 'wave'],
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
const sixth = lines.length;
for (const [experiment, elements, spacing, steer, frequency, some] of SHIFTED) {
  const setting = { elements, spacing, steer, ...(frequency === 0 ? {} : { frequency }) };
  for (const its of [{ active: elements, tick: 0 }, { active: elements, tick: 63 }, { active: 1, tick: 5 }, { active: some, tick: 16 }]) {
    const at = lines.length - sixth;
    const state = { setting, ...its, switching: null };
    // 4 つの欄は、4 つの状態と同じ周期になるので、設定ごとに 1 つずらす
    const view = { figure: FIGURES[at % 3], show: SHOWS[(at >> 1) % 2], look: LOOKS[(at + (at >> 3)) % LOOKS.length], tab: TABS[(at + (at >> 2)) % 4] };
    lines.push(`${encodeShare({ experiment, state, view, unit: at % 3 === 0 ? 'element' : 'sixteenth' })}\t${JSON.stringify(readingsOf(state, view.look))}`);
  }
}
for (const [experiment, elements, spacing, steer, from] of OPENED) {
  const state = { setting: { elements, spacing, steer }, active: elements, tick: 9, switching: from === null ? null : { from, elapsed: 300 } };
  const view = { figure: 'wave', show: 'wave', look: 'beam', tab: 'freq' };
  lines.push(`${encodeShare({ experiment, state, view, unit: 'sixteenth' })}\t${JSON.stringify(readingsOf(state, view.look))}`);
}
const third = lines.length;
/** @param {number} at */
const viewAt = (at) => ({ figure: FIGURES[at % 3], show: SHOWS[(at >> 1) % 2], look: LOOKS[(at + (at >> 3)) % LOOKS.length], tab: TABS[at % TABS.length] });
for (const [experiment, elements, spacing, steer, edge, frequency, some] of TAPERED) {
  const setting = { elements, spacing, steer, ...(frequency === 0 ? {} : { frequency }), edge };
  for (const its of [{ active: elements, tick: 0 }, { active: elements, tick: 63 }, { active: 1, tick: 5 }, { active: some, tick: 16 }]) {
    const at = lines.length - third;
    const state = { setting, ...its, switching: null };
    const view = viewAt(at);
    lines.push(`${encodeShare({ experiment, state, view, unit: at % 3 === 0 ? 'element' : 'sixteenth' })}\t${JSON.stringify(readingsOf(state, view.look))}`);
  }
}
for (const [experiment, elements, spacing, steer, from, edge] of SWITCHED) {
  const setting = { elements, spacing, steer, edge };
  const end = endOfSwitch(setting);
  for (const elapsed of [0, 1, Math.round(end * 0.37), end - 1]) {
    const at = lines.length - third;
    const state = { setting, active: elements, tick: (elapsed * 7 + elements) % 64, switching: { from, elapsed } };
    const view = viewAt(at);
    lines.push(`${encodeShare({ experiment, state, view, unit: ['period', 'sixteenth', 'element'][at % 3] })}\t${JSON.stringify(readingsOf(state, view.look))}`);
  }
}
for (const [experiment, setting, from, look, show] of WEIGHED) {
  const state = { setting, active: setting.elements, tick: from === null ? 0 : 9, switching: from === null ? null : { from, elapsed: 300 } };
  lines.push(`${encodeShare({ experiment, state, view: { figure: 'wave', show, look, tab: 'edge' }, unit: 'sixteenth' })}\t${JSON.stringify(readingsOf(state, look))}`);
}
await server.close();
writeFileSync(file, `${lines.join('\n')}\n`, { flag: 'wx' });
console.log(`${file} に、${lines.length - 1} 行を書きました（${process.arch}）`);
