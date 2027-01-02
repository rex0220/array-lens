import { describe, expect, it } from 'vitest';
import { arrowsAt, atFar, createFieldGrid, decibelsOf, depthOf, type Emission, fieldAt, leadsOf, nullsOf, parseState, patternOf, RANGES, type Reading, readingOf, type Setting, shiftsOf, sidesOf, type State, type Steer, topOf } from '../src/engine';
import { type Around, aroundOf } from '../src/engine/around';
import { type NaiveArc, naiveArc, naiveArcStrength, type NaiveArray, naiveDepth, naiveField, naiveFocusTurn, naiveSpotStrength, naiveTop, naiveWeight } from './naive';

// 近くの 1 点に集める（DEF-07、PHY-14・15、TST-08。設計書 9.3・9.4・9.11）

const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const phase = (value: number): Steer => ({ by: 'phase', phase: value });
interface Extra {
  readonly focus?: number;
  readonly edge?: number;
  readonly active?: number;
}
/** 目標の角度で向けた設定。集める距離を書かなければ、「遠く」 */
const emission = (elements: number, spacing: number, degrees: number, { focus, edge = 100, active = elements }: Extra = {}): Emission => ({
  setting: { elements, spacing, steer: angle(degrees), ...(edge === 100 ? {} : { edge }), ...(focus === undefined ? {} : { focus }) },
  active,
});
const arrayOf = ({ setting, active }: Emission): NaiveArray => ({ ...setting, active });
const focusOf = ({ setting }: Emission): number => setting.focus ?? Number.NaN;
const aroundFor = (target: Emission): Around => aroundOf(target.setting, target.active, focusOf(target));
const at = (target: Emission, degrees: number): number => arrowsAt(target, degrees).strength;
const settled = (target: Emission, tick = 0): State => ({ ...target, tick, switching: null });

/** 小数 digits 桁にそろえる。-0 は 0 にする */
const rounded = (value: number, digits = 1): number => Math.round(value * 10 ** digits) / 10 ** digits + 0;
const level = (strength: number): number => rounded(decibelsOf(strength));
const reversed = <T>(list: readonly T[]): T[] => [...list].reverse();

describe('「遠く」なら、v1.4.0 と同じ値（TST-08、DEF-07）', () => {
  // v1.4.0 のエンジン（タグ v1.4.0）で求めた値。全部の設定のビットまでの比べは prototypes/phase5/check-same.mjs
  it.each<[target: Emission, phase: number, main: number[], width: number | null, side: number | null, nulls: number, strength: number, field: number, grid: [number, number]]>([
    [emission(12, 0.6, 0), 0, [0], 7.075427865620913, 0.04946475588570046, 14, 0.018963981804477496, 0.7961790894205929, [0.3600356876850128, -0.38440024852752686]],
    [emission(8, 0.5, 30, { edge: 40 }), 90, [30], 17.705414549567113, 0.0031122305325901167, 7, 0.16090224330748773, -1.4030344429443273, [-0.7046550512313843, 0.27845051884651184]],
    [{ setting: { elements: 12, spacing: 0.45, steer: angle(45), frequency: 20, edge: 70 }, active: 12 }, 114.55129855222069, [36.10420471349619], 10.38992540585014, 0.014299238718381473, 12, 0.012172618054137921, 1.1924500834591092, [-0.42747390270233154, -0.027984771877527237]],
    [{ setting: { elements: 4, spacing: 1.2, steer: phase(-77), edge: 33 }, active: 3 }, -77, [-10.267304670211033], 17.416726851022197, 0.006806250000000002, 0, 0.007825722233620064, 0.1528672014436076, [-0.002699042670428753, -0.07325652986764908]],
    [{ setting: { elements: 2, spacing: 0.5, steer: phase(180) }, active: 2 }, 180, [-90, 90], null, null, 1, 0.2619087211446628, 0.3833681331882016, [0.08868080377578735, -0.22701595723628998]],
    [{ setting: { elements: 8, spacing: 1, steer: angle(-30), frequency: -13, edge: 55 }, active: 5 }, 180, [-35.079510940524486], 15.261681310845294, 0.013323045728948742, 0, 0.005070571630800288, -0.9068788105114074, [0.18605774641036987, -0.287825345993042]],
  ])('%j', (target, ...wanted) => {
    const parsed = parseState(settled(target, 5));
    if (!parsed.ok) throw new Error('読めるはずの状態');
    const { state } = parsed;
    const reading = readingOf(state);
    const grid = createFieldGrid(27, 20);
    grid.update(settled(emission(target.setting.elements, target.setting.spacing, 20, { focus: 4 }))); // 集めたものを、はさむ
    grid.update(state);
    const found = [reading.phase, reading.main, reading.width, reading.side?.strength ?? null, nullsOf(state).length, at(state, 20), fieldAt(state, 3.3, 7).value, [grid.cos[100], grid.sin[100]]].flat();
    const expected = wanted.flat();
    expect(found).toHaveLength(expected.length);
    for (const [index, value] of expected.entries()) {
      if (value === null) expect(found[index]).toBeNull();
      else expect(found[index]).toBeCloseTo(value, index < found.length - 2 ? 10 : 6);
    }
  });

  it('atFar は、集める距離だけを外す。集めていなければ、渡したものをそのまま返す。どちらも凍結したもの', () => {
    const { setting } = emission(8, 0.7, 12, { focus: 9, edge: 55 });
    const far = atFar(setting);
    expect(far).toEqual(emission(8, 0.7, 12, { edge: 55 }).setting);
    expect([Object.hasOwn(far, 'focus'), Object.isFrozen(far), atFar(far) === far]).toEqual([false, true, true]);
    expect([depthOf(far, 8), sidesOf(far, 8), sidesOf({ ...far, steer: phase(30) }, 8)]).toEqual([null, null, null]);
    expect(Object.isFrozen(sidesOf(setting, 8))).toBe(true);
    expect(leadsOf(far)).toEqual(Array.from({ length: 8 }, () => 0));
  });
});

