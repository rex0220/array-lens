import { describe, expect, it } from 'vitest';
import { arrowsAt, atOriginal, createFieldGrid, decibelsOf, type Emission, fieldAt, nullsOf, parseState, patternOf, RANGES, ratioOf, type Reading, readingOf, type Setting, type Steer } from '../src/engine';

// 周波数を変える（PHY-10・11、DEF-05、TST-05。設計書 6.3・6.4・6.11）

const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const phase = (value: number): Steer => ({ by: 'phase', phase: value });
/** 周波数の増減（%）を付けた設定。0% なら、項目ごと書かない */
const setting = (elements: number, spacing: number, steer: Steer, frequency = 0): Setting => ({ elements, spacing, steer, ...(frequency === 0 ? {} : { frequency }) });
const emission = (...args: Parameters<typeof setting>): Emission => ({ setting: setting(...args), active: args[0] });
const read = (...args: Parameters<typeof setting>): Reading => readingOf(emission(...args));
const strengthAt = (target: Emission, degrees: number): number => arrowsAt(target, degrees).strength;
/** 周波数の範囲の全部。41 通り */
const FREQUENCIES = Array.from({ length: 41 }, (_, index) => index - 20);

/** 小数 1 桁にそろえる。-0 は 0 にする */
const rounded = (values: readonly number[]): number[] => values.map((value) => Math.round(value * 10) / 10 + 0);
const beamOf = ({ main, width }: Reading) => [rounded(main), width === null ? null : rounded([width])[0]];

describe('0% なら、v1.1.0 と同じ値（TST-05、DEF-05）', () => {
  // v1.1.0 のエンジン（タグ v1.1.0）で求めた値。全部の設定のビットまでの比べは prototypes/phase2/check-same.mjs
  it.each<[emission: Emission, phase: number, main: number[], width: number | null, side: number | null, nulls: number, strength: number, field: number, grid: [number, number]]>([
    [emission(8, 0.5, angle(0)), 0, [0], 12.802525796993505, 0.052512805139562385, 8, 0.04998479543664061, -0.16886161422769108, [0.2464306354522705, 0.3985470235347748]],
    [{ ...emission(8, 0.5, angle(30)), active: 5 }, 90, [30], 24.224723993851814, 0.024414062500000007, 4, 0.2318053659812334, -1.7029163588204477, [-0.5359735488891602, 0.8608452677726746]],
    [emission(12, 0.45, angle(45)), 114.55129855222069, [45], 13.457773898446952, 0.04946475588570046, 10, 0.00022847487633467512, 0.5094760414482808, [-0.023803073912858963, -0.15405292809009552]],
    [emission(8, 0.8, angle(-60)), 110.58468371008169, [-60], 16.560346387576672, 0.052512805139562385, 10, 0.7871188823111508, 1.2484297917817788, [-0.40608471632003784, -1.438118577003479]],
    [emission(4, 1.2, phase(77)), 77, [10.267304670211033], 11.067516189243598, 0.0740740740740741, 7, 0.07224403993764002, 0.06890989179069137, [0.1732976883649826, -0.23160038888454437]],
    [emission(2, 0.5, phase(180)), 180, [-90, 90], null, null, 1, 0.2619087211446628, 0.3833681331882016, [0.08868080377578735, -0.22701595723628998]],
    [{ ...emission(12, 1.5, angle(-17)), active: 7 }, -157.88072055027786, [-17], 5.1022332562318855, 0.018476292266505302, 18, 0.23142614451973445, 0.05333268590044127, [-0.1340441256761551, -0.7653821110725403]],
  ])('%j', (target, ...wanted) => {
    const parsed = parseState({ setting: { ...target.setting, frequency: 0 }, active: target.active, tick: 5, switching: null }); // 0% と書いても同じ
    if (!parsed.ok) throw new Error('読めるはずの状態');
    const { state } = parsed;
    expect(state.setting).toEqual(target.setting);
    const reading = readingOf(state);
    const grid = createFieldGrid(27, 20);
    grid.update(state);
    const found = [reading.phase, reading.main, reading.width, reading.side?.strength ?? null, nullsOf(state).length, strengthAt(state, 20), fieldAt(state, 3.3, 7).value, [grid.cos[100], grid.sin[100]]].flat();
    const expected = wanted.flat();
    expect(found).toHaveLength(expected.length);
    for (const [index, value] of expected.entries()) {
      if (value === null) expect(found[index]).toBeNull();
      else expect(found[index]).toBeCloseTo(value, index < found.length - 2 ? 10 : 6);
    }
    expect(readingOf(target)).toEqual(reading);
  });
});

