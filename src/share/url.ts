// 共有 URL の `#` の後ろ（SHR-01〜04、docs/architecture.md 4.13・6.9）。
//
// 同じ状態と見え方からは、いつも同じ文字ができる。読むときは、他人が作ったものとして検査し、例外は出さない。
import { parseState, type State, type StepUnit } from '../engine';
import { type Look, LOOK_RANGE } from '../explain';
import { type ExperimentId, EXPERIMENTS } from '../samples';
import { FIGURES, FIRST_VIEW, SHOWS, TABS, type View } from './view';

/** URL で開くもの */
export interface Shared {
  /** 実験の欄に出す名前。`Reset` で戻る所も決める */
  readonly experiment: ExperimentId;
  readonly state: State;
  readonly view: View;
  readonly unit: StepUnit;
}

/** 開けないわけ。書き方が違う、知らない版、知らない実験、値が範囲の外、値の組み合わせが正しくない */
export type ShareProblem = 'unreadable' | 'newer' | 'unknown-experiment' | 'out-of-range' | 'conflict';
export type ShareResult = { readonly ok: true; readonly shared: Shared } | { readonly ok: false; readonly problem: ShareProblem };

/** 書き方の版 */
const VERSIONS = ['1', '2', '3', '4'] as const;
type Version = (typeof VERSIONS)[number];
/** 版 2 から後で足した、鍵と、値の欄と、実験（SHR-04〜06）。それより前の版では、どれも知らないもの */
const ADDED: readonly (readonly [since: Version, names: readonly string[]])[] = [
  ['2', ['f', 'freq', 'squint-1']],
  ['3', ['h', 'edge', 'taper-1']],
  ['4', ['r', 'focus', 'focus-1']],
];
/** その名前が足された版 */
const sinceOf = (name: string): Version => ADDED.find(([, names]) => names.includes(name))?.[0] ?? '1';
/** これより長い文字は読まない */
const MAX_LENGTH = 2000;
/** 書く順 */
const KEYS = ['v', 'e', 'n', 'd', 'f', 'h', 'r', 'a', 'p', 'on', 't', 'fa', 'fp', 'k', 'look', 'fig', 'show', 'tab', 'unit'] as const;
type Key = (typeof KEYS)[number];
/** いつも書く鍵。ほかに、`a` と `p` のどちらか 1 つがいる */
const NEEDED: readonly Key[] = ['v', 'e', 'n', 'd', 'on', 't'];

/** 書いてないときの 1 区間 */
const usualUnit = (isSwitching: boolean): StepUnit => (isSwitching ? 'period' : 'sixteenth');

/** 書く版。使うもののうち、いちばん後に足されたものの版（SHR-04〜06）。used は、後から足した鍵の値で、書かないものは `undefined` */
const versionFor = (experiment: ExperimentId, tab: View['tab'], used: Readonly<Record<'f' | 'h' | 'r', number | null | undefined>>): Version =>
  [experiment, tab, ...Object.entries(used).flatMap(([key, value]) => (value === undefined ? [] : [key]))].map(sinceOf).sort().at(-1)!;

/** `#` の後ろに書く文字を作る */
export function encodeShare({ experiment, state: { setting, active, tick, switching }, view: { look, figure, show, tab }, unit }: Shared): string {
  const { steer } = setting;
  const from = switching?.from;
  /** 省くものは `null` */
  const values: Readonly<Record<Key, string | number | null>> = {
    v: versionFor(experiment, tab, { f: setting.frequency, h: setting.edge, r: setting.focus }),
    e: experiment,
    n: setting.elements,
    d: setting.spacing,
    f: setting.frequency ?? null,
    h: setting.edge ?? null,
    r: setting.focus ?? null,
    a: steer.by === 'angle' ? steer.angle : null,
    p: steer.by === 'phase' ? steer.phase : null,
    on: active,
    t: tick,
    fa: from?.by === 'angle' ? from.angle : null,
    fp: from?.by === 'phase' ? from.phase : null,
    k: switching?.elapsed ?? null,
    look: look === FIRST_VIEW.look ? null : look,
    fig: figure === FIRST_VIEW.figure ? null : figure,
    show: show === FIRST_VIEW.show ? null : show,
    tab: tab === FIRST_VIEW.tab ? null : tab,
    unit: unit === usualUnit(switching !== null) ? null : unit,
  };
  return KEYS.filter((key) => values[key] !== null).map((key) => `${key}=${values[key]}`).join('&');
}