describe('実験「近くの 1 点に集める」の結末（要件 7.5、TST-08）', () => {
  it.each<[name: string, target: Emission, before: number, now: number, width: number, across: number, side: number, sides: number[], near: number, far: number | null]>([
    ['12 波長', emission(12, 0.6, 0, { focus: 12 }), -4.5, 0, 7.3, 1.52, -12.4, [-11.8, 11.8], 6.3, 71.3],
    ['8 波長', emission(12, 0.6, 0, { focus: 8 }), -10, 0, 7.5, 1.04, -11.7, [-12.2, 12.2], 4.8, 18.9],
    ['5 波長', emission(12, 0.6, 0, { focus: 5 }), -9.4, 0, 8, 0.7, -10.2, [-13.3, 13.3], 3.3, 8.4],
    ['目標の角度 30°', emission(12, 0.6, 30, { focus: 8 }), -5.9, 0, 8.3, 1.16, -11.3, [44], 4.8, 26.8],
    ['端の強さ 40%', emission(12, 0.6, 0, { focus: 8, edge: 40 }), -9.4, -3.4, 8.8, 1.23, -25.1, [-13.6, 13.6], 4.6, 23.7],
    ['正面', emission(8, 0.5, 0, { focus: 8 }), -0.9, 0, 13, 1.82, -12.3, [-21.5, 21.5], 2.6, null],
    ['間隔が広すぎる', emission(4, 1.2, 0, { focus: 8 }), -1.4, 0, 11.1, 1.55, -0.7, [-56.5, 56.5], 3.1, null],
  ])('%s', (_, target, before, now, width, across, side, sides, near, far) => {
    const reading = readingOf(target);
    const { setting, active } = target;
    const [beam] = reading.main as [number];
    const plain = { setting: atFar(setting), active, distance: focusOf(target) };
    expect([level(at(plain, beam)), level(at(target, beam)), level(topOf(target))]).toEqual([before, now, now]);
    expect([rounded(reading.width!), rounded((focusOf(target) * reading.width! * Math.PI) / 180, 2)]).toEqual([width, across]);
    expect([level(reading.side!.strength), reading.side!.angles.map((each) => rounded(each))]).toEqual([side, sides]);
    const depth = depthOf(setting, active)!;
    expect([rounded(depth.near), depth.far === null ? null : rounded(depth.far)]).toEqual([near, far]);
    expect([reading.aligned, reading.gathers]).toEqual([[beam], true]);
  });

  it('「遠く」の、この実験の値', () => {
    const reading = readingOf(emission(12, 0.6, 0));
    expect([rounded(reading.width!), level(reading.side!.strength), reading.side!.angles.map((each) => rounded(each))]).toEqual([7.1, -13.1, [-11.5, 11.5]]);
  });

  it('目標の角度を逆にすると、左右が入れ替わる。正の角度では、正の側に集まる', () => {
    for (const extra of [{ focus: 8 }, { focus: 5, edge: 40 }]) {
      const [right, left] = [emission(12, 0.6, 30, extra), emission(12, 0.6, -30, extra)];
      const [a, b] = [readingOf(right), readingOf(left)];
      expect([a.main, b.main]).toEqual([[30], [-30]]);
      expect(b.width).toBeCloseTo(a.width!, 9);
      a.side!.angles.forEach((each, index) => expect(reversed(b.side!.angles)[index]).toBeCloseTo(-each, 9));
      expect(leadsOf(left.setting).map((lead) => rounded(lead, 8))).toEqual(reversed(leadsOf(right.setting)).map((lead) => rounded(lead, 8)));
      expect(at(right, 30)).toBeGreaterThan(10 * at(right, -30));
      // 波の場でも、右に集まる。素子 0 は左の端
      const meanAt = (x: number): number => fieldAt(settled(right), x, 8 * Math.cos(Math.PI / 6)).mean;
      expect(meanAt(4)).toBeGreaterThan(5 * meanAt(-4));
    }
  });
});

