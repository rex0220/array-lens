import { act, cleanup, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { State, StepUnit, Steer } from '../../src/engine';
import type { ExperimentId } from '../../src/samples';
import { encodeShare, type Shared } from '../../src/share/url';
import { FIRST_VIEW, type View } from '../../src/share/view';
import { TEXTS } from '../../src/text';
import { button, choose, clock, goTo, hold, isOff, isPressed, meters, moveTo, pass, press, region, release, show, slide, slider, written } from './page';
import { isBooked } from './setup';

// 共有 URL の画面（SHR-01〜03。設計書 4.13・4.15）。クリップボードは、ここで作ったものに替える。本物は Chrome で見る。

const COPY = 'URL をコピー';
const { share: T, experiments: NAMES } = TEXTS.ja;
const STARTED = `実験「${NAMES['front-1']}」を出しています。`;

/** コピーしたもの。answer で、コピーのでき方を替える */
const copied: string[] = [];
let answer: () => Promise<void>;
const setClipboard = (value: unknown): void => void Object.defineProperty(navigator, 'clipboard', { configurable: true, value });
beforeEach(() => {
  history.replaceState(null, '', '/');
  copied.length = 0;
  answer = () => Promise.resolve();
  setClipboard({
    writeText: (text: string): Promise<void> => {
      copied.push(text);
      return answer();
    },
  });
});

const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const stateOf = (elements: number, spacing: number, steer: Steer, more: Partial<State> = {}): State => ({ setting: { elements, spacing, steer }, active: elements, tick: 0, switching: null, ...more });
/** 画面を通さずに作った、`#` の後ろの文字 */
const textFor = (state: State, view: Partial<View> = {}, unit: StepUnit = state.switching === null ? 'sixteenth' : 'period', experiment: ExperimentId = 'front-1'): string =>
  encodeShare({ experiment, state, view: { ...FIRST_VIEW, ...view }, unit } satisfies Shared);
/** `#` の後ろに書いて、ページを開く */
function showAt(text: string): void {
  history.replaceState(null, '', `/#${text}`);
  show();
}
/** 約束の続きを待つ */
const wait = (): Promise<void> => act(async () => {});
const copy = async (): Promise<void> => {
  press(COPY);
  await wait();
};
const last = (): string => copied.at(-1)!.split('#')[1]!;
/** 知らせ。無ければ `null` */
const alert = (): string | null => screen.queryByRole('alert')?.textContent ?? null;
const status = (): string => within(screen.getByRole('banner')).getByRole('status').textContent;
/** 手でコピーする欄。無ければ `null` */
const address = (name = T.address): HTMLInputElement | null => screen.queryByRole<HTMLInputElement>('textbox', { name });
const experiment = (): string => screen.getByRole<HTMLSelectElement>('combobox').value;
const chosen = (group: string): string => within(screen.getByRole('group', { name: group })).getByRole('button', { pressed: true }).textContent;
const SLIDERS = ['目標の角度', '位相差', '間隔', '素子の数', '出す素子', '見る向き'] as const;
/** 画面に出ている、URL に入るもの */
const seen = () => ({ experiment: experiment(), time: clock(), sliders: SLIDERS.map(written), figure: chosen('大きく見る図'), tab: chosen('詳しい値'), unit: chosen('1 区間'), meters: meters() });

describe('共有 URL を開く（SHR-01〜03、STP-04）', () => {
  const SWITCHING = stateOf(8, 0.5, angle(30), { tick: 5, switching: { from: angle(0), elapsed: 133 } });

  it('設定・時刻・切り替えの途中・見え方・1 区間で、止まって開く。Reset で、実験の初めに戻り、Step Back で URL の状態に戻る', () => {
    showAt(textFor(SWITCHING, { figure: 'pattern', look: 'zero', tab: 'each' }, 'sixteenth', 'switch-1'));
    const opened = seen();
    expect(opened).toMatchObject({ experiment: 'switch-1', time: '切り替えから 2.08 周期', figure: '放射パターン', tab: '素子ごと', unit: '1/16 周期' });
    expect([opened.sliders.slice(0, 5), alert(), address(), isBooked(), isOff('◀ Step Back'), isOff('Reset')]).toEqual([['+30°', '+90°', '0.50', '8', '8/8'], null, null, false, true, false]);
    pass(5);
    expect(clock()).toBe(opened.time);
    press('Reset');
    expect(clock()).toBe('切り替えから 0.00 周期');
    press('◀ Step Back');
    expect(seen()).toEqual({ ...opened, unit: '1 周期' }); // `Reset` で、1 区間は「1 周期」になる（4.4）
  });

  it('周波数と、その欄も、URL のとおりに開く。Reset で、もとの周波数に戻る（SHR-04）', async () => {
    showAt('v=2&e=squint-1&n=12&d=0.45&f=20&a=45&on=12&t=0&look=45&tab=freq');
    const opened = seen();
    expect(opened).toMatchObject({ experiment: 'squint-1', sliders: ['+45°', '+114.6°', '0.45', '12', '12/12', '+45°'], tab: '周波数' });
    expect([written('周波数'), opened.meters['ビームの向き'], alert(), isOff('◀ Step Back')]).toEqual(['+20%', '+36.1°', null, true]);
    await copy();
    expect(last()).toBe('v=2&e=squint-1&n=12&d=0.45&f=20&a=45&on=12&t=0&look=45&tab=freq');
    press('Reset');
    expect([written('周波数'), isOff('Reset')]).toEqual(['0%', true]);
    await copy();
    expect(last()).toBe('v=2&e=squint-1&n=12&d=0.45&a=45&on=12&t=0&look=45&tab=freq');
    choose('front-1');
    await copy();
    expect(last()).toBe('v=1&e=front-1&n=8&d=0.5&a=0&on=8&t=0'); // 使わなければ、v1.1.0 までと同じ文字
  });

  it('集める距離と、その欄も、URL のとおりに開く。Reset で、遠くに戻る（SHR-06）', async () => {
    const text = 'v=4&e=focus-1&n=12&d=0.6&r=8&a=0&on=12&t=0&show=mean&tab=focus';
    showAt(text);
    const opened = seen();
    expect(opened).toMatchObject({ experiment: 'focus-1', sliders: ['0°', '素子ごと', '0.60', '12', '12/12', '0°'], tab: '集める' });
    expect([written('集める距離'), opened.meters['位相差'], alert(), isOff('◀ Step Back')]).toEqual(['8 波長', '素子ごとに違う', null, true]);
    await copy();
    expect(last()).toBe(text);
    press('Reset');
    expect([written('集める距離'), isOff('Reset')]).toEqual(['遠く', true]);
    await copy();
    expect(last()).toBe(text.replace('&r=8', ''));
    choose('front-1');
    await copy();
    expect(last()).toBe('v=1&e=front-1&n=8&d=0.5&a=0&on=8&t=0'); // 使わなければ、v1.1.0 までと同じ文字
  });

  it('設定を変えた URL でも、Reset は、URL の状態でなく、実験の初めに戻る', () => {
    showAt(textFor(stateOf(5, 0.7, { by: 'phase', phase: -77 }, { active: 3, tick: 9 }), {}, 'element', 'wide-1'));
    expect([experiment(), SLIDERS.map(written).slice(1, 5), chosen('1 区間')]).toEqual(['wide-1', ['−77°', '0.70', '5', '3/5'], '素子を足す']);
    press('Reset');
    expect([SLIDERS.map(written).slice(0, 5), isOff('Reset')]).toEqual([['0°', '0°', '1.20', '4', '4/4'], true]);
  });

  it('動いている間に開くと、止まって開く。速さ・言語・切り替える先の角度は変えない', () => {
    show();
    press('切り替え');
    slide('切り替える先の角度', 42);
    press('1/4');
    press('▶ Run');
    pass(20);
    goTo(textFor(SWITCHING, { tab: 'change' }));
    expect([clock(), button('▶ Run').textContent, isPressed('1/4'), written('切り替える先の角度')]).toEqual(['切り替えから 2.08 周期', '▶ Run', true, '+42°']);
    pass(20);
    expect([clock(), isBooked()]).toEqual(['切り替えから 2.08 周期', false]);
    press('English');
    goTo('v=1&e=steer-30-1&n=8&d=0.5&a=30&on=8&t=0');
    expect([button('▶ Run').textContent, experiment()]).toEqual(['▶ Run', 'steer-30-1']);
  });

  it('スライダーを押さえている間に開いても、捨てて開く。押し直すまで効かず、1 件も増えない', () => {
    show();
    hold('間隔');
    slide('間隔', 0.8);
    const text = textFor(stateOf(6, 0.6, angle(10)));
    goTo(text);
    slide('間隔', 0.9);
    release();
    expect([written('間隔'), written('素子の数'), isOff('◀ Step Back'), location.hash]).toEqual(['0.60', '6', true, `#${text}`]);
    hold('間隔');
    slide('間隔', 1);
    release();
    press('◀ Step Back');
    expect([written('間隔'), isOff('◀ Step Back')]).toEqual(['0.60', true]);
  });

  it('`#` の後ろが無くなったら、「正面」の初めと、初めの見え方に戻る', () => {
    showAt(textFor(SWITCHING, { figure: 'arrows', look: 12, tab: 'each', show: 'mean' }));
    goTo('');
    const now = seen();
    cleanup();
    show();
    expect(now).toEqual(seen());
    expect(isPressed('波')).toBe(true);
  });

  it('初めから読めなければ、「正面」を出して知らせる。後から読めなければ、画面も動きもそのまま（SHR-02）', () => {
    showAt('v=1&e=front-9&n=8&d=0.5&a=0&on=8&t=0');
    expect([experiment(), clock(), alert()]).toEqual(['front-1', '時刻 0.00 周期', `${T.problems['unknown-experiment']}${STARTED}`]);
    choose('steer-30-1');
    expect([alert(), location.hash]).toEqual([null, '']);
    press('放射パターン');
    press('▶ Run');
    pass(1 + 16);
    const BAD = [['v=5', 'newer'], ['v=4&e=front-1&n=8&d=0.5&a=0&on=8&t=0', 'unreadable'], ['v=3&e=focus-1&n=12&d=0.6&a=0&on=12&t=0', 'unknown-experiment'], ['v=4&e=front-1&n=8&d=0.5&r=3&a=0&on=8&t=0', 'out-of-range'], ['v=4&e=front-1&n=8&d=0.5&r=8&p=0&on=8&t=0', 'conflict'], ['v=3&e=front-1&n=8&d=0.5&a=0&on=8&t=0', 'unreadable'], ['v=2&e=taper-1&n=8&d=0.5&a=0&on=8&t=0', 'unknown-experiment'], ['v=3&e=front-1&n=8&d=0.5&h=19&a=0&on=8&t=0', 'out-of-range'], ['v=2&e=front-1&n=8&d=0.5&a=0&on=8&t=0', 'unreadable'], ['v=1&e=squint-1&n=12&d=0.45&a=45&on=12&t=0', 'unknown-experiment'], ['v=1&e=front-1&n=99&d=0.5&a=0&on=8&t=0', 'out-of-range'], ['v=1&e=front-1&n=8&d=0.5&a=0&on=9&t=0', 'conflict'], ['v=1&e=x', 'unreadable'], ['%', 'unreadable']] as const;
    for (const [text, problem] of BAD) {
      goTo(text);
      expect([alert(), experiment(), chosen('大きく見る図'), button('⏸ Pause').textContent, written('目標の角度')]).toEqual([`${T.problems[problem]}${T.same}`, 'steer-30-1', '放射パターン', '⏸ Pause', '+30°']);
    }
    pass(16);
    press('⏸ Pause');
    expect(clock()).toBe('時刻 0.50 周期'); // 知らせの間も、進み続けた
    press('English');
    expect(alert()).toBe(`${TEXTS.en.share.problems.unreadable} ${TEXTS.en.share.same}`);
    press('Close');
    expect([alert(), document.activeElement]).toEqual([null, button('Copy URL')]);
  });

  it('知らせは、設定・実験・読める URL で消える。時刻・出している素子・見え方では消えない', () => {
    showAt('v=9');
    press('素子を足す');
    press('1 個から');
    for (const name of ['Step ▶', '1/16 周期', 'Step ▶', '◀ Step Back', '放射パターン', '消える向き', '素子ごと', '▶ Run', '⏸ Pause', 'Reset']) press(name);
    slide('見る向き', 10);
    slide('目標の角度', 0); // いまと同じ値
    expect(alert()).toBe(`${T.problems.newer}${STARTED}`);
    const moves: Readonly<Record<string, () => void>> = {
      スライダー: () => slide('間隔', 0.6),
      Reset: () => press('Reset'), // 間隔が戻る
      実験: () => choose('wide-1'),
      同じ実験を選び直す: () => choose('wide-1'),
      '読める URL': () => goTo(textFor(stateOf(8, 0.5, angle(0)))),
      '同じ設定の、読める URL': () => goTo(textFor(stateOf(8, 0.5, angle(0)))),
      切り替え: () => void (press('切り替え'), press('切り替えて動かす')),
      '`#` の後ろが無くなる': () => goTo(''),
    };
    for (const [name, move] of Object.entries(moves)) {
      goTo('v=9');
      expect([name, alert()]).toEqual([name, `${T.problems.newer}${T.same}`]);
      move();
      expect([name, alert()]).toEqual([name, null]);
    }
  });

  it('「眺める」の間に変わったら、終えてから開く。読めなければ、入る前の状態で知らせる（4.12）', () => {
    const isGazing = (): boolean => screen.queryByRole('dialog') !== null;
    show();
    press('Step ▶');
    press('⛶ 眺める');
    expect(isGazing()).toBe(true);
    goTo('v=9');
    expect([isGazing(), clock(), alert(), document.activeElement === button('⛶ 眺める')]).toEqual([false, '時刻 0.06 周期', `${T.problems.newer}${T.same}`, true]);
    press('⛶ 眺める');
    goTo(textFor(SWITCHING, { figure: 'arrows' })); // 「眺める」のボタンも消える
    expect([isGazing(), clock(), chosen('大きく見る図'), alert()]).toEqual([false, '切り替えから 2.08 周期', '矢印の足し算', null]);
    pass(3);
    expect(isBooked()).toBe(false);
  });
});

describe('アドレスの `#` の後ろ（4.13）', () => {
  const text = textFor(stateOf(8, 0.5, angle(20), { active: 5, tick: 7 }), { figure: 'pattern', look: 'side', tab: 'each' }, 'element', 'steer-30-1');
  it('見え方・速さ・1 区間・言語では消さない。いまと同じ値にしても消さない', async () => {
    showAt(text);
    for (const name of ['消える向き', '波の図', '平均の強さ', '値', '切り替え', '1/16 周期', '1/2', 'English', '日本語']) press(name);
    slide('見る向き', 3);
    slide('間隔', 0.5);
    hold('目標の角度');
    slide('目標の角度', 20);
    release();
    await copy();
    press('⛶ 眺める');
    press('戻る（Esc）');
    expect(location.hash).toBe(`#${text}`);
  });
  it.each<[string, () => void]>([
    ['Step', () => press('Step ▶')],
    ['Run', () => press('▶ Run')],
    ['Reset', () => press('Reset')],
    ['1 個から', () => press('1 個から')],
    ['実験を選ぶ', () => choose('wide-1')],
    ['同じ実験を選び直す', () => choose('steer-30-1')],
    ['スライダーを動かし始める', () => void (hold('間隔'), slide('間隔', 0.6))],
    ['全部出して切り替える', () => void (press('切り替え'), press('全部出す'), press('切り替えて動かす'))],
    ['集める距離を変える', () => void (press('集める'), slide('集める距離', 8))],
  ])('%s と消す。`?` の後ろと、履歴の数は変えない。見え方は、実験を選んだときだけ替わる', (name, move) => {
    history.replaceState(null, '', `/array-lens/?from=note#${text}`);
    show();
    const { length } = history;
    move();
    const [figure, tab] = name.includes('実験を選') ? ['波の図', '値'] : ['放射パターン', name === '全部出して切り替える' ? '切り替え' : name === '集める距離を変える' ? '集める' : '素子ごと'];
    expect([location.href, history.length, chosen('大きく見る図'), chosen('詳しい値')]).toEqual([`${location.origin}/array-lens/?from=note`, length, figure, tab]);
  });
  it('開いて消した後に、もう一度開いても、また消える', () => {
    showAt(text);
    press('Step ▶');
    goTo(text);
    expect(location.hash).toBe(`#${text}`);
    press('Step ▶');
    expect(location.hash).toBe('');
  });
  it('続けて 2 回替わったら、知らせごとに、替わった先を順に開く。先のものを取りこぼさない（1G-03）', () => {
    show();
    const wide = textFor(stateOf(4, 1.2, angle(0)), {}, 'sixteenth', 'wide-1');
    const [first, second] = [moveTo(wide), moveTo('v=9')];
    first();
    expect([experiment(), alert()]).toEqual(['wide-1', null]);
    second();
    expect([experiment(), alert(), location.hash]).toEqual(['wide-1', `${T.problems.newer}${T.same}`, '#v=9']);
    const [third, fourth] = [moveTo('v=9'), moveTo(text)];
    third();
    fourth();
    expect([experiment(), alert(), location.hash]).toEqual(['steer-30-1', null, `#${text}`]);
  });
  it.each<[string, () => void, () => void]>([
    ['止まっている', () => {}, () => press('Step ▶')],
    ['前の URL を開いた後', () => goTo('v=1&e=wide-1&n=4&d=1.2&a=0&on=4&t=0'), () => press('Step ▶')],
    ['動いている', () => void (press('▶ Run'), pass(3)), () => pass(30)],
  ])('%s: 替わってから知らせが届くまでに、記録が変わっても、消さずに開く（1G-03）', (_, before, move) => {
    show();
    before();
    const tell = moveTo(text);
    move();
    expect(location.hash).toBe(`#${text}`);
    tell();
    expect([experiment(), written('目標の角度'), clock(), location.hash, isBooked()]).toEqual(['steer-30-1', '+20°', '時刻 0.11 周期', `#${text}`, true]);
    press('Step ▶');
    expect(location.hash).toBe('');
  });
  it('読めないものも、その後に操作したら消す', () => {
    show();
    goTo('v=9');
    press('Step ▶');
    expect(location.hash).toBe('');
  });
  it('画面を消したら、見張るのをやめる', () => {
    const [added, removed] = [vi.spyOn(window, 'addEventListener'), vi.spyOn(window, 'removeEventListener')];
    show();
    cleanup();
    const listeners = (spy: typeof added | typeof removed): unknown[] => spy.mock.calls.filter(([type]) => type === 'hashchange').map(([, listener]) => listener);
    expect(listeners(added).length).toBeGreaterThan(0);
    expect(listeners(removed)).toEqual(listeners(added));
  });
});

describe('「URL をコピー」（SHR-01・03）', () => {
  it('いま見ているものの URL をコピーする。同じページで開くと、同じになる。アドレスは変えない', async () => {
    show();
    choose('wide-1');
    for (const name of ['素子を足す', '1 個から', 'Step ▶', 'Step ▶', '1/16 周期', 'Step ▶', '放射パターン', '素子ごと', '素子を足す']) press(name);
    slide('間隔', 0.65);
    slide('位相差', -40);
    slide('見る向き', -33);
    const before = seen();
    await copy();
    expect(copied).toEqual([`${location.origin}/#${textFor(stateOf(4, 0.65, { by: 'phase', phase: -40 }, { active: 3, tick: 4 }), { figure: 'pattern', show: 'mean', look: -33, tab: 'each' }, 'element', 'wide-1')}`]); // 「平均の強さ」は、実験の初めの見え方
    expect([status(), alert(), address(), location.hash]).toEqual([T.copied, null, null, '']);
    goTo('');
    expect(seen()).not.toEqual(before);
    goTo(last());
    expect(seen()).toEqual(before);
  });
  it('開いたページの `?` の後ろは付けない', async () => {
    const text = textFor(stateOf(2, 1.5, angle(-60)));
    history.replaceState(null, '', `/array-lens/?from=note#${text}`);
    show();
    await copy();
    expect(copied).toEqual([`${location.origin}/array-lens/#${text}`]);
    expect([location.search, location.hash]).toEqual(['?from=note', `#${text}`]);
  });
  it('動いている間は、動かしたまま、押したときの状態を書く。描き替わる前でも、動かした後の値になる。ドラッグも続く（1G-01）', async () => {
    show();
    press('▶ Run');
    pass(1 + 21); // 文字は 1 秒に 5 回までなので、時刻の欄は、これより前のまま
    hold('目標の角度');
    slide('目標の角度', 12);
    await copy();
    expect(last()).toBe(textFor(stateOf(8, 0.5, angle(12), { tick: 21 })));
    slide('目標の角度', 25);
    release();
    pass(10);
    press('⏸ Pause');
    expect(clock()).toBe('時刻 0.48 周期');
    for (const name of ['◀ Step Back', '◀ Step Back']) press(name); // 離した後の再生と、ドラッグ
    expect([written('目標の角度'), clock()]).toEqual(['0°', '時刻 0.33 周期']);
  });
  it('「コピーしました」は 3 秒で消える。もう一度押すと、そこから 3 秒。ボタンの名前は、いつも同じ（4.15）', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const later = (milliseconds: number): void => act(() => void vi.advanceTimersByTime(milliseconds));
    try {
      show();
      expect(status()).toBe('');
      await copy();
      later(2900);
      expect([status(), button(COPY).textContent]).toEqual([T.copied, `${COPY}${T.copied}`]);
      await copy();
      later(2900);
      expect(status()).toBe(T.copied);
      later(200);
      expect(status()).toBe('');
      expect(button(COPY)).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });
  it('自動でコピーできなければ、URL の欄を出し、フォーカスを移して、選んでおく。次にコピーできたら消える', async () => {
    show();
    answer = () => Promise.reject(new Error('許されていない'));
    await copy();
    const its = address()!;
    expect([its.value, its.readOnly, status(), alert()]).toEqual([copied[0], true, '', null]);
    expect(document.getElementById(its.getAttribute('aria-describedby')!)!.textContent).toBe(T.manual);
    expect([document.activeElement, its.selectionStart, its.selectionEnd]).toEqual([its, 0, its.value.length]);
    // 欄に戻ったときも、全部を選ぶ
    button(COPY).focus();
    its.setSelectionRange(3, 3);
    act(() => its.focus());
    expect([its.selectionStart, its.selectionEnd]).toEqual([0, its.value.length]);
    button(COPY).focus();
    await copy();
    expect(document.activeElement).toBe(its); // 同じ URL でも、もう一度フォーカスを移す
    its.setSelectionRange(3, 3);
    await copy(); // 欄にフォーカスがあるままでも、もう一度選ぶ
    expect([its.selectionStart, its.selectionEnd]).toEqual([0, its.value.length]);
    press('Step ▶');
    expect(address()!.value).toBe(copied[0]); // 時刻では消えない
    press('English');
    expect(address(TEXTS.en.share.address)!.value).toBe(copied[0]);
    press('日本語');
    answer = () => Promise.resolve();
    await copy();
    expect([address(), status()]).toEqual([null, T.copied]);
    // https でないページには、クリップボードが無い
    setClipboard(undefined);
    await copy();
    expect([address() === null, status()]).toEqual([false, '']);
    press('閉じる');
    expect([address(), document.activeElement]).toEqual([null, button(COPY)]);
  });

  describe('コピーの許しを待つ間に', () => {
    const waiting: { readonly done: () => void; readonly fail: () => void }[] = [];
    beforeEach(() => {
      waiting.length = 0;
      answer = () => new Promise((done, fail) => waiting.push({ done, fail: () => fail(new Error()) }));
    });
    const shown = (): readonly unknown[] => [alert(), status(), address()];
    const text = textFor(stateOf(8, 0.5, angle(20)));
    const moves: Readonly<Record<string, () => void>> = {
      実験を選ぶ: () => choose('wide-1'),
      同じ実験を選び直す: () => choose('front-1'),
      スライダーを動かす: () => slide('間隔', 0.6),
      'スライダーを動かして、元に戻す': () => void (slide('目標の角度', 21), slide('目標の角度', 20)), // 1G-02
      'スライダーを動かして、Step Back で戻す': () => void (slide('間隔', 0.6), press('◀ Step Back')),
      切り替える: () => void (press('切り替え'), press('切り替えて動かす')),
      'URL を開く': () => goTo(textFor(stateOf(3, 0.5, angle(0)))),
      '同じ URL を開く': () => goTo(text),
      '開けない URL にする': () => goTo('v=9'),
      '`#` の後ろを消す': () => goTo(''),
    };
    it.each(Object.keys(moves).flatMap((name) => (['done', 'fail'] as const).map((end) => [name, end] as const)))('%sと、前のコピーの結果（%s）は、どこにも出ない', async (name, end) => {
      showAt(text);
      press(COPY);
      moves[name]!();
      const before = shown();
      expect(before).toEqual([name === '開けない URL にする' ? `${T.problems.newer}${T.same}` : null, '', null]);
      await act(async () => waiting[0]![end]());
      expect(shown()).toEqual(before);
      // 次のコピーは、ふつうに働く
      press(COPY);
      await act(async () => waiting[1]!.done());
      expect(shown()).toEqual([null, T.copied, null]);
    });
    it('続けて押したときは、最後に押したものの結果だけを出す', async () => {
      show();
      press(COPY);
      press(COPY);
      await act(async () => waiting[0]!.fail());
      expect(shown()).toEqual([null, '', null]);
      await act(async () => waiting[1]!.done());
      expect(shown()).toEqual([null, T.copied, null]);
    });
    it('時刻や見え方を替えただけなら、押したときの URL の結果を出す', async () => {
      show();
      press(COPY);
      press('放射パターン');
      press('Step ▶');
      await act(async () => waiting[0]!.fail());
      expect([address()!.value, last()]).toEqual([copied[0], textFor(stateOf(8, 0.5, angle(0)))]);
    });
  });
});

it('知らせの文は、2 つの言語でそろい、狭い窓でも読めるように、題名の下に 1 つだけ出る（4.15）', async () => {
  showAt('v=9');
  answer = () => Promise.reject(new Error());
  await copy();
  expect([alert(), address() === null, document.querySelectorAll('.notice').length]).toEqual([null, false, 1]);
  goTo('v=8');
  expect([alert() === null, address(), document.querySelectorAll('.notice').length]).toEqual([false, null, 1]);
  expect(document.querySelector('.notice')!.previousElementSibling).toBe(screen.getByRole('banner'));
  expect(region('操作')).toBeDefined();
  expect(slider('間隔').value).toBe('0.5');
});
