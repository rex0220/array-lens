// 向きごとの強さ（設計書 3.3・3.4・9.4）。ふつうは十分に遠い所で、近くに集めている間は、集めた距離の円の上で見る。角度と位相差は度、強さは 0〜1。
import { degreesOfSine, sinDegrees } from './angle';
import { aroundOf, PER_DEGREE, type Point, widthAround } from './around';
import { frozen } from './frozen';
import { atFar, phaseOf, RANGES, ratioOf, type Setting, type State, strengthsOf, topOf } from './setting';
import { type Shape, shapeOf } from './shape';
import { distanceTo, positionOf, shiftsOf, spotAt } from './shift';
import { gathersInView } from './wave';

/** ある設定で、番号 0 から active 個の素子が出している波。時刻によらない */
export interface Emission {
  readonly setting: Setting;
  readonly active: number;
  /** どの距離の円の上で見た強さか（波長）。集められる距離と同じ範囲で、もとの周波数のときだけ。省くと、集めていれば集める距離、「遠く」なら十分に遠い所（設計書 AD-47） */
  readonly distance?: number;
}

/** 強さを見る円の半径。十分に遠い所なら `null`。円の上の読み取りを確かめた範囲の外は、断る（設計書 9.4） */
function distanceOf({ setting, distance = setting.focus }: Emission): number | null {
  if (distance === undefined) return null;
  const { min, max } = RANGES.focus;
  if (!(distance >= min && distance <= max)) throw new RangeError(`強さを見る距離は ${min}〜${max} の数: ${distance}`);
  if (ratioOf(setting) !== 1) throw new RangeError('強さを見る距離を選べるのは、もとの周波数のときだけ');
  return distance;
}

export interface Emissions {
  /** 切り替えの前。落ち着いているときは `null` */
  readonly before: Emission | null;
  readonly now: Emission;
}

/** 素子 1 つの波を表す矢印。長さは素子の強さ（100% で 1）で、素子 0 は右を向く（PHY-09） */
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

/** 端を弱めた形から取った向きを、±90° ちょうどとみなす幅（sin）。0 になる所が半端な値なので、NEAR では、境目とは違う向きが入る（設計書 AD-41） */
const NEARER = 1e-12;
const marginOf = ({ zeros }: Shape): number => (zeros === null ? NEAR : NEARER);

/** 切り替えの前と後に分ける（PHY-08） */
export function emissionsOf({ setting, active, switching }: State): Emissions {
  return frozen({ before: switching === null ? null : { setting: { ...setting, steer: switching.from }, active }, now: { setting, active } });
}

/** 素子の間隔を、いまの周波数の波長で数えたもの。向きの式は、すべてこれを使う（PHY-11、設計書 AD-30） */
const pitchOf = (setting: Setting): number => setting.spacing * ratioOf(setting);

/** sin θ の向きでの矢印。素子 n は、θ が正なら、素子 0 より近い */
function arrowsToward({ setting, active }: Emission, sine: number): Arrow[] {
  const shifts = shiftsOf(setting);
  const pitch = pitchOf(setting);
  const strengths = strengthsOf(setting);
  const arrows: Arrow[] = [];
  let x = 0;
  let y = 0;
  for (let n = 0; n < active; n += 1) {
    const path = 0 - 360 * pitch * n * sine; // 0 から引いて、-0 にしない
    const shift = (shifts[n] as number) + 0;
    const direction = ((path + shift) * Math.PI) / 180;
    x += (strengths[n] as number) * Math.cos(direction);
    y += (strengths[n] as number) * Math.sin(direction);
    arrows.push({ path, shift, x, y });
  }
  return arrows;
}

