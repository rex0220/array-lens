import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fieldAt, type State, type Steer } from '../src/engine';
import { advance, switchTo } from '../src/engine/state';
import { createPainter } from '../src/ui/model/paint';
import { luminanceOf } from './flash/counter';

// 波の図の色付け（UI-02・03・05・07・18、設計書 4.6・6.5、AD-17・19）

const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const make = (elements: number, spacing: number, steer: Steer = angle(0), active = elements, tick = 0): State => ({ setting: { elements, spacing, steer }, active, tick, switching: null });

const [COLUMNS, ROWS] = [540, 400];
const painter = createPainter(COLUMNS, ROWS);
const colorAt = (index: number): number[] => [...painter.pixels.subarray(4 * index, 4 * index + 4)];
const pointOf = (index: number): [x: number, y: number] => [(((index % COLUMNS) + 0.5) / COLUMNS - 0.5) * 27, (1 - (Math.floor(index / COLUMNS) + 0.5) / ROWS) * 20];

/** 設計書 4.6 の色の並び。製品の表は読まない */
const WAVE = [[0, 0x00, 0x1a, 0x5c], [0.5, 0x3c, 0x41, 0x52], [0.75, 0xa8, 0x64, 0x1c], [1, 0xff, 0xc2, 0x7a]] as const;
const MEAN = [[0, 0x1b, 0x1c, 0x26], [0.5, 0x5b, 0x4a, 0x96], [1, 0xd9, 0xc8, 0xff]] as const;
type Stops = readonly (readonly [number, number, number, number])[];
function expected(stops: Stops, place: number): number[] {
  const at = Math.max(0, Math.min(1, place));
  const next = stops.findIndex(([edge], index) => index > 0 && edge >= at);
  const [low, high] = [stops[next - 1]!, stops[next]!];
  const share = (at - low[0]) / (high[0] - low[0]);
  return [1, 2, 3].map((part) => low[part]! + (high[part]! - low[part]!) * share);
}
/** 濃さ。1 で、いちばん濃い（設計書 4.6） */
const depthOf = (state: State, index: number, value: number): number => {
  const [x, y] = pointOf(index);
  return (value * Math.sqrt(Math.hypot(x, y) + 0.05)) / state.setting.elements;
};
/** 4 分の 1 周期ずれた値から出した、時刻についての山からの遅れ（周期）と、いまの値 */
function crestAt(state: State, index: number): { readonly value: number; readonly turns: number } {
  const [x, y] = pointOf(index);
  // 切り替えの間も、いま届いている波のまま、時刻だけをずらす
  const [now, quarter] = [fieldAt(state, x, y).value, fieldAt({ ...state, tick: (state.tick + 16) % 64 }, x, y).value];
  return { value: now, turns: Math.atan2(quarter, now) / (2 * Math.PI) };
}
/** 全部の画素を見ると時間がかかるので、横にも縦にもずれていく、間を空けた画素を見る */
const SOME = Array.from({ length: Math.floor((COLUMNS * ROWS) / 37) }, (_, index) => index * 37);

const STATES: readonly (readonly [string, State])[] = [
  ['正面', make(8, 0.5, angle(0), 8, 5)],
  ['一部だけ', make(8, 0.5, angle(30), 3, 40)],
  ['広い間隔', make(4, 1.2, angle(0), 4, 63)],
  ['位相差', make(2, 1.5, { by: 'phase', phase: 180 }, 2, 0)],
];

