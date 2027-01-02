// 状態の形と、その検査（設計書 3.2）。長さは、もとの周波数の波長との比（DEF-03）、角度と位相差は度、時刻は目盛り。
import { sinDegrees, wrapDegrees } from './angle';
import { frozen } from './frozen';
import { TICKS_PER_PERIOD, ticksOver, VIEW } from './units';

/** ビームの向け方。操作しているほうの値だけを持ち、もう一方は計算で出す（DEF-02） */
export type Steer =
  | { readonly by: 'angle'; /** 目標の角度。もとの周波数での向きで、素子の番号が増える側が正 */ readonly angle: number }
  | { readonly by: 'phase'; /** 隣の素子との位相差 */ readonly phase: number };

export interface Setting {
  /** 素子の数 */
  readonly elements: number;
  /** 素子の間隔 */
  readonly spacing: number;
  readonly steer: Steer;
  /** 周波数の、もとからの増減（%）。もとの周波数なら、0 と書かずに、項目ごと書かない（DEF-05、設計書 AD-29） */
  readonly frequency?: number;
  /** 端の強さ（%）。両端の素子の振れ幅。どの素子も 100% なら、100 と書かずに、項目ごと書かない（DEF-06、設計書 AD-35） */
  readonly edge?: number;
  /** 集める距離（波長）。アレイの真ん中から、波の山をそろえたい点まで。「遠く」なら、項目ごと書かない（DEF-07、設計書 AD-44） */
  readonly focus?: number;
}

/** もとの周波数の何倍か */
export const ratioOf = ({ frequency = 0 }: Pick<Setting, 'frequency'>): number => (100 + frequency) / 100;

/** 周波数だけを、もとに戻した設定。もとの周波数なら、渡された設定をそのまま返す */
export function atOriginal(setting: Setting): Setting {
  const { frequency, ...original } = setting;
  return frequency === undefined ? setting : frozen(original);
}

/** 端の強さだけを、100% に戻した設定。100% なら、渡された設定をそのまま返す */
export function atEven(setting: Setting): Setting {
  const { edge, ...even } = setting;
  return edge === undefined ? setting : frozen(even);
}

/** 集める距離だけを、「遠く」に戻した設定。「遠く」なら、渡された設定をそのまま返す */
export function atFar(setting: Setting): Setting {
  const { focus, ...far } = setting;
  return focus === undefined ? setting : frozen(far);
}

/** 素子ごとの強さの控え。番号は、素子の数と端の強さから作る */
const STRENGTHS = new Map<number, readonly number[]>();

/** 素子ごとの強さ（振れ幅。0〜1）。番号の順に、素子の数だけ。両端から真ん中へ、なだらかに強くなる（PHY-12）。出している数にはよらない */
export function strengthsOf({ elements, edge = 100 }: Pick<Setting, 'elements' | 'edge'>): readonly number[] {
  const key = elements * 1000 + edge;
  const kept = STRENGTHS.get(key);
  if (kept !== undefined) return kept;
  const low = edge / 100;
  const strengths = frozen(
    Array.from({ length: elements }, (_, n) => {
      const outward = Math.abs(2 * n - (elements - 1)) / (elements - 1); // 真ん中が 0、両端が 1。左右で、ビットまで同じになる
      return low + (1 - low) * Math.cos((Math.PI / 2) * outward) ** 2;
    }),
  );
  STRENGTHS.set(key, strengths);
  return strengths;
}

/** 番号 0 から active 個の波が、すべてそろったときの強さ。どの素子も 100% で、全部を出していれば 1（PHY-13） */
export const topOf = ({ setting, active }: { readonly setting: Setting; readonly active: number }): number =>
  (strengthsOf(setting).slice(0, active).reduce((sum, strength) => sum + strength, 0) / setting.elements) ** 2;

/** 切り替えの途中（PHY-08）。後の向きは、`Setting` のほうにある */
export interface Switching {
  /** 前の向き */
  readonly from: Steer;
  /** 切り替えてからの経過 */
  readonly elapsed: number;
}

/** 見えるものは、すべてここから決まる（ENG-02） */
export interface State {
  readonly setting: Setting;
  /** 出している素子の数。番号 0 から数える（DEF-04） */
  readonly active: number;
  /** 時刻。1 周期で一巡する */
  readonly tick: number;
  readonly switching: Switching | null;
}

