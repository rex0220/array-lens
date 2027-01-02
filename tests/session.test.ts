import { describe, expect, it } from 'vitest';
import {
  atFar,
  atOriginal,
  changeActive,
  changeSetting,
  currentOf,
  emissionsOf,
  fieldAt,
  type Move,
  openSession,
  parseState,
  play,
  reset,
  seek,
  type Session,
  type Setting,
  STANDARD,
  startSwitch,
  type State,
  step,
  stepBack,
  type Steer,
  type StepUnit,
} from '../src/engine';

const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const phase = (value: number): Steer => ({ by: 'phase', phase: value });
const setting = (changes: Partial<Setting>): Setting => ({ ...STANDARD.setting, ...changes });
const state = (changes: Partial<State>): State => ({ ...STANDARD, ...changes });

/** 動けたときの、後の `Session` */
function done(move: Move<string>): Session {
  if (!move.ok) throw new Error(`動けない: ${move.reason}`);
  return move.session;
}
const repeat = (session: Session, times: number, act: (session: Session) => Session): Session => (times === 0 ? session : repeat(act(session), times - 1, act));
const back = (session: Session): Session => done(stepBack(session));
const spacings = ({ states }: Session): number[] => states.map((each) => each.setting.spacing);
const actives = ({ states }: Session): number[] => states.map(({ active }) => active);
/** 切り替えの経過の並び。切り替えの間でなければ `null` */
const elapsed = ({ states }: Session): (number | null)[] => states.map(({ switching }) => switching?.elapsed ?? null);

const FRONT = openSession(STANDARD);
const SWITCHING = done(startSwitch(FRONT, angle(30)));

describe('Step（STP-01）', () => {
  it('素子を 1 つ足す。時刻は変えない。全部出したら、進まない', () => {
    const one = openSession(state({ active: 1, tick: 7 }));
    const all = repeat(one, 7, (session) => done(step(session, 'element')));
    expect(all.states).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((active) => state({ active, tick: 7 })));
    expect(step(all, 'element')).toEqual({ ok: false, reason: 'all-active' });
  });

  it('1/16 周期は 4 目盛り', () => {
    expect(currentOf(done(step(FRONT, 'sixteenth')))).toEqual(state({ tick: 4 }));
    expect(currentOf(done(step(SWITCHING, 'sixteenth')))).toEqual({ ...currentOf(SWITCHING), tick: 4, switching: { from: angle(0), elapsed: 4 } });
  });

  it('1 周期は、切り替えの間だけ進める', () => {
    expect(step(FRONT, 'period')).toEqual({ ok: false, reason: 'not-switching' });
    expect(currentOf(done(step(SWITCHING, 'period')))).toEqual({ ...currentOf(SWITCHING), switching: { from: angle(0), elapsed: 64 } });
    const last = repeat(SWITCHING, 26, (session) => done(step(session, 'period'))); // 25.2 周期で終わる
    expect(elapsed(last).slice(-3)).toEqual([24 * 64, 25 * 64, null]);
    expect(step(last, 'period')).toEqual({ ok: false, reason: 'not-switching' });
  });
});

describe('Step Back と、位置の移動（STP-02、TST-02）', () => {
  it.each<[StepUnit, Session]>([
    ['element', openSession(state({ active: 3, tick: 5 }))],
    ['sixteenth', openSession(state({ tick: 62 }))],
    ['sixteenth', SWITCHING],
    ['period', SWITCHING],
  ])('%s の後に戻すと、すべての値が元と同じ', (unit, session) => {
    const returned = back(done(step(session, unit)));
    expect(currentOf(returned)).toEqual(currentOf(session));
    expect(returned.position).toBe(session.position);
  });

  it('設定の変更と、切り替えの始まりも、1 件ずつ戻せる。先頭からは戻れない', () => {
    const spaced = changeSetting(changeActive(FRONT, 3), setting({ spacing: 0.7 }));
    const changed = done(startSwitch(changeActive(spaced, 8), phase(-40)));
    expect(changed.position).toBe(4);
    expect(currentOf(back(changed))).toEqual(state({ setting: setting({ spacing: 0.7 }) }));
    expect(currentOf(repeat(changed, 2, back))).toEqual(state({ active: 3, setting: setting({ spacing: 0.7 }) }));
    expect(currentOf(repeat(changed, 3, back))).toEqual(state({ active: 3 }));
    expect(repeat(changed, 4, back)).toEqual({ ...changed, position: 0 }); // 後の記録は残っている
    expect(stepBack(repeat(changed, 4, back))).toEqual({ ok: false, reason: 'at-start' });
  });

  it('記録の中の、どの位置へも移れる。無い位置は例外', () => {
    const session = repeat(FRONT, 3, (each) => done(step(each, 'sixteenth')));
    expect([0, 2, 3].map((position) => currentOf(seek(session, position)).tick)).toEqual([0, 8, 12]);
    expect(seek(seek(session, 0), 3)).toEqual(session);
    expect(Object.is(seek(session, -0).position, 0)).toBe(true);
    for (const position of [-1, 4, 0.5, Number.NaN]) expect(() => seek(session, position)).toThrow(RangeError);
  });
});

