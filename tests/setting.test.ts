import { describe, expect, it } from 'vitest';
import { endOfSwitch, parseState, RANGES, STANDARD, TICKS_PER_PERIOD, VIEW } from '../src/engine';
import { type Json, setting, state, without } from './helpers';

const angle = (value: unknown): Json => ({ by: 'angle', angle: value });
const phase = (value: unknown): Json => ({ by: 'phase', phase: value });
/** 0° から 30° への切り替えの途中 */
const switching = (changes: Json = {}): Json => state({ setting: setting({ steer: angle(30) }), switching: { from: angle(0), elapsed: 0, ...changes } });

/** 知らせを「種類 場所」の並びにする。順と件数も確かめられる */
const faults = (input: unknown): string[] => {
  const result = parseState(input);
  return result.ok ? [] : result.diagnostics.map(({ kind, where }) => `${kind} ${where}`);
};

/** 場所、下の端、上の端、1 を何個に刻むか、その値を入れた状態。上の 7 つは要件 DEF-01 の表 */
const RANGE_TABLE: [where: string, min: number, max: number, perUnit: number, build: (value: number) => Json][] = [
  ['setting.elements', 2, 12, 1, (value) => state({ setting: setting({ elements: value }), active: 2 })],
  ['setting.spacing', 0.25, 1.5, 100, (value) => state({ setting: setting({ spacing: value }) })],
  ['setting.steer.angle', -60, 60, 1, (value) => state({ setting: setting({ steer: angle(value) }) })],
  ['setting.steer.phase', -180, 180, 1, (value) => state({ setting: setting({ steer: phase(value) }) })],
  ['setting.frequency', -20, 20, 1, (value) => state({ setting: setting({ frequency: value }) })],
  ['setting.edge', 20, 100, 1, (value) => state({ setting: setting({ edge: value }) })],
  ['setting.focus', 4, 20, 1, (value) => state({ setting: setting({ focus: value }) })],
  ['active', 1, 12, 1, (value) => state({ setting: setting({ elements: 12 }), active: value })],
  ['tick', 0, 63, 1, (value) => state({ tick: value })],
  ['switching.from.angle', -60, 60, 1, (value) => state({ setting: setting({ steer: phase(179) }), switching: { from: angle(value), elapsed: 0 } })],
];

