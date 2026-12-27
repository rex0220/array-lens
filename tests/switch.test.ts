import { describe, expect, it } from 'vitest';
import { fieldAt, type State, type Steer } from '../src/engine';
import { advance } from '../src/engine/state';
import { EXPERIMENTS } from '../src/samples';
import { naiveField } from './naive';

const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const START = EXPERIMENTS.find(({ id }) => id === 'switch-1')?.state as State;
const after = (periods: number): State => advance(START, periods * 64);
/** 落ち着いた状態。時刻は state と同じ */
const settled = (state: State, steer: Steer): State => ({ ...state, setting: { ...state.setting, steer }, switching: null });

/** 中心から radius の弧の上で、いちばん強い向き。0.1° ごと */
function strongest(state: State, radius: number): number {
  let best = { degrees: Number.NaN, mean: -1 };
  for (let step = -900; step <= 900; step += 1) {
    const radians = (step * Math.PI) / 1800;
    const { mean } = fieldAt(state, radius * Math.sin(radians), radius * Math.cos(radians));
    if (mean > best.mean) best = { degrees: step / 10, mean };
  }
  return best.degrees + 0;
}

describe('向きを切り替えた瞬間（PHY-08、GEN-05、7.1、TST-02）', () => {
  it.each([
    [0, 0, 0],
    [5, 0, 0],
    [6, 31.9, 0],
    [8, 31.9, 0], // 要件 7.1
    [16, 31.9, 0],
    [17, 31.9, 30.2],
    [20, 31.9, 30.2], // 要件 7.1
  ])('%d 周期の後、5 波長の所では %d°、16 波長の所では %d° がいちばん強い', (periods, near, far) => {
    expect([strongest(after(periods), 5), strongest(after(periods), 16)]).toEqual([near, far]);
  });

  it('どの素子の新しい波も届いていない点は前と、全部届いた点は後と、まったく同じ値', () => {
    const state = after(8);
    const [before, now] = [settled(state, angle(0)), settled(state, angle(30))];
    let [old, fresh, mixed] = [0, 0, 0];
    for (let y = 0.1; y < 20; y += 0.31) {
      for (let x = -13.4; x < 13.5; x += 0.31) {
        const distances = Array.from({ length: 8 }, (_, n) => Math.hypot(x - (n - 3.5) * 0.5, y));
        if (Math.max(...distances) < 8 - 1e-9) {
          fresh += 1;
          expect(fieldAt(state, x, y)).toEqual(fieldAt(now, x, y));
        } else if (Math.min(...distances) > 8 + 1e-9) {
          old += 1;
          expect(fieldAt(state, x, y)).toEqual(fieldAt(before, x, y));
        } else mixed += 1;
      }
    }
    expect([old > 3000, fresh > 500, mixed > 100]).toEqual([true, true, true]);
  });

  it('届いた素子と、届いていない素子が混じる点でも、別に書いた計算と同じ', () => {
    let worst = 0;
    for (const ticks of [1, 100, 333, 700, 1500]) {
      const state = advance(START, ticks);
      const array = { elements: 8, spacing: 0.5, active: 8, steer: { by: 'angle', angle: 30 } } as const;
      for (let y = 0.17; y < 20; y += 0.83) {
        for (let x = -13.3; x < 13.5; x += 0.83) {
          const naive = naiveField(array, x, y, ticks / 64, { steer: { by: 'angle', angle: 0 }, elapsed: ticks / 64 });
          worst = Math.max(worst, Math.abs(fieldAt(state, x, y).value - naive.value) / naive.aligned);
        }
      }
    }
    expect(worst).toBeLessThan(1e-12);
  });

  it('道のりが経過とちょうど同じ点は、まだ前の位相差（設計書 AD-07）', () => {
    // 素子 1 は x = 0.25。その 1 波長先の点へは、64 目盛りで着く。素子 0 の位相は、切り替えても変わらない
    const start: State = { setting: { elements: 2, spacing: 0.5, steer: angle(30) }, active: 2, tick: 0, switching: { from: angle(0), elapsed: 0 } };
    const [at64, at65] = [advance(start, 64), advance(start, 65)];
    expect(fieldAt(at64, 0.25, 1)).toEqual(fieldAt(settled(at64, angle(0)), 0.25, 1));
    expect(fieldAt(at65, 0.25, 1)).toEqual(fieldAt(settled(at65, angle(30)), 0.25, 1));
    const near = 1 - 1e-6; // わずかでも手前なら、もう届いている
    expect(fieldAt(at64, 0.25, near)).toEqual(fieldAt(settled(at64, angle(30)), 0.25, near));
  });

  it('終わる 1 目盛り前でも、後の図と違うのは、隅の近くだけ。終わると、すべて同じ', () => {
    const last = advance(START, 1609);
    const now = settled(last, angle(30));
    for (let y = 0; y <= 20; y += 0.5) {
      for (let x = -13.5; x <= 13.5; x += 0.5) if (Math.abs(x) < 13.5 || y < 20) expect(fieldAt(last, x, y)).toEqual(fieldAt(now, x, y));
    }
    expect(fieldAt(last, -13.5, 20)).not.toEqual(fieldAt(now, -13.5, 20)); // いちばん遠い素子 7 からの波だけが、まだ届いていない
    expect(advance(START, 1610).switching).toBeNull();
  });

  it('切り替えただけでは、図は変わらない', () => {
    for (const [x, y] of [[0, 0], [-1.75, 0], [4, 7]] as const) expect(fieldAt(START, x, y)).toEqual(fieldAt(settled(START, angle(0)), x, y));
  });
});
