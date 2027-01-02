import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EXPERIMENTS } from '../../src/samples';
import { LANGUAGES, type Language, TEXTS } from '../../src/text';
import type * as help from '../../src/text/help';
import { HELP_TABS, HELP_TEXTS, helpParts, type HelpSection, type HelpTab, README_URLS } from '../../src/text/help';
import { HelpDialog } from '../../src/ui/panels/HelpDialog';
import { GUIDES, spaced } from '../guides';
import { background, button, choose, clock, dialog, dialogOrNull, figure, goTo, hold, isOff, isPressed, meters, openHelp, parts, pass, press, pressEscape, region, release, show, slide, slider, written } from './page';
import { deliverClose, frame, isBooked, pictures } from './setup';

// 使い方の案内のボタンとダイアログ（HLP-01〜04、docs/architecture.md 4.14）。文は tests/help.test.ts。

// 描き直した回数を数えるために、印を読む関数に見張りを付ける
vi.mock('../../src/text/help', async (original) => {
  const actual = await original<typeof help>();
  return { ...actual, helpParts: vi.fn(actual.helpParts) };
});

const BOTH = Object.keys(LANGUAGES) as Language[];
const plain = (text: string): string => text.replace(/[[\]]/g, '');
/** `[ ]` の中の名前。helpParts は、見張りを付けてあるので使わない */
const namesIn = (text: string): readonly string[] => [...text.matchAll(/\[([^\]]+)\]/g)].map(([, name]) => name!);
const content = (): HTMLElement => within(dialog()).getByRole('tabpanel');
const tab = (id: HelpTab, language: Language = 'ja'): HTMLElement => within(dialog()).getByRole('tab', { name: HELP_TEXTS[language].tabs[id] });
const chosen = (): string => within(dialog()).getByRole('tab', { selected: true }).textContent;
function scrollTo(top: number): void {
  content().scrollTop = top;
  fireEvent.scroll(content());
}
/** 選んだタブと、送った量 */
const reading = (): readonly [string, number] => [chosen(), content().scrollTop];
/** 案内の「閉じる」のボタン。× と、下の「閉じる」 */
const closers = (): readonly HTMLElement[] => within(dialog()).getAllByRole('button', { name: '閉じる' });
const J = HELP_TEXTS.ja.tabs;

const RECT = new DOMRect(100, 50, 400, 300);
beforeEach(() => {
  history.replaceState(null, '', '/');
  vi.spyOn(HTMLDialogElement.prototype, 'getBoundingClientRect').mockReturnValue(RECT);
  vi.spyOn(HTMLDialogElement.prototype, 'showModal');
});

/** 英語に替える。言語のボタンの名前は、その言語で書いてある */
const speak = (language: Language): void => {
  if (language === 'en') press('English');
};