/** distance の円の上の、angle の向きの点での矢印。道のりも、ずらした分も、素子 0 とくらべる（PHY-15） */
function arrowsAround({ setting, active }: Emission, distance: number, angle: number): Arrow[] {
  const spot = spotAt(distance, angle);
  const [shifts, strengths] = [shiftsOf(setting), strengthsOf(setting)];
  const reachOf = (n: number): number => distanceTo(spot.x - positionOf(n, setting), spot.y);
  const nearest = reachOf(0);
  const arrows: Arrow[] = [];
  let [x, y] = [0, 0];
  for (let n = 0; n < active; n += 1) {
    const path = 360 * (reachOf(n) - nearest) + 0;
    const shift = (shifts[n] as number) - (shifts[0] as number) + 0;
    const direction = ((path + shift) * Math.PI) / 180;
    x += (strengths[n] as number) * Math.cos(direction);
    y += (strengths[n] as number) * Math.sin(direction);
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
  const distance = distanceOf(emission);
  const arrows = distance === null ? arrowsToward(emission, sinDegrees(angle)) : arrowsAround(emission, distance, angle);
  return frozen({ arrows, strength: strengthOf(arrows, emission.setting.elements) });
}

/** そろう向きの頂上から、初めの谷までの、隣どうしのずれ（度）。1 個だけなら、山も谷も無いので `null` */
export const valleyOf = ({ setting, active }: Emission): number | null => shapeOf(setting, active)?.valley ?? null;

/** 放射パターン。−90〜90° を 0.25° ごとの、721 個の強さ（PHY-03）。集めている間は、集めた距離での強さ（PHY-15） */
export function patternOf(emission: Emission): Float64Array {
  const distance = distanceOf(emission);
  if (distance !== null) return aroundOf(emission.setting, emission.active, distance).strengths.slice(); // 控えを書き換えられないように、写しを渡す
  return Float64Array.from({ length: 180 * PER_DEGREE + 1 }, (_, index) => strengthToward(emission, sinDegrees(index / PER_DEGREE - 90)));
}

/** sine と同じずれになる向きの sin。間隔（いまの波長で数えたもの）で決まる刻みで並ぶ。±1 の外の 1 つずつまで返す */
function repeatsOf(sine: number, pitch: number): number[] {
  const first = Math.floor((-1 - sine) * pitch);
  const last = Math.ceil((1 - sine) * pitch);
  return Array.from({ length: last - first + 1 }, (_, index) => (first + index === 0 ? sine : sine + (first + index) / pitch));
}

/** ビームの両側の、半分になる所の間。どちらかが ±90° の外なら、決まらない */
function widthOf(center: number, shape: Shape, pitch: number): number | null {
  const half = shape.half / (360 * pitch);
  const [low, high] = [center - half, center + half];
  const margin = marginOf(shape);
  return low < -1 - margin || high > 1 + margin ? null : degreesOfSine(high) - degreesOfSine(low);
}

/** 強さが 0 になる向き。小さい順（設計書 4.3・7.4・9.4）。1 個だけなら、どの向きにも同じ強さなので、無い */
export function nullsOf(emission: Emission): readonly number[] {
  const { setting, active } = emission;
  const distance = distanceOf(emission);
  if (distance !== null) return aroundOf(setting, active, distance).zeros;
  const shape = shapeOf(setting, active);
  if (shape === null) return frozen([]);
  const { zeros } = shape;
  const turn = phaseOf(setting.spacing, setting.steer) / 360;
  const pitch = pitchOf(setting);
  const [low, high] = [-pitch - turn, pitch - turn];
  const between = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, index) => from + index);
  /** 0 になる所の、ずらした分から先の回り（360° を 1 とする）。見える範囲より、少し広く並べる */
  const places =
    zeros === null
      ? between(Math.floor(low * active), Math.ceil(high * active)).filter((k) => k % active !== 0).map((k) => k / active) // 割り切れるときは、そろう向き
      : between(Math.floor(low) - 1, Math.ceil(high)).flatMap((lap) => zeros.map((zero) => lap + zero / 360));
  const margin = marginOf(shape);
  const sines = places.map((place) => (turn + place) / pitch).filter((sine) => Math.abs(sine) <= 1 + margin);
  return frozen(sines.map((sine) => degreesOfSine(Math.abs(sine) >= 1 - margin ? Math.sign(sine) : sine) + 0)); // -0 を 0 にそろえる
}

/** 山のうち、いちばん強いもの。±90° の端は、山に数えない（PHY-03） */
function sideOf(emission: Emission, shape: Shape, center: number): Peak | null {
  const pitch = pitchOf(emission.setting);
  const all = shape.peaks.flatMap(({ turn, strength }) =>
    repeatsOf(center - turn / (360 * pitch), pitch)
      .filter((sine) => Math.abs(sine) < 1 - marginOf(shape))
      .map((sine) => ({ sine, strength })),
  );
  if (all.length === 0) return null;
  const top = Math.max(...all.map(({ strength }) => strength));
  const strongest = all.filter(({ strength }) => strength > top - NEAR).map(({ sine }) => degreesOfSine(sine));
  return { angles: strongest.sort((a, b) => a - b), strength: top * topOf(emission) };
}

/**
 * ±90° の外にある山のうち、すそが内側に入っているもの。両側なら強いほうで、同じなら両方。
 * 端の強さだけで選ぶと、メインローブ自身のすそを拾うことがあるので、山のある側を見る。
 */
function spillOf(setting: Setting, repeats: readonly number[]): Peak | null {
  const shape = shapeOf(setting, setting.elements);
  if (shape === null) return null;
  const reach = shape.valley / (360 * pitchOf(setting)); // 頂上から、初めの谷までの広さ（PHY-04・13）
  const edges = repeats
    .filter((sine) => Math.abs(sine) > 1 + NEAR && Math.abs(sine) - 1 < reach - marginOf(shape))
    .map(Math.sign)
    .map((side) => ({ angle: side * 90, strength: strengthToward({ setting, active: setting.elements }, side) }));
  if (edges.length === 0) return null;
  const strength = Math.max(...edges.map((edge) => edge.strength));
  return { angles: edges.filter((edge) => edge.strength > strength - NEAR).map(({ angle }) => angle), strength };
}