describe('過去の位置での操作（STP-03）', () => {
  const session = repeat(openSession(state({ active: 1 })), 4, (each) => done(step(each, 'element')));
  const past = seek(session, 1);

  it('前と同じ Step なら、後の記録を残して進む', () => {
    expect(done(step(past, 'element'))).toEqual({ ...session, position: 2 });
  });

  it('前と違う Step なら、後の記録を捨てる', () => {
    expect(done(step(past, 'sixteenth')).states).toEqual([state({ active: 1 }), state({ active: 2 }), state({ active: 2, tick: 4 })]);
  });

  it('ほかの操作は、次の記録と同じ状態になるときも、後の記録を捨てる', () => {
    expect(actives(changeActive(past, 3))).toEqual([1, 2, 3]);
    expect(actives(changeActive(past, 6))).toEqual([1, 2, 6]);
    expect(spacings(changeSetting(past, setting({ spacing: 0.6 })))).toEqual([0.5, 0.5, 0.6]);
    expect(reset(past).states).toHaveLength(3);
    const waves = seek(repeat(FRONT, 3, (each) => done(step(each, 'sixteenth'))), 1);
    expect(done(startSwitch(waves, angle(10))).states).toHaveLength(3);
    expect(play(waves, 4, 1).states.map(({ tick }) => tick)).toEqual([0, 4, 8]);
  });

  it('何も変わらない操作では、記録も、後の記録も変わらない', () => {
    expect(changeActive(past, 2)).toBe(past);
    expect(changeSetting(past, setting({}))).toBe(past);
    expect(play(past, 0, 1)).toBe(past);
    expect(play(past, 64, 1)).toBe(past); // 落ち着いた波は、1 周期で元に戻る
    expect(reset(seek(session, 0))).toEqual(seek(session, 0));
  });
});

describe('ドラッグを 1 件にまとめる（STP-02）', () => {
  const drag = (session: Session, values: readonly number[], gesture: number): Session =>
    values.reduce((each, spacing) => changeSetting(each, { ...currentOf(each).setting, spacing }, gesture), session);

  it('同じ番号なら 1 件、違う番号や、番号が無ければ、別の 1 件', () => {
    const twice = drag(drag(FRONT, [0.51, 0.55, 0.6], 1), [0.61, 0.7], 2);
    expect(spacings(twice)).toEqual([0.5, 0.6, 0.7]);
    expect(currentOf(back(twice))).toEqual(state({ setting: setting({ spacing: 0.6 }) }));
    expect(spacings(changeSetting(twice, setting({ spacing: 0.8 })))).toEqual([0.5, 0.6, 0.7, 0.8]);
    expect(spacings(changeSetting(changeSetting(FRONT, setting({ spacing: 0.8 })), setting({ spacing: 0.9 })))).toEqual([0.5, 0.8, 0.9]);
    expect(actives([7, 6, 5].reduce((each, active) => changeActive(each, active, 3), FRONT))).toEqual([8, 5]);
  });

  it('元の値に戻ったら、記録を残さない。そのまま続けても、始めた所の記録は変わらない', () => {
    const start = changeSetting(FRONT, setting({ spacing: 0.6 }));
    const returned = drag(start, [0.7, 0.6], 1);
    expect([spacings(returned), returned.position]).toEqual([[0.5, 0.6], 1]);
    expect(spacings(drag(returned, [0.8, 0.9], 1))).toEqual([0.5, 0.6, 0.9]);
  });

  it('過去の位置や、上限の所で始めても、元の値に戻れば、始める前の記録にすべて戻る', () => {
    const steps = (count: number): Session => repeat(FRONT, count, (each) => done(step(each, 'sixteenth')));
    for (const start of [seek(steps(5), 2), steps(499)]) {
      const moved = drag(start, [0.6, 0.7], 1);
      expect(moved.states).not.toEqual(start.states);
      const returned = drag(moved, [0.5], 1);
      expect([returned.states, returned.position]).toEqual([start.states, start.position]);
      expect(drag(returned, [0.7], 1)).toEqual(moved);
    }
  });

  it('過去の位置から始めたら、後の記録を捨てて、1 件にまとめる', () => {
    const past = seek(drag(drag(FRONT, [0.6], 1), [0.7], 2), 0);
    expect(spacings(drag(past, [0.6, 0.65, 0.68], 3))).toEqual([0.5, 0.68]);
  });

  it('間に、戻る・移る・ほかの操作が入ったら、同じ番号でも、新しい 1 件', () => {
    const one = drag(FRONT, [0.6], 1);
    expect(spacings(drag(seek(one, 1), [0.7], 1))).toEqual([0.5, 0.6, 0.7]);
    expect(spacings(drag(done(step(one, 'sixteenth')), [0.7], 1))).toEqual([0.5, 0.6, 0.6, 0.7]);
    const two = drag(one, [0.7], 2);
    expect(spacings(drag(back(two), [0.8], 2))).toEqual([0.5, 0.6, 0.8]);
  });

  it('出している素子の数は、始めた所から決まり、途中で通った値によらない（DEF-04）', () => {
    const through = (active: number, values: readonly number[]): number =>
      currentOf(values.reduce((each, elements) => changeSetting(each, setting({ elements }), 1), openSession(state({ active })))).active;
    expect([through(6, [7, 4, 8]), through(6, [4, 2, 10]), through(6, [4]), through(8, [4, 2, 10])]).toEqual([6, 6, 4, 10]);
  });

  it('切り替えの間に設定を変えると、切り替えは終わる。元の値に戻しても、終わったまま（PHY-08）', () => {
    const middle = play(SWITCHING, 100, 1);
    const settled = state({ setting: setting({ steer: angle(30) }), tick: 36 });
    const turned = [31, 30].reduce((each, value) => changeSetting(each, setting({ steer: angle(value) }), 2), middle);
    expect(currentOf(turned)).toEqual(settled);
    expect(currentOf(back(turned))).toEqual({ ...settled, switching: { from: angle(0), elapsed: 100 } });
    expect(changeSetting(middle, setting({ steer: angle(30) }), 2)).toBe(middle);
  });
});

