import type { Edge, Gap, Reach, Scene, Story, Toward } from '../explain';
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
  if (f.isTinyMove(place, to.at(-1)!)) return [t.still.title(by), t.moved.same(shiftOf(phase, text)), t.still.body(times, f.degrees(place)), ...more];
  return [t.moved.title(by, from.map(f.degrees), to.map(f.degrees)), t.moved.same(shiftOf(phase, text)), t.moved.path(times, placeOf([place], text), f.degrees(path.before), f.degrees(path.now)), t.moved.now(placeOf(to, text)), ...more];
}

/** ビームが弱くなった分。書いたときに 0.0 dB になるなら `null` */
const lossOf = ({ loss }: Edge): string | null => (loss === null || f.fixed(loss, 1) === '0.0' ? null : f.decibels(loss));

/** ビームが太くなったこと。初めから幅が決まらないか、書くと同じ数になるなら、書かない */
function widerOf(even: number | null, now: number | null, { story: { tapered: t } }: Text): readonly string[] {
  if (even === null) return [];
  if (now === null) return [t.unsure];
  const [before, after] = [f.plainDegrees(even), f.plainDegrees(now)];
  return before === after ? [] : [t.wider(before, after)];
}

/** 端を弱めて、どうなったか（UI-22、7.7 の表。上から順に見て、初めに当てはまったもの） */
function tapered({ edge, elements, active, main, others, total, phase, most, even, now }: SceneOf<'tapered'>, text: Text): ToldStory['paragraphs'] {
  const { tapered: t, none } = text.story;
  const strength = f.plainPercent(edge.strength);
  const place = placeOf(main, text);
  const more = others.length === 0 ? [] : [t.others(placeOf(others, text), place)];
  if (now.beam === null) return [t.none.title(strength), none.body(f.sizeDegrees(phase), f.sizeDegrees(most)), t.none.body];
  if (active < elements) return [t.part.title(strength, active, elements), t.part.same, t.part.body(place, active, f.fixed(total, 2), f.decibels(now.beam), elements), ...more];
  const loss = lossOf(edge);
  if (elements === 2) return [t.pair.title, t.pair.body(strength, loss), ...more];
  const [before, after] = [even.side, now.side].map((side) => (side === null ? null : f.decibels(side))) as [string | null, string | null];
  const isGone = before !== null && after === null;
  const isLower = before !== null && after !== null && before !== after; // 全部を出していてビームがあれば、強くなることは無い（7.7）
  const title = isGone ? t.gone(strength) : isLower ? t.lower(strength, before, after) : t.plain(strength);
  return [title, ...(isGone || isLower ? [t.why] : []), loss === null ? t.tiny : t.weaker(loss), ...widerOf(even.width, now.width, text), ...more];
}

/** 集めても、強さがこれより変わらなければ、「ほとんど変わりません」と書く（dB） */
const LITTLE = 1;

/** 奥行きの、手前と奥の端（波長）。奥の端がどこまでも無ければ `null`（P102） */
export const reachText = ({ near, far, isBeyond }: Reach): readonly [near: string, far: string | null, isBeyond: boolean] => [f.fixed(near, 1), far === null ? null : f.fixed(far, isBeyond ? 0 : 1), isBeyond];