/** ビームのほかの山は、いちばん近いものでも、頂上から 0.005° 離れている（付録 I.10）。これより近ければ、ビームの頂上そのもの */
const SAME_PEAK = 1e-3;

/** 集めた距離の円の上で、集める点のほかに、素子の全部がそろう向き。素子が少ないと、あることがある。±90° の端も入れる（PHY-15、P107） */
function alsoAligned(setting: Setting, focus: number, beam: number): readonly number[] {
  const { elements } = setting;
  const { peaks, strengths } = aroundOf(setting, elements, focus); // 出している数によらない（DEF-02）
  const least = topOf({ setting, active: elements }) * (1 - NEAR);
  const isNearEnd = (end: number): boolean => peaks.some(({ angle }) => Math.abs(angle - end) < 1 / PER_DEGREE); // 端のすぐ内側に山があれば、そちらで数える
  const ends = [
    { angle: -90, strength: strengths[0] as number },
    { angle: 90, strength: strengths.at(-1) as number },
  ].filter(({ angle }) => !isNearEnd(angle));
  return [...peaks.filter(({ angle }) => Math.abs(angle - beam) > SAME_PEAK), ...ends].filter(({ strength }) => strength > least).map(({ angle }) => angle);
}

/** 集めた距離の円の上の、ビームのほかの山。小さい順。±90° の端は入れない（PHY-03） */
const sidesAround = (setting: Setting, active: number, focus: number, beam: number): readonly Point[] => aroundOf(setting, active, focus).peaks.filter(({ angle }) => Math.abs(angle - beam) > SAME_PEAK);

/** 集めている間の、ビームのほかの山をすべて。いちばん強いものだけなら、`readingOf` の `side`。集めていなければ `null` */
export function sidesOf(setting: Setting, active: number): readonly Point[] | null {
  const { focus, steer } = setting;
  return focus === undefined || steer.by === 'phase' ? null : frozen(sidesAround(setting, active, focus, steer.angle));
}

/** 集めた距離の円の上で読み取る値（PHY-15）。グレーティングローブの区分と、端に出かかっている強さだけは、遠くに向けたときのもの（P94） */
function readingAround(setting: Setting, active: number, focus: number, beam: number): Reading {
  const { phase, grating, spill } = readingOf({ setting: atFar(setting), active });
  const others = sidesAround(setting, active, focus, beam);
  const strength = Math.max(...others.map((peak) => peak.strength));
  const top = topOf({ setting, active });
  return frozen({
    phase,
    aligned: [beam, ...alsoAligned(setting, focus, beam)].sort((a, b) => a - b),
    main: active === 1 ? [] : [beam],
    width: widthAround(setting, active, focus, beam),
    side: others.length === 0 ? null : { angles: others.filter((peak) => peak.strength > strength - NEAR * top).map(({ angle }) => angle), strength },
    grating,
    spill,
    gathers: active === 1 ? null : true, // 集める点で、いつもそろう
  });
}

/** 放射パターンから読み取る値（PHY-03・04・15、DEF-02）。十分に遠い所か、集めた距離でのもの。ほかの距離では読み取らない */
export function readingOf(emission: Emission): Reading {
  const { setting, active } = emission;
  const { spacing, steer } = setting;
  if (setting.focus !== undefined && steer.by === 'angle') return readingAround(setting, active, setting.focus, steer.angle);
  const phase = phaseOf(spacing, steer);
  const [ratio, pitch] = [ratioOf(setting), pitchOf(setting)];
  const center = steer.by === 'angle' ? sinDegrees(steer.angle) / ratio : phase / (360 * pitch); // もとのビームが動いた先（PHY-11）

  const repeats = repeatsOf(center, pitch);
  const aligned = repeats.filter((sine) => Math.abs(sine) <= 1 + NEAR);
  const nearest = Math.min(...aligned.map(Math.abs));
  const candidates = steer.by === 'angle' ? aligned.filter((sine) => sine === center) : aligned.filter((sine) => Math.abs(sine) - nearest < NEAR);

  const shape = shapeOf(setting, active);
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
    width: shape === null || only === undefined || main.length > 1 ? null : widthOf(only, shape, pitch),
    side: shape === null ? null : sideOf(emission, shape, center),
    grating: hasOthers ? 'appears' : spill === null ? 'none' : 'spilling',
    spill,
    // 左右に 2 つなら、両方がまとまるときだけ、まとまるとする。一部だけ出していると、左右で分かれることがある（設計書 3.6、2B-01）
    gathers: main.length === 0 ? null : main.every((sine) => gathersInView(setting, active, angleOf(sine))),
  });
}