describe('端の強さを変える（DEF-06、STP-01・02・04、PHY-08、TST-06）', () => {
  const taper = (session: Session, edge: number, gesture: number | null = null): Session => changeSetting(session, { ...currentOf(session).setting, edge }, gesture);
  const edges = ({ states }: Session): (number | undefined)[] => states.map((each) => each.setting.edge);

  it('1 回の変更も、ドラッグも、1 件の記録になり、Step Back で戻る。100% まで戻したドラッグは、記録を増やさない', () => {
    const once = taper(FRONT, 40);
    expect(once.states).toEqual([STANDARD, state({ setting: setting({ edge: 40 }) })]);
    expect(currentOf(back(once))).toEqual(STANDARD);
    const dragged = [41, 60, 20].reduce((each, value) => taper(each, value, 1), once);
    expect(edges(dragged)).toEqual([undefined, 40, 20]);
    expect(currentOf(back(dragged))).toEqual(currentOf(once));
    const start = changeSetting(FRONT, setting({ spacing: 0.6 }));
    const returned = [99, 30, 100].reduce((each, value) => taper(each, value, 1), start);
    expect([returned.states, returned.position]).toEqual([start.states, start.position]);
  });

  it('Step は、端の強さを変えずに進む。Reset で 100% に戻り、それも Step Back で取り消せる', () => {
    const one = taper(changeActive(FRONT, 1), 40);
    const moved = done(step(done(step(one, 'element')), 'sixteenth'));
    expect(currentOf(moved)).toEqual(state({ active: 2, tick: 4, setting: setting({ edge: 40 }) }));
    const again = reset(moved);
    expect([currentOf(again), currentOf(back(again))]).toEqual([STANDARD, currentOf(moved)]);
    expect(currentOf(play(one, 9, 1)).setting.edge).toBe(40);
  });

  it('端を弱めたままでも、切り替えを始めて、終えられる。前・途中・後のどこでも、端の強さは同じ（P61）', () => {
    const begun = done(startSwitch(taper(FRONT, 40), angle(30)));
    const middle = done(step(begun, 'period'));
    const ended = play(middle, 1700, 3);
    expect([begun, middle, ended].map((each) => currentOf(each).switching?.elapsed ?? null)).toEqual([0, 64, null]);
    expect([begun, middle, ended].map((each) => currentOf(each).setting)).toEqual(Array.from({ length: 3 }, () => setting({ steer: angle(30), edge: 40 })));
    const { before, now } = emissionsOf(currentOf(middle));
    expect([before?.setting, now.setting]).toEqual([setting({ edge: 40 }), setting({ steer: angle(30), edge: 40 })]);
  });

  it('切り替えの途中で変えると、切り替えが終わる。Step Back で、途中に戻る', () => {
    const middle = done(step(SWITCHING, 'period'));
    const changed = taper(middle, 70);
    expect([elapsed(changed), edges(changed).at(-1)]).toEqual([[null, 0, 64, null], 70]);
    expect(currentOf(back(changed))).toEqual(currentOf(middle));
  });

  it('使えない端の強さは、呼ぶ側の誤りなので例外（DEF-01）', () => {
    for (const edge of [19, 101, 0.5]) expect(() => taper(FRONT, edge)).toThrow(RangeError);
  });
});

