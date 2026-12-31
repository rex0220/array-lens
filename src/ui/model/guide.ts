// 実験の見どころを出すかと、いまの設定で足りないもの（UI-14、P29、docs/architecture.md 5.4）。文は src/text/guide.ts が決める。
import { emissionsOf, readingOf } from '../../engine';
import { type Guide, isUntouched, type Lack, NARROW_SPACING, PERIODS_TO_SEE } from '../../share/experiments';
import type { View } from '../../share/view';
import type { Player } from './player';

/**
 * 見どころ。出さないときは `null`。いまの状態と見え方だけで決め、実験を選んだばかりかは、覚えておかない（AD-27）。
 * isMoreOpen は、「ほかの操作」を開いているか。畳まれるのは狭い窓だけなので、`folded` の文は、広い窓では画面の側で隠す（AD-28）
 */
export function guideOf({ experiment, state, unit, isRunning }: Pick<Player, 'experiment' | 'state' | 'unit' | 'isRunning'>, { figure, show, look }: View, isMoreOpen: boolean): Guide | null {
  // 矢印の図を選んだ人には、矢印の並び方を書いた 2 段落めを見せる（P39）
  if (figure === 'arrows' || !isUntouched(experiment, state, look)) return null;
  const lacks: Lack[] = [];
  if (experiment === 'steer-30-1' && unit !== 'element') lacks.push('element');
  if (experiment === 'switch-1' && unit !== 'period') lacks.push('period');
  const isOtherFigure = figure === 'pattern' && experiment !== 'wide-1';
  // 波の山は、「平均の強さ」では見えない
  const isMean = show === 'mean' && (experiment === 'front-1' || experiment === 'steer-30-1');
  if (isOtherFigure && isMean) lacks.push('both');
  else if (isOtherFigure) lacks.push('figure');
  else if (isMean) lacks.push('waves');
  if (experiment === 'wide-1' && !isMoreOpen) lacks.push('folded');
  const { aligned } = readingOf(emissionsOf(state).now);
  return { experiment, isRunning, active: state.active, angle: Math.max(...aligned.map(Math.abs)), spacing: NARROW_SPACING, periods: PERIODS_TO_SEE, lacks };
}
