import { describe, expect, it } from 'vitest';
import { currentOf, endOfSwitch, phaseOf, type State } from '../src/engine';
import { type ExperimentId, EXPERIMENTS } from '../src/samples';
import { createPlayer, FAR, type Player, SLIDERS, type SliderKey, SPEEDS } from '../src/ui/model/player';

// 再生と操作（STP-01〜04、UI-06・16・18、AD-25・32、設計書 4.4・6.5・6.6）

const startOf = (id: ExperimentId): State => EXPERIMENTS.find((each) => each.id === id)!.state;
const positionOf = ({ session }: Player): number => session.position;
const settingOf = ({ state }: Player) => state.setting;
/** 1 目盛りの時間（1 秒に 1 周期のとき） */
const TICK = 1000 / 64;
/** 端数が出ないように、ちょうどの時間で進める */
const pass = (player: Player, ticks: number): void => {
  for (let count = 0; count < ticks; count += 1) player.advance(TICK);
};
/** 「記録の数、動いているか、1 区間」 */
const shape = (player: Player): readonly [records: number, isRunning: boolean, unit: string] => [player.session.states.length, player.isRunning, player.unit];
const SOME: Readonly<Record<SliderKey, readonly [number, number, number]>> = { angle: [5, 12, 40], phase: [-20, 7, 100], spacing: [0.6, 0.75, 1.2], elements: [7, 5, 4], active: [6, 3, 4], frequency: [-3, 11, 20], edge: [70, 41, 20], focus: [12, 5, 8] };
/** 設定のつまみの全部。操作の欄の 5 本と、値の欄の「周波数」「端の強さ」「集める距離」 */
const KEYS: readonly SliderKey[] = [...SLIDERS, 'frequency', 'edge', 'focus'];
/** いまの設定では、動かせないはずのつまみ（DEF-07、UI-23） */
const isStopped = ({ state: { setting: { focus, frequency, steer } } }: Player, key: SliderKey): boolean => (key === 'focus' ? frequency !== undefined || steer.by === 'phase' : focus !== undefined && (key === 'phase' || key === 'frequency'));

describe('開いたとき（UI-06）', () => {
  it.each(EXPERIMENTS)('$id: 初めの状態で止まっている。切り替えの間なら、1 区間は「1 周期」', ({ id, state }) => {
    const player = createPlayer(id);
    expect([player.state, player.experiment, player.speed, player.isAtStart]).toEqual([state, id, 1, true]);
    expect(shape(player)).toEqual([1, false, id === 'switch-1' ? 'period' : 'sixteenth']);
  });
});

describe('開いた回数と、設定が変わった回数（SHR-01、4.13）', () => {
  it('実験を開くか、設定が変わると増える。元の設定に戻しても、減らない。時刻と、出している素子では増えない', () => {
    const player = createPlayer('front-1');
    const grown = (move: () => void): number => {
      const { changes } = player;
      move();
      return player.changes - changes;
    };
    for (const move of [() => player.slide('angle', 20), () => player.slide('angle', 0), () => player.slide('frequency', 20), () => player.restoreFrequency(), () => player.slide('edge', 20), () => player.restoreEdge(), () => player.slide('focus', 8), () => player.restoreFar(), () => player.stepBack(), () => player.reset(), () => player.switchTo(30), () => player.open('front-1'), () => player.open('front-1', { state: startOf('front-1'), unit: 'element' })]) expect(grown(move)).toBeGreaterThan(0);
    for (const move of [() => player.slide('angle', 0), () => player.slide('frequency', 0), () => player.restoreFrequency(), () => player.slide('edge', 100), () => player.restoreEdge(), () => player.slide('focus', FAR), () => player.restoreFar(), () => player.steerByAngle(), () => player.step(), () => player.slide('active', 3), () => player.startAll(), () => player.setUnit('element'), () => player.setSpeed(0.5), () => (player.run(), pass(player, 70)), () => player.pause(), () => player.stepBack()]) expect(grown(move)).toBe(0);
  });
});

