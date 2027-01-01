import { describe, expect, it } from 'vitest';
import { endOfSwitch, parseState, phaseOf, type State, type Steer, type StepUnit } from '../src/engine';
import type { Look } from '../src/explain';
import { EXPERIMENTS } from '../src/samples';
import { decodeShare, encodeShare, type Shared, type ShareProblem } from '../src/share/url';
import { FIGURES, FIRST_VIEW, SHOWS, TABS, type View } from '../src/share/view';

// 共有 URL の書き方と検査（SHR-01〜04。設計書 4.13・6.9）。画面での開き方とコピーは、ui/share.test.tsx

const read = (text: string): Shared => {
  const result = decodeShare(text);
  if (!result.ok) throw new Error(`${result.problem}: ${text}`);
  return result.shared;
};
const problem = (text: string): ShareProblem | 'ok' => {
  const result = decodeShare(text);
  return result.ok ? 'ok' : result.problem;
};
const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const phase = (value: number): Steer => ({ by: 'phase', phase: value });
const view = (changes: Partial<View> = {}): View => ({ ...FIRST_VIEW, ...changes });

/** 手で書いた URL と、その意味 */
const BY_HAND: readonly (readonly [text: string, Shared])[] = [
  ['v=1&e=front-1&n=8&d=0.5&a=0&on=8&t=0', { experiment: 'front-1', state: { setting: { elements: 8, spacing: 0.5, steer: angle(0) }, active: 8, tick: 0, switching: null }, view: view(), unit: 'sixteenth' }],
  [
    'v=1&e=switch-1&n=8&d=0.5&a=30&on=8&t=0&fa=0&k=512&look=zero&fig=pattern',
    { experiment: 'switch-1', state: { setting: { elements: 8, spacing: 0.5, steer: angle(30) }, active: 8, tick: 0, switching: { from: angle(0), elapsed: 512 } }, view: view({ look: 'zero', figure: 'pattern' }), unit: 'period' },
  ],
  [
    'v=1&e=wide-1&n=12&d=1.25&p=-179&on=12&t=63&fp=-178&k=1700&look=-7&fig=arrows&show=mean&tab=change&unit=sixteenth',
    { experiment: 'wide-1', state: { setting: { elements: 12, spacing: 1.25, steer: phase(-179) }, active: 12, tick: 63, switching: { from: phase(-178), elapsed: 1700 } }, view: { look: -7, figure: 'arrows', show: 'mean', tab: 'change' }, unit: 'sixteenth' },
  ],
  [
    'v=1&e=cancel-1&n=7&d=1&p=-90&on=3&t=17&look=side&tab=each&unit=element',
    { experiment: 'cancel-1', state: { setting: { elements: 7, spacing: 1, steer: phase(-90) }, active: 3, tick: 17, switching: null }, view: view({ look: 'side', tab: 'each' }), unit: 'element' },
  ],
  [
    'v=1&e=steer-30-1&n=2&d=0.29&a=-60&on=2&t=1&fp=180&k=0&look=0&unit=element',
    { experiment: 'steer-30-1', state: { setting: { elements: 2, spacing: 0.29, steer: angle(-60) }, active: 2, tick: 1, switching: { from: phase(180), elapsed: 0 } }, view: view({ look: 0 }), unit: 'element' },
  ],
];
/** 版 2。足したものを、3 つとも使うものと、1 つずつ使うもの（SHR-04） */
const SECOND_BY_HAND: typeof BY_HAND = [
  [
    'v=2&e=squint-1&n=12&d=0.45&f=20&a=45&on=12&t=0&look=45&tab=freq',
    { experiment: 'squint-1', state: { setting: { elements: 12, spacing: 0.45, frequency: 20, steer: angle(45) }, active: 12, tick: 0, switching: null }, view: view({ look: 45, tab: 'freq' }), unit: 'sixteenth' },
  ],
  [
    'v=2&e=wide-1&n=4&d=1.2&f=-7&p=-90&on=3&t=9&show=mean&unit=element',
    { experiment: 'wide-1', state: { setting: { elements: 4, spacing: 1.2, frequency: -7, steer: phase(-90) }, active: 3, tick: 9, switching: null }, view: view({ show: 'mean' }), unit: 'element' },
  ],
  [
    'v=2&e=switch-1&n=8&d=0.5&a=30&on=8&t=0&fa=0&k=0&tab=freq',
    { experiment: 'switch-1', state: { setting: { elements: 8, spacing: 0.5, steer: angle(30) }, active: 8, tick: 0, switching: { from: angle(0), elapsed: 0 } }, view: view({ tab: 'freq' }), unit: 'period' },
  ],
  ['v=2&e=squint-1&n=12&d=0.45&a=45&on=12&t=0', { experiment: 'squint-1', state: { setting: { elements: 12, spacing: 0.45, steer: angle(45) }, active: 12, tick: 0, switching: null }, view: view(), unit: 'sixteenth' }],
];
const ALL_BY_HAND = [...BY_HAND, ...SECOND_BY_HAND];

