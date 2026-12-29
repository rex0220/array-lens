// 共有 URL の状態の読み出し。CPU をまたいで比べる（docs/architecture.md 4.16、TST-03）。
// tests/urls.test.ts と scripts/write-urls.mjs の両方が使う。
import { arrowsAt, emissionsOf, fieldAt, nullsOf, readingOf, type State } from '../src/engine';
import { type Look, seenOf } from '../src/explain';

/** 波の図の中の点。素子のそば、正面、右の遠く、左の端（波長） */
const POINTS = [[0.1, 0.3], [0, 7], [9.5, 11], [-13, 2]] as const;

/** 名前ごとの値。数と、「決まらない」の `null`、はい・いいえ、区分の名前だけを入れる */
export type Readings = Readonly<Record<string, readonly (number | boolean | string | null)[]>>;
export function readingsOf(state: State, look: Look): Readings {
  const { before, now } = emissionsOf(state);
  const { phase, aligned, main, width, side, grating, gathers } = readingOf(now);
  const seen = seenOf(now, look);
  return {
    phase: [phase, before === null ? null : readingOf(before).phase],
    aligned,
    main,
    width: [width],
    side: side === null ? [] : [side.strength, ...side.angles],
    kind: [grating, gathers],
    nulls: nullsOf(now),
    seen: [seen.angle, seen.isMissing],
    strength: [arrowsAt(now, seen.angle).strength, before === null ? null : arrowsAt(before, seen.angle).strength],
    field: POINTS.flatMap(([x, y]) => {
      const { value, mean } = fieldAt(state, x, y);
      return [value, mean];
    }),
  };
}