describe('集める距離を変える（DEF-07、STP-01・02・04、PHY-08、TST-08）', () => {
  /** null は「遠く」 */
  const gather = (session: Session, focus: number | null, gesture: number | null = null): Session => {
    const far = atFar(currentOf(session).setting);
    return changeSetting(session, focus === null ? far : { ...far, focus }, gesture);
  };
  const distances = ({ states }: Session): (number | undefined)[] => states.map((each) => each.setting.focus);

  it('1 回の変更も、ドラッグも、1 件の記録になり、Step Back で戻る。「遠く」まで戻したドラッグは、記録を増やさない', () => {
    const once = gather(FRONT, 8);
    expect(once.states).toEqual([STANDARD, state({ setting: setting({ focus: 8 }) })]);
    expect(currentOf(back(once))).toEqual(STANDARD);
    const dragged = [9, 20, 5].reduce((each, value) => gather(each, value, 1), once);
    expect(distances(dragged)).toEqual([undefined, 8, 5]);
    expect(currentOf(back(dragged))).toEqual(currentOf(once));
    const start = changeSetting(FRONT, setting({ spacing: 0.6 }));
    const returned = [20, 7, null].reduce<Session>((each, value) => gather(each, value, 1), start);
    expect([returned.states, returned.position]).toEqual([start.states, start.position]);
  });

  it('「遠くに戻す」も 1 件で、Step Back で、集めた状態に戻る。ほかの設定は変わらない', () => {
    const focused = gather(changeSetting(FRONT, setting({ steer: angle(30), edge: 40 })), 8);
    const far = gather(focused, null);
    expect([distances(far), currentOf(far).setting]).toEqual([[undefined, undefined, 8, undefined], setting({ steer: angle(30), edge: 40 })]);
    expect(currentOf(back(far))).toEqual(currentOf(focused));
  });

  it('Step は、集める距離を変えずに進む。素子を 1 つずつ足した最後は、初めから全部出した状態と同じ。Reset で「遠く」に戻り、それも取り消せる', () => {
    const one = gather(changeActive(FRONT, 1), 8);
    const moved = done(step(done(step(one, 'element')), 'sixteenth'));
    expect(currentOf(moved)).toEqual(state({ active: 2, tick: 4, setting: setting({ focus: 8 }) }));
    expect(currentOf(repeat(one, 7, (each) => done(step(each, 'element'))))).toEqual(currentOf(gather(FRONT, 8)));
    const again = reset(moved);
    expect([currentOf(again), currentOf(back(again))]).toEqual([STANDARD, currentOf(moved)]);
    expect(currentOf(play(one, 9, 1)).setting.focus).toBe(8);
  });

  it('切り替えの途中で変えると、1 件の記録で、切り替えを終えて集まる。Step Back で、途中に戻る（P109、5A-07）', () => {
    const middle = done(step(SWITCHING, 'period'));
    const changed = gather(middle, 8);
    expect([elapsed(changed), distances(changed)]).toEqual([[null, 0, 64, null], [undefined, undefined, undefined, 8]]);
    expect(currentOf(back(changed))).toEqual(currentOf(middle));
    expect(currentOf(back(changed)).switching).toEqual({ from: angle(0), elapsed: 64 });
    // ドラッグでも 1 件。「遠く」まで戻しても、切り替えは終わったまま（P55 と同じ）
    const returned = [20, 8, null].reduce<Session>((each, value) => gather(each, value, 1), middle);
    expect([elapsed(returned), distances(returned).every((value) => value === undefined)]).toEqual([[null, 0, 64, null], true]);
  });

  it('集めている間は、切り替えを始められない。わけは、切り替え中 → 周波数 → 集めている → 素子の一部だけ → 同じ位相差の順に見る', () => {
    const reasonOf = (session: Session, steer: Steer): string | null => {
      const move = startSwitch(session, steer);
      return move.ok ? null : move.reason;
    };
    const focused = gather(FRONT, 8);
    expect([reasonOf(focused, angle(30)), reasonOf(gather(changeActive(FRONT, 3), 8), angle(0)), reasonOf(focused, angle(0)), reasonOf(focused, phase(90))]).toEqual(['focus', 'focus', 'focus', 'focus']); // 位相差で渡しても、例外にしない
    expect(reasonOf(gather(focused, null), angle(30))).toBeNull(); // 遠くに戻せば、始められる
    expect(() => startSwitch(focused, angle(61))).toThrow(RangeError);
    // 間隔 1 の ±30° は、遠くでは同じ波。集めている間は、そのわけにしない（5A-05）
    expect(reasonOf(changeSetting(FRONT, setting({ spacing: 1, steer: angle(30), focus: 4 })), angle(-30))).toBe('focus');
  });

  it('使えない集める距離と、集められない設定は、呼ぶ側の誤りなので例外（DEF-01、P91）', () => {
    for (const focus of [3, 21, 4.5, Number.NaN, Infinity]) expect(() => gather(FRONT, focus)).toThrow(RangeError);
    expect(() => changeSetting(gather(FRONT, 8), { ...setting({ focus: 8 }), frequency: 5 })).toThrow('setting.focus conflict');
    expect(() => changeSetting(gather(FRONT, 8), { ...setting({ focus: 8 }), steer: phase(5) })).toThrow('setting.focus conflict');
    expect(() => gather(changeSetting(FRONT, setting({ steer: phase(5) })), 8)).toThrow('setting.focus conflict');
  });
});