describe('書き方（SHR-01・SHR-03）', () => {
  it.each(ALL_BY_HAND)('%s', (text, shared) => {
    expect(read(text)).toEqual(shared);
    expect(encodeShare(shared)).toBe(text);
  });

  it('鍵の順が違っても、意味は同じ。書くときは、いつも同じ順', () => {
    for (const [text, shared] of ALL_BY_HAND) {
      const turned = text.split('&').reverse().join('&');
      expect(read(turned)).toEqual(shared);
      expect(encodeShare(read(turned))).toBe(text);
    }
  });

  /** 同じ順で出る、でたらめな数（0 以上 below 未満の整数） */
  function randomFrom(seed: number): (below: number) => number {
    let now = seed;
    return (below) => {
      now = (Math.imul(now, 1_103_515_245) + 12_345) >>> 0;
      return Math.floor((now / 2 ** 32) * below);
    };
  }

  it('でたらめな状態と見え方で、読み戻すと同じになり、もう一度書くと同じ文字になる。120 文字に収まる', () => {
    const random = randomFrom(20261229);
    const among = <T,>(all: readonly T[]): T => all[random(all.length)]!;
    const between = (min: number, max: number): number => min + random(max - min + 1);
    const steer = (): Steer => (random(2) === 0 ? angle(between(-60, 60)) : phase(between(-180, 180)));
    const seen = new Map<string, string>();
    const counts = { switching: 0, partly: 0, shifted: 0, longest: 0 };
    const versions = new Map<string, number>();
    for (let count = 0; count < 20_000; count += 1) {
      const elements = between(2, 12);
      const frequency = random(2) === 0 ? between(-20, 20) : 0;
      const setting = { elements, spacing: between(25, 150) / 100, steer: steer(), ...(frequency === 0 ? {} : { frequency }) };
      const from = steer();
      const isSwitching = frequency === 0 && random(2) === 0 && Math.abs(Math.sin(((phaseOf(setting.spacing, setting.steer) - phaseOf(setting.spacing, from)) * Math.PI) / 360)) > 1e-9;
      const state: State = { setting, active: isSwitching ? elements : between(1, elements), tick: between(0, 63), switching: isSwitching ? { from, elapsed: random(endOfSwitch(setting)) } : null };
      expect(parseState(state).ok).toBe(true);
      const shared: Shared = {
        experiment: among(EXPERIMENTS).id,
        state,
        view: { figure: among(FIGURES), show: among(SHOWS), look: among<Look>(['beam', 'zero', 'side', between(-90, 90)]), tab: among(TABS) },
        unit: among<StepUnit>(isSwitching ? ['element', 'sixteenth', 'period'] : ['element', 'sixteenth']),
      };
      const text = encodeShare(shared);
      expect(read(text)).toEqual(shared);
      expect(encodeShare(read(text))).toBe(text);
      expect(text).toMatch(/^[a-z\d.&=-]+$/); // 符号化の要る文字は無い
      // 足したものを使うときだけ、版 2（SHR-04）
      const isSecond = frequency !== 0 || shared.view.tab === 'freq' || shared.experiment === 'squint-1';
      expect(text.startsWith(isSecond ? 'v=2&' : 'v=1&'), text).toBe(true);
      versions.set(text.slice(0, 3), (versions.get(text.slice(0, 3)) ?? 0) + 1);
      // 違うものは、違う文字になる
      const all = JSON.stringify(shared);
      expect(seen.get(text) ?? all).toBe(all);
      seen.set(text, all);
      counts.switching += Number(isSwitching);
      counts.partly += Number(state.active < elements);
      counts.shifted += Number(frequency !== 0);
      counts.longest = Math.max(counts.longest, text.length + 1);
    }
    expect([counts.switching > 4000, counts.partly > 3000, counts.shifted > 8000, counts.longest <= 120], JSON.stringify(counts)).toEqual([true, true, true, true]);
    expect([...versions.values()].map((count) => count > 4000)).toEqual([true, true]);
  });

  it('いちばん長くなる書き方でも、# を入れて 120 文字', () => {
    const text = 'v=1&e=steer-30-1&n=12&d=1.25&p=-179&on=12&t=63&fp=-178&k=1700&look=zero&fig=pattern&show=mean&tab=change&unit=sixteenth';
    expect([problem(text), text.length + 1]).toEqual(['ok', 120]);
    // 版 2 では、切り替えの間に「周波数」の欄を開いたとき。周波数の増減は、切り替えの間は書けない
    const [second, shifted] = [text.replace('v=1', 'v=2').replace('tab=change', 'tab=freq'), 'v=2&e=steer-30-1&n=12&d=1.25&f=-20&p=-179&on=12&t=63&look=zero&fig=pattern&show=mean&tab=change&unit=element'];
    expect([problem(second), second.length + 1, problem(shifted), shifted.length + 1]).toEqual(['ok', 118, 'ok', 109]);
  });
});

