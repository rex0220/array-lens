// 十分に遠い所での、向きごとの強さ（設計書 3.3・3.4）。角度と位相差は度、強さは 0〜1。
import { degreesOfSine, sinDegrees } from './angle';
import { frozen } from './frozen';
import { phaseOf, RANGES, ratioOf, type Setting, type State } from './setting';
import { gathersInView } from './wave';

/** ある設定で、番号 0 から active 個の素子が出している波。時刻によらない */
export interface Emission {
  readonly setting: Setting;
  readonly active: number;
}

export interface Emissions {
  /** 切り替えの前。落ち着いているときは `null` */
  readonly before: Emission | null;
  readonly now: Emission;
}

/** 素子 1 つの波を表す矢印。長さはどれも 1 で、素子 0 は右を向く（PHY-09） */
export interface Arrow {
  /** 素子 0 との、道のりの差の分。向きは path + shift */
  readonly path: number;
  /** 素子 0 との、ずらした分 */
  readonly shift: number;
  /** 番号の順につないだときの、この矢印の先 */
  readonly x: number;
  readonly y: number;
}

export interface ArrowSum {
  readonly arrows: readonly Arrow[];
  /** 和の強さ。放射パターンの、その向きの値と同じ */
  readonly strength: number;
}

/** 同じ強さの向きが 2 つ以上あれば、すべて持つ。小さい順 */
export interface Peak {
  readonly angles: readonly number[];
  readonly strength: number;
}

/** 無し・端に出かかっている・出る（PHY-04） */
export type Grating = 'none' | 'spilling' | 'appears';

export interface Reading {
  /** 位相差 */
  readonly phase: number;
  /** 素子の全部がそろう向き。小さい順（DEF-02） */
  readonly aligned: readonly number[];
  /** メインローブの向き。0〜2 個（PHY-03）。周波数を変えたときは、もとのビームが動いた先だけ（PHY-11） */
  readonly main: readonly number[];
  /** メインローブの幅（−3 dB）。決まらなければ `null` */
  readonly width: number | null;
  /** いちばん大きいサイドローブ。無ければ `null` */
  readonly side: Peak | null;
  readonly grating: Grating;
  /** 「端に出かかっている」ときの、出かかっている側の端（±90°）と、素子の全部を出したときの強さ。ほかの区分では `null` */
  readonly spill: Peak | null;
  /** 波の図の範囲の中で、ビームにまとまるか（PHY-05）。メインローブが無ければ `null` */
  readonly gathers: boolean | null;
}

/** sin と強さの比べで、丸めの誤差を同じとみなす幅（設計書 AD-05） */
const NEAR = 1e-9;

/** 切り替えの前と後に分ける（PHY-08） */
export function emissionsOf({ setting, active, switching }: State): Emissions {
  return frozen({ before: switching === null ? null : { setting: { ...setting, steer: switching.from }, active }, now: { setting, active } });
}

/** 素子の間隔を、いまの周波数の波長で数えたもの。向きの式は、すべてこれを使う（PHY-11、設計書 AD-30） */
const pitchOf = (setting: Setting): number => setting.spacing * ratioOf(setting);

/** sin θ の向きでの矢印。素子 n は、θ が正なら、素子 0 より近い */
function arrowsToward({ setting, active }: Emission, sine: number): Arrow[] {
  const phase = phaseOf(setting.spacing, setting.steer);
  const pitch = pitchOf(setting);
  const arrows: Arrow[] = [];
  let x = 0;
  let y = 0;
  for (let n = 0; n < active; n += 1) {
    const path = 0 - 360 * pitch * n * sine; // 0 から引いて、-0 にしない
    const shift = n * phase + 0;
    const direction = ((path + shift) * Math.PI) / 180;
    x += Math.cos(direction);
    y += Math.sin(direction);
    arrows.push({ path, shift, x, y });
  }
  return arrows;
}

/** 和の長さの 2 乗。素子の数の全部がそろったときを 1 とする（PHY-03） */
function strengthOf(arrows: readonly Arrow[], elements: number): number {
  const { x, y } = arrows.at(-1) ?? { x: 0, y: 0 };
  return (x * x + y * y) / (elements * elements);
}

const strengthToward = (emission: Emission, sine: number): number => strengthOf(arrowsToward(emission, sine), emission.setting.elements);