describe('周波数を変える（DEF-05、STP-01・02・04、PHY-08、TST-05）', () => {
  const tune = (session: Session, frequency: number, gesture: number | null = null): Session => changeSetting(session, { ...currentOf(session).setting, frequency }, gesture);
  const frequencies = ({ states }: Session): (number | undefined)[] => states.map((each) => each.setting.frequency);

  it('1 回の変更も、ドラッグも、1 件の記録になり、Step Back で戻る', () => {
    const once = tune(FRONT, 20);
    expect(once.states).toEqual([STANDARD, state({ setting: setting({ frequency: 20 }) })]);
    expect(currentOf(back(once))).toEqual(STANDARD);
    const dragged = [19, 10, -3].reduce((each, value) => tune(each, value, 1), once);
    expect(frequencies(dragged)).toEqual([undefined, 20, -3]);
    expect(currentOf(back(dragged))).toEqual(currentOf(once));
  });

  it('Step は、周波数を変えずに進む。Reset で 0% に戻り、それも Step Back で取り消せる', () => {
    const one = tune(changeActive(FRONT, 1), -20);
    const moved = done(step(done(step(one, 'element')), 'sixteenth'));
    expect(currentOf(moved)).toEqual(state({ active: 2, tick: 4, setting: setting({ frequency: -20 }) }));
    expect(currentOf(back(moved))).toEqual(state({ active: 2, setting: setting({ frequency: -20 }) }));
    const again = reset(moved);
    expect(currentOf(again)).toEqual(STANDARD);
    expect(currentOf(back(again))).toEqual(currentOf(moved));
    expect(currentOf(play(one, 9, 1)).setting.frequency).toBe(-20);
  });

  it('ドラッグして 0% に戻し、状態の全部が、始めたときと同じなら、記録は増えない', () => {
    const start = changeSetting(FRONT, setting({ spacing: 0.6 }));
    const returned = [5, 20, 0].reduce((each, value) => tune(each, value, 1), start);
    expect([returned.states, returned.position]).toEqual([start.states, start.position]);
    expect(tune(start, 0)).toBe(start);
  });

  it('切り替えの間に始めたドラッグでは、切り替えが終わるので、0% に戻しても 1 件増える。Step Back で、途中に戻る（P55）', () => {
    const middle = done(step(SWITCHING, 'period'));
    const returned = [1, 0].reduce((each, value) => tune(each, value, 1), middle);
    expect([elapsed(returned), frequencies(returned).every((value) => value === undefined)]).toEqual([[null, 0, 64, null], true]);
    expect(currentOf(back(returned))).toEqual(currentOf(middle));
  });

  it('0% でない間は、切り替えを始められない。わけは、切り替え中 → 周波数 → 素子の一部だけ → 同じ位相差の順に見る', () => {
    const reasonOf = (session: Session, steer: Steer): string | null => {
      const move = startSwitch(session, steer);
      return move.ok ? null : move.reason;
    };
    const part = changeActive(FRONT, 3);
    expect([reasonOf(tune(part, 1), angle(0)), reasonOf(tune(FRONT, -20), angle(30)), reasonOf(part, angle(0)), reasonOf(FRONT, angle(0))]).toEqual(['frequency', 'frequency', 'not-all-active', 'same-phase']);
    expect(reasonOf(SWITCHING, angle(30))).toBe('switching');
    expect(reasonOf(tune(tune(FRONT, 20), 0), angle(30))).toBeNull(); // 0% に戻せば、始められる
    expect(() => startSwitch(tune(FRONT, 5), angle(61))).toThrow(RangeError);
  });

  it('使えない周波数は、呼ぶ側の誤りなので例外（DEF-01）', () => {
    for (const value of [-21, 21, 0.5, Number.NaN]) expect(() => tune(FRONT, value)).toThrow(RangeError);
  });
});

