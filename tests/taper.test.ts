import { describe, expect, it } from 'vitest';
import { arrowsAt, atEven, atOriginal, createFieldGrid, decibelsOf, type Emission, emissionsOf, fieldAt, nullsOf, parseState, patternOf, RANGES, type Reading, readingOf, type Setting, STANDARD, type Steer, strengthsOf, topOf } from '../src/engine';
import { shapeOf } from '../src/engine/shape';
import { advance, switchTo } from '../src/engine/state';
import { naiveField, naiveStrength, naiveWeight } from './naive';

// 端の強さを変える（DEF-06、PHY-12・13、TST-06。設計書 7.3・7.4・7.11）

const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const phase = (value: number): Steer => ({ by: 'phase', phase: value });
/** 端の強さ（%）と、周波数の増減（%）を付けた設定。100% と 0% は、項目ごと書かない */
const setting = (elements: number, spacing: number, steer: Steer, edge = 100, frequency = 0): Setting => ({ elements, spacing, steer, ...(frequency === 0 ? {} : { frequency }), ...(edge === 100 ? {} : { edge }) });
const emission = (...args: Parameters<typeof setting>): Emission => ({ setting: setting(...args), active: args[0] });
const read = (...args: Parameters<typeof setting>): Reading => readingOf(emission(...args));
const strengthAt = (target: Emission, degrees: number): number => arrowsAt(target, degrees).strength;
/** 端の強さの範囲の全部を、100% から下へ。81 通り */
const EDGES = Array.from({ length: 81 }, (_, index) => 100 - index);

/** 小数 1 桁にそろえる。-0 は 0 にする */
const rounded = (values: readonly number[]): number[] => values.map((value) => Math.round(value * 10) / 10 + 0);
const level = (strength: number | undefined): number | null => (strength === undefined ? null : (rounded([decibelsOf(strength)])[0] as number));

describe('100% なら、v1.2.0 と同じ値（TST-06、DEF-06）', () => {
  // v1.2.0 のエンジン（タグ v1.2.0）で求めた値。全部の設定のビットまでの比べは prototypes/phase3/check-same.mjs
  it.each<[target: Emission, phase: number, main: number[], width: number | null, side: number | null, nulls: number, strength: number, field: number, grid: [number, number]]>([
    [emission(8, 0.5, angle(0)), 0, [0], 12.802525796993505, 0.052512805139562385, 8, 0.04998479543664061, -0.16886161422769108, [0.2464306354522705, 0.3985470235347748]],
    [emission(12, 0.45, angle(45), 100, 20), 114.55129855222069, [36.10420471349619], 9.754811502983262, 0.04946475588570046, 12, 0.03771278977153805, 1.2625393339749724, [-0.6213610172271729, 0.08153829723596573]],
    [emission(8, 0.8, angle(60), 100, 10), -110.58468371008169, [51.93351508981305], 11.900195608010065, 0.052512805139562385, 12, 0.0029659151633015914, -0.28760999653091807, [-0.14209778606891632, -0.038798365741968155]],
    [{ ...emission(8, 0.45, phase(180), 100, 20), active: 5 }, 180, [-67.80839343372719, 67.80839343372722], null, 0.024414062500000007, 4, 0.02107141875202785, 0.12146083182561594, [0.2311030626296997, -0.18402540683746338]],
    [{ ...emission(4, 1.2, phase(-77), 100, -13), active: 3 }, -77, [-11.822147502164862], 17.489359095616358, 0.0625, 4, 0.04045086484096167, -0.11698594624659227, [0.06624877452850342, -0.13964968919754028]],
  ])('%j', (target, ...wanted) => {
    const parsed = parseState({ setting: { ...target.setting, edge: 100 }, active: target.active, tick: 5, switching: null }); // 100% と書いても同じ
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
    // 検査を通さずに 100 と書いた設定でも、同じ値になる
    expect(readingOf({ ...target, setting: { ...target.setting, edge: 100 } })).toEqual(readingOf(target));
  });
});

