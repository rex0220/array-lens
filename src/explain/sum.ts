// 矢印の足し算と、位相差の読み方（docs/architecture.md 4.8・4.10）。文字は含まない。
import { arrowsAt, type ArrowSum, atOriginal, phaseOf, type Setting, shiftsOf, wrapDegrees } from '../engine';

/** 丸めの誤差を同じとみなす幅（度） */
const NEAR = 1e-9;

/** これより弱ければ、0 とみなす（強さの 100 万分の 1、−60 dB） */
export const isAlmostZero = (strength: number): boolean => strength < 1e-6;

/** 隣の素子の矢印との、向きの差（度） */
export interface Gap {
  /** 道のりの分と、ずらした分と、その和 */
  readonly path: number;
  readonly shift: number;
  readonly total: number;
  /** 和が ±180° を越えたとき、同じ向きを表す、−180° より大きく 180° 以下の角度。越えなければ `null` */
  readonly same: number | null;
}

/** 隣どうしの矢印の、向きの差（度）。番号の順に、出している数より 1 つ少ない */
export const gapsOf = ({ arrows }: ArrowSum): readonly number[] => arrows.slice(1).map(({ path, shift }, n) => path + shift - (arrows[n]!.path + arrows[n]!.shift));

/** 出している素子が 1 個なら、隣が無いので `null` */
export function gapOf({ arrows }: ArrowSum): Gap | null {
  const next = arrows[1]; // 素子 0 の分はどちらも 0 なので、素子 1 の値が、隣との差になる
  if (next === undefined) return null;
  const { path, shift } = next;
  const total = path + shift;
  if (Math.abs(total) <= 180 + NEAR) return { path, shift, total, same: null };
  const rest = total - 360 * Math.round(total / 360);
  return { path, shift, total, same: rest <= -180 + NEAR ? rest + 360 : rest };
}

/** 矢印をつないだ形（4.9）。1 本だけ・まっすぐ・輪・行って戻る・曲がる */
export type Shape = 'single' | 'straight' | 'loop' | 'zigzag' | 'bend';

/** 形は、選び方でなく、足し算の結果から決める（AD-20）。top は、波がすべてそろった向きの強さ */
export function shapeOf(sum: ArrowSum, top: number): Shape {
  const gap = gapOf(sum);
  if (gap === null) return 'single';
  if (sum.strength >= 0.999 * top) return 'straight';
  if (!isAlmostZero(sum.strength)) return 'bend';
  return 180 - Math.abs(gap.same ?? gap.total) <= 1 ? 'zigzag' : 'loop';
}

/** 隣との位相差として示す、1 つの値（度）。集めている間は素子ごとに違うので `null`。素子が 2 個なら、隣は 1 組だけなので、その差（PHY-14、P107） */
export function stepOf(setting: Setting): number | null {
  const { elements, spacing, steer, focus } = setting;
  if (focus === undefined) return phaseOf(spacing, steer);
  if (elements > 2) return null;
  const [first, second] = shiftsOf(setting);
  return wrapDegrees(second! - first!);
}

/** 目標の角度で操作しているときの、±180° に折り返す前の位相差（DEF-02）。折り返していなければ `null` */
export function unwrappedPhaseOf(setting: Setting): number | null {
  const { elements, spacing, steer } = setting;
  if (steer.by === 'phase' || setting.focus !== undefined) return null; // 集めている間は、隣との差が 1 つの値でない
  const { path } = gapOf(arrowsAt({ setting: atOriginal(setting), active: elements }, steer.angle))!; // 道のりの差を打ち消す分だけ、ずらす
  return Math.abs(path + phaseOf(spacing, steer)) < NEAR ? null : 0 - path;
}
