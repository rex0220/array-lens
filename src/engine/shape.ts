// 強さの山の形（設計書 3.4・7.4、AD-04・36・37）。隣どうしのずれ ψ（度）だけで決まり、間隔・向き・周波数にはよらない。
import { RANGES, type Setting, strengthsOf } from './setting';

/** 波が全部そろった頂上の、両側の形。強さは、頂上を 1 とする */
export interface Shape {
  /** 強さが半分になる、いちばん小さいずれ */
  readonly half: number;
  /** 頂上から、初めの谷までのずれ。同じ強さなら、初めて 0 になる所（PHY-04） */
  readonly valley: number;
  /** サイドローブの山になるずれと、その強さ。0〜360° の間 */
  readonly peaks: readonly { readonly turn: number; readonly strength: number }[];
  /** 強さが 0 になるずれ。0〜360° の間で、小さい順。同じ強さなら、360° を個数で割った所なので、`null` */
  readonly zeros: readonly number[] | null;
}

const radiansOf = (turn: number): number => (turn * Math.PI) / 180;

/** low で真、high で偽になる条件の、変わり目 */
function turningPoint(low: number, high: number, holds: (value: number) => boolean): number {
  let [inside, outside] = [low, high];
  for (let count = 0; count < 60; count += 1) {
    const middle = (inside + outside) / 2;
    if (holds(middle)) inside = middle;
    else outside = middle;
  }
  return (inside + outside) / 2;
}

/** どの素子も 100% の形。0 になる所が式で決まる。v1.2.0 までと、ビットまで同じ値にする（AD-36） */
function evenShapeOf(active: number): Shape {
  /** 矢印の和の長さの 2 乗を展開したもの。k 個離れた素子の組は active − k 組ある */
  const sumOver = (term: (k: number) => number): number => Array.from({ length: active - 1 }, (_, index) => (active - index - 1) * term(index + 1)).reduce((sum, value) => sum + value, 0);
  const strength = (turn: number): number => (active + 2 * sumOver((k) => Math.cos(k * radiansOf(turn)))) / (active * active);
  const isRising = (turn: number): boolean => sumOver((k) => k * Math.sin(k * radiansOf(turn))) < 0;

  // 強さが 0 になるずれは 360°k / active。隣り合う 0 の間に、山が 1 つずつある
  const zero = (k: number): number => (360 * k) / active;
  const peaks = Array.from({ length: Math.max(0, active - 2) }, (_, index) => turningPoint(zero(index + 1), zero(index + 2), isRising));
  return { half: turningPoint(0, zero(1), (turn) => strength(turn) > 0.5), valley: zero(1), peaks: peaks.map((turn) => ({ turn, strength: strength(turn) })), zeros: null };
}

/** 傾きの向きを調べる刻み（度）。起こりうる形の全部で、隣り合う山と谷は 0.17° 以上離れている（付録 G.3） */
const SCAN = 0.1;

/** 谷に残る長さ（頂上との比）が、これより短ければ 0 とみなす（AD-37） */
const ZERO = 1e-9;

/** 端を弱めた形。0 になる所が式で決まらないので、傾きの向きが変わる所を、頂上から順に探す */
function taperedShapeOf(strengths: readonly number[]): Shape {
  const total = strengths.reduce((sum, value) => sum + value, 0);
  /** k 個離れた素子の組の、強さの積の合計。番号は k − 1 */
  const pairs = Array.from({ length: strengths.length - 1 }, (_, index) => strengths.slice(index + 1).reduce((sum, value, n) => sum + value * (strengths[n] as number), 0));
  const isRising = (turn: number): boolean => pairs.reduce((sum, pair, index) => sum + (index + 1) * pair * Math.sin((index + 1) * radiansOf(turn)), 0) < 0;
  /** 矢印の和の長さ（頂上との比）。展開した式では、0 の所に 10⁻⁸ ほど残るので、矢印を 1 本ずつ足す */
  const lengthAt = (turn: number): number => {
    let [x, y] = [0, 0];
    for (const [n, strength] of strengths.entries()) {
      x += strength * Math.cos(n * radiansOf(turn));
      y += strength * Math.sin(n * radiansOf(turn));
    }
    return Math.hypot(x, y) / total;
  };

  const [tops, valleys]: [number[], number[]] = [[], []];
  let wasRising = false; // 頂上からは、下る
  for (let index = 1; (index + 1) * SCAN < 180; index += 1) {
    const [from, to] = [index * SCAN, (index + 1) * SCAN];
    if (isRising(to) === wasRising) continue;
    const before: boolean = wasRising;
    (before ? tops : valleys).push(turningPoint(from, to, (turn) => isRising(turn) === before));
    wasRising = !before;
  }
  (wasRising ? tops : valleys).push(180); // 180° の両側は同じ形なので、いつも山か谷になる

  /** 180° から先は、手前を写す */
  const mirrored = (turns: readonly number[]): number[] => [...turns, ...turns.filter((turn) => turn < 180).map((turn) => 360 - turn).reverse()];
  const valley = valleys[0] as number; // 山があれば、その手前に谷がある。山が無ければ、180° が谷
  return {
    half: turningPoint(0, valley, (turn) => lengthAt(turn) ** 2 > 0.5),
    valley,
    peaks: mirrored(tops).map((turn) => ({ turn, strength: lengthAt(turn) ** 2 })),
    zeros: mirrored(valleys.filter((turn) => lengthAt(turn) < ZERO)),
  };
}

/** どの素子も 100% の形。番号は、出している素子の数。1 個では、どの向きにも同じ強さなので、形が無い */
const EVEN: readonly (Shape | null)[] = Array.from({ length: RANGES.elements.max + 1 }, (_, active) => (active < 2 ? null : evenShapeOf(active)));

/** 端を弱めた形の控え。使ったものだけを持つ。起こりうるものは、全部で 5,280 個 */
const TAPERED = new Map<string, Shape>();

/** 番号 0 から active 個の素子が出す波の、山の形。1 個だけなら `null` */
export function shapeOf(setting: Setting, active: number): Shape | null {
  const { elements, edge = 100 } = setting;
  if (edge === 100 || active < 2) return EVEN[active] ?? null;
  const key = `${elements} ${active} ${edge}`;
  const shape = TAPERED.get(key) ?? taperedShapeOf(strengthsOf(setting).slice(0, active));
  TAPERED.set(key, shape);
  return shape;
}
