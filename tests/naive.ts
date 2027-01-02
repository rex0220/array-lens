// エンジンとは別に書いた計算（設計書 3.12）。エンジンの関数や定数は読み込まない。
//
// 放射パターンは、よく知られた閉じた式で求める。そろう向き・幅・サイドローブは、sin の軸を細かく走査して探す。

export type NaiveSteer = { readonly by: 'angle'; readonly angle: number } | { readonly by: 'phase'; readonly phase: number };

export interface NaiveArray {
  readonly elements: number;
  readonly spacing: number;
  readonly steer: NaiveSteer;
  readonly active: number;
  /** 周波数の増減（%） */
  readonly frequency?: number;
  /** 両端の素子の強さ（%） */
  readonly edge?: number;
  /** 集める距離（波長）。目標の角度で向きを決めているときだけ */
  readonly focus?: number;
}

/** 素子 n の強さ。教科書の式 6.18（m = 2）: h + (1 − h) cos²(π x / L)（要件 PHY-12） */
export const naiveWeight = ({ elements, edge }: Pick<NaiveArray, 'elements' | 'edge'>, n: number): number => {
  const low = (edge ?? 100) / 100;
  return low + (1 - low) * Math.cos((Math.PI * (n - (elements - 1) / 2)) / (elements - 1)) ** 2;
};
/** 出している素子が全部そろったときの強さ */
export const naiveTop = (array: NaiveArray): number => (Array.from({ length: array.active }, (_, n) => naiveWeight(array, n)).reduce((sum, weight) => sum + weight, 0) / array.elements) ** 2;

/** もとの波長の長さを、いまの波長で数え直す倍率 */
const wavesPer = ({ frequency }: NaiveArray): number => 1 + (frequency ?? 0) / 100;

/** 強さ（素子の数の全部がそろって 1）。sine は ±1 の外でもよい */
export function naiveStrength(array: NaiveArray, sine: number): number {
  const { elements, spacing, steer, active } = array;
  // 部品がずらす量は、もとの周波数で決めたまま。道のりの差だけが、周波数で変わる
  const offset = steer.by === 'angle' ? 2 * Math.PI * spacing * Math.sin((steer.angle * Math.PI) / 180) : (steer.phase * Math.PI) / 180;
  const turn = offset - 2 * Math.PI * spacing * wavesPer(array) * sine;
  /** 長さ 1 の矢印を、active 本、angle ずつ回してつないだ和。等比数列の閉じた式 */
  const chain = (angle: number): readonly [x: number, y: number] => {
    const raw = angle / 2;
    const half = raw - Math.PI * Math.round(raw / Math.PI); // そろう向きの近くで、割り算の誤差を広げない
    const bottom = Math.sin(half);
    const length = Math.abs(bottom) < 1e-9 ? active : Math.sin(active * half) / bottom; // 割れないのは、全部がそろう向き
    return [length * Math.cos((active - 1) * half), length * Math.sin((active - 1) * half)];
  };
  // コサインの 2 乗を開くと、強さは a − b cos(nγ)、γ = 2π / (N − 1)。だから、和は、3 つの閉じた式でできる
  const low = (array.edge ?? 100) / 100;
  const lap = (2 * Math.PI) / (elements - 1);
  const [flat, ahead, behind] = [chain(turn), chain(turn + lap), chain(turn - lap)];
  const [x, y] = [0, 1].map((axis) => ((1 + low) / 2) * (flat[axis] as number) - ((1 - low) / 4) * ((ahead[axis] as number) + (behind[axis] as number))) as [number, number];
  return (x * x + y * y) / elements ** 2;
}

export interface NaiveReading {
  /** すべて sin */
  readonly aligned: number[];
  readonly side: { readonly sines: number[]; readonly strength: number } | null;
  readonly grating: 'none' | 'spilling' | 'appears';
  /** すそが内側に入っている端（±1）と、その強さ */
  readonly spill: readonly { readonly edge: number; readonly strength: number }[];
  /** 中心から両側へ進み、初めて半分になる所。±1 までに下がらなければ `null` */
  widthFrom(center: number): readonly [number, number] | null;
}

