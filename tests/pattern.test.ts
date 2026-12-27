import { describe, expect, it } from 'vitest';
import { arrowsAt, decibelsOf, type Emission, emissionsOf, parseState, patternOf, type Reading, readingOf, type Steer } from '../src/engine';
import { setting, state } from './helpers';

const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const phase = (value: number): Steer => ({ by: 'phase', phase: value });
const emission = (elements: number, spacing: number, steer: Steer, active = elements): Emission => ({ setting: { elements, spacing, steer }, active });
const read = (...args: Parameters<typeof emission>): Reading => readingOf(emission(...args));
const strengthAt = (target: Emission, degrees: number): number => arrowsAt(target, degrees).strength;

/** 小数 1 桁にそろえる。-0 は 0 にする */
const rounded = (values: readonly number[]): number[] => values.map((value) => Math.round(value * 10) / 10 + 0);
const summary = ({ phase: shift, aligned, main, width, side, grating }: Reading) => ({
  phase: rounded([shift])[0],
  aligned: rounded(aligned),
  main: rounded(main),
  width: width === null ? null : rounded([width])[0],
  side: side === null ? null : [rounded(side.angles), rounded([decibelsOf(side.strength)])[0]],
  grating,
});

const FRONT = emission(8, 0.5, angle(0));
const STEERED = emission(8, 0.5, angle(30));
const WIDE = emission(4, 1.2, angle(0));
const CANCEL = emission(2, 0.5, phase(180));

describe('実験の結末（7.1、TST-02）', () => {
  it('正面: 向き 0°、幅 12.8°、最大のサイドローブは ±21.1° に −12.8 dB', () => {
    expect(summary(readingOf(FRONT))).toEqual({ phase: 0, aligned: [0], main: [0], width: 12.8, side: [[-21.1, 21.1], -12.8], grating: 'none' });
  });

  it('30° に曲げる: 位相差はちょうど +90°、向きはちょうど +30°、幅 14.8°', () => {
    const reading = readingOf(STEERED);
    expect([reading.phase, reading.main, reading.aligned]).toEqual([90, [30], [30]]);
    expect(summary(reading)).toEqual({ phase: 90, aligned: [30], main: [30], width: 14.8, side: [[8.1, 59.3], -12.8], grating: 'none' });
    expect(strengthAt(STEERED, 30)).toBe(1);
    expect(strengthAt(STEERED, -30)).toBeLessThan(0.01); // 反対側には出ない
  });

  it('間隔が広すぎる: ±56.4° にも、正面と同じ強さで出る。幅 10.9°', () => {
    expect(summary(readingOf(WIDE))).toEqual({
      phase: 0,
      aligned: [-56.4, 0, 56.4],
      main: [0],
      width: 10.9,
      side: [[-31.9, -17.8, 17.8, 31.9], -11.3],
      grating: 'appears',
    });
    for (const degrees of readingOf(WIDE).aligned) expect(strengthAt(WIDE, degrees)).toBeCloseTo(1, 12);
  });

  it('正面を消す: 正面は 0、±90° で最大。幅は決まらず、サイドローブは無い', () => {
    expect(decibelsOf(strengthAt(CANCEL, 0))).toBe(-100);
    expect([strengthAt(CANCEL, -90), strengthAt(CANCEL, 90)]).toEqual([1, 1]);
    expect(summary(readingOf(CANCEL))).toEqual({ phase: 180, aligned: [-90, 90], main: [-90, 90], width: null, side: null, grating: 'appears' });
  });
});

describe('向きの符号（PHY-02、TST-02）', () => {
  it('+30° と −30° で、左右が入れ替わる', () => {
    const [right, left] = [readingOf(STEERED), read(8, 0.5, angle(-30))];
    expect([left.phase, left.main]).toEqual([-90, [-30]]);
    expect(left.width).toBeCloseTo(right.width ?? Number.NaN, 12);
    const mirrored = patternOf(emission(8, 0.5, angle(-30))).reverse();
    patternOf(STEERED).forEach((strength, index) => expect(strength).toBeCloseTo(mirrored[index] ?? Number.NaN, 12));
  });

  it('放射パターンのいちばん強い所は、どの目標の角度でも、その角度（間隔 0.5）', () => {
    for (let degrees = -60; degrees <= 60; degrees += 1) {
      const pattern = patternOf(emission(8, 0.5, angle(degrees)));
      expect(pattern.indexOf(Math.max(...pattern)) / 4 - 90).toBe(degrees);
    }
  });

  it('メインローブと、そろう向きには、目標の角度をそのままの数で示す', () => {
    for (let degrees = -60; degrees <= 60; degrees += 1) {
      const { main, aligned } = read(8, 0.9, angle(degrees));
      expect(main).toEqual([degrees]);
      expect(aligned).toContain(degrees);
    }
  });

  it('位相差で操作しても、同じ向きになる', () => {
    const reading = read(8, 0.5, phase(90));
    expect(reading.main).toEqual([30]);
    expect(summary(reading)).toEqual(summary(readingOf(STEERED)));
  });
});