describe('再生（STP-02、UI-06）', () => {
  it('Run から Pause までが 1 件。Step Back で、動かす前に戻る', () => {
    const player = createPlayer('front-1');
    player.run();
    pass(player, 100);
    expect([player.isRunning, player.state.tick, positionOf(player)]).toEqual([true, 36, 1]);
    player.pause();
    expect(player.isRunning).toBe(false);
    pass(player, 5);
    expect(player.state.tick).toBe(36); // 止まっている間は進まない
    player.run();
    pass(player, 3);
    player.pause();
    expect([player.state.tick, positionOf(player)]).toEqual([39, 2]);
    player.stepBack();
    player.stepBack();
    expect(player.state).toEqual(startOf('front-1'));
  });

  it('速さを替えると、同じ時間に進む目盛りが、1/4・1/2・1 倍になる。動いている途中でも替えられる', () => {
    const ticks = SPEEDS.map((speed) => {
      const player = createPlayer('front-1');
      player.setSpeed(speed);
      player.run();
      pass(player, 40);
      return player.state.tick;
    });
    expect([SPEEDS, ticks]).toEqual([[0.25, 0.5, 1], [10, 20, 40]]);
    const player = createPlayer('front-1');
    player.run();
    pass(player, 8);
    player.setSpeed(0.25);
    pass(player, 8);
    expect([player.state.tick, positionOf(player), player.isRunning]).toEqual([10, 1, true]);
  });

  it('0.1 秒以下のコマなら、同じ時間を何コマに分けても、進む目盛りの差は 1 まで。同じ目盛りなら、同じ記録になる', () => {
    for (const speed of SPEEDS) {
      const runs = [100, 50, 1000 / 60, 1000 / 144, 7].map((gap) => {
        const player = createPlayer('switch-1');
        player.setSpeed(speed);
        player.run();
        let time = 0;
        for (; time + gap <= 4200 + 1e-6; time += gap) player.advance(gap);
        player.advance(4200 - time);
        return player;
      });
      const elapsed = runs.map(({ state }) => state.switching!.elapsed);
      const wanted = 4.2 * 64 * speed;
      for (const each of elapsed) expect(Math.abs(each - wanted)).toBeLessThanOrEqual(1);
      const groups = new Map(runs.map((player) => [player.state.switching!.elapsed, player.session.states]));
      for (const player of runs) expect(player.session.states).toEqual(groups.get(player.state.switching!.elapsed));
    }
  });

  it('0.1 秒を越える間は、0.1 秒とみなす。時間が戻っていたら、進めない', () => {
    const [long, short] = [createPlayer('front-1'), createPlayer('front-1')];
    for (const [player, gap] of [[long, 7_350], [short, 100]] as const) {
      player.run();
      for (let count = 0; count < 5; count += 1) player.advance(gap);
    }
    expect([long.state.tick, short.state.tick]).toEqual([32, 32]); // 5 × 0.1 秒で、ちょうど半周期
    expect(long.session.states).toEqual(short.session.states);
    long.advance(-500);
    expect(long.state.tick).toBe(32);
  });

  it('止めると、1 目盛りに満たない端数を捨てる', () => {
    const player = createPlayer('front-1');
    player.run();
    player.advance(TICK * 0.9);
    player.pause();
    player.run();
    player.advance(TICK * 0.9);
    expect(player.state.tick).toBe(0);
  });

  it('切り替えの間は、1 周期ごとに 1 件。終わったら、止めるまでが同じ 1 件で、1 区間は「1/16 周期」になる（4.4 の表）', () => {
    const player = createPlayer('switch-1');
    const end = endOfSwitch(startOf('switch-1').setting);
    player.run();
    pass(player, 640 + 10);
    expect([positionOf(player), player.state.switching?.elapsed, player.unit]).toEqual([11, 650, 'period']);
    pass(player, end - 650);
    expect([player.state.switching, player.unit]).toEqual([null, 'sixteenth']);
    const records = player.session.states.length;
    pass(player, 500);
    expect(player.session.states.length).toBe(records);
    player.pause();
    player.stepBack();
    expect([player.state.switching?.elapsed, player.unit]).toEqual([Math.floor(end / 64) * 64, 'sixteenth']); // 途中に戻っても、1 区間は替えない
  });
});

describe('1 区間（STP-01、4.4 の表）', () => {
  it('Step は、選んだ区間だけ進めて止める', () => {
    const player = createPlayer('switch-1');
    player.step();
    expect([player.state.switching?.elapsed, ...shape(player)]).toEqual([64, 2, false, 'period']);
    player.setUnit('sixteenth');
    player.run();
    player.step();
    expect([player.state.switching?.elapsed, ...shape(player)]).toEqual([68, 3, false, 'sixteenth']);
  });

  it('「1 周期」は、切り替えの間だけ選べる', () => {
    const player = createPlayer('front-1');
    player.setUnit('period');
    expect(player.unit).toBe('sixteenth');
    player.setUnit('element');
    player.setUnit('period');
    expect(player.unit).toBe('element');
  });

  it('設定を変えて切り替えが終わると「1/16 周期」に、Reset で切り替えに戻ると「1 周期」になる', () => {
    const player = createPlayer('switch-1');
    player.slide('spacing', 0.6);
    expect([player.state.switching, player.unit]).toEqual([null, 'sixteenth']);
    player.stepBack();
    expect([player.state.switching?.elapsed, player.unit]).toEqual([0, 'sixteenth']); // Step Back では替えない
    player.reset(); // 同じ状態なので、記録は増えないが、1 区間は初めに戻る
    expect(shape(player)).toEqual([2, false, 'period']);
    player.setUnit('element');
    player.open('switch-1');
    expect(player.unit).toBe('period');
    player.open('front-1');
    expect(player.unit).toBe('sixteenth');
    player.setUnit('element');
    player.open('wide-1');
    expect(player.unit).toBe('element'); // 「1 周期」でなければ、そのまま
  });

  it('「1 個から」の後、Step で 1 つずつ増える。切り替えの間に押すと、切り替えは終わり、1 区間は「素子を足す」のまま', () => {
    const player = createPlayer('switch-1');
    pass(player, 1);
    player.setUnit('element');
    player.startAtOne();
    expect([player.state.active, player.state.switching, ...shape(player)]).toEqual([1, null, 2, false, 'element']);
    const seen = Array.from({ length: 8 }, () => {
      player.step();
      return player.state.active;
    });
    expect(seen).toEqual([2, 3, 4, 5, 6, 7, 8, 8]); // 全部出したら、もう増えない
    expect(player.session.states).toHaveLength(9);
  });
});

