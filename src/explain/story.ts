// 解説の場面と、書く値（UI-08、docs/architecture.md 4.11）。文字は含まない。文は src/text/story.ts が作る。
import { arrowsAt, atEven, atFar, atOriginal, decibelsOf, type Emission, emissionsOf, phaseOf, type Reading, readingOf, type Setting, type State, TICKS_PER_PERIOD, topOf, valleyOf } from '../engine';
import { type Drift, driftOf } from './drift';
import { type Gather, gatherOf } from './gather';
import { type BeamLack, type Follow, lackOf, type Look, seenOf } from './look';
import { type Gap, gapOf, isAlmostZero, type Shape, shapeOf, unwrappedPhaseOf } from './sum';
import { type Taper, taperOf, totalOf } from './taper';

/** 1 段落めの場面。角度は度、間隔と道のりは波長、`decibels` は、素子の全部がそろったときとくらべた強さ */
export type Scene =
  /** 切り替えた瞬間と、途中。`periods` は、切り替えてからの周期の数で、波が進んだ波長の数と同じ。`before` と `now` は、ビームの向き */
  | { readonly kind: 'switched' | 'spreading'; readonly periods: number; readonly before: readonly number[]; readonly now: readonly number[] }
  /** `frequency` は、周波数の増減（%）。`focus` は、集める距離（波長）で、「遠く」なら `null` */
  | { readonly kind: 'single'; readonly elements: number; readonly decibels: number; readonly frequency: number; readonly focus: number | null }
  | ({ readonly kind: 'drifted' } & Drifted)
  /** 近くの 1 点に集めている。`spacing` は、別の向きの強い波のわけに書く */
  | ({ readonly kind: 'focused'; readonly elements: number; readonly active: number; readonly spacing: number } & Gather)
  /** 端を弱めている。`others` は、別の向きのビーム。`total` は、出している素子の強さの合計（100% の素子の、いくつ分か） */
  | ({ readonly kind: 'tapered'; readonly edge: Edge; readonly elements: number; readonly active: number; readonly main: readonly number[]; readonly others: readonly number[]; readonly total: number; readonly phase: number; readonly most: number } & Taper)
  /** 一部だけ出している。`width` と `fewer` は、いまの幅と、1 個少ないときの幅。決まらなければ `null` */
  | { readonly kind: 'adding'; readonly active: number; readonly elements: number; readonly main: readonly number[]; readonly decibels: number; readonly width: number | null; readonly fewer: number | null }
  /** 左右に同じ数ずつ。`angles` は、そろう向きのすべて。`isOdd` は、素子の数が奇数か */
  | { readonly kind: 'pair'; readonly angles: readonly number[]; readonly isOdd: boolean }
  /** `most` は、道のりの差で作れる、いちばん大きいずれ（度） */
  | { readonly kind: 'none'; readonly phase: number; readonly most: number }
  /** `turns` は、`main` の向きとの、隣との道のりの差の違い（波長）の、いちばん大きいもの。`single` は、`held` を変えずに狭くしたとき、ビームが 1 本になる、いちばん広い間隔 */
  | { readonly kind: 'grating'; readonly spacing: number; readonly main: number; readonly others: readonly number[]; readonly turns: number; readonly held: Setting['steer']['by']; readonly single: number }
  /** `edges` は、出かかっている端（±90°） */
  | { readonly kind: 'spilling'; readonly main: number; readonly edges: readonly number[]; readonly decibels: number }
  /** `phase` は、±180° に折り返す前の値。正なら遅らせる。`path` は、隣との道のりの差 */
  | { readonly kind: 'steered'; readonly angle: number; readonly phase: number; readonly path: number }
  | { readonly kind: 'front'; readonly elements: number };

/** 周波数がもとと違うときに書く値（UI-19、6.7）。`before` は、もとの周波数のとき */
export interface Drifted extends Pick<Drift, 'ratio' | 'from' | 'to'> {
  /** 増減（%） */
  readonly frequency: number;
  /** ずらした分。±180° に折り返す前の値。正なら遅らせる */
  readonly phase: number;
  /** もとのビームの向きでの、隣との道のりの分（度）。左右に 2 つなら、正の側。もとのビームが無ければ `null` */
  readonly path: Change<number> | null;
  /** ビームの幅。決まらなければ `null` */
  readonly width: Change<number | null>;
  /** 道のりの差で作れる、いちばん大きいずれ（度） */
  readonly most: Change<number>;
  /** 同じ強さの、別の向きのビーム */
  readonly others: readonly number[];
}
interface Change<T> {
  readonly before: T;
  readonly now: T;
}

/** 端を弱めているときに書く値（UI-22、7.7） */
export interface Edge {
  /** 端の強さ（%） */
  readonly strength: number;
  /** どの素子も 100% のときより、ビームが弱くなった分（dB）。ビームが無いか、一部だけ出していれば、くらべないので `null`（P70） */
  readonly loss: number | null;
}

