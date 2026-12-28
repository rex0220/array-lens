import { describe, expect, it } from 'vitest';
import { createFieldGrid, waveWeights } from '../../src/engine';
import { createFlashCounter } from './counter';
import { CHANGES, statesOf } from './switch';

// 点滅を数える道具そのもの（UI-05、設計書 4.16）

describe('前の色付け（UI-05、P20・P23）', () => {
  it('明るい谷と、混ざる所にも引く線なら、4 回以上光る画素が見つかる', () => {
    const [columns, rows] = [180, 133];
    const change = CHANGES.steep;
    const grid = createFieldGrid(columns, rows);
    const counter = createFlashCounter(columns * rows);
    const pixels = new Uint8ClampedArray(4 * columns * rows).fill(255);
    for (const state of statesOf(change)) {
      grid.update(state);
      const { cos, sin } = waveWeights(state.tick);
      for (let index = 0; index < columns * rows; index += 1) {
        const [x, y] = [(((index % columns) + 0.5) / columns - 0.5) * 27, (1 - (Math.floor(index / columns) + 0.5) / rows) * 20];
        const [c, s] = [grid.cos[index]!, grid.sin[index]!];
        const depth = ((c * cos + s * sin) * Math.sqrt(Math.hypot(x, y) + 0.05)) / change.elements;
        const isTop = depth > 0 && Math.abs(Math.atan2(s * cos - c * sin, c * cos + s * sin)) < 0.25;
        const place = Math.min(1, Math.abs(depth));
        const strong = depth > 0 ? [255, 194, 122] : [90, 169, 255];
        for (const part of [0, 1, 2]) pixels[4 * index + part] = isTop ? 255 : 27 + (strong[part]! - 27) * place;
      }
      counter.see(pixels);
    }
    expect(counter.result().over).toBeGreaterThan(50);
  });
});

describe('点滅の数え方', () => {
  const levels = (values: readonly number[]): { readonly most: number; readonly over: number } => {
    const counter = createFlashCounter(1);
    for (const value of values) counter.see(new Uint8ClampedArray([value, value, value, 255]));
    return counter.result();
  };
  const [dark, light] = [0, 160]; // 相対輝度の差は 0.35
  const blinks = (count: number, gap: number): number[] => Array.from({ length: count }, () => [...Array<number>(gap / 2).fill(light), ...Array<number>(gap / 2).fill(dark)]).flat();

  it('1 秒に 3 回なら 3、4 回なら 4。上がり下がりの組で数える', () => {
    expect([levels(blinks(12, 32)).most, levels(blinks(12, 16))]).toEqual([2, { most: 4, over: 1 }]);
    expect(levels([dark, light, light])).toEqual({ most: 0.5, over: 0 });
  });

  it('差が 0.1 に届かない揺れは、数えない。少しずつ変わっても、合わせて 0.1 を越えれば数える', () => {
    expect(levels(Array.from({ length: 60 }, (_, index) => (index % 2 === 0 ? 0 : 80))).most).toBe(0); // 差は 0.08
    expect(levels(Array.from({ length: 64 }, (_, index) => 80 + 80 * Math.sin((2 * Math.PI * index) / 32))).most).toBe(2);
  });

  it('間が 1 秒より長ければ、別の 1 秒に入る', () => {
    expect(levels(blinks(6, 80)).most).toBe(1);
  });
});
