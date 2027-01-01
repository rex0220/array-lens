import { describe, expect, it } from 'vitest';
import { patternOf, readingOf, type Steer } from '../src/engine';
import { type NaiveArray, naiveReading, naiveStrength } from './naive';

const sineOf = (degrees: number): number => Math.sin((degrees * Math.PI) / 180);
const degreesOf = (sine: number): number => (Math.asin(Math.max(-1, Math.min(1, sine))) * 180) / Math.PI;

const SPACINGS = [0.25, 0.33, 0.4, 0.5, 0.55, 0.66, 0.67, 0.8, 1, 1.2, 1.5];
const STEERS: Steer[] = [
  ...[-60, -45, -30, -7, 0, 20, 30, 49, 60].map((angle): Steer => ({ by: 'angle', angle })),
  ...[-180, -100, 0, 15, 90, 133, 180].map((phase): Steer => ({ by: 'phase', phase })),
];

/** 素子の数ごとに、間隔と向きの全部の組み合わせ。出している素子は、全部と、およそ半分 */
const casesOf = (elements: number) =>
  SPACINGS.flatMap((spacing) => STEERS.flatMap((steer) => [...new Set([elements, Math.max(2, Math.ceil(elements / 2))])].map((active) => ({ elements, spacing, steer, active }))));

/** 読み出しと、別に書いた走査の、食い違い */
function problemsOf(arrays: readonly NaiveArray[]): string[] {
  const problems: string[] = [];
  for (const array of arrays) {
    const { active, ...setting } = array;
    const reading = readingOf({ setting, active });
    const naive = naiveReading(array);
    const check = (name: string, isSame: boolean): void => {
      if (!isSame) problems.push(`${name}: ${JSON.stringify(array)}`);
    };
    /** 向きの並びが同じ。±90° の近くでは、角度より sin で比べるほうが、誤差がそろう */
    const isSameList = (angles: readonly number[], sines: readonly number[]): boolean =>
      angles.length === sines.length && angles.every((angle, index) => Math.abs(sineOf(angle) - (sines[index] ?? Number.NaN)) < 1e-6);

    check('そろう向き', isSameList(reading.aligned, naive.aligned));
    check('グレーティングローブの区分', reading.grating === naive.grating);
    check('サイドローブの有無', (reading.side === null) === (naive.side === null));
    if (reading.side !== null && naive.side !== null) {
      check('サイドローブの強さ', Math.abs(reading.side.strength - naive.side.strength) < 1e-9);
      check('サイドローブの向き', isSameList(reading.side.angles, naive.side.sines));
    }

    // メインローブは、目標の角度のビームが動いた先（±90° を越えたら無し）か、正面にいちばん近い、そろう向き
    const { steer } = setting;
    const closest = Math.min(...naive.aligned.map(Math.abs));
    const moved = steer.by === 'angle' ? sineOf(steer.angle) / (1 + (array.frequency ?? 0) / 100) : 0;
    const expected = steer.by === 'angle' ? [moved].filter((sine) => Math.abs(sine) <= 1) : naive.aligned.filter((sine) => Math.abs(sine) < closest + 1e-6);
    check('メインローブ', isSameList(reading.main, expected));
    const [center] = expected;
    const ends = center === undefined || expected.length > 1 ? null : naive.widthFrom(center);
    check('幅の有無', (reading.width === null) === (ends === null));
    if (reading.width !== null && ends !== null) check('幅', Math.abs(reading.width - (degreesOf(ends[1]) - degreesOf(ends[0]))) < 1e-3);

    const strongest = Math.max(0, ...naive.spill.map(({ strength }) => strength));
    const edges = naive.spill.filter(({ strength }) => strength > strongest - 1e-9).map(({ edge }) => edge * 90);
    check('出かかっている側', (reading.spill?.angles ?? []).join() === edges.join());
    check('出かかっている強さ', Math.abs((reading.spill?.strength ?? 0) - strongest) < 1e-9);
  }
  return problems;
}

