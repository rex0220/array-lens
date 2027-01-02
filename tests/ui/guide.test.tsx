import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { StepUnit } from '../../src/engine';
import { type ExperimentId, EXPERIMENTS } from '../../src/samples';
import { encodeShare } from '../../src/share/url';
import type { View } from '../../src/share/view';
import { TEXTS } from '../../src/text';
import { FRONT_RUNNING, guideOn, GUIDES, LACKS, OPENINGS, spaced } from '../guides';
import { button, choose, clock, goTo, isOff, meters, parts, pass, press, region, show, slide, slider, written } from './page';

// 実験を選んだときの見え方と、見どころの画面（UI-14・15、設計書 5.3・5.4・6.8・7.8）。出すかどうかの決まりと文の全部は guide.test.ts

const T = TEXTS.ja;
/** 押してあるボタン。グループの名前で探す */
const picked = (group: string): string => within(screen.getByRole('group', { name: group })).getByRole('button', { pressed: true }).textContent;
const inGroup = (group: string, name: string): HTMLElement => within(screen.getByRole('group', { name: group })).getByRole('button', { name });
const pick = (group: string, name: string): void => void fireEvent.click(inGroup(group, name));
const experiment = (): string => screen.getByRole<HTMLSelectElement>('combobox').value;

/** 解説の段落。見どころは初めに置く。狭い窓だけの文は [ ] で囲む */
function paragraphs(title = '解説'): string[] {
  return [...region(title).querySelectorAll('p')].map((each) => {
    const copy = each.cloneNode(true) as HTMLElement;
    for (const narrow of copy.querySelectorAll('.md\\:hidden')) narrow.replaceWith(`[${narrow.textContent}]`);
    return spaced(copy.textContent!).replaceAll('\u2060', '');
  });
}
/** 見どころ。出ていなければ `null` */
const guide = (title = '解説'): string | null => (region(title).querySelector('[data-part="guide"]') === null ? null : paragraphs(title)[0]!);
/** 波の図の見せ方。大きい図が波の図のときだけ、選ぶボタンがある */
const showNow = (): string | null => (screen.queryByRole('group', { name: '見せ方' }) === null ? null : picked('見せ方'));
const SLIDERS = ['目標の角度', '位相差', '間隔', '素子の数', '出す素子', '見る向き'] as const;
const seen = () => ({
  experiment: experiment(),
  time: clock(),
  sliders: SLIDERS.map(written),
  meters: meters(),
  figure: picked('大きく見る図'),
  show: showNow(),
  tab: picked('詳しい値'),
  unit: picked('1 区間'),
});
/** 見る向きの決め方。選ぶボタンは、波の図のほかにだけある。自分で選んだ向きなら、どれも押していない */
function lookNow(): string | null {
  pick('大きく見る図', '放射パターン');
  const pressed = within(screen.getByRole('group', { name: '見る向き' })).queryByRole('button', { pressed: true });
  pick('大きく見る図', '波の図');
  return pressed?.textContent ?? null;
}
/** 要件 7.2〜7.4 の値を、画面の名前にしたもの */
const named = (view: View, unit: StepUnit) => ({
  figure: T.figures.titles[view.figure],
  show: T.wave.shows[view.show],
  tab: T.values.tabs[view.tab],
  unit: T.controls.units[unit],
});

beforeEach(() => history.replaceState(null, '', '/'));