describe('実験「サイドローブを弱める」の結末（要件 7.4、TST-06）', () => {
  it.each<[name: string, target: Emission, top: number, main: number[], width: number, side: number | null, sides: number[], others: number[]]>([
    ['この実験（100%）', emission(8, 0.5, angle(0)), 0, [0], 12.8, -12.8, [-21.1, 21.1], []],
    ['70%', emission(8, 0.5, angle(0), 70), -1.6, [0], 13.6, -18.3, [-21.8, 21.8], []],
    ['40%', emission(8, 0.5, angle(0), 40), -3.6, [0], 15.3, -25.1, [-37.6, 37.6], []],
    ['20%', emission(8, 0.5, angle(0), 20), -5.2, [0], 17.6, -32, [-35.7, 35.7], []],
    ['30° に曲げて 40%', emission(8, 0.5, angle(30), 40), -3.6, [30], 17.7, -25.1, [-62.8, -6.3], []],
    ['間隔が広すぎて 40%', emission(4, 1.2, angle(0), 40), -4.1, [0], 13.1, -30, [-29.3, -20.1, 20.1, 29.3], [-56.4, 56.4]],
    ['周波数を +20% にして 40%', emission(12, 0.45, angle(45), 40, 20), -3.4, [36.1], 11.6, -26.3, [-62.3, 12.2, 75.2], []],
    ['2 素子で 40%', emission(2, 0.5, angle(0), 40), -8, [0], 60, null, [], []],
  ])('%s。目標の角度を逆にすると、左右が入れ替わる', (_, target, top, main, width, side, sides, others) => {
    const reading = readingOf(target);
    const found = ({ main: beams, width: wide, side: lobe, aligned }: Reading) => [level(topOf(target)), rounded(beams), rounded([wide ?? Number.NaN]), level(lobe?.strength), rounded(lobe?.angles ?? []), rounded(aligned.filter((each) => !beams.includes(each)))];
    expect(found(reading)).toEqual([top, main, [width], side, sides, others]);
    const { steer } = target.setting;
    const mirrored = readingOf({ ...target, setting: { ...target.setting, steer: angle(steer.by === 'angle' ? -steer.angle : Number.NaN) } });
    const flipped = (values: readonly number[]): number[] => values.map((value) => 0 - value).reverse();
    expect(found(mirrored)).toEqual([top, flipped(main), [width], side, flipped(sides), flipped(others)]);
  });

  it('+21° の強さは、−12.8 dB から、40% で −41.3 dB、20% で −23.8 dB。−21° でも同じ。矢印の向きは変わらない', () => {
    expect([100, 70, 40, 20].map((edge) => level(strengthAt(emission(8, 0.5, angle(0), edge), 21)))).toEqual([-12.8, -18.5, -41.3, -23.8]);
    const turns = (edge: number) => arrowsAt(emission(8, 0.5, angle(0), edge), 21).arrows.map(({ path, shift }) => [path, shift]);
    expect(turns(40)).toEqual(turns(100));
    expect(Math.round(Math.abs(turns(40)[7]?.[0] ?? 0) * 8 / 7)).toBe(516); // 8 本で、516° 回る
    for (const edge of EDGES) expect(strengthAt(emission(8, 0.5, angle(0), edge), -21)).toBeCloseTo(strengthAt(emission(8, 0.5, angle(0), edge), 21), 12);
  });

  it('別の向きのビームは、正面のビームと同じだけ弱くなる（4 素子・間隔 1.2、P75）', () => {
    for (const edge of EDGES) {
      const target = emission(4, 1.2, angle(0), edge);
      const { aligned, grating } = readingOf(target);
      expect([aligned.length, grating]).toEqual([3, 'appears']);
      for (const each of aligned) expect(strengthAt(target, each)).toBeCloseTo(topOf(target), 12);
    }
  });

  it('教科書の 16 素子・間隔 0.5・端の強さ 0% の例では、サイドローブは、ビームより約 31.5 dB 弱い（出典は約 −32 dB。PHY-12）', () => {
    const array = { elements: 16, spacing: 0.5, steer: angle(0), active: 16, edge: 0 };
    const levels = Array.from({ length: 9000 }, (_, index) => naiveStrength(array, Math.sin(((index / 100) * Math.PI) / 180)));
    const peaks = levels.filter((value, index) => index > 0 && value > (levels[index - 1] as number) && value > (levels[index + 1] ?? Infinity));
    expect(rounded([decibelsOf(Math.max(...peaks) / (levels[0] as number))])).toEqual([-31.5]);
  });
});

