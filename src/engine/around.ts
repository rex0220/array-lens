// 近くの 1 点に集めているときの、強さの読み取り（設計書 9.4、PHY-15）。アレイの真ん中から distance だけ離れた円の上と、ビームの線の上。
// 強さが、隣どうしのずれだけでは決まらないので、山の形の控え（shape.ts）は使わず、走査して求める（設計書 AD-46）。
import { sinDegrees } from './angle';
import { frozen } from './frozen';
import { type Setting, strengthsOf, topOf } from './setting';
import { distanceTo, positionOf, shiftsOf, spotAt } from './shift';

/** 円の上の、ある向きと、そこでの強さ */
export interface Point {
  readonly angle: number;
  readonly strength: number;
}

export interface Around {
  /** −90〜90° を 0.25° ごと。控えと同じものなので、外へは写しを渡す */
  readonly strengths: Float64Array;
  /** 強さの山。ビームも入る。±90° の端は、山に数えない（PHY-03）。小さい順 */
  readonly peaks: readonly Point[];
  /** 強さの谷。強さが 0 になる ±90° の端も入る。小さい順 */
  readonly valleys: readonly Point[];
  /** 谷のうち、強さが 0 になる向き。小さい順 */
  readonly zeros: readonly number[];
}

/** 円の上を走査する、1° あたりの点の数。放射パターンの点と同じ */
export const PER_DEGREE = 4;
const LAST = 180 * PER_DEGREE;
const angleAt = (index: number): number => index / PER_DEGREE - 90;

/** 谷に残る長さ（頂上との比）が、これより短ければ 0 とみなす。解説の「消えます」の境目と同じ（設計書 4.9） */
const ZERO = 1e-10;
/** ±90° の端の傾きが、これより小さければ、端がちょうど山か谷。ちょうどのものは 10⁻¹⁴ より小さく、ほかは 7 × 10⁻¹³ より大きい（付録 I.10） */
const FLAT = 1e-13;
/** ±90° の端の強さが、頂上の半分とこれより近ければ、ちょうど半分。ちょうどのものは 10⁻¹⁴ より小さく、ほかは 9 × 10⁻¹⁰ より大きい（付録 I.10） */
const EVEN = 1e-12;
/** 1 つの刻みを、半分に割る回数の上限 */
const MOST_SPLITS = 5;

/** low で真、high で偽になる条件の、変わり目 */
function turningPoint(low: number, high: number, holds: (value: number) => boolean): number {
  let [inside, outside] = [low, high];
  for (let count = 0; count < 50; count += 1) {
    const middle = (inside + outside) / 2;
    if (holds(middle)) inside = middle;
    else outside = middle;
  }
  return (inside + outside) / 2;
}

/** 走査の 1 点。傾きは、向きの sin で微分したもの。角度で微分すると、±90° ではいつも 0 になり、山か谷かが分からない */
interface Probe extends Point {
  readonly slope: number;
}

/** 0 に近い傾きの代わりに使う、上りか下りかだけを表す値 */
const facing = (isRising: boolean): number => (isRising ? Number.MIN_VALUE : -Number.MIN_VALUE);

/** 円の上の、ある向きの点を調べる関数を作る */
function probeOf(setting: Setting, active: number, distance: number): (angle: number) => Probe {
  const shifts = shiftsOf(setting).map((shift) => (shift * Math.PI) / 180);
  const strengths = strengthsOf(setting);
  const places = Array.from({ length: active }, (_, n) => positionOf(n, setting));
  return (angle) => {
    const spot = spotAt(distance, angle);
    let [x, y, dx, dy] = [0, 0, 0, 0];
    let touching: number | null = null; // 点が素子に重なる（±90° の端だけで起きる）ときの、その素子
    const wave = (n: number, reach: number): readonly [across: number, along: number] => {
      const turn = 2 * Math.PI * reach + (shifts[n] as number);
      return [(strengths[n] as number) * Math.cos(turn), (strengths[n] as number) * Math.sin(turn)];
    };
    for (const [n, place] of places.entries()) {
      const reach = distanceTo(spot.x - place, spot.y);
      const [across, along] = wave(n, reach);
      x += across;
      y += along;
      if (reach === 0) {
        touching = n;
        continue;
      }
      const rate = (-2 * Math.PI * distance * place) / reach; // sin を増やしたときの、位相の変わり方
      dx -= along * rate;
      dy += across * rate;
    }
    const total = setting.elements ** 2;
    let slope = (2 * (x * dx + y * dy)) / total;
    if (touching !== null) {
      const [across, along] = wave(touching, 0); // この素子の分だけが限りなく大きくなるので、符号はこれで決まる
      slope = -Math.sign(places[touching] as number) * (y * across - x * along) * Infinity;
    }
    return { angle, strength: (x * x + y * y) / total, slope };
  };
}

