// 見る向きの決め方（docs/architecture.md 4.9、AD-20）。`State` には入れず、見え方として持つ。文字は含まない。
import { type Emission, readingOf } from '../engine';

/** sin や角度の比べで、丸めの誤差を同じとみなす幅 */
const NEAR = 1e-9;

/** 「ビーム」の向き（度）。目標の角度か、位相差で決まる、正面にいちばん近い、そろう向き。同じ近さなら正の側。無ければ正面 */
export function beamAngleOf(emission: Emission): number {
  const { steer } = emission.setting;
  if (steer.by === 'angle') return steer.angle;
  const nearest = (best: number | null, angle: number): number => (best === null || Math.abs(angle) <= Math.abs(best) + NEAR ? angle : best); // 小さい順なので、同じ近さなら、後の正の側を取る
  return readingOf(emission).aligned.reduce<number | null>(nearest, null) ?? 0;
}