/** 近くの 1 点に集めて、どうなったか（UI-25、9.7 の表。上から順に見て、初めに当てはまったもの） */
function focused({ distance, elements, active, spacing, before, now, across, depth, most, others }: SceneOf<'focused'>, text: Text): ToldStory['paragraphs'] {
  const { focused: t } = text.story;
  const [far, usual, here] = [String(distance), f.decibels(before), f.decibels(now)];
  const more = others === null ? [] : [t.others(spacingText(spacing), placeOf(others.angles, text), f.decibels(others.decibels))];
  if (active < elements) return [t.part.title(far, active, elements), t.part.same, t.part.body(active, here, usual), ...more];
  if (now - before < LITTLE) return [t.tiny.title(far), t.tiny.body(here, usual, f.sizeDegrees(Math.round(most))), ...more];
  const size = across === null || depth === null ? [] : [t.size(f.fixed(across, 1), ...reachText(depth))];
  return [t.title(far), t.why, t.effect(here, usual), t.cost(here, usual), ...size, ...more];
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
      return [t.single.title, t.single.body(f.decibels(scene.decibels), scene.elements), ...(scene.frequency === 0 ? [] : [t.drifted.single(f.percent(scene.frequency))]), ...(scene.focus === null ? [] : [t.focused.single(String(scene.focus))])];
    case 'focused':
      return focused(scene, text);
    case 'drifted':
      return drifted(scene, text);
    case 'tapered':
      return tapered(scene, text);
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
function arrows({ shape, share, isGone, focused }: Toward, { path, shift, total, same }: Gap, text: Text): string {
  const { toward: t } = text.story;
  const gap = same ?? total;
  const turn = f.sizeDegrees(gap);
  /** 足した長さの、まっすぐ並んだときとの比。まっすぐではないので、100% とは書かない */
  const partOf = (each: number): string => (each < 0.01 ? t.tiny : t.percent(Math.min(99, Math.round(each * 100))));
  switch (focused?.kind) {
    case 'spot':
      return t.focused.spot + (focused.before === null ? '' : text.gap + t.focused.before(partOf(focused.before)));
    case 'pair':
      return t.focused.pair(turn, partOf(share));
    case 'varies':
      return t.focused.varies(partOf(share));
    case 'straight':
    case 'gone':
      return t.focused[focused.kind];
  }
  if (shape === 'loop' || shape === 'zigzag') return (shape === 'loop' ? t.loop(turn) : t.zigzag) + (isGone ? t.closes : t.almostCloses);
  if (shape === 'bend') return t.bend(turn, partOf(share));
  if (!isNothing(gap)) return t.almost(turn);
  if (same !== null) return t.turns(f.degrees(path), f.degrees(shift), f.degrees(total));
  return isNothing(path) ? t.level : t.cancels(f.degrees(path), f.degrees(shift));
}

/** 2 段落めの文。無いものがあれば、いま見ている向きから書く（UI-04） */
function lookingAt(toward: Toward, text: Text): readonly string[] {
  const { toward: t } = text.story;
  const place = placeOf([toward.angle], text);
  const lacks = [...(toward.lack === null ? [] : [t.lacks[toward.lack]]), ...(toward.missing === null ? [] : [t.lacks[toward.missing]])];
  const opening = lacks.length === 0 ? [] : [...lacks, t.seeing(place)];
  return [...opening, toward.gap === null ? t.alone : (opening.length === 0 ? t.at(place) : t.here) + arrows(toward, toward.gap, text), ...against(toward, text)];
}

/** どの素子も 100% のときと、強さをくらべる（UI-22） */
function against({ against: each }: Toward, text: Text): readonly string[] {
  if (each === null || (each.even === null && each.now === null)) return [];
  const { toward: t } = text.story;
  const [even, now] = [each.even, each.now].map((level) => (level === null ? text.zero : f.decibels(level))) as [string, string];
  if (even === now) return [t.same(now)];
  if (each.now === null) return [t.goneFrom(even)];
  return [t.against(even, now), ...(each.why === null ? [] : [t.why[each.why]])];
}

/** ほかの場面に足す、端の強さの 1 文 */
function edgeNote({ kind }: Scene, edge: Edge, { story: { tapered: t } }: Text): readonly string[] {
  const strength = f.plainPercent(edge.strength);
  if (kind === 'single') return [t.single(strength)];
  if (kind === 'switched' || kind === 'spreading') return [t.switching(strength)];
  if (kind !== 'drifted' && kind !== 'focused') return [];
  const loss = lossOf(edge);
  return [loss === null ? t.driftedPlain(strength) : t.drifted(strength, loss)];
}

/** 切り替えの間の、2 段落め（GEN-05） */
function switching({ now }: SceneOf<'switched' | 'spreading'>, text: Text): readonly string[] {
  const { switching: t } = text.story;
  return [now.length === 0 ? t.growsNone : t.grows(beamOf(now, text)), t.still, t.scale];
}

/** 解説を、選んだ言語の文にする */
export function tellStory({ scene, toward, edge, wrapped, isLoose }: Story, text: Text): ToldStory {
  const { story: t } = text;
  const [title = '', ...first] = sentencesOf(scene, text);
  const added = [...(edge === null ? [] : edgeNote(scene, edge, text)), ...(wrapped === null ? [] : [t.wrapped.same(shiftOf(wrapped.raw, text), shiftOf(wrapped.phase, text))]), ...(isLoose ? [t.loose] : [])];
  const second = toward !== null ? lookingAt(toward, text) : 'periods' in scene ? switching(scene, text) : [];
  return { title: capital(title), paragraphs: [[...first, ...added], second].map((sentences) => sentences.map(capital).join(text.gap)) };
}