describe('素子ごとの強さ（PHY-12）', () => {
  it('8 素子・40% は、番号の順に 40・51・77・97・97・77・51・40%', () => {
    expect(strengthsOf({ elements: 8, edge: 40 }).map((strength) => Math.round(strength * 100))).toEqual([40, 51, 77, 97, 97, 77, 51, 40]);
  });

  it('両端がちょうど端の強さで、左右はビットまで同じ。真ん中へ向かって強くなる。教科書の式をそのまま書いたものと合う', () => {
    for (let elements = 2; elements <= 12; elements += 1) {
      for (const edge of EDGES) {
        const strengths = strengthsOf({ elements, edge });
        expect([strengths.length, strengths[0], strengths.at(-1)]).toEqual([elements, edge / 100, edge / 100]);
        expect([...strengths].reverse()).toEqual(strengths);
        const half = strengths.slice(0, Math.ceil(elements / 2));
        expect(half.every((strength, n) => strength <= 1 && (n === 0 || edge === 100 || strength > (half[n - 1] as number)))).toBe(true);
        strengths.forEach((strength, n) => expect(strength).toBeCloseTo(naiveWeight({ elements, edge }, n), 14));
      }
    }
  });

  it('100% と、書いていないときは、どれもちょうど 1。2 素子なら、両方が端の強さ', () => {
    for (const given of [{ elements: 12 }, { elements: 12, edge: 100 }]) expect(strengthsOf(given)).toEqual(Array.from({ length: 12 }, () => 1));
    expect(strengthsOf({ elements: 2, edge: 35 })).toEqual([0.35, 0.35]);
  });

  it('矢印の長さは、素子の強さ。出している数・向き・間隔・周波数によらない（PHY-09、P60）', () => {
    const lengths = ({ arrows }: ReturnType<typeof arrowsAt>): number[] => arrows.map(({ x, y }, n) => Math.hypot(x - (arrows[n - 1]?.x ?? 0), y - (arrows[n - 1]?.y ?? 0)));
    for (const [target, look] of [[emission(8, 0.5, angle(0), 40), 21], [{ ...emission(8, 1.3, phase(77), 40, -20), active: 3 }, -60]] as const) {
      const found = lengths(arrowsAt(target, look));
      expect(found).toHaveLength(target.active);
      found.forEach((length, n) => expect(length).toBeCloseTo(strengthsOf(target.setting)[n] as number, 12));
    }
  });
});