const COUNT = 2000;

/** 出している素子が 2 個以上のとき */
export function naiveReading(array: NaiveArray): NaiveReading {
  const at = (sine: number): number => naiveStrength(array, sine);
  const whole = { ...array, active: array.elements };
  const [full, peak] = [naiveTop(array), naiveTop(whole)];
  /** 角度で等分する。sin で等分すると、±90° のすぐ内側の山を見落とす */
  const sineAt = (index: number): number => Math.sin((index / COUNT - 0.5) * Math.PI);

  /** 山を挟む範囲を、3 等分ずつ狭める */
  const summit = (low: number, high: number): number => {
    let [a, b] = [low, high];
    for (let count = 0; count < 80; count += 1) {
      const third = (b - a) / 3;
      if (at(a + third) < at(b - third)) a += third;
      else b -= third;
    }
    return (a + b) / 2;
  };

  const values = Array.from({ length: COUNT + 1 }, (_, index) => at(sineAt(index)));
  const summits: number[] = [];
  for (let index = 1; index < COUNT; index += 1) {
    const [before = 0, value = 0, after = 0] = values.slice(index - 1, index + 2);
    if (value >= before && value > after) summits.push(summit(sineAt(index - 1), sineAt(index + 1)));
  }
  const isFull = (sine: number): boolean => at(sine) > full * (1 - 1e-7);
  /** 端が、ちょうど頂上か。端の強さだけでは、わずかに外にある頂上と見分けられないので、頂上の場所を求める */
  const isTop = (edge: number): boolean => isFull(edge) && Math.abs(summit(edge - 1e-3, edge + 1e-3) - edge) < 1e-6;
  const inside = summits.filter((sine) => Math.abs(sine) < 1 - 1e-6);
  const aligned = [...(isTop(-1) ? [-1] : []), ...inside.filter(isFull), ...(isTop(1) ? [1] : [])];

  const sides = inside.filter((sine) => !isFull(sine));
  const top = Math.max(0, ...sides.map(at));

  // ±90° の外へ進み、強さが下がらずに、全部がそろう所まで上がれば、その山のすそが内側に入っている
  const isSpilling = (edge: number): boolean => {
    let previous = naiveStrength(whole, edge);
    if (previous < 1e-12 || isTop(edge)) return false; // ちょうど 0 なら、すそはここで終わっている。ちょうど頂上なら「出る」
    if (naiveStrength(whole, edge * (1 - 1e-6)) > previous) return false; // 端へ向かって下がっているなら、端がちょうど谷。すそは、ここで終わっている
    // 初めは細かく進む。端のすぐ外に、強さが 0 になる所があっても、飛び越えない
    for (let [sine, step] = [edge * (1 + 1e-6), 1e-6]; Math.abs(sine) < 1 + 1 / (array.spacing * wavesPer(array)); step = Math.min(step * 1.5, 1 / COUNT / 4), sine += edge * step) {
      const next = naiveStrength(whole, sine);
      if (next < previous) return false;
      if (next > peak * (1 - 1e-4)) return true;
      previous = next;
    }
    return false;
  };
  /** 目標の角度のビームが動いた先でない、そろう向き。もとのビームが無くなると、1 つだけでも残る */
  const { steer } = array;
  const strangers = steer.by === 'phase' ? [] : aligned.filter((sine) => Math.abs(sine * wavesPer(array) - Math.sin((steer.angle * Math.PI) / 180)) > 1e-6);
  const appears = aligned.length > 1 || strangers.length > 0;
  const spill = appears ? [] : [-1, 1].filter(isSpilling).map((edge) => ({ edge, strength: naiveStrength(whole, edge) }));

  const edgeOf = (center: number, side: number): number | null => {
    const [target, step] = [at(center) / 2, side / COUNT];
    let near = center;
    while (at(near + step) > target) {
      near += step;
      if (Math.abs(near) > 1 + 1e-6) return null;
    }
    let far = near + step;
    for (let count = 0; count < 60; count += 1) {
      const middle = (near + far) / 2;
      if (at(middle) > target) near = middle;
      else far = middle;
    }
    return Math.abs(far) > 1 + 1e-9 ? null : far;
  };

  return {
    aligned,
    side: sides.length === 0 ? null : { sines: sides.filter((sine) => at(sine) > top - 1e-9), strength: top },
    grating: appears ? 'appears' : spill.length > 0 ? 'spilling' : 'none',
    spill,
    widthFrom: (center) => {
      const [low, high] = [edgeOf(center, -1), edgeOf(center, 1)];
      return low === null || high === null ? null : [low, high];
    },
  };
}