describe('読める状態（DEF-01）', () => {
  it('標準の状態を読める。STANDARD も同じ値', () => {
    expect(parseState(state())).toEqual({ ok: true, state: state() });
    expect(STANDARD).toEqual(state());
  });

  it('位相差の操作、一部だけ出した素子、切り替えの途中を読める', () => {
    for (const input of [state({ setting: setting({ steer: phase(-180) }) }), state({ active: 3, tick: 63 }), switching({ elapsed: 512 }), switching({ from: phase(-90), elapsed: 1 })]) {
      expect(parseState(input)).toEqual({ ok: true, state: input });
    }
  });

  it.each(RANGE_TABLE)('%s は、%d から %d まで、刻みの値をすべて読める', (_, min, max, perUnit, build) => {
    const refused: number[] = [];
    let count = 0;
    for (let index = Math.round(min * perUnit); index <= Math.round(max * perUnit); index += 1) {
      count += 1;
      // 0.29 のように、書いたとおりの数にする
      if (!parseState(build(Number((index / perUnit).toFixed(2)))).ok) refused.push(index / perUnit);
    }
    expect(refused).toEqual([]);
    expect(count).toBe(Math.round((max - min) * perUnit) + 1);
  });

  it('RANGES は、要件の表と同じ', () => {
    expect(RANGES).toEqual({
      elements: { min: 2, max: 12, step: 1 },
      spacing: { min: 0.25, max: 1.5, step: 0.01 },
      angle: { min: -60, max: 60, step: 1 },
      phase: { min: -180, max: 180, step: 1 },
      frequency: { min: -20, max: 20, step: 1 },
      edge: { min: 20, max: 100, step: 1 },
      focus: { min: 4, max: 20, step: 1 },
    });
  });

  it('周波数の 0% は、書いても、書かなくても、同じ状態になる。0% でなければ、書いたとおりに残る（DEF-05、設計書 AD-29）', () => {
    for (const zero of [0, -0]) expect(parseState(state({ setting: setting({ frequency: zero }) }))).toEqual({ ok: true, state: state() });
    const result = parseState(state({ setting: setting({ frequency: 0 }) }));
    expect(result.ok && Object.hasOwn(result.state.setting, 'frequency')).toBe(false);
    for (const frequency of [-20, -1, 1, 20]) {
      const input = state({ setting: setting({ steer: phase(77), frequency }), active: 3, tick: 9 });
      expect(parseState(input)).toEqual({ ok: true, state: input });
    }
    expect(faults(switching({ elapsed: 5 }))).toEqual([]);
    const middle = switching({ elapsed: 5 });
    expect(parseState({ ...middle, setting: { ...(middle.setting as Json), frequency: 0 } })).toEqual({ ok: true, state: middle }); // 切り替えの間でも、0% なら読める
  });

  it('端の強さの 100% は、書いても、書かなくても、同じ状態になる。100% でなければ、書いたとおりに残る。切り替えの間でも読める（DEF-06、PHY-08、設計書 AD-35）', () => {
    const result = parseState(state({ setting: setting({ edge: 100 }) }));
    expect(result).toEqual({ ok: true, state: state() });
    expect(result.ok && Object.hasOwn(result.state.setting, 'edge')).toBe(false);
    for (const edge of [20, 40, 99]) {
      for (const input of [state({ setting: setting({ steer: phase(77), frequency: -7, edge }), active: 3, tick: 9 }), { ...switching({ elapsed: 5 }), setting: setting({ steer: angle(30), edge }) }]) {
        expect(parseState(input)).toEqual({ ok: true, state: input });
      }
    }
  });

  it('集める距離は、書いたとおりに残る。「遠く」は、書かない形だけで、表す数は無い（DEF-07、設計書 AD-44）', () => {
    for (const focus of [4, 8, 20]) {
      for (const input of [state({ setting: setting({ steer: angle(-60), focus }), active: 3, tick: 9 }), state({ setting: setting({ edge: 40, focus }) })]) {
        expect(parseState(input)).toEqual({ ok: true, state: input });
      }
    }
    const result = parseState(state());
    expect(result.ok && Object.hasOwn(result.state.setting, 'focus')).toBe(false);
    // 0% と書いた周波数とは、一緒でよい
    expect(parseState(state({ setting: setting({ frequency: 0, focus: 8 }) }))).toEqual({ ok: true, state: state({ setting: setting({ focus: 8 }) }) });
  });

  it('-0 は 0 にそろえる', () => {
    const result = parseState(state({ setting: setting({ steer: angle(-0) }), tick: -0 }));
    if (!result.ok || result.state.setting.steer.by !== 'angle') throw new Error('読めるはずの状態');
    expect([result.state.setting.steer.angle, result.state.tick].every((value) => Object.is(value, 0))).toBe(true);
  });
});

describe('範囲と刻み（DEF-01）', () => {
  it.each(RANGE_TABLE)('%s は、範囲（%d〜%d）の 1 刻み外を断る', (where, min, max, perUnit, build) => {
    expect(faults(build((Math.round(min * perUnit) - 1) / perUnit))).toEqual([`range ${where}`]);
    expect(faults(build((Math.round(max * perUnit) + 1) / perUnit))).toEqual([`range ${where}`]);
  });

  it.each(RANGE_TABLE)('%s は、刻みの間の値を断る', (where, min, max, perUnit, build) => {
    expect(faults(build(min + 0.5 / perUnit))).toEqual([`step ${where}`]);
    expect(faults(build(max - 0.25 / perUnit))).toEqual([`step ${where}`]);
  });

  it('足し算でずれた間隔は断る。画面は、丸めてから渡す', () => {
    expect(faults(state({ setting: setting({ spacing: 0.1 + 0.2 }) }))).toEqual(['step setting.spacing']);
  });

  it('有限でない数を断る', () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(faults(state({ tick: value }))).toEqual(['range tick']);
      expect(faults(switching({ elapsed: value }))).toEqual(['range switching.elapsed']);
    }
    expect(faults(JSON.parse(JSON.stringify(state()).replace('"tick":0', '"tick":1e400')))).toEqual(['range tick']);
  });

  it('経過は、0 より小さい値と、整数でない値を断る', () => {
    expect(faults(switching({ elapsed: -1 }))).toEqual(['range switching.elapsed']);
    expect(faults(switching({ elapsed: 0.5 }))).toEqual(['step switching.elapsed']);
  });
});

