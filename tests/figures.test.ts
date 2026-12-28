import { describe, expect, it } from 'vitest';
import { arrowsAt, type Emission, nullsOf, type Steer } from '../src/engine';
import { gapOf, isAlmostZero, unwrappedPhaseOf } from '../src/explain';
import { arrowBetween, chainOf, chainPlacerOf, WIDTHS } from '../src/ui/model/chain';
import { angleFrom, type Point } from '../src/ui/model/plot';
import { patternLineOf, polarFrameOf, pointToward, reachOf } from '../src/ui/model/polar';
import { naiveStrength } from './naive';

// 放射パターンと矢印の足し算の図（UI-04、PHY-03・09、設計書 4.7・4.8）

const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const phase = (value: number): Steer => ({ by: 'phase', phase: value });
const make = (elements: number, spacing: number, steer: Steer, active = elements): Emission => ({ setting: { elements, spacing, steer }, active });
const CASES = [make(8, 0.5, angle(0)), make(8, 0.5, angle(30)), make(8, 0.5, angle(30), 3), make(4, 1.2, angle(-17)), make(12, 1.5, angle(30)), make(2, 0.5, phase(180)), make(8, 0.6, angle(20), 1)];
/** 図の上の点の向き。上が 0° で、右が正 */
const directionOf = ({ x, y }: Point): number => (Math.atan2(x, y) * 180) / Math.PI;

describe('放射パターンの線（PHY-03、設計書 4.7）', () => {
  it.each(CASES)('$setting.elements 個・$setting.spacing: どの点も、閉じた式の強さと同じ長さ。上が正面で、正の角度は右', (each) => {
    const line = patternLineOf(each);
    const array = { ...each.setting, active: each.active };
    const lengths = line.map(({ x, y }) => Math.hypot(x, y));
    let wrong = 0;
    for (const [index, point] of line.entries()) {
      if (lengths[index]! < 1e-9) continue; // 中心では、向きが決まらない
      const decibels = 10 * Math.log10(naiveStrength(array, Math.sin((directionOf(point) * Math.PI) / 180)));
      if (Math.abs(lengths[index]! - Math.max(0, 1 + decibels / 40)) > 1e-6) wrong += 1;
    }
    expect(wrong).toBe(0);
    expect([line.length, directionOf(line.find((point) => Math.hypot(point.x, point.y) > 1e-9)!) >= -90 - 1e-9]).toEqual([721 + nullsOf(each).length, true]);
    // 向きは、左から右へ並ぶ
    const directions = line.filter((_, index) => lengths[index]! > 1e-9).map(directionOf);
    expect(directions.every((value, index) => index === 0 || value > directions[index - 1]! - 1e-9)).toBe(true);
  });

  it('消える向きの数だけ、中心まで届く切れ込みがある。0.25° ごとの点だけでは、届かないものがある設定でも', () => {
    for (const each of CASES) {
      const reaches = patternLineOf(each).map(({ x, y }) => Math.hypot(x, y) > 1e-9);
      const lobes = reaches.filter((isOut, index) => isOut && !reaches[index - 1]).length;
      const inside = nullsOf(each).filter((seen) => Math.abs(seen) < 90 - 1e-9).length;
      expect(lobes).toBe(inside + 1);
    }
    expect(nullsOf(CASES[4]!)).toHaveLength(34);
  });

  it('0 dB が外の円、−40 dB が中心で、それより弱い所も中心', () => {
    expect([0, -10, -20, -40, -70].map(reachOf)).toEqual([1, 0.75, 0.5, 0, 0]);
    const [right, left] = [pointToward(30, 1), pointToward(-90, 0.5)];
    expect([right.x, right.y, left.x, left.y].map((value) => Math.round(value * 1e9) / 1e9 + 0)).toEqual([0.5, 0.866025404, -0.5, 0]);
  });

  it('どの大きさの欄でも、半円と、まわりの数が、欄からはみ出さない（UI-01・12）', () => {
    for (const isSmall of [false, true]) {
      for (const text of [1, 2]) {
        for (const [width, height] of [[150, 100], [240, 130], [290, 260], [470, 420], [790, 640], [1400, 500]] as const) {
          if (text === 2 && width < 220) continue; // 文字 200% の図は、これより狭くならない（設計書 4.5）
          const { center, radius, letter, spokes } = polarFrameOf(width, height, text, isSmall);
          expect(radius).toBeGreaterThan(isSmall || text === 1 ? 40 : 30);
          expect([center.x - radius >= 0, center.x + radius <= width, center.y - radius - letter * 1.7 >= -1e-9, center.y <= height]).toEqual([true, true, true, true]);
          // 数は左右対称で、正面には必ず書く。向きの数の半分ほどの幅（1.3 字）を足しても、欄に収まる
          expect([spokes.includes(0), spokes.map((spoke) => -spoke + 0).reverse()]).toEqual([true, spokes]);
          for (const spoke of spokes) expect(Math.abs(Math.sin((spoke * Math.PI) / 180)) * (radius + letter * 0.95) + (spoke === 0 ? 0 : letter * 2.6)).toBeLessThanOrEqual(width / 2 + letter * 0.3);
        }
      }
    }
  });
});