const placeOf = ({ elements, spacing }: NaiveArray, n: number): number => (n - (elements - 1) / 2) * spacing;
/** ±90° では、ちょうど ±1 と 0 にする */
const sineAt = (degrees: number): number => (Math.abs(degrees) === 90 ? Math.sign(degrees) : Math.sin((degrees * Math.PI) / 180));
const cosineAt = (degrees: number): number => (Math.abs(degrees) === 90 ? 0 : Math.cos((degrees * Math.PI) / 180));

/** 近くの 1 点に集めるための、素子 n のずれ（回り）。要件 PHY-14 の式そのまま。どの素子にも同じ分も入る */
export function naiveFocusTurn(array: NaiveArray, n: number): number {
  const { elements, spacing, steer, focus } = array;
  if (focus === undefined || steer.by !== 'angle') throw new Error('集めていない');
  const sine = sineAt(steer.angle);
  const reach = Math.hypot(focus * sine - placeOf(array, n), focus * cosineAt(steer.angle));
  return focus - reach + ((elements - 1) * spacing * sine) / 2;
}

/** 素子 n のずれ（ラジアン）。遠くに向けていれば、隣と同じ差。集めていれば、PHY-14 の式 */
const turnOf = (array: NaiveArray, n: number, steer: NaiveSteer = array.steer): number => {
  if (array.focus !== undefined) return 2 * Math.PI * naiveFocusTurn(array, n);
  return n * (steer.by === 'angle' ? 2 * Math.PI * array.spacing * Math.sin((steer.angle * Math.PI) / 180) : (steer.phase * Math.PI) / 180);
};

/** 点 (x, y) に届く波の強さ。弱まり方は入れない（要件 PHY-15）。素子の数の全部がそろって 1。集めていないときは、集めないままの、近くでの強さ */
export function naiveSpotStrength(array: NaiveArray, x: number, y: number): number {
  let [a, b] = [0, 0];
  for (let n = 0; n < array.active; n += 1) {
    const turn = 2 * Math.PI * Math.hypot(x - placeOf(array, n), y) + turnOf(array, n);
    a += naiveWeight(array, n) * Math.cos(turn);
    b += naiveWeight(array, n) * Math.sin(turn);
  }
  return (a * a + b * b) / array.elements ** 2;
}

/** 集めた距離の円の上の、angle の向きでの強さ */
export const naiveArcStrength = (array: NaiveArray, degrees: number): number => naiveSpotStrength(array, (array.focus ?? Number.NaN) * sineAt(degrees), (array.focus ?? Number.NaN) * cosineAt(degrees));

export interface NaiveArc {
  /** 山と谷の向き。±90° の端は入れない。小さい順 */
  readonly peaks: number[];
  readonly valleys: number[];
  /** ビームの両側へ進み、初めて半分になる所。±90° までに下がらなければ `null` */
  readonly ends: readonly [low: number | null, high: number | null];
}

