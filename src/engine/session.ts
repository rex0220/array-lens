// 記録と、その上の移動（設計書 3.8）。操作のたびに新しい値を返し、元の `Session` は書き換えない。
import { frozen } from './frozen';
import { atFar, isSamePhase, ratioOf, type Setting, type State, type Steer } from './setting';
import { advance, checked, isSameState, switchTo, withActive, withSetting } from './state';
import { TICKS_PER_PERIOD } from './units';

/** 古い順の記録と、いまの位置。`states[position]` が、いまの状態 */
interface Trail {
  readonly states: readonly State[];
  readonly position: number;
}

export interface Session extends Trail {
  /** 実験の初めの状態。`reset` で戻る所 */
  readonly start: State;
  /** 続いているドラッグか再生。画面が付けた番号と、始めたときの記録 */
  readonly gesture: { readonly id: number; readonly from: Trail } | null;
}

/** `Step` の区間（STP-01） */
export type StepUnit = 'element' | 'sixteenth' | 'period';

/** 動けなければ、理由を返す。元の `Session` は、そのまま使える */
export type Move<Reason extends string> = { readonly ok: true; readonly session: Session } | { readonly ok: false; readonly reason: Reason };

/** 向きの切り替えを、始められない理由（PHY-08） */
export type SwitchRefusal = 'switching' | 'frequency' | 'focus' | 'not-all-active' | 'same-phase';

/** 記録の上限。いちばん長い切り替えを、1/16 周期ずつ進めても戻れる（設計書 3.8） */
const LIMIT = 500;

const refused = <Reason extends string>(reason: Reason): Move<Reason> => frozen({ ok: false, reason });
const moved = (session: Session): Move<never> => frozen({ ok: true, session });
const movedTo = (session: Session, position: number): Session => frozen({ ...session, position, gesture: null });

/**
 * state から始める。start は `reset` で戻る所で、共有 URL から途中の状態を開くときだけ、別に渡す（設計書 AD-22）。
 * 渡した値は、検査して写す。後で書き換えても、記録は変わらない（ENG-05）
 */
export function openSession(state: State, start = state): Session {
  return frozen({ start: checked(start), states: [checked(state)], position: 0, gesture: null });
}

/** いまの状態 */
export const currentOf = ({ states, position }: Trail): State => states[position] as State;

/** ドラッグや再生を始めたときの記録。同じ番号の操作が続いているのでなければ、いまの記録 */
const baseOf = ({ gesture, states, position }: Session, id: number | null): Trail => (gesture !== null && gesture.id === id ? gesture.from : { states, position });

/** 記録を足す。いまより後の記録は捨てる（STP-03）。同じ番号の操作が続いていれば、いまの記録を置き換える（STP-02） */
function recorded(session: Session, next: State, id: number | null): Session {
  if (isSameState(currentOf(session), next)) return session;
  const from = baseOf(session, id);
  const gesture = id === null ? null : { id, from };
  // ドラッグや再生で元の状態に戻ったら、始める前の記録に、すべて戻す。同じ状態が並ぶと、`Step Back` で何も変わらない
  if (isSameState(currentOf(from), next)) return frozen({ start: session.start, ...from, gesture });
  const states = [...from.states.slice(0, from.position + 1), next].slice(-LIMIT);
  return frozen({ start: session.start, states, position: states.length - 1, gesture });
}

/** 1 区間進む（STP-01）。過去の位置で前と同じ `Step` をしたら、後の記録を残す（STP-03） */
export function step(session: Session, unit: StepUnit): Move<'all-active' | 'not-switching'> {
  const state = currentOf(session);
  if (unit === 'element' && state.active === state.setting.elements) return refused('all-active');
  if (unit === 'period' && state.switching === null) return refused('not-switching');
  const next = unit === 'element' ? withActive(state, state.active + 1) : advance(state, unit === 'period' ? TICKS_PER_PERIOD : TICKS_PER_PERIOD / 16);
  const after = session.states[session.position + 1];
  return moved(after !== undefined && isSameState(after, next) ? movedTo(session, session.position + 1) : recorded(session, next, null));
}

/**
 * 再生で、ticks 目盛り進める。止めるまでを 1 件とし、切り替えの間は、経過が 1 周期の倍数になる所で分ける（STP-02）。
 * ドラッグしながらの再生では、ドラッグと同じ番号を渡す。
 */
export function play(session: Session, ticks: number, gesture: number): Session {
  const state = currentOf(session);
  const next = advance(state, ticks); // 使えない目盛りは、分ける前に、ここで例外になる
  const { switching } = state;
  const toCut = TICKS_PER_PERIOD - ((switching?.elapsed ?? 0) % TICKS_PER_PERIOD);
  if (switching === null || ticks < toCut) return recorded(session, next, gesture);
  const cut = recorded(session, advance(state, toCut), gesture);
  // 切り替えが終わっていれば、そこからは止めるまでを、同じ 1 件にする
  return play(currentOf(cut).switching === null ? cut : movedTo(cut, cut.position), ticks - toCut, gesture);
}

/** 1 つ前の記録へ戻る（STP-02） */
export const stepBack = (session: Session): Move<'at-start'> => (session.position === 0 ? refused('at-start') : moved(movedTo(session, session.position - 1)));

/** 記録の中の位置へ移る */
export function seek(session: Session, position: number): Session {
  if (!Number.isInteger(position) || position < 0 || position >= session.states.length) throw new RangeError(`無い記録: ${position}`);
  return movedTo(session, position + 0); // -0 を 0 にそろえる
}

/** 設定を変える。ドラッグの間は、出している素子の数を、始めた所から決め、途中で通った値によらないようにする */
export function changeSetting(session: Session, setting: Setting, gesture: number | null = null): Session {
  const base = currentOf(baseOf(session, gesture));
  return recorded(session, withSetting({ ...currentOf(session), setting: base.setting, active: base.active }, setting), gesture);
}

/** 出している素子の数を変える（DEF-04） */
export const changeActive = (session: Session, active: number, gesture: number | null = null): Session => recorded(session, withActive(currentOf(session), active), gesture);

/** 向きの切り替えを始める（PHY-08）。続けては始められず、素子を全部出していなければ始められない */
export function startSwitch(session: Session, steer: Steer): Move<SwitchRefusal> {
  const state = currentOf(session);
  const { setting } = withSetting(state, { ...atFar(state.setting), steer }); // 使えない向きは、ここで例外になる
  if (state.switching !== null) return refused('switching');
  if (ratioOf(setting) !== 1) return refused('frequency');
  if (state.setting.focus !== undefined) return refused('focus');
  if (state.active < setting.elements) return refused('not-all-active');
  if (isSamePhase(setting.spacing, state.setting.steer, steer)) return refused('same-phase');
  return moved(recorded(session, switchTo(state, steer), null));
}

/** 実験の初めの状態に戻る。これも 1 件の記録なので、`stepBack` で取り消せる（STP-04） */
export const reset = (session: Session): Session => recorded(session, session.start, null);
