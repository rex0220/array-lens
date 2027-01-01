import { describe, expect, it } from 'vitest';
import { arrowsAt, fieldAt, readingOf, type State, type Steer, waveWeights } from '../src/engine';
import { advance } from '../src/engine/state';
import { gathersInView } from '../src/engine/wave';
import { naiveField } from './naive';

const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const phase = (value: number): Steer => ({ by: 'phase', phase: value });
const steady = (elements: number, spacing: number, steer: Steer, active = elements, tick = 0): State => ({ setting: { elements, spacing, steer }, active, tick, switching: null });

/** もとの周波数での、範囲の端と、その間の設定 */
const ORIGINALS: State[] = [2, 3, 8, 12].flatMap((elements) =>
  [0.25, 0.5, 1.2, 1.5].flatMap((spacing) => [angle(-60), angle(0), angle(30), angle(60), phase(-180), phase(77), phase(180)].flatMap((steer) => [1, elements].map((active) => steady(elements, spacing, steer, active)))),
);
/** 周波数だけを変えた状態（PHY-10） */
const tuned = (state: State, frequency: number): State => ({ ...state, setting: { ...state.setting, frequency } });
/** 端の強さだけを変えた状態（PHY-12） */
const tapered = (state: State, edge: number): State => ({ ...state, setting: { ...state.setting, edge } });
const STATES: State[] = [...ORIGINALS, ...[-20, 7, 20].flatMap((frequency) => ORIGINALS.map((state) => tuned(state, frequency))), ...ORIGINALS.map((state) => tapered(state, 20)), ...ORIGINALS.map((state) => tapered(tuned(state, 20), 63))];
const POINTS: [x: number, y: number][] = [[0, 20], [-13.5, 0], [13.5, 20], [3.21, 0.4], [-7.77, 11.1]];

describe('1 点の波（PHY-01）', () => {
  it('企画書 3 章の式を、そのまま書いた計算と同じ', () => {
    let worst = 0;
    for (const state of STATES) {
      for (const [x, y] of POINTS) {
        for (const tick of [0, 5, 16, 63]) {
          const naive = naiveField({ ...state.setting, active: state.active }, x, y, tick / 64);
          worst = Math.max(worst, Math.abs(fieldAt({ ...state, tick }, x, y).value - naive.value) / naive.aligned);
        }
      }
    }
    expect(worst).toBeLessThan(1e-12);
  });

  it('平均した強さは、1 周期の値の 2 乗の平均', () => {
    for (const state of STATES.filter((_, index) => index % 7 === 0)) {
      for (const [x, y] of POINTS) {
        const squares = Array.from({ length: 64 }, (_, tick) => fieldAt({ ...state, tick }, x, y).value ** 2);
        expect(fieldAt(state, x, y).mean).toBeCloseTo(squares.reduce((sum, value) => sum + value, 0) / 64, 10);
      }
    }
  });

  it('波は、外へ進む。1/16 周期で 1/16 波長', () => {
    const one = steady(2, 0.5, angle(0), 1); // 素子 0 だけ。位置は x = −0.25
    const at = (y: number, tick: number): number => fieldAt({ ...one, tick }, -0.25, y).value * Math.sqrt(y + 0.05);
    for (const y of [1, 2.3, 9.9]) expect(at(y + 1 / 16, 10 + 4)).toBeCloseTo(at(y, 10), 10);
    expect(at(3, 0)).toBeCloseTo(1, 10); // 時刻 0 で、素子からちょうど 3 波長の所は、山
  });

  it('周波数を変えると、山の間が 1/r 倍になり、1/16 周期で、その 1/16 だけ外へ進む。弱まり方は変わらない（PHY-10）', () => {
    for (const frequency of [-20, 20]) {
      const one = tuned(steady(2, 0.5, angle(0), 1), frequency);
      const length = 1 / (1 + frequency / 100); // いまの波長を、もとの波長で数えたもの
      const at = (y: number, tick: number): number => fieldAt({ ...one, tick }, -0.25, y).value * Math.sqrt(y + 0.05);
      for (const y of [1, 2.3, 9.9]) {
        expect(at(y + length / 16, 10 + 4)).toBeCloseTo(at(y, 10), 10);
        expect(at(y + length, 10)).toBeCloseTo(at(y, 10), 10);
      }
      expect(at(3 * length, 0)).toBeCloseTo(1, 10);
      expect(fieldAt(one, -0.25, 5).mean / fieldAt(one, -0.25, 20).mean).toBeCloseTo(20.05 / 5.05, 10);
    }
  });

  it('遠ざかるほど、振れ幅は距離の平方根に反比例して小さくなる', () => {
    const one = steady(2, 0.5, angle(0), 1);
    expect(fieldAt(one, -0.25, 5).mean / fieldAt(one, -0.25, 20).mean).toBeCloseTo(20.05 / 5.05, 10);
  });

  it('時刻の値は、2 枚の絵を waveWeights で混ぜたもの', () => {
    expect(waveWeights(0)).toEqual({ cos: 1, sin: 0 });
    const state = steady(8, 0.5, angle(30));
    const [cos, sin] = [fieldAt(state, 2, 9).value, fieldAt({ ...state, tick: 16 }, 2, 9).value];
    for (const tick of [1, 23, 48]) {
      const weights = waveWeights(tick);
      expect(fieldAt({ ...state, tick }, 2, 9).value).toBeCloseTo(cos * weights.cos + sin * weights.sin, 12);
    }
  });

  it('ちょうど 1 周期で、すべての点が、まったく同じ値に戻る（ENG-02）', () => {
    const state = steady(8, 0.5, angle(30), 8, 7);
    for (const [x, y] of POINTS) expect(fieldAt(advance(state, 64), x, y)).toEqual(fieldAt(state, x, y));
  });
});

