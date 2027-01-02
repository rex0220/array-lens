// 状態の動き（設計書 3.5）。状態は書き換えず、新しい値を返す。何も変わらなければ、渡された状態をそのまま返す。
import { frozen } from './frozen';
import { endOfSwitch, parseState, ratioOf, type Setting, type State, type Steer } from './setting';
import { TICKS_PER_PERIOD } from './units';

/** 検査した写しを返す。範囲の外や、刻みに合わない値を渡すのは、呼ぶ側の誤りなので例外にする（DEF-01） */
export function checked(state: State): State {
  const result = parseState(state);
  if (!result.ok) throw new RangeError(`使えない値: ${result.diagnostics.map(({ where, kind }) => `${where} ${kind}`).join('、')}`);
  return result.state;
}

/** 時刻を進める。切り替えの間は、新しい波が図の全部に届いたら、切り替えを終える（PHY-08） */
export function advance(state: State, ticks: number): State {
  if (!Number.isSafeInteger(ticks) || ticks < 0) throw new RangeError(`進める目盛りは 0 以上の整数: ${ticks}`);
  if (ticks === 0) return state;
  const { setting, switching } = state;
  const elapsed = (switching?.elapsed ?? 0) + ticks;
  return frozen({
    ...state,
    tick: (state.tick + (ticks % TICKS_PER_PERIOD)) % TICKS_PER_PERIOD, // 先に余りにして、大きな数の丸めを避ける
    switching: switching === null || elapsed >= endOfSwitch(setting) ? null : { from: switching.from, elapsed },
  });
}

const isSameSteer = (a: Steer, b: Steer): boolean => (a.by === 'angle' ? b.by === 'angle' && a.angle === b.angle : b.by === 'phase' && a.phase === b.phase);

const isSameSetting = (a: Setting, b: Setting): boolean => a.elements === b.elements && a.spacing === b.spacing && ratioOf(a) === ratioOf(b) && (a.edge ?? 100) === (b.edge ?? 100) && a.focus === b.focus && isSameSteer(a.steer, b.steer);

export function isSameState(a: State, b: State): boolean {
  const isSameSwitching =
    a.switching === null || b.switching === null ? a.switching === b.switching : a.switching.elapsed === b.switching.elapsed && isSameSteer(a.switching.from, b.switching.from);
  return isSameSwitching && a.active === b.active && a.tick === b.tick && isSameSetting(a.setting, b.setting);
}

/** 設定を変える。切り替えの途中なら、終える（PHY-08）。素子の全部を出していたら、新しい数の全部を出す */
export function withSetting(state: State, setting: Setting): State {
  const { elements } = state.setting;
  const active = state.active === elements ? setting.elements : Math.min(state.active, setting.elements);
  const next = checked({ ...state, setting, active, switching: null });
  return isSameSetting(state.setting, next.setting) ? state : next;
}

/** 出している素子の数を変える（DEF-04）。切り替えの途中なら、終える */
export const withActive = (state: State, active: number): State => (active === state.active ? state : checked({ ...state, active, switching: null }));

/** いまの向きから steer へ、切り替えを始める。素子を全部出しているときだけ、位相差の違う向きへ始められる（PHY-08） */
export function switchTo(state: State, steer: Steer): State {
  const { setting } = state;
  return checked({ ...state, setting: { ...setting, steer }, switching: { from: setting.steer, elapsed: 0 } });
}
