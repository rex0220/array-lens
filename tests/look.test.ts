import { describe, expect, it } from 'vitest';
import { arrowsAt, type Emission, nullsOf, phaseOf, readingOf, type Steer } from '../src/engine';
import { beamAngleOf, seenOf } from '../src/explain';
import { naiveStrength } from './naive';

// 見る向きの決め方（UI-04、設計書 4.9 の表）

const emission = (elements: number, spacing: number, steer: Steer, active = elements): Emission => ({ setting: { elements, spacing, steer }, active });
const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const phase = (value: number): Steer => ({ by: 'phase', phase: value });

describe('「ビーム」の向き（UI-04、設計書 4.9）', () => {
  it('目標の角度で操作しているときは、その角度。素子が 1 個だけでも、別の向きに出ていても同じ', () => {
    for (const target of [emission(8, 0.5, angle(-37)), emission(8, 0.5, angle(-37), 1), emission(4, 1.5, angle(-37))]) expect(beamAngleOf(target)).toBe(-37);
  });

  it('位相差で操作しているときは、そろう向きのうち、正面にいちばん近いもの。符号も合う', () => {
    expect([beamAngleOf(emission(8, 0.5, phase(90))), beamAngleOf(emission(8, 0.5, phase(-90)))]).toEqual([30, -30]);
    expect(beamAngleOf(emission(4, 1.5, phase(-170)))).toBeCloseTo((Math.asin(-170 / 540) * 180) / Math.PI, 10); // ほかに、+59.7° もそろう
    expect(beamAngleOf(emission(8, 0.5, phase(90), 1))).toBe(30);
  });

  it('同じ近さで 2 つあれば、正の側', () => {
    expect(readingOf(emission(4, 0.5, phase(180))).aligned).toEqual([-90, 90]);
    expect([180, -180].map((each) => beamAngleOf(emission(4, 0.5, phase(each))))).toEqual([90, 90]);
    const wide = [180, -180].map((each) => beamAngleOf(emission(4, 1.3, phase(each))));
    for (const each of wide) expect(each).toBeCloseTo((Math.asin(1 / 2.6) * 180) / Math.PI, 10);
  });

  it('そろう向きが無ければ、0°', () => {
    const target = emission(4, 0.25, phase(180));
    expect(readingOf(target).aligned).toEqual([]);
    expect(beamAngleOf(target)).toBe(0);
  });

  it('どの位相差でも、そろう向きの中で、正面からの近さがいちばん小さい', () => {
    for (let shift = -180; shift <= 180; shift += 7) {
      for (const spacing of [0.25, 0.5, 0.77, 1, 1.5]) {
        const steer = phase(shift);
        const { aligned } = readingOf(emission(6, spacing, steer));
        const sines = [-2, -1, 0, 1, 2].map((turns) => (phaseOf(spacing, steer) / 360 + turns) / spacing).filter((sine) => Math.abs(sine) <= 1 + 1e-9);
        const nearest = Math.min(...sines.map(Math.abs));
        const seen = beamAngleOf(emission(6, spacing, steer));
        if (aligned.length === 0) expect([sines, seen]).toEqual([[], 0]);
        else expect(Math.abs(Math.sin((seen * Math.PI) / 180))).toBeCloseTo(Math.min(1, nearest), 9);
      }
    }
  });
});

describe('「消える向き」「サイドローブ」と、自分で選ぶ向き（UI-04、設計書 4.9）', () => {
  it('消える向きは、ビームにいちばん近いもの。同じ近さなら正の側で、そこでは強さが 0', () => {
    const closed = (each: Emission): number => {
      const { angle: seen, isMissing } = seenOf(each, 'zero');
      expect(isMissing).toBe(false);
      expect(arrowsAt(each, seen).strength).toBeLessThan(1e-25);
      return seen;
    };
    expect(closed(emission(8, 0.5, angle(0)))).toBeCloseTo((Math.asin(1 / 4) * 180) / Math.PI, 9); // 左右の ±14.5° が、同じ近さ
    expect(closed(emission(8, 0.5, angle(30)))).toBeCloseTo((Math.asin(1 / 4) * 180) / Math.PI, 9); // 右は +48.6° で、左が近い
    expect(closed(emission(8, 0.5, angle(-30)))).toBeCloseTo((-Math.asin(1 / 4) * 180) / Math.PI, 9);
    expect(closed(emission(8, 0.5, angle(0), 4))).toBeCloseTo(30, 9); // 出している数で決まる
    expect(closed(emission(2, 0.5, phase(180)))).toBe(0); // ビームは ±90° にあり、正面で消える
  });

  it('サイドローブは、いちばん強い山の向き。同じ強さが 2 つ以上あれば、いちばん大きい角度', () => {
    for (const each of [emission(8, 0.5, angle(0)), emission(8, 0.5, angle(-30)), emission(4, 1.2, angle(0)), emission(12, 0.5, phase(70), 5)]) {
      const { angle: seen, isMissing } = seenOf(each, 'side');
      const { side } = readingOf(each);
      expect([seen, isMissing]).toEqual([Math.max(...side!.angles), false]);
      expect(arrowsAt(each, seen).strength).toBeCloseTo(side!.strength, 9);
    }
  });

  it('無ければ、ビームの向きを見て、無いことを知らせる。戻ったら、また付いていく', () => {
    const [one, two, narrow] = [emission(8, 0.5, angle(20), 1), emission(2, 0.5, angle(20)), emission(2, 0.25, angle(0))];
    expect([nullsOf(one), nullsOf(narrow), readingOf(two).side]).toEqual([[], [], null]);
    expect([seenOf(one, 'zero'), seenOf(one, 'side'), seenOf(two, 'side')]).toEqual(Array(3).fill({ angle: 20, isMissing: true }));
    expect(seenOf(narrow, 'zero')).toEqual({ angle: 0, isMissing: true });
    expect(seenOf(two, 'zero').isMissing).toBe(false);
    // ビームが無い設定では、「ビーム」の向きは正面で、そこで矢印が閉じる
    const none = emission(4, 0.25, phase(180));
    expect([readingOf(none).main, seenOf(none, 'beam'), seenOf(none, 'zero')]).toEqual([[], { angle: 0, isMissing: false }, { angle: 0, isMissing: false }]);
    expect(naiveStrength({ ...none.setting, active: none.active }, 0)).toBeLessThan(1e-25);
  });

  it('自分で選んだ向きは、どの設定でもそのまま', () => {
    for (const each of [emission(8, 0.5, angle(20)), emission(8, 0.5, angle(20), 1), emission(4, 0.25, phase(180))]) expect([-90, 0, 37].map((look) => seenOf(each, look))).toEqual([-90, 0, 37].map((look) => ({ angle: look, isMissing: false })));
  });
});