/** 2 段落め。見る向きの、矢印の足し算 */
export interface Toward {
  readonly angle: number;
  /** ビームが無ければ、どう無いか */
  readonly lack: BeamLack | null;
  /** 選んだのに、いまの設定に無いもの */
  readonly missing: Exclude<Follow, 'beam'> | null;
  readonly shape: Shape;
  readonly gap: Gap | null;
  /** 足した長さの、まっすぐ並んだときとの比 */
  readonly share: number;
  /** 近くに集めている間の、並び方。隣との差が素子ごとに違うので、`shape` と `gap` では言い表せない。「遠く」なら `null` */
  readonly focused: FocusedSum | null;
  /** 本当に 0 になる向きか。「輪」と「行って戻る」は、わずかに残る向きでも同じ形になる */
  readonly isGone: boolean;
  /** どの素子も 100% のときとのくらべ。端を弱めた場面で、ビームから外れた向きを見ているときだけ */
  readonly against: Against | null;
}
/** 近くに集めている間の、矢印の並び方（9.7 の 2 段落めの表）。上から順に見て、初めに当てはまったもの */
export type FocusedSum =
  /** 集める点の向き。`before` は、集めないときの、足した長さの比。初めからほとんどそろっていれば `null` */
  | { readonly kind: 'spot'; readonly before: number | null }
  /** ほかの向きで、ほぼまっすぐ並ぶ。本当に 0 になる。矢印が 2 本で、差は 1 つの値。ほか */
  | { readonly kind: 'straight' | 'gone' | 'pair' | 'varies' };
/** dB。ほぼ 0 なら `null` */
export interface Against {
  readonly even: number | null;
  readonly now: number | null;
  /** かえって強くなったわけ（P76）。図に出ているビームのすその中か、ほかの向きか。弱くなったか、言い切れなければ `null` */
  readonly why: 'skirt' | 'other' | null;
}

export interface Story {
  readonly scene: Scene;
  /** 切り替えの間は `null`。2 段落めも、切り替えのことを書く */
  readonly toward: Toward | null;
  /** 折り返す前の位相差と、折り返した後の位相差。同じなら `null`（DEF-02） */
  readonly wrapped: { readonly raw: number; readonly phase: number } | null;
  /** どの素子も 100% なら `null` */
  readonly edge: Edge | null;
  /** ビームがあるのに、波の図の範囲の中では、まとまらないか（PHY-05） */
  readonly isLoose: boolean;
}

/** 足した長さの比が、これより小さければ、残っているのは計算の誤差だけ（4.9） */
const GONE = 1e-10;
/** −1 dB のときの、足した長さの比。これより長ければ、集めなくても、ほとんどそろっている（9.7） */
const NEARLY_ALL = 10 ** (-1 / 20);

const sinDegrees = (angle: number): number => Math.sin((angle * Math.PI) / 180);

/** edge より狭い、いちばん広い 0.01 刻みの間隔。境目ちょうどでは、±90° に別のビームが残る */
const spacingBelow = (edge: number): number => (Math.ceil(edge * 100 - 1e-9) - 1) / 100;

/** ビームが 1 本だけになる間隔の境目。目標の角度か位相差の、操作しているほうを変えずに狭くする */
const edgeOf = ({ steer }: Setting): number => (steer.by === 'angle' ? 1 / (1 + Math.abs(sinDegrees(steer.angle))) : 1 - Math.abs(steer.phase) / 360);

/** 周波数がもとと違う場面。素子を足している途中でも、別の向きにビームがあっても、これにする（P53） */
function driftedScene(emission: Emission, frequency: number, { aligned, width, phase }: Reading): Scene {
  const { setting, active } = emission;
  const original = { setting: atOriginal(setting), active };
  const { ratio, from, to } = driftOf(emission);
  const place = from.at(-1);
  const pathOf = (each: Emission, angle: number): number => gapOf(arrowsAt(each, angle))!.path;
  const most = 360 * setting.spacing;
  return {
    kind: 'drifted',
    frequency,
    ratio,
    from,
    to,
    phase: unwrappedPhaseOf(setting) ?? phase,
    path: place === undefined ? null : { before: pathOf(original, place), now: pathOf(emission, place) },
    width: { before: readingOf(original).width, now: width },
    most: { before: most, now: most * ratio },
    others: aligned.filter((angle) => !to.includes(angle)),
  };
}

function edgeOfEnds(emission: Emission): Edge | null {
  const { setting, active } = emission;
  if (setting.edge === undefined) return null;
  const { even, now } = taperOf(emission);
  return { strength: setting.edge, loss: active < setting.elements || even.beam === null || now.beam === null ? null : even.beam - now.beam };
}