describe('再生を 1 件にまとめる（STP-02）', () => {
  const playing = (session: Session, times: number, gesture: number, ticks = 1): Session => repeat(session, times, (each) => play(each, ticks, gesture));

  it('止めるまでが 1 件。もう一度始めたら、別の 1 件', () => {
    const twice = playing(playing(FRONT, 30, 1), 7, 2);
    expect(twice.states.map(({ tick }) => tick)).toEqual([0, 30, 37]);
    expect(currentOf(back(twice)).tick).toBe(30);
  });

  it('ちょうど 1 周期で元の図に戻った所では、記録は無い。続ければ、また 1 件', () => {
    const once = playing(changeActive(FRONT, 5), 64, 1);
    expect([actives(once), once.position]).toEqual([[8, 5], 1]);
    expect(playing(once, 3, 1).states.map(({ active, tick }) => [active, tick])).toEqual([[8, 0], [5, 0], [5, 3]]);
  });

  it('切り替えの間は、経過が 1 周期の倍数になる所で分ける。1 コマの目盛りの数によらない', () => {
    const start = done(step(SWITCHING, 'sixteenth')); // 記録は、切り替えの前、0、4
    for (const ticks of [1, 2, 7, 49, 196]) {
      const session = playing(start, 196 / ticks, 1, ticks);
      expect(elapsed(session)).toEqual([null, 0, 4, 64, 128, 192, 200]);
      expect(currentOf(session).tick).toBe(200 % 64);
    }
  });

  it('区切りは、時刻でなく、経過で決まる', () => {
    const late = done(startSwitch(openSession(state({ tick: 40 })), angle(30)));
    expect(elapsed(playing(late, 70, 1))).toEqual([null, 0, 64, 70]);
  });

  it('区切りで止めて、また始めても、余分な記録は無い', () => {
    expect(elapsed(play(play(SWITCHING, 128, 1), 10, 2))).toEqual([null, 0, 64, 128, 138]);
  });

  it('切り替えが終わった後は、止めるまでが、同じ 1 件', () => {
    for (const ticks of [1, 100, 2000]) {
      const session = playing(SWITCHING, 2000 / ticks, 1, ticks);
      expect(elapsed(session)).toEqual([null, ...Array.from({ length: 26 }, (_, period) => period * 64), null]);
      expect(currentOf(session)).toEqual(state({ setting: setting({ steer: angle(30) }), tick: 2000 % 64 }));
    }
  });

  it('再生しながらのドラッグは、同じ番号なら 1 件で、時刻も進む', () => {
    let session = playing(FRONT, 10, 1);
    for (const value of [5, 12, 20]) session = play(changeSetting(session, setting({ steer: angle(value) }), 2), 1, 2);
    session = playing(session, 5, 3);
    expect(session.states).toEqual([STANDARD, state({ tick: 10 }), state({ tick: 13, setting: setting({ steer: angle(20) }) }), state({ tick: 18, setting: setting({ steer: angle(20) }) })]);
  });

  it('どう分けて進めても、記録も位置も同じ（ENG-02）', () => {
    const waves = repeat(FRONT, 4, (each) => done(step(each, 'sixteenth')));
    const periods = repeat(SWITCHING, 4, (each) => done(step(each, 'period')));
    const full = repeat(FRONT, 499, (each) => done(step(each, 'sixteenth')));
    for (const start of [FRONT, seek(waves, 1), seek(waves, 0), full, SWITCHING, seek(periods, 3), play(SWITCHING, 1590, 1)]) {
      for (const total of [1, 63, 64, 65, 128, 200]) {
        const { states, position } = play(start, total, 9);
        for (const parts of [[1, total - 1], [total - 1, 1], Array.from({ length: total }, () => 1)]) {
          const session = parts.reduce((each, ticks) => play(each, ticks, 9), start);
          expect([session.position, JSON.stringify(session.states)]).toEqual([position, JSON.stringify(states)]);
        }
      }
    }
  });

  it('長い時間が一度に来ても、そのまま進める', () => {
    expect(currentOf(play(FRONT, 64e6 + 1, 1)).tick).toBe(1);
    expect(currentOf(play(SWITCHING, 64e6 + 1, 1))).toEqual(state({ setting: setting({ steer: angle(30) }), tick: 1 }));
  });

  it('負の数と、整数でない目盛りは例外', () => {
    for (const session of [FRONT, SWITCHING]) for (const ticks of [-1, 0.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1]) expect(() => play(session, ticks, 1)).toThrow(RangeError);
  });
});

