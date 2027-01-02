// 波の図に重ねる線と、素子のダイヤル（docs/architecture.md 4.6）。長さは波長、角度は度。React と DOM は使わない。
import { type Setting, shiftsOf, spotAt, type State, TICKS_PER_PERIOD, VIEW } from '../../engine';

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** 素子の位置。中心が 0 */
export const placesOf = ({ elements, spacing }: Setting): readonly number[] => Array.from({ length: elements }, (_, n) => (n - (elements - 1) / 2) * spacing);

/** 弧。素子を中心にした半径 radius の円の、上の側の一部。左から右へ */
export interface Arc {
  readonly radius: number;
  readonly from: Point;
  readonly to: Point;
}

/**
 * 切り替えの点線。新しい波が、どれか 1 つの素子から、もう着いた所の端（UI-07）。この外は、まだ前の波だけ。
 * 素子ごとの同じ大きさの円を合わせた形の、外側の線。どの横の位置でも、いちばん近い素子の円がいちばん外にある
 */
export function frontOf({ setting, switching }: State): readonly Arc[] {
  if (switching === null || switching.elapsed === 0) return [];
  const radius = switching.elapsed / TICKS_PER_PERIOD;
  const reach = Math.min(radius, setting.spacing / 2);
  const places = placesOf(setting);
  return places.map((place, n) => {
    const at = (offset: number): Point => ({ x: place + offset, y: Math.sqrt(Math.max(0, radius ** 2 - offset ** 2)) });
    return { radius, from: at(n === 0 ? -radius : -reach), to: at(n === places.length - 1 ? radius : reach) };
  });
}

/** 素子のダイヤル。turn は、真上から右回りの向きで、真上が山。出していなければ `null` */
export function dialsOf({ setting, active, tick }: State): readonly (number | null)[] {
  const shifts = shiftsOf(setting);
  return Array.from({ length: setting.elements }, (_, n) => (n < active ? (tick / TICKS_PER_PERIOD) * 360 - shifts[n]! : null));
}

/** 出している素子の中心から、angle の向きへ引いた線。図の端まで。集めている間は、円の真ん中に合わせて、アレイの真ん中から引く（9.5） */
export function lookLineOf({ setting, active }: Pick<State, 'setting' | 'active'>, angle: number): readonly [from: Point, to: Point] {
  const root = setting.focus === undefined ? ((active - setting.elements) / 2) * setting.spacing : 0;
  const [across, along] = [Math.sin((angle * Math.PI) / 180), Math.cos((angle * Math.PI) / 180)];
  const length = Math.min((VIEW.width / 2 - Math.sign(across) * root) / Math.abs(across), VIEW.depth / along); // 0 で割ると無限大になり、もう一方が選ばれる
  return [{ x: root, y: 0 }, { x: root + length * across, y: length * along }];
}

/** 集めた距離の円と、集める点（UI-24）。点が図の外なら、`spot` は `null` で、`exit` が、ビームの線の図から出る所 */
export interface FocusMark {
  readonly radius: number;
  readonly spot: Point | null;
  readonly exit: Point;
}

/** 集めていなければ `null` */
export function focusMarkOf(state: Pick<State, 'setting' | 'active'>): FocusMark | null {
  const { focus, steer } = state.setting;
  if (focus === undefined || steer.by === 'phase') return null;
  const spot = spotAt(focus, steer.angle);
  const isInside = Math.abs(spot.x) <= VIEW.width / 2 && spot.y <= VIEW.depth;
  return { radius: focus, spot: isInside ? spot : null, exit: lookLineOf(state, steer.angle)[1] };
}

/** 図の中を押した所の、origin から見た向き（度）。1° ごとに丸める。origin より下を押したら、真横とみなす。画面の座標なので、y は下が正 */
export const angleFrom = (origin: Point, { x, y }: Point): number => Math.round((Math.atan2(x - origin.x, Math.max(0, origin.y - y)) * 180) / Math.PI) + 0; // -0 を 0 にそろえる

/** 図の欄の中での、絵とダイヤルの置き場所（ピクセル） */
export interface Frame {
  /** 1 波長の長さ */
  readonly scale: number;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  /** ダイヤルの半径と、隣との間、中心の高さ */
  readonly dial: number;
  readonly gap: number;
  readonly dialTop: number;
}

/** ダイヤルのために、絵の下に取る高さと、ダイヤルの最大の半径と間（ふつうの文字の大きさでのピクセル） */
const STRIP = 44;
const DIAL = 10;
const GAP = 26;
/** 絵とダイヤルの間 */
const LEAD = 12;

/** 絵の縦横の比を変えずに、欄にいちばん大きく収める。text は、ふつうの文字の大きさを 1 とした倍率。小さい図では、ダイヤルの場所を取らない */
export function frameOf(width: number, height: number, text: number, elements: number, isSmall = false): Frame {
  const strip = isSmall ? 0 : STRIP * text;
  const scale = Math.max(0, Math.min(width / VIEW.width, (height - strip) / VIEW.depth));
  const size = { width: VIEW.width * scale, height: VIEW.depth * scale };
  const [left, top] = [(width - size.width) / 2, Math.max(0, (height - strip - size.height) / 2)];
  const gap = Math.min(GAP * text, size.width / elements);
  const dial = Math.min(DIAL * text, gap * 0.42);
  return { scale, left, top, ...size, dial, gap, dialTop: top + size.height + LEAD * text + dial + 5 };
}