describe('放射パターン（PHY-03）', () => {
  it('−90〜90° を 0.25° ごとに、721 点。0 番が −90°', () => {
    const pattern = patternOf(STEERED);
    expect(pattern).toHaveLength(721);
    for (const [index, degrees] of [[0, -90], [360, 0], [480, 30], [483, 30.75], [720, 90]] as const) expect(pattern[index]).toBe(strengthAt(STEERED, degrees));
  });

  it('いつも新しい配列を返す。書き換えても、次の読み出しは変わらない（ENG-05）', () => {
    const first = patternOf(FRONT);
    const copy = first.slice();
    first.fill(7);
    expect(patternOf(FRONT)).toEqual(copy);
  });

  it('0 dB は、出している数でなく、素子の数の全部がそろったとき', () => {
    expect(strengthAt(emission(8, 0.5, angle(30), 4), 30)).toBe(0.25);
  });
});

describe('素子を 1 つずつ足す（DEF-04、STP-01、7.1、TST-02）', () => {
  it('30° の強さと幅が、表のとおりに育つ', () => {
    const rows = [1, 2, 3, 4, 5, 6, 7, 8].map((active) => {
      const target = emission(8, 0.5, angle(30), active);
      const { width } = readingOf(target);
      return [...rounded([decibelsOf(strengthAt(target, 30))]), width === null ? null : rounded([width])[0]];
    });
    expect(rows).toEqual([
      [-18.1, null],
      [-12, 90],
      [-8.5, 43.2],
      [-6, 30.9],
      [-4.1, 24.2],
      [-2.5, 20],
      [-1.2, 17],
      [0, 14.8],
    ]);
  });

  it('1 個では、どの向きにも同じ強さで、メインローブは無い', () => {
    const one = emission(8, 0.5, angle(30), 1);
    expect(new Set(patternOf(one))).toEqual(new Set([1 / 64]));
    const { main, width, side, aligned } = readingOf(one);
    expect([main, width, side, aligned]).toEqual([[], null, null, [30]]);
  });

  it('グレーティングローブの区分と端の強さは、出している数によらない（PHY-04）', () => {
    const [all, few] = [read(8, 0.66, angle(30)), read(8, 0.66, angle(30), 2)];
    expect([few.grating, few.spill]).toEqual([all.grating, all.spill]);
    expect(all.spill).not.toBeNull();
  });
});

