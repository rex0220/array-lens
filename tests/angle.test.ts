import { describe, expect, it } from 'vitest';
import { decibelsOf, phaseOf, type Steer } from '../src/engine';
import { degreesOfSine, sinDegrees, wrapDegrees } from '../src/engine/angle';

const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const phase = (value: number): Steer => ({ by: 'phase', phase: value });

describe('度の sin（設計書 AD-15）', () => {
  it('0°・±30°・±90° は、丸めの誤差が無い', () => {
    expect([-90, -30, 0, 30, 90].map(sinDegrees)).toEqual([-1, -0.5, 0, 0.5, 1]);
    expect(Object.is(sinDegrees(-0), 0)).toBe(true);
  });

  it('ほかの角度は、ふつうの sin と同じ', () => {
    for (const [degrees, expected] of [[45, 0.7071067811865476], [60, 0.8660254037844386], [-60, -0.8660254037844386], [1, 0.01745240643728351]] as const) {
      expect(sinDegrees(degrees)).toBeCloseTo(expected, 14);
    }
  });
});

describe('sin から角度へ（設計書 AD-05・15）', () => {
  it('±30° と ±90° は、ちょうどの値に戻る。ほかは 10⁻¹² 度以内', () => {
    expect([-1, -0.5, 0, 0.5, 1].map(degreesOfSine)).toEqual([-90, -30, 0, 30, 90]);
    for (let degrees = -80; degrees <= 80; degrees += 1) expect(degreesOfSine(sinDegrees(degrees))).toBeCloseTo(degrees, 12);
  });

  it('丸めの誤差で ±1 を越えた値は、±90° にする。`NaN` にしない（ENG-04）', () => {
    expect([1 + 1e-10, -1 - 1e-10].map(degreesOfSine)).toEqual([90, -90]);
  });
});

describe('折り返し（DEF-02）', () => {
  it.each([
    [0, 0],
    [90, 90],
    [180, 180],
    [-180, 180], // 同じ向きを、2 通りに書かない
    [181, -179],
    [-181, 179],
    [359, -1],
    [360, 0],
    [-360, 0],
    [467, 107],
    [-467, -107],
    [540, 180],
  ])('%d° は %d°', (degrees, expected) => {
    expect(wrapDegrees(degrees)).toBeCloseTo(expected, 12);
  });

  it('−180° より大きく、180° 以下に収まり、360° の倍数だけ違う', () => {
    for (let degrees = -600; degrees <= 600; degrees += 0.5) {
      const wrapped = wrapDegrees(degrees);
      expect(wrapped > -180 && wrapped <= 180).toBe(true);
      expect(Number.isInteger((degrees - wrapped) / 360)).toBe(true);
    }
  });
});

describe('位相差（PHY-02）', () => {
  it('間隔 0.5 で 30° へ向ける位相差は、ちょうど +90°。−30° では −90°', () => {
    expect(phaseOf(0.5, angle(30))).toBe(90);
    expect(phaseOf(0.5, angle(-30))).toBe(-90);
    expect(phaseOf(0.5, angle(0))).toBe(0);
  });

  it('間隔 0.5 までは、正の角度で必ず正になる', () => {
    for (let spacing = 25; spacing <= 50; spacing += 1) {
      for (let degrees = 1; degrees <= 60; degrees += 1) {
        expect(phaseOf(spacing / 100, angle(degrees))).toBeGreaterThan(0);
        expect(phaseOf(spacing / 100, angle(-degrees))).toBe(-phaseOf(spacing / 100, angle(degrees)));
      }
    }
  });

  it('180° を越える分は、折り返す（DEF-02）', () => {
    expect(phaseOf(1.2, angle(30))).toBeCloseTo(-144, 10); // 216° − 360°
    expect(phaseOf(1, angle(30))).toBe(180);
    expect(phaseOf(1, angle(-30))).toBe(180); // −180° と同じ向き
    expect(phaseOf(1.5, angle(60))).toBeCloseTo(107.65371804359688, 9); // 467.65…° − 360°
  });

  it('位相差で操作しているときは、間隔によらず、その値', () => {
    for (const value of [-180, -1, 0, 77, 180]) expect([phaseOf(0.25, phase(value)), phaseOf(1.5, phase(value))]).toEqual([value, value]);
  });
});

describe('dB（ENG-04、設計書 AD-09）', () => {
  it('強さ 1 で 0 dB、半分で −3 dB、100 分の 1 で −20 dB', () => {
    expect(decibelsOf(1)).toBe(0);
    expect(decibelsOf(0.5)).toBeCloseTo(-3.0103, 4);
    expect(decibelsOf(0.01)).toBeCloseTo(-20, 12);
  });

  it('−100 dB で止め、無限大を出さない', () => {
    expect([0, 1e-300, 1e-11].map(decibelsOf)).toEqual([-100, -100, -100]);
    expect(decibelsOf(1e-9)).toBeCloseTo(-90, 10);
  });
});
