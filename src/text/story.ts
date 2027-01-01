import type { Gap, Scene, Story, Toward } from '../explain';
import * as f from './format';
import type { Text } from './index';

// 解説の場面と値（src/explain/）を、文にする（UI-08、docs/architecture.md 4.11）。言い回しは、言語ごとの辞書が持つ。

export interface ToldStory {
  readonly title: string;
  /** 段落。2 つ */
  readonly paragraphs: readonly string[];
}
type SceneOf<Kind extends Scene['kind']> = Extract<Scene, { kind: Kind }>;

/** 文の頭を大文字にする。日本語では、何も変わらない */
const capital = (sentence: string): string => sentence.charAt(0).toUpperCase() + sentence.slice(1);
const spacingText = (value: number): string => f.fixed(value, 2);
/** 書いたときに 0.0° になる差は、差が無いとみなす */
const isNothing = (angle: number): boolean => Math.abs(angle) < 0.05;

/** どの向きか。「正面（0°）」「+30° 」「−90° と +90° 」 */
const placeOf = (angles: readonly number[], text: Text): string => (angles.length === 1 && angles[0] === 0 ? text.story.place.front : text.story.place.toward(angles.map(f.degrees)));

/** 切り替えの前か後の、ビームの言い方 */
function beamOf(main: readonly number[], text: Text): string {
  const { noBeam, beam, beams } = text.story.switched;
  return main.length === 0 ? noBeam : (main.length === 1 ? beam : beams)(placeOf(main, text));
}

function spreading({ periods, before }: SceneOf<'switched' | 'spreading'>, text: Text): ToldStory['paragraphs'] {
  const { spreading: t } = text.story;
  return [t.title(f.fixed(periods, 2)), before.length === 0 ? t.oldPlain : t.old(placeOf(before, text))];
}

function adding({ active, elements, main, decibels, width, fewer }: SceneOf<'adding'>, text: Text): ToldStory['paragraphs'] {
  const { adding: t } = text.story;
  const body = t.body(placeOf(main, text), active, f.decibels(decibels), elements);
  if (main.length > 1) return [t.title(active), body]; // ビームが 2 つなら、幅は書かない
  if (width === null) return [t.title(active), body, t.noWidth];
  return [t.title(active), body, t.width(f.plainDegrees(width)), fewer !== null ? t.fewer(f.plainDegrees(fewer)) : active === 2 ? t.fewerNone : t.fewerUnsure];
}

/** これより小さい動きは、画面の数では分からないことがある（度） */
const TINY = 0.1;

/** 周波数を変えて、もとのビームがどうなったか（UI-19、6.7 の表） */
function drifted({ frequency, ratio, from, to, phase, path, width, most, others }: SceneOf<'drifted'>, text: Text): ToldStory['paragraphs'] {
  const { drifted: t } = text.story;
  /** 波長が、もとの何倍か */
  const times = f.fixed(1 / ratio, 2);
  const by = f.percent(frequency);
  const more = others.length === 0 ? [] : [t.others(placeOf(others, text))];
  if (to.length === 0) {
    const [reach, size] = f.sizesApart(most.now, phase); // ずらした分に、わずかに足りないこともある
    return path === null ? [t.none.title(by), t.none.body(size, reach), ...more] : [t.gone.title(by, placeOf(from, text), from.length > 1), t.gone.body(size, times, reach), ...more];
  }
  if (path === null) return [t.appears.title(by, placeOf(to, text)), t.appears.body(f.sizeDegrees(phase), f.sizeDegrees(most.before), times, f.sizeDegrees(most.now)), ...more];
  const place = from.at(-1)!;
  if (place === 0) {
    const widths = [width.before, width.now].flatMap((each) => (each === null ? [] : [f.plainDegrees(each)]));
    const isChanged = widths.length === 2 && widths[0] !== widths[1];
    return [t.front.title(by), t.front.body(f.fixed(ratio, 2)), ...(isChanged ? [t.front.width(widths[0]!, widths[1]!)] : []), ...more];
  }
  if (Math.abs(to.at(-1)! - place) < TINY) return [t.still.title(by), t.moved.same(shiftOf(phase, text)), t.still.body(times, f.degrees(place)), ...more];
  return [t.moved.title(by, from.map(f.degrees), to.map(f.degrees)), t.moved.same(shiftOf(phase, text)), t.moved.path(times, placeOf([place], text), f.degrees(path.before), f.degrees(path.now)), t.moved.now(placeOf(to, text)), ...more];
}

