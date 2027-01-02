import { describe, expect, it } from 'vitest';
import { createFieldGrid, phaseOf, type State, type Steer } from '../src/engine';
import { advance, switchTo } from '../src/engine/state';
import { type Arc, dialsOf, focusMarkOf, frameOf, frontOf, lookLineOf, placesOf } from '../src/ui/model/plot';
import { naiveFocusTurn } from './naive';

// 波の図に重ねる線とダイヤル（UI-05・07、設計書 4.6）

const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const make = (elements: number, spacing: number, steer: Steer = angle(0), active = elements): State => ({ setting: { elements, spacing, steer }, active, tick: 0, switching: null });
const switched = (elements: number, spacing: number, ticks: number): State => advance(switchTo(make(elements, spacing), angle(30)), ticks);

describe('切り替えの点線（UI-07、PHY-08）', () => {
  /** 弧の上の点。中心は、両端から等しい距離の、y = 0 の所 */
  const pointsOn = ({ radius, from, to }: Arc): { x: number; y: number }[] => {
    const center = (from.x + to.x) / 2 + ((to.y - from.y) * (to.y + from.y)) / (2 * (to.x - from.x));
    return Array.from({ length: 41 }, (_, index) => {
      const x = from.x + ((to.x - from.x) * index) / 40;
      return { x, y: Math.sqrt(Math.max(0, radius ** 2 - (x - center) ** 2)) };
    });
  };

  it('線の上のどの点も、いちばん近い素子から、ちょうど「経過 ÷ 64」波長にある。左から右へ並ぶ', () => {
    for (const [elements, spacing, ticks] of [[8, 0.5, 512], [8, 0.5, 9], [8, 0.5, 16], [2, 1.5, 30], [2, 1.5, 1000], [12, 1.5, 1800], [12, 0.25, 1]] as const) {
      const state = switched(elements, spacing, ticks);
      const arcs = frontOf(state);
      expect(arcs).toHaveLength(elements);
      for (const [n, arc] of arcs.entries()) {
        expect(arc.to.x).toBeGreaterThan(arc.from.x);
        if (n > 0) expect(arc.from.x).toBeGreaterThanOrEqual(arcs[n - 1]!.to.x - 1e-12);
        for (const { x, y } of pointsOn(arc)) expect(Math.min(...placesOf(state.setting).map((place) => Math.hypot(x - place, y)))).toBeCloseTo(ticks / 64, 9);
      }
      // 両端は、アレイの線の上に着く
      expect([arcs[0]!.from.y, arcs.at(-1)!.to.y]).toEqual([0, 0]);
      expect(arcs.at(-1)!.to.x).toBeCloseTo(((elements - 1) * spacing) / 2 + ticks / 64, 9);
    }
  });

  it('円が重なったら、弧の端どうしがつながる', () => {
    const arcs = frontOf(switched(8, 0.5, 512));
    for (const [n, arc] of arcs.slice(1).entries()) expect([arc.from.x - arcs[n]!.to.x, arc.from.y - arcs[n]!.to.y].every((gap) => Math.abs(gap) < 1e-9)).toBe(true);
  });

  it('線の外の画素は、どれも前の波だけ。内側は、どれも新しい波が着いている（格子の目盛りと同じ）', () => {
    const [columns, rows] = [135, 100];
    const grid = createFieldGrid(columns, rows);
    const state = switched(5, 1.1, 640);
    grid.update(state);
    let wrong = 0;
    for (let index = 0; index < columns * rows; index += 1) {
      const [x, y] = [(((index % columns) + 0.5) / columns - 0.5) * 27, (1 - (Math.floor(index / columns) + 0.5) / rows) * 20];
      const isInside = Math.min(...placesOf(state.setting).map((place) => Math.hypot(x - place, y))) < 10;
      if (isInside !== (grid.first[index] as number) < 640) wrong += 1;
    }
    expect(wrong).toBe(0);
  });

  it('落ち着いているときと、切り替えたばかりのときは、線が無い', () => {
    expect([frontOf(make(8, 0.5)), frontOf(switchTo(make(8, 0.5), angle(30)))]).toEqual([[], []]);
  });
});

describe('素子のダイヤル（UI-07）', () => {
  it('隣との針の差が、位相差になる。1 周期で右に 1 回りする。出していなければ、針が無い', () => {
    const state = { ...make(8, 0.5, angle(30), 3), tick: 16 };
    expect(dialsOf(state)).toEqual([90, 0, -90, null, null, null, null, null]);
    expect(phaseOf(0.5, angle(30))).toBe(90);
  });

  it('切り替えの間は、後の位相差で出している', () => {
    expect(dialsOf(switched(2, 0.5, 64))).toEqual([0, -90]);
  });
});

describe('見る向きの線（UI-04）', () => {
  it('出している素子の中心から、その向きへ、図の端まで引く。正の角度は右', () => {
    expect(lookLineOf(make(8, 0.5), 0)).toEqual([{ x: 0, y: 0 }, { x: 0, y: 20 }]);
    const [from, to] = lookLineOf(make(8, 0.5, angle(0), 2), 30);
    expect(from).toEqual({ x: -1.5, y: 0 });
    expect([to.x, to.y].map((each) => Math.round(each * 1e6) / 1e6)).toEqual([Math.round((20 * Math.tan(Math.PI / 6) - 1.5) * 1e6) / 1e6, 20]);
    for (const [degrees, edge] of [[80, 13.5], [-80, -13.5], [90, 13.5], [-90, -13.5]] as const) expect(lookLineOf(make(8, 0.5), degrees)[1].x).toBeCloseTo(edge, 9);
    expect(lookLineOf(make(8, 0.5), 90)[1].y).toBeCloseTo(0, 9);
  });
});