describe('「波」の色（UI-05、AD-17）', () => {
  it.each(STATES)('%s: 1 点ずつの計算から別に求めた色と同じ。山の頂上の近くだけ、白い線が重なる', (_, state) => {
    painter.paint(state, 'wave');
    let [worst, lines, count] = [0, 0, 0];
    for (const index of SOME) {
      const { value, turns } = crestAt(state, index);
      const color = colorAt(index);
      expect(color[3]).toBe(255);
      // 線の太さの半分は 0.8 画素（0.04 波長）で、縁はその 1.5 倍までぼかす
      if (value > 0 && Math.abs(turns) < 0.062) {
        lines += 1;
        continue;
      }
      count += 1;
      const wanted = expected(WAVE, (depthOf(state, index, value) + 1) / 2);
      worst = Math.max(worst, ...wanted.map((each, part) => Math.abs(each - color[part]!)));
    }
    expect(worst).toBeLessThan(1.6); // 8 ビットと、1,024 段に丸めた分
    expect([lines > 200, count > 4000]).toEqual([true, true]);
  });

  it('線は、時刻についての山の真上で、下の色より明るい。波の強い所ほど、白に近い', () => {
    const state = make(8, 0.5, angle(0), 8, 5);
    painter.paint(state, 'wave');
    let [strong, weak, wrong] = [0, 0, 0];
    for (const index of SOME) {
      const { value, turns } = crestAt(state, index);
      if (value <= 0 || Math.abs(turns) > 0.02) continue;
      const depth = depthOf(state, index, value);
      const [plain, seen] = [expected(WAVE, (depth + 1) / 2), colorAt(index)];
      const share = Math.min(1, depth * 1.6);
      if ([255, 250, 240].some((white, part) => Math.abs(plain[part]! + (white - plain[part]!) * share - seen[part]!) > 3)) wrong += 1;
      if (depth > 0.625) strong += 1;
      else weak += 1;
    }
    expect([wrong, strong > 10, weak > 50]).toEqual([0, true, true]);
  });

  it('線の太さは、周波数を変えても、画面では同じ（UI-18）', () => {
    for (const frequency of [-20, 0, 20]) {
      const state: State = { ...make(8, 0.5, angle(0), 8, 5), setting: { elements: 8, spacing: 0.5, steer: angle(0), ...(frequency === 0 ? {} : { frequency }) } };
      painter.paint(state, 'wave');
      let [worst, count] = [0, 0];
      const seen = new Set<number>();
      for (const index of SOME) {
        const { value, turns } = crestAt(state, index);
        const depth = depthOf(state, index, value);
        // いまの 1 波長は、もとの 1/r 倍で、もとの 1 波長は 20 画素
        const pixels = (Math.abs(turns) * 20) / (1 + frequency / 100);
        if (depth < 0.625 || pixels > 2) continue; // 波の強い所だけ
        const [plain, blue] = [expected(WAVE, (depth + 1) / 2)[2]!, colorAt(index)[2]!];
        const share = (blue - plain) / (240 - plain);
        worst = Math.max(worst, Math.abs(share - Math.max(0, Math.min(1, 1.5 - pixels / 0.8)))); // 半分の 0.8 画素の、0.5 倍までが真っ白で、1.5 倍で消える
        seen.add(Math.round(share * 4));
        count += 1;
      }
      expect([worst < 0.1, count > 50, seen.size], `${frequency}%: ${worst} ${count}`).toEqual([true, true, 5]);
    }
  });

  it('明るさは、値の順に、谷 < 0 < 山と増える。谷と 0 の差は、点滅に数えない 0.1 より小さい（P23）', () => {
    // 1 個だけの素子のまわりには、いろいろな値がある。色の表の全部の段を、値の小さい順に並べて比べる
    painter.paint(make(2, 1.5, { by: 'phase', phase: 180 }), 'wave');
    const seen = new Map<number, number>();
    for (let index = 0; index < COLUMNS * ROWS; index += 1) {
      const [x, y] = pointOf(index);
      if (y > 4 || Math.abs(x) > 4) continue;
      const { value, turns } = crestAt(make(2, 1.5, { by: 'phase', phase: 180 }), index);
      if (value > 0 && Math.abs(turns) < 0.062) continue; // 線の下
      seen.set(depthOf(make(2, 1.5, { by: 'phase', phase: 180 }), index, value), luminanceOf(colorAt(index)));
    }
    const inOrder = [...seen].sort(([a], [b]) => a - b);
    const backward = Math.max(...inOrder.slice(1).map(([, light], index) => inOrder[index]![1] - light));
    expect(backward).toBeLessThan(0.004); // 8 ビットに丸めた分
    const [trough, crest] = [inOrder[0]!, inOrder.at(-1)!];
    const zero = luminanceOf(expected(WAVE, 0.5));
    expect([trough[0] < -1, crest[0] > 0.9]).toEqual([true, true]);
    expect([trough[1] < zero, zero - trough[1] < 0.1, crest[1] - zero > 0.4]).toEqual([true, true, true]);
  });

  it('1 を越えた所は、いちばん濃い色で止まる。画面の色の名前とも同じ', () => {
    const state = make(2, 1.5, { by: 'phase', phase: 180 }, 2, 0);
    painter.paint(state, 'wave');
    const over = Array.from({ length: COLUMNS * 12 }, (_, index) => COLUMNS * (ROWS - 12) + index).filter((index) => {
      const { value } = crestAt(state, index);
      return depthOf(state, index, value) < -1.02;
    });
    expect(over.length).toBeGreaterThan(5);
    for (const index of over) expect(colorAt(index)).toEqual([0x00, 0x1a, 0x5c, 255]);
    const theme = readFileSync(new URL('../src/ui/theme.css', import.meta.url), 'utf8');
    expect(['crest', 'trough'].map((name) => theme.match(new RegExp(`--color-${name}: (#\\w+)`))?.[1])).toEqual(['#ffc27a', '#001a5c']);
  });

  it('素子を足しても、濃さの基準は変わらない。奥のそろう向きは、足すほど明るくなる', () => {
    const light = [1, 2, 4, 8].map((active) => {
      const state = make(8, 0.5, angle(0), active);
      painter.paint(state, 'mean');
      return luminanceOf(colorAt(COLUMNS / 2 + 20 * COLUMNS));
    });
    expect(light).toEqual([...light].sort((a, b) => a - b));
    expect(light[3]! - light[0]!).toBeGreaterThan(0.4);
  });
});