/** 4.4 の表の、記録か動きを変える操作（スライダーのほか） */
const OPERATIONS: readonly (readonly [string, (player: Player) => void, isRunning: boolean])[] = [
  ['Run', (player) => player.run(), true],
  ['Pause', (player) => player.pause(), false],
  ['Step', (player) => player.step(), false],
  ['Step Back', (player) => player.stepBack(), false],
  ['Reset', (player) => player.reset(), false],
  ['「1 個から」', (player) => player.startAtOne(), false],
  ['実験を選ぶ', (player) => player.open('wide-1'), false],
];
/** 操作を始める所: 止まっている、動いている、切り替えの間、素子を足している途中 */
const PLACES: readonly (readonly [string, () => Player])[] = [
  ['止まっている', () => made('steer-30-1', (player) => player.step())],
  ['動いている', () => made('front-1', (player) => { player.run(); pass(player, 9); })],
  ['切り替えの間', () => made('switch-1', (player) => { player.run(); pass(player, 70); })],
  ['素子を足している途中', () => made('front-1', (player) => { player.setUnit('element'); player.startAtOne(); player.step(); })],
  ['周波数がもとと違う', () => made('squint-1', (player) => { player.slide('frequency', -12); player.step(); })],
  ['集めている', () => made('focus-1', (player) => { player.slide('focus', 9); player.step(); })],
];
function made(id: ExperimentId, prepare: (player: Player) => void): Player {
  const player = createPlayer(id);
  prepare(player);
  return player;
}

describe('どの操作も、4.4 の表のとおり（STP-01〜04）', () => {
  describe.each(PLACES)('%s', (_, begin) => {
    it.each(OPERATIONS)('%s: 動きと記録', (name, operate, isRunning) => {
      const player = begin();
      const [before, position] = [player.state, positionOf(player)];
      operate(player);
      expect(player.isRunning).toBe(isRunning);
      const added = positionOf(player) - position;
      if (name === 'Run' || name === 'Pause') expect([player.state, added]).toEqual([before, 0]);
      else if (name === 'Step Back') expect(added).toBe(-1);
      else if (name === '実験を選ぶ') expect([player.state, player.session.states.length]).toEqual([startOf('wide-1'), 1]);
      else {
        expect(added).toBe(1); // 1 件だけ足し、取り消すと、前の状態に戻る
        player.stepBack();
        expect(player.state).toEqual(before);
      }
    });

    it.each(KEYS)('スライダー「%s」: 押してから離すまでが 1 件。動きは変えない。止めているつまみは、何も変えない', (key) => {
      const player = begin();
      if (isStopped(player, key)) {
        const [{ session, changes }, wasRunning] = [player, player.isRunning];
        for (const isHeld of [true, false]) {
          if (isHeld) player.hold(key);
          for (const value of SOME[key]) player.slide(key, value);
          player.release(key);
        }
        expect([player.session === session, player.changes, player.isRunning]).toEqual([true, changes, wasRunning]);
        return;
      }
      const [before, position, isRunning] = [player.state, positionOf(player), player.isRunning];
      player.hold(key);
      expect([player.state, positionOf(player)]).toEqual([before, position]); // 押しただけでは、何も変えない
      for (const value of SOME[key]) player.slide(key, value);
      player.release(key);
      expect([player.isRunning, positionOf(player)]).toEqual([isRunning, position + 1]);
      const { steer, ...sizes } = settingOf(player);
      const values: Readonly<Record<string, unknown>> = { ...sizes, active: player.state.active, ...steer };
      expect(values[key]).toBe(SOME[key][2]);
      player.stepBack();
      expect(player.state).toEqual(before);
    });
  });

  it('速さ・1 区間は、記録も動きも変えない。Reset は、初めの状態で止まっているときだけ、何も変えない', () => {
    const player = createPlayer('front-1');
    player.run();
    pass(player, 5);
    player.setSpeed(0.5);
    player.setUnit('element');
    expect([player.isRunning, player.session.states.length, player.isAtStart]).toEqual([true, 2, false]);
    player.reset();
    expect([player.isAtStart, player.session.states.length]).toEqual([true, 3]); // Reset も 1 件
    player.setUnit('sixteenth');
    player.step();
    expect(player.isAtStart).toBe(false);
  });
});

