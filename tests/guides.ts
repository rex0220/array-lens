import type { ExperimentId } from '../src/samples';
import type { View } from '../src/share/view';
import type { StepUnit } from '../src/engine';

// 要件 7.2 と設計書 5.4 の表の写し。製品の辞書と表を使わずに書く（UI-14・15）。

/** 実験を選んだときの見え方（要件 7.2）。画面に出す順 */
export const OPENINGS: readonly (readonly [ExperimentId, View, StepUnit])[] = [
  ['front-1', { figure: 'wave', show: 'wave', look: 'beam', tab: 'values' }, 'sixteenth'],
  ['steer-30-1', { figure: 'wave', show: 'wave', look: 'beam', tab: 'values' }, 'element'],
  ['wide-1', { figure: 'wave', show: 'mean', look: 'beam', tab: 'values' }, 'sixteenth'],
  ['cancel-1', { figure: 'wave', show: 'wave', look: 0, tab: 'values' }, 'sixteenth'],
  ['switch-1', { figure: 'wave', show: 'wave', look: 'beam', tab: 'change' }, 'period'],
];

type Both = Readonly<Record<'ja' | 'en', string>>;

/** 止まっているときの見どころ */
export const GUIDES: Readonly<Record<ExperimentId, Both>> = {
  'front-1': {
    ja: '見どころ: 「▶ Run」で、波の山が正面へ進みます。「目標の角度」を動かすと、アンテナは動かないまま、ビームの向きが変わります。',
    en: 'Look for: Press “▶ Run”, and the crests move straight ahead. Move “Target angle”, and the beam turns while the antenna stays still.',
  },
  'steer-30-1': {
    ja: '見どころ: 「1 個から」を押してから、「Step ▶」を 7 回押すと、丸く広がる波が、30° へ進む細いビームにまとまっていきます。',
    en: 'Look for: Press “Start at 1”, then press “Step ▶” 7 times. Waves that spread in circles gather into a narrow beam toward 30°.',
  },
  'wide-1': {
    ja: '見どころ: 左右の 56.4° にも、正面と同じ強さのビームが出ています。「間隔」を 0.50 まで狭くすると、正面の 1 本だけになります。',
    en: 'Look for: Beams as strong as the one straight ahead also appear 56.4° to each side. Move “Spacing” down to 0.50, and only the beam straight ahead is left.',
  },
  'cancel-1': {
    ja: '見どころ: 正面では、2 つの波の山と谷が重なって消えます。「位相差」を 0° に戻すと、正面がいちばん強くなります。',
    en: 'Look for: Straight ahead, the crests of one wave meet the troughs of the other and cancel out. Move “Phase step” back to 0°, and the waves are strongest straight ahead.',
  },
  'switch-1': {
    ja: '見どころ: 「Step ▶」を 8 回押すと、手前の波は 30° へ、奥の波は、まだ正面へ進んでいます。すでに出た波は、曲げられません。',
    en: 'Look for: Press “Step ▶” 8 times. Near the antenna, the waves head toward 30°; farther out, they still head straight ahead. Waves that have left cannot be bent.',
  },
};

/** 動いている間の「正面」（P38） */
export const FRONT_RUNNING: Both = {
  ja: '見どころ: 波の山が、正面へ進んでいます。「目標の角度」を動かすと、アンテナは動かないまま、ビームの向きが変わります。',
  en: 'Look for: The crests are moving straight ahead. Move “Target angle”, and the beam turns while the antenna stays still.',
};

/** 足りないときに足す文 */
export const LACKS = {
  element: { ja: '「1 個から」は、「1 区間」を「素子を足す」にすると出ます。', en: 'For “Start at 1”, set “Section” to “Add element”.' },
  period: { ja: '「1 区間」は「1 周期」にします。', en: 'Set “Section” to “1 period”.' },
  figure: { ja: '「波の図」を選ぶと見えます。', en: 'Choose “Wave figure” to see it.' },
  waves: { ja: '「波」を選ぶと、山が見えます。', en: 'Choose “Waves” to see the crests.' },
  both: { ja: '「波の図」の「波」で見えます。', en: 'Choose “Wave figure”, then “Waves”.' },
  folded: { ja: '「間隔」は、「ほかの操作」の中にあります。', en: '“Spacing” is under “More controls”.' },
} satisfies Readonly<Record<string, Both>>;

/** 折れない空白を、ふつうの空白に戻す */
export const spaced = (text: string): string => text.replaceAll('\u00a0', ' ');