/** 2 つの点の間で、傾きの符号が変わる所を、順に返す。間に山と谷が一緒に入っていそうなら、半分に割って見る */
function turnsBetween(probe: (angle: number) => Probe, low: Probe, high: Probe, splits = MOST_SPLITS): (Point & { readonly isPeak: boolean })[] {
  const isRising = low.slope > 0;
  const mean = (high.strength - low.strength) / (sinDegrees(high.angle) - sinDegrees(low.angle));
  // 間の傾きを、両端の傾きと、平均の傾きに合う 2 次式とみなしたときの、いちばん曲がる所
  const [first, second] = [6 * mean - 4 * low.slope - 2 * high.slope, 3 * (low.slope + high.slope) - 6 * mean];
  const bend = -first / (2 * second);
  const slopeThere = low.slope + first * bend + second * bend * bend;
  const isDoubtful = bend > 0 && bend < 1 && ((isRising === high.slope > 0 && slopeThere > 0 !== isRising) || Math.abs(slopeThere) < 0.2 * Math.min(Math.abs(low.slope), Math.abs(high.slope)));
  if (splits > 0 && isDoubtful) {
    const middle = probe((low.angle + high.angle) / 2);
    return [...turnsBetween(probe, low, middle, splits - 1), ...turnsBetween(probe, middle, high, splits - 1)];
  }
  if (isRising === high.slope > 0) return [];
  const angle = turningPoint(low.angle, high.angle, (each) => probe(each).slope > 0 === isRising) + 0; // -0 を 0 にそろえる
  return [{ angle, strength: probe(angle).strength, isPeak: isRising }];
}

/** 円の上を端から端まで走査し、傾きの向きが変わった所を、二分法で詰める */
function scan(setting: Setting, active: number, distance: number): Around {
  const top = topOf({ setting, active });
  const strengths = new Float64Array(LAST + 1).fill(top);
  if (active === 1) return { strengths, peaks: frozen([]), valleys: frozen([]), zeros: frozen([]) }; // どの向きにも同じ強さ
  const probe = probeOf(setting, active, distance);
  const isZero = ({ strength }: Point): boolean => strength < top * ZERO ** 2;
  const isFlat = ({ slope }: Probe): boolean => Math.abs(slope) <= FLAT * 4 * Math.PI * distance * top;
  const peaks: Point[] = [];
  const valleys: Point[] = [];
  const facingLike = (end: Probe, next: Probe): Probe => (isFlat(end) ? { ...end, slope: facing(next.slope > 0) } : end);

  let before = facingLike(probe(-90), probe(angleAt(1)));
  for (let index = 0; index <= LAST; index += 1) {
    const point = index === 0 ? before : probe(angleAt(index));
    const here = index === LAST ? facingLike(point, before) : point;
    strengths[index] = here.strength;
    // ちょうど 0 の点では、傾きも 0 で、符号が丸めで決まる。そこまでは下り、そこからは上りとする
    const isHere = isZero(here);
    if (index > 0) for (const { isPeak, angle, strength } of turnsBetween(probe, before, isHere ? { ...here, slope: facing(false) } : here)) (isPeak ? peaks : valleys).push({ angle, strength });
    if (isHere) valleys.push({ angle: here.angle, strength: here.strength });
    before = isHere ? { ...here, slope: facing(true) } : here;
  }
  return { strengths, peaks: frozen(peaks), valleys: frozen(valleys), zeros: frozen(valleys.filter(isZero).map(({ angle }) => angle)) };
}

/** 最近の読み取り。1 コマの中で、読み出し・放射パターン・解説・欄が、同じものを使う */
const KEPT = new Map<string, Around>();
const MOST_KEPT = 8;

/** distance の円の上の読み取り */
export function aroundOf(setting: Setting, active: number, distance: number): Around {
  const { elements, spacing, steer, edge, focus } = setting;
  const key = [elements, spacing, steer.by, steer.by === 'angle' ? steer.angle : steer.phase, edge, focus, active, distance].join(' ');
  const kept = KEPT.get(key);
  if (kept !== undefined) return kept;
  const around = scan(setting, active, distance);
  if (KEPT.size >= MOST_KEPT) KEPT.delete(KEPT.keys().next().value as string);
  KEPT.set(key, around);
  return around;
}