describe('切り替えを始める（PHY-08）', () => {
  it('切り替えの間と、位相差が同じ向きへは、始められない', () => {
    expect(startSwitch(SWITCHING, angle(-20))).toEqual({ ok: false, reason: 'switching' });
    expect([angle(0), phase(0)].map((steer) => startSwitch(FRONT, steer))).toEqual([0, 1].map(() => ({ ok: false, reason: 'same-phase' })));
    const half = openSession(state({ setting: setting({ steer: phase(180) }) }));
    expect(startSwitch(half, phase(-180))).toEqual({ ok: false, reason: 'same-phase' });
  });

  it('素子を全部出していなければ、始められない。始めた瞬間は、図のどの点も変わらない', () => {
    for (const active of [1, 7]) expect(startSwitch(openSession(state({ active })), angle(30))).toEqual({ ok: false, reason: 'not-all-active' });
    for (const [x, y] of [[0, 5], [-7, 12], [13, 20]] as const) expect(fieldAt(currentOf(SWITCHING), x, y)).toEqual(fieldAt(STANDARD, x, y));
    expect(emissionsOf(currentOf(SWITCHING)).before).toEqual(emissionsOf(STANDARD).now);
  });

  it('使えない値は、呼ぶ側の誤りなので例外（DEF-01）', () => {
    for (const session of [FRONT, SWITCHING]) for (const steer of [angle(61), phase(360), angle(0.5)]) expect(() => startSwitch(session, steer)).toThrow(RangeError);
    expect(() => changeSetting(FRONT, setting({ spacing: 0.505 }))).toThrow(RangeError);
    expect(() => changeActive(FRONT, 9)).toThrow(RangeError);
  });
});

describe('Reset（STP-04）', () => {
  it('実験の初めの状態に戻り、Step Back で取り消せる', () => {
    const start = state({ active: 2, setting: setting({ steer: phase(90) }) });
    const session = play(changeSetting(openSession(start), setting({ elements: 5 })), 9, 1);
    const again = reset(session);
    expect([currentOf(again), again.position]).toEqual([start, 3]);
    expect(currentOf(back(again))).toEqual(currentOf(session));
    expect(reset(again)).toBe(again);
  });

  it('途中の状態から開くと、Reset で、別に渡した初めの状態に戻り、Step Back で、開いた状態に戻る（SHR-03、設計書 AD-22）', () => {
    const [middle, start] = [state({ tick: 9, active: 3 }), state({ active: 4, setting: setting({ elements: 4 }) })];
    const opened = openSession(middle, start);
    expect([opened.states, opened.position, opened.start]).toEqual([[middle], 0, start]);
    const again = reset(opened);
    expect([currentOf(again), again.states.length]).toEqual([start, 2]);
    expect(currentOf(back(again))).toEqual(middle);
    expect(() => openSession(middle, state({ active: 9 }))).toThrow('active conflict');
  });
});