describe('素子ごとのずれ（PHY-14）', () => {
  const SETTINGS = [2, 3, 7, 12].flatMap((elements) => [0.25, 0.6, 1.5].flatMap((spacing) => [-60, -17, 0, 30, 60].flatMap((degrees) => [4, 8, 20].map((focus) => emission(elements, spacing, degrees, { focus })))));

  it('要件の式と同じ。どの素子にも同じ分も入る。先に出す分は 0 以上で、向きのための分との差', () => {
    for (const { setting } of SETTINGS) {
      const { elements, spacing, steer } = setting;
      const [shifts, leads] = [shiftsOf(setting), leadsOf(setting)];
      expect([shifts.length, leads.length, Object.isFrozen(shifts), Object.isFrozen(leads)]).toEqual([elements, elements, true, true]);
      const step = 360 * spacing * Math.sin(((steer.by === 'angle' ? steer.angle : 0) * Math.PI) / 180); // 折り返さない
      for (let n = 0; n < elements; n += 1) {
        expect(shifts[n]).toBeCloseTo(360 * naiveFocusTurn({ ...setting, active: elements }, n), 8);
        expect(leads[n]).toBeGreaterThanOrEqual(0);
        expect(shifts[n]! + leads[n]!).toBeCloseTo(n * step, 8);
      }
    }
  });

  it('12 素子・間隔 0.6・正面・8 波長では、真ん中の 2 個が約 2°、両端が約 235°、先に出る', () => {
    const leads = leadsOf(emission(12, 0.6, 0, { focus: 8 }).setting).map((lead) => Math.round(lead));
    expect([leads[5], leads[6], leads[0], leads[11]]).toEqual([2, 2, 235, 235]);
    expect(leads).toEqual(reversed(leads));
  });

  it('集める点で、すべての素子の波の位相がそろい、どの向きよりも強いか、同じ強さになる', () => {
    for (const target of SETTINGS) {
      const { setting } = target;
      const degrees = setting.steer.by === 'angle' ? setting.steer.angle : 0;
      const { arrows, strength } = arrowsAt(target, degrees);
      for (const { path, shift } of arrows) expect(Math.abs(path + shift)).toBeLessThan(1e-8);
      expect(strength).toBeCloseTo(1, 12);
      expect(Math.max(...patternOf(target))).toBeLessThan(1 + 1e-12);
    }
  });

  it('距離を長くすると、素子ごとのずれそのものが、番号 × 位相差（折り返す前）に近づく', () => {
    for (const degrees of [-45, 0, 30]) {
      const gapOf = (focus: number): number => {
        const { setting } = emission(12, 0.6, degrees, { focus });
        return Math.max(...shiftsOf(setting).map((shift, n) => Math.abs(shift - n * 360 * 0.6 * Math.sin((degrees * Math.PI) / 180))));
      };
      const gaps = [4, 8, 20, 100, 1e4].map(gapOf);
      expect(gaps.every((gap, index) => index === 0 || gap < gaps[index - 1]!)).toBe(true);
      expect(gaps.at(-1)).toBeLessThan(0.3);
    }
  });

  it('波の値と、針の向きが、要件の式から別に求めたものと合う。正面でない向きで、時刻 0 と途中でも（5A-01）', () => {
    for (const target of [emission(12, 0.6, 30, { focus: 8 }), emission(12, 0.6, -30, { focus: 8 }), emission(5, 1.3, 47, { focus: 4, edge: 35, active: 3 })]) {
      const { setting } = target;
      for (const tick of [0, 11, 40]) {
        for (const [x, y] of [[0, 3], [4, 7], [-11.2, 0.4], [13, 19]] as const) expect(fieldAt(settled(target, tick), x, y).value).toBeCloseTo(naiveField(arrayOf(target), x, y, tick / 64).value, 10);
      }
      // 針の向きは、ずらした分そのもの。1 回りの中で、くらべる
      shiftsOf(setting).forEach((shift, n) => expect(Math.cos((shift * Math.PI) / 180 - 2 * Math.PI * naiveFocusTurn(arrayOf(target), n))).toBeCloseTo(1, 12));
    }
    // 要件の、同じ分を足す前の式とは、この設定で、どの素子も 594° 違う
    const { setting } = emission(12, 0.6, 30, { focus: 8 });
    const reach = Math.hypot(8 * 0.5 + 3.3, 8 * Math.cos(Math.PI / 6));
    expect(shiftsOf(setting)[0]! - 360 * (8 - reach)).toBeCloseTo(594, 9);
  });
});

