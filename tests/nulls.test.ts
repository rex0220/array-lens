import { describe, expect, it } from 'vitest';
import { arrowsAt, type Emission, nullsOf, type Steer } from '../src/engine';
import { naiveStrength } from './naive';

// 強さが 0 になる向き（PHY-09、設計書 4.3）

const emission = (elements: number, spacing: number, steer: Steer, active = elements, frequency = 0): Emission => ({ setting: { elements, spacing, steer, ...(frequency === 0 ? {} : { frequency }) }, active });
const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const phase = (value: number): Steer => ({ by: 'phase', phase: value });
const rounded = (values: readonly number[]): number[] => values.map((value) => Math.round(value * 1e4) / 1e4 + 0);

describe('強さが 0 になる向き（PHY-09、設計書 4.3）', () => {
  it('正面の実験では、±14.4775° から、対称に並ぶ。小さい順', () => {
    // 8 素子・間隔 0.5 なら、sin θ = k / 4
    const wanted = [1, 0.75, 0.5, 0.25].map((sine) => (Math.asin(sine) * 180) / Math.PI);
    expect(rounded(nullsOf(emission(8, 0.5, angle(0))))).toEqual(rounded([...wanted.map((each) => -each), ...[...wanted].reverse()]));
    expect(rounded(nullsOf(emission(8, 0.5, angle(0)))).slice(3, 5)).toEqual([-14.4775, 14.4775]);
  });

  it('正面を消す実験では、ちょうど 0° だけ。素子が 1 個だけなら、無い', () => {
    const [only, ...others] = nullsOf(emission(2, 0.5, phase(180)));
    expect([Object.is(only, 0), others]).toEqual([true, []]);
    expect(nullsOf(emission(8, 0.5, angle(30), 1))).toEqual([]);
  });

  it('素子を一部だけ出しているときは、出している数で決まる', () => {
    expect(nullsOf(emission(8, 0.5, phase(0), 4))).toEqual(nullsOf(emission(4, 0.5, phase(0))));
  });

  it('どの設定でも、その向きの矢印は閉じる。小さい順で、同じ向きが 2 つ無い', () => {
    let [count, worst] = [0, 0];
    for (let elements = 2; elements <= 12; elements += 1) {
      for (let active = 1; active <= elements; active += 1) {
        for (const spacing of [0.25, 0.3, 0.5, 0.75, 1, 1.2, 1.5]) {
          for (const steer of [...[-180, -179, -90, -33, 0, 1, 45, 90, 171, 180].map(phase), ...[-60, -30, 0, 17, 60].map(angle)]) {
            for (const frequency of [0, -20, 13]) {
              const target = emission(elements, spacing, steer, active, frequency);
              const nulls = nullsOf(target);
              count += nulls.length;
              for (const [index, each] of nulls.entries()) {
                worst = Math.max(worst, arrowsAt(target, each).strength);
                if (index > 0 && !(each > (nulls[index - 1] as number) + 0.01)) throw new Error(`並びが正しくない: ${JSON.stringify(target)} ${nulls.join(' ')}`);
              }
            }
          }
        }
      }
    }
    expect(count).toBeGreaterThan(120_000);
    expect(worst).toBeLessThan(1e-26);
  });

  it('DEF-01 のすべての刻みで、向きの数と、±90° の有る無しが、整数だけで数えたものと同じ', () => {
    // |(Δφ/360 + k/M) / d| ≤ 1 を、整数の比べに直す: 5 × |360k + MΔφ| ≤ 18 M × (間隔の 100 倍)
    const wrong: string[] = [];
    let edges = 0;
    for (let active = 2; active <= 12; active += 1) {
      for (let hundredth = 25; hundredth <= 150; hundredth += 1) {
        const reach = 18 * active * hundredth;
        for (let shift = -180; shift <= 180; shift += 1) {
          let [count, low, high] = [0, false, false];
          for (let k = -3 * active; k <= 3 * active; k += 1) {
            const place = 5 * (360 * k + active * shift);
            if (k % active === 0 || Math.abs(place) > reach) continue;
            count += 1;
            low ||= place === -reach;
            high ||= place === reach;
          }
          const nulls = nullsOf(emission(active, hundredth / 100, phase(shift)));
          edges += Number(low) + Number(high);
          if (nulls.length !== count || (nulls[0] === -90) !== low || (nulls.at(-1) === 90) !== high) wrong.push(`${active} 個 ${hundredth / 100} ${shift}°`);
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(edges).toBeGreaterThan(1000);
  });

  it('周波数を変えたときも、整数だけで数えたものと同じ（PHY-11、TST-05）', () => {
    // |(Δφ/360 + k/M) / (d r)| ≤ 1 を、整数の比べに直す: 250 × |360k + MΔφ| ≤ 9 M × (間隔の 100 倍) × (100 + 増減)
    const wrong: string[] = [];
    let edges = 0;
    for (const frequency of [-20, -10, -7, 20]) {
      for (const active of [2, 3, 5, 8, 12]) {
        for (let hundredth = 25; hundredth <= 150; hundredth += 1) {
          const reach = 9 * active * hundredth * (100 + frequency);
          for (let shift = -180; shift <= 180; shift += 3) {
            let [count, low, high] = [0, false, false];
            for (let k = -4 * active; k <= 4 * active; k += 1) {
              const place = 250 * (360 * k + active * shift);
              if (k % active === 0 || Math.abs(place) > reach) continue;
              count += 1;
              low ||= place === -reach;
              high ||= place === reach;
            }
            const nulls = nullsOf(emission(active, hundredth / 100, phase(shift), active, frequency));
            edges += Number(low) + Number(high);
            if (nulls.length !== count || (nulls[0] === -90) !== low || (nulls.at(-1) === 90) !== high) wrong.push(`${active} 個 ${hundredth / 100} ${shift}° ${frequency}%`);
          }
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(edges).toBeGreaterThan(100);
  });

  it('端を弱めても、その向きの矢印は閉じる。走査で見つけた、0 まで下がる谷を、見落とさない（PHY-13、TST-06）', () => {
    const wrong: string[] = [];
    let [count, worst] = [0, 0];
    for (const elements of [2, 3, 4, 5, 8, 12]) {
      for (const edge of [20, 31, 32, 50, 77]) {
        for (const active of new Set([2, elements - 1, elements].filter((each) => each >= 2))) {
          for (const [spacing, steer, frequency] of [[0.5, angle(0), 0], [0.3, phase(133), 20], [0.8, angle(-60), -20], [1.5, phase(-77), 7]] as const) {
            const array = { elements, spacing, steer, active, edge, ...(frequency === 0 ? {} : { frequency }) };
            const target = { setting: { elements, spacing, steer, edge, ...(frequency === 0 ? {} : { frequency }) }, active };
            const nulls = nullsOf(target);
            count += nulls.length;
            for (const each of nulls) worst = Math.max(worst, arrowsAt(target, each).strength);
            // sin を 0.001 ごとに見て、谷を 3 等分ずつ狭める
            const at = (sine: number): number => naiveStrength(array, sine);
            for (let index = -999; index < 1000; index += 1) {
              let [low, high] = [(index - 1) / 1000, (index + 1) / 1000];
              if (at(index / 1000) > at(low) || at(index / 1000) > at(high) || at(index / 1000) > 1e-3) continue;
              for (let step = 0; step < 70; step += 1) {
                const third = (high - low) / 3;
                if (at(low + third) < at(high - third)) high -= third;
                else low += third;
              }
              const sine = (low + high) / 2;
              if (at(sine) < 1e-16 && !nulls.some((each) => Math.abs(Math.sin((each * Math.PI) / 180) - sine) < 1e-6)) wrong.push(`${JSON.stringify(array)} ${sine}`);
            }
          }
        }
      }
    }
    expect([wrong, count > 1000, worst < 1e-26]).toEqual([[], true, true]);
  });

  it('端を弱くすると、0 の向きが 2 つずつ組になって無くなる（PHY-13）', () => {
    const zeros = (elements: number, edge: number): number[] => rounded(nullsOf({ setting: { elements, spacing: 0.5, steer: angle(0), edge }, active: elements }).map((each) => Math.round(each * 10) / 10));
    expect(zeros(8, 32)).toEqual([-90, -47.8, -25.5, -24.4, 24.4, 25.5, 47.8, 90]);
    expect(zeros(8, 31)).toEqual([-90, -47.8, 47.8, 90]);
    expect([51, 50, 49].map((edge) => zeros(3, edge))).toEqual([[-69.5, 69.5], [-90, 90], []]); // 50% では、ちょうど ±90° で閉じる
  });

  // 周波数と端の強さを変えた、選べる設定の全部から見つけたもの（付録 G.10）。範囲のすぐ外か、すぐ内側に、0 の向きがある
  it.each<[elements: number, spacing: number, degrees: number, frequency: number, edge: number, side: number, inside: boolean]>([
    [11, 0.41, -40, -9, 72, 1, true],
    [9, 0.73, -53, 18, 93, 1, true],
    [10, 0.79, -33, 5, 48, -1, false],
    [12, 1.02, -41, 6, 77, 1, false],
    [11, 1.03, -19, -9, 94, 1, false],
    [6, 1.05, -15, -3, 34, 1, true],
    [12, 1.31, -38, -13, 82, -1, false],
  ])('±90° に 10⁻⁹ まで近い 0 の向きを、±90° と取り違えない。左右を逆にしても同じ（AD-41、3A-01）: %d 素子・間隔 %d・%d°・周波数 %d・端の強さ %d', (elements, spacing, degrees, frequency, edge, side, inside) => {
    for (const mirror of [1, -1]) {
      const target: Emission = { setting: { elements, spacing, steer: angle(degrees * mirror), frequency, edge }, active: elements };
      const near = nullsOf(target).filter((each) => each * side * mirror > 89.9);
      expect(near.map((each) => Math.round(Math.abs(each) * 100) / 100)).toEqual(inside ? [90] : []);
      for (const each of near) expect([Math.abs(each) < 90, arrowsAt(target, each).strength < 1e-26]).toEqual([true, true]);
      expect(arrowsAt(target, 90 * side * mirror).strength).toBeGreaterThan(1e-22); // ちょうど ±90° では、わずかに残る
    }
  });

  it('返す値は凍結してある（ENG-05）', () => {
    expect(Object.isFrozen(nullsOf({ setting: { elements: 8, spacing: 0.5, steer: angle(0), edge: 40 }, active: 8 }))).toBe(true);
    expect(Object.isFrozen(nullsOf(emission(8, 0.5, angle(0), 1)))).toBe(true);
    expect(Object.isFrozen(nullsOf(emission(8, 0.5, angle(0))))).toBe(true);
  });
});
