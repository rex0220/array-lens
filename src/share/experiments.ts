// 実験を選んだときに開くものと、実験の定義のままかどうか（UI-14・15、docs/architecture.md 5.3・5.4）。
import { isSamePhase, ratioOf, type State, type StepUnit, type Steer } from '../engine';
import type { Gather, Taper } from '../explain';
import { type ExperimentId, EXPERIMENTS } from '../samples';
import type { Shared } from './url';
import { FIRST_VIEW, type View } from './view';

/** 実験ごとの、初めの見え方（要件 7.2）。`view` に無いものは、`FIRST_VIEW` のまま */
const OPENINGS: Readonly<Record<ExperimentId, { readonly view: Partial<View>; readonly unit: StepUnit }>> = {
  'front-1': { view: {}, unit: 'sixteenth' },
  'steer-30-1': { view: {}, unit: 'element' },
  'wide-1': { view: { show: 'mean' }, unit: 'sixteenth' },
  'cancel-1': { view: { look: 0 }, unit: 'sixteenth' },
  'switch-1': { view: { tab: 'change' }, unit: 'period' },
  'squint-1': { view: { look: 45, tab: 'freq' }, unit: 'sixteenth' },
  'taper-1': { view: { show: 'mean', look: 21, tab: 'edge' }, unit: 'sixteenth' },
  'focus-1': { view: { show: 'mean', tab: 'focus' }, unit: 'sixteenth' },
};

/** 実験を選んだときに開くもの。共有 URL を読んだ結果と、同じ形（AD-26） */
export function openingOf(experiment: ExperimentId): Shared {
  const { state } = EXPERIMENTS.find(({ id }) => id === experiment)!;
  const { view, unit } = OPENINGS[experiment];
  return { experiment, state, view: { ...FIRST_VIEW, ...view }, unit };
}

/**
 * 設定も、出している素子も、見る向きも、実験の初めのままか（AD-27）。向きは、同じ波になるなら同じとみなす（P34）。
 * 落ち着いた波の時刻は見ない。切り替えの実験では、切り替えた瞬間だけを「まま」とする
 */
export function isUntouched(experiment: ExperimentId, { setting, active, switching }: State, look: View['look']): boolean {
  const { state: own, view } = openingOf(experiment);
  const { elements, spacing, steer } = own.setting;
  const isSame = (a: Steer, b: Steer): boolean => isSamePhase(spacing, a, b);
  return (
    setting.elements === elements &&
    setting.spacing === spacing &&
    ratioOf(setting) === ratioOf(own.setting) &&
    setting.edge === own.setting.edge &&
    setting.focus === own.setting.focus &&
    isSame(setting.steer, steer) &&
    active === own.active &&
    (switching === null || own.switching === null ? switching === own.switching : switching.elapsed === own.switching.elapsed && isSame(switching.from, own.switching.from)) &&
    look === view.look
  );
}

/** 「間隔が広すぎる」で、ビームが 1 本だけになり、端にも出ない間隔。見せるために選んだ値 */
export const NARROW_SPACING = 0.5;
/** 「向きを切り替えた瞬間」で、手前と奥の向きが違って見えるまでの周期。見せるために選んだ値 */
export const PERIODS_TO_SEE = 8;
/** 「周波数を変える」で、ビームが動いたことが目で分かる、周波数の増減（%）。見せるために選んだ値 */
export const FREQUENCY_TO_SEE = 20;
/** 「サイドローブを弱める」で、サイドローブの筋が消えたことが目で分かる、端の強さ（%）。見せるために選んだ値 */
export const EDGE_TO_SEE = 40;
/** 「近くの 1 点に集める」で、集まったことが目で分かる、集める距離（波長）。見せるために選んだ値 */
export const FOCUS_TO_SEE = 8;

/**
 * 見どころのとおりに押せないか、見えないわけ（P29・P37）。`element` と `period` は 1 区間が違う。`figure` は大きい図が違う。
 * `waves` は「平均の強さ」を見ている。`both` はその両方。`tab` は値の欄が違う（P52）。
 * `folded` と `below` は、狭い窓だけのこと。使うつまみが、畳まれているか、図の下にある
 */
export type Lack = 'element' | 'period' | 'figure' | 'waves' | 'both' | 'tab' | 'strength' | 'gather' | 'folded' | 'below';

/** 実験の見どころに書くこと（UI-14） */
export interface Guide {
  readonly experiment: ExperimentId;
  /** 動いているか。「正面」の初めの文が替わる（P38） */
  readonly isRunning: boolean;
  /** 波を出している素子の数 */
  readonly active: number;
  /** そろう向きのうち、正面からいちばん離れたものの角度の大きさ（度） */
  readonly angle: number;
  readonly spacing: typeof NARROW_SPACING;
  readonly periods: typeof PERIODS_TO_SEE;
  readonly frequency: typeof FREQUENCY_TO_SEE;
  /** 周波数を `frequency` だけ変えたときの、ビームの向き（度） */
  readonly shifted: number;
  readonly edge: typeof EDGE_TO_SEE;
  /** いまと、端の強さを `edge` にしたときの、ビームの強さ、幅、サイドローブ */
  readonly taper: Taper;
  readonly focus: typeof FOCUS_TO_SEE;
  /** 集める距離を `focus` にしたとき。位相差で向きを決める実験では、集められないので `null` */
  readonly gather: Gather | null;
  /** 書く順 */
  readonly lacks: readonly Lack[];
}
