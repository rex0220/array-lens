// 端を弱めたときの、どの素子も 100% のときとの違い（UI-20・22、docs/architecture.md 7.6・7.7）。文字は含まない。
import { atEven, decibelsOf, type Emission, readingOf, strengthsOf, topOf } from '../engine';

/** 強さは dB で、0 dB は、どの素子も 100% で、全部がそろったとき。幅は度。無いものと、決まらないものは `null` */
export interface Levels {
  readonly beam: number | null;
  readonly width: number | null;
  readonly side: number | null;
}
export interface Taper {
  /** どの素子も 100% のとき。周波数と、出している素子は、いまと同じ */
  readonly even: Levels;
  readonly now: Levels;
}

function levelsOf(emission: Emission): Levels {
  const { main, width, side } = readingOf(emission);
  return { beam: main.length === 0 ? null : decibelsOf(topOf(emission)), width, side: side === null ? null : decibelsOf(side.strength) };
}

export const taperOf = (emission: Emission): Taper => ({ even: levelsOf({ ...emission, setting: atEven(emission.setting) }), now: levelsOf(emission) });

/** 出している素子の強さの合計。100% の素子の、いくつ分か */
export const totalOf = ({ setting, active }: Emission): number => strengthsOf(setting).slice(0, active).reduce((sum, strength) => sum + strength, 0);