describe('実験を選ぶと、見え方もその実験のものになる（UI-15、7.2〜7.4）', () => {
  /** 選ぶ前の画面。どれも、7.2〜7.4 と違うものにしておく */
  const before: readonly (readonly [string, () => void])[] = [
    ['初めの画面', () => {}],
    ['図・見せ方・見る向き・値の欄を、どれも変えた後', () => {
      pick('見せ方', '平均の強さ');
      pick('大きく見る図', '矢印の足し算');
      slide('見る向き', -40);
      pick('詳しい値', '素子ごと');
      pick('1 区間', '素子を足す');
    }],
    ['動いている間', () => {
      press('▶ Run');
      pass(20);
    }],
    ['切り替えの途中', () => {
      pick('詳しい値', '切り替え');
      press('切り替えて動かす');
      pass(20);
    }],
  ];
  it.each(before.flatMap(([name, prepare]) => OPENINGS.map(([id, view, unit]) => [name, id, view, unit, prepare] as const)))('%s から %s', (_, id, view, unit, prepare) => {
    show();
    if (id === 'front-1') choose('cancel-1'); // 同じ実験は、選び直せない
    prepare();
    choose(id);
    expect(seen()).toMatchObject({ experiment: id, ...named(view, unit), show: T.wave.shows[view.show] });
    expect([button('▶ Run').textContent, isOff('Reset'), guide()?.startsWith(GUIDES[id].ja)]).toEqual(['▶ Run', true, true]);
    const { time } = seen();
    pass(3);
    expect(clock()).toBe(time); // 止まっている
    expect([lookNow(), written('見る向き')]).toEqual(view.look === 'beam' ? ['ビーム', meters()['ビームの向き']!.split(' ').at(-1)] : [null, view.look === 0 ? '0°' : `+${view.look}°`]);
  });

  it('速さ・言語・切り替える先の角度は、変えない', () => {
    show();
    pick('1 秒に 周期', '1/4');
    pick('詳しい値', '切り替え');
    slide('切り替える先の角度', 17);
    choose('switch-1');
    expect([picked('1 秒に 周期'), written('切り替える先の角度')]).toEqual(['1/4', '+17°']);
    pick('言語', 'English');
    fireSelect('steer-30-1', 'Experiment');
    expect([guide('What is happening'), picked('Language')]).toEqual([GUIDES['steer-30-1'].en, 'EN']);
  });

  it('何も書いていない URL で開いた画面は、「正面」を選んだ画面と同じ（SHR-03）', () => {
    show();
    const opened = [seen(), paragraphs()];
    choose('switch-1');
    expect([seen(), paragraphs()]).not.toEqual(opened);
    choose('front-1');
    expect([seen(), paragraphs()]).toEqual(opened);
  });

  it('Reset では、見え方を変えない', () => {
    show();
    choose('wide-1');
    pick('見せ方', '波');
    pick('大きく見る図', '放射パターン');
    pick('詳しい値', '素子ごと');
    slide('見る向き', 20);
    press('Step ▶');
    const { figure, tab, sliders } = seen();
    press('Reset');
    expect([seen().figure, seen().tab, seen().sliders[5], clock()]).toEqual([figure, tab, sliders[5], '時刻 0.00 周期']);
    expect([figure, tab, sliders[5]]).toEqual(['放射パターン', '素子ごと', '+20°']);
    pick('大きく見る図', '波の図');
    expect(showNow()).toBe('波');
  });
});

