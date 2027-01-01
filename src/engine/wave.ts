// 波の図の 1 点の波（設計書 3.3・3.6）。長さは、もとの周波数の波長との比（DEF-03）。素子は y = 0 に並び、中心が原点、番号の増える側が +x。
import { sinDegrees } from './angle';
import { frozen } from './frozen';
import { phaseOf, ratioOf, type Setting, type State, strengthsOf } from './setting';
import { TICKS_PER_PERIOD, ticksOver, VIEW } from './units';

/** 素子の真上で、振れ幅を有限にする値（波長）。図の見た目のための仮の値（設計書 AD-14） */
const SOFTENING = 0.05;

/** `fieldAt` が受け付ける、原点からの横と奥行き（波長）。これより遠いと、波の山の位置を数で表しきれなくなっていく（設計書 3.9） */
const FARTHEST = 1e6;

/** 素子 n の位置。出している素子が少なくても、動かさない（DEF-04） */
export const positionOf = (n: number, { elements, spacing }: Setting): number => (n - (elements - 1) / 2) * spacing;

export const distanceTo = (dx: number, y: number): number => Math.sqrt(dx * dx + y * y);

/** 距離の平方根に反比例して弱まる（PHY-01）。周波数によらない（PHY-10） */
export const amplitudeAt = (distance: number): number => 1 / Math.sqrt(distance + SOFTENING);

/** 切り替えてから elapsed の間に、波が distance より先まで進んだか。ちょうどの所は、まだとみなす（設計書 AD-07） */
export const hasArrived = (distance: number, elapsed: number): boolean => ticksOver(distance) < elapsed;

/** 時刻によらない形にした波の和。時刻 t の値は `cos × cos ωt + sin × sin ωt` */
interface WaveSum {
  readonly cos: number;
  readonly sin: number;
  /** 波の山がすべてそろったときの振れ幅。端を弱めた分だけ、小さくなる */
  readonly aligned: number;
}

function sumAt(setting: Setting, active: number, x: number, y: number, phaseAt: (distance: number) => number): WaveSum {
  const ratio = ratioOf(setting);
  const strengths = strengthsOf(setting);
  let [cos, sin, aligned] = [0, 0, 0];
  for (let n = 0; n < active; n += 1) {
    const distance = distanceTo(x - positionOf(n, setting), y);
    const amplitude = (strengths[n] as number) * amplitudeAt(distance);
    const angle = 2 * Math.PI * ratio * distance + (n * phaseAt(distance) * Math.PI) / 180;
    cos += amplitude * Math.cos(angle);
    sin += amplitude * Math.sin(angle);
    aligned += amplitude;
  }
  return { cos, sin, aligned };
}

/** 時刻の値を求めるための重み（設計書 3.7） */
export function waveWeights(tick: number): { readonly cos: number; readonly sin: number } {
  const angle = (2 * Math.PI * tick) / TICKS_PER_PERIOD;
  return { cos: Math.cos(angle), sin: Math.sin(angle) };
}

export interface FieldPoint {
  /** その時刻の振れ */
  readonly value: number;
  /** 時間で平均した強さ。切り替えの途中では、いま届いている波が、そのまま続いたときの平均（PHY-08） */
  readonly mean: number;
}

/** 点 (x, y) の波（PHY-01・08） */
export function fieldAt({ setting, active, tick, switching }: State, x: number, y: number): FieldPoint {
  if (!(Math.abs(x) <= FARTHEST && Math.abs(y) <= FARTHEST)) throw new RangeError(`点は、横も奥行きも ${FARTHEST} 波長まで: (${x}, ${y})`); // NaN もここに入る
  const now = phaseOf(setting.spacing, setting.steer);
  const before = switching === null ? now : phaseOf(setting.spacing, switching.from);
  const { cos, sin } = sumAt(setting, active, x, y, (distance) => (switching === null || hasArrived(distance, switching.elapsed) ? now : before));
  const weights = waveWeights(tick);
  return frozen({ value: cos * weights.cos + sin * weights.sin, mean: (cos * cos + sin * sin) / 2 });
}

/**
 * 波の図の範囲の中で、angle の向きのビームにまとまるか（PHY-05、設計書 3.6）。
 * 出している素子の中心から、その向きへ引いた線が、図の端に出る所で判断する。
 * そこでの強さが、波がすべてそろったときの半分以上なら、まとまるとする。
 */
export function gathersInView(setting: Setting, active: number, angle: number): boolean {
  const phase = phaseOf(setting.spacing, setting.steer);
  const root = positionOf((active - 1) / 2, setting); // 一部だけ出すと、ビームの根元は原点からずれる
  const [across, along] = [sinDegrees(angle), sinDegrees(90 - Math.abs(angle))];
  const toSide = VIEW.width / 2 - Math.sign(across) * root;
  const length = Math.min(toSide / Math.abs(across), VIEW.depth / along); // 0 で割ると無限大になり、もう一方が選ばれる
  const { cos, sin, aligned } = sumAt(setting, active, root + length * across, length * along, () => phase);
  return cos * cos + sin * sin >= (aligned * aligned) / 2;
}
