// 6 つの実験（要件 7.1・7.3、設計書 3.10・6.8）。画面に出す順に並べる。
//
// 共有 URL に入る予定なので、公開した後は中身を変えない。直すときは `wide-2` のように足す（SHR-01）。
// 後の版で標準の値を変えても意味が変わらないように、標準と同じ値も全部書く。
import type { State } from '../engine';

export type ExperimentId = 'front-1' | 'steer-30-1' | 'wide-1' | 'cancel-1' | 'switch-1' | 'squint-1' | 'taper-1' | 'focus-1';

export interface Experiment {
  readonly id: ExperimentId;
  readonly state: State;
}

/** 書き換えて次の結果を変えられないように、中まで凍結する（ENG-05）。engine からは型だけを使うので、engine の `frozen` は読み込まない */
function fixed(experiment: Experiment): Experiment {
  const { state } = experiment;
  for (const part of [state.setting.steer, state.setting, state.switching?.from, state.switching, state]) Object.freeze(part);
  return Object.freeze(experiment);
}

const LIST: readonly Experiment[] = [
  // 正面
  {
    id: 'front-1',
    state: { setting: { elements: 8, spacing: 0.5, steer: { by: 'angle', angle: 0 } }, active: 8, tick: 0, switching: null },
  },
  // 30° に曲げる
  {
    id: 'steer-30-1',
    state: { setting: { elements: 8, spacing: 0.5, steer: { by: 'angle', angle: 30 } }, active: 8, tick: 0, switching: null },
  },
  // 間隔が広すぎる
  {
    id: 'wide-1',
    state: { setting: { elements: 4, spacing: 1.2, steer: { by: 'angle', angle: 0 } }, active: 4, tick: 0, switching: null },
  },
  // 正面を消す
  {
    id: 'cancel-1',
    state: { setting: { elements: 2, spacing: 0.5, steer: { by: 'phase', phase: 180 } }, active: 2, tick: 0, switching: null },
  },
  // 向きを切り替えた瞬間
  {
    id: 'switch-1',
    state: {
      setting: { elements: 8, spacing: 0.5, steer: { by: 'angle', angle: 30 } },
      active: 8,
      tick: 0,
      switching: { from: { by: 'angle', angle: 0 }, elapsed: 0 },
    },
  },
  // 周波数を変える
  {
    id: 'squint-1',
    state: { setting: { elements: 12, spacing: 0.45, steer: { by: 'angle', angle: 45 } }, active: 12, tick: 0, switching: null },
  },
  // サイドローブを弱める
  {
    id: 'taper-1',
    state: { setting: { elements: 8, spacing: 0.5, steer: { by: 'angle', angle: 0 } }, active: 8, tick: 0, switching: null },
  },
  // 近くの 1 点に集める
  {
    id: 'focus-1',
    state: { setting: { elements: 12, spacing: 0.6, steer: { by: 'angle', angle: 0 } }, active: 12, tick: 0, switching: null },
  },
];

export const EXPERIMENTS: readonly Experiment[] = Object.freeze(LIST.map(fixed));