/** 両端を含む範囲と、刻み */
export interface Range {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

/** 操作できる値の範囲（DEF-01） */
export const RANGES = frozen({
  elements: { min: 2, max: 12, step: 1 },
  spacing: { min: 0.25, max: 1.5, step: 0.01 },
  angle: { min: -60, max: 60, step: 1 },
  phase: { min: -180, max: 180, step: 1 },
  frequency: { min: -20, max: 20, step: 1 },
  edge: { min: 20, max: 100, step: 1 },
  focus: { min: 4, max: 20, step: 1 },
} satisfies Record<string, Range>);

/** 標準の状態（DEF-01） */
export const STANDARD: State = frozen({
  setting: { elements: 8, spacing: 0.5, steer: { by: 'angle', angle: 0 } },
  active: 8,
  tick: 0,
  switching: null,
});

/** 隣の素子との位相差（PHY-02）。周波数を変えても、変わらない（PHY-10）。目標の角度が正なら、±180° に折り返す前の値は正 */
export const phaseOf = (spacing: number, steer: Steer): number =>
  steer.by === 'angle' ? wrapDegrees(360 * spacing * sinDegrees(steer.angle)) : steer.phase;

/** 2 つの向きの位相差が同じか。−180° と 180° も同じ */
export const isSamePhase = (spacing: number, a: Steer, b: Steer): boolean => Math.abs(wrapDegrees(phaseOf(spacing, a) - phaseOf(spacing, b))) < 1e-9;

/** 切り替えが終わる経過。図の隅まで、いちばん遠い素子の波が届く（設計書 3.5） */
export function endOfSwitch({ elements, spacing }: Pick<Setting, 'elements' | 'spacing'>): number {
  const farthest = Math.hypot(VIEW.width / 2 + ((elements - 1) * spacing) / 2, VIEW.depth);
  return ticksOver(farthest) + 1;
}

/** 知らせの種類。1 つの場所では、この並びで、初めに当てはまったものだけを知らせる */
export type DiagnosticKind = 'unknown' | 'missing' | 'type' | 'range' | 'step' | 'conflict';

export interface Diagnostic {
  /** 項目の場所（`setting.spacing`）。全体のことなら空 */
  readonly where: string;
  readonly kind: DiagnosticKind;
}

export type StateResult = { readonly ok: true; readonly state: State } | { readonly ok: false; readonly diagnostics: readonly Diagnostic[] };

type Fields = Readonly<Record<string, unknown>>;
/** 数を 1 つ調べ、初めに当てはまった誤りを返す。正しければ `null` */
type Check = (value: number) => DiagnosticKind | null;

/** 刻みは 1 か 0.01。0.29 のような数も、書いたとおりの数だけを通す */
const within =
  ({ min, max, step }: Range): Check =>
  (value) => {
    if (!(value >= min && value <= max)) return 'range'; // NaN もここに入る
    const perUnit = Math.round(1 / step);
    return Math.round(value * perUnit) / perUnit === value ? null : 'step';
  };

const CHECKS = {
  elements: within(RANGES.elements),
  spacing: within(RANGES.spacing),
  angle: within(RANGES.angle),
  phase: within(RANGES.phase),
  frequency: within(RANGES.frequency),
  edge: within(RANGES.edge),
  focus: within(RANGES.focus),
  // 素子の数との比べは、`conflict` で調べる
  active: within({ min: 1, max: RANGES.elements.max, step: 1 }),
  tick: within({ min: 0, max: TICKS_PER_PERIOD - 1, step: 1 }),
  // 上の端は設定で変わるので、`conflict` で調べる
  elapsed: within({ min: 0, max: Number.MAX_SAFE_INTEGER, step: 1 }),
} satisfies Record<string, Check>;

/** 知らせの並び。型に書いた項目の順 */
const ORDER = [
  'setting',
  'setting.elements',
  'setting.spacing',
  'setting.steer',
  'setting.steer.by',
  'setting.steer.angle',
  'setting.steer.phase',
  'setting.frequency',
  'setting.edge',
  'setting.focus',
  'active',
  'tick',
  'switching',
  'switching.from',
  'switching.from.by',
  'switching.from.angle',
  'switching.from.phase',
  'switching.elapsed',
];

const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);

/** `setting.spacing` という名前の項目と、`setting` の中の `spacing` を区別する */
const pathOf = (parent: string, key: string): string => {
  if (!/^\w+$/.test(key)) return `${parent}[${JSON.stringify(key)}]`;
  return parent === '' ? key : `${parent}.${key}`;
};

/** 誤りを集めながら読む。誤りのあった項目は `undefined` を返す */
class Reader {
  readonly faults: Diagnostic[] = [];
  readonly unknown: Diagnostic[] = [];

  private fail(where: string, kind: DiagnosticKind): undefined {
    this.faults.push({ where, kind });
  }

  /** 項目を 1 つ取り出す。受け継いだ項目は、読まずに、無いものとして扱う */
  private take(fields: Fields, parent: string, key: string): { readonly where: string; readonly value: unknown } | undefined {
    const where = pathOf(parent, key);
    return Object.hasOwn(fields, key) ? { where, value: fields[key] } : this.fail(where, 'missing');
  }

  known(fields: Fields, parent: string, keys: readonly string[]): void {
    for (const key of Object.keys(fields)) if (!keys.includes(key)) this.unknown.push({ where: pathOf(parent, key), kind: 'unknown' });
  }