describe('遠くの波と、放射パターン（PHY-03、GEN-02、TST-02）', () => {
  it('10 万波長の所で測った強さが、放射パターンと合う。左右の符号も', () => {
    let worst = 0;
    for (const state of STATES) {
      for (const degrees of [-90, -56.4, -30, 0, 12.5, 30, 60, 90]) {
        const [across, along] = [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)];
        const far = fieldAt(state, 1e5 * across, 1e5 * along).mean * 2 * 1e5; // 弱まった分を戻す
        worst = Math.max(worst, Math.abs(far / state.setting.elements ** 2 - arrowsAt(state, degrees).strength));
      }
    }
    expect(worst).toBeLessThan(5e-3);
  });

  it('+30° へ向けたビームは、図の右側に出る', () => {
    const [x, y] = [15 * Math.sin(Math.PI / 6), 15 * Math.cos(Math.PI / 6)];
    const state = steady(8, 0.5, angle(30));
    expect(fieldAt(state, x, y).mean).toBeGreaterThan(50 * fieldAt(state, -x, y).mean);
  });
});

describe('有限の値（ENG-04、TST-02）', () => {
  it('素子の真上でも、有限の値になる', () => {
    for (const state of STATES) {
      const { elements, spacing } = state.setting;
      for (let n = 0; n < elements; n += 1) {
        const { value, mean } = fieldAt(state, (n - (elements - 1) / 2) * spacing, 0);
        expect(Number.isFinite(value) && Number.isFinite(mean)).toBe(true);
      }
    }
    expect(fieldAt(steady(3, 1, angle(0), 1), -1, 0).value).toBeCloseTo(1 / Math.sqrt(0.05), 12);
  });

  it('100 万波長より遠い点と、有限でない点は、呼ぶ側の誤りなので例外にする', () => {
    const state = steady(8, 0.5, angle(0));
    for (const [x, y] of [[1e6, 1e6], [-1e6, 0]] as const) expect(Object.values(fieldAt(state, x, y)).every(Number.isFinite)).toBe(true);
    for (const [x, y] of [[1e155, 0], [0, 1e155], [-1000001, 0], [0, 1000001], [Number.NaN, 1], [1, Number.NaN], [Number.POSITIVE_INFINITY, 1]] as const) expect(() => fieldAt(state, x, y)).toThrow(RangeError);
  });

  it('返す値は凍結してある（ENG-05）', () => {
    expect(Object.isFrozen(fieldAt(steady(8, 0.5, angle(0)), 0, 1))).toBe(true);
  });
});