describe('強さは、波のそろい方だけで決まる（PHY-15、P92・P108）', () => {
  const TARGETS = [emission(12, 0.6, 0, { focus: 8 }), emission(12, 1.5, 60, { focus: 4, edge: 20 }), emission(7, 0.9, -33, { focus: 11, edge: 66, active: 4 }), emission(2, 0.5, 0, { focus: 4 }), emission(5, 0.4, 20, { focus: 20, active: 1 })];

  it('矢印の和・放射パターンの点が、弱まり方を入れずに、道のりから足した計算と同じ', () => {
    for (const target of TARGETS) {
      const pattern = patternOf(target);
      expect(pattern).toHaveLength(721);
      for (let index = 0; index <= 720; index += 9) {
        const wanted = naiveArcStrength(arrayOf(target), index / 4 - 90);
        expect(pattern[index]).toBeCloseTo(wanted, 12);
        expect(at(target, index / 4 - 90)).toBeCloseTo(wanted, 12);
      }
    }
  });

  it('矢印は、道のりも、ずらした分も、素子 0 とくらべる。長さは素子の強さ', () => {
    const target = emission(12, 0.6, 30, { focus: 8, edge: 40 });
    const { arrows } = arrowsAt(target, -20);
    const [x, y] = [8 * Math.sin(-Math.PI / 9), 8 * Math.cos(Math.PI / 9)];
    const reachOf = (n: number): number => Math.hypot(x - (n - 5.5) * 0.6, y);
    const shifts = shiftsOf(target.setting);
    expect([arrows[0]?.path, arrows[0]?.shift]).toEqual([0, 0]);
    arrows.forEach(({ path, shift }, n) => {
      expect(path).toBeCloseTo(360 * (reachOf(n) - reachOf(0)), 9);
      expect(shift).toBeCloseTo(shifts[n]! - shifts[0]!, 9);
    });
    expect(Math.hypot(arrows[0]!.x, arrows[0]!.y)).toBeCloseTo(0.4, 12);
  });

  it('矢印が消える向きでも、波の場には、弱まり方の違いの分だけ、波が残る。2 つは、もともと合わない', () => {
    const target = emission(2, 0.5, 0, { focus: 4 });
    for (const side of [-1, 1]) {
      expect(at(target, 90 * side)).toBeLessThan(1e-28);
      const { aligned } = naiveField(arrayOf(target), 4 * side, 0, 0);
      expect((2 * fieldAt(settled(target), 4 * side, 0).mean) / aligned ** 2).toBeCloseTo(0.000954, 6);
    }
  });

  it('集めないときの、集める点の強さと、集めたときの、ずっと遠くでの強さが同じ', () => {
    for (const target of TARGETS) {
      const { setting, active } = target;
      const degrees = setting.steer.by === 'angle' ? setting.steer.angle : 0;
      const plain = at({ setting: atFar(setting), active, distance: focusOf(target) }, degrees);
      // ずっと遠くで見た、集めたままの波。距離を長くすると、近づく
      const sine = Math.sin((degrees * Math.PI) / 180);
      const away = (distance: number): number => naiveSpotStrength(arrayOf(target), distance * sine, distance * Math.cos((degrees * Math.PI) / 180));
      expect(Math.abs(away(1e6) - plain)).toBeLessThan(1e-3);
      expect(away(1e9)).toBeCloseTo(plain, 5);
      // 十分に遠い所では、道のりの違いは、まっすぐな波の分だけになる。製品のずらした分を、そのまま足す
      let [x, y] = [0, 0];
      for (const [n, shift] of shiftsOf(setting).slice(0, active).entries()) {
        const turn = (shift * Math.PI) / 180 - 2 * Math.PI * n * setting.spacing * sine;
        [x, y] = [x + naiveWeight(setting, n) * Math.cos(turn), y + naiveWeight(setting, n) * Math.sin(turn)];
      }
      expect((x * x + y * y) / setting.elements ** 2).toBeCloseTo(plain, 12);
    }
  });

  it('集めないときの、同じ距離での強さ（破線）も、道のりから足した計算と同じ', () => {
    const { setting } = emission(12, 0.6, 30, { edge: 40 });
    const pattern = patternOf({ setting, active: 9, distance: 8 });
    for (const index of [0, 200, 480, 700, 720]) {
      const degrees = index / 4 - 90;
      const [x, y] = [8 * Math.sin((degrees * Math.PI) / 180), 8 * Math.cos((degrees * Math.PI) / 180)];
      let [a, b] = [0, 0];
      for (let n = 0; n < 9; n += 1) {
        const turn = 2 * Math.PI * (Math.hypot(x - (n - 5.5) * 0.6, y) + n * 0.3);
        const weight = 0.4 + 0.6 * Math.cos((Math.PI * (n - 5.5)) / 11) ** 2;
        [a, b] = [a + weight * Math.cos(turn), b + weight * Math.sin(turn)];
      }
      expect(pattern[index]).toBeCloseTo((a * a + b * b) / 144, 12);
    }
  });
});

describe('強さを見る距離は、読み取りを確かめた範囲だけ（AD-47、5B-02・03）', () => {
  const { setting } = emission(8, 0.5, 30);
  const reads: readonly ((target: Emission) => unknown)[] = [patternOf, nullsOf, (target) => arrowsAt(target, 20)];

  it('集められる距離（4〜20 波長）の外は、断る。刻みの間の距離は、読める', () => {
    for (const read of reads) {
      for (const distance of [0, -1, 3.999, 20.001, 1e9, 1e200, Number.NaN, Infinity]) expect(() => read({ setting, active: 8, distance }), String(distance)).toThrow(RangeError);
      for (const distance of [4, 4.5, 20]) expect(() => read({ setting, active: 8, distance }), String(distance)).not.toThrow();
    }
  });

  it('周波数がもとと違えば、断る。端の強さと、位相差での操作は、そのまま読める', () => {
    for (const read of reads) {
      for (const frequency of [-20, 1, 20]) expect(() => read({ setting: { ...setting, frequency }, active: 8, distance: 8 }), String(frequency)).toThrow(RangeError);
      for (const other of [{ ...setting, edge: 40 }, { ...setting, steer: phase(50) }]) expect(() => read({ setting: other, active: 8, distance: 8 })).not.toThrow();
    }
    // 距離を書かなければ、周波数を変えた、いつもの遠くの値
    expect(at({ setting: { ...setting, frequency: 20 }, active: 8 }, 24.6)).toBeCloseTo(1, 3);
  });
});

