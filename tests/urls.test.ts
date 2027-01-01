import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { emissionsOf, readingOf, reset } from '../src/engine';
import { explain, FOLLOWS } from '../src/explain';
import { EXPERIMENTS } from '../src/samples';
import { decodeShare, encodeShare, type Shared } from '../src/share/url';
import { FIGURES, SHOWS } from '../src/share/view';
import { TEXTS, tellStory } from '../src/text';
import { createPlayer, UNITS } from '../src/ui/model/player';
import { type Readings, readingsOf } from './readings';

// 公開した共有 URL を、どの CPU でも、後の版でも開く（TST-03、SHR-01。docs/architecture.md 4.16）。
// 一覧は scripts/write-urls.mjs が作る。公開した後は書き直さない。ここが通らなくなったら、公開した URL も開けなくなっている。

/** 1 行: `#` の後ろの文字と、作った CPU で計算した読み出し */
interface Line {
  readonly text: string;
  readonly readings: Readings;
}
const [head = '', ...rows] = readFileSync(fileURLToPath(new URL('urls/v1.0.0.txt', import.meta.url)), 'utf8').trimEnd().split('\n');
const LINES = rows.map((row): Line => {
  const [text = '', readings = ''] = row.split('\t');
  return { text, readings: JSON.parse(readings) as Readings };
});
const read = (text: string): Shared => {
  const result = decodeShare(text);
  if (!result.ok) throw new Error(`${result.problem}: ${text}`);
  return result.shared;
};

/** 2 つの読み出しの、いちばん大きい差。数のほかが違うか、並びが違えば無限大 */
function gapBetween(one: Readings, other: Readings): number {
  if (Object.keys(one).join() !== Object.keys(other).join()) return Infinity;
  const gaps = Object.entries(one).flatMap(([name, values]) => {
    const others = other[name]!;
    if (values.length !== others.length) return [Infinity];
    return values.map((value, i) => {
      const its = others[i];
      return typeof value === 'number' && typeof its === 'number' ? Math.abs(value - its) : value === its ? 0 : Infinity;
    });
  });
  return Math.max(...gaps);
}

describe('公開した共有 URL の一覧（SHR-01・SHR-03、TST-03）', () => {
  it('すべて開ける。同じ状態の、同じ読み出しになり、書き直しても同じ文字になる。Reset で、実験の初めに戻る', () => {
    expect(head).toMatch(/^# (arm64|x64)（Node\.js v/);
    expect(LINES).toHaveLength(160);
    const player = createPlayer('front-1');
    for (const { text, readings } of LINES) {
      const shared = read(text);
      const { experiment, view, unit } = shared;
      player.open(experiment, shared);
      const { state } = player;
      expect(gapBetween(readingsOf(state, view.look), readings), text).toBeLessThan(1e-9);
      expect([encodeShare({ experiment: player.experiment, state, view, unit: player.unit }), player.unit, player.isRunning]).toEqual([text, unit, false]);
      // 解説も、2 つの言語で出る
      for (const words of Object.values(TEXTS)) expect(JSON.stringify(tellStory(explain(state, view.look), words)), text).not.toMatch(/NaN|undefined(?!\.)|Infinity/);
      const start = EXPERIMENTS.find(({ id }) => id === experiment)!.state;
      player.reset();
      expect([player.state, reset(player.session) === player.session]).toEqual([start, true]);
    }
  });

  it('実験、範囲の端、2 つの操作、切り替え、見え方が、ひととおり入っている', () => {
    const all = LINES.map(({ text }) => read(text));
    const seen = <T,>(pick: (shared: Shared) => T): Set<T> => new Set(all.map(pick));
    expect(new Set(LINES.map(({ text }) => text)).size).toBe(LINES.length);
    // v1.0.0 にあった 5 つ。後の版で足した実験と欄は、その版の一覧で見る
    expect(seen(({ experiment }) => experiment)).toEqual(new Set(['front-1', 'steer-30-1', 'wide-1', 'cancel-1', 'switch-1']));
    const has = (...values: readonly (readonly [string, Set<unknown>, readonly unknown[]])[]): void => {
      for (const [name, set, wanted] of values) expect([name, wanted.filter((each) => !set.has(each))]).toEqual([name, []]);
    };
    const angles = [-60, 60, 0];
    const phases = [-180, 180];
    has(
      ['素子の数', seen(({ state }) => state.setting.elements), [2, 12]],
      ['間隔', seen(({ state }) => state.setting.spacing), [0.25, 0.29, 0.57, 0.76, 0.77, 1, 1.13, 1.5]],
      ['角度', seen(({ state: { setting: { steer } } }) => (steer.by === 'angle' ? steer.angle : null)), angles],
      ['位相差', seen(({ state: { setting: { steer } } }) => (steer.by === 'phase' ? steer.phase : null)), phases],
      ['前の角度', seen(({ state: { switching } }) => (switching?.from.by === 'angle' ? switching.from.angle : null)), angles],
      ['前の位相差', seen(({ state: { switching } }) => (switching?.from.by === 'phase' ? switching.from.phase : null)), [180]],
      ['出す素子', seen(({ state: { setting, active } }) => (active === setting.elements ? '全部' : active === 1 ? '1 個' : '途中')), ['全部', '1 個', '途中']],
      ['時刻', seen(({ state }) => state.tick), [0, 63]],
      ['もう 1 本のビーム', seen(({ state }) => readingOf(emissionsOf(state).now).grating), ['none', 'spilling', 'appears']],
      ['見る向き', seen(({ view }) => view.look), [...FOLLOWS, -90, 0, 90]],
      ['図', seen(({ view }) => view.figure), FIGURES],
      ['波の見せ方', seen(({ view }) => view.show), SHOWS],
      ['値の欄', seen(({ view }) => view.tab), ['values', 'each', 'change']],
      ['1 区間', seen(({ unit, state }) => `${state.switching === null ? '落ち着いた波' : '切り替え'} ${unit}`), [...UNITS.map((unit) => `切り替え ${unit}`), '落ち着いた波 element', '落ち着いた波 sixteenth']],
    );
  });

  it('値の違いも、無くなった値も、区分の違いも、見のがさない', () => {
    const { readings } = LINES[0]!;
    const changed = (name: string, change: (values: Readings[string]) => Readings[string]): number => gapBetween(readings, { ...readings, [name]: change(readings[name]!) });
    expect(gapBetween(readings, structuredClone(readings))).toBe(0);
    expect(changed('width', ([width]) => [(width as number) + 1e-6])).toBeCloseTo(1e-6, 9);
    for (const [name, change] of [['width', () => [null]], ['nulls', (all) => all.slice(1)], ['kind', () => ['appears', true]], ['seen', ([angle]) => [angle!, true]]] as const satisfies readonly (readonly [string, (values: Readings[string]) => Readings[string]])[]) expect([name, changed(name, change)]).toEqual([name, Infinity]);
  });
});