describe('端を 1% ずつ弱くしていくと（PHY-13、TST-06）', () => {
  it.each([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])('%d 素子では、サイドローブとビームの差は開いていき、ビームは弱く、細くならない', (elements) => {
    const rows = EDGES.map((edge) => {
      const target = emission(elements, 0.5, angle(0), edge);
      const { width, side } = readingOf(target);
      return { edge, width: width as number, top: topOf(target), gap: side === null ? 0 : side.strength / topOf(target), peak: Math.max(0, ...(shapeOf(target.setting, elements)?.peaks ?? []).map(({ strength }) => strength)) };
    });
    const wrong = rows.slice(1).filter((row, index) => {
      const before = rows[index] as typeof row;
      const isNarrower = elements === 2 ? Math.abs(row.width - before.width) > 1e-9 : row.width <= before.width;
      const isStronger = before.gap === 0 ? row.gap > 0 : row.gap >= before.gap; // 山が無くなった後は、出てこない
      return isNarrower || isStronger || row.top >= before.top || (before.peak === 0 ? row.peak > 0 : row.peak >= before.peak);
    });
    expect(wrong).toEqual([]);
  });

  it('4 素子では、28% までサイドローブがあり、27% で無くなる', () => {
    expect([28, 27, 20].map((edge) => read(4, 0.5, angle(0), edge).side === null)).toEqual([false, true, true]);
  });

  it('2 素子では、形が変わらない。どの向きも、同じ dB だけ弱くなる', () => {
    for (const edge of [99, 40, 20]) {
      const [even, tapered] = [emission(2, 0.7, angle(20)), emission(2, 0.7, angle(20), edge)];
      const [before, after] = [readingOf(even), readingOf(tapered)];
      expect([after.main, after.aligned, after.side, after.grating, rounded(nullsOf(tapered))]).toEqual([before.main, before.aligned, null, before.grating, rounded(nullsOf(even))]);
      expect(after.width).toBeCloseTo(before.width as number, 9);
      const weak = patternOf(tapered);
      patternOf(even).forEach((strength, index) => expect(weak[index]).toBeCloseTo(strength * (edge / 100) ** 2, 12));
    }
    expect(read(2, 0.25, angle(0), 40).width).toBeCloseTo(180, 9); // ちょうど ±90° で半分になる。100% でも同じ
  });

  it('出かかり始める間隔は、8 素子・30° で、100% は 0.583、40% は 0.551。「出る」間隔は変わらない（PHY-04、P59）', () => {
    const first = (edge: number, kind: string): number | undefined => Array.from({ length: 126 }, (_, index) => (25 + index) / 100).find((spacing) => read(8, spacing, angle(30), edge).grating === kind);
    expect([100, 40].map((edge) => [first(edge, 'spilling'), first(edge, 'appears')])).toEqual([[0.59, 0.67], [0.56, 0.67]]);
    // 刻みの間の値は、頂上から初めの谷までの広さから: d = (1 + 谷 / 360°) / (1 + sin 30°) … 谷は 45° と 62.4°
    const start = (edge: number): number => (1 - (shapeOf(setting(8, 0.5, angle(30), edge), 8)?.valley ?? 0) / 360) / 1.5;
    expect([100, 40].map((edge) => start(edge).toFixed(3))).toEqual(['0.583', '0.551']);
  });
});