describe('実験「周波数を変える」の結末（要件 7.3、TST-05）', () => {
  const SQUINT = (frequency: number): Emission => emission(12, 0.45, angle(45), frequency);

  it.each([
    [0, 45, 13.5],
    [10, 40, 11.2],
    [20, 36.1, 9.8],
    [-20, 62.1, 29.3],
  ])('12 素子・間隔 0.45・45° で、増減が %d なら、ビームは %d°、幅は %d°。位相差は +114.6° のまま', (frequency, beam, width) => {
    const reading = readingOf(SQUINT(frequency));
    expect([beamOf(reading), rounded([reading.phase]), rounded(reading.aligned)]).toEqual([[[beam], width], [114.6], [beam]]);
    const mirrored = read(12, 0.45, angle(-45), frequency);
    expect([beamOf(mirrored), rounded([mirrored.phase])]).toEqual([[[-beam], width], [-114.6]]);
  });

  it('45° の強さは、+10% で −2.2 dB、+20% で −10.9 dB（約 12 分の 1）', () => {
    expect(rounded([0, 10, 20].map((frequency) => decibelsOf(strengthAt(SQUINT(frequency), 45))))).toEqual([0, -2.2, -10.9]);
    expect(Math.round(1 / strengthAt(SQUINT(20), 45))).toBe(12);
  });

  it('+20% の 45° では、隣との差が、道のり −137.5° と、ずらした分 +114.6° で、−22.9° になる', () => {
    const { arrows } = arrowsAt(SQUINT(20), 45);
    const [, { path, shift } = { path: 0, shift: 0 }] = arrows;
    expect(rounded([path, shift, path + shift])).toEqual([-137.5, 114.6, -22.9]);
    arrows.forEach((arrow, n) => expect(arrow.path).toBeCloseTo(n * path, 10));
  });

  it('正面（8 素子・間隔 0.5）は、0° のまま。幅は、−20% で 16.0°、+20% で 10.7°', () => {
    expect([-20, 20].map((frequency) => beamOf(read(8, 0.5, angle(0), frequency)))).toEqual([[[0], 16], [[0], 10.7]]);
  });

  it('間隔が広すぎる（4 素子・間隔 1.2）では、+20% で、幅 9.1°、左右のビームが ±56.4° から ±44.0° へ動く', () => {
    const [before, after] = [read(4, 1.2, angle(0)), read(4, 1.2, angle(0), 20)];
    expect([rounded(before.aligned), rounded(after.aligned), beamOf(after), after.grating]).toEqual([[-56.4, 0, 56.4], [-44, 0, 44], [[0], 9.1], 'appears']);
  });

  it('8 素子・間隔 0.5・60° は、−13% で +84.5°（幅は決まらない）、−14% で、真横を越えて「無し」', () => {
    expect([-13, -14].map((frequency) => beamOf(read(8, 0.5, angle(60), frequency)))).toEqual([[[84.5], null], [[], null]]);
    const lost = read(8, 0.5, angle(60), -14);
    expect([lost.aligned, lost.gathers, lost.grating, lost.spill?.angles]).toEqual([[], null, 'spilling', [90]]);
    expect(read(8, 0.5, angle(-60), -14).spill?.angles).toEqual([-90]);
  });
});

describe('周波数で変わらないもの（PHY-10、DEF-05）', () => {
  it('位相差は、どの周波数でも、もとの周波数で決めた値のまま。ずらした分の矢印も同じ', () => {
    for (const steer of [angle(-60), angle(0), angle(30), angle(45), phase(-180), phase(77)]) {
      const original = emission(8, 0.8, steer);
      for (const frequency of FREQUENCIES) {
        const target = emission(8, 0.8, steer, frequency);
        expect(readingOf(target).phase).toBe(readingOf(original).phase);
        expect(arrowsAt(target, 20).arrows.map(({ shift }) => shift)).toEqual(arrowsAt(original, 20).arrows.map(({ shift }) => shift));
      }
    }
  });

  it('正面のビームは、41 通りのどの周波数でも、ちょうど 0°', () => {
    for (const frequency of FREQUENCIES) for (const steer of [angle(0), phase(0)]) expect(read(8, 0.5, steer, frequency).main).toEqual([0]);
  });

  it('全部がそろった向きの強さは、周波数によらない。0 dB の基準も変わらない', () => {
    for (const frequency of FREQUENCIES) {
      const target = emission(12, 0.45, angle(45), frequency);
      expect(strengthAt(target, readingOf(target).main[0] ?? Number.NaN)).toBeCloseTo(1, 12);
    }
  });

  it('1 個だけ出した波は、周波数を変えても、どの向きにも同じ強さで、近い所の強さも同じ', () => {
    const one = (frequency: number): Emission => ({ ...emission(8, 0.5, angle(30), frequency), active: 1 });
    for (const frequency of [-20, 20]) {
      expect(new Set(patternOf(one(frequency)))).toEqual(new Set([1 / 64]));
      for (const y of [0, 0.3, 19]) expect(fieldAt({ ...one(frequency), tick: 0, switching: null }, 1, y).mean).toBeCloseTo(fieldAt({ ...one(0), tick: 0, switching: null }, 1, y).mean, 12);
    }
  });
});