describe('誤りの種類（DEF-01、設計書 3.2 の表）', () => {
  it.each<[string, unknown, string[]]>([
    ['知らない項目', state({ color: 1 }), ['unknown color']],
    ['設定の中の知らない項目', state({ setting: setting({ gain: 28 }) }), ['unknown setting.gain']],
    ['向きの中の、操作していないほうの値', state({ setting: setting({ steer: { by: 'angle', angle: 0, phase: 0 } }) }), ['unknown setting.steer.phase']],
    ['"setting.spacing" という名前の項目', state({ 'setting.spacing': 1 }), ['unknown ["setting.spacing"]']],
    ['"__proto__" という名前の項目', JSON.parse(JSON.stringify(state()).replace('{', '{"__proto__":{"tick":0},')), ['unknown __proto__']],
    ['setting が無い', without(state(), 'setting'), ['missing setting']],
    ['switching が無い', without(state(), 'switching'), ['missing switching']],
    ['設定の中の項目が無い', state({ setting: without(setting(), 'spacing') }), ['missing setting.spacing']],
    ['by が無い。ほかの項目は調べない', state({ setting: setting({ steer: { angle: 999 } }) }), ['missing setting.steer.by']],
    ['by が知らない言葉。ほかの項目は調べない', state({ setting: setting({ steer: { by: 'delay', delay: 1 } }) }), ['type setting.steer.by']],
    ['by に合う値が無い', state({ setting: setting({ steer: { by: 'phase', angle: 0 } }) }), ['missing setting.steer.phase', 'unknown setting.steer.angle']],
    ['文字列の数', state({ tick: '0' }), ['type tick']],
    ['周波数が、数でない（DEF-05）', state({ setting: setting({ frequency: '5' }) }), ['type setting.frequency']],
    ['周波数が、書いてあるのに undefined', state({ setting: setting({ frequency: undefined }) }), ['type setting.frequency']],
    ['周波数が null', state({ setting: setting({ frequency: null }) }), ['type setting.frequency']],
    ['switching のほかの null', state({ tick: null }), ['type tick']],
    ['setting が null', state({ setting: null, active: 8 }), ['type setting']],
    ['steer が配列', state({ setting: setting({ steer: [] }) }), ['type setting.steer']],
    ['switching が数', state({ switching: 0 }), ['type switching']],
    ['from が無い', switching({ from: undefined }), ['type switching.from']],
    ['出している素子が、素子の数より多い', state({ active: 9 }), ['conflict active']],
    ['切り替えの間なのに、一部しか出していない（PHY-08）', { ...switching(), active: 7 }, ['conflict active']],
    ['端の強さが、数でない（DEF-06）', state({ setting: setting({ edge: '40' }) }), ['type setting.edge']],
    ['端の強さが、書いてあるのに undefined', state({ setting: setting({ edge: undefined }) }), ['type setting.edge']],
    ['端の強さが null', state({ setting: setting({ edge: null }) }), ['type setting.edge']],
    ['端の強さが、範囲の外', { ...switching(), setting: setting({ steer: angle(30), edge: 19 }) }, ['range setting.edge']],
    ['集める距離が、数でない（DEF-07）', state({ setting: setting({ focus: '8' }) }), ['type setting.focus']],
    ['集める距離が、書いてあるのに undefined', state({ setting: setting({ focus: undefined }) }), ['type setting.focus']],
    ['集める距離が null。「遠く」のつもりでも、断る', state({ setting: setting({ focus: null }) }), ['type setting.focus']],
    ['集める距離が無限大。「遠く」のつもりでも、断る', state({ setting: setting({ focus: Infinity }) }), ['range setting.focus']],
    ['集める距離が、範囲の外', state({ setting: setting({ focus: 3 }) }), ['range setting.focus']],
    ['集める距離が、刻みの間', state({ setting: setting({ focus: 4.5 }) }), ['step setting.focus']],
    ['位相差で向きを決めているのに、集めている（P91）', state({ setting: setting({ steer: phase(0), focus: 8 }) }), ['conflict setting.focus']],
    ['周波数がもとと違うのに、集めている（P91）', state({ setting: setting({ frequency: -1, focus: 8 }) }), ['conflict setting.focus']],
    ['位相差で、周波数ももとと違うのに、集めている', state({ setting: setting({ steer: phase(90), frequency: 5, focus: 8 }) }), ['conflict setting.focus']],
    ['切り替えの間なのに、集めている（P109）', { ...switching(), setting: setting({ steer: angle(30), focus: 8 }) }, ['conflict switching']],
    ['切り替えの間で、後の向きが位相差で、集めている', state({ setting: setting({ steer: phase(90), focus: 8 }), switching: { from: angle(0), elapsed: 0 } }), ['conflict setting.focus', 'conflict switching']],
    ['集める距離に誤りがあれば、組み合わせは調べない', { ...switching(), setting: setting({ steer: phase(30), frequency: 0, focus: 21 }) }, ['range setting.focus']],
    ['周波数に誤りがあれば、集めることとの組み合わせは調べない', state({ setting: setting({ frequency: 21, focus: 8 }) }), ['range setting.frequency']],
    ['切り替えの間なのに、周波数がもとと違う（PHY-08）', { ...switching(), setting: setting({ steer: angle(30), frequency: 1 }) }, ['conflict switching']],
    ['周波数に誤りがあれば、切り替えとの組み合わせは調べない', { ...switching(), setting: setting({ steer: angle(30), frequency: 21 }) }, ['range setting.frequency']],
    ['前と後が同じ角度', switching({ from: angle(30) }), ['conflict switching.from']],
    ['前と後が、角度と位相差で同じ', switching({ from: phase(90) }), ['conflict switching.from']],
    ['−180° と 180° は同じ', state({ setting: setting({ steer: phase(180) }), switching: { from: phase(-180), elapsed: 0 } }), ['conflict switching.from']],
    ['届き終わった経過', switching({ elapsed: 1610 }), ['conflict switching.elapsed']],
    ['組み合わせは、関係する値に誤りが無いときだけ調べる', state({ setting: setting({ elements: 13 }), active: 12 }), ['range setting.elements']],
  ])('%s', (_, input, expected) => {
    expect(faults(input)).toEqual(expected);
  });

  it.each([[null], [undefined], [[]], [0], ['{}'], [true]])('全体がオブジェクトでなければ、1 件で終わる: %j', (input) => {
    expect(faults(input)).toEqual(['type ']);
  });

  it('受け継いだ項目は、読まずに、無いものとして扱う', () => {
    /** 読むと例外になる項目を、受け継いだ物 */
    const inheriting = (fields: Json): unknown => {
      const get = (): never => {
        throw new Error('受け継いだ項目を読んだ');
      };
      return Object.create(Object.defineProperties({}, Object.fromEntries(Object.keys(fields).map((key) => [key, { get }]))));
    };
    expect(faults(inheriting(state()))).toEqual(['missing setting', 'missing active', 'missing tick', 'missing switching']);
    expect(faults(state({ setting: inheriting(setting({ frequency: 5 })), active: 8 }))).toEqual(['missing setting.elements', 'missing setting.spacing', 'missing setting.steer']);
    const { setting: inherited, ...rest } = state({ setting: Object.assign(Object.create({ frequency: 99, edge: 1, focus: 1 }) as Json, setting()) });
    expect(parseState({ setting: inherited, ...rest })).toEqual({ ok: true, state: state() }); // 受け継いだ周波数・端の強さ・集める距離は、書いていないのと同じ
    expect(faults(state({ setting: setting({ steer: inheriting(angle(0)) }) }))).toEqual(['missing setting.steer.by']);
  });

  it('2 つ以上の誤りを、型に書いた順でまとめて返す。知らない項目は最後', () => {
    const input = {
      extra: 1,
      switching: { elapsed: 1610, other: 1, from: { by: 'angle', angle: 61, x: 1 } },
      tick: 64,
      active: 9,
      setting: { frequency: 3, steer: { by: 'phase', phase: 0.5, y: 1 }, spacing: 0.5, elements: 8, z: 1 },
    };
    expect(faults(input)).toEqual([
      'step setting.steer.phase',
      'conflict active',
      'range tick',
      'conflict switching',
      'range switching.from.angle',
      'conflict switching.elapsed',
      'unknown extra',
      'unknown setting.z',
      'unknown setting.steer.y',
      'unknown switching.other',
      'unknown switching.from.x',
    ]);
  });

  it('周波数の誤りは、向きの後に、端の強さと、集める距離の誤りは、その後に知らせる', () => {
    expect(faults(state({ setting: { focus: 3, edge: 101, frequency: 0.5, steer: { by: 'phase', phase: 0.5 }, spacing: 0.1, elements: 1 }, active: 1, tick: -1 }))).toEqual([
      'range setting.elements',
      'range setting.spacing',
      'step setting.steer.phase',
      'step setting.frequency',
      'range setting.edge',
      'range setting.focus',
      'range tick',
    ]);
  });

  it('どの項目も 1 度だけ読む。読むたびに変わる値でも、検査した値がそのまま入る', () => {
    /** 1 度目は good、2 度目からは bad を返す項目 */
    const shifting = (fields: Json, key: string, bad: unknown): Json => {
      let count = 0;
      return Object.defineProperty({ ...fields }, key, { enumerable: true, get: () => ((count += 1) === 1 ? fields[key] : bad) });
    };
    const moving = state({ switching: { from: angle(30), elapsed: 5 } });
    for (const source of [state(), moving]) {
      for (const key of ['setting', 'active', 'tick', 'switching']) expect(parseState(shifting(source, key, 42))).toEqual({ ok: true, state: source });
    }
    expect(faults(shifting({ ...moving, switching: 42 }, 'switching', null))).toEqual(['type switching']);
    const shifted = parseState(state({ setting: shifting(setting({ frequency: 7 }), 'frequency', 99) }));
    expect(shifted).toEqual({ ok: true, state: state({ setting: setting({ frequency: 7 }) }) });
    expect(parseState(state({ setting: shifting(setting({ edge: 40 }), 'edge', 1) }))).toEqual({ ok: true, state: state({ setting: setting({ edge: 40 }) }) });
  });

  it('知らない項目が 15 万個あっても、例外にせず、全部を知らせる', () => {
    const extra = Object.fromEntries(Array.from({ length: 150_000 }, (_, index) => [`x${index}`, 0]));
    expect(faults(state(extra))).toHaveLength(150_000);
  });
});

