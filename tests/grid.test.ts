import { describe, expect, it } from 'vitest';
import { createFieldGrid, fieldAt, STANDARD, type State, type Steer } from '../src/engine';
import { advance, switchTo } from '../src/engine/state';
import { EXPERIMENTS } from '../src/samples';
import { naiveField } from './naive';

const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const make = (elements: number, spacing: number, steer: Steer, active = elements): State => ({ setting: { elements, spacing, steer }, active, tick: 0, switching: null });
const switched = (elements: number, spacing: number, ticks: number): State => advance(switchTo(make(elements, spacing, angle(-60)), { by: 'phase', phase: 100 }), ticks);

const STATES: State[] = [
  ...EXPERIMENTS.map(({ state }) => state),
  ...[2, 12].flatMap((elements) => [0.25, 1.5].flatMap((spacing) => [-60, 60].map((degrees) => make(elements, spacing, angle(degrees))))),
  make(8, 0.5, angle(30), 3),
  ...[1, 8 * 64, 1200].map((ticks) => switched(8, 0.5, ticks)),
  switched(12, 1.5, 1891),
];

const COLUMNS = 81;
const ROWS = 60;
const copyOf = ({ cos, sin }: { readonly cos: Float32Array; readonly sin: Float32Array }) => ({ cos: cos.slice(), sin: sin.slice() });
const freshOf = (state: State) => {
  const grid = createFieldGrid(COLUMNS, ROWS);
  grid.update(state);
  return copyOf(grid);
};

describe('速い計算と、1 点ずつの計算の差（ENG-03）', () => {
  it('どの点でも、波がすべてそろった振れ幅の 10⁻⁴ 倍まで。奥の行から、左から右への順', () => {
    let worst = 0;
    for (const state of STATES) {
      const { cos, sin } = freshOf(state);
      for (let row = 0; row < ROWS; row += 1) {
        for (let column = 0; column < COLUMNS; column += 1) {
          const [x, y] = [((column + 0.5) / COLUMNS - 0.5) * 27, (1 - (row + 0.5) / ROWS) * 20];
          const index = row * COLUMNS + column;
          const { aligned } = naiveField({ ...state.setting, active: state.active }, x, y, 0);
          const [first, quarter] = [fieldAt({ ...state, tick: 0 }, x, y).value, fieldAt({ ...state, tick: 16 }, x, y).value];
          worst = Math.max(worst, Math.abs((cos[index] ?? Number.NaN) - first) / aligned, Math.abs((sin[index] ?? Number.NaN) - quarter) / aligned);
        }
      }
    }
    expect(worst).toBeLessThan(1e-4);
  });
});

describe('図のいちばん遠い隅（ENG-04）', () => {
  it('いちばん大きいアレイを、細かい格子で計算しても、隅まで値がある', () => {
    const grid = createFieldGrid(540, 400);
    const state = make(12, 1.5, angle(60));
    grid.update(state);
    const [x, y] = [13.5 - 0.025, 20 - 0.025];
    const { aligned } = naiveField({ ...state.setting, active: 12 }, x, y, 0);
    expect(Math.abs((grid.cos[539] ?? Number.NaN) - fieldAt(state, x, y).value) / aligned).toBeLessThan(1e-4);
    expect([grid.cos, grid.sin].every((values) => values.every(Number.isFinite))).toBe(true);
  });
});

describe('控えは、結果を変えない（ENG-03）', () => {
  it('いろいろな順で更新しても、初めから作ったものと、まったく同じ', () => {
    const grid = createFieldGrid(COLUMNS, ROWS);
    const order = [...STATES, ...[...STATES].reverse(), ...STATES.filter((_, index) => index % 3 === 0)];
    for (const state of order) {
      grid.update(state);
      expect(copyOf(grid)).toEqual(freshOf(state));
    }
  });

  it('1 か所だけを変えても、作り直した所が足りている', () => {
    const grid = createFieldGrid(COLUMNS, ROWS);
    const middle = switched(8, 0.5, 500);
    const steps: State[] = [
      STANDARD,
      { ...STANDARD, active: 5 },
      { ...STANDARD, setting: { ...STANDARD.setting, steer: angle(1) } },
      { ...STANDARD, setting: { ...STANDARD.setting, spacing: 0.51 } },
      { ...STANDARD, setting: { ...STANDARD.setting, elements: 9 } },
      middle,
      { ...middle, switching: { from: angle(-60), elapsed: 501 } },
      { ...middle, switching: { from: angle(-59), elapsed: 501 } },
      { ...middle, switching: null },
    ];
    for (const state of steps) {
      grid.update(state);
      expect(copyOf(grid)).toEqual(freshOf(state));
    }
  });

  it('時刻だけが変わったときは、何も計算し直さない', () => {
    const grid = createFieldGrid(COLUMNS, ROWS);
    grid.update(STANDARD);
    grid.cos.fill(7);
    grid.update({ ...STANDARD, tick: 9 });
    expect(grid.cos.every((value) => value === 7)).toBe(true);
  });
});

describe('格子の形', () => {
  it('大きさのとおりの配列を持ち、更新しても、同じ配列を使い続ける', () => {
    const grid = createFieldGrid(5, 3);
    const { cos, sin } = grid;
    grid.update(STANDARD);
    expect([grid.columns, grid.rows, cos.length, sin.length, grid.cos === cos, grid.sin === sin]).toEqual([5, 3, 15, 15, true, true]);
  });

  it('1 以上の整数でない大きさは、例外にする', () => {
    for (const [columns, rows] of [[0, 1], [1, 0], [1.5, 2], [Number.NaN, 2]] as const) expect(() => createFieldGrid(columns, rows)).toThrow(RangeError);
  });
});