/** 円の上を、step 度ごとの強さだけで見て、山・谷・半分の所を詰める */
export function naiveArc(array: NaiveArray, step = 0.02): NaiveArc {
  const beam = array.steer.by === 'angle' ? array.steer.angle : Number.NaN;
  const count = Math.round(180 / step);
  const angleAt = (index: number): number => (index * 180) / count - 90;
  const at = (degrees: number): number => naiveArcStrength(array, degrees);
  const levels = Array.from({ length: count + 1 }, (_, index) => at(angleAt(index)));
  /** sign が 1 なら山、−1 なら谷を、3 等分ずつ狭める */
  const extreme = (index: number, sign: 1 | -1): number => {
    let [low, high] = [angleAt(index - 1), angleAt(index + 1)];
    for (let turn = 0; turn < 50; turn += 1) {
      const third = (high - low) / 3;
      if (sign * at(low + third) < sign * at(high - third)) low += third;
      else high -= third;
    }
    return (low + high) / 2;
  };
  const [peaks, valleys]: [number[], number[]] = [[], []];
  for (let index = 1; index < count; index += 1) {
    const [before = 0, here = 0, after = 0] = levels.slice(index - 1, index + 2);
    if (here >= before && here > after) peaks.push(extreme(index, 1));
    if (here <= before && here < after) valleys.push(extreme(index, -1));
  }
  const half = naiveTop(array) / 2;
  const endOf = (side: 1 | -1): number | null => {
    for (let index = Math.round((beam + 90) / step); index >= 0 && index <= count; index += side) {
      if ((levels[index] ?? 0) > half) continue;
      let [inside, outside] = [angleAt(index - side), angleAt(index)];
      for (let turn = 0; turn < 50; turn += 1) {
        const middle = (inside + outside) / 2;
        if (at(middle) > half) inside = middle;
        else outside = middle;
      }
      return inside;
    }
    return null;
  };
  return { peaks, valleys, ends: [endOf(-1), endOf(1)] };
}

/** ビームの線の上を、集める点から手前と奥へ細かくたどり、初めて半分になる距離。手前は 0、奥は `null` が「下がらない」 */
export function naiveDepth(array: NaiveArray): { readonly near: number; readonly far: number | null } {
  const { steer, focus } = array;
  if (focus === undefined || steer.by !== 'angle') throw new Error('集めていない');
  const half = naiveTop(array) / 2;
  const isStrong = (distance: number): boolean => naiveSpotStrength(array, distance * sineAt(steer.angle), distance * cosineAt(steer.angle)) > half;
  const between = (inside: number, outside: number): number => {
    let [a, b] = [inside, outside];
    for (let turn = 0; turn < 50; turn += 1) {
      const middle = (a + b) / 2;
      if (isStrong(middle)) a = middle;
      else b = middle;
    }
    return (a + b) / 2;
  };
  const near = Array.from({ length: focus * 200 }, (_, index) => focus - (index + 1) / 200).find((distance) => !isStrong(distance));
  const COUNT_FAR = 4000; // 遠いほど変わり方がゆるいので、逆数で等分する
  const far = Array.from({ length: COUNT_FAR - 1 }, (_, index) => index + 1).find((step) => !isStrong(focus / (1 - step / COUNT_FAR)));
  return {
    near: near === undefined ? 0 : between(near + 1 / 200, near),
    far: far === undefined ? null : between(focus / (1 - (far - 1) / COUNT_FAR), focus / (1 - far / COUNT_FAR)),
  };
}

/** 波の図の 1 点（企画書 3 章の式そのまま）。時刻と経過は周期の数。前の向きは、新しい波が届いていない素子にだけ使う。集めていれば、ずれだけを PHY-14 の式に替える */
export function naiveField(array: NaiveArray, x: number, y: number, periods: number, before?: { readonly steer: NaiveSteer; readonly elapsed: number }): { readonly value: number; readonly aligned: number } {
  let [value, aligned] = [0, 0];
  for (let n = 0; n < array.active; n += 1) {
    const distance = Math.hypot(x - (n - (array.elements - 1) / 2) * array.spacing, y);
    const steer = before !== undefined && distance >= before.elapsed ? before.steer : array.steer;
    const size = naiveWeight(array, n) / Math.sqrt(distance + 0.05);
    value += size * Math.cos(2 * Math.PI * wavesPer(array) * distance - 2 * Math.PI * periods + turnOf(array, n, steer));
    aligned += size;
  }
  return { value, aligned };
}