describe('「平均の強さ」の色（UI-07）', () => {
  it.each(STATES)('%s: 振れ幅に比例した濃さで、時刻によらない', (_, state) => {
    painter.paint(state, 'mean');
    let worst = 0;
    for (const index of SOME) {
      const [x, y] = pointOf(index);
      const wanted = expected(MEAN, depthOf(state, index, Math.sqrt(2 * fieldAt(state, x, y).mean)));
      worst = Math.max(worst, ...wanted.map((each, part) => Math.abs(each - colorAt(index)[part]!)));
    }
    expect(worst).toBeLessThan(1.6);
    const before = painter.pixels.slice();
    painter.paint({ ...state, tick: (state.tick + 20) % 64 }, 'mean');
    expect(painter.pixels).toEqual(before);
  });
});

describe('切り替えの途中（PHY-08、AD-19）', () => {
  const start = switchTo(make(8, 0.5), angle(30));

  it.each([4, 100, 512, 1000])('経過 %i: 混ざる所には線が無く、その外は、落ち着いた波とまったく同じ', (ticks) => {
    const state = advance(start, ticks);
    const [old, now] = [make(8, 0.5, angle(0), 8, state.tick), make(8, 0.5, angle(30), 8, state.tick)].map((each) => {
      painter.paint(each, 'wave');
      return painter.pixels.slice();
    });
    painter.paint(state, 'wave');
    let [mixed, whites, wrong] = [0, 0, 0];
    for (let index = 0; index < COLUMNS * ROWS; index += 1) {
      const [x, y] = pointOf(index);
      const arrived = Array.from({ length: 8 }, (_, n) => Math.floor(Math.hypot(x - (n - 3.5) * 0.5, y) * 64 + 1e-9) < ticks).filter(Boolean).length;
      if (arrived === 0 || arrived === 8) {
        const steady = arrived === 0 ? old! : now!;
        if ([0, 1, 2].some((part) => painter.pixels[4 * index + part] !== steady[4 * index + part])) wrong += 1;
        continue;
      }
      mixed += 1;
      // 線の白が混ざると、青が、いちばん濃い山の青（0x7a）と、谷の青（0x5c）を越える
      if (painter.pixels[4 * index + 2]! > 0x7a) whites += 1;
    }
    expect([wrong, whites, mixed > 0]).toEqual([0, 0, true]);
  });

  it('同じ状態なら、前に何を描いていても、同じ絵になる（GEN-02）', () => {
    const fresh = createPainter(COLUMNS, ROWS);
    const state = advance(start, 700);
    fresh.paint(state, 'wave');
    for (const [, each] of STATES) painter.paint(each, 'mean');
    painter.paint(state, 'wave');
    expect(painter.pixels).toEqual(fresh.pixels);
  });
});