/** 円の上の、beam の向きの頂上の両側で、強さが半分になる所の間。±90° までに下がらなければ `null`（PHY-03） */
export function widthAround(setting: Setting, active: number, distance: number, beam: number): number | null {
  if (active === 1) return null;
  const { strengths, valleys } = aroundOf(setting, active, distance);
  const probe = probeOf(setting, active, distance);
  const half = topOf({ setting, active }) / 2;
  const isStrong = (angle: number): boolean => probe(angle).strength > half;
  const edgeOf = (side: 1 | -1): number | null => {
    const end = side === 1 ? LAST : 0;
    let index = (beam + 90) * PER_DEGREE; // 目標の角度は 1° ごとなので、走査の点にある
    while (index !== end && (strengths[index] as number) > half) index += side;
    /** 走査の点の間で、半分より低くなる谷があれば、そこまでで下がっている */
    const dips = valleys.filter(({ angle, strength }) => strength <= half && side * (angle - beam) > 0 && side * (angleAt(index) - angle) > 0).map(({ angle }) => angle);
    const [dip] = side === 1 ? dips : dips.reverse();
    if (dip !== undefined) return turningPoint(side === 1 ? angleAt(Math.ceil((dip + 90) * PER_DEGREE) - 1) : angleAt(Math.floor((dip + 90) * PER_DEGREE) + 1), dip, isStrong);
    const reached = strengths[index] as number;
    if (index === end && Math.abs(reached - half) <= EVEN * half) return side * 90;
    return reached > half ? null : turningPoint(angleAt(index - side), angleAt(index), isStrong);
  };
  const [low, high] = [edgeOf(-1), edgeOf(1)];
  return low === null || high === null ? null : high - low;
}

export interface Depth {
  /** 手前の端。アレイの真ん中まで下がらなければ 0 */
  readonly near: number;
  /** 奥の端。どこまで行っても下がらなければ `null` */
  readonly far: number | null;
}

/** 奥の端を探すときに、集める点からずっと遠くまで（距離の逆数）を分ける数と、手前の端を探す刻み（波長） */
const FAR_STEPS = 400;
const NEAR_STEP = 0.02;

/**
 * from から to までを count に分けた点を順に見て、強さが初めに半分より下がる所。無ければ `null`。強さは、頂上との比。
 * 両隣より低い点が、半分よりわずかに高いなら、間に半分より低い所が隠れていないかを、詰めて見る
 */
function firstDrop(from: number, to: number, count: number, strengthAt: (place: number) => number): number | null {
  const placeAt = (step: number): number => from + ((to - from) * step) / count;
  const isStrong = (place: number): boolean => strengthAt(place) > 0.5;
  let [before, here] = [Infinity, strengthAt(from)];
  for (let step = 0; step <= count; step += 1) {
    if (here <= 0.5) return turningPoint(placeAt(step - 1), placeAt(step), isStrong);
    const next = step === count ? Infinity : strengthAt(placeAt(step + 1));
    if (here <= before && here <= next && here < 0.55) {
      let [low, high] = [placeAt(step - 1), placeAt(Math.min(step + 1, count))];
      for (let turn = 0; turn < 50; turn += 1) {
        const third = (high - low) / 3;
        if (strengthAt(low + third) < strengthAt(high - third)) high -= third;
        else low += third;
      }
      const lowest = (low + high) / 2;
      if (!isStrong(lowest)) return turningPoint(placeAt(step - 1), lowest, isStrong);
    }
    [before, here] = [here, next];
  }
  return null;
}

/** ビームの線の上で、集める点をはさんで、−3 dB より下がらない範囲（PHY-15）。集めていないか、素子が 1 個なら `null` */
export function depthOf(setting: Setting, active: number): Depth | null {
  const { focus, steer } = setting;
  if (focus === undefined || steer.by === 'phase' || active === 1) return null;
  const shifts = shiftsOf(setting).map((shift) => (shift * Math.PI) / 180);
  const strengths = strengthsOf(setting);
  const places = Array.from({ length: active }, (_, n) => positionOf(n, setting));
  const full = topOf({ setting, active }) * setting.elements ** 2;
  const [across, along] = [sinDegrees(steer.angle), sinDegrees(90 - Math.abs(steer.angle))];
  /** 素子からの道のりを決めて、頂上とくらべた強さを求める。道のりは、どの素子にも同じ分だけ違っていてよい */
  const strengthFor = (reachOf: (place: number) => number): number => {
    let [x, y] = [0, 0];
    for (const [n, place] of places.entries()) {
      const turn = 2 * Math.PI * reachOf(place) + (shifts[n] as number);
      x += (strengths[n] as number) * Math.cos(turn);
      y += (strengths[n] as number) * Math.sin(turn);
    }
    return (x * x + y * y) / full;
  };
  const near = firstDrop(focus, 0, Math.round(focus / NEAR_STEP), (distance) => strengthFor((place) => distanceTo(distance * across - place, distance * along)));
  // 奥は、距離の逆数でたどる。逆数の 0 は、十分に遠い所。真ん中からの道のりを引いて、桁が落ちないようにする
  const far = firstDrop(1 / focus, 0, FAR_STEPS, (inverse) => strengthFor((place) => (inverse === 0 ? -place * across : distanceTo(across / inverse - place, along / inverse) - 1 / inverse)));
  return frozen({ near: near ?? 0, far: far === null ? null : 1 / far });
}
