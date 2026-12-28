// 放射パターンの線と置き場所（docs/architecture.md 4.7）。上が正面の半円で、正の角度は右。React と DOM は使わない。
import { decibelsOf, type Emission, nullsOf, patternOf } from '../../engine';
import type { Point } from './plot';

/** 中心の強さ（dB）。外の円は 0 dB。これより弱い所は、中心に置く */
const CENTER = -40;

/** 円を引く強さ（dB） */
export const RINGS = [0, -10, -20, -30] as const;

/** 線を引く向き（度） */
export const SPOKES = [-90, -60, -30, 0, 30, 60, 90] as const;

/** 強さ（dB）を表す、中心からの長さ。外の円が 1 */
export const reachOf = (decibels: number): number => Math.max(0, 1 - decibels / CENTER);

/** angle の向きへ、中心から reach だけ離れた点。上が正 */
export const pointToward = (angle: number, reach: number): Point => ({ x: reach * Math.sin((angle * Math.PI) / 180), y: reach * Math.cos((angle * Math.PI) / 180) });

/** 放射パターンの線。−90° から 90° へ。0.25° ごとの点では、細い切れ込みの底に届かないことがあるので、消える向きの点を足す */
export function patternLineOf(emission: Emission): readonly Point[] {
  const strengths = patternOf(emission);
  const points = Array.from(strengths, (strength, index) => ({ angle: (index * 180) / (strengths.length - 1) - 90, reach: reachOf(decibelsOf(strength)) }));
  const zeros = nullsOf(emission).map((angle) => ({ angle, reach: 0 }));
  return [...points, ...zeros].sort((a, b) => a.angle - b.angle).map(({ angle, reach }) => pointToward(angle, reach));
}

/** 図の欄の中での置き場所（ピクセル） */
export interface PolarFrame {
  readonly center: Point;
  readonly radius: number;
  /** 文字の大きさ */
  readonly letter: number;
  /** 円の強さと、線の向きのうち、数を書くもの。狭いと、間を抜く */
  readonly rings: readonly number[];
  readonly spokes: readonly number[];
}

/** 半円と、まわりに書く向きの数を、欄にいちばん大きく収める。text は、ふつうの文字の大きさを 1 とした倍率 */
export function polarFrameOf(width: number, height: number, text: number, isSmall: boolean): PolarFrame {
  const letter = (isSmall ? 10 : 12) * text;
  const isNarrow = isSmall || width < letter * 14; // 両脇に数を書くと、図が小さくなりすぎる
  const [above, below, beside] = [letter * 1.7, letter * 0.6, letter * (isNarrow ? 1.3 : 3.6)];
  const radius = Math.max(0, Math.min(width / 2 - beside, height - above - below));
  const isTight = radius < letter * 6;
  return {
    center: { x: width / 2, y: above + radius + (height - above - below - radius) / 2 },
    radius,
    letter,
    rings: isSmall ? [] : RINGS.filter((ring) => ring === 0 || (radius >= letter * 14 || (ring === -20 && radius >= letter * 8))),
    spokes: SPOKES.filter((spoke) => (isNarrow ? Math.abs(spoke) <= 30 : !isTight || spoke % 90 === 0)),
  };
}