describe('記録の上限（STP-03、設計書 3.8）', () => {
  it('500 件を越えたら、古いものから捨てる。それでも Reset で初めに戻れる', () => {
    const start = state({ active: 1 });
    const session = repeat(changeActive(openSession(start), 2), 498, (each) => done(step(each, 'sixteenth')));
    expect([session.states.length, session.states[0]]).toEqual([500, start]);
    const over = done(step(session, 'sixteenth'));
    expect([over.states.length, over.position, over.states[0]]).toEqual([500, 499, state({ active: 2 })]);
    expect(currentOf(reset(over))).toEqual(start);
  });

  it('上限の所で始めたドラッグも、1 件にまとまる', () => {
    const full = repeat(FRONT, 499, (each) => done(step(each, 'sixteenth')));
    const dragged = [0.6, 0.7, 0.8].reduce((each, spacing) => changeSetting(each, setting({ spacing }), 1), full);
    expect([dragged.states.length, ...spacings(dragged).slice(-3)]).toEqual([500, 0.5, 0.5, 0.8]);
    expect(currentOf(back(dragged))).toEqual(currentOf(full));
    expect(dragged.states[0]).toEqual(full.states[1]);
  });

  it('いちばん長い切り替えを 1/16 周期ずつ進めても、切り替えの前まで戻れる', () => {
    const before = openSession(state({ active: 12, setting: setting({ elements: 12, spacing: 1.5 }) }));
    let [session, count] = [done(startSwitch(before, angle(30))), 0];
    for (; currentOf(session).switching !== null; count += 1) session = done(step(session, 'sixteenth'));
    expect(count).toBe(473);
    expect(currentOf(repeat(session, 474, back))).toEqual(currentOf(before));
  });
});

describe('渡した値と、記録の独立（ENG-05、DEF-01）', () => {
  it('渡した値を、外側だけ凍結していても、後で書き換えて、記録を変えることはできない', () => {
    for (const input of [structuredClone(STANDARD), Object.freeze(structuredClone(STANDARD))]) {
      const session = openSession(input);
      (input.setting as { spacing: number }).spacing = 0; // 渡した値は凍結されないので、書き換えられる
      expect([currentOf(session), session.start]).toEqual([STANDARD, STANDARD]);
    }
  });

  it('検査を通らない状態では、開けない', () => {
    expect(() => openSession(state({ active: 9 }))).toThrow('active conflict');
  });
});

describe('どんな順の操作でも（ENG-05、STP-02・03）', () => {
  // 続けて同じ番号になる操作と、ならない操作を混ぜる
  const ACTS: readonly ((session: Session) => Session | Move<string>)[] = [
    (session) => step(session, 'element'),
    (session) => step(session, 'sixteenth'),
    (session) => step(session, 'period'),
    (session) => play(session, 1, 1),
    (session) => play(session, 63, 1),
    (session) => play(session, 1700, 2),
    stepBack,
    (session) => seek(session, 0),
    (session) => changeSetting(session, { ...currentOf(session).setting, elements: 4 }, 1),
    (session) => changeSetting(session, { ...currentOf(session).setting, elements: 8 }, 1),
    (session) => changeActive(session, 3, 3),
    (session) => startSwitch(session, angle(30)),
    reset,
    (session) => changeSetting(session, { ...atFar(currentOf(session).setting), frequency: 5 }, 1), // 集めたままでは、変えられない
    (session) => changeSetting(session, { ...currentOf(session).setting, frequency: 0 }, 1),
    (session) => changeSetting(session, { ...currentOf(session).setting, edge: 40 }, 1),
    (session) => changeSetting(session, { ...atOriginal(currentOf(session).setting), focus: 8 }, 1),
  ];
  /** 記録を足さない操作 */
  const MOVES = new Set([6, 7]);

  it('4 回までの、すべての順で、記録のきまりが成り立つ', () => {
    let count = 0;
    const visit = (session: Session, depth: number): void => {
      const before = JSON.stringify(session);
      ACTS.forEach((act, number) => {
        const result = act(session);
        if ('ok' in result && !result.ok) return;
        const next = 'ok' in result ? result.session : result;
        count += 1;
        const problems = [
          next.position >= 0 && next.position < next.states.length ? '' : '位置が、記録の外',
          next.states.every((each, index) => index === 0 || JSON.stringify(each) !== JSON.stringify(next.states[index - 1])) ? '' : '同じ状態が並ぶ',
          next.states.every((each) => parseState(each).ok) ? '' : '検査を通らない状態',
          [next, next.states, next.gesture ?? next, currentOf(next), currentOf(next).setting].every(Object.isFrozen) ? '' : '凍結していない',
          // ドラッグや再生で元に戻ったときは、始める前の記録がそのまま残る
          MOVES.has(number) || next === session || next.position === next.states.length - 1 || number < 3 || next.states === next.gesture?.from.states ? '' : '後の記録が残っている',
          next.start === session.start ? '' : '初めの状態が変わった',
        ].filter((problem) => problem !== '');
        if (problems.length > 0) throw new Error(`操作 ${number}: ${problems.join('、')} ${JSON.stringify(next)}`);
        if (depth > 1) visit(next, depth - 1);
      });
      if (JSON.stringify(session) !== before) throw new Error('操作の前の Session が変わった');
    };
    for (const active of [6, 8]) visit(openSession(state({ active })), 4);
    expect(count).toBeGreaterThan(20_000);
  });
});
