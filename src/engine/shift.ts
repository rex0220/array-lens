// 素子の場所と、素子ごとにずらす分（設計書 9.4、PHY-02・14）。長さは、もとの周波数の波長との比（DEF-03）、角度とずらした分は度。
// 素子は y = 0 に並び、中心が原点、番号の増える側が +x。
import { sinDegrees } from './angle';
import { frozen } from './frozen';
import { phaseOf, type Setting, type Steer } from './setting';

/** 素子 n の位置。出している素子が少なくても、動かさない（DEF-04） */
export const positionOf = (n: number, { elements, spacing }: Setting): number => (n - (elements - 1) / 2) * spacing;

export const distanceTo = (dx: number, y: number): number => Math.sqrt(dx * dx + y * y);

export interface Spot {
  readonly x: number;
  readonly y: number;
}

/** アレイの真ん中から、angle の向きへ、distance だけ離れた点 */
export const spotAt = (distance: number, angle: number): Spot => ({ x: distance * sinDegrees(angle), y: distance * sinDegrees(90 - Math.abs(angle)) });

/** 集めるために、素子ごとに先に出す分。番号の順に、素子の数だけで、どれも 0 以上（PHY-14）。「遠く」なら、どれも 0 */
export function leadsOf(setting: Setting): readonly number[] {
  const { elements, focus, steer } = setting;
  if (focus === undefined || steer.by === 'phase') return frozen(Array.from({ length: elements }, () => 0));
  const { x, y } = spotAt(focus, steer.angle);
  const across = sinDegrees(steer.angle);
  return frozen(
    Array.from({ length: elements }, (_, n) => {
      const place = positionOf(n, setting);
      const extra = distanceTo(x - place, y) - (focus - place * across); // まっすぐな波とくらべて、余計に遠い分
      return Math.max(0, 360 * extra); // 式の上では 0 以上。丸めの誤差で、わずかに負になることがある
    }),
  );
}

/**
 * steer へ向けるために、素子ごとにずらす分。正なら遅らせる。「遠く」なら、隣との位相差を、番号の数だけ重ねたもの（PHY-02）。
 * 波の場・格子・矢印・ダイヤルは、すべてこれを使う（設計書 AD-45）
 */
export function shiftsOf(setting: Setting, steer: Steer = setting.steer): readonly number[] {
  const { elements, spacing, focus } = setting;
  if (focus === undefined || steer.by === 'phase') {
    const phase = phaseOf(spacing, steer);
    return frozen(Array.from({ length: elements }, (_, n) => n * phase));
  }
  const step = 360 * spacing * sinDegrees(steer.angle); // 折り返す前の位相差
  return frozen(leadsOf(setting).map((lead, n) => n * step - lead));
}