describe('向きの切り替え（UI-10、4.4・4.10）', () => {
  it('「切り替えて動かす」: 始まりで 1 件、1 区間は「1 周期」。続けて動き、1 周期ごとに 1 件になる', () => {
    const player = createPlayer('steer-30-1');
    player.step();
    const before = player.state;
    player.switchTo(-30);
    expect(player.state).toEqual({ ...before, setting: { ...before.setting, steer: { by: 'angle', angle: -30 } }, switching: { from: { by: 'angle', angle: 30 }, elapsed: 0 } });
    expect(shape(player)).toEqual([3, true, 'period']);
    pass(player, 64 + 5);
    expect([player.state.switching?.elapsed, player.session.states.length]).toEqual([69, 5]);
    for (const elapsed of [64, 0]) {
      player.stepBack();
      expect(player.state.switching?.elapsed).toBe(elapsed);
    }
    player.stepBack();
    expect(player.state).toEqual(before);
  });

  it('動いている間も、位相差で操作していても始められる。それまでの再生とは、別の 1 件になる', () => {
    const player = createPlayer('front-1');
    player.slide('phase', 45);
    player.setUnit('element');
    player.run();
    pass(player, 10);
    player.switchTo(20);
    pass(player, 3);
    expect([player.state.switching, player.state.tick, ...shape(player)]).toEqual([{ from: { by: 'phase', phase: 45 }, elapsed: 3 }, 13, 5, true, 'period']);
  });

  it('始められないときは、わけが分かり、押しても何も変わらない', () => {
    const cases: readonly (readonly [Player, number, string])[] = [
      [made('switch-1', (player) => pass(player, 1)), -30, 'switching'],
      [made('front-1', (player) => player.slide('active', 3)), -30, 'not-all-active'],
      [made('steer-30-1', () => {}), 30, 'same-phase'],
      // 間隔 1 では、−30° と 30° の位相差は、どちらも ±180°
      [made('steer-30-1', (player) => player.slide('spacing', 1)), -30, 'same-phase'],
      [made('front-1', (player) => { player.slide('active', 3); player.run(); }), -30, 'not-all-active'],
      // 周波数と、集めているわけは、素子と、同じ位相差のわけより先（6.6・9.3）
      [made('focus-1', (player) => player.slide('focus', 8)), -30, 'focus'],
      [made('steer-30-1', (player) => { player.slide('active', 3); player.slide('focus', 20); player.run(); }), 30, 'focus'],
      [made('steer-30-1', (player) => player.slide('frequency', 5)), -30, 'frequency'],
      [made('steer-30-1', (player) => { player.slide('active', 3); player.slide('frequency', 5); player.run(); }), 30, 'frequency'],
    ];
    for (const [player, angle, why] of cases) {
      const [session, isRunning] = [player.session, player.isRunning];
      expect(player.whyNotSwitch(angle)).toBe(why);
      player.switchTo(angle);
      expect([player.session === session, player.isRunning]).toEqual([true, isRunning]);
    }
    expect(createPlayer('front-1').whyNotSwitch(-30)).toBeNull();
  });

  it('「全部出す」: 1 件で全部になり、始められるようになる。動きと 1 区間は変えない', () => {
    for (const isRunning of [false, true]) {
      const player = createPlayer('front-1');
      player.setUnit('element');
      player.startAtOne();
      if (isRunning) player.run();
      pass(player, 6);
      const [before, position] = [player.state, positionOf(player)];
      player.startAll();
      expect([player.state, positionOf(player), player.isRunning, player.unit, player.whyNotSwitch(-30)]).toEqual([{ ...before, active: 8 }, position + 1, isRunning, 'element', null]);
      pass(player, 4);
      player.pause();
      for (let count = 0; count < (isRunning ? 2 : 1); count += 1) player.stepBack();
      expect(player.state).toEqual(before);
      player.stepBack();
    }
  });
});

