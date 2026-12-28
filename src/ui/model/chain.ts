// 矢印の足し算の線と置き場所（docs/architecture.md 4.8）。素子 0 の矢印は右を向き、時刻で回さない。React と DOM は使わない。
import type { ArrowSum } from '../../engine';
import type { Point } from './plot';

/** 矢印をつなぐ点。初めの点と、矢印の先を、番号の順に。1 本の長さが 1 で、上が正 */
export const chainOf = ({ arrows }: ArrowSum): readonly Point[] => [{ x: 0, y: 0 }, ...arrows.map(({ x, y }) => ({ x, y }))];

/** 矢印の太さ（ピクセル） */
export const WIDTHS = { each: 2.5, sum: 12, small: { each: 1.8, sum: 7 } } as const;

/** 画面での、いちばん長い矢じり（太さ width の矢印） */
const headOf = (width: number): number => 4 + width * 2.2;

/** 縦の広がりの、素子の数との比。どの差でも、これを越えない（2 個のときは 1 本ぶん） */
const TALLEST = 0.7;

/** 欄の中での置き場所。長さの単位は、素子の数の全部と、欄の大きさだけで決める。つないだ形の真ん中を、欄の真ん中に置く。返すのは、点を画面の座標（ピクセル、y は下が正）にする関数 */
export function chainPlacerOf(width: number, height: number, elements: number, chain: readonly Point[], isSmall: boolean): (point: Point) => Point {
  const margin = headOf(isSmall ? WIDTHS.small.sum : WIDTHS.sum) / 2 + 1; // 太い矢印の矢じりの、横への広がり
  const scale = Math.max(0, Math.min((width - 2 * margin) / elements, (height - 2 * margin) / Math.max(1.6, TALLEST * elements)));
  const middle = (values: readonly number[]): number => (Math.min(...values) + Math.max(...values)) / 2;
  const [x0, y0] = [middle(chain.map(({ x }) => x)), middle(chain.map(({ y }) => y))];
  return ({ x, y }) => ({ x: width / 2 + (x - x0) * scale, y: height / 2 - (y - y0) * scale });
}

/** 画面での矢印 1 本。軸は from から neck まで、矢じりは 3 つの角 */
export interface ArrowShape {
  readonly from: Point;
  readonly neck: Point;
  readonly head: readonly [tip: Point, left: Point, right: Point];
}

/** 画面の 2 点を結ぶ矢印。短すぎて向きが分からなければ `null` */
export function arrowBetween(from: Point, to: Point, width: number): ArrowShape | null {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const length = Math.hypot(dx, dy);
  if (length < 1.5) return null;
  const size = Math.min(length * 0.45, headOf(width));
  const [ux, uy] = [dx / length, dy / length];
  const neck = { x: to.x - ux * size, y: to.y - uy * size };
  const corner = (side: number): Point => ({ x: neck.x - uy * size * 0.5 * side, y: neck.y + ux * size * 0.5 * side });
  return { from, neck, head: [to, corner(1), corner(-1)] };
}
