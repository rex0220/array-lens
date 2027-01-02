// 実験の見どころを出すかと、いまの設定で足りないもの（UI-14、P29、docs/architecture.md 5.4）。文は src/text/guide.ts が決める。
import { emissionsOf, readingOf } from '../../engine';
import { beamAngleOf, gatherOf, taperOf } from '../../explain';
import { EDGE_TO_SEE, FOCUS_TO_SEE, FREQUENCY_TO_SEE, type Guide, isUntouched, type Lack, NARROW_SPACING, PERIODS_TO_SEE } from '../../share/experiments';
import type { View } from '../../share/view';
import type { Player } from './player';

/**
 * 見どころ。出さないときは `null`。いまの状態と見え方だけで決め、実験を選んだばかりかは、覚えておかない（AD-27）。
 * isMoreOpen は、「ほかの操作」を開いているか。`folded` と `below` の文は、狭い窓だけのことなので、広い窓では画面の側で隠す（AD-28）
 */
export function guideOf({ experiment, state, unit, isRunning }: Pick<Player, 'experiment' | 'state' | 'unit' | 'isRunning'>, { figure, show, look, tab }: View, isMoreOpen: boolean): Guide | null {
  // 矢印の図を選んだ人には、矢印の並び方を書いた 2 段落めを見せる（P39）
  if (figure === 'arrows' || !isUntouched(experiment, state, look)) return null;
  const lacks: Lack[] = [];
  if (experiment === 'steer-30-1' && unit !== 'element') lacks.push('element');
  if (experiment === 'switch-1' && unit !== 'period') lacks.push('period');
  // この 4 つは、放射パターンでも見える
  const isOtherFigure = figure === 'pattern' && experiment !== 'wide-1' && experiment !== 'squint-1' && experiment !== 'taper-1' && experiment !== 'focus-1';
  // 波の山は、「平均の強さ」では見えない
  const isMean = show === 'mean' && (experiment === 'front-1' || experiment === 'steer-30-1');
  if (isOtherFigure && isMean) lacks.push('both');
  else if (isOtherFigure) lacks.push('figure');
  else if (isMean) lacks.push('waves');
  if (experiment === 'wide-1' && !isMoreOpen) lacks.push('folded');
  if (experiment === 'squint-1' && tab !== 'freq') lacks.push('tab');
  if (experiment === 'taper-1' && tab !== 'edge') lacks.push('strength');
  if (experiment === 'focus-1' && tab !== 'focus') lacks.push('gather');
  if (experiment === 'squint-1' || experiment === 'taper-1' || experiment === 'focus-1') lacks.push('below');
  const { now } = emissionsOf(state);
  const { aligned } = readingOf(now);
  return {
    experiment,
    isRunning,
    active: state.active,
    angle: Math.max(...aligned.map(Math.abs)),
    spacing: NARROW_SPACING,
    periods: PERIODS_TO_SEE,
    frequency: FREQUENCY_TO_SEE,
    shifted: beamAngleOf({ ...now.setting, frequency: FREQUENCY_TO_SEE }),
    edge: EDGE_TO_SEE,
    taper: taperOf({ ...now, setting: { ...now.setting, edge: EDGE_TO_SEE } }),
    focus: FOCUS_TO_SEE,
    gather: gatherOf({ ...now, setting: { ...now.setting, focus: FOCUS_TO_SEE } }),
    lacks,
  };
}
