// 見え方の値（docs/architecture.md 4.4・4.13）。`State` には入れず、`Step Back` でも戻さない。
import type { Look } from '../explain';

/** 図。大きく見るものを 1 つ選び、残りの 2 つを小さく出す */
export const FIGURES = ['wave', 'pattern', 'arrows'] as const;
export type FigureKey = (typeof FIGURES)[number];

/** 波の図の見せ方。「波」と「平均の強さ」（UI-07） */
export const SHOWS = ['wave', 'mean'] as const;
export type Show = (typeof SHOWS)[number];

/** 詳しい値の欄 */
export const TABS = ['values', 'each', 'change', 'freq', 'edge', 'focus'] as const;
export type Tab = (typeof TABS)[number];

export interface View {
  /** 大きく見る図 */
  readonly figure: FigureKey;
  readonly show: Show;
  readonly look: Look;
  readonly tab: Tab;
}

/** 共有 URL に書いていないときの見え方（SHR-03）。実験を選んだときの見え方は、experiments.ts が、これとの違いで持つ */
export const FIRST_VIEW: View = { figure: 'wave', show: 'wave', look: 'beam', tab: 'values' };