describe('`?` のボタンと中身（HLP-01・02）', () => {
  it.each(BOTH)('%s: 題名の行の最後にあり、初めは閉じている。押すと、辞書の文が、漏れなく順に出る', (language) => {
    show();
    speak(language);
    const texts = HELP_TEXTS[language];
    const mark = button(texts.open);
    expect([mark.textContent, mark.title, mark.getAttribute('aria-haspopup'), mark.closest('header') !== null, mark.nextElementSibling, mark.parentElement?.nextElementSibling]).toEqual(['?', texts.open, 'dialog', true, null, null]);
    pass(200, 100);
    expect(dialogOrNull()).toBeNull(); // 待っても、自動では開かない

    openHelp(texts.open);
    // 後ろを操作できない開き方で、1 回だけ（StrictMode が、処理を 2 回行っても）
    expect(vi.mocked(HTMLDialogElement.prototype.showModal).mock.contexts).toEqual([dialog()]);
    expect(within(dialog()).getByRole('heading', { level: 2 }).id).toBe(dialog().getAttribute('aria-labelledby'));
    expect(within(dialog()).getAllByRole('tab').map(({ textContent }) => textContent)).toEqual(HELP_TABS.map((id) => texts.tabs[id]));
    expect(document.activeElement).toBe(tab('start', language));
    expect(within(dialog()).getByRole('tablist').getAttribute('aria-label')).toBe(texts.tabList);
    // 手順は、印を消しても並びとして読まれるように役割を書き、番号は二重に読ませない
    const steps = content().querySelector('ol')!;
    expect([steps.getAttribute('role'), [...steps.querySelectorAll('li > span')].map((each) => each.getAttribute('aria-hidden'))]).toEqual(['list', texts.start.steps.map(() => 'true')]);

    const told = (sections: readonly HelpSection[]): readonly string[] => sections.flatMap(({ heading, lead = '', rows, note = '' }) => [heading, lead, ...rows.flat(), note]);
    const { start } = texts;
    for (const id of HELP_TABS) {
      fireEvent.click(tab(id, language));
      const text = id === 'start' ? [start.intro, start.before, ...start.steps.flatMap(([action, result], i) => [`${i + 1}`, action, result]), ...start.notes, ...told([start.experiments])] : told(texts[id]);
      expect(content().textContent).toBe(text.map(plain).join(''));
    }
    // 続きの段落は、1 つずつ分かれる（8.3）
    fireEvent.click(tab('uses', language));
    expect([...content().querySelectorAll('dd p')].map(({ textContent }) => textContent)).toEqual(texts.uses.flatMap(({ rows }) => rows.flatMap(([, , ...more]) => more.map(plain))));
    // 断りは、並びの前
    expect([...content().querySelectorAll('section')].map((each) => each.querySelector('dl')!.previousElementSibling?.textContent)).toEqual(texts.uses.map(({ heading, lead }) => lead ?? heading));
    // 印の付いた名前だけが、目立つ
    fireEvent.click(tab('screen', language));
    const names = JSON.stringify(texts.screen).match(/\[[^[\]"{}]+\]/g)!.map(plain);
    expect([...content().querySelectorAll('strong')].map(({ textContent }) => textContent)).toEqual(names);
    const link = within(dialog()).getByRole('link');
    expect(link).toMatchObject({ href: README_URLS[language], target: '_blank', rel: 'noopener noreferrer', textContent: `${texts.readme} ${texts.newTab}` });
  });

  it.each(BOTH)('%s: 案内に書いた名前が、どれも、本当に画面に出る（HLP-04）', (language) => {
    const t = TEXTS[language];
    const seen = new Set<string>();
    const look = (): void => {
      for (const each of document.querySelectorAll('body *')) {
        for (const text of [each.textContent, each.getAttribute('aria-label') ?? '', ...[...each.childNodes].map(({ textContent }) => textContent ?? '')]) seen.add(text.replaceAll('\u00a0', ' ').trim());
      }
    };
    show();
    speak(language);
    look();
    press(t.controls.run);
    look();
    press(t.controls.pause);
    for (const { id } of EXPERIMENTS) {
      choose(id);
      for (const name of [...Object.values(t.figures.titles), ...Object.values(t.values.tabs)]) {
        press(name);
        look();
      }
    }
    // 足した波が 0 になる向き、折り返す前の位相差、素子を一部だけ出したときのボタン、眺める
    choose('steer-30-1');
    press(t.figures.titles.arrows);
    press(t.looks.names.zero);
    press(t.values.tabs.values);
    slide(t.sliders.spacing, 1.2);
    look();
    press(t.controls.units.element);
    press(t.controls.one);
    press(t.values.tabs.change);
    look();
    press(t.figures.titles.wave);
    press(t.gaze.open);
    look();
    fireEvent.click(within(dialog()).getByRole('button'));
    // 集める点の印。図の中と、図の外
    choose('focus-1');
    for (const [angle, distance] of [[0, 8], [60, 20]] as const) {
      slide(t.sliders.angle, angle);
      slide(t.focus.slider, distance);
      pass(1); // 図は、次の描き替えで替わる
      look();
    }
    const names = new Set(JSON.stringify(HELP_TEXTS[language]).match(/\[[^[\]"{}]+\]/g)!.map(plain));
    expect(names.size).toBeGreaterThan(60);
    expect([...names].filter((name) => !seen.has(name))).toEqual([]);
  });
});

describe('閉じる（HLP-01・03）', () => {
  type Point = readonly [x: number, y: number];
  const OUTSIDE: Point = [RECT.left - 10, 200];
  const INSIDE: Point = [300, 200];
  const at = ([x]: Point): Element => (x < RECT.left ? dialog() : content());
  /** 押して、離す。クリックは、押した所と離した所の、両方を含む要素に届く。captured は、指とペン: 離した出来事が、押した所の要素に届く */
  const drag = (from: Point, to: Point, captured = false, isPrimary = true): void => {
    const [down, up] = [at(from), at(to)];
    fireEvent.pointerDown(down, { isPrimary, clientX: from[0], clientY: from[1] });
    fireEvent.pointerUp(captured ? down : up, { isPrimary, clientX: to[0], clientY: to[1] });
    fireEvent.click(down === up ? down : dialog(), { clientX: to[0], clientY: to[1] });
  };
  const ways: readonly (readonly [string, () => void])[] = [
    ['×', () => fireEvent.click(closers()[0]!)],
    ['「閉じる」', () => fireEvent.click(closers()[1]!)],
    ['案内の外を押すこと', () => drag(OUTSIDE, OUTSIDE)],
    ['Esc', pressEscape],
    [
      'cancel の無い閉じ方',
      () => {
        dialog().close();
        deliverClose();
      },
    ],
  ];

  it.each(ways)('%s で閉じ、`?` にフォーカスが戻る。もう一度開ける', (_, close) => {
    show();
    openHelp();
    expect(closers().map(({ textContent }) => textContent)).toEqual(['×', '閉じる']);
    // 開いている間、後ろにはフォーカスを移せない。閉じてから、画面を送らずに戻す
    const mark = button('使い方');
    const seen: boolean[] = [];
    mark.addEventListener('focus', () => seen.push(dialogOrNull()?.open === true));
    const focus = vi.spyOn(mark, 'focus');
    for (let count = 0; count < 2; count += 1) {
      close();
      expect(dialogOrNull()).toBeNull();
      expect(document.activeElement).toBe(button('使い方'));
      expect(openHelp().open).toBe(true);
      deliverClose(); // 前のダイアログの close が後から届いても、いまの案内は開いたまま
      expect(dialogOrNull()).not.toBeNull();
    }
    expect([seen, focus.mock.calls]).toEqual([[false, false], [[{ preventScroll: true }], [{ preventScroll: true }]]]);
  });

  it('中で押して外で離しても、外で押して中で離しても、中のクリックでも、閉じない（指でも）', () => {
    show();
    const element = openHelp();
    for (const captured of [false, true]) {
      for (const [from, to] of [[INSIDE, OUTSIDE], [OUTSIDE, INSIDE], [INSIDE, INSIDE]] as const) drag(from, to, captured);
      expect([captured, element.open, dialogOrNull()]).toEqual([captured, true, element]);
    }
    // 中を押している間に、2 本目の指が外に触れても、初めの指だけで決める
    fireEvent.pointerDown(content(), { isPrimary: true, clientX: INSIDE[0], clientY: INSIDE[1] });
    drag(OUTSIDE, OUTSIDE, false, false);
    expect(dialogOrNull()).toBe(element);
    // クリックにならない押し方（右のボタンなど）を外でした後に、キーでタブを選んでも、閉じない
    fireEvent.pointerDown(element, { isPrimary: true, button: 2, clientX: OUTSIDE[0], clientY: OUTSIDE[1] });
    fireEvent.pointerUp(element, { isPrimary: true, button: 2, clientX: OUTSIDE[0], clientY: OUTSIDE[1] });
    fireEvent.click(tab('about'), { detail: 0 });
    expect([dialogOrNull(), chosen()]).toEqual([element, J.about]);
    // 外を押している間に、2 本目の指が中に触れても、初めの指だけで決める
    fireEvent.pointerDown(element, { isPrimary: true, clientX: OUTSIDE[0], clientY: OUTSIDE[1] });
    fireEvent.pointerDown(content(), { isPrimary: false, clientX: INSIDE[0], clientY: INSIDE[1] });
    fireEvent.pointerUp(content(), { isPrimary: false, clientX: INSIDE[0], clientY: INSIDE[1] });
    fireEvent.pointerUp(element, { isPrimary: true, clientX: OUTSIDE[0], clientY: OUTSIDE[1] });
    fireEvent.click(element);
    expect(dialogOrNull()).toBeNull();
    openHelp();
    drag(OUTSIDE, OUTSIDE, true);
    expect(dialogOrNull()).toBeNull();
  });

  it('上・下・左・右のどの外側でも閉じる。四角の端の中では閉じない', () => {
    show();
    openHelp();
    const click = (x: number, y: number): void => {
      fireEvent.pointerDown(dialog(), { isPrimary: true, clientX: x, clientY: y });
      fireEvent.pointerUp(dialog(), { isPrimary: true, clientX: x, clientY: y });
      fireEvent.click(dialog());
    };
    for (const [x, y] of [[100, 50], [499, 349]] as const) click(x, y);
    expect(dialogOrNull()).not.toBeNull();
    for (const [x, y] of [[99, 200], [500, 200], [300, 49], [300, 350]] as const) {
      click(x, y);
      expect([x, y, dialogOrNull()]).toEqual([x, y, null]);
      openHelp();
    }
  });

  it('閉じた知らせは 1 回だけ。送った直後で、scroll がまだ届いていなくても、いまの位置を渡す', () => {
    const onClose = vi.fn();
    render(<StrictMode><HelpDialog language="ja" start={{ tab: 'about', top: 30 }} onClose={onClose} /></StrictMode>);
    expect(reading()).toEqual([J.about, 30]);
    content().scrollTop = 194;
    pressEscape();
    deliverClose();
    expect(onClose.mock.calls).toEqual([[{ tab: 'about', top: 194 }]]);
  });
});

describe('タブと、読んでいた位置（HLP-03）', () => {
  it('← → Home End で替わり、フォーカスも移る。ほかのキーと一緒なら、何もしない', () => {
    show();
    openHelp();
    const names = HELP_TABS.map((id) => J[id]);
    for (const [key, index] of [['ArrowLeft', 5], ['ArrowRight', 0], ['ArrowRight', 1], ['End', 5], ['ArrowLeft', 4], ['ArrowLeft', 3], ['Home', 0]] as const) {
      expect([key, fireEvent.keyDown(document.activeElement!, { key })]).toEqual([key, false]);
      expect([key, chosen(), document.activeElement?.textContent]).toEqual([key, names[index], names[index]]);
      expect(within(dialog()).getAllByRole('tab').map(({ tabIndex }) => tabIndex)).toEqual(names.map((_, i) => (i === index ? 0 : -1)));
      const current = tab(HELP_TABS[index]!);
      expect([content().getAttribute('aria-labelledby'), current.getAttribute('aria-controls'), content().tabIndex]).toEqual([current.id, content().id, 0]);
    }
    for (const more of [{ ctrlKey: true }, { altKey: true }, { shiftKey: true }, { metaKey: true }, { key: 'ArrowDown' }]) expect(fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight', ...more })).toBe(true);
    expect(chosen()).toBe(names[0]);
    // クリックではフォーカスが移らないブラウザーでも、続けてキーで替えられる
    fireEvent.click(tab('moving'));
    expect(document.activeElement).toBe(tab('moving'));
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(chosen()).toBe(J.words);
  });

  it('閉じて開くと、同じタブの同じ位置。タブか言語を替えると頭から', () => {
    show();
    openHelp();
    fireEvent.click(tab('words'));
    scrollTo(120);
    for (let count = 0; count < 2; count += 1) {
      pressEscape();
      openHelp();
      expect(reading()).toEqual([J.words, 120]);
      expect(document.activeElement).toBe(tab('words'));
    }
    fireEvent.click(tab('words')); // 同じタブを押しても、動かない
    expect(reading()).toEqual([J.words, 120]);
    fireEvent.click(tab('about'));
    expect(reading()).toEqual([J.about, 0]);
    // 替えたすぐ後に、cancel の無い閉じ方をしても、前のタブの位置を覚えない
    dialog().close();
    deliverClose();
    openHelp();
    expect(reading()).toEqual([J.about, 0]);
    scrollTo(90);
    pressEscape();
    press('English');
    openHelp(HELP_TEXTS.en.open);
    expect(reading()).toEqual([HELP_TEXTS.en.tabs.about, 0]);
    pressEscape();
    press('日本語');
    openHelp();
    expect(reading()).toEqual([J.about, 0]);
    // 案内を開かずに、言語を替えて戻したとき（1H-05）
    scrollTo(70);
    pressEscape();
    press('English');
    press('日本語');
    openHelp();
    expect(reading()).toEqual([J.about, 0]);
  });

  it('cancel の無い閉じ方でも、送っていた位置を覚える', () => {
    show();
    openHelp();
    scrollTo(90);
    fireEvent.click(tab('start')); // 同じタブを押しても、忘れない
    const panel = content();
    dialog().close();
    panel.scrollTop = 0; // 閉じた後は 0 と読める。送ったことの知らせが、その後に届いても、忘れない
    fireEvent.scroll(panel);
    deliverClose();
    openHelp();
    expect(reading()).toEqual([J.start, 90]);
  });
});

describe('状態・記録・動きを変えない（HLP-03）', () => {
  /** 案内を開き、読み、閉じ、また開いて閉じる。何回目の描き替えの前にするか */
  const using: Readonly<Record<number, () => void>> = {
    3: () => void openHelp(),
    5: () => fireEvent.click(tab('moving')),
    7: () => scrollTo(70),
    9: () => void fireEvent.keyDown(document.activeElement!, { key: 'End' }),
    14: pressEscape,
    15: deliverClose,
    18: () => void openHelp(),
    24: () => fireEvent.click(closers()[1]!),
  };
  interface Scene {
    /** 案内を使う前の操作 */
    readonly before: () => void;
    /** 使った後の操作。1 つごとに、画面を比べる */
    readonly after: readonly (() => void)[];
    /** 案内を使い終わっても、まだ動いているか */
    readonly moving?: boolean;
    /** 少なくともいくつの違う画面が出るか */
    readonly least: number;
  }
  const pushed = (name: string) => (): void => press(name);
  const scenes: Readonly<Record<string, Scene>> = {
    '止まって、進めた所にいる': {
      least: 5,
      before: () => {
        choose('steer-30-1');
        for (const name of ['矢印の足し算', '消える向き', '素子ごと', '素子を足す', '1 個から', 'Step ▶', 'Step ▶']) press(name);
      },
      after: ['◀ Step Back', 'Step ▶', 'Step ▶', 'Reset'].map(pushed),
    },
    動いている間: {
      moving: true,
      least: 20,
      before: pushed('▶ Run'),
      after: [pushed('⏸ Pause'), pushed('◀ Step Back')],
    },
    'ゆっくり、切り替えて動かしている間': {
      moving: true,
      least: 8,
      before: () => {
        for (const name of ['切り替え', '1/4', '切り替えて動かす']) press(name);
      },
      after: [pushed('⏸ Pause'), pushed('◀ Step Back'), pushed('Step ▶')],
    },
    'つまみを、押したまま動かした途中': {
      least: 3,
      before: () => {
        hold('間隔');
        slide('間隔', 0.8);
      },
      after: [() => slide('間隔', 0.9), () => release(), pushed('◀ Step Back')],
    },
  };
  /** どの描き替えでも、案内のほかの画面と、波の絵を書き留める */
  const play = ({ before, after, moving = false }: Scene, helped: boolean): readonly string[] => {
    show();
    before();
    const seen: string[] = [];
    const look = (): void => void seen.push(`${pictures.at(-1)!.reduce((sum, value, i) => (sum * 31 + value + i) % 1_000_003, 7)} ${background()}`);
    look();
    for (let count = 0; count < 30; count += 1) {
      if (helped) using[count]?.();
      frame();
      look();
    }
    expect([dialogOrNull(), isBooked()]).toEqual([null, moving]);
    for (const operate of after) {
      operate();
      look();
    }
    cleanup();
    return seen;
  };

  it.each(Object.entries(scenes))('%s: 案内を使っても、使わないときと、どの描き替えでも同じ画面になる', (_, scene) => {
    const without = play(scene, false);
    const withHelp = play(scene, true);
    expect(new Set(without).size).toBeGreaterThanOrEqual(scene.least);
    // 画面は長いので、違った所の番号だけを出す
    expect(withHelp.flatMap((each, i) => (each === without[i] ? [] : [i]))).toEqual([]);
    expect(withHelp).toHaveLength(without.length);
  });

  it('動いている間、後ろは描き直され、案内は描き直されない', () => {
    show();
    press('▶ Run');
    openHelp();
    frame();
    const drawn = vi.mocked(helpParts);
    drawn.mockClear();
    const [before, count] = [clock(), pictures.length];
    pass(30);
    expect([clock() === before, pictures.length - count, drawn.mock.calls.length]).toEqual([false, 30, 0]);
    fireEvent.click(tab('about'));
    expect(drawn).toHaveBeenCalled();
  });

  it('開いたまま、アドレスの `#` の後ろが替わると、後ろの画面だけが替わる。読めない URL の知らせも、後ろに出る', () => {
    show();
    openHelp();
    fireEvent.click(tab('screen'));
    scrollTo(80);
    goTo('v=1&e=wide-1&n=4&d=1.2&a=0&on=4&t=0');
    expect([meters()['ビームの幅'], dialog().open, ...reading()]).toEqual(['10.9°', true, J.screen, 80]);
    goTo('v=9');
    expect([document.querySelector('.notice') !== null, meters()['ビームの幅'], dialog().open, ...reading()]).toEqual([true, '10.9°', true, J.screen, 80]);
  });
});

describe('手順（HLP-04）', () => {
  /** 手順を始める前の画面。isChosen は、もう「30° に曲げる」を選んでいて、手順の前に書いたとおり、ほかの実験を一度選ぶもの */
  interface Start {
    readonly reach: (language: Language) => void;
    readonly isChosen?: boolean;
  }
  const starts: Readonly<Record<string, Start>> = {
    開いたばかり: { reach: () => {} },
    'ほかの実験で、図・見せ方・見る向き・1 区間・値の欄・速さを変え、動かしている': {
      reach: (language) => {
        const t = TEXTS[language];
        choose('wide-1');
        slide(t.sliders.look, -40);
        for (const name of [t.wave.shows.mean, t.figures.titles.pattern, t.controls.units.element, t.controls.one, t.values.tabs.each, t.controls.speeds[0.25], t.controls.run]) press(name);
        pass(20);
      },
    },
    '「30° に曲げる」を選んで、設定を変えた後': {
      isChosen: true,
      reach: (language) => {
        const t = TEXTS[language];
        choose('steer-30-1');
        slide(t.sliders.spacing, 1.1);
        slide(t.sliders.elements, 5);
        press(t.figures.titles.arrows);
        press(t.looks.names.side);
      },
    },
    '「30° に曲げる」の共有 URL から開いた': { isChosen: true, reach: () => goTo('v=1&e=steer-30-1&n=6&d=0.7&p=-40&on=3&t=11&look=20&fig=pattern&show=mean&tab=change&unit=element') },
  };
  const cases = BOTH.flatMap((language) => Object.entries(starts).map(([name, start]) => [language, name, start] as const));

  it.each(cases)('%s、%s: 書いたとおりに押すと、書いたとおりになる', (language, _, { reach, isChosen = false }) => {
    const T = TEXTS[language];
    const { controls: c, figures: { titles }, looks: { names: looks }, sliders } = T;
    const { before: ready, steps } = HELP_TEXTS[language].start;
    show();
    speak(language);
    reach(language);
    expect(namesIn(ready)).toEqual([T.experiments['steer-30-1']]);
    if (isChosen) choose('switch-1');

    const meter = (name: string): string => meters(T.meters.title)[name]!.replaceAll('\u00a0', ' ');
    const story = (): string => region(T.story.title).textContent.replaceAll('\u00a0', ' ');
    const time = (): string => within(region(c.title)).getByText(/周期$|periods/, { selector: 'p' }).textContent;
    /** いま大きく見ている図 */
    const large = (): string => Object.values(titles).find((name) => isPressed(name))!;
    /** 手順 n の文に、押すものと、画面に出たものが、書いてある */
    const says = (n: number, ...words: readonly string[]): void => {
      for (const word of words) expect(plain(steps[n - 1]!.join(' ')), `手順 ${n}`).toContain(word);
    };
    /** 手順 n の文に、押したものだけが、押した順に書いてある（1H-03、1J-03）。labels は、押さずに読む名前 */
    const tells = (n: number, pressed: readonly string[], labels: readonly string[] = []): void => {
      const named = namesIn(steps[n - 1]![0]);
      expect(named.filter((name) => !labels.includes(name)), `手順 ${n}`).toEqual(pressed);
      expect(named.filter((name) => labels.includes(name)).sort(), `手順 ${n}`).toEqual([...labels].sort());
    };
    /** 手順 n の文の回数だけ、`Step` を押す。1 回ごとに each を呼ぶ */
    const go = (n: number, each: () => void = () => {}): void => {
      const count = Number(/ (\d+) (?:回|times)/.exec(steps[n - 1]![0])![1]);
      expect(count).toBeGreaterThan(1);
      for (let i = 0; i < count; i += 1) {
        press(c.step);
        each();
      }
    };
    const actives = (): string => written(sliders.active);

    // 1。30° に曲げる
    choose('steer-30-1');
    pass(1); // 変えた後の、1 回の描き替え
    expect([meter(T.meters.beam), meter(T.meters.phase), actives(), isBooked(), large(), isPressed(T.wave.shows.wave), isPressed(c.units.element)]).toEqual(['+30°', '+90°', '8/8', false, titles.wave, true, true]);
    says(1, T.experiment, '90°', '30°');
    tells(1, [T.experiments['steer-30-1']], [T.experiment]);

    // 2〜4。1 個から足していく。戻して、進める
    press(c.one);
    expect([actives(), meter(T.meters.beam)]).toEqual(['1/8', T.none]);
    tells(2, [c.one]);
    says(2, c.unit, c.units.element, c.step, T.meters.title, T.meters.beam, T.none);
    const widths: string[] = [];
    go(3, () => widths.push(meter(T.meters.width)));
    expect([actives(), isOff(c.step), widths.map(parseFloat)]).toEqual(['8/8', true, widths.map(parseFloat).sort((a, b) => b - a)]);
    tells(3, [c.step]);
    says(3, T.meters.width, widths[0]!, widths[2]!, widths[6]!);
    const whole = background();
    press(c.stepBack);
    expect(actives()).toBe('7/8');
    press(c.step);
    expect(background()).toBe(whole);
    tells(4, [c.stepBack, c.step]);

    // 5〜6。矢印がまっすぐ並び、輪になって閉じる
    press(titles.arrows);
    press(looks.beam);
    expect([large(), parts('arrow', titles.arrows).length, meter(T.meters.look)]).toEqual([titles.arrows, 8, '0.0 dB']);
    expect(story()).toContain(language === 'ja' ? '矢印がまっすぐ並びます' : 'the arrows line up straight');
    tells(5, [titles.arrows, looks.beam]);
    press(looks.zero);
    expect([meter(T.meters.look), written(sliders.look)]).toEqual([T.zero, '+14.5°']);
    expect(story()).toContain(language === 'ja' ? '矢印が 45° ずつ回って、元の所に戻ります。波が打ち消し合って、消えます' : 'each arrow turns by 45°, and the chain comes back to where it started. The waves cancel out');
    tells(6, [looks.zero]);
    says(6, T.zero, '14.5°', '45°');

    // 7。つまみを 45° まで動かす
    press(titles.pattern);
    hold(sliders.angle);
    for (const angle of [33, 40, 45]) slide(sliders.angle, angle);
    release();
    expect([large(), meter(T.meters.beam), meter(T.meters.phase)]).toEqual([titles.pattern, '+45°', '+127.3°']);
    tells(7, [titles.pattern, sliders.angle]);
    says(7, '+45°', T.meters.phase, '127.3°');

    // 8。切り替えの途中で止めると、点線が出る
    choose('switch-1');
    expect([large(), parts('front', titles.wave)]).toEqual([titles.wave, []]);
    press(c.run);
    pass(isPressed(c.speeds[0.25]) ? 161 : 41, 100); // 4 周期。初めの 1 回は、時刻を覚えるだけ
    expect(parts('front', titles.wave)).toEqual([]);
    press(c.pause);
    pass(1); // 図は、次の描き替えで替わる
    expect([parts('front', titles.wave).length > 0, time()]).toEqual([true, expect.stringContaining('4.00')]);
    expect(story()).toContain(language === 'ja' ? 'まだ、正面（0°）へ進んでいます' : 'still heading straight ahead (0°)');
    tells(8, [T.experiments['switch-1'], c.run, c.pause], [T.experiment]);
    says(8, titles.wave);

    // 9。1 周期ずつ、8 周期後まで
    press(c.reset);
    expect([isPressed(c.units.period), large()]).toEqual([true, titles.wave]);
    const times: number[] = [];
    go(9, () => times.push(parseFloat(/[\d.]+/.exec(time())![0])));
    expect(times).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(story()).toMatch(/8\.00 (?:波長まで|wavelengths)/);
    tells(9, [c.reset, c.step]);
    says(9, c.unit, c.units.period);

    // 10。眺めて、戻る
    const left = background();
    press(T.gaze.open);
    expect(dialog().textContent).toContain(T.gaze.beam(''));
    fireEvent.click(within(dialog()).getByRole('button', { name: T.gaze.back }));
    expect([dialogOrNull(), background() === left, figure(titles.wave) !== null, slider(sliders.angle).value]).toEqual([null, true, true, '30']);
    tells(10, [T.gaze.open]);
    says(10, T.gaze.back);
  });
});

describe('「使われる所」の、試す実験（HLP-04・07、TST-07、設計書 8.4）', () => {
  it.each(BOTH)('%s: 書いてあるものだけを、書いてある順に動かすと、書いたとおりになる', (language) => {
    const T = TEXTS[language];
    const { controls: c, experiments, meters: M, sliders } = T;
    const [real, problems] = HELP_TEXTS[language].uses as readonly [HelpSection, HelpSection];
    const attempts = [...real.rows, ...problems.rows].map((row) => row.at(-1)!);
    expect(attempts).toHaveLength(9);
    show();
    speak(language);
    const meter = (name: string): string => meters(M.title)[name]!.replaceAll('\u00a0', ' ');
    /** n 番めの文の名前が、動かすものと、その結果を読む所だけで、順も同じ。文に、画面に出た値がある */
    const tells = (n: number, used: readonly string[], ...words: readonly string[]): void => {
      expect(namesIn(attempts[n]!), `試す実験 ${n + 1}`).toEqual(used);
      for (const word of words) expect(attempts[n], `試す実験 ${n + 1}`).toContain(word);
    };
    const actives = (): string => written(sliders.active);

    // 基地局。動かし続けると、切り替えが終わる。素子の数と間隔は、そのまま
    choose('switch-1');
    const still = [written(sliders.elements), written(sliders.spacing), actives()];
    expect(meter(M.beam)).toBe('0° → +30°');
    press(c.run);
    for (let i = 0; i < 2000 && meter(M.beam) !== '+30°'; i += 1) pass(1, 100);
    expect([meter(M.beam), written(sliders.elements), written(sliders.spacing), actives()]).toEqual(['+30°', ...still]);
    tells(0, [experiments['switch-1'], c.run]);
    press(c.pause);

    // 衛星。幅が広がり、強さは変わらず、別の向きのビームは出ない
    choose('steer-30-1');
    const [narrow, level] = [meter(M.width), meter(M.look)];
    slide(sliders.angle, 45);
    expect([written(sliders.angle), meter(M.beam), meter(M.look), meter(M.grating)]).toEqual(['+45°', '+45°', level, T.none]);
    tells(1, [experiments['steer-30-1'], sliders.angle, M.width], '+45°', narrow, meter(M.width));

    // 気象レーダーと、超音波診断。向きが付いてくる
    for (const [n, from, to] of [[2, 0, 45], [3, -45, 45]] as const) {
      choose('wide-1');
      choose('front-1');
      const ends = [from, to].map((angle) => {
        slide(sliders.angle, angle);
        expect([meter(M.beam), meter(M.grating)]).toEqual([written(sliders.angle), T.none]);
        return written(sliders.angle);
      });
      if (n === 2) tells(n, [experiments['front-1'], sliders.angle], ...ends);
      else for (const end of ends) expect(attempts[n]).toContain(end);
    }
    // 続けて、近くに集める。右の端の「遠く」から左へ動かすと、集める点で強くなり、横に細くなっていく
    choose('focus-1');
    expect([written(T.focus.slider), slider(T.focus.slider).value, slider(T.focus.slider).max]).toEqual([T.far, '21', '21']);
    const rows = (): readonly (readonly string[])[] => within(region(T.values.title)).getAllByRole('row').slice(1).map((row) => [...row.children].map((cell) => cell.textContent!.replaceAll('\u00a0', ' ')));
    const sizes = [16, 12, 8, 4].map((distance) => {
      slide(T.focus.slider, distance);
      const [spot, , across] = rows() as [string[], string[], string[]];
      expect([spot[0], parseFloat(spot[1]!.replace('−', '-')) < -1, spot[2]]).toEqual([T.focus.spot, true, '0.0 dB']);
      return parseFloat(across[1]!);
    });
    expect(sizes.every((each, i) => i === 0 || each < sizes[i - 1]!)).toBe(true);
    tells(3, [experiments['front-1'], sliders.angle, experiments['focus-1'], T.focus.slider, T.far]);

    // 困ること。実験を選ぶだけのものは、その先を、画面の見どころが言う
    for (const [n, id] of [[4, 'wide-1'], [5, 'taper-1'], [7, 'squint-1'], [8, 'cancel-1']] as const) {
      choose(id);
      expect(spaced(region(T.story.title).querySelector('[data-part="guide"]')!.textContent).replaceAll('\u2060', '')).toContain(GUIDES[id][language]);
      tells(n, [experiments[id]]);
    }
    choose('steer-30-1');
    press(c.one);
    expect([actives(), meter(M.width)]).toEqual(['1/8', T.unsure]);
    const widths: number[] = [];
    for (let count = 2; count <= 8; count += 1) {
      press(c.step);
      expect(actives()).toBe(`${count}/8`);
      widths.push(parseFloat(meter(M.width)));
    }
    expect([isOff(c.step), widths]).toEqual([true, [...new Set(widths)].sort((a, b) => b - a)]);
    tells(6, [experiments['steer-30-1'], c.one, c.step]);
  });
});