/** 円の上の読み取りと、別に書いた走査の、食い違い。mark は、走査の刻み（度） */
function problemsOf(target: Emission, mark = 0.02): string[] {
  const array = arrayOf(target);
  const { setting, active } = target;
  const beam = setting.steer.by === 'angle' ? setting.steer.angle : Number.NaN;
  const problems: string[] = [];
  const check = (name: string, isSame: boolean): void => {
    if (!isSame) problems.push(`${name}: ${JSON.stringify(target)}`);
  };
  const naive: NaiveArc = naiveArc(array, mark);
  const top = naiveTop(array);
  const heightOf = (degrees: number): number => naiveArcStrength(array, degrees) / top;
  const isInside = (degrees: number): boolean => Math.abs(degrees) < 90 - 3 * mark; // 端のすぐ内側は、この走査では分けられない
  const around = aroundFor(target);
  for (const [name, mine, theirs] of [['山', naive.peaks, around.peaks], ['谷', naive.valleys, around.valleys]] as const) {
    const [wanted, found] = [mine.filter(isInside), theirs.map((each) => each.angle).filter(isInside)];
    check(`${name}の数`, wanted.length === found.length);
    // 平らな所では、場所は決まりにくいので、そこでの強さもくらべる
    check(`${name}の場所`, wanted.every((each, index) => Math.abs(each - found[index]!) < 2 * mark && Math.abs(heightOf(each) - heightOf(found[index]!)) < 1e-10));
  }

  const reading = readingOf(target);
  check('ビームの向き', reading.main.join() === String(beam));
  const others = naive.peaks.filter((each) => Math.abs(each - beam) > 2 * mark);
  const highest = Math.max(0, ...others.map(heightOf));
  const sides = sidesOf(setting, active)!;
  const [listed, seen] = [sides.filter((each) => isInside(each.angle)), others.filter(isInside)];
  check('ビームのほかの山', listed.length === seen.length && listed.every((each, index) => Math.abs(each.angle - seen[index]!) < 2 * mark && Math.abs(each.strength / top - heightOf(seen[index]!)) < 1e-9));
  check('いちばん強い山', (reading.side?.strength ?? 0) === Math.max(0, ...sides.map((each) => each.strength)));
  check('サイドローブの有無', (reading.side === null) === (others.length === 0));
  if (reading.side !== null) {
    check('サイドローブの強さ', Math.abs(reading.side.strength / top - highest) < 1e-9);
    check('サイドローブの向き', reading.side.angles.length === others.filter((each) => heightOf(each) > highest - 1e-9).length && reading.side.angles.every((each) => heightOf(each) > highest - 2e-9));
  }
  const [low, high] = naive.ends;
  check('幅の有無', (reading.width === null) === (low === null || high === null));
  if (reading.width !== null && low !== null && high !== null) check('幅', Math.abs(reading.width - (high - low)) < 1e-6);
  const zeros = nullsOf(target);
  check('消える向きの強さ', zeros.every((each) => heightOf(each) < 1e-18));
  const gone = [-90, ...naive.valleys, 90].filter((each) => heightOf(each) < 1e-16);
  check('消える向きの数', gone.length === zeros.length && gone.every((each, index) => Math.abs(each - zeros[index]!) < 1e-3));
  check('有限の値', [...patternOf(target)].every(Number.isFinite));

  const [depth, wanted] = [depthOf(setting, active)!, naiveDepth(array)];
  check('手前の端', Math.abs(depth.near - wanted.near) < 1e-6);
  check('奥の端の有無', (depth.far === null) === (wanted.far === null) || (wanted.far === null && depth.far! > focusOf(target) * 3000));
  if (depth.far !== null && wanted.far !== null) check('奥の端', Math.abs(1 / depth.far - 1 / wanted.far) < 1e-6);
  return problems;
}

