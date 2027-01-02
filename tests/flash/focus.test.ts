import { describe, expect, it } from 'vitest';
import type { State } from '../../src/engine';
import { createPainter } from '../../src/ui/model/paint';
import { createFlashCounter } from './counter';

// 近くの 1 点に集めた波の点滅（UI-05、設計書 9.11、付録 I.7）。集めている間は、切り替えも、周波数を変えることもできない（DEF-07）

const [COLUMNS, ROWS, SECOND] = [540, 400, 64];
const painter = createPainter(COLUMNS, ROWS);

describe('どの 1 秒をとっても、光るのは 3 回まで（UI-05、付録 I.7）', () => {
  it.each([
    [12, 0.6, 0],
    [12, 1.5, 0],
    [12, 1.5, 60],
    [8, 0.5, 30],
    [2, 1.5, 0],
    [12, 0.25, -60],
    [7, 1, 45],
  ].flatMap(([elements, spacing, angle], i) => [4, 5, 8, 20].map((focus, k) => [elements!, spacing!, angle!, focus, (i + k) % 2 === 0 ? 100 : 20] as const)))('%d 個・間隔 %d・%d°・%d 波長・端の強さ %d', (elements, spacing, angle, focus, edge) => {
    const stateAt = (tick: number): State => ({ setting: { elements, spacing, steer: { by: 'angle', angle }, focus, ...(edge === 100 ? {} : { edge }) }, active: elements, tick: tick % 64, switching: null });
    const counter = createFlashCounter(COLUMNS * ROWS, SECOND);
    for (let tick = 0; tick < 64 + SECOND + 20; tick += 1) {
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