describe('ドラッグ（AD-25、STP-02）', () => {
  it('動きながらのドラッグ: それまでの再生、ドラッグ、離した後の再生が 1 件ずつ。途中で記録が増え続けない', () => {
    const player = createPlayer('front-1');
    player.run();
    pass(player, 10);
    player.hold('phase');
    pass(player, 10); // 値が変わるまでは、それまでの再生のまま
    expect(positionOf(player)).toBe(1);
    for (let shift = 1; shift <= 50; shift += 1) {
      player.slide('phase', shift);
      pass(player, 1);
    }
    expect(positionOf(player)).toBe(2);
    player.release('phase');
    pass(player, 10);
    expect([positionOf(player), player.isRunning, player.state.tick]).toEqual([3, true, (10 + 10 + 50 + 10) % 64]);
    player.pause();
    player.stepBack();
    expect([player.state.tick, settingOf(player).steer]).toEqual([70 % 64, { by: 'phase', phase: 50 }]);
    player.stepBack();
    expect([player.state.tick, settingOf(player).steer]).toEqual([20, { by: 'angle', angle: 0 }]);
  });

  it('1B-01: 素子の数を下げている途中で、2 本目の指で間隔を動かしても、間隔は変わらず、出している数は元に戻る', () => {
    const player = createPlayer('front-1');
    player.slide('active', 6);
    player.hold('elements');
    player.slide('elements', 6);
    player.slide('elements', 4);
    player.hold('spacing');
    player.slide('spacing', 0.8);
    player.slide('elements', 5);
    player.slide('spacing', 0.9);
    player.slide('elements', 8);
    expect([settingOf(player).spacing, settingOf(player).elements, player.state.active]).toEqual([0.5, 8, 6]);
    player.release('elements');
    player.slide('spacing', 1);
    expect(settingOf(player).spacing).toBe(0.5); // 先に押さえた指を離しても、押し直すまで効かない
    player.release('spacing');
    player.hold('spacing');
    player.slide('spacing', 1);
    expect(settingOf(player).spacing).toBe(1);
  });

  it('1B-02: 切り替えの間に押さえ、1 周期を越えてから値を変えると、Step Back で、値が変わる直前に戻る', () => {
    const player = createPlayer('switch-1');
    player.run();
    pass(player, 40);
    player.hold('spacing');
    pass(player, 60);
    expect(player.state.switching?.elapsed).toBe(100);
    player.slide('spacing', 0.6);
    pass(player, 100);
    player.slide('spacing', 0.7);
    player.release('spacing');
    player.pause();
    expect([player.state.switching, positionOf(player)]).toEqual([null, 3]);
    player.stepBack();
    expect([player.state.switching?.elapsed, settingOf(player).spacing]).toEqual([100, 0.5]);
    player.stepBack();
    expect(player.state.switching?.elapsed).toBe(64);
  });

  const all = [...OPERATIONS.map(([name, operate]) => [name, operate] as const), ['「全部出す」', (player: Player) => player.startAll()] as const, ['「0% に戻す」', (player: Player) => player.restoreFrequency()] as const, ['「100% に戻す」', (player: Player) => player.restoreEdge()] as const, ['「遠くに戻す」', (player: Player) => player.restoreFar()] as const, ['「目標の角度で決める」', (player: Player) => player.steerByAngle()] as const, ['「切り替えて動かす」', (player: Player) => player.switchTo(-20)] as const];
  it.each(all)('ドラッグの途中で「%s」をすると、ドラッグは終わり、押さえたままのスライダーは、押し直すまで効かない', (_, operate) => {
    const player = createPlayer('steer-30-1');
    player.step();
    player.hold('spacing');
    player.slide('spacing', 0.6);
    operate(player);
    const { spacing } = settingOf(player);
    const position = positionOf(player);
    player.slide('spacing', 0.7);
    expect([settingOf(player).spacing, positionOf(player)]).toEqual([spacing, position]);
    player.slide('phase', 10); // ほかのスライダーは効く
    expect(settingOf(player).steer).toEqual({ by: 'phase', phase: 10 });
    player.release('spacing');
    player.hold('spacing');
    player.slide('spacing', 0.8);
    expect(settingOf(player).spacing).toBe(0.8);
  });

  it('押しもキーも無しに値だけが変わったら（読み上げソフトなど）、その 1 回を 1 件とする。動いている間も同じ', () => {
    const player = createPlayer('front-1');
    for (const value of [10, 20, 30]) player.slide('angle', value);
    expect(positionOf(player)).toBe(3);
    player.run();
    pass(player, 5);
    player.slide('angle', 40);
    pass(player, 5);
    expect([positionOf(player), player.isRunning]).toEqual([6, true]);
  });

  it('元の値に戻したら、記録も、ドラッグの前に戻る。続けて動かしても、1 件のまま', () => {
    const player = createPlayer('front-1');
    player.step();
    player.hold('spacing');
    for (const value of [0.51, 0.52, 0.5]) player.slide('spacing', value);
    expect(positionOf(player)).toBe(1);
    player.slide('spacing', 0.6);
    player.release('spacing');
    expect(positionOf(player)).toBe(2);
  });

  it('別のスライダーを離しても、続いているドラッグは終わらない', () => {
    const player = createPlayer('front-1');
    player.hold('angle');
    player.slide('angle', 10);
    player.release('phase');
    player.slide('angle', 20);
    expect(positionOf(player)).toBe(1);
  });
});

