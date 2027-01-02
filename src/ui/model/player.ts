// 再生と操作（STP-01〜04、UI-06、docs/architecture.md 4.4）。見え方と、切り替える先の角度は、画面の側に持つ。
// React と DOM は使わない。過ぎた時間は、外から受け取る。
import { atFar, atOriginal, changeActive, changeSetting, currentOf, openSession, play, RANGES, ratioOf, readingOf, reset, type Session, type Setting, startSwitch, type State, step, stepBack, type StepUnit, type SwitchRefusal } from '../../engine';
import { type ExperimentId, EXPERIMENTS } from '../../samples';
import { createClock } from './clock';

/** 1 秒に動かす周期の数。もとの周波数の周期で数える。1 より速くすると、点滅が速くなりすぎる（AD-19・32） */
export const SPEEDS = [0.25, 0.5, 1] as const;
export type Speed = (typeof SPEEDS)[number];

export const UNITS = ['element', 'sixteenth', 'period'] as const satisfies readonly StepUnit[];

/** 設定を変えるスライダー。「周波数」と「端の強さ」は、操作の欄でなく、値の欄にある（6.6・7.6） */
export const SLIDERS = ['angle', 'phase', 'spacing', 'elements', 'active'] as const;
export type SliderKey = (typeof SLIDERS)[number] | 'frequency' | 'edge' | 'focus';

/** 「集める距離」のつまみの、右の端。「遠く」を表す */
export const FAR = RANGES.focus.max + RANGES.focus.step;
/** 集められないわけ（UI-23）。周波数がもとと違うか、位相差で向きを決めている */
export type FocusRefusal = 'frequency' | 'phase';

export interface Player {
  readonly experiment: ExperimentId;
  readonly session: Session;
  /** いまの状態 */
  readonly state: State;
  readonly isRunning: boolean;
  /** 実験か URL を開いた回数と、設定が変わった回数の合計。同じ設定に戻しても、元の数には戻らない */
  readonly changes: number;
  /** いまの再生の番号。動かし始めるたびに替わる。止まっていれば `null` */
  readonly running: number | null;
  /** `reset` をしても、何も変わらないか */
  readonly isAtStart: boolean;
  readonly speed: Speed;
  readonly unit: StepUnit;

  run(): void;
  /** 止める。ページを離れるときにも呼ぶ */
  pause(): void;
  step(): void;
  stepBack(): void;
  reset(): void;
  /** 「1 個から」。波を出す素子を 1 個に戻す */
  startAtOne(): void;
  /** 「全部出す」。波を出す素子を全部にする。動いていれば、動いたままにする */
  startAll(): void;
  /** 「0% に戻す」。周波数を、もとに戻す。動いていれば、動いたままにする */
  restoreFrequency(): void;
  /** 「100% に戻す」。どの素子も、同じ強さに戻す。動いていれば、動いたままにする */
  restoreEdge(): void;
  /** 「遠くに戻す」。動いていれば、動いたままにする */
  restoreFar(): void;
  /** 「目標の角度で決める」。ビームがあれば、動かさずに、いちばん近い 1° ごとの角度で決め直す。無いか、2 つなら 0°。動いていれば、動いたままにする */
  steerByAngle(): void;
  /** 集められないわけ。2 つとも当てはまることもある。空なら、集められる */
  whyNotFocus(): readonly FocusRefusal[];
  /** 「切り替えて動かす」。角度 angle への切り替えを始めて、動かす（UI-10） */
  switchTo(angle: number): void;
  /** `switchTo` ができないわけ。できるなら `null` */
  whyNotSwitch(angle: number): SwitchRefusal | null;
  /** 実験を開く。at は、共有 URL か、実験の初めの見え方（5.3）の、状態と 1 区間。`reset` では、実験の初めに戻る（STP-04） */
  open(experiment: ExperimentId, at?: { readonly state: State; readonly unit: StepUnit }): void;
  setSpeed(speed: Speed): void;
  setUnit(unit: StepUnit): void;

  /** スライダーを、指・マウス・キーで押した。離すまでの変更を 1 件にまとめる（AD-25） */
  hold(key: SliderKey): void;
  /** スライダーの値が変わった。範囲と刻みに合う値だけを渡す */
  slide(key: SliderKey, value: number): void;
  /** スライダーを離した */
  release(key: SliderKey): void;

  /** 前の描き替えから過ぎた時間（ミリ秒）だけ進める */
  advance(milliseconds: number): void;
}

const EXPERIMENT_STATES = new Map(EXPERIMENTS.map(({ id, state }) => [id, state]));
function opened(experiment: ExperimentId, state?: State): Session {
  const start = EXPERIMENT_STATES.get(experiment)!;
  return openSession(state ?? start, start);
}

/** スライダーの値を、設定に入れる */
function settingWith(setting: Setting, key: Exclude<SliderKey, 'active'>, value: number): Setting {
  if (key === 'angle') return { ...setting, steer: { by: 'angle', angle: value } };
  if (key === 'phase') return { ...setting, steer: { by: 'phase', phase: value } };
  if (key === 'focus' && value === FAR) return atFar(setting);
  return { ...setting, [key]: value };
}

