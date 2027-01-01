// 周波数を変えたときの、もととの違い（UI-16・19、docs/architecture.md 6.6・6.7）。文字は含まない。
import { arrowsAt, atOriginal, type Emission, ratioOf, readingOf } from '../engine';

export interface Drift {
  /** 周波数が、もとの何倍か */
  readonly ratio: number;
  /** もとの周波数でのビームの向きと、そのビームの、いまの向き。無ければ空 */
  readonly from: readonly number[];
  readonly to: readonly number[];
  /** もとの向きの、いまの強さ。全部の素子がそろったときとの比。左右に 2 つなら、どちらも同じ。もとのビームが無ければ `null` */
  readonly strength: number | null;
}

export function driftOf(emission: Emission): Drift {
  const { setting, active } = emission;
  const { main: from } = readingOf({ setting: atOriginal(setting), active });
  const [first] = from;
  return { ratio: ratioOf(setting), from, to: readingOf(emission).main, strength: first === undefined ? null : arrowsAt(emission, first).strength };
}