describe('グレーティングローブ（PHY-04、TST-02）', () => {
  it.each([
    [0.58, 'none', -28.1],
    [0.6, 'spilling', -12.5],
    [0.66, 'spilling', -0.1],
    [0.67, 'appears', 0],
  ])('8 素子・30°・間隔 %d は %s。−90° は %d dB', (spacing, expected, edge) => {
    const { grating, spill } = read(8, spacing, angle(30));
    const strength = strengthAt(emission(8, spacing, angle(30)), -90);
    expect([grating, ...rounded([decibelsOf(strength)])]).toEqual([expected, edge]);
    expect(spill).toEqual(expected === 'spilling' ? { angles: [-90], strength } : null);
    expect(strengthAt(emission(8, spacing, angle(30)), 30)).toBeCloseTo(1, 12); // 目標の向きは、どの間隔でもそろう
  });

  it('間隔 0.67 では、−83.0° にも同じ強さで出る', () => {
    const { aligned, main } = read(8, 0.67, angle(30));
    expect([rounded(aligned), main]).toEqual([[-83, 30], [30]]);
    expect(strengthAt(emission(8, 0.67, angle(30)), aligned[0] ?? 0)).toBeCloseTo(1, 12);
  });

  it('示すのは、出かかっている側の端。メインローブ自身のすそが、反対の端でもっと強くても', () => {
    const target = emission(8, 0.48, angle(60));
    expect(rounded([strengthAt(target, -90), strengthAt(target, 90)].map(decibelsOf))).toEqual([-14.3, -4.1]);
    expect(readingOf(target).spill).toEqual({ angles: [-90], strength: strengthAt(target, -90) });
    expect(read(8, 0.48, angle(-60)).spill?.angles).toEqual([90]);
  });

  it('両側に出かかっていれば、強いほう。同じ強さなら両方', () => {
    expect(read(4, 0.9, angle(0)).spill?.angles).toEqual([-90, 90]);
    const target = emission(2, 0.7, angle(10));
    expect(strengthAt(target, -90)).toBeGreaterThan(strengthAt(target, 90));
    expect(readingOf(target).spill).toEqual({ angles: [-90], strength: strengthAt(target, -90) });
  });

  it('ちょうど ±90° にそろう向きがあれば「出る」（間隔 1・0°）', () => {
    const reading = read(8, 1, angle(0));
    expect([reading.grating, reading.aligned, reading.spill]).toEqual(['appears', [-90, 0, 90], null]);
  });

  it('ちょうど ±90° で 0 になるなら、「出かかっている」にしない（2 素子・間隔 0.5・0°）', () => {
    const reading = read(2, 0.5, angle(0));
    expect([reading.grating, reading.spill]).toEqual(['none', null]);
  });

  it('標準の間隔でも、48° までは「無し」、49° から「出かかっている」', () => {
    expect([48, 49, 60, -49].map((degrees) => read(8, 0.5, angle(degrees)).grating)).toEqual(['none', 'spilling', 'spilling', 'spilling']);
    const { spill } = read(8, 0.5, angle(60));
    expect([spill?.angles, ...rounded([decibelsOf(spill?.strength ?? 0)])]).toEqual([[-90], -4.5]);
  });

  it('要件の式と、同じ区分になる（目標の角度で操作しているとき）', () => {
    const wrong: string[] = [];
    for (let elements = 2; elements <= 12; elements += 1) {
      for (let hundredths = 25; hundredths <= 150; hundredths += 1) {
        for (let degrees = -60; degrees <= 60; degrees += 3) {
          const spacing = hundredths / 100;
          const reach = 1 + Math.abs(Math.sin((degrees * Math.PI) / 180));
          const expected = spacing * reach > 1 - 1e-9 ? 'appears' : spacing * reach > 1 - 1 / elements + 1e-9 ? 'spilling' : 'none';
          if (read(elements, spacing, angle(degrees)).grating !== expected) wrong.push(`${elements} ${spacing} ${degrees}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe('決まらない値（PHY-03、DEF-02、TST-02）', () => {
  it('8 素子・間隔 0.25・位相差 180° では、そろう向きが無い', () => {
    const reading = read(8, 0.25, phase(180));
    expect(summary(reading)).toEqual({ phase: 180, aligned: [], main: [], width: null, side: [[-49.8, 49.8], -16.4], grating: 'none' });
  });

  it('−3 dB が、ちょうど ±90° になるときは、幅を出す', () => {
    expect(read(2, 0.25, angle(0)).width).toBeCloseTo(180, 5);
    expect(read(8, 0.5, angle(30), 2).width).toBeCloseTo(90, 5);
  });

  it('片側が ±90° までに下がらなければ、幅は決まらない', () => {
    expect(read(4, 0.25, angle(60)).width).toBeNull();
    expect(read(4, 0.25, angle(-60)).width).toBeNull();
  });

  it('位相差の操作で、そろう向きが 2 つ以上あれば、正面にいちばん近いものを選ぶ', () => {
    const near = read(8, 1.5, phase(100)); // sin で 0.185 と、その ±2/3 ごと
    expect([rounded(near.main), near.aligned.length]).toEqual([[10.7], 3]);
    const tie = read(8, 1.5, phase(180)); // ±1/3 と ±1
    expect([rounded(tie.main), rounded(tie.aligned), tie.width]).toEqual([[-19.5, 19.5], [-90, -19.5, 19.5, 90], null]);
  });

  it('−180° と 180° は、同じ読み出しになる', () => {
    const [minus, plus] = [read(8, 0.7, phase(-180)), read(8, 0.7, phase(180))];
    expect({ ...summary(minus), phase: 0 }).toEqual({ ...summary(plus), phase: 0 });
  });
});

describe('矢印の足し算（PHY-09、GEN-01、TST-02）', () => {
  it('そろう向きでは、道のりの分と、ずらした分が、ちょうど打ち消し合い、まっすぐ並ぶ', () => {
    const { arrows, strength } = arrowsAt(STEERED, 30);
    expect(arrows).toEqual(Array.from({ length: 8 }, (_, n) => ({ path: n === 0 ? 0 : -90 * n, shift: 90 * n, x: n + 1, y: 0 })));
    expect(strength).toBe(1);
  });

  it('強さが 0 の向きでは、輪になって閉じる', () => {
    const { arrows, strength } = arrowsAt(STEERED, 0);
    expect(arrows.map(({ path, shift }) => [path, shift])).toEqual(Array.from({ length: 8 }, (_, n) => [0, 90 * n]));
    const last = arrows.at(-1);
    expect([last?.x, last?.y].map((value) => Math.abs(value ?? 1) < 1e-12)).toEqual([true, true]);
    expect(strength).toBeLessThan(1e-24);
    expect(rounded(arrows.slice(0, 4).flatMap(({ x, y }) => [x, y]))).toEqual([1, 0, 1, 1, 0, 1, 0, 0]); // 4 個で 1 周する
  });

  it('矢印の長さは、どれも 1', () => {
    const { arrows } = arrowsAt(emission(12, 1.37, angle(-23)), 41.3);
    let [x, y] = [0, 0];
    for (const arrow of arrows) {
      expect(Math.hypot(arrow.x - x, arrow.y - y)).toBeCloseTo(1, 12);
      [x, y] = [arrow.x, arrow.y];
    }
    expect(arrows).toHaveLength(12);
  });

  it('正の向きでは、番号の大きい素子ほど近く、道のりの分は負になる', () => {
    const { arrows } = arrowsAt(FRONT, 30);
    expect(arrows.map(({ path }) => path + 0)).toEqual([0, -90, -180, -270, -360, -450, -540, -630]);
    expect(arrowsAt(FRONT, -30).arrows[1]?.path).toBe(90);
  });

  it('-0 を出さない', () => {
    const values = [arrowsAt(emission(4, 0.5, angle(-30)), -90), arrowsAt(emission(4, 0.5, angle(-30)), 0)].flatMap(({ arrows }) => arrows.flatMap(({ path, shift }) => [path, shift]));
    expect(values.some((value) => Object.is(value, -0))).toBe(false);
  });

  it('範囲の外の向きは、呼ぶ側の誤りなので例外にする', () => {
    for (const degrees of [90.1, -91, Number.NaN, Number.POSITIVE_INFINITY]) expect(() => arrowsAt(FRONT, degrees)).toThrow(RangeError);
  });
});

describe('切り替えの前と後（PHY-08、設計書 3.4）', () => {
  const parsed = (input: unknown) => {
    const result = parseState(input);
    if (!result.ok) throw new Error('読めるはずの状態');
    return result.state;
  };

  it('切り替えの間は、前と後の 2 つに分ける', () => {
    const { before, now } = emissionsOf(parsed(state({ setting: setting({ steer: angle(30) }), switching: { from: angle(0), elapsed: 9 } })));
    expect([before, now]).toEqual([FRONT, STEERED]);
  });

  it('落ち着いているときは、前は無い', () => {
    expect(emissionsOf(parsed(state({ active: 3 })))).toEqual({ before: null, now: { ...FRONT, active: 3 } });
  });
});

describe('値の約束（ENG-04・05）', () => {
  it('範囲の端の組み合わせで、有限の値だけを返す', () => {
    const isFine = (value: unknown): boolean => (typeof value === 'number' ? Number.isFinite(value) : typeof value !== 'object' || value === null || Object.values(value).every(isFine));
    for (const elements of [2, 12]) {
      for (const spacing of [0.25, 1.5]) {
        for (const steer of [angle(-60), angle(0), angle(60), phase(-180), phase(0), phase(180)]) {
          for (const active of [1, 2, elements]) {
            const target = emission(elements, spacing, steer, active);
            expect(isFine(readingOf(target))).toBe(true);
            expect(patternOf(target).every((strength) => strength >= 0 && strength <= 1 + 1e-12)).toBe(true);
          }
        }
      }
    }
  });

  it('返す値は、中まで凍結してある', () => {
    const reading = readingOf(FRONT);
    const sum = arrowsAt(FRONT, 10);
    expect([reading, reading.aligned, reading.main, reading.side, reading.side?.angles, read(8, 0.66, angle(30)).spill, sum, sum.arrows, sum.arrows[0]].every(Object.isFrozen)).toBe(true);
  });
});
