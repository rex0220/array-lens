// 「眺める」の動き（UI-11、docs/architecture.md 4.12）。始めてからの目盛りだけで決まり、利用者の記録には触らない（AD-23）。
import { endOfSwitch, type Setting, type State, type Steer, TICKS_PER_PERIOD } from '../../engine';

/** 向きを変える順。最後の次は、初めに戻る */
export const DIRECTIONS = [30, -20, 45, 0, -45, 15, -30] as const;

const STEERS = DIRECTIONS.map((angle): Steer => ({ by: 'angle', angle }));
const SETTINGS = STEERS.map((steer): Setting => ({ elements: 12, spacing: 0.5, steer }));
/** 新しい波が、図の全部に届く目盛り */
const END = endOfSwitch(SETTINGS[0]!);

/** 次の向きへ移るまでの目盛り。切り替えが終わって 5 周期たった後の、時刻の目盛りが 0 の所 */
export const TURN = Math.ceil(END / TICKS_PER_PERIOD + 5) * TICKS_PER_PERIOD;

/** 始めてから ticks 目盛りの状態。初めは、並びの最後の向きから、1 つめの向きへの切り替えの始まり */
export function gazeAt(ticks: number): State {
  const count = DIRECTIONS.length;
  const turn = Math.floor(ticks / TURN) % count;
  const elapsed = ticks % TURN;
  const setting = SETTINGS[turn]!;
  return { setting, active: setting.elements, tick: elapsed % TICKS_PER_PERIOD, switching: elapsed < END ? { from: STEERS[(turn + count - 1) % count]!, elapsed } : null };
}