/** 使ってよい文字だけの、`鍵=値` の並び */
const SHAPE = /^[a-z]+=[a-z\d.-]+(?:&[a-z]+=[a-z\d.-]+)*$/;
// 数の書き方は 1 通り。`String()` で書いたものと、同じ文字だけを読む
const WHOLE = /^(?:0|-?[1-9]\d*)$/;
const HUNDREDTHS = /^\d+(?:\.\d{1,2})?$/;
function readNumber(written: string, form: RegExp): number | null {
  const value = Number(written);
  return form.test(written) && String(value) === written ? value : null;
}
/** 選ぶもの。書いてなければ usual。省くはずの usual と、知らないものは `null` */
const readChoice = <T extends string>(written: string | undefined, choices: readonly T[], usual: T): T | null => (written === undefined ? usual : (choices.find((each) => each !== usual && each === written) ?? null));
function readLook(written: string | undefined): Look | null {
  return written !== undefined && WHOLE.test(written) ? readNumber(written, WHOLE) : readChoice(written, ['zero', 'side', 'beam'], 'beam');
}

/** `#` の後ろを読む（SHR-02）。調べる順は、設計書 4.13 の表のとおり。版 1 の読み方は、v1.1.0 までと同じ（6.9） */
export function decodeShare(text: string): ShareResult {
  const no = (problem: ShareProblem): ShareResult => ({ ok: false, problem });

  if (text.length > MAX_LENGTH || !SHAPE.test(text)) return no('unreadable');
  const items = text.split('&').map((item) => item.split('=') as [key: string, written: string]);
  const values = new Map(items);
  if (values.size < items.length) return no('unreadable');
  // 版が違えば、ほかの鍵の意味も分からないので、先に見る
  const version = values.get('v') ?? '';
  if (!(VERSIONS as readonly string[]).includes(version)) return no(/^[1-9]\d*$/.test(version) ? 'newer' : 'unreadable');
  /** その版にあるもの */
  const known = <T extends string>(all: readonly T[]): readonly T[] => all.filter((each) => sinceOf(each) <= version);

  const read = (key: Key): string | undefined => values.get(key);
  const count = (...keys: readonly Key[]): number => keys.filter((key) => values.has(key)).length;
  if (items.some(([key]) => !(known(KEYS) as readonly string[]).includes(key)) || count(...NEEDED) < NEEDED.length || count('a', 'p') !== 1 || count('fa', 'fp') !== count('k')) return no('unreadable');
  const experiment = known(EXPERIMENTS.map(({ id }) => id)).find((id) => id === read('e'));
  if (experiment === undefined) return no('unknown-experiment');

  const isSwitching = values.has('k');
  /** 書いてある数。読めなければ `null` */
  const [elements, angle, phase, active, tick, fromAngle, fromPhase, elapsed, frequency, edge, focus] = (['n', 'a', 'p', 'on', 't', 'fa', 'fp', 'k', 'f', 'h', 'r'] as const).map((key) => (values.has(key) ? readNumber(read(key)!, WHOLE) : undefined));
  const spacing = readNumber(read('d')!, HUNDREDTHS);
  const look = readLook(read('look'));
  const figure = readChoice(read('fig'), FIGURES, FIRST_VIEW.figure);
  const show = readChoice(read('show'), SHOWS, FIRST_VIEW.show);
  const tab = readChoice(read('tab'), known(TABS), FIRST_VIEW.tab);
  const unit = readChoice<StepUnit>(read('unit'), isSwitching ? ['element', 'sixteenth'] : ['element'], usualUnit(isSwitching));
  if ([elements, angle, phase, active, tick, fromAngle, fromPhase, elapsed, frequency, edge, focus, spacing].includes(null) || look === null || figure === null || show === null || tab === null || unit === null) return no('unreadable');
  // 書き方は 1 通り。0% の周波数と 100% の端の強さは書かず、足したものを使わなければ、前の版で書く
  if (frequency === 0 || edge === 100 || version !== versionFor(experiment, tab, { f: frequency, h: edge, r: focus })) return no('unreadable');

  const steerOf = (by: number | null | undefined, step: number | null | undefined): unknown => (by === undefined ? { by: 'phase', phase: step } : { by: 'angle', angle: by });
  const result = parseState({
    setting: { elements, spacing, steer: steerOf(angle, phase), ...(frequency === undefined ? {} : { frequency }), ...(edge === undefined ? {} : { edge }), ...(focus === undefined ? {} : { focus }) },
    active,
    tick,
    switching: isSwitching ? { from: steerOf(fromAngle, fromPhase), elapsed } : null,
  });
  const isFar = typeof look === 'number' && (look < LOOK_RANGE.min || look > LOOK_RANGE.max);
  if (isFar || (!result.ok && result.diagnostics.some(({ kind }) => kind !== 'conflict'))) return no('out-of-range');
  return result.ok ? { ok: true, shared: { experiment, state: result.state, view: { figure, show, look, tab }, unit } } : no('conflict');
}