describe('図を押した向き（UI-04）', () => {
  it('元の点から見た向きを、1° ごとに丸める。右が正。元の点より下は、真横とみなす', () => {
    const from = { x: 100, y: 200 };
    const press = (x: number, y: number): number => angleFrom(from, { x: 100 + x, y: 200 - y });
    expect([press(0, 50), press(50, 50), press(-50, 50), press(50, 0), press(-3, -40), press(3, -40)]).toEqual([0, 45, -45, 90, -90, 90]);
    expect(press(Math.tan((29.6 * Math.PI) / 180), 1)).toBe(30);
    for (const value of [press(-0.001, 50), press(0, 0), press(0, -5)]) expect(Object.is(value, 0)).toBe(true); // -0 にしない
  });
});

describe('矢印をつないだ形（PHY-09、設計書 4.8）', () => {
  it('隣との差だけ向きを変えた、同じ長さの矢印を、番号の順につないだもの', () => {
    for (const each of CASES) {
      const { elements, spacing, steer } = each.setting;
      for (const seen of [-90, -33, 0, 14.4775, 30, 71]) {
        const turn = (steer.by === 'angle' ? 2 * Math.PI * spacing * Math.sin((steer.angle * Math.PI) / 180) : (steer.phase * Math.PI) / 180) - 2 * Math.PI * spacing * Math.sin((seen * Math.PI) / 180);
        const chain = chainOf(arrowsAt(each, seen));
        expect(chain).toHaveLength(each.active + 1);
        let [x, y] = [0, 0];
        for (const [n, point] of chain.entries()) {
          expect(Math.hypot(point.x - x, point.y - y)).toBeLessThan(1e-9);
          [x, y] = [x + Math.cos(n * turn), y + Math.sin(n * turn)];
        }
        const end = chain.at(-1)!;
        expect((end.x ** 2 + end.y ** 2) / elements ** 2).toBeCloseTo(naiveStrength({ ...each.setting, active: each.active }, Math.sin((seen * Math.PI) / 180)), 9);
      }
    }
  });

  it('消える向きでは、初めの点に戻って閉じる。そろう向きでは、まっすぐ並ぶ', () => {
    for (const each of CASES) for (const seen of nullsOf(each)) expect(Math.hypot(chainOf(arrowsAt(each, seen)).at(-1)!.x, chainOf(arrowsAt(each, seen)).at(-1)!.y)).toBeLessThan(1e-11);
    const straight = chainOf(arrowsAt(make(8, 0.5, angle(30)), 30));
    expect(straight.map(({ x, y }) => [Math.round(x * 1e9) / 1e9, Math.round(y * 1e9) / 1e9 + 0])).toEqual(Array.from({ length: 9 }, (_, n) => [n, 0]));
  });

  it('どの数・差・欄の大きさでも、矢じりまで欄に収まり、形の真ん中が、欄の真ん中に来る', () => {
    let [out, far] = [0, 0];
    for (const [width, height, isSmall] of [[790, 520, false], [280, 130, false], [300, 110, false], [180, 110, true], [270, 250, true]] as const) {
      for (let elements = 2; elements <= 12; elements += 1) {
        for (let active = 1; active <= elements; active += 1) {
          for (let turn = -180; turn <= 180; turn += 3) {
            const chain = chainOf(arrowsAt(make(elements, 0.5, phase(turn), active), 0));
            const points = chain.map(chainPlacerOf(width, height, elements, chain, isSmall));
            const widths = isSmall ? WIDTHS.small : WIDTHS;
            const heads = [arrowBetween(points[0]!, points.at(-1)!, widths.sum), ...points.slice(1).map((tip, n) => arrowBetween(points[n]!, tip, widths.each))].flatMap((arrow) => arrow?.head ?? []);
            for (const { x, y } of [...points, ...heads]) if (x < -1e-9 || y < -1e-9 || x > width + 1e-9 || y > height + 1e-9) out += 1;
            const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)];
            far = Math.max(far, Math.abs(Math.min(...xs) + Math.max(...xs) - width), Math.abs(Math.min(...ys) + Math.max(...ys) - height));
          }
        }
      }
    }
    expect([out, far < 1e-9]).toEqual([0, true]);
  });

  it('1 本の長さは、向きや、出している数を変えても変わらない。画面では、上向きの矢印が上を向く', () => {
    // 横長の欄では高さで、縦長の欄では幅で、単位が決まる
    for (const [width, height] of [[500, 300], [300, 500]] as const) {
      const lengthOf = (each: Emission, seen: number): number => {
        const chain = chainOf(arrowsAt(each, seen));
        const [a, b] = chain.map(chainPlacerOf(width, height, each.setting.elements, chain, false)) as [Point, Point];
        return Math.hypot(a.x - b.x, a.y - b.y);
      };
      const usual = lengthOf(make(8, 0.5, angle(0)), 0);
      for (const [each, seen] of [[make(8, 0.5, angle(0)), 77], [make(8, 0.5, angle(0), 1), 0], [make(8, 1.5, phase(133), 5), -20]] as const) expect(lengthOf(each, seen)).toBeCloseTo(usual, 9);
    }
    const up = chainOf(arrowsAt(make(2, 0.5, phase(90)), 0)); // 2 本めは真上
    const [, tip, top] = up.map(chainPlacerOf(500, 300, 2, up, false)) as [Point, Point, Point];
    expect([Math.abs(top.x - tip.x) < 1e-9, top.y < tip.y]).toEqual([true, true]);
  });

  it('矢じりの先は、ちょうど次の点。短い矢印では矢じりを縮め、とても短ければ、向きを示さない', () => {
    const { neck, head } = arrowBetween({ x: 10, y: 10 }, { x: 110, y: 10 }, 2.5)!;
    expect([head[0], neck.y, neck.x < 110 && neck.x > 90]).toEqual([{ x: 110, y: 10 }, 10, true]);
    expect([head[1].x, head[2].x, head[1].y + head[2].y]).toEqual([neck.x, neck.x, 20]);
    expect(arrowBetween({ x: 0, y: 0 }, { x: 0, y: 4 }, 12)!.neck.y).toBeCloseTo(2.2, 9);
    expect(arrowBetween({ x: 0, y: 0 }, { x: 1, y: 1 }, 12)).toBeNull();
  });
});