describe('周波数のつまみと、「0% に戻す」（UI-16・18、STP-02、設計書 6.5・6.6）', () => {
  it.each([[-20, 0.8], [-1, 0.99], [1, 1.01], [20, 1.2]])('増減が %d なら、同じ時間に進む目盛りが %d 倍になる。波の山が進む速さは変わらない（UI-18、AD-32）', (frequency, ratio) => {
    for (const speed of SPEEDS) {
      const player = createPlayer('switch-1');
      player.slide('frequency', frequency);
      player.setSpeed(speed);
      player.run();
      let total = 0;
      let before = player.state.tick;
      for (let count = 0; count < 600; count += 1) {
        player.advance(1000 / 60);
        total += (player.state.tick - before + 64) % 64;
        before = player.state.tick;
      }
      expect(Math.abs(total - 10 * 64 * speed * ratio), `${speed}`).toBeLessThanOrEqual(1);
      // 1 秒に進む距離は、周期の数 × いまの波長（もとの 1/r 倍）
      expect(total / 64 / ratio / 10).toBeCloseTo(speed, 2);
    }
  });

  it('動いている途中で変えると、その時から速さが変わる。端数は、次のコマに回す', () => {
    const player = createPlayer('front-1');
    player.run();
    pass(player, 10);
    player.slide('frequency', -20);
    const from = player.state.tick;
    pass(player, 5); // 5 × 0.8 = 4
    expect([from, player.state.tick, player.isRunning]).toEqual([10, 14, true]);
    player.restoreFrequency();
    pass(player, 5);
    expect([player.state.tick, player.isRunning]).toEqual([19, true]);
  });

  it('進めずに残した端数は、周波数を変えても捨てない（UI-18、2B-02）', () => {
    for (const isDragged of [false, true]) {
      const player = createPlayer('front-1');
      player.run();
      player.advance(TICK / 2);
      if (isDragged) player.hold('frequency');
      player.slide('frequency', -20);
      const ticks = [player.state.tick];
      player.advance(TICK); // 0.5 + 0.8 = 1.3。捨てると 0.8 で、まだ進まない
      ticks.push(player.state.tick);
      player.restoreFrequency();
      player.advance(TICK * 0.75); // 0.3 + 0.75 = 1.05。捨てると 0.75
      expect([...ticks, player.state.tick], `${isDragged}`).toEqual([0, 1, 2]);
    }
  });

  it('「0% に戻す」は周波数だけ、「100% に戻す」は端の強さだけを戻す。どちらも 1 件で、動いていれば、動いたまま（STP-02、UI-16・20）', () => {
    const player = createPlayer('steer-30-1');
    player.slide('frequency', 7);
    player.slide('edge', 30);
    const { steer, spacing, elements } = settingOf(player);
    player.run();
    pass(player, 10);
    player.restoreEdge();
    expect([settingOf(player), player.isRunning]).toEqual([{ elements, spacing, steer, frequency: 7 }, true]);
    player.pause();
    player.stepBack(); // 戻した後に動いた分
    player.stepBack(); // 「100% に戻す」
    expect(settingOf(player)).toEqual({ elements, spacing, steer, frequency: 7, edge: 30 });
    player.restoreFrequency();
    expect(settingOf(player)).toEqual({ elements, spacing, steer, edge: 30 });
  });

  it('Step の 1/16 周期は、どの周波数でも 4 目盛り（P42）', () => {
    for (const frequency of [-20, 0, 20]) {
      const player = createPlayer('squint-1');
      player.slide('frequency', frequency);
      player.step();
      expect(player.state.tick).toBe(4);
    }
  });

  it('「0% に戻す」: 1 件で、項目ごと無くなる。動きと 1 区間は変えない。0% では、何も変えない', () => {
    for (const isRunning of [false, true]) {
      const player = createPlayer('squint-1');
      player.setUnit('element');
      player.slide('frequency', 20);
      if (isRunning) player.run();
      pass(player, 6);
      const [before, position] = [player.state, positionOf(player)];
      player.restoreFrequency();
      expect([player.state, positionOf(player), player.isRunning, player.unit]).toEqual([{ ...before, setting: startOf('squint-1').setting }, position + 1, isRunning, 'element']);
      expect(settingOf(player)).not.toHaveProperty('frequency');
      const { session } = player;
      player.restoreFrequency();
      expect(player.session).toBe(session);
      pass(player, 4);
      player.pause();
      for (let count = 0; count < (isRunning ? 2 : 1); count += 1) player.stepBack();
      expect(player.state).toEqual(before);
    }
  });

  it('ドラッグして 0% に戻し、状態の全部が始めたときと同じなら、記録は増えない。切り替えの間に始めたら、切り替えが終わるので、1 件増える（2A-02）', () => {
    const drag = (player: Player): number => {
      const position = positionOf(player);
      player.hold('frequency');
      for (const value of [1, 9, -4, 0]) player.slide('frequency', value);
      player.release('frequency');
      return positionOf(player) - position;
    };
    expect(drag(createPlayer('squint-1'))).toBe(0);
    const player = createPlayer('switch-1');
    expect([drag(player), player.state.switching, settingOf(player)]).toEqual([1, null, startOf('switch-1').setting]);
    player.stepBack();
    expect(player.state).toEqual(startOf('switch-1'));
  });

  it('周波数を変えると切り替えが終わり、1 区間は「1/16 周期」になる。0% に戻しても、切り替えは戻らない（P55）', () => {
    const player = createPlayer('switch-1');
    player.slide('frequency', 3);
    player.restoreFrequency();
    expect([player.state.switching, player.unit, settingOf(player)]).toEqual([null, 'sixteenth', startOf('switch-1').setting]);
    player.reset();
    expect([player.state, player.unit]).toEqual([startOf('switch-1'), 'period']);
  });

  it('Reset と、実験を選ぶと、もとの周波数に戻る', () => {
    const player = createPlayer('squint-1');
    player.slide('frequency', 20);
    player.reset();
    expect(player.state).toEqual(startOf('squint-1'));
    player.slide('frequency', 20);
    player.open('front-1');
    expect(player.state).toEqual(startOf('front-1'));
  });

  it('周波数のドラッグ中は、ほかの 5 本が動かない。ほかの 1 本のドラッグ中は、周波数が動かない（UI-03、AD-25）', () => {
    for (const other of SLIDERS) for (const [held, second] of [['frequency', other], [other, 'frequency']] as const) {
      const player = createPlayer('front-1');
      player.hold(held);
      player.slide(held, SOME[held][0]);
      const { state } = player;
      player.hold(second);
      player.slide(second, SOME[second][1]);
      expect(player.state, `${held} → ${second}`).toBe(state);
      player.release(second);
      player.slide(held, SOME[held][2]);
      expect(player.state).not.toEqual(state);
      player.release(held);
      player.hold(second);
      player.slide(second, SOME[second][1]);
      expect(positionOf(player)).toBe(2);
    }
  });
});

