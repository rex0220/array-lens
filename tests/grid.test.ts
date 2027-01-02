import { describe, expect, it, vi } from 'vitest';
import { createFieldGrid, fieldAt, STANDARD, type State, type Steer } from '../src/engine';
import { advance, switchTo } from '../src/engine/state';
import { EXPERIMENTS } from '../src/samples';
import { naiveField } from './naive';

const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const make = (elements: number, spacing: number, steer: Steer, active = elements): State => ({ setting: { elements, spacing, steer }, active, tick: 0, switching: null });
/** 周波数だけを変えた状態 */
const tuned = (state: State, frequency: number): State => ({ ...state, setting: { ...state.setting, frequency } });
/** 端の強さだけを変えた状態 */
const tapered = (state: State, edge: number): State => ({ ...state, setting: { ...state.setting, edge } });
/** 集める距離だけを変えた状態 */
const focused = (state: State, focus: number): State => ({ ...state, setting: { ...state.setting, focus } });
const switched = (elements: number, spacing: number, ticks: number): State => advance(switchTo(make(elements, spacing, angle(-60)), { by: 'phase', phase: 100 }), ticks);

const STATES: State[] = [
  ...EXPERIMENTS.map(({ state }) => state),
  ...[2, 12].flatMap((elements) => [0.25, 1.5].flatMap((spacing) => [-60, 60].map((degrees) => make(elements, spacing, angle(degrees))))),
  make(8, 0.5, angle(30), 3),
  ...[1, 8 * 64, 1200].map((ticks) => switched(8, 0.5, ticks)),
  switched(12, 1.5, 1891),
  ...[-20, -1, 1, 20].flatMap((frequency) => [make(8, 0.5, angle(0)), make(12, 0.45, angle(45)), make(12, 1.5, angle(-60), 7)].map((state) => tuned(state, frequency))),
  ...[20, 40, 99].flatMap((edge) => [make(8, 0.5, angle(0)), tuned(make(12, 0.45, angle(45)), 20), make(12, 1.5, angle(-60), 7), switched(8, 0.5, 500)].map((state) => tapered(state, edge))),
  ...[4, 8, 20].flatMap((focus) => [make(12, 0.6, angle(0)), tapered(make(12, 1.5, angle(-60), 7), 40), make(8, 1, angle(30)), make(8, 1, angle(-30))].map((state) => focused(state, focus))),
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

describe('製品の大きさの格子（540×400）での、素子の近くと、波の先端（ENG-03、PHY-08、PRF-01）', () => {
  const [columns, rows] = [540, 400];
  const grid = createFieldGrid(columns, rows);
  /** 画素の中心。小数 3 桁で書ける数なので、書いたとおりの数にする */
  const centerOf = (column: number, row: number): [x: number, y: number] => [Number(((column + 0.5) / 20 - 13.5).toFixed(3)), Number(((rows - row - 0.5) / 20).toFixed(3))];

  it('素子のすぐ上でも、差は 10⁻⁴ 倍まで', () => {
    let worst = 0;
    for (const state of [make(2, 0.55, angle(0), 1), make(2, 0.55, angle(0)), make(12, 0.25, angle(60)), make(12, 1.45, angle(-60)), make(3, 0.35, angle(30), 2)]) {
      grid.update(state);
      for (let row = rows - 12; row < rows; row += 1) {
        for (let column = 0; column < columns; column += 1) {
          const [x, y] = centerOf(column, row);
          const { aligned } = naiveField({ ...state.setting, active: state.active }, x, y, 0);
          worst = Math.max(worst, Math.abs((grid.cos[row * columns + column] ?? Number.NaN) - fieldAt(state, x, y).value) / aligned);
        }
      }
    }
    expect(worst).toBeLessThan(1e-4);
  });

  it.each([-20, -1, 1, 20])('素子のすぐ上でも、図の全部でも、差は 10⁻⁴ 倍まで。周波数の増減 %d（TST-05）', (frequency) => {
    let worst = 0;
    for (const state of [make(2, 0.55, angle(0), 1), make(12, 0.45, angle(45)), make(12, 1.45, angle(-60))].map((each) => tuned(each, frequency))) {
      grid.update(state);
      // 手前の 12 行は全部、その奥は 37 画素ごと。37 は 540 と割り切れないので、列がずれていく
      for (let index = 0; index < columns * rows; index += index < columns * (rows - 12) ? 37 : 1) {
        const [x, y] = centerOf(index % columns, Math.floor(index / columns));
        const { aligned } = naiveField({ ...state.setting, active: state.active }, x, y, 0);
        const [first, quarter] = [fieldAt(state, x, y).value, fieldAt({ ...state, tick: 16 }, x, y).value];
        worst = Math.max(worst, Math.hypot((grid.cos[index] ?? Number.NaN) - first, (grid.sin[index] ?? Number.NaN) - quarter) / aligned);
      }
    }
    expect(worst).toBeLessThan(1e-4);
  });

  it.each([20, 40, 70, 99])('素子のすぐ上でも、図の全部でも、差は 10⁻⁴ 倍まで。端の強さ %d（TST-06）', (edge) => {
    let worst = 0;
    for (const state of [make(2, 0.55, angle(0), 1), tuned(make(12, 0.45, angle(45)), 20), make(12, 1.45, angle(-60))].map((each) => tapered(each, edge))) {
      grid.update(state);
      for (let index = 0; index < columns * rows; index += index < columns * (rows - 12) ? 37 : 1) {
        const [x, y] = centerOf(index % columns, Math.floor(index / columns));
        const { aligned } = naiveField({ ...state.setting, active: state.active }, x, y, 0);
        const [first, quarter] = [fieldAt(state, x, y).value, fieldAt({ ...state, tick: 16 }, x, y).value];
        worst = Math.max(worst, Math.hypot((grid.cos[index] ?? Number.NaN) - first, (grid.sin[index] ?? Number.NaN) - quarter) / aligned);
      }
    }
    expect(worst).toBeLessThan(1e-4);
  });

  it.each([4, 8, 20])('素子のすぐ上でも、図の全部でも、差は 10⁻⁴ 倍まで。集める距離 %d 波長（TST-08）', (focus) => {
    let worst = 0;
    for (const state of [make(2, 0.55, angle(0), 1), tapered(make(12, 0.6, angle(30)), 40), make(12, 1.45, angle(-60))].map((each) => focused(each, focus))) {
      grid.update(state);
      for (let index = 0; index < columns * rows; index += index < columns * (rows - 12) ? 37 : 1) {
        const [x, y] = centerOf(index % columns, Math.floor(index / columns));
        const { aligned } = naiveField({ ...state.setting, active: state.active }, x, y, 0);
        const [first, quarter] = [fieldAt(state, x, y).value, fieldAt({ ...state, tick: 16 }, x, y).value];
        worst = Math.max(worst, Math.hypot((grid.cos[index] ?? Number.NaN) - first, (grid.sin[index] ?? Number.NaN) - quarter) / aligned);
      }
    }
    expect(worst).toBeLessThan(1e-4);
  });

  it('波の先端が、ちょうど画素の中心を通る所でも、1 点ずつの計算と同じ位相差を使う', () => {
    // 1/400 波長を 1 とした整数で、素子 1（x = 0.125）からの距離が、ちょうど目盛りの整数になる画素を探す
    const start = switchTo(make(2, 0.25, { by: 'phase', phase: 0 }), { by: 'phase', phase: 180 });
    const ties = new Map<number, number[]>();
    for (let index = 0; index < columns * rows; index += 1) {
      const [right, up] = [20 * (index % columns) + 10 - 5400 - 50, 20 * (rows - Math.floor(index / columns)) - 10];
      const distance = Math.round(Math.hypot(right, up));
      if (distance ** 2 === right ** 2 + up ** 2 && distance % 25 === 0) ties.set((distance * 4) / 25, [...(ties.get((distance * 4) / 25) ?? []), index]);
    }
    expect(ties.get(88)).toContain(383 * columns + 250); // (−0.975, 0.825) は、ちょうど 1.375 波長
    let [count, worst] = [0, 0];
    for (const [ticks, places] of [...ties].slice(0, 40)) {
      for (const state of [advance(start, ticks), advance(start, ticks + 1)]) {
        grid.update(state);
        for (const index of places) {
          const [x, y] = centerOf(index % columns, Math.floor(index / columns));
          const steer: Steer = { by: 'phase', phase: state.switching?.elapsed === ticks ? 0 : 180 }; // ちょうどの所は、まだ前の位相差
          const expected = fieldAt({ ...state, tick: 0, setting: { ...state.setting, steer }, switching: null }, x, y).value;
          count += 1;
          // 素子 0 の位相は、位相差によらない。素子 1 だけが違う
          worst = Math.max(worst, Math.abs((grid.cos[index] ?? Number.NaN) - expected), Math.abs(fieldAt({ ...state, tick: 0 }, x, y).value - expected));
        }
      }
    }
    expect(count).toBeGreaterThan(80);
    expect(worst).toBeLessThan(1e-3);
  });
});

describe('新旧の波が混ざる所（PHY-08、設計書 4.3）', () => {
  const [columns, rows] = [81, 60];
  const grid = createFieldGrid(columns, rows);

  it('初めと終わりの素子の波が着く目盛りから、前だけ・混ざる・新しいだけが、1 点ずつの計算と同じに分かれる', () => {
    let [mixed, wrong] = [0, 0];
    for (const start of [switchTo(make(8, 0.5, angle(0)), angle(30)), switchTo(make(2, 1.5, angle(0)), { by: 'phase', phase: 100 }), switchTo(make(12, 0.25, angle(20)), angle(-60))]) {
      for (const ticks of [0, 1, 40, 300, 1000]) {
        const state = advance(start, ticks);
        grid.update(state);
        for (let index = 0; index < columns * rows; index += 1) {
          const [x, y] = [(((index % columns) + 0.5) / columns - 0.5) * 27, (1 - (Math.floor(index / columns) + 0.5) / rows) * 20];
          const { elements, spacing } = state.setting;
          const isNew = Array.from({ length: elements }, (_, n) => Math.hypot(x - (n - (elements - 1) / 2) * spacing, y) * 64 < ticks);
          const [first, last] = [grid.first[index] as number, grid.last[index] as number];
          const kind = ticks <= first ? 'old' : ticks > last ? 'new' : 'mixed';
          const wanted = isNew.every(Boolean) ? 'new' : isNew.some(Boolean) ? 'mixed' : 'old';
          if (kind !== wanted) wrong += 1;
          if (kind === 'mixed') mixed += 1;
        }
      }
    }
    expect([wrong, mixed > 1000]).toEqual([0, true]);
  });

  it('ほかの設定から切り替えに移っても、切り替えの間の設定に合わせて、作り直す', () => {
    const boundsOf = (state: State): number[][] => {
      grid.update(state);
      return [[...grid.first], [...grid.last]];
    };
    const freshOfBounds = (state: State): number[][] => {
      const fresh = createFieldGrid(columns, rows);
      fresh.update(state);
      return [[...fresh.first], [...fresh.last]];
    };
    const [wide, narrow] = [switchTo(make(8, 1.5, angle(0)), angle(30)), switchTo(make(4, 0.5, angle(0)), angle(30))];
    expect(freshOfBounds(wide)).not.toEqual(freshOfBounds(narrow));
    for (const state of [wide, advance(narrow, 50), wide]) {
      expect(boundsOf(state)).toEqual(freshOfBounds(state));
      grid.update(make(6, 1, angle(0))); // 落ち着いた別の設定を挟んでも
      grid.update(tuned(make(6, 1, angle(0)), 20)); // 周波数を変えた設定を挟んでも
    }
    grid.update(make(4, 0.5, angle(0)));
    expect(boundsOf(narrow)).toEqual(freshOfBounds(narrow));
  });
});

describe('素子にもっと近い点（ENG-03）', () => {
  it('細かい格子で、素子から 0.001 波長の所まで近づいても、差は 10⁻⁴ 倍まで', () => {
    const [columns, rows] = [27, 8000]; // 真ん中の列が、ちょうど素子 1 の真上になる
    const grid = createFieldGrid(columns, rows);
    let worst = 0;
    for (const state of [make(3, 1, angle(0)), ...[-20, 20].map((frequency) => tuned(make(3, 1, angle(0)), frequency))]) {
      grid.update(state);
      for (let row = rows - 100; row < rows; row += 1) {
        const y = ((rows - row - 0.5) * 20) / rows;
        const { aligned } = naiveField({ ...state.setting, active: 3 }, 0, y, 0);
        worst = Math.max(worst, Math.abs((grid.cos[row * columns + 13] ?? Number.NaN) - fieldAt(state, 0, y).value) / aligned);
      }
    }
    expect(worst).toBeLessThan(1e-4 / 2);
  });
});

describe('図のいちばん遠い隅（ENG-04）', () => {
  it('いちばん大きいアレイを、細かい格子で計算しても、隅まで値がある', () => {
    const grid = createFieldGrid(540, 400);
    for (const state of [make(12, 1.5, angle(60)), tuned(make(12, 1.5, angle(60)), 20)]) {
      grid.update(state);
      const [x, y] = [13.5 - 0.025, 20 - 0.025];
      const { aligned } = naiveField({ ...state.setting, active: 12 }, x, y, 0);
      expect(Math.abs((grid.cos[539] ?? Number.NaN) - fieldAt(state, x, y).value) / aligned).toBeLessThan(1e-4);
      expect([grid.cos, grid.sin].every((values) => values.every(Number.isFinite))).toBe(true);
    }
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
      STANDARD,
      tuned(STANDARD, 1),
      tuned(STANDARD, -20),
      { ...tuned(STANDARD, -20), active: 5 },
      { ...STANDARD, active: 5 }, // 0% に戻す
      tapered(STANDARD, 40),
      tapered(STANDARD, 41),
      tapered(tuned(STANDARD, 7), 41),
      { ...middle, setting: { ...middle.setting, edge: 41 } },
      { ...middle, setting: { ...middle.setting, edge: 20 } },
      middle, // 100% に戻す
      focused(STANDARD, 8),
      focused(STANDARD, 9),
      STANDARD, // 「遠く」に戻す
      focused(STANDARD, 9),
      focused(make(8, 0.5, angle(1)), 9),
      focused(tapered(make(8, 0.5, angle(1)), 40), 9),
      focused(make(8, 1, angle(30)), 4),
      focused(make(8, 1, angle(-30)), 4), // 遠くでは ±30° が同じ波になるが、集めている間は違う（5A-05）
      focused(make(8, 1, angle(30)), 4),
      make(8, 1, angle(30)),
      middle,
    ];
    for (const state of steps) {
      grid.update(state);
      expect(copyOf(grid)).toEqual(freshOf(state));
    }
  });

  it('端の強さや、集める距離だけが変わったときは、足し直すだけで、素子ごとの波は作り直さない（設計書 AD-38、PRF-03）', () => {
    const grid = createFieldGrid(COLUMNS, ROWS);
    grid.update(STANDARD);
    /** 素子からの距離を測り直した回数。素子ごとの波を作るときだけ、点の数だけ測る */
    const measured = (state: State): number => {
      const spy = vi.spyOn(Math, 'sqrt');
      try {
        grid.update(state);
        return spy.mock.calls.length;
      } finally {
        spy.mockRestore();
      }
    };
    expect([tapered(STANDARD, 40), tapered(STANDARD, 20), STANDARD].map(measured)).toEqual([0, 0, 0]);
    // 集める距離と、集めたままの角度も。集める点から素子までの 8 つの道のりだけを測る（設計書 9.4、PRF-04）
    expect([focused(STANDARD, 8), focused(STANDARD, 4), focused(make(8, 0.5, angle(9)), 4), STANDARD].map(measured)).toEqual([8, 8, 8, 0]);
    expect(measured({ ...STANDARD, setting: { ...STANDARD.setting, spacing: 0.6 } })).toBeGreaterThan(COLUMNS * ROWS);
  });

  it('時刻だけが変わったときは、何も計算し直さない', () => {
    const grid = createFieldGrid(COLUMNS, ROWS);
    grid.update(STANDARD);
    grid.cos.fill(7);
    grid.update({ ...STANDARD, tick: 9 });
    expect(grid.cos.every((value) => value === 7)).toBe(true);
  });
});

describe('格子の形（ENG-03）', () => {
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
