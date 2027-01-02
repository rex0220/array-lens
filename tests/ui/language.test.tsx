import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { explain } from '../../src/explain';
import { type ExperimentId, EXPERIMENTS } from '../../src/samples';
import { TEXTS, tellStory } from '../../src/text';
import { unbroken } from '../../src/text/format';
import { GUIDES, LACKS, spaced } from '../guides';
import { button, choose, clock, isPressed, pass, press, region, show, slide, slider } from './page';
import { frame, isBooked, pictures } from './setup';

// 解説の欄と、2 つの言語（UI-08、設計書 4.11・4.16）

const [ja, en] = [TEXTS.ja, TEXTS.en];
const story = (name = ja.story.title): HTMLElement => region(name);
/** 題と 2 つの段落 */
const written = (name?: string): string[] => [story(name).querySelector('h2')!.textContent, ...[...story(name).querySelectorAll('p')].map((each) => each.textContent)];
/** 実験の初めの設定から離れた後の、いままでの解説 */
const expected = (id: string, language: 'ja' | 'en' = 'ja'): string[] => {
  const { title, paragraphs } = tellStory(explain(EXPERIMENTS.find((each) => each.id === id)!.state, 'beam'), TEXTS[language]);
  return [title, ...paragraphs].map(unbroken);
};
/** 実験の初めの設定のままのとき。題のすぐ下に見どころ、その次に 1 段落めだけ（UI-14） */
const opening = (id: ExperimentId, language: 'ja' | 'en' = 'ja'): string[] => {
  const [title, first] = expected(id, language).map(spaced);
  const place = id === 'wide-1' ? LACKS.folded : id === 'squint-1' || id === 'taper-1' || id === 'focus-1' ? LACKS.below : null; // 広い窓では、CSS で隠れる
  return [title!, `${GUIDES[id][language]}${place === null ? '' : TEXTS[language].gap + place[language]}`, first!];
};
const language = (): readonly [boolean, boolean, string] => [isPressed('日本語'), isPressed('English'), document.documentElement.lang];

describe('解説の欄（UI-08）', () => {
  it('実験、操作、見る向きに付いていく。Step Back で、元の文に戻る', () => {
    show();
    expect(written().map(spaced)).toEqual(opening('front-1'));
    for (const { id } of EXPERIMENTS) {
      choose(id);
      expect(written().map(spaced)).toEqual(opening(id));
    }
    choose('steer-30-1');
    slide('目標の角度', -20);
    expect(written()[0]).toContain('−20° でそろいます');
    press('◀ Step Back');
    expect(written().map(spaced)).toEqual(opening('steer-30-1'));
    slide('見る向き', 31);
    slide('見る向き', 30); // 同じ 30° でも、自分で選んだ向きなので、見どころは出ない
    expect(written()).toEqual(expected('steer-30-1'));
    press('矢印の足し算');
    press('消える向き');
    expect(written()[2]).toContain('元の所に戻ります');
    press('素子を足す');
    press('1 個から');
    expect(written()[0]).toBe('波を出しているのは、素子 1\u00a0個だけです');
  });

  it('切り替えの間は、文字の描き替えに合わせて進み、終わると、曲げている場面になる', () => {
    show();
    choose('switch-1');
    press('▶ Run');
    frame();
    pass(64);
    expect(written()[0]).toMatch(/^0\.\d\d\u00a0周期の間に|^1\.0\d\u00a0周期の間に/);
    press('⏸ Pause');
    expect(written()[0]).toContain(`${/切り替えから (\S+) 周期/.exec(clock())![1]!}\u00a0波長まで`);
    press('1 周期');
    for (let count = 0; count < 40 && clock().startsWith('切り替え'); count += 1) press('Step ▶');
    expect(written()).toEqual(expected('steer-30-1'));
  });

  it('場面が替わったら、初めから見せる。同じ場面で数だけが変わったら、送った所のまま', () => {
    show();
    choose('switch-1');
    const pane = story().querySelector<HTMLElement>('.scroll-pane')!;
    press('Step ▶');
    pane.scrollTop = 30;
    press('Step ▶');
    expect(pane.scrollTop).toBe(30);
    slide('目標の角度', 10);
    expect(pane.scrollTop).toBe(0);
  });
});

