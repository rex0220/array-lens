import { describe, expect, it } from 'vitest';
import { decibels, degrees, fixed, plainDegrees, signed, sizeDegrees, trimmed, unbroken } from '../src/text/format';

// 数の書き方（PHY-03、設計書 4.2）

describe('数の書き方', () => {
  it('負の記号は「−」にそろえ、丸めて 0 になる数に、符号を付けない', () => {
    expect([fixed(-12.84, 1), fixed(0.5, 2), fixed(-0.04, 1), fixed(-0), fixed(7)]).toEqual(['−12.8', '0.50', '0.0', '0', '7']);
    expect([signed(30), signed(-30), signed(0), signed(0.04, 1), signed(-0.04, 1), signed(1.25, 2)]).toEqual(['+30', '−30', '0', '0.0', '0.0', '+1.25']);
  });

  it('向きと位相差には符号を付ける。整数なら整数で、ほかは小数 1 桁', () => {
    expect([degrees(30), degrees(-90), degrees(0), degrees(56.4427), degrees(-14.4775), degrees(29.999999999999)]).toEqual(['+30°', '−90°', '0°', '+56.4°', '−14.5°', '+30°']);
    expect([plainDegrees(12.8), plainDegrees(15), decibels(-12.8), decibels(0), decibels(-1e-9)]).toEqual(['12.8°', '15.0°', '−12.8 dB', '0.0 dB', '0.0 dB']);
  });

  it('大きさだけの角度と、終わりの 0 を省いた数（UI-08）', () => {
    expect([sizeDegrees(-90), sizeDegrees(55.623), sizeDegrees(0)]).toEqual(['90°', '55.6°', '0°']);
    expect([trimmed(0.25, 3), trimmed(0.1546, 3), trimmed(0.0044, 3), trimmed(1, 3), trimmed(100, 1), trimmed(10, 0)]).toEqual(['0.25', '0.155', '0.004', '1', '100', '10']);
  });

  it('数と、すぐ後の単位や語の間だけを、折れない空白にする', () => {
    expect(unbroken('1 つにつき 0.25 波長（90°）短く')).toBe('1\u00a0つにつき 0.25\u00a0波長（90°）短く');
    expect(unbroken('At 10 GHz, 1 period. ')).toBe('At 10\u00a0GHz, 1\u00a0period. ');
  });
});
