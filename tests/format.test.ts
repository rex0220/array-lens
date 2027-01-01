import { describe, expect, it } from 'vitest';
import { chunks, decibels, degrees, fixed, percent, plainDegrees, signed, sizeDegrees, sizesApart, trimmed, unbroken } from '../src/text/format';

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

  it('周波数の増減には、符号と % を付ける（UI-16）', () => {
    expect([20, -20, 1, 0].map(percent)).toEqual(['+20%', '−20%', '+1%', '0%']);
  });

  it('くらべる 2 つの大きさは、違うなら、違って見えるまで桁を増やす（UI-19）', () => {
    const cases: readonly (readonly [number, number, string, string])[] = [[154.8, -155.88, '154.8°', '155.9°'], [87.984, 88, '87.98°', '88.00°'], [99.999, -100, '99.999°', '100.000°'], [180, 180, '180°', '180°'], [144, -180, '144°', '180°']];
    for (const [one, other, ...wanted] of cases) expect(sizesApart(one, other)).toEqual(wanted);
  });

  it('折り返してもよい所で分ける。数は途中で折らず、つなぎの字は前の数から離さない（1E-04）', () => {
    const cases: readonly (readonly string[])[] = [['−19.5° と', '+19.5° →', '+30°'], ['決まらない →', '22.3°'], ['22.3° →', 'undefined'], ['−19.5° &', '+19.5° →', 'none'], ['−12.8 dB'], ['全部出すと、端に出かかっている'], ['none, if all send']];
    for (const each of cases) expect(chunks(each.join(' '))).toEqual(each);
  });

  it('数と、すぐ後の単位や語の間だけを、折れない空白にする', () => {
    expect(unbroken('1 つにつき 0.25 波長（90°）短く')).toBe('1\u00a0つにつき 0.25\u00a0波長（90°）短く');
    expect(unbroken('At 10 GHz, 1 period. ')).toBe('At 10\u00a0GHz, 1\u00a0period. ');
  });
});