describe('「集める距離」と、「遠くに戻す」「目標の角度で決める」（UI-23、DEF-07、STP-02、設計書 9.3・9.6）', () => {
  it('1 回のドラッグが 1 件。右の端は「遠く」で、項目ごと無くなる。「遠く」から始めて「遠く」に戻したら、記録は増えない', () => {
    const player = createPlayer('focus-1');
    player.hold('focus');
    for (const value of [20, 12, 4, 8]) {
      player.slide('focus', value);
      expect(settingOf(player)).toEqual({ ...startOf('focus-1').setting, focus: value });
    }
    player.release('focus');
    expect(positionOf(player)).toBe(1);
    player.hold('focus');
    player.slide('focus', FAR);
    player.release('focus');
    expect([FAR, player.state, positionOf(player)]).toEqual([21, startOf('focus-1'), 2]);
    expect(settingOf(player)).not.toHaveProperty('focus');
    player.hold('focus');
    for (const value of [20, 4, FAR]) player.slide('focus', value);
    player.release('focus');
    expect(positionOf(player)).toBe(2);
    player.stepBack();
    expect(settingOf(player).focus).toBe(8);
  });

  it('「遠くに戻す」: 1 件で、ほかの設定と、動きと、1 区間は変えない。遠くなら、何も変えない', () => {
    for (const isRunning of [false, true]) {
      const player = createPlayer('steer-30-1');
      player.setUnit('element');
      for (const [key, value] of [['edge', 40], ['active', 5]] as const) player.slide(key, value);
      const { setting } = player.state;
      player.slide('focus', 6);
      if (isRunning) player.run();
      pass(player, 6);
      const [before, position] = [player.state, positionOf(player)];
      player.restoreFar();
      expect([player.state, positionOf(player), player.isRunning, player.unit]).toEqual([{ ...before, setting }, position + 1, isRunning, 'element']);
      const { session } = player;
      player.restoreFar();
      expect(player.session).toBe(session);
      pass(player, 4);
      player.pause();
      for (let count = 0; count < (isRunning ? 2 : 1); count += 1) player.stepBack();
      expect(player.state).toEqual(before);
    }
  });

  it('集められないわけは、周波数と位相差の 2 つ。両方のこともある。直すと、集められる（UI-23）', () => {
    const player = createPlayer('front-1');
    const seen = [player.whyNotFocus()];
    player.slide('frequency', 5);
    seen.push(player.whyNotFocus());
    player.slide('phase', 30);
    seen.push(player.whyNotFocus());
    player.restoreFrequency();
    seen.push(player.whyNotFocus());
    player.steerByAngle();
    seen.push(player.whyNotFocus());
    expect(seen).toEqual([[], ['frequency'], ['frequency', 'phase'], ['phase'], []]);
    player.slide('focus', 8);
    expect([settingOf(player).focus, player.whyNotFocus()]).toEqual([8, []]);
    for (const [key, value] of [['phase', 30], ['frequency', 5]] as const) {
      const { session } = player;
      player.slide(key, value);
      expect(player.session).toBe(session);
    }
    player.restoreFar(); // 遠くに戻すと、また動く
    player.slide('frequency', 5);
    expect(settingOf(player).frequency).toBe(5);
  });

  it('「目標の角度で決める」: ビームがあれば、いちばん近い 1° ごとの角度に替わる。無いか、左右に 2 つなら、0°。1 件で、動きは変えない', () => {
    const sine = (degrees: number): number => Math.sin((degrees * Math.PI) / 180);
    const counts = { beam: 0, none: 0, edge: 0 };
    for (const spacing of [0.25, 0.5, 0.8, 1.2, 1.5]) for (const frequency of [0, -20, 20]) for (let phase = -180; phase <= 180; phase += 4) {
      const player = createPlayer('front-1');
      player.slide('spacing', spacing);
      player.slide('phase', phase);
      if (frequency !== 0) player.slide('frequency', frequency);
      const [before, position] = [settingOf(player), positionOf(player)];
      if (phase % 8 === 0) player.run();
      player.steerByAngle();
      const { steer, ...rest } = settingOf(player);
      const where = `${spacing} ${frequency} ${phase}`;
      expect([rest, positionOf(player), player.isRunning], where).toEqual([Object.fromEntries(Object.entries(before).filter(([key]) => key !== 'steer')), position + 1, phase % 8 === 0]);
      const wanted = phase / 360 / spacing; // もとの周波数での、ビームの向き（sin）
      const isOne = Math.abs(wanted) <= 1 + 1e-12 && !(Math.abs(phase) === 180 && spacing >= 0.5);
      const exact = (Math.asin(Math.max(-1, Math.min(1, wanted))) * 180) / Math.PI;
      // いちばん近い角度が、つまみの範囲（±60°）の外なら、端まで
      const nearest = Array.from({ length: 121 }, (_, index) => index - 60).reduce((best, each) => (Math.abs(each - exact) < Math.abs(best - exact) ? each : best), 0);
      if (!isOne) counts.none += 1;
      else if (Math.abs(exact) > 60) counts.edge += 1;
      else counts.beam += 1;
      if (steer.by !== 'angle') throw new Error(where);
      if (isOne) expect(Math.abs(steer.angle - exact), where).toBeCloseTo(Math.abs(nearest - exact), 9);
      else expect(steer.angle, where).toBe(0);
      expect(Object.is(steer.angle, -0), where).toBe(false);
      // ビームは、ほとんど動かない。隣との位相差は、0.5° 動いた分までしか変わらない
      if (isOne && Math.abs(exact) < 60) {
        const moved = Math.abs(sine(steer.angle) - wanted) * 360 * spacing;
        expect(moved, where).toBeLessThanOrEqual(2 * Math.PI * spacing * 0.5 + 1e-9);
        expect(Math.abs(((phaseOf(spacing, steer) - phase + 540) % 360) - 180), where).toBeCloseTo(moved, 6);
      }
    }
    expect([counts.beam > 800, counts.none > 50, counts.edge > 50], JSON.stringify(counts)).toEqual([true, true, true]);
    const player = createPlayer('front-1');
    player.steerByAngle(); // 目標の角度で決めていれば、何も変わらない
    expect(positionOf(player)).toBe(0);
  });

  it('切り替えの途中でも集められる。1 件で、切り替えが終わって集まり、Step Back で、途中（進んだ目盛りも）に戻る（P109、5A-04）', () => {
    for (const isRunning of [false, true]) {
      const player = createPlayer('switch-1');
      player.run();
      pass(player, 100);
      if (!isRunning) player.pause();
      const [before, position] = [player.state, positionOf(player)];
      expect([before.switching?.elapsed, player.whyNotFocus()]).toEqual([100, []]);
      player.hold('focus');
      player.slide('focus', 20);
      player.slide('focus', 8);
      player.release('focus');
      expect([player.state, positionOf(player), player.isRunning, player.unit]).toEqual([{ ...before, setting: { ...before.setting, focus: 8 }, switching: null }, position + 1, isRunning, 'sixteenth']);
      player.pause();
      player.stepBack();
      expect(player.state).toEqual(before);
      // 「遠くに戻す」だけでは、切り替えは戻らない（P55 と同じ）
      player.slide('focus', 8);
      player.restoreFar();
      expect([player.state.switching, settingOf(player)]).toEqual([null, startOf('switch-1').setting]);
    }
    // 切り替えた後が位相差なら、つまみは止まっている
    const player = createPlayer('switch-1');
    const { setting, switching } = startOf('switch-1');
    player.open('switch-1', { state: { setting: { ...setting, steer: { by: 'phase', phase: 50 } }, active: setting.elements, tick: 0, switching }, unit: 'period' });
    const { session } = player;
    player.slide('focus', 8);
    expect([player.whyNotFocus(), player.session === session]).toEqual([['phase'], true]);
  });

  it('集める距離のドラッグ中は、ほかの 7 本が動かない。動かせるどの 1 本のドラッグ中も、集める距離が動かない（UI-03、AD-25）', () => {
    const others = KEYS.filter((key) => key !== 'focus');
    for (const other of others) for (const [held, second] of [['focus', other], [other, 'focus']] as const) {
      const player = createPlayer('front-1');
      player.hold(held);
      player.slide(held, SOME[held][0]);
      const { state } = player;
      player.hold(second);
      player.slide(second, SOME[second][1]);
      expect(player.state, `${held} → ${second}`).toBe(state);
      player.release(second);
      player.slide(held, SOME[held][2]);
      expect(player.state).not.toEqual(state);
      player.release(held);
      player.slide(second, SOME[second][1]);
      expect(positionOf(player), `${held} → ${second}`).toBe(other === 'phase' || other === 'frequency' ? 1 : 2); // 位相差・周波数とは、一緒に使えない
    }
  });

  it('Step・Reset・実験を選ぶ。Step で素子を足しても、集める距離は残り、Reset で遠くに戻る（STP-01・04）', () => {
    const player = createPlayer('focus-1');
    player.slide('focus', 8);
    player.setUnit('element');
    player.startAtOne();
    player.step();
    player.step();
    expect([player.state.active, settingOf(player).focus]).toEqual([3, 8]);
    player.setUnit('sixteenth');
    player.step();
    expect([player.state.tick, settingOf(player).focus]).toEqual([4, 8]);
    player.reset();
    expect(player.state).toEqual(startOf('focus-1'));
    player.slide('focus', 8);
    player.open('front-1');
    expect(player.state).toEqual(startOf('front-1'));
  });
});