describe('見どころの画面（UI-14）', () => {
  it.each((['ja', 'en'] as const).flatMap((language) => OPENINGS.map(([id]) => [language, id] as const)))('%s: %s を選ぶと、解説は、見どころと、いまの段落の 2 つ', (language, id) => {
    show();
    choose(id);
    if (language === 'en') pick('言語', 'English');
    const title = TEXTS[language].story.title;
    const [first, ...rest] = paragraphs(title);
    const place = id === 'wide-1' ? LACKS.folded : id === 'squint-1' || id === 'taper-1' || id === 'focus-1' ? LACKS.below : null;
    const narrow = place === null ? '' : `[${TEXTS[language].gap}${place[language]}]`;
    expect([first, rest.length]).toEqual([GUIDES[id][language] + narrow, 1]);
    // 見どころが消えると、段落はいつもの 2 つか 1 つに戻り、同じ段落が初めに来る
    const still = rest[0];
    slide(TEXTS[language].sliders.look, 33);
    expect([guide(title), paragraphs(title)[0]]).toEqual([null, still]);
  });

  it.each(['front-1', 'steer-30-1', 'wide-1', 'cancel-1', 'squint-1', 'taper-1', 'focus-1'] as const)('%s は、動いている間も、1 目盛りごとに見て消えない。言っているボタンとつまみも、画面にある', (id) => {
    show();
    choose(id);
    press('▶ Run');
    const seenGuides = new Set<string | null>();
    for (let count = 0; count < 80; count += 1) {
      pass(1);
      seenGuides.add(guide());
      if (count % 16 === 0) checkNamed();
    }
    const shown = [...seenGuides];
    expect(shown).toEqual([id === 'front-1' ? FRONT_RUNNING.ja : expect.stringContaining(GUIDES[id].ja)]);
    press('⏸ Pause');
    expect(guide()).toContain(GUIDES[id].ja);
  });

  /** 見どころが「」で名前を挙げたものが、画面にあって、押せるか動かせること。later は、挙げた欄を開くと出るもの */
  function checkNamed(later?: string): void {
    for (const [, name] of guide()!.matchAll(/「([^」]*)」/g)) {
      if (name === later) continue;
      const found = [...screen.queryAllByRole('button', { name }), ...screen.queryAllByRole('slider', { name }), ...screen.queryAllByRole('group', { name })];
      expect(found.length, name).toBeGreaterThan(0);
    }
  }
  it.each(OPENINGS.map(([id]) => id))('%s: 止まっているとき、挙げた名前のものが、画面にある', (id) => {
    show();
    choose(id);
    checkNamed();
    pick('大きく見る図', '放射パターン');
    checkNamed();
  });

  it('「矢印の足し算」を大きく見ている間は、見どころを出さず、矢印の並び方を書く（P39）。戻すと、また出る', () => {
    show();
    pick('大きく見る図', '矢印の足し算');
    expect([guide(), paragraphs()]).toEqual([null, [expect.stringContaining('8 個の素子が、そろって'), expect.stringContaining('矢印がまっすぐ並びます')]]);
    press('▶ Run');
    pass(20);
    expect(guide()).toBeNull();
    press('⏸ Pause');
    pick('大きく見る図', '波の図');
    expect(guide()).toBe(GUIDES['front-1'].ja);
  });

  it('「向きを切り替えた瞬間」は、動き始めた描き替えで、すぐに消える（1bA-01）。Step・Reset・Step Back でも', () => {
    show();
    choose('switch-1');
    press('▶ Run');
    pass(1); // 初めの描き替え。まだ進まない
    expect([clock(), guide()]).toEqual(['切り替えから 0.00 周期', GUIDES['switch-1'].ja]);
    pass(1);
    expect([clock(), guide()]).toEqual(['切り替えから 0.02 周期', null]);
    press('Reset');
    expect(guide()).toBe(GUIDES['switch-1'].ja);
    for (let count = 0; count < 8; count += 1) press('Step ▶');
    pass(1);
    expect([clock(), guide(), parts('front').length]).toEqual(['切り替えから 8.00 周期', null, 1]);
    for (let count = 0; count < 8; count += 1) press('◀ Step Back');
    expect(guide()).toBe(GUIDES['switch-1'].ja);
  });

  it('「30° に曲げる」は、書いてあるとおりに押せる。7 回で 8 個になり、また出る', () => {
    show();
    choose('steer-30-1');
    press('1 個から');
    expect([written('出す素子'), guide()]).toEqual(['1/8', null]);
    for (let count = 0; count < 7; count += 1) {
      expect(guide()).toBeNull();
      press('Step ▶');
    }
    expect([written('出す素子'), isOff('Step ▶'), guide()]).toEqual(['8/8', true, GUIDES['steer-30-1'].ja]);
  });

  it('つまみで変えると消え、同じ値に戻すと、また出る', () => {
    show();
    choose('cancel-1');
    slide('位相差', 0);
    expect(guide()).toBeNull();
    slide('位相差', 180);
    expect(guide()).toBe(GUIDES['cancel-1'].ja);
    slide('見る向き', 5);
    expect(guide()).toBeNull();
    slide('見る向き', 0);
    expect(guide()).toBe(GUIDES['cancel-1'].ja);
    slide('素子の数', 3);
    expect(guide()).toBeNull();
    press('◀ Step Back');
    expect(guide()).toBe(GUIDES['cancel-1'].ja);
  });

  it('共有 URL で実験の初めの状態を開くと出る。v1.0.0 の短い URL では、足りない 1 区間を書く', () => {
    show();
    const { state } = EXPERIMENTS.find(({ id }) => id === 'steer-30-1')!;
    const [, view] = OPENINGS[1]!;
    goTo(encodeShare({ experiment: 'steer-30-1', state, view, unit: 'element' }));
    expect(guide()).toBe(GUIDES['steer-30-1'].ja);
    goTo('v=1&e=steer-30-1&n=8&d=0.5&a=30&on=8&t=0');
    expect([guide(), screen.queryByRole('button', { name: '1 個から' })]).toEqual([GUIDES['steer-30-1'].ja + LACKS.element.ja, null]);
    pick('1 区間', '素子を足す');
    expect([guide(), button('1 個から').textContent]).toEqual([GUIDES['steer-30-1'].ja, '1 個から']);
    goTo('v=1&e=steer-30-1&n=8&d=0.5&a=29&on=8&t=0');
    expect([experiment(), guide()]).toEqual(['steer-30-1', null]);
  });

  it('図と見せ方を変えると、足す文が替わる（P29・P37）', () => {
    show();
    pick('見せ方', '平均の強さ');
    expect(guide()).toBe(GUIDES['front-1'].ja + LACKS.waves.ja);
    pick('大きく見る図', '放射パターン');
    expect(guide()).toBe(GUIDES['front-1'].ja + LACKS.both.ja);
    pick('大きく見る図', '波の図');
    pick('見せ方', '波');
    expect(guide()).toBe(GUIDES['front-1'].ja);
  });

  it('「ほかの操作」を開くと、「間隔」が畳まれていると書いた文は無くなる（AD-28）', () => {
    show();
    choose('wide-1');
    expect(guide()).toBe(`${GUIDES['wide-1'].ja}[${LACKS.folded.ja}]`);
    press('ほかの操作');
    expect(guide()).toBe(GUIDES['wide-1'].ja);
    press('ほかの操作');
    expect(guide()).toBe(`${GUIDES['wide-1'].ja}[${LACKS.folded.ja}]`);
    // 隠す境目は、つまみと同じ
    expect(slider('間隔').closest('.max-md\\:hidden')).not.toBeNull();
  });

  it('「周波数を変える」は、値の欄がほかのときだけ、欄の選び方を書く。わけの文と入れ替わる（P52）', () => {
    show();
    choose('squint-1');
    const below = `[${LACKS.below.ja}]`; // 幅 768 ピクセル未満の窓だけ
    expect(guide()).toBe(GUIDES['squint-1'].ja + below);
    for (const [name, tab] of [['値', 'values'], ['素子ごと', 'each'], ['切り替え', 'change']] as const) {
      pick('詳しい値', name);
      expect(guide()).toBe(guideOn('squint-1', { tab }).ja + LACKS.tab.ja + below);
      checkNamed();
    }
    pick('大きく見る図', '放射パターン');
    pick('詳しい値', '周波数');
    expect(guide()).toBe(GUIDES['squint-1'].ja + below);
  });

  it.each(OPENINGS.map(([id]) => id))('%s: 周波数を変えると、見どころが消え、解説に周波数が出る。「0% に戻す」と、切り替えの実験のほかは、また出る（P55）', (id) => {
    show();
    choose(id);
    pick('詳しい値', '周波数');
    const first = guide();
    slide('周波数', -9);
    expect([guide(), paragraphs().length, region('解説').querySelector('h2')!.textContent]).toEqual([null, 2, expect.stringContaining('周波数 −9%')]);
    press('0% に戻す');
    expect(guide()).toBe(id === 'switch-1' ? null : first);
    if (id !== 'switch-1') return;
    press('Reset');
    expect(guide()).toBe(first);
    slide('周波数', -9);
    press('◀ Step Back');
    expect(guide()).toContain(GUIDES[id].ja);
  });

  it('「サイドローブを弱める」は、値の欄がほかのときだけ、欄の選び方を書く。引き換えの文と入れ替わる（7.4）', () => {
    show();
    choose('taper-1');
    const below = `[${LACKS.below.ja}]`; // 幅 768 ピクセル未満の窓だけ
    expect(guide()).toBe(GUIDES['taper-1'].ja + below);
    for (const [name, tab] of [['値', 'values'], ['素子ごと', 'each'], ['切り替え', 'change'], ['周波数', 'freq']] as const) {
      pick('詳しい値', name);
      expect([guide(), screen.queryByRole('slider', { name: '端の強さ' })]).toEqual([guideOn('taper-1', { tab }).ja + LACKS.strength.ja + below, null]);
      checkNamed('端の強さ');
    }
    pick('大きく見る図', '放射パターン');
    pick('詳しい値', '強さ');
    checkNamed();
    expect(guide()).toBe(GUIDES['taper-1'].ja + below);
  });

  it.each(OPENINGS.map(([id]) => id))('%s: 端の強さを変えると、見どころが消え、解説に端の強さが出る。「100% に戻す」と、切り替えの実験のほかは、また出る（7.4、P55）', (id) => {
    show();
    choose(id);
    pick('詳しい値', '強さ');
    const first = guide();
    slide('端の強さ', 37);
    expect([guide(), paragraphs().length, spaced(region('解説').textContent!)]).toEqual([null, 2, expect.stringMatching(/端の強さ 37%|端の強さは、.*37%|2 つとも 37%/)]);
    press('100% に戻す');
    expect(guide()).toBe(id === 'switch-1' ? null : first);
    if (id !== 'switch-1') return;
    press('Reset');
    expect(guide()).toBe(first);
    slide('端の強さ', 37);
    press('◀ Step Back');
    expect(guide()).toContain(GUIDES[id].ja);
  });

  it('「近くの 1 点に集める」は、値の欄がほかのときだけ、欄の選び方を書く。強さの文と入れ替わる（要件 7.5）', () => {
    show();
    choose('focus-1');
    const below = `[${LACKS.below.ja}]`; // 幅 768 ピクセル未満の窓だけ
    expect(guide()).toBe(GUIDES['focus-1'].ja + below);
    for (const [name, tab] of [['値', 'values'], ['素子ごと', 'each'], ['切り替え', 'change'], ['周波数', 'freq'], ['強さ', 'edge']] as const) {
      pick('詳しい値', name);
      expect([guide(), screen.queryByRole('slider', { name: '集める距離' })]).toEqual([guideOn('focus-1', { tab }).ja + LACKS.gather.ja + below, null]);
      checkNamed('集める距離');
    }
    pick('大きく見る図', '放射パターン');
    pick('詳しい値', '集める');
    checkNamed();
    expect(guide()).toBe(GUIDES['focus-1'].ja + below);
  });

  it.each(OPENINGS.map(([id]) => id))('%s: 近くに集めると、見どころが消え、解説に集める距離が出る。「遠くに戻す」と、「正面を消す」と切り替えの実験のほかは、また出る（9.8、5A-08）', (id) => {
    show();
    choose(id);
    pick('詳しい値', '集める');
    const first = guide();
    if (id === 'cancel-1') press('目標の角度で決める'); // 位相差 180° では、集められない
    slide('集める距離', 7);
    expect([guide(), paragraphs().length, region('解説').querySelector('h2')!.textContent]).toEqual([null, 2, expect.stringContaining('7\u00a0波長先')]);
    press('遠くに戻す');
    expect(guide()).toBe(id === 'switch-1' || id === 'cancel-1' ? null : first);
    if (id === 'cancel-1') slide('位相差', 180);
    if (id === 'switch-1') press('Reset');
    expect(guide()).toBe(first);
    if (id === 'cancel-1') return;
    slide('集める距離', 7);
    press('◀ Step Back');
    expect(guide()).toBe(id === 'switch-1' ? first! + LACKS.period.ja : first); // Step Back では、1 区間は替わらない
  });

  it('送ったまま、見どころが出るか消えるか、実験が替わると、初めから見せる。同じ見どころの間は、そのまま', () => {
    show();
    choose('cancel-1');
    const pane = region('解説').querySelector<HTMLElement>('.scroll-pane')!;
    const after = (change: () => void): number => {
      pane.scrollTop = 30;
      change();
      return pane.scrollTop;
    };
    expect(after(() => press('Step ▶'))).toBe(30);
    expect(after(() => pick('大きく見る図', '放射パターン'))).toBe(30);
    expect(after(() => slide('見る向き', 10))).toBe(0); // 消えた
    expect(after(() => slide('見る向き', 11))).toBe(30);
    expect(after(() => slide('見る向き', 0))).toBe(0); // 出た
    expect(after(() => choose('front-1'))).toBe(0);
  });
});

function fireSelect(value: ExperimentId, name: string): void {
  fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } });
}