describe('言語を替える（UI-08）', () => {
  it('ブラウザーの言語で始まり、選ぶと、画面のすべての文が替わる。替えた言語は覚える', () => {
    show();
    expect(language()).toEqual([true, false, 'ja']);
    press('English');
    expect(language()).toEqual([false, true, 'en']);
    expect(written(en.story.title).map(spaced)).toEqual(opening('front-1', 'en'));
    for (const [id, tab] of EXPERIMENTS.flatMap((each) => Object.values(en.values.tabs).map((name) => [each.id, name] as const))) {
      choose(id);
      press(tab);
      for (const figure of Object.values(en.figures.titles)) {
        press(figure);
        frame(); // 図とその説明は、次の描き替えで替わる
        const shown = document.body.cloneNode(true) as HTMLElement;
        shown.querySelector('[lang=ja]')!.remove(); // 言語を選ぶボタンの名前だけは、その言語で書く
        expect(shown.innerHTML).not.toMatch(/[ぁ-んァ-ヶ一-龠、。（）]/);
        for (const each of shown.querySelectorAll('p')) expect(each.textContent).not.toMatch(/[a-z)°%]\.[A-Z]/); // 文と文の間が空いている
      }
    }
    expect(localStorage.getItem('array-lens-language')).toBe('en');
    expect(localStorage).toHaveLength(1); // 残すのは、これだけ
  });

  it('覚えた言語で始まる。知らない言語が残っていたら、ブラウザーの言語にする', () => {
    localStorage.setItem('array-lens-language', 'en');
    show();
    expect(language()).toEqual([false, true, 'en']);
  });
  it.each([['fr', 'fr', 'en'], [null, 'en-US', 'en'], ['toString', 'ja-JP', 'ja']])('覚えているもの %s、ブラウザーの言語 %s なら、%s', (saved, preferred, first) => {
    if (saved !== null) localStorage.setItem('array-lens-language', saved);
    vi.spyOn(navigator, 'language', 'get').mockReturnValue(preferred);
    show();
    expect(document.documentElement.lang).toBe(first);
  });

  it('localStorage が使えなくても、替えられる', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('使えない'); }, setItem: () => { throw new Error('使えない'); } });
    show();
    press('English');
    expect(written(en.story.title).map(spaced)).toEqual(opening('front-1', 'en'));
  });

  it('動いている間に替えても、状態・記録・見え方・動きが変わらず、進み続ける', () => {
    /** 途中で言語を 2 回替えるかどうかだけが違う、同じ操作 */
    const play = (isChanging: boolean): readonly unknown[] => {
      show();
      choose('switch-1');
      press('放射パターン');
      press('消える向き');
      press('1/2');
      press('▶ Run');
      frame();
      pass(40);
      if (isChanging) {
        const drawn = pictures.length;
        press('English');
        expect([isBooked(), button('⏸ Pause').textContent]).toEqual([true, '⏸ Pause']);
        pass(10);
        expect(pictures.length).toBeGreaterThan(drawn);
        expect([isPressed(en.figures.titles.pattern), isPressed(en.looks.names.zero), isPressed('1/2')]).toEqual([true, true, true]);
        press('日本語');
      } else pass(10);
      pass(14);
      press('⏸ Pause');
      const seen = [clock(), written(), slider('見る向き').value, pictures.at(-1)];
      press('◀ Step Back');
      const back = [clock(), button('◀ Step Back').getAttribute('aria-disabled')];
      document.body.innerHTML = '';
      return [...seen, ...back];
    };
    const plain = play(false);
    expect(plain[5]).toBe('true'); // 記録は、1 回の Run で 1 件
    expect(play(true)).toEqual(plain);
  });

  it('言語のボタンは、その言語の名前で読み上げる', () => {
    show();
    const group = screen.getByRole('group', { name: '言語' });
    expect(within(group).getAllByRole('button').map((each) => [each.textContent, each.getAttribute('aria-label'), each.lang])).toEqual([['JA', '日本語', 'ja'], ['EN', 'English', 'en']]);
    fireEvent.click(within(group).getByRole('button', { name: 'English' }));
    expect(screen.getByRole('group', { name: 'Language' })).toBeTruthy();
  });
});