describe('図の中で、ビームにまとまるか（PHY-05、設計書 3.6）', () => {
  const gathers = (elements: number, spacing: number, steer: Steer, active = elements): boolean | null => readingOf({ setting: { elements, spacing, steer }, active }).gathers;

  it('正面では、4 素子はいつもまとまる。8 素子は間隔 1.07 から、12 素子は 0.71 から、まとまらない', () => {
    const firstFailure = (elements: number): number | undefined =>
      Array.from({ length: 126 }, (_, index) => (25 + index) / 100).find((spacing) => gathers(elements, spacing, angle(0)) === false);
    expect([4, 8, 12].map(firstFailure)).toEqual([undefined, 1.07, 0.71]);
  });

  it('向きを曲げると、まとまりやすくなる（12 素子・間隔 0.8）', () => {
    expect([0, 30, 60, -30, -60].map((degrees) => gathers(12, 0.8, angle(degrees)))).toEqual([false, true, true, true, true]);
  });

  it('一部だけ出したときは、出している素子の中心から見る', () => {
    expect([gathers(8, 1.2, angle(0)), gathers(8, 1.2, angle(0), 4)]).toEqual([false, true]);
    expect([2, 3, 4, 5, 6, 7, 8].map((active) => gathers(8, 0.5, angle(30), active))).toEqual(Array.from({ length: 7 }, () => true));
  });

  it('端を弱めると、まとまりやすくなる。8 素子・間隔 1.2・正面は、27% でまとまり、28% ではまとまらない（PHY-13、3A-02）', () => {
    /** 図の奥（0, 20）での強さの、波がすべてそろったときとの比 */
    const ratioAt = (edge: number): number => {
      const at = (periods: number) => naiveField({ elements: 8, spacing: 1.2, steer: angle(0), active: 8, edge }, 0, 20, periods);
      return (at(0).value ** 2 + at(0.25).value ** 2) / at(0).aligned ** 2;
    };
    const gathersAt = (edge: number): boolean | null => readingOf({ setting: { elements: 8, spacing: 1.2, steer: angle(0), edge }, active: 8 }).gathers;
    expect([27, 28].map((edge) => [ratioAt(edge).toFixed(4), gathersAt(edge)])).toEqual([['0.5069', true], ['0.4999', false]]);
    for (let edge = 20; edge <= 100; edge += 1) expect(gathersAt(edge)).toBe(ratioAt(edge) >= 0.5);
  });

  it('図の端まで少しずつ進んで求める、別の計算と同じ', () => {
    /** 出している素子の真ん中から、図の外へ出る直前まで進み、そこの強さを、すべてそろった場合の半分と比べる */
    const naiveRatio = (elements: number, spacing: number, degrees: number, active: number, frequency = 0): number => {
      const across = Math.sin((degrees * Math.PI) / 180) / (1 + frequency / 100); // ビームが動いた先（PHY-11）
      const along = Math.sqrt(1 - across ** 2);
      let [x, y] = [((active - elements) / 2) * spacing, 0];
      while (Math.abs(x) < 13.5 && y < 20) [x, y] = [x + across / 500, y + along / 500];
      const at = (periods: number) => naiveField({ elements, spacing, steer: { by: 'angle', angle: degrees }, active, frequency }, x, y, periods);
      return (at(0).value ** 2 + at(0.25).value ** 2) / at(0).aligned ** 2;
    };
    const wrong: string[] = [];
    const lopsided: string[] = [];
    let count = 0;
    for (const elements of [6, 9, 12]) {
      for (const spacing of [0.5, 0.8, 0.85, 0.9, 1.05, 1.2, 1.5]) {
        for (const degrees of [0, 20, 33, 45, 60]) {
          for (const active of [2, elements - 3, elements - 1, elements]) {
            const answers = [degrees, -degrees].map((side) => {
              const ratio = naiveRatio(elements, spacing, side, active);
              const answer = gathers(elements, spacing, angle(side), active);
              if (Math.abs(ratio - 0.5) > 0.005 && answer !== ratio > 0.5) wrong.push(`${elements} ${spacing} ${side} ${active}: ${ratio}`);
              count += 1;
              return answer;
            });
            if (answers[0] !== answers[1]) lopsided.push(`${elements} ${spacing} ${degrees} ${active}`);
          }
        }
      }
    }
    expect([wrong, count]).toEqual([[], 840]);
    expect(lopsided.length).toBeGreaterThan(0); // 一部だけ出すと、右と左で、図の端までの長さが違う

    // 周波数を変えると、いまの波長で数えたアレイの長さが変わるので、答えも変わる
    const answers = new Map<string, boolean[]>();
    for (const elements of [8, 12]) {
      for (const spacing of [0.5, 0.7, 0.85, 1.05, 1.2]) {
        for (const degrees of [0, -33, 45]) {
          for (const active of [elements - 3, elements]) {
            for (const frequency of [-20, 20]) {
              const ratio = naiveRatio(elements, spacing, degrees, active, frequency);
              const { gathers: answer } = readingOf({ setting: { elements, spacing, steer: angle(degrees), frequency }, active });
              if (answer === null || (Math.abs(ratio - 0.5) > 0.005 && answer !== ratio > 0.5)) wrong.push(`${elements} ${spacing} ${degrees} ${active} ${frequency}%: ${ratio}`);
              else answers.set(`${elements} ${spacing} ${degrees} ${active}`, [...(answers.get(`${elements} ${spacing} ${degrees} ${active}`) ?? []), answer]);
            }
          }
        }
      }
    }
    expect([wrong, answers.size]).toEqual([[], 60]);
    expect([...answers.values()].filter(([low, high]) => low !== high).length).toBeGreaterThan(0);
  });

  it('横へ外れた向きは、図の横の端で判断する（12 素子・間隔 1.2・60°）', () => {
    // 図の端までの線は 15.6 波長。横の端を見ずに奥行き 20 波長まで延ばすと、40 波長先を見てしまい、まとまることになる
    expect(gathers(12, 1.2, angle(60))).toBe(false);
  });

  it('メインローブが 2 つになる、もとの周波数のどの設定でも、2 つの答えは同じ', () => {
    let [pairs, split] = [0, 0];
    for (let elements = 2; elements <= 12; elements += 1) {
      for (let hundredths = 50; hundredths <= 150; hundredths += 1) {
        const setting = { elements, spacing: hundredths / 100, steer: phase(180) };
        for (let active = 2; active <= elements; active += 1) {
          const [left, right, ...more] = readingOf({ setting, active }).main;
          if (left === undefined || right === undefined || more.length > 0) throw new Error('2 つのはず');
          pairs += 1;
          if (gathersInView(setting, active, left) !== gathersInView(setting, active, right)) split += 1;
        }
      }
    }
    expect([pairs, split]).toEqual([6666, 0]);
  });

  it('周波数を変えると、2 つの答えが分かれることがある。両方がまとまるときだけ、まとまるとする（PHY-11、2B-01）', () => {
    let pairs = 0;
    const [split, wrong]: [string[], string[]] = [[], []];
    for (let elements = 2; elements <= 12; elements += 1) {
      for (let hundredths = 25; hundredths <= 150; hundredths += 1) {
        for (let frequency = -20; frequency <= 20; frequency += 1) {
          const setting = { elements, spacing: hundredths / 100, steer: phase(180), ...(frequency === 0 ? {} : { frequency }) };
          for (let active = 2; active <= elements; active += 1) {
            const { main, gathers: answer } = readingOf({ setting, active });
            if (main.length === 0) continue;
            const sides = main.map((side) => gathersInView(setting, active, side));
            const where = `${elements} ${active} ${hundredths / 100} ${frequency}%`;
            pairs += 1;
            if (sides[0] !== sides[1]) split.push(where);
            if (sides.length !== 2 || answer !== !sides.includes(false)) wrong.push(where);
          }
        }
      }
    }
    expect([pairs, wrong]).toEqual([269_940, []]);
    // どれも、12 個のうち 11 個を出し、大きく下げたとき
    expect(split).toEqual(['1.07 -15', '1.08 -17', '1.08 -16', '1.09 -19', '1.09 -18', '1.09 -17', '1.1 -20', '1.1 -19', '1.11 -20'].map((each) => `12 11 ${each}%`));
  });

  it('答えが分かれる設定の、左と右の強さの比を、別に計算する（2B-01）', () => {
    // 11 個の素子の中心は −0.535。左は横の端（−13.5）、右は奥の端（20）に出る
    const xs = Array.from({ length: 11 }, (_, n) => (n - 5.5) * 1.07);
    const root = -0.535;
    const sine = 0.5 / (1.07 * 0.85);
    const ratios = [-1, 1].map((side) => {
      const length = Math.min((13.5 - side * root) / sine, 20 / Math.sqrt(1 - sine ** 2));
      const [x, y] = [root + side * length * sine, length * Math.sqrt(1 - sine ** 2)];
      let [cos, sin, most] = [0, 0, 0];
      for (const [n, from] of xs.entries()) {
        const distance = Math.hypot(x - from, y);
        const size = 1 / Math.sqrt(distance + 0.05);
        cos += size * Math.cos(2 * Math.PI * 0.85 * distance + n * Math.PI);
        sin += size * Math.sin(2 * Math.PI * 0.85 * distance + n * Math.PI);
        most += size;
      }
      return (cos ** 2 + sin ** 2) / most ** 2;
    });
    expect(ratios.map((ratio) => ratio.toFixed(3))).toEqual(['0.496', '0.507']);
    expect(readingOf({ setting: { elements: 12, spacing: 1.07, steer: phase(180), frequency: -15 }, active: 11 }).gathers).toBe(false);
  });

  it('メインローブが 2 つのときと、無いとき', () => {
    expect(gathers(2, 0.5, phase(180))).toBe(true);
    expect(gathers(12, 1.5, phase(180))).toBe(false);
    expect([gathers(8, 0.25, phase(180)), gathers(8, 0.5, angle(30), 1)]).toEqual([null, null]);
  });
});
