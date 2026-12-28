import { describe, expect, it } from 'vitest';
import { type Emission, phaseOf, readingOf, type Steer } from '../src/engine';
import { beamAngleOf } from '../src/explain';

// 見る向きの「ビーム」（UI-04、設計書 4.9 の表）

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