/** 題と、1 段落めの文 */
function sentencesOf(scene: Scene, text: Text): ToldStory['paragraphs'] {
  const { story: t } = text;
  switch (scene.kind) {
    case 'switched':
      return [t.switched.title, t.switched.body(beamOf(scene.before, text), beamOf(scene.now, text))];
    case 'spreading':
      return spreading(scene, text);
    case 'single':
      return [t.single.title, t.single.body(f.decibels(scene.decibels), scene.elements), ...(scene.frequency === 0 ? [] : [t.drifted.single(f.percent(scene.frequency))])];
    case 'drifted':
      return drifted(scene, text);
    case 'adding':
      return adding(scene, text);
    case 'pair':
      return [scene.angles.length > 2 ? t.pair.titleMany : t.pair.title, t.pair.front, ...(scene.isOdd ? [t.pair.odd] : []), t.pair.body(placeOf(scene.angles, text))];
    case 'none':
      return [t.none.title, t.none.body(f.sizeDegrees(scene.phase), f.sizeDegrees(scene.most))];
    case 'grating': {
      const { grating } = t;
      const why = grating.body(spacingText(scene.spacing), placeOf(scene.others, text), f.degrees(scene.main), scene.turns > 1 ? grating.more : grating.once);
      return [grating.title(scene.others.length + 1), why, grating.name, grating[scene.held](spacingText(scene.single))];
    }
    case 'spilling': {
      const edges = text.both(scene.edges.map(f.degrees));
      const isBoth = scene.edges.length > 1;
      return [(isBoth ? t.spilling.titleBoth : t.spilling.title)(edges), t.spilling.body(placeOf([scene.main], text), edges, f.decibels(scene.decibels)), isBoth ? t.spilling.widerBoth : t.spilling.wider];
    }
    case 'steered': {
      const { steered } = t;
      const [place, phase] = [placeOf([scene.angle], text), f.sizeDegrees(scene.phase)];
      return [steered.title(phase, place), (scene.phase > 0 ? steered.later : steered.earlier)(place, f.trimmed(scene.path, 3), phase), steered.still];
    }
    case 'front':
      return [t.front.title, t.front.body(scene.elements)];
  }
}

/** 位相差を、遅らせるか早めるかの言葉にする。正なら遅らせる */
function shiftOf(phase: number, { story: { wrapped: t } }: Text): string {
  return isNothing(phase) ? t.none : (phase > 0 ? t.later : t.earlier)(f.sizeDegrees(phase));
}

/** 矢印の形 */
function arrows({ shape, share, isGone }: Toward, { path, shift, total, same }: Gap, { story: { toward: t } }: Text): string {
  const gap = same ?? total;
  const turn = f.sizeDegrees(gap);
  if (shape === 'loop' || shape === 'zigzag') return (shape === 'loop' ? t.loop(turn) : t.zigzag) + (isGone ? t.closes : t.almostCloses);
  if (shape === 'bend') return t.bend(turn, share < 0.01 ? t.tiny : t.percent(Math.min(99, Math.round(share * 100))));
  if (!isNothing(gap)) return t.almost(turn);
  if (same !== null) return t.turns(f.degrees(path), f.degrees(shift), f.degrees(total));
  return isNothing(path) ? t.level : t.cancels(f.degrees(path), f.degrees(shift));
}

/** 2 段落めの文。無いものがあれば、いま見ている向きから書く（UI-04） */
function lookingAt(toward: Toward, text: Text): readonly string[] {
  const { toward: t } = text.story;
  const place = placeOf([toward.angle], text);
  const lacks = [...(toward.hasBeam ? [] : [t.lacks.beam]), ...(toward.missing === null ? [] : [t.lacks[toward.missing]])];
  const opening = lacks.length === 0 ? [] : [...lacks, t.seeing(place)];
  return [...opening, toward.gap === null ? t.alone : (opening.length === 0 ? t.at(place) : t.here) + arrows(toward, toward.gap, text)];
}

/** 切り替えの間の、2 段落め（GEN-05） */
function switching({ now }: SceneOf<'switched' | 'spreading'>, text: Text): readonly string[] {
  const { switching: t } = text.story;
  return [now.length === 0 ? t.growsNone : t.grows(beamOf(now, text)), t.still, t.scale];
}

/** 解説を、選んだ言語の文にする */
export function tellStory({ scene, toward, wrapped, isLoose }: Story, text: Text): ToldStory {
  const { story: t } = text;
  const [title = '', ...first] = sentencesOf(scene, text);
  const added = [...(wrapped === null ? [] : [t.wrapped.same(shiftOf(wrapped.raw, text), shiftOf(wrapped.phase, text))]), ...(isLoose ? [t.loose] : [])];
  const second = toward !== null ? lookingAt(toward, text) : 'now' in scene ? switching(scene, text) : [];
  return { title: capital(title), paragraphs: [[...first, ...added], second].map((sentences) => sentences.map(capital).join(text.gap)) };
}