describe('ビームが動く向き（PHY-11、TST-05）', () => {
  it('上げると正面に近づき、下げると離れる。sin θ = sin θ0 / r のとおり。左右は、入れ替わるだけ', () => {
    for (let degrees = 1; degrees <= 60; degrees += 1) {
      const beams = FREQUENCIES.map((frequency) => {
        const [right, left] = [read(8, 0.45, angle(degrees), frequency), read(8, 0.45, angle(-degrees), frequency)];
        const sine = Math.sin((degrees * Math.PI) / 180) / (1 + frequency / 100);
        expect([right.main.length, left.main.length]).toEqual(sine <= 1 ? [1, 1] : [0, 0]);
        if (sine <= 1) expect(right.main[0]).toBeCloseTo((Math.asin(sine) * 180) / Math.PI, 10);
        expect(left.main[0]).toBe(right.main[0] === undefined ? undefined : -right.main[0]);
        return right.main[0] ?? 90;
      });
      expect(beams).toEqual([...beams].sort((a, b) => b - a));
      expect(beams[20]).toBe(degrees); // 0% では、目標の角度の数そのもの
    }
  });

  it('放射パターンのいちばん強い向きが、ビームの向き', () => {
    for (const [degrees, frequency] of [[45, 20], [45, -20], [-30, 13], [60, -13], [-7, -1]] as const) {
      const target = emission(12, 0.45, angle(degrees), frequency);
      const pattern = patternOf(target);
      expect(Math.abs(pattern.indexOf(Math.max(...pattern)) / 4 - 90 - (readingOf(target).main[0] ?? Number.NaN))).toBeLessThan(0.126);
    }
  });

  it('遠くの波の場、矢印の和、放射パターンの 3 つが合う。左右の符号も', () => {
    let worst = 0;
    for (const frequency of [-20, -7, 1, 20]) {
      for (const target of [emission(12, 0.45, angle(45), frequency), emission(8, 0.8, angle(-60), frequency), { ...emission(5, 1.2, phase(77), frequency), active: 3 }]) {
        const { elements, spacing } = target.setting;
        const root = ((target.active - elements) / 2) * spacing;
        const pattern = patternOf(target);
        for (const degrees of [-90, -56.5, -30, 0, 12.5, 36, 45, 90]) {
          const [across, along] = [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)];
          const { mean } = fieldAt({ ...target, tick: 0, switching: null }, root + 1e5 * across, 1e5 * along);
          const { strength } = arrowsAt(target, degrees);
          worst = Math.max(worst, Math.abs((mean * 2e5) / elements ** 2 - strength));
          expect(pattern[(degrees + 90) * 4]).toBe(strength);
        }
      }
    }
    expect(worst).toBeLessThan(5e-3);
  });
});

