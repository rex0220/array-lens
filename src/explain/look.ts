// 見る向きの決め方（docs/architecture.md 4.9、AD-20）。`State` には入れず、見え方として持つ。文字は含まない。
import { atOriginal, type Emission, nullsOf, type Range, type Reading, readingOf, type Setting } from '../engine';

/** 設定を変えると付いていく決め方。ビーム・消える向き・サイドローブ */
export const FOLLOWS = ['beam', 'zero', 'side'] as const;
export type Follow = (typeof FOLLOWS)[number];

/** 見る向きの決め方。数は、自分で選んだ角度（度） */
export type Look = Follow | number;

/** 自分で選ぶ向き */
export const LOOK_RANGE: Range = { min: -90, max: 90, step: 1 };

/** ビームの無さ。`beam` は、どの向きにも無い。`original` は、もとのビームは無くなったが、別の向きのビームがある（周波数を下げたときだけ） */
export type BeamLack = 'beam' | 'original';

/** ビームが無ければ、どう無いか。あれば `null`（4.9、2C-01） */
export function lackOf({ active }: Emission, { main, aligned }: Reading): BeamLack | null {
  if (main.length > 0) return null;
  return active > 1 && aligned.length > 0 ? 'original' : 'beam';
}

/** 実際に見ている向き */
export interface Seen {
  readonly angle: number;
  /** 選んだ「消える向き」か「サイドローブ」が、いまの設定に無いか。無ければ、代わりにビームの向きを見る */
  readonly isMissing: boolean;
}

/** 角度の比べで、丸めの誤差を同じとみなす幅 */
const NEAR = 1e-9;

/** 小さい順に並んだ向きのうち、target にいちばん近いもの。同じ近さなら正の側 */
const nearestTo = (target: number, angles: readonly number[]): number | null =>
  angles.reduce<number | null>((best, angle) => (best === null || Math.abs(angle - target) <= Math.abs(best - target) + NEAR ? angle : best), null);

/** ビームの向き（度）。左右に 2 つなら正の側。1 個だけ出しているときも、向きは決まっているので、全部を出したときのもの */
const beamOf = (setting: Setting): number | null => nearestTo(0, readingOf({ setting, active: setting.elements }).main);

/** 見る向きの「ビーム」（度）。周波数を変えたら、ビームが動いた先。無ければ正面（4.9・6.7） */
export const beamAngleOf = (setting: Setting): number => beamOf(setting) ?? 0;

/** もとの周波数での、ビームの向き（度）。無ければ `null`。「目標の角度」のつまみは、いつもこれを示す（DEF-05、6.6） */
export const targetOf = (setting: Setting): number | null => beamOf(atOriginal(setting));

/** 見る向き。切り替えの間は、後の向きの emission を渡す */
export function seenOf(emission: Emission, look: Look): Seen {
  if (typeof look === 'number') return { angle: look, isMissing: false };
  const beam = beamAngleOf(emission.setting);
  if (look === 'beam') return { angle: beam, isMissing: false };
  const found = look === 'zero' ? nearestTo(beam, nullsOf(emission)) : (readingOf(emission).side?.angles.at(-1) ?? null);
  return { angle: found ?? beam, isMissing: found === null };
}
