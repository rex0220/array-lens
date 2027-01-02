import { describe, expect, it } from 'vitest';
import { atFar, STANDARD, type State, type Steer } from '../src/engine';
import { advance, isSameState, switchTo, withActive, withSetting } from '../src/engine/state';

const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const phase = (value: number): Steer => ({ by: 'phase', phase: value });
const SWITCHING = switchTo(STANDARD, angle(30));

describe('時刻を進める（ENG-02、STP-01）', () => {
  it('時刻は 0〜63 で一巡する', () => {
    const at = (ticks: number): number => advance({ ...STANDARD, tick: 60 }, ticks).tick;
    expect([1, 3, 4, 64, 68, 1000].map(at)).toEqual([61, 63, 0, 60, 0, 36]);
  });

  it('分けて進めても、まとめて進めても同じ', () => {
    let state = SWITCHING;
    for (let count = 0; count < 100; count += 1) state = advance(state, 4);
    expect(state).toEqual(advance(SWITCHING, 400));
    expect(state).toEqual({ ...SWITCHING, tick: 16, switching: { from: angle(0), elapsed: 400 } });
  });

  it('いちばん大きい安全な整数だけ進めても、正しい余りになる', () => {
    const { tick } = advance({ ...STANDARD, tick: 2 }, Number.MAX_SAFE_INTEGER);
    expect(tick).toBe(Number((2n + BigInt(Number.MAX_SAFE_INTEGER)) % 64n));
    expect(() => advance(STANDARD, Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
  });

  it('0 目盛りなら、そのまま。負の数と、整数でない数は例外', () => {
    expect(advance(STANDARD, 0)).toBe(STANDARD);
    for (const ticks of [-1, 0.5, Number.NaN, Number.POSITIVE_INFINITY]) expect(() => advance(STANDARD, ticks)).toThrow(RangeError);
  });
});

describe('切り替えの始まりと終わり（PHY-08）', () => {
  it('始めると、いまの向きを前に移し、経過は 0。時刻は変わらない', () => {
    const state = switchTo({ ...STANDARD, tick: 9 }, phase(-90));
    expect(state).toEqual({ setting: { elements: 8, spacing: 0.5, steer: phase(-90) }, active: 8, tick: 9, switching: { from: angle(0), elapsed: 0 } });
  });

  it('新しい波が図の全部に届いたら終わり、後の設定の、落ち着いた状態になる', () => {
    expect(advance(SWITCHING, 1609).switching).toEqual({ from: angle(0), elapsed: 1609 });
    const settled = { setting: { elements: 8, spacing: 0.5, steer: angle(30) }, active: 8, tick: 1610 % 64, switching: null };
    expect(advance(SWITCHING, 1610)).toEqual(settled);
    expect(advance(advance(SWITCHING, 1609), 1)).toEqual(settled);
    expect(advance(SWITCHING, 1610 + 64)).toEqual(settled);
  });

  it('素子を全部出していなければ、始められない', () => {
    for (const active of [1, 7]) expect(() => switchTo({ ...STANDARD, active }, angle(30))).toThrow('active conflict');
  });

  it('周波数がもとと違うと、始められない（PHY-08）', () => {
    expect(() => switchTo({ ...STANDARD, setting: { ...STANDARD.setting, frequency: 5 } }, angle(30))).toThrow('switching conflict');
  });

  it('同じ位相差の向きへは、始められない', () => {
    for (const steer of [angle(0), phase(0)]) expect(() => switchTo(STANDARD, steer)).toThrow('switching.from conflict');
  });
});

describe('設定と素子の数を変える（DEF-04、PHY-07・08）', () => {
  const setting = (changes: Partial<State['setting']>): State['setting'] => ({ ...STANDARD.setting, ...changes });

  it('変えると、切り替えは終わり、時刻は変わらない', () => {
    const middle = advance(SWITCHING, 100);
    expect(withSetting(middle, setting({ spacing: 0.6 }))).toEqual({ setting: setting({ spacing: 0.6 }), active: 8, tick: 36, switching: null });
    expect(withActive(middle, 5)).toEqual({ ...middle, active: 5, switching: null });
  });

  it('いまと同じ値なら、切り替えの途中でも、そのまま', () => {
    const middle = advance(SWITCHING, 100);
    expect(withSetting(middle, { ...middle.setting, steer: angle(30) })).toBe(middle);
    expect(withActive(middle, 8)).toBe(middle);
  });

  it('全部出していたら、素子の数に合わせる。一部だけなら、その数のまま（新しい数は越えない）', () => {
    const activeAfter = (active: number, elements: number): number => withSetting({ ...STANDARD, active }, setting({ elements })).active;
    expect([activeAfter(8, 12), activeAfter(8, 4), activeAfter(3, 12), activeAfter(3, 5), activeAfter(6, 4)]).toEqual([12, 4, 3, 3, 4]);
  });

  it('周波数を変えると、切り替えは終わり、時刻と素子は変わらない。0% を渡すと、書いていない形になる（DEF-05、PHY-08）', () => {
    const middle = advance(SWITCHING, 100);
    const changed = withSetting(middle, { ...middle.setting, frequency: -7 });
    expect(changed).toEqual({ setting: { ...middle.setting, frequency: -7 }, active: 8, tick: 36, switching: null });
    expect(withSetting(middle, { ...middle.setting, frequency: 0 })).toBe(middle); // 0% は、いまと同じ
    const returned = withSetting(changed, { ...changed.setting, frequency: 0 });
    expect(returned).toEqual({ setting: middle.setting, active: 8, tick: 36, switching: null });
    expect(Object.hasOwn(returned.setting, 'frequency')).toBe(false);
    expect(withSetting(changed, { ...changed.setting })).toBe(changed);
    expect(isSameState({ ...STANDARD, setting: setting({ frequency: 0 }) }, STANDARD)).toBe(true);
  });

  it('端の強さを変えると、切り替えは終わり、時刻・素子・ほかの設定は変わらない。100% を渡すと、書いていない形になる（DEF-06、PHY-08）', () => {
    const middle = advance(SWITCHING, 100);
    const changed = withSetting(middle, { ...middle.setting, edge: 40 });
    expect(changed).toEqual({ setting: { ...middle.setting, edge: 40 }, active: 8, tick: 36, switching: null });
    expect(withSetting(middle, { ...middle.setting, edge: 100 })).toBe(middle); // 100% は、いまと同じ
    const returned = withSetting(changed, { ...changed.setting, edge: 100 });
    expect(returned).toEqual({ setting: middle.setting, active: 8, tick: 36, switching: null });
    expect(Object.hasOwn(returned.setting, 'edge')).toBe(false);
    expect(withSetting(changed, { ...changed.setting })).toBe(changed);
    expect(isSameState({ ...STANDARD, setting: setting({ edge: 100 }) }, STANDARD)).toBe(true);
    // 切り替えの始まりと途中でも、端の強さは、そのまま残る
    const tapered = advance(switchTo({ ...STANDARD, setting: setting({ edge: 40 }) }, angle(30)), 100);
    expect(tapered).toEqual({ ...middle, setting: { ...middle.setting, edge: 40 } });
  });

  it('集める距離を変えると、切り替えは 1 回で終わり、時刻・素子・ほかの設定は変わらない。外すと、書いていない形になる（DEF-07、PHY-08、P109）', () => {
    const middle = advance(switchTo({ ...STANDARD, setting: setting({ edge: 40 }) }, angle(30)), 100);
    const changed = withSetting(middle, { ...middle.setting, focus: 8 });
    expect(changed).toEqual({ setting: { ...middle.setting, focus: 8 }, active: 8, tick: 36, switching: null });
    const returned = withSetting(changed, atFar(changed.setting));
    expect(returned).toEqual({ setting: middle.setting, active: 8, tick: 36, switching: null });
    expect(Object.hasOwn(returned.setting, 'focus')).toBe(false);
    expect([withSetting(changed, { ...changed.setting }), withSetting(middle, atFar(middle.setting))]).toEqual([changed, middle]);
    expect(withSetting(changed, { ...changed.setting })).toBe(changed);
    // ほかの設定を変えても、集める距離は、そのまま残る
    for (const change of [{ spacing: 0.6 }, { steer: angle(-5) }, { edge: 20 }, { elements: 12 }]) expect(withSetting(changed, { ...changed.setting, ...change }).setting).toEqual({ ...changed.setting, ...change });
    expect([withActive(changed, 3).setting.focus, advance(changed, 9).setting.focus]).toEqual([8, 8]);
  });

  it('集められない設定と一緒に渡すのは、呼ぶ側の誤りなので例外（P91）', () => {
    for (const [focus, kind] of [[3, 'range'], [21, 'range'], [8.5, 'step']] as const) expect(() => withSetting(STANDARD, setting({ focus }))).toThrow(`setting.focus ${kind}`);
    expect(() => withSetting(STANDARD, setting({ steer: phase(90), focus: 8 }))).toThrow('setting.focus conflict');
    expect(() => withSetting(STANDARD, setting({ frequency: 1, focus: 8 }))).toThrow('setting.focus conflict');
    expect(() => switchTo({ ...STANDARD, setting: setting({ focus: 8 }) }, angle(30))).toThrow('switching conflict');
  });

  it('範囲の外や、刻みに合わない値は、呼ぶ側の誤りなので例外（DEF-01）', () => {
    for (const [edge, kind] of [[19, 'range'], [101, 'range'], [40.5, 'step']] as const) expect(() => withSetting(STANDARD, setting({ edge }))).toThrow(`setting.edge ${kind}`);
    for (const [frequency, kind] of [[21, 'range'], [-21, 'range'], [0.5, 'step']] as const) expect(() => withSetting(STANDARD, setting({ frequency }))).toThrow(`setting.frequency ${kind}`);
    expect(() => withSetting(STANDARD, setting({ spacing: 0.1 + 0.2 }))).toThrow('setting.spacing step');
    expect(() => withSetting(STANDARD, setting({ elements: 13 }))).toThrow('setting.elements range');
    expect(() => withActive(STANDARD, 9)).toThrow('active conflict');
    expect(() => withActive(STANDARD, 0)).toThrow('active range');
    expect(() => switchTo(STANDARD, angle(61))).toThrow('setting.steer.angle range');
  });
});

describe('状態の比べと、変わらないこと（ENG-05、STP-02）', () => {
  it('1 か所でも違えば、違う状態', () => {
    const middle = advance(SWITCHING, 100);
    const others: State[] = [
      { ...middle, tick: 0 },
      { ...middle, active: 7 },
      { ...middle, switching: null },
      { ...middle, switching: { from: angle(0), elapsed: 99 } },
      { ...middle, switching: { from: angle(1), elapsed: 100 } },
      { ...middle, switching: { from: phase(0), elapsed: 100 } },
      { ...middle, setting: { ...middle.setting, elements: 9 } },
      { ...middle, setting: { ...middle.setting, spacing: 0.51 } },
      { ...middle, setting: { ...middle.setting, steer: angle(31) } },
      { ...middle, setting: { ...middle.setting, frequency: 1 } },
      { ...middle, setting: { ...middle.setting, edge: 99 } },
      { ...middle, setting: { ...middle.setting, steer: phase(90) } }, // 位相差は同じでも、操作したものが違う
    ];
    expect(others.map((other) => [isSameState(middle, other), isSameState(other, middle)])).toEqual(others.map(() => [false, false]));
    expect(isSameState(middle, structuredClone(middle))).toBe(true);
    expect(isSameState(STANDARD, structuredClone(STANDARD))).toBe(true);
    // 集める距離だけの違いも、違う状態（DEF-07）
    const focused = withSetting(STANDARD, { ...STANDARD.setting, focus: 8 });
    expect([STANDARD, withSetting(STANDARD, { ...STANDARD.setting, focus: 9 }), structuredClone(focused)].map((other) => [isSameState(focused, other), isSameState(other, focused)])).toEqual([[false, false], [false, false], [true, true]]);
    const byPhase = withSetting(STANDARD, setting90());
    expect([isSameState(byPhase, structuredClone(byPhase)), isSameState(byPhase, { ...byPhase, setting: { ...byPhase.setting, steer: phase(91) } })]).toEqual([true, false]);
  });

  it('どの動きも、元の状態を変えず、中まで凍結した値を返す', () => {
    const before = structuredClone(SWITCHING);
    const results = [advance(SWITCHING, 4), withSetting(SWITCHING, STANDARD.setting), withActive(SWITCHING, 2), switchTo(STANDARD, angle(5)), withSetting(SWITCHING, { ...SWITCHING.setting, focus: 8 })];
    expect(SWITCHING).toEqual(before);
    for (const state of results) expect([state, state.setting, state.setting.steer].every(Object.isFrozen)).toBe(true);
    expect([results[0]?.switching, results[3]?.switching?.from].every((part) => part !== null && Object.isFrozen(part))).toBe(true);
  });
});

const setting90 = (): State['setting'] => ({ elements: 8, spacing: 0.5, steer: phase(90) });
