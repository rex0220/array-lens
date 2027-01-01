// 切り替えの間の点滅を、製品の色付け（src/ui/model/paint.ts）と、テストと同じ数え方（tests/flash/counter.ts）で数える（UI-05、設計書 4.16、付録 B.12）。
// 組み合わせは、見本で数えた check-flash.mjs（付録 D.4）と同じ 166 通り。どれも、製品と同じ 540×400 で、全部の画素を 1 目盛りごとに見る。
// 使い方: node --import ./prototypes/phase1/hooks.mjs prototypes/phase1/count-flashes.mjs 何組目 組の数 [でたらめな設定の数] [端の強さ %]。「眺める」は、いつも 100% で数える（P68）
const { endOfSwitch, parseState } = await import('../../src/engine/index.ts');
const { createPainter } = await import('../../src/ui/model/paint.ts');
const { DIRECTIONS } = await import('../../src/ui/model/gaze.ts');
const { createFlashCounter } = await import('../../tests/flash/counter.ts');
const [part = 0, parts = 1, more = 150, edge = 100] = process.argv.slice(2).map(Number), angle = (a) => ({ by: 'angle', angle: a }), phase = (p) => ({ by: 'phase', phase: p });
const FIXED = [...DIRECTIONS.map((to, i) => ['眺める', 12, 0.5, angle(DIRECTIONS.at(i - 1)), angle(to), 0]), ['1A-01', 12, 0.5, angle(0), angle(-45), 8], ['1A-01', 6, 0.72, phase(-22), angle(-45), 4], ['switch-1', 8, 0.5, angle(0), angle(30), 0], ['', 2, 1.5, phase(0), phase(180), 0], ['', 2, 0.5, phase(0), phase(180), 0], ['', 4, 1.5, angle(0), angle(50), 0], ['', 12, 1.5, angle(0), angle(60), 0], ['', 12, 1, angle(-60), angle(60), 0], ['', 11, 1.43, angle(-13), angle(33), 0]];
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), any = () => (rnd() < 0.5 ? angle(int(-60, 60)) : phase(int(-180, 180)));
const cases = [...FIXED, ...Array.from({ length: more }, () => ['でたらめ', int(2, 12), int(25, 150) / 100, any(), any(), int(0, 63)])];
const painter = createPainter(540, 400);
for (const [index, [name, elements, spacing, from, to, tick]] of cases.entries()) {
  const own = name === '眺める' ? 100 : edge;
  const setting = { elements, spacing, ...(own === 100 ? {} : { edge: own }), steer: to }, end = endOfSwitch(setting);
  if (index % parts !== part) continue;
  if (!parseState({ setting, active: elements, tick, switching: { from, elapsed: 0 } }).ok) { console.log(`使えない組み合わせ ${index}`); continue; }
  const [wave, mean] = [createFlashCounter(540 * 400), createFlashCounter(540 * 400)];
  for (let k = -64; k < end + 64; k += 1) { // 前と後の 1 秒も入れる
    const state = { setting: k < 0 ? { ...setting, steer: from } : setting, active: elements, tick: (tick + k + 64) % 64, switching: k >= 0 && k < end ? { from, elapsed: k } : null };
    painter.paint(state, 'wave'); wave.see(painter.pixels); painter.paint(state, 'mean'); mean.see(painter.pixels);
  }
  const [a, b] = [wave.result(), mean.result()];
  console.log(`波 ${a.most} 回・4 回以上 ${a.over}／平均 ${b.most} 回・4 回以上 ${b.over}　${name} ${elements} 個・${spacing}・${JSON.stringify(from)}→${JSON.stringify(to)}${own === 100 ? '' : `・端 ${own}%`}`);
}