describe('放射パターンの読み出しが、別に書いた走査と合う（PHY-03・04、DEF-02、TST-02）', () => {
  it.each([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])('%d 素子', (elements) => {
    expect(problemsOf(casesOf(elements))).toEqual([]);
  });

  it('区分の境目のすぐ近くでも合う', () => {
    const near = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].flatMap((elements) =>
      Array.from({ length: 126 }, (_, index) => (25 + index) / 100).flatMap((spacing) => {
        const steers = [
          ...Array.from({ length: 121 }, (_, index) => ({ steer: { by: 'angle', angle: index - 60 } as const, sine: sineOf(index - 60) })),
          ...Array.from({ length: 361 }, (_, index) => ({ steer: { by: 'phase', phase: index - 180 } as const, sine: (index - 180) / 360 / spacing })),
        ];
        // 別のそろう向きか、そのすそ（1 / (N d)）が、±90° のすぐ近くに来るもの
        const isNear = (sine: number): boolean =>
          [-2, -1, 0, 1, 2].some((turn) => [0, 1 / (elements * spacing)].some((skirt) => Math.abs(Math.abs(sine + turn / spacing) - 1 - skirt) < 1e-3));
        return steers.filter(({ sine }) => isNear(sine)).map(({ steer }) => ({ elements, spacing, steer, active: elements }));
      }),
    );
    expect(near.length).toBe(4392);
    expect(near).toContainEqual({ elements: 2, spacing: 0.66, steer: { by: 'angle', angle: 31 }, active: 2 }); // 頂上は sin で 0.0001 だけ外
    for (const angle of [-10, 10]) {
      const array = { elements: 6, spacing: 0.71, steer: { by: 'angle', angle } as const, active: 6 }; // すその終わりは、sin で 0.00006 だけ外
      expect(near).toContainEqual(array);
      expect(naiveReading(array).grating).toBe('none');
    }
    expect(problemsOf(near)).toEqual([]);
  });

  it.each([-20, -13, -1, 1, 10, 20])('周波数を変えても合う（PHY-10・11、TST-05）。増減 %d', (frequency) => {
    const arrays = [2, 5, 8, 12].flatMap(casesOf).map((array) => ({ ...array, frequency }));
    expect(problemsOf(arrays)).toEqual([]);
  });

  it.each([20, 31, 50, 75, 99])('端を弱めても合う（PHY-12・13、TST-06）。端の強さ %d', (edge) => {
    const arrays = [2, 3, 4, 7, 8, 12].flatMap(casesOf).map((array, index) => ({ ...array, edge, ...(index % 3 === 0 ? { frequency: [-20, -7, 13, 20][index % 4] as number } : {}) }));
    expect(problemsOf(arrays)).toEqual([]);
  });

  it('出かかり始める間隔の、前と後でも合う（PHY-04・13、TST-06）', () => {
    // 頂上から初めの谷までの広さは、端を弱めるほど広い。別のビームが ±90° の外から近づき、すそが入る前と後
    const near = [3, 8, 11].flatMap((elements) =>
      [20, 40, 70].flatMap((edge) =>
        [0, 30, -45].flatMap((degrees) => {
          const steer = { by: 'angle', angle: degrees } as const;
          const kinds = Array.from({ length: 126 }, (_, index) => readingOf({ setting: { elements, spacing: (25 + index) / 100, steer, edge }, active: elements }).grating);
          return ['spilling', 'appears'].flatMap((kind) => [kinds.indexOf(kind as never) - 1, kinds.indexOf(kind as never)]).filter((index) => index >= 0).map((index) => ({ elements, spacing: (25 + index) / 100, steer, active: elements, edge }));
        }),
      ),
    );
    expect(near.length).toBeGreaterThan(80);
    expect(problemsOf(near)).toEqual([]);
  });

  it('周波数で、もとのビームが真横を越える境目の、前と後でも合う（PHY-11、TST-05）', () => {
    // 目標の角度ごとに、|sin θ0| が r を越える前と後の、2 つの周波数
    const near = [4, 8, 11].flatMap((elements) =>
      [0.45, 0.5, 0.8, 1.2].flatMap((spacing) =>
        Array.from({ length: 14 }, (_, index) => index + 47).flatMap((size) =>
          [-size, size].flatMap((angle) => {
            const last = Math.ceil(100 * sineOf(size) - 100);
            return [last, last - 1].filter((frequency) => frequency >= -20).map((frequency) => ({ elements, spacing, steer: { by: 'angle', angle } as const, active: elements, frequency }));
          }),
        ),
      ),
    );
    const counts = [0, 1].map((count) => near.filter(({ active, ...setting }) => readingOf({ setting, active }).main.length === count).length);
    expect(counts.every((count) => count > 100)).toBe(true);
    expect(problemsOf(near)).toEqual([]);
  });

  it('放射パターンの 721 点が、閉じた式と合う', () => {
    let worst = 0;
    for (const array of [2, 5, 8, 12].flatMap(casesOf).flatMap((each) => [each, { ...each, frequency: -20 }, { ...each, frequency: 7 }, { ...each, edge: 20 }, { ...each, edge: 63, frequency: 20 }])) {
      const { active, ...setting } = array;
      patternOf({ setting, active }).forEach((strength, index) => {
        worst = Math.max(worst, Math.abs(strength - naiveStrength(array, sineOf(index / 4 - 90))));
      });
    }
    expect(worst).toBeLessThan(1e-12);
  });
});
