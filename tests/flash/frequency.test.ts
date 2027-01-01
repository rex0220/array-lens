import { describe, expect, it } from 'vitest';
import type { State } from '../../src/engine';
import { createPainter } from '../../src/ui/model/paint';
import { createFlashCounter } from './counter';

// 周波数を変えた、落ち着いた波の点滅（UI-05、設計書 6.5・6.11、2A-07）。1 秒に進む目盛りが r 倍になるので、数える窓の長さも変える

const [COLUMNS, ROWS] = [540, 400];
const painter = createPainter(COLUMNS, ROWS);

describe('どの 1 秒をとっても、光るのは 3 回まで（UI-05、付録 F.6）', () => {
  it.each([
    [12, 0.45, 45],
    [2, 0.5, 0],
    [12, 1.5, 60],
  ].flatMap(([elements, spacing, angle]) => [-20, 20].map((frequency) => [elements!, spacing!, angle!, frequency] as const)))('%d 個・間隔 %d・%d°・増減 %d', (elements, spacing, angle, frequency) => {
    const second = Math.ceil((64 * (100 + frequency)) / 100); // 52 か 77
    const stateAt = (tick: number): State => ({ setting: { elements, spacing, steer: { by: 'angle', angle }, frequency }, active: elements, tick: tick % 64, switching: null });
    const counter = createFlashCounter(COLUMNS * ROWS, second);
    // 同じ絵が 64 目盛りで繰り返す。1 周期のどこから始まる 1 秒も見るように、数え始めてから、1 周期と 1 秒より長く続ける
    for (let tick = 0; tick < 64 + second + 20; tick += 1) {
      painter.paint(stateAt(tick), 'wave');
      counter.see(painter.pixels);
    }
    const { most, over } = counter.result();
    expect([over, most >= 1, most <= 2]).toEqual([0, true, true]);

    // 「平均の強さ」は、時刻では変わらないので、光らない
    painter.paint(stateAt(0), 'mean');
    const mean = painter.pixels.slice();
    painter.paint(stateAt(23), 'mean');
    expect(painter.pixels).toEqual(mean);
  });
});