export function createPlayer(first: ExperimentId): Player {
  let experiment = first;
  let session = opened(first);
  let speed: Speed = 1;
  let unit: StepUnit = 'sixteenth';
  /** 最後に付けた、再生とドラッグの番号（3.8） */
  let number = 0;
  let running: number | null = null;
  let changes = 0;
  const clock = createClock();
  /** 続いているドラッグ。番号は、値が初めて変わったときに付ける */
  let drag: { readonly key: SliderKey; id: number | null } | null = null;
  /** 押したまま、まだ離していないスライダー */
  const pressed = new Set<SliderKey>();

  /** 記録を替える。どの操作も、ここを通る。isFresh は、切り替えの間なら 1 区間を「1 周期」にする操作（4.4 の表） */
  function put(next: Session, isFresh = false): void {
    const [before, after] = [currentOf(session).setting, currentOf(next).setting];
    if (before !== after && JSON.stringify(before) !== JSON.stringify(after)) changes += 1;
    session = next;
    const isSwitching = currentOf(next).switching !== null;
    if (isFresh && isSwitching) unit = 'period';
    else if (!isSwitching && unit === 'period') unit = 'sixteenth';
  }
  /** ドラッグを終えて、止める。スライダーのほかの、記録か動きを変える操作は、どれもドラッグを終わらせる（AD-25） */
  function halt(): void {
    drag = null;
    running = null;
    clock.clear();
  }
  /** 新しい番号で動かし始める。止めるまでが 1 件になる（3.8） */
  function begin(): void {
    halt();
    running = number += 1;
  }
  function whyNotFocus(): readonly FocusRefusal[] {
    const { setting } = currentOf(session); // 切り替えの間は、後の設定。動かすと、切り替えを終えて集める（P109）
    return [...(ratioOf(setting) === 1 ? [] : (['frequency'] as const)), ...(setting.steer.by === 'angle' ? [] : (['phase'] as const))];
  }
  /** いまの設定では、動かせないつまみか（DEF-07、UI-23）。見た目だけに任せず、ここでも止める */
  const isBlocked = (key: SliderKey): boolean => (key === 'focus' ? whyNotFocus().length > 0 : (key === 'phase' || key === 'frequency') && currentOf(session).setting.focus !== undefined);
  const switched = (angle: number) => startSwitch(session, { by: 'angle', angle });
  const slid = (key: SliderKey, value: number, id: number | null): Session =>
    key === 'active' ? changeActive(session, value, id) : changeSetting(session, settingWith(currentOf(session).setting, key, value), id);

  put(session, true);
  return {
    get experiment() { return experiment; },
    get session() { return session; },
    get state() { return currentOf(session); },
    get isRunning() { return running !== null; },
    get changes() { return changes; },
    get running() { return running; },
    get isAtStart() { return running === null && reset(session) === session; },
    get speed() { return speed; },
    get unit() { return unit; },

    run: begin,
    pause: halt,
    step() {
      halt();
      const move = step(session, unit);
      if (move.ok) put(move.session);
    },
    stepBack() {
      halt();
      const move = stepBack(session);
      if (move.ok) put(move.session);
    },
    reset() {
      halt();
      put(reset(session), true);
    },
    startAtOne() {
      halt();
      put(changeActive(session, 1));
    },
    startAll() {
      drag = null;
      put(changeActive(session, currentOf(session).setting.elements));
    },
    restoreFrequency() {
      drag = null;
      put(changeSetting(session, { ...currentOf(session).setting, frequency: 0 }));
    },
    restoreEdge() {
      drag = null;
      put(changeSetting(session, { ...currentOf(session).setting, edge: 100 }));
    },
    restoreFar() {
      drag = null;
      put(changeSetting(session, atFar(currentOf(session).setting)));
    },
    steerByAngle() {
      drag = null;
      const { setting } = currentOf(session);
      const { main } = readingOf({ setting: atOriginal(setting), active: setting.elements }); // 周波数を変えている間も、位相差が変わらない角度にする
      const { min, max } = RANGES.angle;
      const angle = main.length === 1 ? Math.round(Math.max(min, Math.min(max, main[0]!))) + 0 : 0; // -0 を 0 にそろえる
      put(changeSetting(session, { ...setting, steer: { by: 'angle', angle } }));
    },
    whyNotFocus,
    switchTo(angle) {
      const move = switched(angle);
      if (!move.ok) return;
      put(move.session, true);
      begin();
    },
    whyNotSwitch(angle) {
      const move = switched(angle);
      return move.ok ? null : move.reason;
    },
    open(next, at) {
      halt();
      experiment = next;
      changes += 1;
      put(opened(next, at?.state), true);
      if (at !== undefined) unit = at.unit;
    },
    setSpeed: (next) => void (speed = next),
    setUnit(next) {
      if (next !== 'period' || currentOf(session).switching !== null) unit = next;
    },

    hold(key) {
      pressed.add(key);
      drag ??= { key, id: null };
    },
    slide(key, value) {
      if (isBlocked(key)) return;
      if (drag?.key === key) {
        drag.id ??= number += 1;
        put(slid(key, value, drag.id));
      } else if (drag === null && !pressed.has(key)) {
        put(slid(key, value, null)); // 押しもキーも無しに変わった。その 1 回を 1 件とする
      }
      // ほかのスライダーが先に動いているか、ほかの操作で終わった後に押さえたままなら、何も変えない
    },
    release(key) {
      pressed.delete(key);
      if (drag?.key === key) drag = null;
    },

    advance(milliseconds) {
      if (running === null) return;
      // 1 周期が 1/r 倍の長さになるので、1 秒の周期の数を r 倍にする。波の山が進む速さは変わらない（UI-18、AD-32）
      const ticks = clock.ticksFor(milliseconds, speed * ratioOf(currentOf(session).setting));
      if (ticks > 0) put(play(session, ticks, drag?.id ?? running));
    },
  };
}
