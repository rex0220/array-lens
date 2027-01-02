import { describe, expect, it } from 'vitest';
import { emissionsOf, parseState, readingOf } from '../src/engine';
import { withActive } from '../src/engine/state';
import { EXPERIMENTS } from '../src/samples';

const stateOf = (id: string) => {
  const found = EXPERIMENTS.find((experiment) => experiment.id === id);
  if (found === undefined) throw new Error(`実験が無い: ${id}`);
  return found.state;
};
const rounded = (value: number | null): number | null => (value === null ? null : Math.round(value * 10) / 10 + 0);

describe('8 つの実験（7.1・7.3〜7.5、設計書 3.10・6.8・7.8・9.8）', () => {
  // エンジンの関数は、渡した値も凍結することがあるので、使う前に確かめる
  it('中まで凍結してある（ENG-05）', () => {
    for (const experiment of EXPERIMENTS) {
      const { state } = experiment;
      expect([EXPERIMENTS, experiment, state, state.setting, state.setting.steer].every(Object.isFrozen)).toBe(true);
    }
    const { switching } = stateOf('switch-1');
    expect([switching, switching?.from].every(Object.isFrozen)).toBe(true);
  });

  it('画面に出す順に並ぶ', () => {
    expect(EXPERIMENTS.map(({ id }) => id)).toEqual(['front-1', 'steer-30-1', 'wide-1', 'cancel-1', 'switch-1', 'squint-1', 'taper-1', 'focus-1']);
  });

  it.each(EXPERIMENTS.map(({ id, state }) => [id, state] as const))('%s は、状態の検査を通る', (_, state) => {
    expect(parseState(state)).toEqual({ ok: true, state });
  });

  it('設定が、要件の表と同じ', () => {
    const rows = EXPERIMENTS.map(({ state: { setting, active, tick, switching } }) => [setting.elements, setting.spacing, Object.values(setting.steer), active, tick, switching]);
    expect(rows).toEqual([
      [8, 0.5, ['angle', 0], 8, 0, null],
      [8, 0.5, ['angle', 30], 8, 0, null],
      [4, 1.2, ['angle', 0], 4, 0, null],
      [2, 0.5, ['phase', 180], 2, 0, null],
      [8, 0.5, ['angle', 30], 8, 0, { from: { by: 'angle', angle: 0 }, elapsed: 0 }],
      [12, 0.45, ['angle', 45], 12, 0, null],
      [8, 0.5, ['angle', 0], 8, 0, null],
      [12, 0.6, ['angle', 0], 12, 0, null],
    ]);
    for (const { state } of EXPERIMENTS) expect(state.setting).not.toHaveProperty('frequency'); // 初めは、どれも、もとの周波数（AD-29）
    for (const { state } of EXPERIMENTS) expect(state.setting).not.toHaveProperty('edge'); // 初めは、どの素子も 100%（DEF-06）
    for (const { state } of EXPERIMENTS) expect(state.setting).not.toHaveProperty('focus'); // 初めは、どれも「遠く」（DEF-07、P97）
  });

  it.each([
    ['front-1', [0], 12.8, 'none'],
    ['steer-30-1', [30], 14.8, 'none'],
    ['wide-1', [0], 10.9, 'appears'],
    ['cancel-1', [-90, 90], null, 'appears'],
    ['switch-1', [30], 14.8, 'none'],
    ['squint-1', [45], 13.5, 'none'],
    ['taper-1', [0], 12.8, 'none'],
    ['focus-1', [0], 7.1, 'none'],
  ])('%s のメインローブは %j、幅は %d、グレーティングローブは %s。図の中でまとまる', (id, main, width, grating) => {
    const reading = readingOf(emissionsOf(stateOf(id)).now);
    expect([reading.main, rounded(reading.width), reading.grating, reading.gathers]).toEqual([main, width, grating, true]);
  });

  it('「切り替えた瞬間」は、「正面」から「30° に曲げる」へ移る', () => {
    const { before, now } = emissionsOf(stateOf('switch-1'));
    expect(before).toEqual(emissionsOf(stateOf('front-1')).now);
    expect(now).toEqual(emissionsOf(stateOf('steer-30-1')).now);
  });

  it('素子を 1 つずつ足した最後は、初めから全部出した状態と同じ（DEF-04、TST-02）', () => {
    const whole = stateOf('steer-30-1');
    let state = withActive(whole, 1);
    while (state.active < 8) state = withActive(state, state.active + 1);
    expect(state).toEqual(whole);
  });
});