describe('円の上とビームの線の上の読み取りが、別に書いた走査と合う（PHY-15、TST-08）', () => {
  it.each([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])('%d 素子', (elements) => {
    const targets = [0.25, 0.5, 0.66, 1, 1.2, 1.5].flatMap((spacing, a) =>
      [-60, -30, 0, 17, 45].flatMap((degrees, b) => [4, 7, 20].map((focus, c) => emission(elements, spacing, degrees, { focus, edge: (a + b + c) % 2 === 0 ? 100 : 45, active: (a + c) % 3 === 0 ? Math.max(2, Math.ceil(elements / 2)) : elements }))),
    );
    // ±90° でちょうど半分になるものは、下で名指しで見る
    expect(targets.filter(({ active, setting }) => !(active === 2 && setting.spacing === 0.25 && setting.steer.by === 'angle' && setting.steer.angle === 0)).flatMap((target) => problemsOf(target, 0.04))).toEqual([]);
  });

  // 付録 I.10。山と谷の組が、走査の 1 つの刻み（0.25°）の中に入る
  it.each<[Emission, peaks: number]>([
    [emission(3, 1, 0, { focus: 7, edge: 53 }), 4],
    [emission(4, 1.39, -48, { focus: 18, edge: 44 }), 7],
    [emission(5, 1.33, 0, { focus: 9, edge: 30 }), 6],
    [emission(6, 1.42, 32, { focus: 9, edge: 99 }), 12],
    [emission(9, 1.35, -36, { focus: 10, edge: 45 }), 17],
    [emission(12, 1.08, -37, { focus: 11 }), 22],
  ])('走査の刻みより近い山と谷も、見落とさない: %j', (target, peaks) => {
    const others = aroundFor(target).peaks.filter((each) => Math.abs(each.angle - readingOf(target).main[0]!) > 1e-3);
    expect(others).toHaveLength(peaks);
    const turns = [...aroundFor(target).peaks.map((each) => each.angle), ...aroundFor(target).valleys.map((each) => each.angle)].sort((a, b) => a - b);
    expect(Math.min(...turns.slice(1).map((each, index) => each - turns[index]!))).toBeLessThan(0.25);
    expect(problemsOf(target, 0.01)).toEqual([]);
  });

  // 2 個だけ出すと、波のそろう線が円とほぼ接して、走査の点の間だけで、半分より低くなることがある
  it.each([emission(12, 0.84, -22, { focus: 4, edge: 69, active: 2 }), emission(11, 1.13, -49, { focus: 5, edge: 37, active: 2 }), emission(12, 1.46, -8, { focus: 6, edge: 42, active: 2 })])('走査の点の間だけで半分より低くなる谷で、幅が終わる: %j', (target) => {
    const [low] = naiveArc(arrayOf(target), 0.005).ends;
    const { strengths } = aroundFor(target);
    const [first, second] = [Math.floor((low! + 90) * 4), Math.ceil((low! + 90) * 4)];
    expect([strengths[first]! > naiveTop(arrayOf(target)) / 2, strengths[second]! > naiveTop(arrayOf(target)) / 2]).toEqual([true, true]);
    expect(problemsOf(target, 0.005)).toEqual([]);
  });

  it('ビームのすぐ隣の、同じ強さの山も、ビームの頂上とは分けて数える。いちばん近いもので、0.005° 離れている', () => {
    const near = readingOf(emission(11, 1.05, -59, { focus: 4, active: 2 }));
    expect([near.main, near.side?.angles.length]).toEqual([[-59], 1]);
    expect(near.side!.angles[0]! + 59).toBeCloseTo(0.0054, 3);
    expect(near.side!.strength).toBeCloseTo(4 / 121, 12);
  });
});

describe('±90° の端（PHY-15、設計書 9.4、付録 I.10）', () => {
  /** 端から 0.25° の中の、山と谷の数。細かく見て数える */
  const turnsNear = (target: Emission, side: 1 | -1): number => {
    const levels = Array.from({ length: 501 }, (_, index) => naiveArcStrength(arrayOf(target), side * (89.75 + index / 2000)));
    return levels.slice(2).filter((here, index) => (here - levels[index + 1]!) * (levels[index + 1]! - levels[index]!) < 0).length;
  };

  it('円の端が素子に重なる 10 組。左右とも、傾きが 0 で割れず、端のすぐ内側の山と谷の数が合う（5A-02）', () => {
    const TOUCHING = [[9, 1, 4], [9, 1.25, 5], [9, 1.5, 6], [11, 0.8, 4], [11, 1, 4], [11, 1, 5], [11, 1.2, 6], [11, 1.25, 5], [11, 1.4, 7], [11, 1.5, 6]] as const;
    const seen = new Set<string>();
    for (const [elements, spacing, focus] of TOUCHING) {
      expect(Array.from({ length: elements }, (_, n) => (n - (elements - 1) / 2) * spacing)).toContain(focus);
      for (const degrees of [-60, -31, 0, 8, 45]) {
        for (const extra of [{}, { edge: 30 }, { active: elements - 1 }, { active: 3 }]) {
          const target = emission(elements, spacing, degrees, { focus, ...extra });
          const { peaks, valleys, strengths } = aroundFor(target);
          for (const [side, index] of [[-1, 0], [1, 720]] as const) {
            expect(strengths[index]).toBeCloseTo(naiveArcStrength(arrayOf(target), 90 * side), 12);
            const found = [...peaks, ...valleys].filter((each) => side * each.angle > 89.75 && Math.abs(each.angle) < 90).length;
            expect([target, side, found]).toEqual([target, side, turnsNear(target, side)]);
            const isRising = strengths[index]! > strengths[index === 0 ? 1 : 719]!;
            seen.add(`${side} ${isRising} ${found}`);
          }
        }
      }
    }
    // 端へ向かって、上るものと下るものが、左右ともある
    expect(['-1 true 0', '-1 false 0', '1 true 0', '1 false 0'].every((each) => seen.has(each)), JSON.stringify([...seen])).toBe(true);
  });

  it('名指しの値: 9 素子・間隔 1・正面を 4 波長に集めると、±90° の強さは 0.0228', () => {
    const pattern = patternOf(emission(9, 1, 0, { focus: 4 }));
    expect([pattern[0], pattern[720]].map((each) => rounded(each!, 10))).toEqual([0.0227999641, 0.0227999641]);
  });

  it('端がちょうど 0 なら、1 度ずつ「消える向き」に入る。端のすぐ内側に、よけいな山や谷を作らない', () => {
    for (const focus of [4, 5, 11, 20]) {
      const target = emission(2, 0.5, 0, { focus });
      expect(nullsOf(target)).toEqual([-90, 90]);
      const { peaks, valleys } = aroundFor(target);
      expect([peaks.length, valleys.map((each) => each.angle)]).toEqual([1, [-90, 90]]);
      expect([readingOf(target).side, readingOf(target).aligned]).toEqual([null, [0]]);
    }
    // 素子の一部だけを出した、曲げた向きでも
    const part = emission(8, 0.5, 0, { focus: 6, active: 2 });
    expect(nullsOf(part).every((each) => naiveArcStrength(arrayOf(part), each) < 1e-20)).toBe(true);
  });

  it('端がちょうど山なら、山には数えず、「そろう向き」に入れる（PHY-03、P107、5A-04）', () => {
    for (const focus of [4, 5, 13, 20]) {
      for (const active of [1, 2]) {
        const target = emission(2, 1, 0, { focus, active });
        const reading = readingOf(target);
        expect([reading.aligned, reading.side]).toEqual([[-90, 0, 90], null]);
        expect(at(target, 90)).toBeCloseTo(topOf(target), 12);
      }
      expect(aroundFor(emission(2, 1, 0, { focus })).peaks.map((each) => rounded(each.angle, 6))).toEqual([0]);
    }
  });

  it('端のすぐ内側に山があれば、端は数えず、その山だけを「そろう向き」に入れる。端のわずかに外なら、端を入れる', () => {
    const inside = readingOf(emission(2, 1.19, -43, { focus: 7 }));
    expect(inside.aligned.map((each) => rounded(each, 2))).toEqual([-43, 9.22, 89.78]);
    const beyond = readingOf(emission(2, 1.26, 12, { focus: 5 }));
    expect([beyond.aligned.map((each) => rounded(each, 2)), beyond.side!.angles.map((each) => rounded(each, 2))]).toEqual([[-36.18, 12, 90], [-36.18]]);
  });

  it('端がちょうど半分なら、そこで下がったとみなし、幅はちょうど 180°（PHY-03）', () => {
    for (const focus of [4, 5, 10, 15, 16, 19, 20]) expect(readingOf(emission(2, 0.25, 0, { focus })).width).toBe(180);
    expect(readingOf(emission(2, 0.25, 1, { focus: 5 })).width).toBeNull(); // 片側が、わずかに足りない
  });
});