describe('検査（SHR-02）', () => {
  const GOOD = 'v=1&e=front-1&n=8&d=0.5&a=30&on=8&t=5';
  const SWITCHING = `${GOOD}&fa=0&k=100`;
  const without = (key: string, text = GOOD): string => text.split('&').filter((item) => !item.startsWith(`${key}=`)).join('&');
  const put = (key: string, value: string, text = GOOD): string => (text.includes(`&${key}=`) || text.startsWith(`${key}=`) ? text.replace(new RegExp(`(^|&)${key}=[^&]*`), `$1${key}=${value}`) : `${text}&${key}=${value}`);

  /** 版 2 の、読める URL */
  const SHIFTED = 'v=2&e=squint-1&n=12&d=0.45&f=20&a=45&on=12&t=0&look=45&tab=freq';
  it('元にするものは、どれも読める', () => {
    expect([problem(GOOD), problem(SWITCHING), problem(SHIFTED), problem(put('v', '2', `${SWITCHING}&tab=freq`))]).toEqual(['ok', 'ok', 'ok', 'ok']);
  });

  /** 設計書 4.13 の表の順。前の行ほど、先に見つかる */
  const BAD: Readonly<Record<string, readonly [ShareProblem, readonly string[]]>> = {
    '1. 長さ・文字・並び・重なった鍵': [
      'unreadable',
      ['', '#', GOOD + '&', `&${GOOD}`, GOOD.replace('&', '&&'), `${GOOD}&look`, `${GOOD}&look=`, `${GOOD}&=1`, `${GOOD}&look=1=2`, `${GOOD}&t=5`, `${GOOD}&t=6`, `${GOOD}&v=1`, GOOD.replaceAll('&', ';'), put('look', '%7aero'), put('look', 'ZERO'), GOOD.replace('v=', 'V='), ` ${GOOD}`, `${GOOD}\n`, put('t', '+5'), put('t', '５'), `${GOOD}&look=${'9'.repeat(2000)}`, `v=2&${'a'.repeat(2000)}=1`],
    ],
    '2. 版の書き方': ['unreadable', [without('v'), ...['0', '01', '-1', '1.0', 'one', '2.5'].map((v) => put('v', v))]],
    '2. 新しい版': ['newer', [put('v', '3'), put('v', '10'), 'v=3', 'v=3&e=what&new=thing', put('v', '3', SHIFTED), 'v=99999999999999999999999']],
    '3. 知らない鍵・足りない鍵・一緒に書けない鍵': [
      'unreadable',
      [`${GOOD}&x=1`, `${GOOD}&constructor=1`, ...['e', 'n', 'd', 'a', 'on', 't'].map((key) => without(key)), `${GOOD}&p=0`, `${GOOD}&k=3`, `${GOOD}&fa=0`, `${GOOD}&fp=0`, `${SWITCHING}&fp=0`, `${GOOD}&fa=0&fp=0`, put('e', 'what', without('n'))],
    ],
    '3. 版 1 に、版 2 で足した鍵（SHR-04）': ['unreadable', [`${GOOD}&f=20`, `${GOOD}&f=0`, `${GOOD}&f=99`, put('f', '20', put('e', 'what')), put('v', '1', SHIFTED)]],
    '3. 版 2 の、足りない鍵・知らない鍵': ['unreadable', [...['e', 'n', 'd', 'a', 'on', 't'].map((key) => without(key, SHIFTED)), `${SHIFTED}&freq=1`, `${SHIFTED}&p=0`, 'v=2']],
    '4. 知らない実験': ['unknown-experiment', [put('e', 'front-2'), put('e', 'front'), put('e', 'constructor'), put('n', '08', put('e', 'x')), put('look', '999', put('e', 'x'))]],
    '4. 版 1 の「周波数を変える」は、知らない実験（SHR-04）': ['unknown-experiment', [put('e', 'squint-1'), 'v=1&e=squint-1&n=12&d=0.45&a=45&on=12&t=0', put('tab', 'freq', put('e', 'squint-1'))]],
    '5. 数の書き方': [
      'unreadable',
      [put('n', '08'), put('n', '8.0'), put('n', '8.5'), put('n', '1e1'), put('t', '-0'), put('a', '--3'), put('a', '3-'), put('a', '30.5'), put('d', '.5'), put('d', '0.50'), put('d', '0.505'), put('d', '1.'), put('d', '-0.5'), put('d', '1e0'), put('d', '00.5'), put('d', '0.5.1'), put('k', '1.5', SWITCHING), put('fa', 'x', SWITCHING), put('t', 'nan'), put('t', 'infinity'), put('look', '1.5'), put('look', '-0'), put('t', '9'.repeat(400)), put('k', '9007199254740993', SWITCHING)],
    ],
    '5. 見え方と 1 区間': [
      'unreadable',
      [put('look', 'beam'), put('look', 'none'), put('fig', 'wave'), put('fig', 'bars'), put('show', 'wave'), put('tab', 'values'), put('tab', 'switch'), put('unit', 'sixteenth'), put('unit', 'period'), put('unit', 'period', SWITCHING), put('n', '99', put('fig', 'wave'))],
    ],
    '5. 版 1 の「周波数」の欄（SHR-04）': ['unreadable', [put('tab', 'freq'), put('tab', 'freq', SWITCHING), put('tab', 'freq', put('n', '99'))]],
    '5. 版 2 なのに、足したものを使っていない（SHR-04）': ['unreadable', [put('v', '2'), put('v', '2', SWITCHING), put('tab', 'each', put('v', '2')), put('n', '99', put('v', '2'))]],
    '5. 周波数の書き方': ['unreadable', ['0', '-0', '+20', '020', '20.0', '1.5', 'x', '2e1'].flatMap((f) => [put('f', f, SHIFTED), `${put('v', '2')}&f=${f}`])],
    '6. 周波数が範囲の外（DEF-05）': ['out-of-range', [put('f', '21', SHIFTED), put('f', '-21', SHIFTED), put('f', '99', put('on', '13', SHIFTED)), `${put('v', '2', SWITCHING)}&f=21`]],
    '7. 切り替えの間の、もとと違う周波数（PHY-08）': ['conflict', [`${put('v', '2', SWITCHING)}&f=20`, `${put('v', '2', SWITCHING)}&f=-1&tab=freq`]],
    '6. 値が範囲の外': [
      'out-of-range',
      [put('n', '1'), put('n', '13'), put('d', '0.24'), put('d', '1.51'), put('d', '0'), put('a', '61'), put('a', '-61'), `${without('a')}&p=181`, `${without('a')}&p=-181`, put('on', '0'), put('on', '13'), put('t', '64'), put('t', '-1'), put('k', '-1', SWITCHING), put('fa', '61', SWITCHING), put('look', '91'), put('look', '-91'), put('look', '91', put('on', '9')), put('on', '9', put('d', '0.1')), put('k', '9007199254740992', SWITCHING)],
    ],
    '7. 組み合わせが正しくない': [
      'conflict',
      [put('on', '9'), put('on', '7', SWITCHING), put('fa', '30', SWITCHING), put('fp', '90', without('fa', SWITCHING)), put('k', '100000', SWITCHING), put('k', String(endOfSwitch({ elements: 8, spacing: 0.5 })), SWITCHING)],
    ],
  };
  it.each(Object.entries(BAD))('%s', (_, [expected, texts]) => {
    for (const text of texts) expect([text.slice(0, 200), problem(text)]).toEqual([text.slice(0, 200), expected]);
  });

  it('切り替えの終わりの、1 つ前までは開ける', () => {
    expect(problem(put('k', String(endOfSwitch({ elements: 8, spacing: 0.5 }) - 1), SWITCHING))).toBe('ok');
  });

  it('2,000 文字までは、中身で決まる', () => {
    const long = (length: number): string => `v=3&x=${'1'.repeat(length - 6)}`;
    expect([long(2000).length, problem(long(2000)), problem(long(2001))]).toEqual([2000, 'newer', 'unreadable']);
  });

  it('1 文字ずつ、消す・替える・足すをしても、例外は出ない。読めたら、もう一度書いて、また読める', () => {
    const counts = { ok: 0, no: 0 };
    for (const [text] of ALL_BY_HAND) {
      for (let at = 0; at <= text.length; at += 1) {
        for (const letter of ['', '0', '1', '-', '.', '&', '=', 'a', 'e', '%', ' ', 'é', '\u0000', '\ud800']) {
          for (const skip of [0, 1]) {
            const result = decodeShare(text.slice(0, at) + letter + text.slice(at + skip));
            counts[result.ok ? 'ok' : 'no'] += 1;
            if (result.ok) expect(read(encodeShare(result.shared))).toEqual(result.shared);
          }
        }
      }
    }
    expect([counts.ok > 100, counts.no > 5000], JSON.stringify(counts)).toEqual([true, true]);
  });

  it('版 1 で読めるものは、版 2 と書くと読めない。版 2 で読めるものは、版 1 と書くと読めない。1 つの意味に、書き方は 1 つ（SHR-04、AD-33）', () => {
    for (const [text] of ALL_BY_HAND) {
      const other = text.startsWith('v=1') ? text.replace('v=1', 'v=2') : text.replace('v=2', 'v=1');
      expect([problem(text), problem(other)]).toEqual(['ok', text.includes('e=squint-1') && !text.includes('&f=') ? 'unknown-experiment' : 'unreadable']);
    }
  });

  it('返した状態は、書き換えられない（ENG-05）', () => {
    const { setting } = read(SHIFTED).state;
    expect([setting, setting.steer].every(Object.isFrozen)).toBe(true);
    const { state } = read(SWITCHING);
    expect([state, state.setting, state.setting.steer, state.switching, state.switching?.from].every(Object.isFrozen)).toBe(true);
  });
});
