// 読み出しを、画面の文字にする（docs/architecture.md 4.8〜4.10）。どの欄でも、同じ値は同じ文字になる。
import { type ArrowSum, decibelsOf, type Emission, type Peak, type Reading, readingOf, type Setting } from '../../engine';
import { isAlmostZero, lackOf, type Look, type Seen, stepOf } from '../../explain';
import type { Text } from '../../text';
import { decibels, degrees } from '../../text/format';

/** 向きの並び。1 つも無ければ「無し」 */
export const anglesText = (text: Text, angles: readonly number[]): string => (angles.length === 0 ? text.none : text.both(angles.map(degrees)));

/** 1 つの向きの強さ。とても弱ければ「ほぼ 0」 */
export const levelText = (text: Text, strength: number): string => (isAlmostZero(strength) ? text.zero : decibels(decibelsOf(strength)));

/** 山の向きと強さ */
export const peakText = (text: Text, peak: Peak | null): string => (peak === null ? text.none : `${anglesText(text, peak.angles)}　${decibels(decibelsOf(peak.strength))}`);

/** 素子の全部を出したときの値を書く。一部だけ出しているか、近くに集めているなら、そう断る（PHY-04・15） */
export function whenAll(text: Text, { setting: { elements, focus }, active }: Emission, value: string): string {
  const isPart = active < elements;
  if (focus !== undefined) return (isPart ? text.whenAllFar : text.whenFar)(value);
  return isPart ? text.whenAll(value) : value;
}

/** 隣との位相差。集めている間は「素子ごとに違う」で、素子が 2 個なら、その 1 組の差（PHY-14） */
export function phaseText(text: Text, setting: Setting): string {
  const step = stepOf(setting);
  return step === null ? text.varies : degrees(step);
}

/** 別の向きのビームの、欄の名前と区分。そろう向きが無ければ、出かかっているのは、ビームそのもの（4.10） */
export function gratingText(text: Text, emission: Emission, { grating, aligned }: Reading): readonly [label: string, value: string] {
  const t = text.meters;
  const isItself = grating === 'spilling' && aligned.length === 0;
  return [isItself ? t.edge : t.grating, whenAll(text, emission, isItself ? t.edging : t.gratings[grating])];
}

/** 見ている向きと、その強さ。ビームが無いときと、選んだ向きが無いときは、そのことも書く（4.9） */
export function lookText(text: Text, emission: Emission, look: Look, { angle, isMissing }: Seen, { strength }: ArrowSum): string {
  const { lacks, line } = text.looks;
  const lack = lackOf(emission, readingOf(emission));
  const missing = [...(lack === null ? [] : [lacks[lack]]), ...(isMissing && typeof look === 'string' ? [lacks[look]] : [])];
  return line(degrees(angle), levelText(text, strength), missing);
}