describe('もとのビームが無くなるとき、無かったビームができるとき（PHY-11、P48・P51）', () => {
  it('もとのビームが無くなり、別の向きだけが残ったら、ビームは「無し」で、別の向きに「出る」（8 素子・間隔 0.8・60°・−20%）', () => {
    const reading = read(8, 0.8, angle(60), -20);
    expect([reading.main, reading.width, reading.gathers, rounded(reading.aligned), reading.grating, reading.spill]).toEqual([[], null, null, [-28.7], 'appears', null]);
    expect(rounded(read(8, 0.8, angle(-60), -20).aligned)).toEqual([28.7]);
    expect(strengthAt(emission(8, 0.8, angle(60), -20), reading.aligned[0] ?? 0)).toBeCloseTo(1, 12);
  });

  it('正面にもっと近い向きがあっても、ビームは、もとのビームが動いた先（同じ設定の +10%）', () => {
    const reading = read(8, 0.8, angle(60), 10);
    expect([rounded(reading.main), rounded(reading.aligned), reading.grating]).toEqual([[51.9], [-20.4, 51.9], 'appears']);
    expect(beamOf(read(8, 0.8, angle(-60), 10))[0]).toEqual([-51.9]);
  });

  it('位相差で操作しているときは、正面にいちばん近いもの。周波数を変えても、別のものに入れ替わらない', () => {
    for (const degrees of [-179, -90, -1, 1, 100, 179]) {
      for (const frequency of FREQUENCIES) {
        const { main } = read(8, 1.5, phase(degrees), frequency);
        expect(main).toHaveLength(1);
        expect(main[0]).toBeCloseTo((Math.asin(degrees / 360 / (1.5 * (1 + frequency / 100))) * 180) / Math.PI, 8);
      }
    }
  });

  it('位相差 ±180° では、左右の 2 つ。どちらの符号でも同じ', () => {
    for (const frequency of [-20, 20]) {
      const [minus, plus] = [-180, 180].map((degrees) => read(8, 0.7, phase(degrees), frequency));
      const sine = 0.5 / (0.7 * (1 + frequency / 100));
      for (const reading of [minus, plus]) expect([reading?.main.length, reading?.main[1]]).toEqual([2, expect.closeTo((Math.asin(sine) * 180) / Math.PI, 8)]);
      expect(rounded(minus?.main ?? [])).toEqual(rounded(plus?.main ?? []));
    }
  });

  it('もとの周波数で無かったビームが、できる（8 素子・間隔 0.45・180°・+20% で ±67.8°）', () => {
    expect(read(8, 0.45, phase(180)).main).toEqual([]);
    const reading = read(8, 0.45, phase(180), 20);
    expect([rounded(reading.main), reading.width, reading.grating]).toEqual([[-67.8, 67.8], null, 'appears']);
  });

  it('グレーティングローブの区分と、端の強さは、出している数によらない（PHY-04、2A-01）', () => {
    const wrong: string[] = [];
    const kinds = new Set<string>();
    for (const elements of [2, 5, 8, 12]) {
      for (let hundredths = 25; hundredths <= 150; hundredths += 5) {
        for (const steer of [angle(0), angle(30), angle(-60), phase(90), phase(180)]) {
          for (const frequency of [-20, -11, 0, 7, 20]) {
            const all = emission(elements, hundredths / 100, steer, frequency);
            const whole = readingOf(all);
            kinds.add(whole.grating);
            for (const active of [1, elements - 1]) {
              const { grating, spill } = readingOf({ ...all, active });
              if (grating !== whole.grating || JSON.stringify(spill) !== JSON.stringify(whole.spill)) wrong.push(`${JSON.stringify(all)} ${active} 個`);
            }
          }
        }
      }
    }
    expect([wrong, kinds.size]).toEqual([[], 3]);
  });
});

describe('値の約束（ENG-04・05）', () => {
  it('範囲の端の組み合わせで、有限の値だけを返し、-0 を出さない', () => {
    const isFine = (value: unknown): boolean => (typeof value === 'number' ? Number.isFinite(value) && !Object.is(value, -0) : typeof value !== 'object' || value === null || Object.values(value).every(isFine));
    for (const elements of [2, 12]) {
      for (const spacing of [0.25, 0.5, 1.5]) {
        for (const steer of [angle(-60), angle(0), angle(60), phase(-180), phase(0), phase(180)]) {
          for (const frequency of [-20, -1, 1, 20]) {
            for (const active of [1, 2, elements]) {
              const target = { ...emission(elements, spacing, steer, frequency), active };
              expect([readingOf(target), nullsOf(target), arrowsAt(target, 0)].map((value) => isFine(value) || JSON.stringify([target, value]))).toEqual([true, true, true]);
              expect(patternOf(target).every((strength) => strength >= 0 && strength <= 1 + 1e-12)).toBe(true);
              for (const [x, y] of [[0, 0], [-13.5, 20], [1e6, 1e6]] as const) expect(Object.values(fieldAt({ ...target, tick: 63, switching: null }, x, y)).every(Number.isFinite)).toBe(true);
            }
          }
        }
      }
    }
  });

  it('返す値は、中まで凍結してある', () => {
    const target = emission(8, 0.8, angle(60), 10);
    const reading = readingOf(target);
    expect([reading, reading.aligned, reading.main, reading.side, reading.side?.angles, nullsOf(target), arrowsAt(target, 10).arrows].every(Object.isFrozen)).toBe(true);
  });
});

describe('もとの何倍かと、もとに戻した設定（DEF-05、設計書 6.3）', () => {
  it('ratioOf は、−20% で 0.8、書いていなければ 1、+20% で 1.2。範囲は要件の表と同じ', () => {
    expect([-20, -1, 0, 1, 20].map((frequency) => ratioOf({ frequency }))).toEqual([0.8, 0.99, 1, 1.01, 1.2]);
    expect(ratioOf({})).toBe(1);
    expect(RANGES.frequency).toEqual({ min: -20, max: 20, step: 1 });
  });

  it('atOriginal は、周波数だけを戻し、ほかは変えない。戻した設定も、中まで凍結してある（ENG-05）', () => {
    const changed = setting(12, 0.45, angle(45), 20);
    const original = atOriginal(changed);
    expect(original).toEqual(setting(12, 0.45, angle(45)));
    expect(Object.hasOwn(original, 'frequency')).toBe(false);
    expect([original, original.steer].every(Object.isFrozen)).toBe(true);
    expect(changed.frequency).toBe(20);
    expect(atOriginal(original)).toBe(original); // もとの周波数なら、同じものを返す
  });
});