  number(fields: Fields, parent: string, key: keyof typeof CHECKS): number | undefined {
    const taken = this.take(fields, parent, key);
    if (taken === undefined) return undefined;
    const { where, value } = taken;
    if (typeof value !== 'number') return this.fail(where, 'type');
    const kind = CHECKS[key](value);
    return kind === null ? value + 0 : this.fail(where, kind); // -0 を 0 にそろえる
  }

  /** `null` も書ける項目。値は 1 度だけ読む */
  objectOrNull(fields: Fields, parent: string, key: string): Fields | null | undefined {
    const taken = this.take(fields, parent, key);
    if (taken === undefined) return undefined;
    return taken.value === null || isFields(taken.value) ? taken.value : this.fail(taken.where, 'type');
  }

  object(fields: Fields, parent: string, key: string): Fields | undefined {
    const value = this.objectOrNull(fields, parent, key);
    return value === null ? this.fail(pathOf(parent, key), 'type') : value;
  }

  steer(fields: Fields, parent: string, key: string): Steer | undefined {
    const inner = this.object(fields, parent, key);
    if (inner === undefined) return undefined;
    const where = pathOf(parent, key);
    const by = this.take(inner, where, 'by');
    if (by === undefined) return undefined;
    if (by.value !== 'angle' && by.value !== 'phase') return this.fail(by.where, 'type');
    this.known(inner, where, ['by', by.value]);
    const amount = this.number(inner, where, by.value);
    if (amount === undefined) return undefined;
    return by.value === 'angle' ? { by: 'angle', angle: amount } : { by: 'phase', phase: amount };
  }

  conflict(where: string): void {
    this.fail(where, 'conflict');
  }
}

/** 信用しない値を検査する（DEF-01）。誤りは、まとめて返す。返す状態は写しで、渡した値を後で書き換えても変わらない */
export function parseState(value: unknown): StateResult {
  if (!isFields(value)) return frozen({ ok: false, diagnostics: [{ where: '', kind: 'type' }] });

  const read = new Reader();
  read.known(value, '', ['setting', 'active', 'tick', 'switching']);

  const outer = read.object(value, '', 'setting');
  if (outer !== undefined) read.known(outer, 'setting', ['elements', 'spacing', 'steer', 'frequency', 'edge', 'focus']);
  const elements = outer && read.number(outer, 'setting', 'elements');
  const spacing = outer && read.number(outer, 'setting', 'spacing');
  const steer = outer && read.steer(outer, 'setting', 'steer');
  const frequency = outer && Object.hasOwn(outer, 'frequency') ? read.number(outer, 'setting', 'frequency') : 0;
  const edge = outer && Object.hasOwn(outer, 'edge') ? read.number(outer, 'setting', 'edge') : 100;
  const isFocused = outer !== undefined && Object.hasOwn(outer, 'focus'); // 「遠く」を表す数は無いので、書いてあれば、数でなければならない
  const focus = isFocused ? read.number(outer, 'setting', 'focus') : undefined;

  const active = read.number(value, '', 'active');
  const tick = read.number(value, '', 'tick');

  const switching = read.objectOrNull(value, '', 'switching');
  const inner = switching ?? undefined;
  if (inner !== undefined) read.known(inner, 'switching', ['from', 'elapsed']);
  const from = inner && read.steer(inner, 'switching', 'from');
  const elapsed = inner && read.number(inner, 'switching', 'elapsed');

  // ほかの値との組み合わせ。関係する値に、ほかの誤りが無いときだけ調べる
  if (active !== undefined && elements !== undefined && (active > elements || (inner !== undefined && active < elements))) read.conflict('active');
  if (focus !== undefined && (steer?.by === 'phase' || (frequency !== undefined && frequency !== 0))) read.conflict('setting.focus'); // 集められるのは、目標の角度で操作し、もとの周波数のときだけ
  if (inner !== undefined && ((frequency !== undefined && frequency !== 0) || focus !== undefined)) read.conflict('switching');
  if (from !== undefined && steer !== undefined && spacing !== undefined && isSamePhase(spacing, from, steer)) read.conflict('switching.from');
  if (elapsed !== undefined && elements !== undefined && spacing !== undefined && elapsed >= endOfSwitch({ elements, spacing })) read.conflict('switching.elapsed');

  if (read.faults.length + read.unknown.length > 0) {
    const inOrder = read.faults.sort((a, b) => ORDER.indexOf(a.where) - ORDER.indexOf(b.where));
    return frozen({ ok: false, diagnostics: inOrder.concat(read.unknown) });
  }
  // 誤りが無ければ、すべての項目がそろっている
  return frozen({ ok: true, state: { setting: { elements, spacing, steer, ...(frequency === 0 ? {} : { frequency }), ...(edge === 100 ? {} : { edge }), ...(isFocused ? { focus } : {}) }, active, tick, switching: inner === undefined ? null : { from, elapsed } } as State });
}