/** −90〜90° のうちの 1 つの向きでの、矢印の足し算（PHY-09） */
export function arrowsAt(emission: Emission, angle: number): ArrowSum {
  if (!(Math.abs(angle) <= 90)) throw new RangeError(`向きは −90〜90° の数: ${angle}`);
  const arrows = arrowsToward(emission, sinDegrees(angle));
  return frozen({ arrows, strength: strengthOf(arrows, emission.setting.elements) });
}

/** 放射パターンの、1° あたりの点の数 */
const POINTS_PER_DEGREE = 4;

/** 放射パターン。−90〜90° を 0.25° ごとの、721 個の強さ（PHY-03） */
export const patternOf = (emission: Emission): Float64Array =>
  Float64Array.from({ length: 180 * POINTS_PER_DEGREE + 1 }, (_, index) => strengthToward(emission, sinDegrees(index / POINTS_PER_DEGREE - 90)));

/** low で真、high で偽になる条件の、変わり目 */
function turningPoint(low: number, high: number, holds: (value: number) => boolean): number {
  let [inside, outside] = [low, high];
  for (let count = 0; count < 60; count += 1) {
    const middle = (inside + outside) / 2;
    if (holds(middle)) inside = middle;
    else outside = middle;
  }
  return (inside + outside) / 2;
}

/** 隣どうしのずれ ψ（度）だけで決まる、強さの山の形。active 個がそろったときを 1 とする（設計書 AD-04） */
interface Shape {
  /** 強さが半分になる、いちばん小さいずれ */
  readonly half: number;
  /** サイドローブの山になるずれと、その強さ。0〜360° の間 */
  readonly peaks: readonly { readonly turn: number; readonly strength: number }[];
}

function shapeOf(active: number): Shape {
  /** 矢印の和の長さの 2 乗を展開したもの。k 個離れた素子の組は active − k 組ある */
  const sumOver = (term: (k: number) => number): number => Array.from({ length: active - 1 }, (_, index) => (active - index - 1) * term(index + 1)).reduce((sum, value) => sum + value, 0);
  const radians = (turn: number): number => (turn * Math.PI) / 180;
  const strength = (turn: number): number => (active + 2 * sumOver((k) => Math.cos(k * radians(turn)))) / (active * active);
  const isRising = (turn: number): boolean => sumOver((k) => k * Math.sin(k * radians(turn))) < 0;

  // 強さが 0 になるずれは 360°k / active。隣り合う 0 の間に、山が 1 つずつある
  const zero = (k: number): number => (360 * k) / active;
  const peaks = Array.from({ length: Math.max(0, active - 2) }, (_, index) => turningPoint(zero(index + 1), zero(index + 2), isRising));
  return { half: turningPoint(0, zero(1), (turn) => strength(turn) > 0.5), peaks: peaks.map((turn) => ({ turn, strength: strength(turn) })) };
}

/** 番号は、出している素子の数。0 番は使わない。1 個では、どの向きにも同じ強さなので、形が無い */
const SHAPES: readonly (Shape | null)[] = Array.from({ length: RANGES.elements.max + 1 }, (_, active) => (active < 2 ? null : shapeOf(active)));

/** sine と同じずれになる向きの sin。間隔（いまの波長で数えたもの）で決まる刻みで並ぶ。±1 の外の 1 つずつまで返す */
function repeatsOf(sine: number, pitch: number): number[] {
  const first = Math.floor((-1 - sine) * pitch);
  const last = Math.ceil((1 - sine) * pitch);
  return Array.from({ length: last - first + 1 }, (_, index) => (first + index === 0 ? sine : sine + (first + index) / pitch));
}

function widthOf(center: number, half: number): number | null {
  const [low, high] = [center - half, center + half];
  return low < -1 - NEAR || high > 1 + NEAR ? null : degreesOfSine(high) - degreesOfSine(low);
}

/** 強さが 0 になる向き。小さい順（設計書 4.3）。1 個だけなら、どの向きにも同じ強さなので、無い */
export function nullsOf({ setting, active }: Emission): readonly number[] {
  const turn = phaseOf(setting.spacing, setting.steer) / 360;
  const pitch = pitchOf(setting);
  const [first, last] = [-1, 1].map((edge) => (edge * pitch - turn) * active) as [number, number];
  const sines: number[] = [];
  for (let k = Math.floor(first); k <= Math.ceil(last); k += 1) {
    const sine = (turn + k / active) / pitch;
    if (k % active !== 0 && Math.abs(sine) <= 1 + NEAR) sines.push(Math.abs(sine) >= 1 - NEAR ? Math.sign(sine) : sine); // 割り切れるときは、そろう向き
  }
  return frozen(sines.map((sine) => degreesOfSine(sine) + 0)); // -0 を 0 にそろえる
}

