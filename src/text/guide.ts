import type { Guide } from '../share/experiments';
import { decibels, fixed, percent, plainDegrees, plainPercent, sizeDegrees } from './format';
import type { Text } from './index';

// 実験の見どころ（src/ui/model/guide.ts）を、文にする（UI-14、docs/architecture.md 5.4）。言い回しは、言語ごとの辞書が持つ。

export interface ToldGuide {
  readonly body: string;
  /** 続けて、つまみが畳まれる狭い窓でだけ出す文。無ければ空 */
  readonly inNarrow: string;
}

/** 画面の名前の中で、行を折らせない。「Step」と「▶」が、2 行に分かれないように */
const keptNames = (sentence: string): string => sentence.replace(/「[^」]*」|“[^”]*”/g, (name) => name.replaceAll(' ', '\u00a0'));

export function tellGuide({ experiment, isRunning, active, angle, spacing, periods, frequency, shifted, edge, taper: { even, now }, focus, gather, lacks }: Guide, { guide: t, gap }: Text): ToldGuide {
  const toward = sizeDegrees(angle);
  const sentences: Readonly<Record<Guide['experiment'], () => readonly string[]>> = {
    'front-1': () => [isRunning ? t.front.running : t.front.stopped, t.front.turn],
    'steer-30-1': () => [t.steer(active - 1, toward)],
    'wide-1': () => [t.wide(toward, fixed(spacing, 2))],
    'cancel-1': () => [t.cancel],
    'switch-1': () => [t.switched(periods, toward)],
    'squint-1': () => [t.squint(percent(frequency), toward, sizeDegrees(shifted)), ...(lacks.includes('tab') ? [] : [t.squintWhy])],
    'taper-1': () => [t.taper(plainPercent(edge), decibels(even.side!), decibels(now.side!)), ...(lacks.includes('strength') ? [] : [t.taperCost(plainDegrees(even.width!), plainDegrees(now.width!), decibels(even.beam! - now.beam!))])],
    'focus-1': () => [t.focus(String(focus)), ...(lacks.includes('gather') ? [] : [t.focusGain(decibels(gather!.before), decibels(gather!.now), fixed(10 ** ((gather!.now - gather!.before) / 10)))])],
  };
  /** 狭い窓だけのこと（AD-28） */
  const isNarrow = (lack: Guide['lacks'][number]): boolean => lack === 'folded' || lack === 'below';
  const said = lacks.filter((lack) => !isNarrow(lack)).map((lack) => t.lacks[lack]);
  const narrow = lacks.filter(isNarrow).map((lack) => t.lacks[lack]);
  return {
    body: keptNames(t.head + [...sentences[experiment](), ...said].join(gap)),
    inNarrow: keptNames(narrow.map((sentence) => gap + sentence).join('')),
  };
}
