import type { ExperimentId } from '../src/samples';
import type { View } from '../src/share/view';
import type { StepUnit } from '../src/engine';

// 要件 7.2〜7.5 と、設計書 5.4・6.8・7.8・9.8 の表の写し。製品の辞書と表を使わずに書く（UI-14・15）。

/** 実験を選んだときの見え方（要件 7.2〜7.5）。画面に出す順 */
export const OPENINGS: readonly (readonly [ExperimentId, View, StepUnit])[] = [
  ['front-1', { figure: 'wave', show: 'wave', look: 'beam', tab: 'values' }, 'sixteenth'],
  ['steer-30-1', { figure: 'wave', show: 'wave', look: 'beam', tab: 'values' }, 'element'],
  ['wide-1', { figure: 'wave', show: 'mean', look: 'beam', tab: 'values' }, 'sixteenth'],
  ['cancel-1', { figure: 'wave', show: 'wave', look: 0, tab: 'values' }, 'sixteenth'],
  ['switch-1', { figure: 'wave', show: 'wave', look: 'beam', tab: 'change' }, 'period'],
  ['squint-1', { figure: 'wave', show: 'wave', look: 45, tab: 'freq' }, 'sixteenth'],
  ['taper-1', { figure: 'wave', show: 'mean', look: 21, tab: 'edge' }, 'sixteenth'],
  ['focus-1', { figure: 'wave', show: 'mean', look: 'beam', tab: 'focus' }, 'sixteenth'],
];

type Both = Readonly<Record<'ja' | 'en', string>>;

/** 止まっているときの見どころ。値の欄は、初めの見え方のまま */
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
  'squint-1': {
    ja: '見どころ: 「周波数」を +20% まで上げると、位相差はそのままなのに、ビームが 45° から 36.1° へ、正面の側に寄ります。波長が短くなり、同じ道のりの差でも、波のずれが大きくなるからです。',
    en: 'Look for: Raise “Frequency” to +20%. The phase step stays the same, but the beam moves from 45° to 36.1°, closer to straight ahead. The wavelength gets shorter, so the same difference in path shifts the waves more.',
  },
  'taper-1': {
    ja: '見どころ: 「端の強さ」を 40% まで下げると、いちばん大きいサイドローブが、−12.8 dB から −25.1 dB に弱まります。その代わり、ビームは 12.8° から 15.3° に太くなり、3.6 dB 弱くなります。',
    en: 'Look for: Lower “Edge strength” to 40%, and the strongest side lobe drops from −12.8 dB to −25.1 dB. In return, the beam widens from 12.8° to 15.3° and gets 3.6 dB weaker.',
  },
  'focus-1': {
    ja: '見どころ: 「集める距離」を 8 波長にすると、8 波長先の 1 点で、波の山がそろいます。その点の強さは、−10.0 dB から 0.0 dB へ、約 10 倍になります。',
    en: 'Look for: Set “Focus distance” to 8 wavelengths, and the crests line up at one spot 8 wavelengths away. The strength there rises from −10.0 dB to 0.0 dB, about 10 times.',
  },
};
/** 値の欄が「周波数」でないときの「周波数を変える」。わけの文の代わりに、欄の場所を足す（P52） */
const SQUINT_ELSEWHERE: Both = {
  ja: '見どころ: 「周波数」を +20% まで上げると、位相差はそのままなのに、ビームが 45° から 36.1° へ、正面の側に寄ります。',
  en: 'Look for: Raise “Frequency” to +20%. The phase step stays the same, but the beam moves from 45° to 36.1°, closer to straight ahead.',
};
/** 値の欄が「強さ」でないときの「サイドローブを弱める」。引き換えの文の代わりに、欄の場所を足す（要件 7.4） */
const TAPER_ELSEWHERE: Both = {
  ja: '見どころ: 「端の強さ」を 40% まで下げると、いちばん大きいサイドローブが、−12.8 dB から −25.1 dB に弱まります。',
  en: 'Look for: Lower “Edge strength” to 40%, and the strongest side lobe drops from −12.8 dB to −25.1 dB.',
};
/** 値の欄が「集める」でないときの「近くの 1 点に集める」。強さの文の代わりに、欄の場所を足す（要件 7.5） */
const FOCUS_ELSEWHERE: Both = {
  ja: '見どころ: 「集める距離」を 8 波長にすると、8 波長先の 1 点で、波の山がそろいます。',
  en: 'Look for: Set “Focus distance” to 8 wavelengths, and the crests line up at one spot 8 wavelengths away.',
};
/** その値の欄を開いているときの、止まっている見どころ。足す文は入れない */
export function guideOn(id: ExperimentId, { tab }: Pick<View, 'tab'>): Both {
  if (id === 'squint-1' && tab !== 'freq') return SQUINT_ELSEWHERE;
  if (id === 'taper-1' && tab !== 'edge') return TAPER_ELSEWHERE;
  return id === 'focus-1' && tab !== 'focus' ? FOCUS_ELSEWHERE : GUIDES[id];
}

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
  tab: { ja: '「切り替え」の隣の「周波数」を選ぶと、つまみが出ます。', en: 'Choose “Freq.”, next to “Switch”, to see the slider.' },
  strength: { ja: '「周波数」の隣の「強さ」を選ぶと、つまみが出ます。', en: 'Choose “Strength”, next to “Freq.”, to see the slider.' },
  gather: { ja: '「強さ」の隣の「集める」を選ぶと、つまみが出ます。', en: 'Choose “Focus”, next to “Strength”, to see the slider.' },
  folded: { ja: '「間隔」は、「ほかの操作」の中にあります。', en: '“Spacing” is under “More controls”.' },
  below: { ja: 'つまみは、図の下にあります。', en: 'The slider is below the figure.' },
} satisfies Readonly<Record<string, Both>>;

/** 折れない空白を、ふつうの空白に戻す */
export const spaced = (text: string): string => text.replaceAll('\u00a0', ' ');
