// 波の図の点滅を数える（設計書 付録 D.4）。切り替えの始めから終わりまでの全部の画素を、1 目盛りごとに見て、動く 1 秒の窓の中の回数を調べる。
// 1 回の点滅 = 相対輝度が 0.1 以上 上がって下がる（または逆の）組。暗い側が 0.8 より下のとき（WCAG 2.3.1）。1 秒に 1 周期（64 目盛り）で動かすとして数える。
// 「波」と「平均の強さ」の両方を数える。
// 使い方: node prototypes/phase1/check-flash.mjs 何組目 組の数 [でたらめな設定の数]。決まった 16 通りは 540×400、でたらめな設定は 270×200（線の太さは同じ）
import { readFileSync } from 'node:fs'; import vm from 'node:vm';
globalThis.ImageData = class { constructor(data) { this.data = data; } };
const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8'), { engine: E, painterOf } = vm.runInThisContext(`${read('./engine.js')}\n${read('./paint.js')}\n;({ engine, painterOf: globalThis.painterOf })`);
const [part = 0, parts = 1, more = 150] = process.argv.slice(2).map(Number), angle = (a) => ({ by: 'angle', angle: a }), phase = (p) => ({ by: 'phase', phase: p });
const GAZE = [30, -20, 45, 0, -45, 15, -30]; // 「眺める」の向きの順（設計書 4.12）。切り替えは、いつも時刻の目盛り 0 で始めるので、この 7 通りしか起こらない
const FIXED = [...GAZE.map((to, i) => ['眺める', 12, 0.5, angle(GAZE.at(i - 1)), angle(to), 0]), ['1A-01', 12, 0.5, angle(0), angle(-45), 8], ['1A-01', 6, 0.72, phase(-22), angle(-45), 4], ['switch-1', 8, 0.5, angle(0), angle(30), 0], ['', 2, 1.5, phase(0), phase(180), 0], ['', 2, 0.5, phase(0), phase(180), 0], ['', 4, 1.5, angle(0), angle(50), 0], ['', 12, 1.5, angle(0), angle(60), 0], ['', 12, 1, angle(-60), angle(60), 0], ['', 11, 1.43, angle(-13), angle(33), 0]];
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), any = () => (rnd() < 0.5 ? angle(int(-60, 60)) : phase(int(-180, 180)));
const lin = Float64Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const cases = [...FIXED.map((x) => [...x, 540, 400]), ...Array.from({ length: more }, () => ['でたらめ', int(2, 12), int(25, 150) / 100, any(), any(), int(0, 63), 270, 200])];
for (const [index, [name, elements, spacing, from, to, tick, W, H]] of cases.entries()) {
  const start = { setting: { elements, spacing, steer: to }, active: elements, tick, switching: { from, elapsed: 0 } }; if (index % parts !== part || !E.parseState(start).ok) continue;
  const painter = painterOf(W, H, 540), N = W * H, views = ['wave', 'mean'].map((show) => ({ show, low: new Float32Array(N).fill(9), high: new Float32Array(N).fill(-9), way: new Int8Array(N), times: new Int16Array(N * 8).fill(-9999), at: new Uint8Array(N), most: new Uint8Array(N) })); // most = 1 秒の中の、上がり下がりの数（8 で止まる）
  for (let k = -64; k < E.endOfSwitch(start.setting) + 64; k += 1) { // 前と後の 1 秒も入れる
    const settled = k < 0 ? from : k >= E.endOfSwitch(start.setting) ? to : null, state = { ...start, tick: (tick + k + 64) % 64, setting: { ...start.setting, steer: settled ?? to }, switching: settled ? null : { from, elapsed: k } };
    for (const { show, low, high, way, times, at, most } of views) { const { data } = painter.paint(state, { show, crest: true }); for (let j = 0, o = 0; j < N; j += 1, o += 4) { const v = 0.2126 * lin[data[o]] + 0.7152 * lin[data[o + 1]] + 0.0722 * lin[data[o + 2]]; let turned = false;
      if (way[j] >= 0) { if (v > high[j]) high[j] = v; if (high[j] - v >= 0.1 && v < 0.8) { way[j] = -1; low[j] = v; turned = true; } }
      if (!turned && way[j] <= 0) { if (v < low[j]) low[j] = v; if (v - low[j] >= 0.1 && low[j] < 0.8) { way[j] = 1; high[j] = v; turned = true; } }
      if (turned) { times[j * 8 + at[j]] = k; at[j] = (at[j] + 1) & 7; let c = 0; for (let q = 0; q < 8; q += 1) if (k - times[j * 8 + q] < 64) c += 1; if (c > most[j]) most[j] = c; } } } }
  const [wave, mean] = views.map(({ most }) => `最大 ${most.reduce((a, b) => (a > b ? a : b), 0) / 2} 回、4 回以上の画素 ${most.reduce((a, b) => a + (b >= 8 ? 1 : 0), 0)}`); console.log(`波 ${wave}／平均 ${mean}　${name} ${elements} 個・${spacing}・${JSON.stringify(from)}→${JSON.stringify(to)}`);
}