describe('隣との差（GEN-01、設計書 4.8）', () => {
  const gap = (each: Emission, seen: number): (number | null)[] => {
    const { path, shift, total, same } = gapOf(arrowsAt(each, seen))!;
    return [path, shift, total, same].map((value) => (value === null ? null : Math.round(value * 10) / 10 + 0));
  };

  it('そろう向きでは、道のりとずらした分が打ち消し合う。符号も合う', () => {
    expect([gap(make(8, 0.5, angle(30)), 30), gap(make(8, 0.5, angle(-30)), -30), gap(make(8, 0.5, angle(30)), 0)]).toEqual([[-90, 90, 0, null], [90, -90, 0, null], [0, 90, 90, null]]);
  });

  it('和が ±180° を越えたら、同じ向きを表す角度を添える。ちょうど ±180° なら添えない', () => {
    expect(gap(make(4, 1.2, angle(30)), 30)).toEqual([-216, -144, -360, 0]);
    expect(gap(make(4, 1.2, angle(0)), 40)).toEqual([-277.7, 0, -277.7, 82.3]);
    expect(gap(make(4, 1, phase(65.9)), -30)).toEqual([180, 65.9, 245.9, -114.1]);
    for (const [spacing, turn, seen] of [[0.5, 180, 0], [0.5, -180, 0], [0.5, 0, 90], [0.5, 0, -90]] as const) expect(gap(make(4, spacing, phase(turn)), seen)[3]).toBeNull();
    expect([gap(make(4, 1, phase(180)), -90), gap(make(4, 1.5, phase(0)), 90)]).toEqual([[360, 180, 540, 180], [-540, 0, -540, 180]]); // −180° でなく +180° と書く
  });

  it('出している素子が 1 個なら、隣が無い', () => {
    expect(gapOf(arrowsAt(make(8, 0.5, angle(30), 1), 30))).toBeNull();
  });

  it('強さの 100 万分の 1（−60 dB）より弱ければ、0 とみなす', () => {
    expect([isAlmostZero(0.999e-6), isAlmostZero(1e-6), isAlmostZero(0)]).toEqual([true, false, true]);
  });
});

describe('折り返す前の位相差（DEF-02、設計書 4.10）', () => {
  const unwrapped = (spacing: number, steer: Steer): number | null => {
    const value = unwrappedPhaseOf(make(4, spacing, steer).setting);
    return value === null ? null : Math.round(value * 1e6) / 1e6;
  };
  it('目標の角度で操作していて、±180° を越えて折り返したときだけ、前の値を返す', () => {
    expect([unwrapped(1.2, angle(30)), unwrapped(1.2, angle(-30)), unwrapped(1.5, angle(60))]).toEqual([216, -216, 467.653718]);
    expect([unwrapped(0.5, angle(30)), unwrapped(1, angle(30)), unwrapped(1.2, angle(0)), unwrapped(1.2, phase(-144))]).toEqual([null, null, null, null]);
    expect(unwrapped(1, angle(-30))).toBe(-180); // 画面では +180° と書く
  });
});
