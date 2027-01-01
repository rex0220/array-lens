import { expect } from 'vitest';
import { endOfSwitch, type State, type Steer } from '../../src/engine';
import { DIRECTIONS, gazeAt, TURN } from '../../src/ui/model/gaze';
import { createPainter } from '../../src/ui/model/paint';
import { createFlashCounter } from './counter';

// 切り替えの間の点滅（UI-05、設計書 AD-19・4.16）。1 通りに 10 秒ほどかかるので、切り替えごとにファイルを分け、並べて動かす。

const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const phase = (value: number): Steer => ({ by: 'phase', phase: value });

interface Change {
  readonly elements: number;
  readonly spacing: number;
  readonly from: Steer;
  readonly to: Steer;
  readonly tick: number;
  /** 端の強さ（%）。書かなければ、どの素子も 100% */
  readonly edge?: number;
}
/** 切り替えの始めから終わりまでの状態。前と後の 1 秒も入れる */
export function* statesOf({ elements, spacing, from, to, tick, edge }: Change): Generator<State> {
  const end = endOfSwitch({ elements, spacing });
  for (let elapsed = -64; elapsed < end + 64; elapsed += 1) {
    const isSwitching = elapsed >= 0 && elapsed < end;
    yield { setting: { elements, spacing, steer: elapsed < 0 ? from : to, ...(edge === undefined ? {} : { edge }) }, active: elements, tick: (tick + elapsed + 64) % 64, switching: isSwitching ? { from, elapsed } : null };
  }
}

/** 「眺める」の、turn 番目（0〜6）の切り替えの状態。製品の動きを、そのまま使う。前と後の 1 秒も入れる */
export function* gazedStates(turn: number): Generator<State> {
  const begin = (DIRECTIONS.length + turn) * TURN;
  for (let ticks = begin - 64; ticks < begin + endOfSwitch(gazeAt(begin).setting) + 64; ticks += 1) yield gazeAt(ticks);
}

export const CHANGES = {
  /** 1A-01 の 1 つめ */
  steep: { elements: 12, spacing: 0.5, from: angle(0), to: angle(-45), tick: 8 },
  /** 1A-01 の 2 つめ */
  sparse: { elements: 6, spacing: 0.72, from: phase(-22), to: angle(-45), tick: 4 },
  /** 実験「向きを切り替えた瞬間」 */
  experiment: { elements: 8, spacing: 0.5, from: angle(0), to: angle(30), tick: 0 },
} satisfies Record<string, Change>;

/** 全部の画素を 1 目盛りごとに見て、どの 1 秒をとっても 3 回までしか光らないことを、「波」と「平均の強さ」の両方で確かめる */
export function expectCalm(states: Iterable<State>): void {
  const [columns, rows] = [540, 400];
  const painter = createPainter(columns, rows);
  const [wave, mean] = [createFlashCounter(columns * rows), createFlashCounter(columns * rows)];
  for (const state of states) {
    painter.paint(state, 'wave');
    wave.see(painter.pixels);
    painter.paint(state, 'mean');
    mean.see(painter.pixels);
  }
  expect([wave.result().over, mean.result().over]).toEqual([0, 0]);
  expect(wave.result().most).toBeGreaterThanOrEqual(1); // 数える道具が、動いている
}