describe('近くの 1 点に集めているとき（UI-24、PHY-14、設計書 9.4・9.5）', () => {
  const focused = (elements: number, spacing: number, degrees: number, focus: number, active = elements): State => {
    const state = make(elements, spacing, angle(degrees), active);
    return { ...state, setting: { ...state.setting, focus } };
  };

  it('円は集めた距離、印は、目標の角度の向きの、その距離の点。図の端ちょうどまでは印を出し、外なら、ビームの線が図から出る所を返す', () => {
    const counts = { inside: 0, outside: 0 };
    for (let degrees = -60; degrees <= 60; degrees += 1) for (let focus = 4; focus <= 20; focus += 1) {
      const mark = focusMarkOf(focused(12, 0.6, degrees, focus))!;
      const [x, y] = [focus * Math.sin((degrees * Math.PI) / 180), focus * Math.cos((degrees * Math.PI) / 180)];
      const isInside = Math.abs(x) <= 13.5 && y <= 20;
      const where = `${degrees}° ${focus}`;
      expect(mark.radius, where).toBe(focus);
      if (isInside) expect([mark.spot!.x, mark.spot!.y], where).toEqual([expect.closeTo(x, 9), expect.closeTo(y, 9)]);
      else {
        expect(mark.spot, where).toBeNull();
        // 図の縁の上で、集める点と同じ向き。点は、その先にある
        expect(Math.max(Math.abs(mark.exit.x) / 13.5, mark.exit.y / 20), where).toBeCloseTo(1, 9);
        expect(mark.exit.x * y - mark.exit.y * x, where).toBeCloseTo(0, 9);
        expect(Math.hypot(mark.exit.x, mark.exit.y), where).toBeLessThan(focus);
      }
      counts[isInside ? 'inside' : 'outside'] += 1;
    }
    expect([focusMarkOf(focused(8, 0.5, 42, 20))!.spot === null, focusMarkOf(focused(8, 0.5, 43, 20))!.spot === null]).toEqual([false, true]); // 9.5 の、43° から
    expect([counts.inside > 1500, counts.outside > 100], JSON.stringify(counts)).toEqual([true, true]);
  });

  it('集めていなければ、無い', () => {
    expect([make(12, 0.6), make(8, 0.5, { by: 'phase', phase: 30 }), switched(8, 0.5, 90)].map(focusMarkOf)).toEqual([null, null, null]);
  });

  it('見る向きの線は、一部だけ出していても、円の真ん中（アレイの真ん中）から。集めないときは、出している素子の中心から', () => {
    for (const degrees of [0, 30, -75]) {
      expect(lookLineOf(focused(8, 0.5, 10, 9, 3), degrees)[0]).toEqual({ x: 0, y: 0 });
      expect(lookLineOf(make(8, 0.5, angle(10), 3), degrees)[0]).toEqual({ x: -1.25, y: 0 });
    }
  });

  it('針の角度は、ずらした分そのもの。左右を入れ替えた向きでも、どの素子にも同じ分まで合う（5A-01）', () => {
    for (const degrees of [30, -30, 0, 60]) for (const tick of [0, 21]) {
      const state = { ...focused(12, 0.6, degrees, 8, 9), tick };
      const dials = dialsOf(state);
      expect(dials.slice(9)).toEqual([null, null, null]);
      for (const [n, dial] of dials.slice(0, 9).entries()) {
        const wanted = (tick / 64) * 360 - 360 * naiveFocusTurn({ elements: 12, spacing: 0.6, active: 9, steer: { by: 'angle', angle: degrees }, focus: 8 }, n);
        expect((dial! - wanted) / 360 - Math.round((dial! - wanted) / 360), `${degrees}° ${n}`).toBeCloseTo(0, 9);
      }
    }
  });
});

describe('絵とダイヤルの置き場所（UI-01・02・12）', () => {
  it('小さい図では、ダイヤルの場所を取らず、欄いっぱいに描く', () => {
    const { width, height, left, top } = frameOf(270, 230, 1, 8, true);
    expect([width, height, left, top]).toEqual([270, 200, 0, 15]);
  });

  it('どの大きさの欄でも、縦横の比は 27:20 のままで、欄からはみ出さず、ダイヤルどうしも重ならない', () => {
    for (const width of [180, 304, 470, 791, 1400]) {
      for (const height of [110, 240, 420, 640, 1000]) {
        for (const text of [1, 1.5, 2]) {
          for (const elements of [2, 8, 12]) {
            const frame = frameOf(width, height, text, elements);
            const { scale, left, top, gap, dial, dialTop } = frame;
            expect(frame.width / frame.height).toBeCloseTo(27 / 20, 9);
            expect(frame.width).toBeCloseTo(27 * scale, 9);
            expect(left >= -1e-9 && top >= 0 && left + frame.width <= width + 1e-9).toBe(true);
            expect(dialTop - dial).toBeGreaterThan(top + frame.height);
            expect(dialTop + dial).toBeLessThanOrEqual(height);
            expect(2 * dial).toBeLessThan(gap);
            expect(((elements - 1) / 2) * gap + dial).toBeLessThanOrEqual(width / 2);
          }
        }
      }
    }
  });
});