describe('どんな順の操作でも（STP-02・03、UI-06）', () => {
  it('でたらめに 8,000 回操作しても、例外が出ず、「1 周期」は切り替えの間だけで、Step Back は 1 つ前の記録に戻る。集めている間は、位相差・周波数・切り替えと一緒にならない', () => {
    let seed = 11;
    const pick = (count: number): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return Math.floor((seed / 2147483648) * count);
    };
    const player = createPlayer('switch-1');
    let focused = 0;
    for (let count = 0; count < 8000; count += 1) {
      const key = KEYS[pick(KEYS.length)]!;
      const chosen = pick(15);
      if (chosen < 6) OPERATIONS[pick(OPERATIONS.length - 1)]![1](player);
      else if (chosen === 6) player.open(EXPERIMENTS[pick(EXPERIMENTS.length)]!.id);
      else if (chosen === 7) player.hold(key);
      else if (chosen === 8) player.release(key);
      else if (chosen === 12) player.restoreFrequency();
      else if (chosen === 13) player.steerByAngle();
      else if (chosen === 14 && pick(3) === 0) player.restoreFar();
      else if (chosen === 9) player.setUnit((['element', 'sixteenth', 'period'] as const)[pick(3)]!);
      else if (key === 'active') player.slide(key, 1 + pick(settingOf(player).elements));
      else player.slide(key, SOME[key][pick(3)]!);
      player.advance(pick(120));
      if (player.unit === 'period' && player.state.switching === null) throw new Error(`${count} 回めで、「1 周期」が残った`);
      const { setting, switching } = player.state;
      focused += Number(setting.focus !== undefined);
      if (setting.focus !== undefined && (setting.steer.by === 'phase' || setting.frequency !== undefined || switching !== null)) throw new Error(`${count} 回めで、集められない設定になった`);
      const { session } = player;
      if (currentOf(session) !== session.states[session.position]) throw new Error('いまの状態が、記録と違う');
    }
    expect(focused).toBeGreaterThan(300);
    const { session } = player;
    if (session.position > 0) {
      player.stepBack();
      expect(player.state).toBe(session.states[session.position - 1]);
    }
  });
});
