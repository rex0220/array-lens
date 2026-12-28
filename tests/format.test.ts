import { describe, expect, it } from 'vitest';
import { decibels, degrees, fixed, plainDegrees, signed } from '../src/text/format';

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
});
