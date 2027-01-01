import { describe, expect, it } from 'vitest';
import type { State } from '../../src/engine';
import { createPainter } from '../../src/ui/model/paint';
import { createFlashCounter } from './counter';

// 端を弱めた、落ち着いた波の点滅（UI-05、設計書 7.11、付録 G.7）。切り替えの間は、taper-*.test.ts

const [COLUMNS, ROWS] = [540, 400];
const painter = createPainter(COLUMNS, ROWS);

describe('どの 1 秒をとっても、光るのは 3 回まで（UI-05、付録 G.7）', () => {
  it.each([
    [8, 0.5, 30],
    [12, 0.45, 45],
    [2, 0.5, 0],
    [12, 1.5, 60],
    [4, 1.2, 0],
  ].flatMap(([elements, spacing, angle]) => [-20, 0, 20].flatMap((frequency) => [20, 40].map((edge) => [elements!, spacing!, angle!, frequency, edge] as const))))('%d 個・間隔 %d・%d°・増減 %d・端の強さ %d', (elements, spacing, angle, frequency, edge) => {
    const second = Math.ceil((64 * (100 + frequency)) / 100); // 52 か 64 か 77
    const stateAt = (tick: number): State => ({ setting: { elements, spacing, steer: { by: 'angle', angle }, edge, ...(frequency === 0 ? {} : { frequency }) }, active: elements, tick: tick % 64, switching: null });
    const counter = createFlashCounter(COLUMNS * ROWS, second);
    for (let tick = 0; tick < 64 + second + 20; tick += 1) {
      painter.paint(stateAt(tick), 'wave');
      counter.see(painter.pixels);
    }
    const { most, over } = counter.result();
    expect([over, most >= 1, most <= 2]).toEqual([0, true, true]);

    painter.paint(stateAt(0), 'mean');
    const mean = painter.pixels.slice();
    painter.paint(stateAt(23), 'mean');
    expect(painter.pixels).toEqual(mean);
  });
});