function settledScene(emission: Emission, reading: Reading, edge: Edge | null): Scene {
  const { setting, active } = emission;
  const { elements, spacing, steer, frequency = 0 } = setting;
  const { aligned, main, width, grating, spill, phase } = reading;
  const [only] = main;
  const decibels = decibelsOf(topOf(emission)); // 出している波が、そろう向きで
  if (active === 1) return { kind: 'single', elements, decibels, frequency, focus: setting.focus ?? null };
  if (frequency !== 0) return driftedScene(emission, frequency, reading);
  const gather = gatherOf(emission);
  if (gather !== null) return { kind: 'focused', elements, active, spacing, ...gather };
  if (edge !== null) return { kind: 'tapered', edge, elements, active, main, others: aligned.filter((angle) => !main.includes(angle)), total: totalOf(emission), phase, most: 360 * spacing, ...taperOf(emission) };
  if (only === undefined) return { kind: 'none', phase, most: 360 * spacing };
  if (active < elements) return { kind: 'adding', active, elements, main, decibels, width, fewer: readingOf({ setting, active: active - 1 }).width };
  if (main.length > 1) return { kind: 'pair', angles: aligned, isOdd: elements % 2 === 1 };
  if (grating === 'appears') {
    const others = aligned.filter((angle) => angle !== only);
    const turns = Math.max(...others.map((angle) => Math.round(spacing * Math.abs(sinDegrees(angle) - sinDegrees(only)))));
    return { kind: 'grating', spacing, main: only, others, turns, held: steer.by, single: spacingBelow(edgeOf(setting)) };
  }
  if (spill !== null) return { kind: 'spilling', main: only, edges: spill.angles, decibels: decibelsOf(spill.strength) };
  if (only === 0) return { kind: 'front', elements };
  const raw = unwrappedPhaseOf(setting) ?? phase;
  return { kind: 'steered', angle: only, phase: raw, path: Math.abs(raw) / 360 }; // そろう向きでは、道のりの差が、ずらした分と同じ
}

const levelOf = (strength: number): number | null => (isAlmostZero(strength) ? null : decibelsOf(strength));

/** どの素子も 100% のときと、見ている向きの強さをくらべる */
function againstOf(emission: Emission, { main, aligned }: Reading, angle: number, strength: number): Against {
  const { setting, active } = emission;
  const even = arrowsAt({ setting: atEven(setting), active }, angle).strength;
  const pathOf = (toward: number): number => gapOf(arrowsAt(emission, toward))!.path;
  // ビームのすその中か。±90° の外のビームは、図に出ていないので、数えない
  const isInside = aligned.some((beam) => Math.abs(pathOf(angle) - pathOf(beam)) < valleyOf(emission)!);
  const canSay = strength > even && active === setting.elements && main.length > 0; // 一部だけ出していると、ビームは細くなることもある
  return { even: levelOf(even), now: levelOf(strength), why: canSay ? (isInside ? 'skirt' : 'other') : null };
}

function focusedSumOf({ setting, active }: Emission, angle: number, shape: Shape, share: number): FocusedSum | null {
  const { focus, steer } = setting;
  if (focus === undefined || steer.by === 'phase') return null;
  if (angle === steer.angle) {
    const emission = { setting: atFar(setting), active, distance: focus };
    const before = (Math.sqrt(arrowsAt(emission, angle).strength) * setting.elements) / totalOf(emission);
    return { kind: 'spot', before: before < NEARLY_ALL ? before : null };
  }
  return { kind: shape === 'straight' ? 'straight' : share < GONE ? 'gone' : active === 2 ? 'pair' : 'varies' };
}

function towardOf(emission: Emission, reading: Reading, look: Look): Toward {
  const { setting } = emission;
  const { angle, isMissing } = seenOf(emission, look);
  const sum = arrowsAt(emission, angle);
  const share = (Math.sqrt(sum.strength) * setting.elements) / totalOf(emission);
  const shape = shapeOf(sum, topOf(emission));
  const focused = focusedSumOf(emission, angle, shape, share);
  const isCompared = focused === null && setting.edge !== undefined && setting.frequency === undefined && shape !== 'single' && shape !== 'straight';
  return {
    angle,
    lack: lackOf(emission, reading),
    missing: isMissing && (look === 'zero' || look === 'side') ? look : null,
    shape,
    gap: gapOf(sum),
    share,
    focused,
    isGone: share < GONE,
    against: isCompared ? againstOf(emission, reading, angle, sum.strength) : null,
  };
}

/** いま起きていること。状態と見る向きだけで決まり、通ってきた道と、動いているかどうかにはよらない。時刻は、落ち着いた波では一巡するだけなので、使わない */
export function explain({ setting, active, switching }: Omit<State, 'tick'>, look: Look): Story {
  const { before, now } = emissionsOf({ setting, active, tick: 0, switching });
  const reading = readingOf(now);
  const raw = unwrappedPhaseOf(now.setting);
  const edge = edgeOfEnds(now);
  const scene: Scene =
    switching === null || before === null
      ? settledScene(now, reading, edge)
      : { kind: switching.elapsed === 0 ? 'switched' : 'spreading', periods: switching.elapsed / TICKS_PER_PERIOD, before: readingOf(before).main, now: reading.main };
  return {
    scene,
    edge,
    toward: switching === null ? towardOf(now, reading, look) : null,
    wrapped: raw === null ? null : { raw, phase: phaseOf(now.setting.spacing, now.setting.steer) },
    isLoose: reading.gathers === false,
  };
}
