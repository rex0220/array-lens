// 近くの 1 点に集めたときの値と、集めないときとの違い（UI-23・25、設計書 9.6・9.7）。欄・解説・見どころで、同じものを使う。文字は含まない。
import { arrowsAt, atFar, decibelsOf, depthOf, type Emission, leadsOf, patternOf, readingOf, sidesOf, topOf } from '../engine';
import { gapsOf } from './sum';

export interface Gather {
  /** 集める距離（波長） */
  readonly distance: number;
  /** 集める点の強さ（dB）。集めないときと、いま。`before` は、いまの波の、ずっと遠くでの強さでもある（PHY-15） */
  readonly before: number;
  readonly now: number;
  /** 横の幅（波長）。決まらなければ `null` */
  readonly across: number | null;
  /** 出しているのが 1 個なら `null` */
  readonly depth: Reach | null;
  /** 出している素子のうち、いちばん多く先に出す分（度） */
  readonly most: number;
  /** 間隔が広いために、別の向きにも出る強い波のうち、いちばん強いもの。無ければ `null` */
  readonly others: { readonly angles: readonly number[]; readonly decibels: number } | null;
}

/** 奥行き（波長）。アレイの真ん中から測る */
export interface Reach {
  readonly near: number;
  /** どこまで行っても下がらなければ `null`。`isBeyond` なら、細かい数には意味が無いので、境目の 100 にそろえてある（P102） */
  readonly far: number | null;
  readonly isBeyond: boolean;
}

/** これより遠い奥の端は、「100 波長以上」とだけ書く */
const FARTHEST = 100;
/** 頂上の −10 dB。これより強ければ、別の向きの「強い波」とする */
const STRONG = 0.1;
/** 隣とのずれが、360° の倍数にこれより近ければ、山がまた近くそろっている（度）。1 周期の 1/6（P110） */
const CLOSE = 60;
const NEAR = 1e-9;

/** 境目は、丸める前の値で決める */
function reachOf({ setting, active }: Emission): Reach | null {
  const depth = depthOf(setting, active);
  if (depth === null) return null;
  const { near, far } = depth;
  const isBeyond = far !== null && far >= FARTHEST;
  return { near, far: isBeyond ? FARTHEST : far, isBeyond };
}

/** その向きで、いちばんよく合う隣どうしが、何周期かずれて合っているか。0 周期なら、間隔のせいでなく、ビームのすぐ隣の山（AD-49） */
function isFromSpacing(emission: Emission, angle: number): boolean {
  const places = gapsOf(arrowsAt(emission, angle)).map((gap) => {
    const laps = Math.round(gap / 360);
    return { laps, rest: Math.abs(gap - 360 * laps) };
  });
  const least = Math.min(...places.map(({ rest }) => rest));
  return least <= CLOSE && places.every(({ laps, rest }) => laps !== 0 || rest > least + NEAR);
}

/**
 * 別の向きの強い波。±90° の端は、山には数えないが、ここでは見る（P104）。
 * いちばん強い山が、ふつうのサイドローブのこともあるので、すべての山を見る
 */
function othersOf(emission: Emission): Gather['others'] {
  const strengths = patternOf(emission);
  const places = [...(sidesOf(emission.setting, emission.active) ?? []), { angle: -90, strength: strengths[0]! }, { angle: 90, strength: strengths.at(-1)! }];
  const strong = places.filter(({ angle, strength }) => strength > STRONG * topOf(emission) && isFromSpacing(emission, angle));
  if (strong.length === 0) return null;
  const strength = Math.max(...strong.map((each) => each.strength));
  const angles = strong.filter((each) => each.strength > strength - NEAR).map(({ angle }) => angle);
  return { angles: angles.sort((a, b) => a - b), decibels: decibelsOf(strength) };
}

/** 集めていなければ `null` */
export function gatherOf(emission: Emission): Gather | null {
  const { setting, active } = emission;
  const { focus, steer } = setting;
  if (focus === undefined || steer.by === 'phase') return null;
  const { width } = readingOf(emission);
  return {
    distance: focus,
    before: decibelsOf(arrowsAt({ setting: atFar(setting), active, distance: focus }, steer.angle).strength),
    now: decibelsOf(topOf(emission)),
    across: width === null ? null : (focus * width * Math.PI) / 180,
    depth: reachOf(emission),
    most: Math.max(...leadsOf(setting).slice(0, active)),
    others: active === 1 ? null : othersOf(emission),
  };
}