describe('素子が少ないとき（PHY-15、P107、5A-04）', () => {
  it('3 素子でも、反対の向きで、ほとんどそろうことがある。サイドローブにも、そろう向きにも入る', () => {
    const target = emission(3, 1.34, 22, { focus: 14 });
    const reading = readingOf(target);
    expect(reading.aligned.map((each) => rounded(each))).toEqual([-22, 22]);
    expect([reading.main, reading.side!.angles.map((each) => rounded(each)), level(reading.side!.strength)]).toEqual([[22], [-22], 0]);
  });

  it('そろう向きは、素子の全部を出したときのもの。出している数によらない（DEF-02）', () => {
    const counts = [1, 2, 3].map((active) => readingOf(emission(3, 1.34, 22, { focus: 14, active })));
    expect(counts.map(({ aligned }) => aligned)).toEqual(Array.from({ length: 3 }, () => counts[2]!.aligned));
    expect(counts.map(({ main, side }) => [main.length, side === null])).toEqual([[0, true], [1, false], [1, false]]);
    // 2 個だけなら別の向きでもそろうが、12 個の全部はそろわない
    const part = readingOf(emission(12, 1, 0, { focus: 4, active: 2 }));
    expect([part.aligned, part.side!.strength > topOf(emission(12, 1, 0, { focus: 4, active: 2 })) * 0.999]).toEqual([[0], true]);
  });

  it('1 個だけなら、どの向きにも同じ強さで、ビームも幅も奥行きも無い', () => {
    const target = emission(5, 0.7, 20, { focus: 6, edge: 30, active: 1 });
    const { main, width, side, gathers } = readingOf(target);
    expect([main, width, side, gathers, nullsOf(target), depthOf(target.setting, 1)]).toEqual([[], null, null, null, [], null]);
    expect([...patternOf(target)].every((each) => each === topOf(target))).toBe(true);
  });
});