describe('端の強さで変わらないもの（PHY-12・13、DEF-06）', () => {
  it('位相差、ビームの向き、そろう向き、「出る」の区分。そろう向きの強さは topOf', () => {
    const wrong: string[] = [];
    for (const elements of [2, 5, 8, 12]) {
      for (const spacing of [0.25, 0.5, 0.8, 1.2, 1.5]) {
        for (const steer of [angle(-60), angle(0), angle(30), phase(-180), phase(77)]) {
          for (const frequency of [-20, 0, 20]) {
            const even = read(elements, spacing, steer, 100, frequency);
            for (const edge of [99, 60, 31, 20]) {
              for (const active of new Set([1, 2, elements])) {
                const target = { ...emission(elements, spacing, steer, edge, frequency), active };
                const { phase: shift, main, aligned, grating, spill } = readingOf(target);
                const isSame = JSON.stringify([shift, aligned, active === 1 ? [] : even.main]) === JSON.stringify([even.phase, even.aligned, main]) && (grating === 'appears') === (even.grating === 'appears');
                const isFull = aligned.every((each) => Math.abs(strengthAt(target, each) - topOf(target)) < 1e-12);
                // 区分と端の強さは、いつも全部を出したときで決める（PHY-04）
                const whole = readingOf({ ...target, active: elements });
                if (!isSame || !isFull || JSON.stringify([grating, spill]) !== JSON.stringify([whole.grating, whole.spill])) wrong.push(JSON.stringify(target));
              }
            }
          }
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it('1 個だけ出すと、端の素子なので、どの向きにも、端の強さの 2 乗の分だけ弱い', () => {
    const one: Emission = { ...emission(8, 0.5, angle(30), 40), active: 1 };
    patternOf(one).forEach((strength) => expect(strength).toBeCloseTo(0.16 / 64, 15));
    expect([readingOf(one).main, readingOf(one).side, readingOf(one).width, nullsOf(one)]).toEqual([[], null, null, []]);
  });
});

describe('3 つの計算が合う（PHY-03・09、TST-06）', () => {
  it('遠くの波の場、矢印の和、放射パターン。左右の符号も、別に書いた式も', () => {
    let [far, near] = [0, 0];
    for (const edge of [20, 40, 77]) {
      for (const target of [emission(12, 0.45, angle(45), edge, 20), emission(8, 0.8, angle(-60), edge), { ...emission(5, 1.2, phase(77), edge, -7), active: 3 }]) {
        const { elements, spacing } = target.setting;
        const root = ((target.active - elements) / 2) * spacing;
        const pattern = patternOf(target);
        for (const degrees of [-90, -56.5, -30, 0, 12.5, 36, 45, 90]) {
          const [across, along] = [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)];
          const { mean } = fieldAt({ ...target, tick: 0, switching: null }, root + 1e5 * across, 1e5 * along);
          const strength = strengthAt(target, degrees);
          far = Math.max(far, Math.abs((mean * 2e5) / elements ** 2 - strength));
          near = Math.max(near, Math.abs(naiveStrength({ ...target.setting, active: target.active }, across) - strength));
          expect(pattern[(degrees + 90) * 4]).toBe(strength);
        }
      }
    }
    expect([far < 5e-3, near < 1e-12]).toEqual([true, true]);
  });

  it('切り替えの前・途中・後のどれも、1 つずつ書いた計算と合う（PHY-08、TST-02）', () => {
    const start = switchTo({ ...STANDARD, setting: setting(8, 0.5, angle(0), 40) }, angle(30));
    for (const ticks of [0, 1, 300, 800, 1700]) {
      const state = advance(start, ticks);
      expect([state.switching === null, state.setting.edge]).toEqual([ticks === 1700, 40]);
      const { before, now } = emissionsOf(state);
      for (const [x, y] of [[0, 3], [-5, 9], [12.9, 19.9]] as const) {
        const naive = naiveField({ ...now.setting, active: 8 }, x, y, state.tick / 64, before === null || state.switching === null ? undefined : { steer: before.setting.steer, elapsed: state.switching.elapsed / 64 });
        expect(Math.abs(fieldAt(state, x, y).value - naive.value) / naive.aligned).toBeLessThan(1e-12);
      }
    }
  });

  it('素子を 1 つずつ足した最後が、初めから全部出したものと一致する', () => {
    const whole = emission(8, 0.5, angle(30), 40);
    const sums = Array.from({ length: 8 }, (_, index) => arrowsAt({ ...whole, active: index + 1 }, 21).arrows);
    sums.forEach((arrows, index) => expect(arrows).toEqual(sums[7]?.slice(0, index + 1)));
  });
});

describe('山の形（設計書 7.4、AD-36・37）', () => {
  it('5,280 の形の全部で、山と谷の数と場所が、強さをたどって数えたものと合い、0 の谷と浅い谷が分かれる（3B-01）', () => {
    const wrong: string[] = [];
    let count = 0;
    for (let elements = 2; elements <= 12; elements += 1) {
      for (const edge of EDGES.slice(1)) {
        for (let active = 2; active <= elements; active += 1) {
          const target = setting(elements, 0.5, angle(0), edge);
          const shape = shapeOf(target, active);
          if (shape === null) throw new Error('形があるはず');
          // ψ = 0.05° ごとの強さ。間隔 0.5・正面では、ψ = −180° × sin θ
          const array = { elements, spacing: 0.5, steer: angle(0), active, edge };
          const values = Array.from({ length: 3602 }, (_, index) => naiveStrength(array, index / 3600));
          const turns = (isTop: boolean): number[] =>
            values.flatMap((value, index) => {
              if (index === 0 || index === 3601) return [];
              const [before, after] = [values[index - 1] as number, values[index + 1] as number];
              return (isTop ? value >= before && value > after : value <= before && value < after) ? [index / 20] : [];
            });
          const tops = shape.peaks.map(({ turn }) => turn).filter((turn) => turn < 180.01);
          const isSame = (found: readonly number[], wanted: readonly number[]): boolean => found.length === wanted.length && found.every((turn, index) => Math.abs(turn - (wanted[index] as number)) < 0.1);
          const zeros = (shape.zeros ?? []).filter((turn) => turn < 180.01);
          const valleys = turns(false);
          const closed = valleys.filter((turn) => zeros.some((zero) => Math.abs(zero - turn) < 0.1));
          const top = naiveStrength(array, 0);
          const isSplit = zeros.length === closed.length && zeros.every((zero) => naiveStrength(array, zero / 180) < 1e-26) && valleys.filter((turn) => !closed.includes(turn)).every((turn) => naiveStrength(array, turn / 180) > 1e-9 * top);
          count += 1;
          if (!isSame(tops, turns(true)) || Math.abs((valleys[0] ?? Number.NaN) - shape.valley) > 0.1 || !isSplit) wrong.push(`${elements} ${active} ${edge}%`);
        }
      }
    }
    expect([wrong, count]).toEqual([[], 5280]);
  });

  it('0 と見分けにくい浅い谷を、0 と取り違えない（12 素子の 12 個・29% と、10 個・99%。3B-01）', () => {
    const zerosOf = (active: number, edge: number): number | undefined => shapeOf(setting(12, 0.5, angle(0), edge), active)?.zeros?.length;
    expect([zerosOf(12, 29), zerosOf(10, 99)]).toEqual([7, 0]);
  });

  it('±90° の、すぐ内側にある山を、落とさない（5 素子のうち 4 個・間隔 0.3・3°・+19%・67%。AD-41）', () => {
    for (const side of [1, -1]) {
      const target: Emission = { ...emission(5, 0.3, angle(3 * side), 67, 19), active: 4 };
      const { side: lobe } = readingOf(target);
      expect([level(lobe?.strength), lobe?.angles.map((each) => each.toFixed(3))]).toEqual([-17.1, [(-89.998 * side).toFixed(3)]]);
      expect(strengthAt(target, lobe?.angles[0] ?? Number.NaN)).toBeCloseTo(lobe?.strength ?? Number.NaN, 12);
    }
  });

  it('ちょうど ±90° に来るものは、計算の誤差で外さない。0 の向きは入れ、山は数えず、初めの谷なら出かかりでなく、幅の端なら幅が決まる（AD-41、PHY-03・04）', () => {
    const nullsAt = (target: Emission): string[] => nullsOf(target).filter((each) => Math.abs(each) > 80).map(String);
    for (const edge of EDGES.slice(1)) expect(nullsAt({ ...emission(11, 0.25, angle(0), edge, -20), active: 10 })).toEqual(['-90', '90']); // 隣とのずれは ∓72°。10 個では、どの端の強さでも 0
    for (const side of [1, -1]) {
      // 2 素子は、隣とのずれが 180° で 0（99 + 81）、90° で半分（126 − 36）
      expect(nullsAt(emission(2, 0.25, phase(-99 * side), 23, -10))).toEqual([String(90 * side)]);
      expect(readingOf(emission(2, 0.35, phase(-36 * side), 21)).width).toBeCloseTo(90 + (Math.asin(3 / 7) * 180) / Math.PI, 9);
      // 端でのずれは、21 + 99 = 120°。7 素子・20% の山の 1 つ
      expect(readingOf(emission(7, 0.25, phase(21 * side), 20, 10)).side).toBeNull();
      // ビームは、端から 150 − 90 = 60° の外。7 素子・60% の初めの谷も 60°
      const spilled = readingOf(emission(7, 0.25, phase(-150 * side), 60));
      expect([spilled.grating, spilled.spill]).toEqual(['none', null]);
    }
  });

  it('幅の端が、±90° の 7 × 10⁻¹⁰ だけ外（sin）なら、幅は決まらない（11 素子のうち 2 個・間隔 0.83・±158°・−17%・85%。AD-41）', () => {
    const [low, high] = [naiveWeight({ elements: 11, edge: 85 }, 0), naiveWeight({ elements: 11, edge: 85 }, 1)];
    const half = (Math.acos(((low + high) ** 2 / 2 - low ** 2 - high ** 2) / (2 * low * high)) * 180) / Math.PI; // 2 本の矢印の和が、半分の強さになるずれ
    const outside = (158 + half) / (360 * 0.83 * 0.83) - 1;
    expect([outside > 1e-10, outside < 1e-9]).toEqual([true, true]);
    for (const side of [1, -1]) expect(readingOf({ ...emission(11, 0.83, phase(158 * side), 85, -17), active: 2 }).width).toBeNull();
  });

  it('100% の形は、0 になる所を、探さずに、いままでの式で決める。書き方によらず、同じ 1 つの形（AD-36）', () => {
    for (let elements = 2; elements <= 12; elements += 1) {
      for (let active = 2; active <= elements; active += 1) {
        const shape = shapeOf(setting(elements, 0.5, angle(0)), active);
        expect([shape?.zeros, shape?.valley, shape?.peaks.length]).toEqual([null, 360 / active, active - 2]);
        expect(shapeOf({ ...setting(elements, 0.5, angle(0)), edge: 100 }, active)).toBe(shape);
      }
    }
  });
});

describe('値の約束（ENG-04・05、DEF-06）', () => {
  it('範囲の端の組み合わせで、有限の値だけを返し、-0 を出さない', () => {
    const isFine = (value: unknown): boolean => (typeof value === 'number' ? Number.isFinite(value) && !Object.is(value, -0) : typeof value !== 'object' || value === null || Object.values(value).every(isFine));
    for (const elements of [2, 3, 12]) {
      for (const spacing of [0.25, 0.5, 1.5]) {
        for (const steer of [angle(-60), angle(0), angle(60), phase(-180), phase(0), phase(180)]) {
          for (const frequency of [-20, 0, 20]) {
            for (const edge of [20, 50, 99]) {
              for (const active of new Set([1, 2, elements])) {
                const target = { ...emission(elements, spacing, steer, edge, frequency), active };
                expect([readingOf(target), nullsOf(target), arrowsAt(target, 0), topOf(target)].map((value) => isFine(value) || JSON.stringify([target, value]))).toEqual([true, true, true, true]);
                expect(patternOf(target).every((strength) => strength >= 0 && strength <= topOf(target) + 1e-12)).toBe(true);
                for (const [x, y] of [[0, 0], [-13.5, 20], [1e6, 1e6]] as const) expect(Object.values(fieldAt({ ...target, tick: 63, switching: null }, x, y)).every(Number.isFinite)).toBe(true);
              }
            }
          }
        }
      }
    }
  });

  it('atEven は、端の強さだけを戻し、周波数もほかも変えない。atOriginal は、端の強さを残す。返す値は、中まで凍結してある', () => {
    const changed = setting(12, 0.45, angle(45), 40, 20);
    const even = atEven(changed);
    expect(even).toEqual(setting(12, 0.45, angle(45), 100, 20));
    expect(Object.hasOwn(even, 'edge')).toBe(false);
    expect(atEven(even)).toBe(even); // 100% なら、同じものを返す
    expect(atOriginal(changed)).toEqual(setting(12, 0.45, angle(45), 40));
    expect(changed.edge).toBe(40);
    const reading = readingOf(emission(8, 0.5, angle(30), 40));
    expect([even, even.steer, strengthsOf(changed), strengthsOf({ elements: 5 }), reading, reading.side, reading.side?.angles].every(Object.isFrozen)).toBe(true);
    expect(RANGES.edge).toEqual({ min: 20, max: 100, step: 1 });
  });
});