/** 山のうち、いちばん強いもの。±90° の端は、山に数えない（PHY-03） */
function sideOf({ setting, active }: Emission, shape: Shape, center: number): Peak | null {
  const pitch = pitchOf(setting);
  const all = shape.peaks.flatMap(({ turn, strength }) =>
    repeatsOf(center - turn / (360 * pitch), pitch)
      .filter((sine) => Math.abs(sine) < 1 - NEAR)
      .map((sine) => ({ sine, strength })),
  );
  if (all.length === 0) return null;
  const top = Math.max(...all.map(({ strength }) => strength));
  const strongest = all.filter(({ strength }) => strength > top - NEAR).map(({ sine }) => degreesOfSine(sine));
  return { angles: strongest.sort((a, b) => a - b), strength: top * (active / setting.elements) ** 2 };
}

/**
 * ±90° の外にある山のうち、すそが内側に入っているもの。両側なら強いほうで、同じなら両方。
 * 端の強さだけで選ぶと、メインローブ自身のすそを拾うことがあるので、山のある側を見る。
 */
function spillOf(setting: Setting, repeats: readonly number[]): Peak | null {
  const reach = 1 / (setting.elements * pitchOf(setting)); // 頂上から、初めて 0 になる所までの広さ
  const edges = repeats
    .filter((sine) => Math.abs(sine) > 1 + NEAR && Math.abs(sine) - 1 < reach - NEAR)
    .map(Math.sign)
    .map((side) => ({ angle: side * 90, strength: strengthToward({ setting, active: setting.elements }, side) }));
  if (edges.length === 0) return null;
  const strength = Math.max(...edges.map((edge) => edge.strength));
  return { angles: edges.filter((edge) => edge.strength > strength - NEAR).map(({ angle }) => angle), strength };
}

/** 放射パターンから読み取る値（PHY-03・04、DEF-02） */
export function readingOf(emission: Emission): Reading {
  const { setting, active } = emission;
  const { spacing, steer } = setting;
  const phase = phaseOf(spacing, steer);
  const [ratio, pitch] = [ratioOf(setting), pitchOf(setting)];
  const center = steer.by === 'angle' ? sinDegrees(steer.angle) / ratio : phase / (360 * pitch); // もとのビームが動いた先（PHY-11）

  const repeats = repeatsOf(center, pitch);
  const aligned = repeats.filter((sine) => Math.abs(sine) <= 1 + NEAR);
  const nearest = Math.min(...aligned.map(Math.abs));
  const candidates = steer.by === 'angle' ? aligned.filter((sine) => sine === center) : aligned.filter((sine) => Math.abs(sine) - nearest < NEAR);

  const shape = SHAPES[active] ?? null;
  const main = shape === null ? [] : candidates;
  const [only] = main;

  /** もとのビームとは別の向きに出るか。もとのビームが無くなっても、別の向きは残ることがある。出している数によらないように、main でなく candidates で見る（PHY-04） */
  const hasOthers = aligned.length > 1 || (aligned.length === 1 && candidates.length === 0);
  const spill = hasOthers ? null : spillOf(setting, repeats);

  /** もとの周波数なら、目標の角度を、sin から戻さずに、そのまま示す */
  const angleOf = (sine: number): number => (steer.by === 'angle' && sine === center && ratio === 1 ? steer.angle : degreesOfSine(sine));
  return frozen({
    phase,
    aligned: aligned.map(angleOf),
    main: main.map(angleOf),
    width: shape === null || only === undefined || main.length > 1 ? null : widthOf(only, shape.half / (360 * pitch)),
    side: shape === null ? null : sideOf(emission, shape, center),
    grating: hasOthers ? 'appears' : spill === null ? 'none' : 'spilling',
    spill,
    // 左右に 2 つなら、両方がまとまるときだけ、まとまるとする。一部だけ出していると、左右で分かれることがある（設計書 3.6、2B-01）
    gathers: main.length === 0 ? null : main.every((sine) => gathersInView(setting, active, angleOf(sine))),
  });
}