describe('奥行き（PHY-15）', () => {
  const along = (target: Emission, distance: number): number => {
    const { steer } = target.setting;
    const radians = ((steer.by === 'angle' ? steer.angle : 0) * Math.PI) / 180;
    return naiveSpotStrength(arrayOf(target), distance * Math.sin(radians), distance * Math.cos(radians)) / naiveTop(arrayOf(target));
  };

  it('端の強さは、ちょうど半分。間は、どこも半分より強い。「ずっと」は、十分に遠い所でも半分より強い', () => {
    for (const target of [emission(12, 0.6, 0, { focus: 8 }), emission(12, 0.6, 30, { focus: 5, edge: 40 }), emission(8, 0.5, 0, { focus: 8 }), emission(4, 1.2, 0, { focus: 8, active: 3 })]) {
      const { near, far } = depthOf(target.setting, target.active)!;
      expect(along(target, near)).toBeCloseTo(0.5, 9);
      if (far === null) for (const distance of [20, 100, 1e4, 1e6]) expect(along(target, distance)).toBeGreaterThan(0.5);
      else expect(along(target, far)).toBeCloseTo(0.5, 9);
      const last = far ?? 500;
      for (let step = 1; step < 200; step += 1) expect(along(target, near + ((last - near) * step) / 200)).toBeGreaterThan(0.5);
    }
  });

  it('半分をわずかに下回る谷も、飛び越えない（付録 I.10、5A-06）', () => {
    const target = emission(11, 1.25, 60, { focus: 5, edge: 51 });
    expect(rounded(depthOf(target.setting, 11)!.far!, 2)).toBe(6.75);
    expect(problemsOf(target)).toEqual([]);
  });

  it('手前の端が、アレイの真ん中のすぐ近くでも、見つける。下がらなければ 0', () => {
    const { near } = depthOf(emission(2, 0.74, 20, { focus: 4, edge: 71 }).setting, 2)!;
    expect([near > 0, near < 0.01]).toEqual([true, true]);
    expect(depthOf(emission(2, 0.25, 0, { focus: 4 }).setting, 2)).toEqual({ near: 0, far: null });
  });

  it('100 波長の近く。丸めると 100.0 になるが、100 より短いものと、100 を越えるもの（5A-10）', () => {
    const below = depthOf(emission(5, 1.47, 42, { focus: 8 }).setting, 5)!.far!;
    expect([rounded(below, 3), rounded(below), below >= 100]).toEqual([99.962, 100, false]);
    const beyond = depthOf(emission(5, 1.46, 42, { focus: 8 }).setting, 5)!.far!;
    expect([beyond >= 100, beyond < 200]).toEqual([true, true]);
  });

  it('集めていないときと、位相差で向きを決めているときは、無い', () => {
    expect([depthOf(emission(8, 0.5, 0).setting, 8), depthOf({ ...emission(8, 0.5, 0, { focus: 8 }).setting, steer: phase(0) } as Setting, 8)]).toEqual([null, null]);
  });
});

describe('読み取りのほかの決まり', () => {
  it('グレーティングローブの区分と、端に出かかっている強さと、位相差は、遠くに向けたときのもの（P94）', () => {
    for (const [elements, spacing, degrees] of [[4, 1.2, 0], [8, 0.95, 0], [8, 0.5, 30], [12, 0.6, 45]] as const) {
      const pick = ({ grating, spill, phase: step }: Reading) => ({ grating, spill, step });
      expect(pick(readingOf(emission(elements, spacing, degrees, { focus: 6, edge: 60 })))).toEqual(pick(readingOf(emission(elements, spacing, degrees, { edge: 60 }))));
    }
  });

  it('控えは、どの値が変わっても、古いものを返さない。返した配列を書き換えても、次の結果は変わらない', () => {
    const base = emission(8, 1, 30, { focus: 8, edge: 60, active: 7 });
    const { setting } = base;
    const variants: Emission[] = [
      base,
      { ...base, setting: { ...setting, elements: 9 } },
      { ...base, setting: { ...setting, spacing: 0.99 } },
      { ...base, setting: { ...setting, steer: angle(-30) } }, // 遠くでは、同じ波になる（5A-05）
      { ...base, setting: { ...setting, edge: 61 } },
      { ...base, setting: { ...setting, focus: 9 } },
      { ...base, active: 6 },
      { ...base, distance: 9 },
      { setting: atFar(setting), active: 7, distance: 8 },
      { setting: { ...atFar(setting), steer: phase(30) }, active: 7, distance: 8 },
    ];
    for (const target of [...variants, ...reversed(variants), ...variants.flatMap((each) => [base, each])]) {
      const pattern = patternOf(target);
      for (const index of [0, 300, 481, 720]) expect(pattern[index]).toBeCloseTo(at(target, index / 4 - 90), 12);
      pattern.fill(7);
    }
    const reading = readingOf(base);
    expect([reading, reading.main, reading.aligned, nullsOf(base), depthOf(setting, 7)].every(Object.isFrozen)).toBe(true);
    expect([readingOf(emission(8, 1, 30, { focus: 4 })).main, readingOf(emission(8, 1, -30, { focus: 4 })).main]).toEqual([[30], [-30]]);
    expect([at(emission(8, 1, 30, { focus: 4 }), -30), at(emission(8, 1, -30, { focus: 4 }), -30)].map((each) => rounded(each, 6))).toEqual([0.162641, 1]);
  });

  it('範囲の端のどの組でも、有限の値になる。円が素子の並びを横切る 12 素子・間隔 1.5・4 波長も（ENG-04）', () => {
    for (const elements of [RANGES.elements.min, RANGES.elements.max]) {
      for (const spacing of [RANGES.spacing.min, RANGES.spacing.max]) {
        for (const degrees of [RANGES.angle.min, 0, RANGES.angle.max]) {
          for (const focus of [RANGES.focus.min, RANGES.focus.max]) {
            for (const edge of [RANGES.edge.min, RANGES.edge.max]) {
              for (const active of [1, 2, elements]) {
                const target = emission(elements, spacing, degrees, { focus, edge, active });
                const { width, side, aligned, main } = readingOf(target);
                const depth = depthOf(target.setting, active);
                const values = [...patternOf(target), ...nullsOf(target), ...aligned, ...main, width ?? 0, side?.strength ?? 0, ...(side?.angles ?? []), depth?.near ?? 0, depth?.far ?? 0, ...shiftsOf(target.setting), fieldAt(settled(target), spacing / 2, 0).value];
                expect(values.every(Number.isFinite), JSON.stringify(target)).toBe(true);
              }
            }
          }
        }
      }
    }
  });
});