describe('返した値は変わらない（ENG-05）', () => {
  it('渡した値を後で書き換えても、状態は変わらない', () => {
    const steer = angle(30);
    const from = angle(0);
    const inner = setting({ steer });
    const input = state({ setting: inner, switching: { from, elapsed: 5 } });
    const result = parseState(input);
    steer.angle = 1;
    from.angle = 1;
    inner.spacing = 1;
    input.tick = 1;
    expect(result).toEqual({ ok: true, state: switching({ elapsed: 5 }) });
  });

  it('渡した値は凍結しない。返した状態・標準の状態・範囲は、中まで凍結してある', () => {
    const input = switching();
    const result = parseState(input);
    if (!result.ok || result.state.switching === null) throw new Error('読めるはずの状態');
    expect([input, input.setting, input.switching].some(Object.isFrozen)).toBe(false);
    const { state: read } = result;
    expect([result, read, read.setting, read.setting.steer, read.switching, result.state.switching.from].every(Object.isFrozen)).toBe(true);
    expect([STANDARD, STANDARD.setting, STANDARD.setting.steer, RANGES, RANGES.spacing, VIEW].every(Object.isFrozen)).toBe(true);
  });
});

describe('切り替えが終わる経過（PHY-08、設計書 3.5）', () => {
  it('図の範囲は 27 × 20 波長、1 周期は 64 目盛り（PHY-05、ENG-02）', () => {
    expect([VIEW.width, VIEW.depth, TICKS_PER_PERIOD]).toEqual([27, 20, 64]);
  });

  it('標準で 1610、いちばん小さいアレイで 1549、いちばん大きいアレイで 1892', () => {
    expect([[8, 0.5], [2, 0.25], [12, 1.5]].map(([elements = 0, spacing = 0]) => endOfSwitch({ elements, spacing }))).toEqual([1610, 1549, 1892]);
  });

  it('その 1 目盛り前までの経過を読める', () => {
    expect(faults(switching({ elapsed: 1609 }))).toEqual([]);
    const largest = (elapsed: number): Json => state({ setting: setting({ elements: 12, spacing: 1.5, steer: angle(30) }), switching: { from: angle(0), elapsed } });
    expect([faults(largest(1891)), faults(largest(1892))]).toEqual([[], ['conflict switching.elapsed']]);
  });

  it('図の隅まで、いちばん遠い素子の波が届いている。1 目盛り前では、まだ届いていない', () => {
    for (const [elements, spacing] of [[2, 0.25], [8, 0.5], [12, 1.5]] as const) {
      const farthest = Math.hypot(13.5 + ((elements - 1) * spacing) / 2, 20) * 64;
      const end = endOfSwitch({ elements, spacing });
      expect(farthest < end && farthest >= end - 1).toBe(true);
    }
  });
});
