import { describe, expect, it } from 'vitest';
import { arrowsAt, currentOf, decibelsOf, emissionsOf, endOfSwitch, fieldAt, leadsOf, openSession, play, phaseOf, RANGES, type Reading, readingOf, type Setting, shiftsOf, spotAt, type State, step as stepIn, strengthsOf, TICKS_PER_PERIOD, VIEW } from '../src/engine';
import { explain, gapOf, gatherOf, isAlmostZero, seenOf } from '../src/explain';
import { type ExperimentId, EXPERIMENTS } from '../src/samples';
import { openingOf } from '../src/share/experiments';
import { FIGURES } from '../src/share/view';
import { LANGUAGES, type Language, TEXTS, tellStory } from '../src/text';
import * as f from '../src/text/format';
import { HELP_TABS, HELP_TEXTS, helpParts, type HelpSection, type HelpTexts, README_URLS } from '../src/text/help';
import { gazeAt } from '../src/ui/model/gaze';
import { createPlayer, type Player } from '../src/ui/model/player';
import { focusMarkOf } from '../src/ui/model/plot';
import { RINGS } from '../src/ui/model/polar';
import { GUIDES } from './guides';
import { type NaiveArray, naiveSpotStrength } from './naive';

// 使い方の案内の文と決まり（HLP-02・04、GEN-04）。docs/architecture.md 4.14。ダイアログは tests/ui/help.test.tsx、README は tests/readme.test.ts。

const BOTH = Object.keys(LANGUAGES) as Language[];

/** 文字だけを、鍵の道と組にして並べる。関数の文は、画面の名前ではないので入れない */
function stringsOf(value: unknown, path = ''): (readonly [path: string, text: string])[] {
  if (typeof value === 'string') return [[path, value]];
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, inner]) => stringsOf(inner, `${path}.${key}`));
}
const namesIn = (text: string): readonly string[] => helpParts(text).filter(({ kind }) => kind === 'name').map((part) => part.text);
const allOf = (value: unknown): string => stringsOf(value).map(([, text]) => text).join('\n');

/** 画面の名前と、その鍵の道 */
function screenNames(language: Language): ReadonlyMap<string, ReadonlySet<string>> {
  const names = new Map<string, Set<string>>();
  for (const [path, text] of stringsOf(TEXTS[language])) names.set(text, (names.get(text) ?? new Set()).add(path));
  return names;
}
const NAMES: Readonly<Record<Language, ReadonlyMap<string, ReadonlySet<string>>>> = { ja: screenNames('ja'), en: screenNames('en') };

describe('案内の文（HLP-04）', () => {
  // 案内の文を、押す順に読めるように（1J-03）。押したものとその順は、tests/ui/help.test.tsx で比べる
  it('手順の文に、押す順を逆にする言い方が無い', () => {
    const REVERSED = /前に|後[でに]|\bbefore\b|\bafter (?:\w+ing\b|(?:the |you )?\[|you\b)|\bonce\b/i;
    for (const wrong of ['[A] の前に [B] を押します。', '[A] を押す前に [B] を押します。', '[B] を押した後で [A]', 'Press [A] after [B].', 'Press [A] after pressing [B].', 'Press [A] after you press [B].', 'Before pressing [A], press [B].', 'Press [A] once [B] is on.']) expect(wrong).toMatch(REVERSED);
    for (const language of BOTH) for (const [action] of HELP_TEXTS[language].start.steps) expect(action).not.toMatch(REVERSED);
  });

  it('日本語と英語で、鍵と、行と手順の数がそろう。空の文と、使わない言葉が無い', () => {
    const [ja, en] = BOTH.map((language) => stringsOf(HELP_TEXTS[language]));
    expect(en!.map(([path]) => path)).toEqual(ja!.map(([path]) => path));
    expect(ja!.length).toBeGreaterThan(180);
    for (const [path, text] of [...ja!, ...en!]) {
      expect(text.trim(), path).not.toBe('');
      expect(text, path).not.toMatch(/モデル|見本|初めて(?!開)|唯一|\bmodels?\b|\bsamples?\b|for the first time/i);
    }
    for (const [path, text] of en!) expect(text, path).not.toMatch(/[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/);
  });

  it.each(BOTH)('%s: [名前] は、どれも画面の文字と、記号も含めて一字ずつ同じ', (language) => {
    const names = stringsOf(HELP_TEXTS[language]).flatMap(([path, text]) => namesIn(text).map((name) => ({ path, name })));
    expect(names.length).toBeGreaterThan(150);
    expect(names.filter(({ name }) => !NAMES[language].has(name))).toEqual([]);
  });

  it('対になる文は、画面の同じ項目を、漏れなく指す', () => {
    const [ja, en] = BOTH.map((language) => stringsOf(HELP_TEXTS[language]).map(([path, text]) => ({ path, marks: namesIn(text).map((name) => ({ name, keys: NAMES[language].get(name) ?? new Set<string>() })) })));
    type Mark = (typeof ja & object)[number]['marks'][number];
    const alone = (from: readonly Mark[], others: readonly Mark[]): readonly string[] => from.filter(({ keys }) => !others.some((other) => [...keys].some((key) => other.keys.has(key)))).map(({ name }) => name);
    expect(ja!.flatMap(({ path, marks }, i) => [...alone(marks, en![i]!.marks), ...alone(en![i]!.marks, marks)].map((name) => `${path}: ${name}`))).toEqual([]);
  });

  it('印は閉じていて、見出しと題には無い', () => {
    for (const language of BOTH) {
      const all = stringsOf(HELP_TEXTS[language]);
      expect(all.filter(([, text]) => helpParts(text).some(({ kind, text: part }) => kind === 'text' && /[[\]]/.test(part)))).toEqual([]);
      const plain = all.filter(([path]) => /^\.(?:open|title|close|tabList|tabs|readme|newTab)\b|\.heading$/.test(path));
      expect(plain.length).toBeGreaterThan(25);
      expect(plain.filter(([, text]) => helpParts(text).some(({ kind }) => kind !== 'text'))).toEqual([]);
    }
  });

  it('並べて描くときに見分ける文が、重ならない', () => {
    for (const language of BOTH) {
      const { start, screen, moving, words, uses, about } = HELP_TEXTS[language];
      const lists: readonly (readonly string[])[] = [
        start.steps.map(([action]) => action),
        start.notes,
        ...[[start.experiments], screen, moving, words, uses, about].flatMap((sections) => [sections.map(({ heading }) => heading), ...sections.map(({ rows }) => rows.map(([name]) => name))]),
        // 続きの段落
        ...uses.flatMap(({ rows }) => rows.map(([, , ...more]) => more)),
      ];
      for (const list of lists) expect(new Set(list).size).toBe(list.length);
    }
  });

  it('文を、印で部品に分ける。閉じていない印と、HTML の形は、ただの文字', () => {
    expect(helpParts('まず [Step ▶]、次に [Reset]。')).toEqual([
      { kind: 'text', text: 'まず ' },
      { kind: 'name', text: 'Step ▶' },
      { kind: 'text', text: '、次に ' },
      { kind: 'name', text: 'Reset' },
      { kind: 'text', text: '。' },
    ]);
    expect(['[名前', '<b>&amp;</b>', ''].map(helpParts)).toEqual([[{ kind: 'text', text: '[名前' }], [{ kind: 'text', text: '<b>&amp;</b>' }], []]);
    // 重なった印は、内側だけを名前とする
    expect(helpParts('[外 [中]')).toEqual([{ kind: 'text', text: '[外 ' }, { kind: 'name', text: '中' }]);
  });

  it('くわしい説明は、画面の言語の README', () => {
    expect(BOTH.map((language) => README_URLS[language].replace('https://github.com/rex0220/array-lens/blob/main/', ''))).toEqual(['README.ja.md', 'README.md']);
  });
});

describe('案内の中身（HLP-02、GEN-04）', () => {
  // 画面の見どころ（UI-14）と、案内の見どころは、長さが違っても、同じことを言う
  it('8 つの実験の見どころは、画面の見どころが言うことを、どれも言っている', () => {
    const SAID: Readonly<Record<Language, readonly (readonly string[])[]>> = {
      ja: [['アンテナは動かないまま、ビームの向きが変わります'], ['丸く広がる波が、', '細いビームにまとまっていきます'], ['左右の 56.4° にも、', '同じ強さのビームが出', '0.50 まで狭くすると、正面の 1 本だけになります'], ['正面では、', '山と谷が重なって消えます', 'を 0° に戻すと、正面がいちばん強くなります'], ['すでに出た波は、曲げられません', 'まだ正面へ'], ['+20% まで上げると、', 'はそのままなのに、ビームが 45° から 36.1° へ、正面の側に寄ります', '波長が短くなり、同じ道のりの差でも、波のずれが大きくなるからです'], ['を 40% まで下げると、いちばん', 'サイドローブ', 'が、−12.8 dB から −25.1 dB に弱まります。その代わり、ビームは 12.8° から 15.3° に太くなり、3.6 dB 弱くなります。'], ['を 8 波長にすると、8 波長先の 1 点で、波の山がそろいます。その点の強さは、−10.0 dB から 0.0 dB へ、約 10 倍になります。']],
      en: [['the beam turns while the antenna stays still'], ['aves that spread in circles gather into a narrow beam'], ['56.4° to each side', 'only the beam straight ahead is left'], ['traight ahead, ', 'cancel out', 'back to 0°, and the waves are strongest straight ahead'], ['cannot be bent', 'still'], ['to +20%. The ', ' stays the same, but the beam moves from 45° to 36.1°, closer to straight ahead', 'The wavelength gets shorter, so the same difference in path shifts the waves more'], ['to 40%, and the strongest ', 'ide lobe', ' drops from −12.8 dB to −25.1 dB. In return, the beam widens from 12.8° to 15.3° and gets 3.6 dB weaker.'], ['to 8 wavelengths, and the crests line up at one spot 8 wavelengths away. The strength there rises from −10.0 dB to 0.0 dB, about 10 times.']],
    };
    for (const language of BOTH) {
      const { rows } = HELP_TEXTS[language].start.experiments;
      EXPERIMENTS.forEach(({ id }, i) => {
        for (const word of SAID[language][i]!) for (const text of [rows[i]![2]!, GUIDES[id][language]]) expect(text, `${language} ${id}`).toContain(word);
      });
    }
  });

  it('タブは 6 つ。すべての実験の見どころが、選ぶ欄と同じ順にある', () => {
    expect(HELP_TABS).toEqual(['start', 'screen', 'moving', 'words', 'uses', 'about']);
    for (const language of BOTH) {
      const { rows } = HELP_TEXTS[language].start.experiments;
      expect(rows.map(([name]) => name)).toEqual(EXPERIMENTS.map(({ id }) => `[${TEXTS[language].experiments[id]}]`));
      expect(rows.filter(([, , look]) => look === undefined)).toEqual([]);
    }
  });

  it.each(BOTH)('%s: 画面の欄と操作を、すべて説明している', (language) => {
    const t = TEXTS[language];
    const told = (sections: readonly HelpSection[]): ReadonlySet<string> => new Set(sections.flatMap(({ rows }) => rows.flatMap(([name]) => namesIn(name))));
    const { screen, moving, start } = HELP_TEXTS[language];
    const shown = [t.story.title, ...Object.values(t.figures.titles), t.looks.title, ...Object.values(t.looks.names), t.meters.title, ...Object.values(t.values.tabs)];
    expect(shown.filter((name) => !told(screen).has(name))).toEqual([]);
    const { controls: c, sliders, switching, frequency, strength, focus, gaze, share } = t;
    const { look, ...settings } = sliders;
    expect(look).toBe(t.looks.title);
    const controls = [c.run, c.pause, c.speed, c.step, c.unit, c.one, c.stepBack, c.reset, ...Object.values(settings), switching.target, switching.start, switching.all, frequency.slider, frequency.restore, strength.slider, strength.restore, focus.slider, focus.restore, focus.byAngle, gaze.open, share.copy];
    expect(controls.filter((name) => !told(moving).has(name))).toEqual([]);
    const row = (name: string, sections: readonly HelpSection[]) => sections.flatMap(({ rows }) => rows).find(([first]) => namesIn(first).includes(name))!;
    expect(namesIn(row(c.unit, moving)[1])).toEqual(Object.values(c.units));
    expect(namesIn(row(c.speed, moving)[1])).toEqual([c.speeds[0.25], c.speeds[0.5], c.speeds[1]]);
    const { beam, phase, width, side, grating, look: level } = t.meters;
    expect(namesIn(row(t.meters.title, screen)[1])).toEqual([beam, phase, width, side, grating, level]);
    const { aligned, side: strongest, spill, gathers, width: long, target, unwrapped } = t.values;
    expect(namesIn(row(t.values.tabs.values, screen)[1])).toEqual([aligned, strongest, spill, gathers, long, target, unwrapped]);
    expect(namesIn(row(t.values.tabs.each, screen)[1])).toEqual([t.looks.title, ...t.values.columns.slice(1)]);
    expect(namesIn(row(t.values.tabs.freq, screen)[1])).toEqual([frequency.from, frequency.to, frequency.moved, frequency.left]);
    expect(namesIn(row(t.values.tabs.edge, screen)[1])).toEqual([strength.beam, strength.width, strength.side, strength.gap, ...strength.columns]);
    expect(namesIn(row(t.values.tabs.focus, screen)[1])).toEqual([focus.bars, focus.spot, focus.away, ...focus.columns, focus.across, focus.depth]);
    // 狭い窓で畳む操作
    expect(namesIn(start.notes[1]!).filter((name) => name !== c.more).sort()).toEqual([c.speed, c.reset, sliders.spacing, sliders.elements, sliders.active, sliders.look].sort());
  });

  it('実物の設計に使えないことを、前文に書く。対象外（要件 2.2）を、漏れなく書く', () => {
    expect([HELP_TEXTS.ja.start.intro, HELP_TEXTS.en.start.intro]).toEqual([expect.stringContaining('実物のアンテナの設計には使えません'), expect.stringContaining('cannot be used to design a real antenna')]);
    const all = (language: Language): string => allOf(HELP_TEXTS[language].about[1]);
    for (const word of ['実在のアンテナや衛星', '設計する道具', '素子どうしの影響', '偏波', '地面や建物', '受信', 'どの向きにも同じ強さ', '素子を 1 つずつ、別の強さにすること', '真ん中へ向かって、なだらかに強くなるように、決まった式で求めます', '同時に出すのは、1 つの周波数だけ', '集める点は、1 つだけです。集める点を替えたときに、新しい波が広がっていくようすも、集めたまま周波数を変えたときのことも、計算しません', '縦にも並べたアレイ']) expect(all('ja')).toContain(word);
    for (const word of ['real antenna or satellite', 'tool for designing', 'Elements affecting each other', 'Polarization', 'ground or buildings', 'Receiving', 'equally in all directions', 'Setting each element on its own', 'comes from a fixed formula. They get smoothly stronger toward the middle', 'only 1 frequency is sent at a time', 'There is only one focus. How new waves spread when you change the focus is not calculated, and neither is a change of frequency while the waves are focused', 'several rows']) expect(all('en')).toContain(word);
  });

  it('実物との違い（設計書 4.14 の表）を、1 行ずつ、すべて書く（PHY-01・05〜08・10、UI-07、HLP-05・06）', () => {
    const rows = (language: Language) => HELP_TEXTS[language].about[2]!.rows.map(([, text]) => text);
    const words: Readonly<Record<Language, readonly string[]>> = {
      ja: ['距離の平方根に反比例して小さくなります。立体に広がる実物の電波では、距離に反比例', '弱まる分を戻して', '色で止めています', '同じにはなりません', '裏側にも、同じ形', 'すぐに変わります。実物では、変化は、波の速さで', '位相を変える部品にも、少し時間', 'そのまま続くとしたときの平均', '周波数を変えても同じとしています。実物では、どちらも、少し変わります', '周波数の幅があり、ビームの向きが、周波数ごとに少しずつ違います。大きく曲げたときや、アンテナが大きくてビームが細いときほど、このずれが問題になります', '素子ごとの強さも位相差も、決めた値のとおりに、ぴったり付けられるものとしています。実物では、わずかにばらつくので、サイドローブは、計算ほどには弱まりません', 'サイドローブが強いと、ほかの向きから来る、余計な電波の影響を受けやすくなります。だから、サイドローブの強さは、アンテナを設計するときの目安の 1 つになります。ここでは、受けることは計算していません'],
      en: ['falls with the square root of the distance. Real radio waves spread in all directions of space, and fall with the distance', 'the loss with distance is made up for', 'the color stops', 'they are not the same', 'also goes out behind', 'at once to the settled waves. In a real antenna, the change spreads at the speed of the waves', 'the parts that shift the phase also take a little time', 'if the waves now arriving went on', 'stay the same when the frequency changes. In a real antenna, they change a little', 'covers a range of frequencies, and the beam points in a slightly different direction at each of them. This matters more when the beam is steered far to the side, or when the antenna is large and its beam is narrow', 'taken to be set exactly as chosen. In a real antenna, there are small errors, so the side lobes do not get as weak as calculated', 'strong side lobes let in more unwanted radio waves from other directions. That is why the strength of the side lobes is often a guide when an antenna is designed. Receiving is not calculated here'],
    };
    for (const language of BOTH) {
      expect(rows(language)).toHaveLength(words[language].length);
      words[language].forEach((word, i) => expect(rows(language)[i]).toContain(word));
    }
  });

  it('周波数を変えられることと、食い違う文が無い。時間でずらす方式は、計算していないと書く（HLP-05）', () => {
    for (const text of [allOf(HELP_TEXTS.ja), allOf(HELP_TEXTS.en)]) expect(text).not.toMatch(/同じ周波数の波を出します|どちらも変えられません|周波数が違っても|どの設定からでも|Neither can be changed|at any frequency|from any setting/);
    const signal = (language: Language): string => HELP_TEXTS[language].about[2]!.rows[9]!.join('');
    for (const word of ['決まった角度でなく、決まった時間だけ遅らせる方式なら、向きは周波数によりません', 'この方式は、計算していません']) expect(signal('ja')).toContain(word);
    for (const word of ['delayed by a set time, instead of being shifted by a set angle, the direction does not depend on the frequency', 'not calculated here']) expect(signal('en')).toContain(word);
  });

  it('端の強さを変えられることと、食い違う文が無い。弱くなるわけと、できないことを書く（HLP-06、P75）', () => {
    for (const text of [allOf(HELP_TEXTS.ja), allOf(HELP_TEXTS.en)]) expect(text).not.toMatch(/強さは変えられません|どの素子も、同じ強さで波を出します|It cannot be changed|send at the same strength|0 dB は、素子の全部|with all the elements in line/);
    // 強いか弱いか、広いか狭いかが逆になると、誤りになるので、文のまま比べる
    const SAID: readonly (readonly [pick: (texts: HelpTexts) => string, ja: readonly string[], en: readonly string[]])[] = [
      [rowOf('about', 0, 4), ['端の強さを下げたとき\n', 'ずらす量は、もとのままで、足す矢印だけが短くなります。素子に送る力の合計も減り、', 'ビームが 3.6 dB 弱くなるのは、ほとんど、このためです。', '送る力の合計を同じにしてくらべると、弱くなるのは約', 'このくらべは、画面には出しません。'], ['Lowering the edge strength\n', 'The waves are still shifted by the original amount. Only the arrows to add get shorter. The total power sent to the elements drops too.', 'This is most of the reason why the beam gets 3.6 dB weaker.', 'Compared at the same total power, the beam gets only about', 'The screen does not show this comparison.']],
      [rowOf('about', 0, 5), ['間隔が広すぎて出る、別の向きのビームは、端の強さを下げても無くなりません。どのビームも同じだけ弱くなるので、差はつきません。向きと周波数を変えずに無くすには、間隔を狭くします。'], ['Beams in other directions\n', 'When the spacing is too wide, lowering the edge strength does not remove the beams in other directions. All the beams get weaker by the same amount, so the difference between them stays the same. To remove them without changing the direction or the frequency, make the spacing narrower.']],
      [rowOf('about', 1, 6), ['[端の強さ] は変えられますが、ほかの素子の強さは、真ん中へ向かって、なだらかに強くなるように、決まった式で求めます。'], ['You can change [Edge strength], but the strength of the other elements comes from a fixed formula. They get smoothly stronger toward the middle.']],
      [rowOf('screen', 0, 2), ['円 1 つ内側に入るごとに 10 dB 弱くなります。', '端の強さを下げても、この基準は変わりません。', '切り替えの前を、破線で重ねます。'], ['each circle inside it is 10 dB weaker.', 'Lowering the edge strength does not change this.', 'a dashed line shows the pattern before the switch.']],
      [rowOf('screen', 2, 5), ['両端の素子を弱くする欄です。素子ごとの強さを、棒で並べます。', 'のときと [いま] をくらべます。', '[ビームとの差] は、サイドローブの強さを、ビームの強さとくらべた値です。'], ['This is where you weaken the elements at both ends. Bars show the strength of each element.', '[Below the beam] is the strength of the side lobe compared with that of the beam.']],
      [rowOf('words', 0, 5), ['この教材の 0 dB は、どの素子も 100% で、全部の波がそろったときの強さです。'], ['how many times stronger or weaker something is', 'Here, 0 dB is the strength with every element at 100% and all the waves in line.']],
      [rowOf('words', 1, 2), ['素子の強さは、その素子が出す波の振れ幅で、いちばん強いときを 100% として書きます。端の強さは、両端の素子の強さです。dB で書く強さは、波を足し合わせた結果で、これとは別のものです。'], ['The strength of an element is the amplitude of the wave it sends, with the strongest as 100%. The edge strength is that of the elements at both ends. A strength in dB is a different thing: it is what the waves add up to.']],
      [rowOf('words', 2, 2), ['ビームとは別の向きに出る、弱い波の束。全部の素子から波を出していれば、両端の素子を弱くするほど弱まり、その代わり、ビームが太くなります。'], ['A weaker bundle of waves in another direction than the beam. When all the elements are sending, the weaker the ones at both ends are, the weaker it gets. In return, the beam gets wider.']],
    ];
    for (const [pick, ja, en] of SAID) for (const [language, words] of [['ja', ja], ['en', en]] as const) for (const word of words) expect(pick(HELP_TEXTS[language])).toContain(word);
  });

  // 強いか弱いか、遠いか近いかが逆になると、誤りになるので、文のまま比べる
  it('近くに集めている間の、図の意味と、単純にした点を書く。集めていないときだけ正しい文には、そう書く（HLP-10、P92・P93・P99・P108、5A-11）', () => {
    const SAID: readonly (readonly [pick: (texts: HelpTexts) => string, ja: readonly string[], en: readonly string[]])[] = [
      [rowOf('screen', 0, 1), ['近くに集めている間は、[集める点] に輪の印が付きます。細い半円は、アレイの真ん中から、集める点と同じだけ離れた所です。集める点が図の外なら、その向きに [集める点は、この先] と出ます。'], ['While the waves are focused nearby, a ring marks the [focus]. The thin half circle is as far from the middle of the array as the focus is. If the focus is outside the figure, you see [focus is out this way] in that direction.']],
      [rowOf('screen', 0, 2), ['近くに集めていないときは、十分に遠い所での、向きごとの強さです。', '近くに集めている間は、[集める距離] だけ離れた所での、向きごとの強さに替わります。このときの破線は、ほかの設定を変えずに、集めるのをやめたときの、同じ距離での強さです。'], ['When the waves are not focused nearby, this is the strength in each direction, far enough away.', 'While the waves are focused nearby, the figure shows the strength in each direction at the [Focus distance] instead. The dashed line then shows the strength at the same distance with focusing turned off and the other settings unchanged.']],
      [rowOf('screen', 0, 3), ['近くに集めている間は、[集める距離] だけ離れた所に届く波の矢印です。', 'ずらした分が素子ごとに違うので、隣との差は、[素子ごと] の欄で見ます。'], ['While the waves are focused nearby, these are the arrows of the waves that arrive at the [Focus distance].', 'the phase step varies from element to element, so see the differences under [Elements].']],
      [rowOf('moving', 5, 0), ['集めている間は、素子ごとのずらし方が、[目標の角度] と [集める距離] で決まるので、[位相差] と [周波数] は変えられず、切り替えも始められません。'], ['While the waves are focused, [Target angle] and [Focus distance] set how each element is shifted, so you cannot change [Phase step] or [Frequency], or start a switch.']],
      [rowOf('moving', 6, 0), ['近くに集めていても、眺めている間は、遠くへ向けたビームです。'], ['Even if the waves are focused nearby, the beam is aimed far away.']],
      [rowOf('words', 2, 2), ['近くに集めている間は、間隔が広すぎて別の向きに出る強い波も、ここに数えます。そのため、両端の素子を弱くしても、いちばん強いサイドローブが弱まるとは限りません。'], ['While the waves are focused nearby, strong waves that go in other directions because the spacing is too wide are counted here, too. So weakening the elements at both ends does not always make the strongest side lobe weaker.']],
      [rowOf('words', 2, 7), ['集める点・集める距離\n', '波の山をそろえる 1 点が、集める点。アレイの真ん中から、その点までの長さが、集める距離です。', 'でも、強い所には広がりがあり、ふつうは、横よりも奥に長くなります。'], ['Focus, focus distance\n', 'The focus is the one spot where the crests are made to line up. The focus distance is how far it is from the middle of the array,', 'but the strong area has a size, and it is usually longer away from the array than across.']],
      [rowOf('about', 0, 6), ['近くの 1 点に集めるとき\n', 'その点から遠い素子ほど、先に波を出します。ずらす量は、集める点までの道のりから、素子ごとに求めます。', '[集めるために先に出す分] は、遠くへ向けるときより、どれだけ先に出すかです。'], ['Focusing on a nearby spot\n', 'the farther an element is from it, the earlier the element sends its wave. How much to shift is worked out for each element from its path to the focus,', 'What is [Sent earlier to focus] is how much earlier that is than when aiming far away.']],
      [rowOf('about', 2, 3), ['近くに集めていないとき、[放射パターン] は、十分に遠い所での強さです。'], ['When the waves are not focused nearby, [Pattern] shows the strength far enough away.']],
      [(texts) => texts.about[3]!.heading, ['近くの 1 点に集めるときのこと'], ['When the waves are focused nearby']],
      [rowOf('about', 3, 0), ['で 8 波長先に集めたときは、この教材の弱まり方なら、', '遠いほど弱まる分を戻して、くらべています。戻さずにくらべると、いちばん強い所は、ふつう、集める点より手前になります。'], ['The loss with distance is made up for before comparing. Without that, the strongest place is usually nearer than the focus.']],
      [rowOf('about', 3, 1), ['集められるのは、近くだけ\n', 'dB しか変わりません。', '十分に遠い点に集めようとしても、遠くへ向けたときと、ほとんど同じになります。アレイの幅が大きいほど、遠くまで集められます。'], ['Only nearby spots\n', 'Focusing on a spot that is far enough away is almost the same as aiming far away. The wider the array, the farther away it can focus.']],
      [rowOf('about', 3, 2), ['図に垂直な方向\n素子は一列なので、波が細く集まるのは、図の横の方向だけです。図に垂直な方向には、集まりません。'], ['The elements stand in a single row, so the waves are squeezed only across the figure. They do not gather in the direction perpendicular to the figure.']],
      [rowOf('about', 3, 3), ['この違いを入れて計算しても、いちばん強い [サイドローブ] は、約', 'dB しか変わりません。', '素子ごとの弱まり方\n道のりが素子ごとに違うので、弱まり方も、少しずつ違います。[放射パターン] と [矢印の足し算] には、この違いを入れていません。', '[集める距離] を短くするほど、差は大きくなります。'], ['including it changes the strongest [Side lobe] by only about', 'How each wave weakens\nThe paths differ from element to element, so each wave weakens by a slightly different amount. [Pattern] and [Arrow sum] leave this out.', 'The shorter the [Focus distance], the larger the difference.']],
      [rowOf('about', 3, 4), ['波の図に残る、弱い波\n[波の図] には、素子ごとの弱まり方の違いも入っています。だから、[矢印の足し算] で波が消える向きでも、[波の図] には、弱い波が残ることがあります。'], ['Weak waves left in the wave figure\nThe [Wave figure] does include how each wave weakens. So even in a direction where [Arrow sum] shows that the waves cancel out, weak waves may be left in the [Wave figure].']],
      [(texts) => texts.uses[0]!.rows[3]![4]!, ['次に [近くの 1 点に集める] を選び、[集める距離] を、右の端の [遠く] から左へ動かします。'], ['Then choose [Focus on a nearby spot], and move [Focus distance] to the left from [Far] at the right end.']],
      // 心臓の超音波診断。集めることは同じ所、時間でずらすことは違う所（P99）
      [(texts) => texts.uses[0]!.rows[3]![2]!, ['同じ所: ', '近くの 1 点に、波を集めることもします。'], ['The same: ', 'The waves can also be focused on a nearby spot.']],
      [(texts) => texts.uses[0]!.rows[3]![3]!, ['違う所: 電波でなく、音を使います。向きを変えるときも、集めるときも、波は、決まった角度でなく、決まった時間だけ遅らせます。'], ['Different: it uses sound, not radio waves. Both to steer and to focus, the waves are delayed by a set time, not shifted by a set angle.']],
    ];
    for (const [pick, ja, en] of SAID) for (const [language, words] of [['ja', ja], ['en', en]] as const) for (const word of words) expect(pick(HELP_TEXTS[language])).toContain(word);
    for (const language of BOTH) {
      const { about, uses } = HELP_TEXTS[language];
      expect(about[3]!.rows).toHaveLength(5);
      expect(uses[0]!.rows[3]![3]).not.toMatch(/近くの 1 点|nearby/);
    }
  });

  // いまの波長で読むと、誤りになる（2A-08）
  it('もとの周波数で数えるものと、いまの周波数で数えるものに、そう書く（HLP-05、設計書 6.10）', () => {
    const ORIGINAL: readonly (readonly [pick: (texts: HelpTexts) => string, ja: string, en: string])[] = [
      [rowOf('screen', 0, 1), 'もとの周波数の波長で、横は', 'wavelengths out, counted at the original frequency'],
      [rowOf('screen', 0, 2), '周波数がもとと違うときの破線は、もとの周波数のときの強さ', 'the dashed line shows the pattern at the original frequency'],
      [rowOf('moving', 3, 0), 'もとの周波数とくらべて', 'of its original value'],
      [rowOf('moving', 3, 1), 'もとの周波数に戻します', 'Goes back to the original frequency'],
      [rowOf('screen', 2, 1), '[アレイの幅] は、もとの周波数の波長で数えます。[目標の角度] は、もとの周波数での向き', '[Array width] is counted in wavelengths at the original frequency, and [Target angle] is the direction at the original frequency'],
      [rowOf('moving', 0, 1), 'もとの周波数の周期で数える', 'periods at the original frequency'],
      [rowOf('moving', 1, 0), 'もとの周波数で、ビームを向けたい向き', 'want the beam to point at the original frequency'],
      [rowOf('moving', 1, 1), '[目標の角度] には、もとの周波数での向きが出ます', '[Target angle] then shows the direction at the original frequency'],
      [rowOf('moving', 1, 2), 'もとの周波数の、波長の何倍か', 'in wavelengths at the original frequency'],
      [rowOf('moving', 2, 1), '始められるのは、もとの周波数のときだけ', 'only at the original frequency'],
      [rowOf('screen', 0, 2), '両方なら、もとの周波数で、どの素子も 100% のとき', 'When you do both, it shows the pattern at the original frequency with every element at 100%'],
      [rowOf('moving', 5, 2), 'もとの周波数でのビームに、いちばん近い角度に決め直します', 'with the angle nearest to the beam at the original frequency'],
      [rowOf('moving', 6, 0), '眺めている間は、もとの周波数で、どの素子も 100% です', 'it runs at the original frequency with every element at 100%'],
      [rowOf('about', 0, 2), 'もとの周波数の波長で数えて、間隔 × sin（目標の角度）', 'spacing × sin(target angle), in wavelengths at the original frequency'],
      [rowOf('words', 2, 7), 'もとの周波数の波長で数えます', 'in wavelengths at the original frequency'],
      [rowOf('about', 5, 1), '（もとの周波数の波長）', '(wavelengths at the original frequency)'],
      [noteOf('about', 4), 'もとの周波数が何 Hz でも、図は同じ', 'the same whatever the original frequency is'],
      // いまの周波数で数えるもの
      [rowOf('screen', 2, 0), 'いまの周波数での値', 'values at the current frequency'],
      [rowOf('screen', 2, 1), 'ほかは、いまの周波数での値', 'The rest are values at the current frequency'],
      [rowOf('moving', 0, 1), '時刻は、いまの周波数の周期で', 'The time shown is counted in periods at the current frequency'],
    ];
    for (const [pick, ja, en] of ORIGINAL) expect([pick(HELP_TEXTS.ja), pick(HELP_TEXTS.en)]).toEqual([expect.stringContaining(ja), expect.stringContaining(en)]);
  });

  it('出典のある値と、仮の値を、見分けられるように書く', () => {
    for (const [language, mark] of [['ja', '（仮の値）'], ['en', '(placeholder)']] as const) {
      const { rows } = HELP_TEXTS[language].about[5]!;
      expect(rows.map(([name]) => name.includes(mark))).toEqual([false, true]);
      expect(rows[0]![1]).toMatch(language === 'ja' ? /国際度量衡局「国際単位系（SI）」/ : /“The International System of Units \(SI\)” by the BIPM/);
      expect(rows[1]![1]).toMatch(language === 'ja' ? /実物を測ったものではありません/ : /not measured on a real antenna/);
    }
  });
});

describe('「使われる所」の形と書き方（HLP-07・08、TST-07、設計書 8.3・8.4）', () => {
  const MARKS: Readonly<Record<Language, readonly string[]>> = { ja: ['同じ所: ', '違う所: ', '試す実験: '], en: ['The same: ', 'Different: ', 'Try: '] };

  it('4 つのどれにも、同じ所・違う所・試す実験が、5 つの困ることのどれにも、わけと試す実験がある。2 つの言語で、同じ順', () => {
    for (const language of BOTH) {
      const { uses, tabs } = HELP_TEXTS[language];
      expect([tabs.uses, uses.length]).toEqual([{ ja: '使われる所', en: 'Uses' }[language], 3]);
      const [real, problems, sources] = uses as readonly [HelpSection, HelpSection, HelpSection];
      expect([real, problems, sources].map(({ rows }) => rows.length)).toEqual([4, 5, 6]);
      const [same, different, attempt] = MARKS[language] as readonly [string, string, string];
      /** 名札の後ろに、文がある */
      const isTold = (text: string, mark: string): boolean => text.startsWith(mark) && text.length > mark.length + 5;
      for (const [name, , ...more] of real.rows) expect([name, more.length, ...[same, different, attempt].map((mark, i) => isTold(more[i]!, mark))]).toEqual([name, 3, true, true, true]);
      for (const [name, reason, ...more] of problems.rows) expect([name, reason.length > 10, more.length, isTold(more[0]!, attempt)]).toEqual([name, true, 1, true]);
      for (const [name, , ...more] of sources.rows) expect([name, more]).toEqual([name, []]);
      // 試す実験は、名前を初めに書く。どれも、いまある実験
      const chosen = (section: HelpSection): readonly string[] => section.rows.map((row) => namesIn(row.at(-1)!)[0]!);
      expect(chosen(real)).toEqual((['switch-1', 'steer-30-1', 'front-1', 'front-1'] as const).map((id) => TEXTS[language].experiments[id]));
      expect(namesIn(real.rows[3]!.at(-1)!)).toEqual([TEXTS[language].experiments['front-1'], TEXTS[language].sliders.angle, TEXTS[language].experiments['focus-1'], TEXTS[language].focus.slider, TEXTS[language].far]);
      expect(chosen(problems)).toEqual((['wide-1', 'taper-1', 'steer-30-1', 'squint-1', 'cancel-1'] as const).map((id) => TEXTS[language].experiments[id]));
    }
  });

  it('断りを、並びの前に書く。受けるときは、計算しないと、成り立つ条件を書く（P81・P82・P88）', () => {
    const SAID: Readonly<Record<Language, readonly (readonly string[])[]>> = {
      ja: [['実物は、この教材よりずっと複雑', '同じ所と違う所を、分けて'], ['ほかのわけでも、同じことが起きます', '故障を探す道具ではありません']],
      en: [['Real equipment is far more complex than this tool', 'what is the same and what is different'], ['other causes can lead to the same problem', 'not a tool for finding faults']],
    };
    const RECEIVING: Readonly<Record<Language, readonly string[]>> = { ja: ['受けるときは、この教材では計算しません', '電子回路を含まない同じアンテナなら、送るときに強い向きが、受けるときにも敏感な向き'], en: ['Receiving is not calculated here', 'For the same antenna with no electronics in it, the directions where it sends strongly are also the directions where it is sensitive when receiving'] };
    for (const language of BOTH) {
      const [real, problems, sources] = HELP_TEXTS[language].uses as readonly [HelpSection, HelpSection, HelpSection];
      [real, problems].forEach(({ lead }, i) => SAID[language][i]!.forEach((word) => expect(lead).toContain(word)));
      for (const word of RECEIVING[language]) expect(real.note).toContain(word);
      expect(sources.note).toContain(HELP_TEXTS[language].readme);
    }
  });

  it('製品と会社の名前、実物の数を書かない（P80）', () => {
    /** 画面の名前と、出典の節を除いた文 */
    const plainOf = (language: Language): string => allOf(HELP_TEXTS[language].uses.slice(0, 2)).replace(/\[[^\]]+\]/g, '□');
    const [ja, en] = [plainOf('ja'), plainOf('en')];
    const found = (text: string, pattern: RegExp): readonly string[] => [...new Set(text.match(pattern))].sort();
    // 名前は、英字か、かたかなか、大文字で始まる語になる。いま使っている語のほかが増えたら、見直す
    expect(found(ja, /[A-Za-z0-9]*[A-Za-z][A-Za-z0-9]*/g)).toEqual(['5G']);
    expect(found(ja, /[ァ-ヴー]+/g)).toEqual(['アレイ', 'アンテナ', 'サイドローブ', 'ビーム', 'レーダー']);
    expect(found(en, /(?<=[a-z,;(] )[A-Z][A-Za-z]*/g)).toEqual([]);
    expect(found(en, /\w*(?:\d[A-Za-z]|[A-Z]{2,}|[a-z][A-Z])\w*/g)).toEqual(['5G']);
    // 数は、画面での操作と値、「1 点」「1 つ」だけ
    expect(found(ja, /[+−]?\d[\d.]*(?:°| ?[^\s\d°、。])?/g)).toEqual(['+45°', '0°', '1 つ', '1 点', '14.8°', '18.4°', '5G', '−45°']);
    expect(found(en, /[+−]?\d[\d.]*[°%A-Za-z]*/g)).toEqual(['+45°', '0°', '14.8°', '18.4°', '5G', '−45°']);
    for (const text of [ja, en]) expect(text).not.toMatch(/[GMk]Hz|dB|%|倍|ミリ|メートル|ナノ|\bkm\b|\bcm\b|meters?|seconds?/);
  });
});

const range = (from: number, to: number): readonly number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const stateOf = (id: ExperimentId): State => EXPERIMENTS.find((each) => each.id === id)!.state;
const readingIn = (state: State) => readingOf(emissionsOf(state).now);
const widthIn = (state: State): string => f.plainDegrees(readingIn(state).width!);
const withSetting = (state: State, change: Partial<Setting>): State => ({ ...state, setting: { ...state.setting, ...change } });
/** 矢印の足し算 */
const sumIn = (state: State, look: 'beam' | 'zero') => {
  const { now } = emissionsOf(state);
  const { angle } = seenOf(now, look);
  const sum = arrowsAt(now, angle);
  return { angle, strength: sum.strength, gap: gapOf(sum)!, count: sum.arrows.length };
};
/** 波の図の中で、原点から radius 波長の所の、いちばん強い向き */
const strongestAt = (state: State, radius: number): number => {
  const angles = Array.from({ length: 121 }, (_, i) => i - 60);
  const means = angles.map((angle) => fieldAt(state, radius * Math.sin((angle * Math.PI) / 180), radius * Math.cos((angle * Math.PI) / 180)).mean);
  return angles[means.indexOf(Math.max(...means))]!;
};

/** 5 波長の所は、落ち着いた 30° のビームと、16 波長の所は、落ち着いた正面のビームと、同じ強さ。近い所では、いちばん強い向きが、ちょうど 30° にはならない */
function expectTurning(state: State): void {
  const [front, steer] = [stateOf('front-1'), stateOf('steer-30-1')];
  for (const [radius, settled, other] of [[5, steer, front], [16, front, steer]] as const) {
    const mean = (each: State, angle: number): number => fieldAt(each, radius * Math.sin((angle * Math.PI) / 180), radius * Math.cos((angle * Math.PI) / 180)).mean;
    for (const angle of [0, 15, 30]) expect(mean(state, angle)).toBeCloseTo(mean(settled, angle), 12);
    expect(strongestAt(state, radius)).not.toBe(strongestAt(other, radius));
  }
}

/** 確かめた言葉。文と組にする */
const told: Record<Language, (readonly [text: string, word: string])[]> = { ja: [], en: [] };
type Pick = (texts: HelpTexts) => string;
const expectWords = (pick: Pick, ja: readonly string[], en: readonly string[]): void => {
  for (const [language, words] of [['ja', ja], ['en', en]] as const) {
    const text = pick(HELP_TEXTS[language]);
    for (const word of words) {
      expect(text).toContain(word);
      told[language].push([text, word]);
    }
  }
};
const step = (number: number): Pick => (texts) => texts.start.steps[number - 1]!.join('\n');
const look = (index: number): Pick => (texts) => texts.start.experiments.rows[index]!.join('\n');
type Tab = Exclude<(typeof HELP_TABS)[number], 'start'>;
const rowOf = (tab: Tab, section: number, row: number): Pick => (texts) => texts[tab][section]!.rows[row]!.join('\n');
const noteOf = (tab: Tab, section: number): Pick => (texts) => texts[tab][section]!.note!;

/** 目盛りの数だけ進める。速さは、1 秒に 1 周期 */
const pass = (player: Player, ticks: number): void => {
  for (let i = 0; i < ticks; i += 1) player.advance(1000 / TICKS_PER_PERIOD);
};
const PERIOD = TICKS_PER_PERIOD;

/** 文に書いた数の確かめ。最後に、確かめていない数が残らないことを見る */
const CHECKS: Readonly<Record<string, () => void>> = {
  '「はじめに」の手順（HLP-04）': () => {
    const player = createPlayer('front-1');
    player.open('steer-30-1');
    const { setting } = player.state;
    const { phase, main } = readingIn(player.state);
    expect([setting.elements, phase, main]).toEqual([8, 90, [30]]);
    expectWords(step(1), ['8 個の素子が、隣どうし 90° ずつ', '右へ 30° の向き'], ['The 8 elements', 'a step of 90°', 'toward 30°, to the right']);

    // 1 区間は、実験を選んだときの「素子を足す」のまま（UI-15）
    expect(openingOf('steer-30-1').unit).toBe('element');
    player.setUnit('element');
    player.startAtOne();
    expect([player.state.active, readingIn(player.state).main]).toEqual([1, []]);
    expectWords(step(2), ['素子が 1 個だけになります', '1 個だけでは、向きを選べません', 'で、1 個ずつ足せます'], ['Only 1 element is sending', 'One element alone', 'adds 1 more']);

    const widths = new Map<number, string>();
    let presses = 0;
    for (; player.state.active < setting.elements; presses += 1) {
      player.step();
      widths.set(player.state.active, widthIn(player.state));
    }
    expectWords(step(3), [`[Step ▶] を ${presses} 回`, '1 個ずつ増え、30° へ', `2 個で ${widths.get(2)}、4 個で ${widths.get(4)}、8 個で ${widths.get(8)}`], [`[Step ▶] ${presses} times`, 'one at a time', 'toward 30°', `${widths.get(2)} with 2 elements, ${widths.get(4)} with 4 and ${widths.get(8)} with 8`]);

    const whole = player.state;
    player.stepBack();
    expect(player.state.active).toBe(7);
    player.step();
    expect(player.state).toEqual(whole);
    expectWords(step(4), ['7 個に戻り、また 8 個に'], ['back to 7 elements, and then to 8 again']);

    const straight = sumIn(player.state, 'beam');
    expect([straight.angle, straight.count, straight.gap.total, Math.sign(straight.gap.path), Math.sign(straight.gap.shift)]).toEqual([30, 8, 0, -1, 1]);
    expect(straight.strength).toBeCloseTo(1, 12);
    expectWords(step(5), ['矢印 1 本が、素子 1 つの波', '30° への道のり', '2 つが打ち消し合う', '8 本がまっすぐ'], ['the wave of 1 element', 'toward 30°', 'The two cancel out', 'the 8 arrows line up']);
    const loop = sumIn(player.state, 'zero');
    expect([isAlmostZero(loop.strength), loop.gap.total]).toEqual([true, 45]);
    expect(loop.angle).toBeGreaterThan(0);
    expectWords(step(6), [`${f.sizeDegrees(loop.angle)} の向き`, `${f.sizeDegrees(loop.gap.total)} ずつ回って`], [`toward ${f.sizeDegrees(loop.angle)}`, `turns by ${f.sizeDegrees(loop.gap.total)}`]);

    player.slide('angle', 45);
    expect(readingIn(player.state).main).toEqual([45]);
    const turned = f.sizeDegrees(readingIn(player.state).phase);
    expectWords(step(7), [`${f.degrees(45)} まで`, '右へ 45° を', `${turned} になりました`], [`to ${f.degrees(45)}`, 'points 45° to the right', `is now ${turned}`]);

    player.open('switch-1');
    const { before, now } = emissionsOf(player.state);
    expect([readingOf(before!).main, readingOf(now).main, player.unit]).toEqual([[0], [30], 'period']);
    player.run();
    pass(player, 4 * PERIOD); // 数秒たっても、まだ切り替えの途中
    player.pause();
    expect(player.state.switching?.elapsed).toBe(4 * PERIOD);
    expectWords(step(8), ['30° へのビームに'], ['toward 30°']);
    player.reset();
    expect([player.unit, player.state.switching?.elapsed]).toEqual(['period', 0]);
    for (let i = 1; i <= 8; i += 1) {
      player.step();
      expect(player.state.switching?.elapsed).toBe(i * PERIOD);
    }
    expectTurning(player.state);
    expectWords(step(9), ['[Step ▶] を 8 回', '1 回押すたびに、新しい波が 1 波長ずつ', '8 回押した所', '手前の波は 30° へ'], ['[Step ▶] 8 times', 'go 1 wavelength farther', 'After 8 presses', 'toward 30°']);
  },
  '8 つの実験の見どころ': () => {
    expect(EXPERIMENTS).toHaveLength(8);
    expectWords((texts) => texts.start.experiments.heading, ['8 つの実験'], ['the 8 experiments']);
    const [front, steer, wide, cancel, turning, squint, taper, gathering] = EXPERIMENTS.map(({ state }) => state) as [State, State, State, State, State, State, State, State];
    const side = f.decibels(decibelsOf(readingIn(front).side!.strength));
    expect(readingIn(front).phase).toBe(0);
    expectWords(look(0), [`${front.setting.elements} 個の素子`, `は ${widthIn(front)} です`, `${side} です`], [`The ${front.setting.elements} elements`, `is ${widthIn(front)}`, `${side} at the strongest`]);
    expect(readingIn(steer).width!).toBeGreaterThan(readingIn(front).width!);
    expectWords(look(1), [`[位相差] を ${f.sizeDegrees(readingIn(steer).phase)} に`, '素子を 1 個から足していくと、丸く広がる波が、細いビームに', `幅は ${widthIn(steer)} です`], [`[Phase step] of ${f.sizeDegrees(readingIn(steer).phase)}`, 'Add the elements from 1, and', `is wider: ${widthIn(steer)}`]);

    const { aligned } = readingIn(wide);
    expect(aligned).toEqual([expect.closeTo(-aligned[2]!, 9), 0, expect.any(Number)]);
    const away = f.sizeDegrees(aligned[2]!);
    const near = readingIn(withSetting(wide, { spacing: 0.5 }));
    expect([near.aligned, near.grating]).toEqual([[0], 'none']);
    expectWords(look(2), [`${wide.setting.elements} 個の素子を、${f.fixed(wide.setting.spacing, 2)} 波長ずつ`, `左右の ${away} にも`, '0.50 まで狭くすると、正面の 1 本だけ'], [`${wide.setting.elements} elements stand ${f.fixed(wide.setting.spacing, 2)} wavelengths apart`, `strength ${away} to each side`, 'at 0.50, only']);

    const { main, width, phase } = readingIn(cancel);
    expect([main, width, isAlmostZero(arrowsAt(emissionsOf(cancel).now, 0).strength)]).toEqual([[-90, 90], null, true]);
    const back = withSetting(cancel, { steer: { by: 'phase', phase: 0 } });
    expect([readingIn(back).main, arrowsAt(emissionsOf(back).now, 0).strength]).toEqual([[0], expect.closeTo(1, 12)]);
    expectWords(look(3), ['を 0° に戻すと、正面がいちばん強く'], ['back to 0°, and the waves are strongest straight ahead']);
    expectWords(look(3), [`${cancel.setting.elements} 個の素子の波を、${f.sizeDegrees(phase)} ずらします`, `真横の ${f.degrees(-90)} と ${f.degrees(90)}`], [`${cancel.setting.elements} elements send their waves ${f.sizeDegrees(phase)} apart`, `toward ${f.degrees(-90)} and ${f.degrees(90)}`]);

    const later: State = { ...turning, switching: { ...turning.switching!, elapsed: 8 * PERIOD } };
    expectTurning(later);
    expect(readingIn(later).main).toEqual([30]);
    // 5 波長の所は、落ち着いた 30° のビームと同じ。ただし、近いので、いちばん強い向きは 30° ちょうどでない。「30° を向く」とは書かない（1H-01）
    const strongest = (state: State): number => {
      const strengths = Array.from({ length: 1801 }, (_, i) => fieldAt(state, 5 * Math.sin(((i / 10 - 90) * Math.PI) / 180), 5 * Math.cos(((i / 10 - 90) * Math.PI) / 180)).mean);
      return strengths.indexOf(Math.max(...strengths)) / 10 - 90;
    };
    expect([strongest(later), strongest(steer)].map((angle) => angle.toFixed(1))).toEqual(['31.9', '31.9']);
    expectWords(look(4), ['30° へのビームに切り替えます', '8 周期たつと、アンテナから 5 波長の所では 30° へのビーム', '16 波長の所は、まだ正面'], ['switched to a beam toward 30°', 'after 8 periods, you see the new beam toward 30° at 5 wavelengths', 'still the old beam straight ahead at 16 wavelengths']);

    // 周波数を上げると、正面の側に寄る（7.3）。位相差は、そのまま
    const raised = withSetting(squint, { frequency: RANGES.frequency.max });
    const [from, to] = [squint, raised].map((state) => readingIn(state).main[0]!) as [number, number];
    expect([from, readingIn(raised).phase]).toEqual([45, readingIn(squint).phase]);
    expect(to).toBeGreaterThan(0);
    expect(to).toBeLessThan(from);
    const [percent, before, after] = [f.percent(raised.setting.frequency!), f.sizeDegrees(from), f.sizeDegrees(to)];
    const weaker = f.decibels(decibelsOf(arrowsAt(emissionsOf(raised).now, from).strength));
    const apart = f.fixed(squint.setting.spacing, 2);
    expectWords(look(5), [`${squint.setting.elements} 個の素子を、${apart} 波長ずつ`, `右へ ${before} に`, `${percent} まで上げると`, `${before} から ${after} へ、正面の側に`, `${weaker} まで下がります`], [`${squint.setting.elements} elements stand ${apart} wavelengths apart`, `points ${before} to the right`, `to ${percent}`, `from ${before} to ${after}, closer to straight ahead`, `drops to ${weaker}`]);

    // 両端を弱くすると、サイドローブが弱まり、ビームは太く、弱くなる（7.4）
    expect(taper.setting).toEqual(front.setting);
    const tapered = withSetting(taper, { edge: 40 });
    const sides = [taper, tapered].map((state) => f.decibels(decibelsOf(readingIn(state).side!.strength))) as [string, string];
    const levels = [taper, tapered].map((state) => decibelsOf(arrowsAt(emissionsOf(state).now, 0).strength)) as [number, number];
    const loss = f.decibels(levels[0] - levels[1]);
    expect(readingIn(tapered).width!).toBeGreaterThan(readingIn(taper).width!);
    expectWords(look(6), [`${taper.setting.elements} 個の素子で、両端`, 'を 40% まで下げる', `${sides[0]} から ${sides[1]} に弱まります`, `${widthIn(taper)} から ${widthIn(tapered)} に太く`, `${loss} 弱く`], [`same ${taper.setting.elements} elements`, 'the ones at both ends', 'to 40%', `from ${sides[0]} to ${sides[1]}`, `from ${widthIn(taper)} to ${widthIn(tapered)}`, `${loss} weaker`]);

    // 8 波長先に集めると、その点で強くなり、ずっと遠くでは、ちょうど逆に弱まる（7.5）
    expect([readingIn(gathering).main, gathering.setting.focus]).toEqual([[0], undefined]);
    const plain: NaiveArray = { elements: gathering.setting.elements, spacing: gathering.setting.spacing, steer: { by: 'angle', angle: 0 }, active: gathering.active };
    const [spread, gathered] = [plain, { ...plain, focus: 8 }].map((array) => [8, 1e7].map((distance) => naiveSpotStrength(array, 0, distance))) as [[number, number], [number, number]];
    const [low, high] = [spread, gathered].map(([there]) => f.decibels(decibelsOf(there))) as [string, string];
    expect([gathered[0] / spread[0], f.decibels(decibelsOf(spread[1])), f.decibels(decibelsOf(gathered[1]))]).toEqual([expect.closeTo(10, 0), high, low]);
    expectWords(look(7), [`${gathering.setting.elements} 個の素子を、${f.fixed(gathering.setting.spacing, 2)} 波長ずつ`, '8 波長にすると、8 波長先の 1 点で', `${low} から ${high} へ、約 10 倍`, `${high} から ${low} に弱まります`], [`${gathering.setting.elements} elements stand ${f.fixed(gathering.setting.spacing, 2)} wavelengths apart`, 'to 8 wavelengths', 'one spot 8 wavelengths away', `from ${low} to ${high}, about 10 times`, `from ${high} to ${low}`]);
  },
  画面の見かた: () => {
    // 切り替えの間のほかは、おしまいの段落が、見る向きのこと
    for (const { state } of EXPERIMENTS) {
      const story = explain(state, 'beam');
      expect(story.toward === null).toBe(state.switching !== null);
      for (const language of BOTH) expect(tellStory(story, TEXTS[language]).paragraphs.length).toBe(2);
    }
    expect(FIGURES).toHaveLength(3);
    expectWords(rowOf('screen', 0, 1), [`横は ${VIEW.width} 波長、奥行きは ${VIEW.depth} 波長`], [`${VIEW.width} wavelengths across and ${VIEW.depth} wavelengths out`]);
    expect([RINGS[0], ...RINGS.slice(1).map((ring, i) => RINGS[i]! - ring)]).toEqual([0, 10, 10, 10]);
    expectWords(rowOf('screen', 0, 2), ['外の円が 0 dB、円 1 つ内側に入るごとに 10 dB', '0 dB は、どの素子も 100% で、全部がそろったとき'], ['The outer circle is 0 dB, and each circle inside it is 10 dB weaker', '0 dB is the strength with every element at 100% and all of them in line']);
    // 端の強さを下げても、0 dB の基準は変わらない。だから、ビームは 0 dB より下がる（PHY-03）
    const beamOf = (change: Partial<Setting>): number => decibelsOf(arrowsAt(emissionsOf(withSetting(stateOf('front-1'), change)).now, 0).strength);
    expect([beamOf({}), beamOf({ edge: 40 }), beamOf({ edge: 20 })]).toEqual([expect.closeTo(0, 9), expect.closeTo(-3.576, 3), expect.closeTo(-5.193, 3)]);
    expectWords(rowOf('screen', 0, 2), ['素子を弱くしているときの破線は、どの素子も 100% のとき', '両方なら、もとの周波数で、どの素子も 100% のとき'], ['with every element at 100%. When you do both', 'at the original frequency with every element at 100%']);
    expectWords(rowOf('screen', 0, 3), ['この 2 つが'], ['When these two']);
    // 集める点の輪と、同じだけ離れた半円。集める点が図の外なら、輪は無い（UI-24）
    const markOf = (angle: number, focus: number) => focusMarkOf(withSetting(stateOf('focus-1'), { steer: { by: 'angle', angle }, focus }))!;
    const { radius, spot } = markOf(30, 8);
    expect([radius, Math.hypot(spot!.x, spot!.y), markOf(60, 20).spot, markOf(60, 20).exit.x > 0]).toEqual([8, expect.closeTo(8, 12), null, true]);
    expectWords(rowOf('screen', 0, 1), ['細い半円は'], ['thin half circle']);
    // 集めている間の、隣との差。3 個以上なら、ずらした分が素子ごとに違い、2 個なら、差は 1 つ（UI-24、P107）
    for (const active of [2, 3, 8, 12]) for (const angle of [0, 30]) {
      const { arrows } = arrowsAt(emissionsOf({ ...withSetting(stateOf('focus-1'), { steer: { by: 'angle', angle }, focus: 8 }), active }).now, 20);
      const steps = arrows.slice(1).map(({ shift }, n) => (shift - arrows[n]!.shift).toFixed(6));
      expect(new Set(steps).size).toBe(active - 1);
    }
    expectWords(rowOf('screen', 0, 3), ['3 個以上の素子'], ['If 3 or more elements']);
    expectWords(noteOf('screen', 0), ['1 つ選びます。ほかの 2 つは'], ['Choose one figure', 'The other two']);
    expectWords(rowOf('screen', 2, 0), ['初めの 3 つを'], ['the first three', 'both before and after']);
    expect([RANGES.phase.min, RANGES.phase.max]).toEqual([-180, 180]);
    expectWords(rowOf('screen', 2, 1), ['±180° を越える'], ['past ±180°']);
    expectWords(rowOf('screen', 2, 5), [], ['the elements at both ends']);
  },
  動かし方: () => {
    expectWords(rowOf('moving', 0, 0), [], ['The two take turns']);
    expectWords(rowOf('moving', 0, 1), ['1 秒に動かす周期'], ['in a second']);
    // 1 秒に進む時刻は、いまの周期で r 倍。図の上を山が進む速さは、もとの波長で数えて同じ（UI-18）
    const faster = createPlayer('front-1');
    faster.slide('frequency', 20);
    faster.run();
    pass(faster, 0.5 * TICKS_PER_PERIOD);
    expect(faster.state.tick / TICKS_PER_PERIOD).toBeCloseTo(0.5 * 1.2, 1);
    // 落ち着いた波は、1 周期で元に戻る
    const { state } = createPlayer('steer-30-1');
    expect(currentOf(play(openSession(state), PERIOD, 1))).toEqual(state);
    expect(stepIn(openSession(state), 'period').ok).toBe(false);
    expectWords(rowOf('moving', 0, 3), ['素子を 1 個ずつ', '波は、1 周期で元に'], ['one more element', 'repeat after 1 period']);
    expectWords(rowOf('moving', 0, 4), ['素子を 1 個に'], ['back to 1 sending element']);
    // Step Back が戻す分
    const player = createPlayer('steer-30-1');
    player.hold('spacing');
    for (const value of [0.6, 0.7, 0.8]) player.slide('spacing', value);
    player.release('spacing');
    player.run();
    pass(player, 100);
    player.pause();
    player.stepBack();
    expect([player.state.tick, player.state.setting.spacing]).toEqual([0, 0.8]);
    player.stepBack();
    expect(player.state).toEqual(state);
    player.open('switch-1');
    player.run();
    pass(player, 2.5 * PERIOD);
    player.pause();
    const back = [0, 1, 2].map(() => {
      player.stepBack();
      return player.state.switching!.elapsed;
    });
    expect(back).toEqual([2 * PERIOD, PERIOD, 0]);
    expectWords(rowOf('moving', 0, 5), ['1 つ前の状態', '離すまでを 1 回と数えます', '止めるまでを 1 回と', '1 周期ごとに戻ります'], ['counts as one change', 'A run counts as one', 'back 1 period at a time']);
    // Reset は、Step Back で取り消せる
    player.slide('angle', 12);
    const changed = player.state;
    player.reset();
    expect([player.state, player.isRunning]).toEqual([stateOf('switch-1'), false]);
    player.stepBack();
    expect(player.state).toEqual(changed);
    // 正の角度は、素子の番号が増える側（右）。間隔と素子の数を増やすと、細くなる
    expect(phaseOf(0.5, { by: 'angle', angle: 10 })).toBeGreaterThan(0);
    expectWords(rowOf('moving', 1, 0), ['正面が 0° で、右が +、左が −'], ['Straight ahead is 0°, right is + and left is −']);
    expectWords(rowOf('moving', 1, 1), [], ['this one']);
    const width = (change: Partial<Setting>): number => readingIn(withSetting(stateOf('front-1'), change)).width!;
    expect([width({ spacing: 0.6 }) < width({}), readingIn({ ...withSetting(stateOf('front-1'), { elements: 9 }), active: 9 }).width! < width({})]).toEqual([true, true]);
    // 同じ位相差になる角度には、切り替えられない。一部だけ出している間も
    const still = createPlayer('steer-30-1');
    expect([still.whyNotSwitch(30), still.whyNotSwitch(-30)]).toEqual(['same-phase', null]);
    still.slide('active', 3);
    expect(still.whyNotSwitch(-30)).toBe('not-all-active');
    expectWords(rowOf('moving', 2, 1), ['位相差を一度に変えて', '始められるのは、もとの周波数のときだけ'], ['only at the original frequency']);
    // 周波数。位相差は変わらず、斜めのビームの向きだけがずれる。戻しても、動いたまま（UI-16）
    const { min, max } = RANGES.frequency;
    const tuned = createPlayer('steer-30-1');
    tuned.slide('frequency', max);
    expect([readingIn(tuned.state).phase, tuned.whyNotSwitch(-30)]).toEqual([90, 'frequency']);
    expect(readingIn(tuned.state).main[0]!).toBeLessThan(29);
    expect(readingIn(withSetting(stateOf('front-1'), { frequency: max })).main).toEqual([0]);
    tuned.run();
    tuned.restoreFrequency();
    expect([tuned.isRunning, tuned.state.setting.frequency ?? 0, readingIn(tuned.state).main, tuned.whyNotSwitch(-30)]).toEqual([true, 0, [30], null]);
    expect(min).toBe(-max); // 英語では、増減の大きさを 1 つの数で書く（2C-04）
    expectWords(rowOf('moving', 3, 0), [`${f.percent(min)} から ${f.percent(max)} まで`, '斜めに向けたビームは、向きがずれます'], [`lower or raise the frequency by up to ${max}% of its original value`, 'a beam steered to the side shifts']);
    expectWords(rowOf('moving', 3, 1), ['動いていれば、動いたまま'], ['If it is running, it keeps running']);
    // 端の強さ。両端がその強さになり、真ん中へ向かって強くなる。位相差も、ビームの向きも変わらない。切り替えも始められる。戻しても、動いたまま（UI-20）
    const { min: weakest, max: full } = RANGES.edge;
    const weakened = createPlayer('steer-30-1');
    weakened.slide('edge', weakest);
    const strengths = strengthsOf(weakened.state.setting);
    expect([strengths[0], strengths.at(-1)].map((each) => f.fixed(each! * 100))).toEqual([f.fixed(weakest), f.fixed(weakest)]);
    expect([1, 2, 3].every((n) => strengths[n]! > strengths[n - 1]! && strengths[8 - n - 1]! > strengths[8 - n]!)).toBe(true);
    expect([readingIn(weakened.state).phase, readingIn(weakened.state).main, weakened.whyNotSwitch(-30)]).toEqual([90, [30], null]);
    weakened.run();
    weakened.restoreEdge();
    expect([weakened.isRunning, strengthsOf(weakened.state.setting)]).toEqual([true, Array.from({ length: 8 }, () => 1)]);
    expectWords(rowOf('moving', 4, 0), [`${full}% から ${weakest}% まで`, '真ん中へ向かって、なだらかに強く', 'も、ビームの向きも変わりません'], [`at both ends from ${full}% to ${weakest}%`, 'smoothly stronger toward the middle', 'the direction of the beam stay the same']);
    expectWords((texts) => texts.moving[4]!.heading, [], ['the elements at both ends']);
    expectWords(rowOf('moving', 4, 1), ['動いていれば、動いたまま'], ['If it is running, it keeps running']);
    // 近くの 1 点に集める。集めている間は、位相差と周波数が変えられず、切り替えも始められない。戻しても、動いたまま（UI-23）
    const { min: nearest, max: farthest } = RANGES.focus;
    const gathered = createPlayer('steer-30-1');
    for (const distance of [nearest, farthest]) {
      gathered.slide('focus', distance);
      const { x, y } = spotAt(distance, 30);
      expect(Math.hypot(x, y)).toBeCloseTo(distance, 12);
      const crests = shiftsOf(gathered.state.setting).map((shift, n) => 360 * Math.hypot(x - (n - 3.5) * 0.5, y) + shift);
      for (const crest of crests) expect((crest - crests[0]!) / 360 - Math.round((crest - crests[0]!) / 360)).toBeCloseTo(0, 9);
    }
    const stuck = gathered.session;
    gathered.slide('phase', 20);
    gathered.slide('frequency', 5);
    expect([gathered.session === stuck, gathered.whyNotSwitch(-30)]).toEqual([true, 'focus']);
    expect(new Set(shiftsOf(gathered.state.setting).map((shift, n, all) => (n === 0 ? null : (shift - all[n - 1]!).toFixed(3)))).size).toBe(8); // 隣とのずれが、素子ごとに違う
    gathered.run();
    gathered.restoreFar();
    expect([gathered.isRunning, gathered.state.setting, gathered.whyNotSwitch(-30)]).toEqual([true, stateOf('steer-30-1').setting, null]);
    expectWords((texts) => texts.moving[5]!.heading, ['近くの 1 点に'], []);
    expectWords(rowOf('moving', 5, 0), [`${nearest} 波長から ${farthest} 波長までの 1 点を`], [`one spot toward [Target angle], ${nearest} to ${farthest} wavelengths`]);
    expectWords(rowOf('moving', 5, 1), ['動いていれば、動いたまま'], ['If it is running, it keeps running']);
    const steered = [[100, 34], [-51, -16], [180, 0]].map(([phase, wanted]) => { // 間隔 0.5 なので、sin の値は、位相差 ÷ 180
      gathered.slide('phase', phase!);
      expect(gathered.whyNotFocus()).toEqual(['phase']);
      gathered.steerByAngle();
      return [gathered.state.setting.steer, wanted];
    });
    expect(steered.map(([steer]) => steer)).toEqual(steered.map(([, wanted]) => ({ by: 'angle', angle: wanted })));
    // 周波数を変えていれば、いまのビームでなく、もとの周波数でのビームから選ぶ（5C-04）
    gathered.slide('phase', -50);
    gathered.slide('frequency', 20);
    expect(readingIn(gathered.state).main).toEqual([expect.closeTo(-13.4, 1)]);
    gathered.steerByAngle();
    expect(gathered.state.setting.steer).toEqual({ by: 'angle', angle: -16 });
    expectWords(rowOf('moving', 5, 2), ['0° になります'], ['one on each side', 'the angle becomes 0°']);
    expectWords(rowOf('screen', 2, 6), ['近くの 1 点に'], []);
    // 「眺める」は、いつも、もとの周波数で、どの素子も 100%（P68）
    for (const ticks of [0, 5000]) expect(emissionsOf(gazeAt(ticks)).now.setting).not.toSatisfy((setting: Setting) => 'edge' in setting || 'frequency' in setting || 'focus' in setting);
    expectWords(rowOf('moving', 6, 0), ['もとの周波数で、どの素子も 100% です'], ['at the original frequency with every element at 100%']);
  },
  ことば: () => {
    // 波は、1 周期に 1 波長
    const single: State = { ...stateOf('front-1'), active: 1 };
    /** 素子から distance 波長の所の、弱まる分を戻した波 */
    const swing = (distance: number, tick: number): number => fieldAt({ ...single, tick }, -1.75, distance).value * Math.sqrt(distance + 0.05);
    for (const ticks of [16, PERIOD - 1]) expect(swing(7.1 + ticks / PERIOD, ticks)).toBeCloseTo(swing(7.1, 0), 9);
    expect(Math.abs(swing(7.1, 16) - swing(7.1, 0))).toBeGreaterThan(0.1);
    expectWords(rowOf('words', 0, 0), ['波が 1 回揺れる時間', '1 周期の間に、波は 1 波長だけ'], ['the time of one swing', 'to the next one', 'In 1 period, a wave goes just 1 wavelength']);
    // 周波数を上げると、山と山の間が 1/r 倍になる
    const high = withSetting(single, { frequency: 20 });
    const wave = (distance: number): number => fieldAt(high, -1.75, distance).value * Math.sqrt(distance + 0.05);
    expect(wave(7.1 + 1 / 1.2)).toBeCloseTo(wave(7.1), 9);
    expectWords(rowOf('words', 0, 1), ['波が 1 秒に揺れる回数'], ['swings in a second']);
    expectWords(rowOf('words', 0, 2), ['0 より高い'], ['above 0', 'below 0']);
    expectWords(rowOf('words', 0, 3), ['360° が、ちょうど 1 周期'], ['360° is a shift of exactly 1 period']);
    // 2 個がそろうと、振れ幅は 2 倍、強さは 4 倍
    const strengthOf = (active: number): number => arrowsAt(emissionsOf({ ...stateOf('front-1'), active }).now, 0).strength;
    expect(strengthOf(2) / strengthOf(1)).toBeCloseTo(4, 9);
    expectWords(rowOf('words', 0, 4), ['振れ幅の 2 乗', '振れ幅が 2 倍なら、強さは 4 倍'], ['2 times the amplitude is 4 times the strength']);
    expect([decibelsOf(1 / 2), decibelsOf(1 / 10), decibelsOf(1 / 100)]).toEqual([expect.closeTo(-3, 1), expect.closeTo(-10, 9), expect.closeTo(-20, 9)]);
    expectWords(rowOf('words', 0, 5), ['−3 dB で約半分、−10 dB で 10 分の 1、−20 dB で 100 分の 1'], ['−3 dB is about a half, −10 dB is 1/10, and −20 dB is 1/100']);
    expectWords(rowOf('words', 1, 0), ['アンテナの 1 つ'], ['One of the small antennas']);
    expectWords(rowOf('words', 0, 5), ['0 dB は、どの素子も 100% で、全部の波が'], ['0 dB is the strength with every element at 100% and all the waves']);
    expectWords(rowOf('words', 1, 1), [], ['at one end']);
    // 素子の強さは、振れ幅の割合。強さ（dB にするもの）は、その 2 乗になる
    const alone = (change: Partial<Setting>): number => fieldAt(withSetting(single, change), -1.75, 7.1).mean;
    expect(alone({ edge: 40 }) / alone({})).toBeCloseTo(0.4 ** 2, 12);
    expectWords(rowOf('words', 1, 2), ['いちばん強いときを 100% として'], ['with the strongest as 100%', 'at both ends']);
    // 幅の端は、ビームの真ん中の半分の強さ
    const { now } = emissionsOf(stateOf('front-1'));
    expect(arrowsAt(now, readingOf(now).width! / 2).strength).toBeCloseTo(1 / 2, 9);
    expectWords(rowOf('words', 2, 1), ['真ん中の半分（約 −3 dB）'], ['drops to half of the middle of the beam (about −3 dB)']);
    // 全部を出していれば、端を弱くするほど、サイドローブは弱まり、ビームは太くなる
    for (let elements = 3; elements <= RANGES.elements.max; elements += 1) for (const spacing of [0.5, 0.7]) {
      const all = Array.from({ length: 9 }, (_, i) => readingIn({ ...stateOf('front-1'), active: elements, setting: { elements, spacing, steer: { by: 'angle', angle: 0 }, ...(i === 0 ? {} : { edge: 100 - 10 * i }) } }));
      for (const [i, { side: lobe, width: wide }] of all.entries()) if (i > 0) expect([(lobe?.strength ?? 0) < (all[i - 1]!.side?.strength ?? 1e-9), wide! > all[i - 1]!.width!]).toEqual([true, true]);
    }
    // 近くに集めている間は、かえって強くなることもある。端にあった強い波が、範囲の中の山になる（5C-03）
    const lobes = [{}, { edge: 80 }].map((extra) => readingIn(withSetting(stateOf('focus-1'), { steer: { by: 'angle', angle: 40 }, focus: 8, ...extra })).side!);
    expect(lobes.map(({ angles, strength }) => [angles.length, ...angles, decibelsOf(strength)])).toEqual([[1, expect.closeTo(55.7, 1), expect.closeTo(-11, 1)], [1, expect.closeTo(-87.5, 1), expect.closeTo(-5, 1)]]);
    expectWords(rowOf('words', 2, 2), [], ['the ones at both ends', 'the elements at both ends']);
    // 集める点。ふつうは、横より奥に長い。別の向きの強い波も、サイドローブに数える（PHY-15）
    const shapes = range(2, 12).flatMap((elements) => [0.25, 0.5, 0.75, 1, 1.25, 1.5].flatMap((spacing) => [0, 30, 60].flatMap((angle) => [4, 8, 14, 20].map((focus) => gatherOf(emissionsOf({ ...single, active: elements, setting: { elements, spacing, steer: { by: 'angle', angle }, focus } }).now)!)))).filter(({ across, depth }) => across !== null && depth !== null);
    expect(shapes.length).toBeGreaterThan(600);
    expect(shapes.filter(({ across, depth }) => (depth!.far ?? Infinity) - depth!.near > across!).length / shapes.length).toBeGreaterThan(0.98);
    expectWords(rowOf('words', 2, 7), ['波の山をそろえる 1 点が', 'ねらうのは 1 点でも'], ['the one spot', 'aim at one spot']);
    const strong = readingIn(withSetting(stateOf('wide-1'), { focus: 8 })).side!;
    expect([f.decibels(decibelsOf(strong.strength)), readingIn(stateOf('wide-1')).side!.strength < strong.strength / 10]).toEqual(['−0.7 dB', true]);
    const nulls = sumIn(stateOf('front-1'), 'zero');
    expect(isAlmostZero(nulls.strength)).toBe(true);
    expectWords(rowOf('words', 2, 4), ['強さが 0 になる向き'], ['the strength is 0']);
  },
  この計算について: () => {
    expectWords(rowOf('about', 0, 0), ['素子 1 つずつの波'], []);
    expectWords(rowOf('about', 0, 1), ['1 つの計算から'], ['One calculation']);
    for (const [spacing, angle] of [[0.5, 30], [0.7, -20]] as const) expect(phaseOf(spacing, { by: 'angle', angle })).toBeCloseTo(360 * spacing * Math.sin((angle * Math.PI) / 180), 9);
    expectWords(rowOf('about', 0, 2), ['1 波長を 360° として'], ['1 wavelength as 360°']);
    // 位相差は同じまま、斜めのビームだけが動く。大きく曲げるほど、大きく動く。素子が多いほど、幅とくらべて大きく動く。時間でずらすと（位相差も r 倍）、動かない
    const at = (angle: number, elements = 8, frequency = 5): { readonly moved: number; readonly share: number } => {
      const [before, after] = [0, frequency].map((each) => readingIn({ ...stateOf('front-1'), active: elements, setting: { elements, spacing: 0.5, steer: { by: 'angle', angle }, ...(each === 0 ? {} : { frequency: each }) } })) as [Reading, Reading];
      expect(after.phase).toBe(before.phase);
      return { moved: before.main[0]! - after.main[0]!, share: (before.main[0]! - after.main[0]!) / before.width! };
    };
    expect(at(0).moved).toBe(0);
    expect([at(15), at(30), at(45)].map(({ moved }) => moved)).toEqual([expect.closeTo(0.73, 2), expect.closeTo(1.56, 2), expect.closeTo(2.67, 2)]);
    expect(at(45, 12).share).toBeGreaterThan(at(45, 8).share * 1.4);
    expect(readingIn(withSetting(stateOf('front-1'), { steer: { by: 'phase', phase: 90 * 1.2 }, frequency: 20 })).main).toEqual([expect.closeTo(30, 9)]);
    // 端の強さを下げると、送る力の合計（振れ幅の 2 乗の合計）が減る。弱くなるのは、ほとんど、そのため。同じ力でくらべると、残りの分だけ（HLP-06、教科書の式 6.24・6.26）
    const eight = stateOf('front-1').setting;
    const weights = strengthsOf({ ...eight, edge: 40 });
    const [sum, power] = [weights.reduce((total, w) => total + w, 0), weights.reduce((total, w) => total + w * w, 0)];
    const loss = -decibelsOf((sum / eight.elements) ** 2);
    const fromPower = -decibelsOf(power / eight.elements);
    expect(fromPower / loss).toBeGreaterThan(0.8);
    /** 立体に広がる波で、送る力の合計を同じにしたときの、ビームの強さ（指向性） */
    const directivity = (each: readonly number[], spacing: number): number => each.reduce((total, w) => total + w, 0) ** 2 / each.reduce((total, w, k) => total + each.reduce((inner, v, l) => inner + w * v * (k === l ? 1 : Math.sin(2 * Math.PI * spacing * (k - l)) / (2 * Math.PI * spacing * (k - l))), 0), 0);
    const rest = -decibelsOf(directivity(weights, 0.5) / directivity(weights.map(() => 1), 0.5));
    expect([eight.elements, eight.spacing, rest]).toEqual([8, 0.5, expect.closeTo(loss - fromPower, 9)]);
    const share = `${Math.round((power / eight.elements) * 100)}%`;
    const [lost, left] = [f.decibels(loss), f.decibels(rest)];
    expectWords(rowOf('about', 0, 4), [`8 個の素子で 40% なら、どの素子も 100% のときの ${share} です`, `ビームが ${lost} 弱くなる`, `約 ${left} です`, '間隔が 0.50 のとき'], [`With 8 elements and an edge strength of 40%, it is ${share} of what it is with every element at 100%`, `gets ${lost} weaker`, `only about ${left} weaker`, 'at a spacing of 0.50']);
    // 別の向きのビームも、同じだけ弱くなる。そろう向きは変わらない（P75）
    const two = (edge?: number) => emissionsOf(withSetting(stateOf('wide-1'), edge === undefined ? {} : { edge })).now;
    expect(readingOf(two(40)).aligned).toEqual(readingOf(two()).aligned);
    const lows = readingOf(two()).aligned.map((angle) => arrowsAt(two(40), angle).strength / arrowsAt(two(), angle).strength);
    expect(lows).toHaveLength(3);
    for (const low of lows) expect(low).toBeCloseTo(lows[0]!, 9);
    expect(lows[0]!).toBeLessThan(0.5);
    // 強さと位相がわずかにばらつくと、ならして、サイドローブの山は、計算より強くなる。ばらつきは、決まった並びの数で作る
    const { now: weak } = emissionsOf(withSetting(stateOf('front-1'), { edge: 20 }));
    const { angles: [peak], strength: ideal } = readingOf(weak).side!;
    let seed = 7;
    const error = (size: number): number => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648 - 0.5) * 2 * size;
    const shaken = Array.from({ length: 400 }, () => {
      const parts = strengthsOf(weak.setting).map((w, n) => [w * (1 + error(0.1)), 2 * Math.PI * 0.5 * n * Math.sin((peak! * Math.PI) / 180) + error(0.1)] as const);
      return (parts.reduce((total, [w, turn]) => total + w * Math.cos(turn), 0) ** 2 + parts.reduce((total, [w, turn]) => total + w * Math.sin(turn), 0) ** 2) / 64;
    });
    expect(shaken.reduce((total, each) => total + each, 0) / shaken.length).toBeGreaterThan(ideal * 1.5);
    expectWords(rowOf('about', 2, 11), ['目安の 1 つ'], []);
    expectWords(rowOf('about', 1, 6), ['素子を 1 つずつ、別の強さに'], []);
    // 近くの 1 点に集めるとき。遠い素子ほど先に出す。先に出す分は、遠くへ向けるときとの違い（PHY-14）
    const near = stateOf('focus-1');
    const aimed = (focus: number | undefined, angle = 0): State => withSetting(near, { steer: { by: 'angle', angle }, ...(focus === undefined ? {} : { focus }) });
    for (const angle of [0, 30]) {
      const { setting } = aimed(8, angle);
      const { x, y } = spotAt(8, angle);
      const [paths, shifts, leads] = [Array.from({ length: 12 }, (_, n) => Math.hypot(x - (n - 5.5) * 0.6, y)), shiftsOf(setting), leadsOf(setting)];
      shifts.forEach((shift, n) => {
        expect(shift - shifts[0]!).toBeCloseTo(-360 * (paths[n]! - paths[0]!), 9); // 道のりが長いほど、遅れが小さい
        expect(leads[n]).toBeCloseTo(n * 360 * 0.6 * Math.sin((angle * Math.PI) / 180) - shift, 9);
        expect(leads[n]).toBeGreaterThanOrEqual(0);
      });
    }
    expectWords(rowOf('about', 0, 6), ['近くの 1 点に', '1 波長を 360° とするのは、同じ'], ['again with 1 wavelength as 360°']);
    expectWords(rowOf('about', 1, 8), ['集める点は、1 つだけです'], ['More than one focus, or one that keeps', 'There is only one focus']);
    // 弱まる分を戻さないと、集める点より手前が、いちばん強い。波の場の強さは、戻していない値
    const peakOf = (state: State): number => {
      const means = range(100, 2400).map((i) => fieldAt(state, 0, i / 100).mean);
      return (means.indexOf(Math.max(...means)) + 100) / 100;
    };
    for (const focus of [4, 8, 12, 20]) expect(peakOf(aimed(focus))).toBeLessThan(focus);
    expect(peakOf(aimed(8)).toFixed(1)).toBe('6.5');
    expectWords((texts) => texts.about[3]!.heading, ['近くの 1 点に'], []);
    expectWords(rowOf('about', 3, 0), ['で 8 波長先に集めたとき', '約 6.5 波長の所です'], ['focused 8 wavelengths away, it is about 6.5 wavelengths away']);
    // 集めると 1 dB 以上変わる、いちばん遠い距離は、アレイの幅が大きいほど遠い。十分に遠い点なら、遠くへ向けたときと、ほとんど同じ
    const gain = (elements: number, spacing: number, distance: number): number => -decibelsOf(naiveSpotStrength({ elements, spacing, steer: { by: 'angle', angle: 0 }, active: elements }, 0, distance));
    const reaches = ([[8, 0.5], [12, 0.5], [12, 0.6], [12, 1]] as const).map(([elements, spacing]) => range(1, 400).filter((i) => gain(elements, spacing, i / 4) >= 1).at(-1)! / 4);
    expect(reaches).toEqual([7.25, 17.25, 24.75, 69.5]);
    expect(gain(12, 0.6, 1000)).toBeLessThan(0.001);
    expectWords(rowOf('about', 3, 1), ['8 波長先に集めても', `${f.decibels(gain(8, 0.5, 8))} しか`], ['8 wavelengths away', `by only ${f.decibels(gain(8, 0.5, 8))}`]);
    expect([stateOf('front-1').setting.elements, stateOf('front-1').setting.spacing]).toEqual([8, 0.5]);
    // 素子ごとの弱まり方の違い。波の場は、それを入れた計算なので、円の上でいちばん強いサイドローブをくらべる（P92）
    const lobeIn = (state: State): number => {
      const { focus } = state.setting;
      const means = range(0, 900).map((i) => fieldAt(state, focus! * Math.sin((i * Math.PI) / 1800), focus! * Math.cos((i * Math.PI) / 1800)).mean);
      return decibelsOf(Math.max(...means.filter((mean, i) => i > 0 && mean > means[i - 1]! && mean >= (means[i + 1] ?? Infinity))) / means[0]!);
    };
    const apart = [4, 6, 8, 12, 20].map((focus) => Math.abs(lobeIn(aimed(focus)) - decibelsOf(readingIn(aimed(focus)).side!.strength)));
    expect(apart.every((each, i) => i === 0 || each < apart[i - 1]!)).toBe(true);
    expectWords(rowOf('about', 3, 3), ['で 8 波長先に集めたとき', `約 ${f.decibels(apart[2]!)} しか`], ['8 wavelengths away', `only about ${f.decibels(apart[2]!)}`]);
    // 矢印では消えても、波の図には残る（P108）
    const pair = withSetting({ ...near, active: 2 }, { elements: 2, spacing: 0.5, focus: 4 });
    expect([isAlmostZero(arrowsAt(emissionsOf(pair).now, 90).strength), fieldAt(pair, 4, 0).mean / fieldAt(pair, 0, 4).mean]).toEqual([true, expect.closeTo(0.00095, 4)]);
    expectWords(rowOf('about', 0, 7), ['1 周期に 1 波長ずつ'], ['1 wavelength per period']);
    expectWords(noteOf('about', 4), ['10 GHz は、目安'], ['10 GHz is only an example']);
    expectWords(rowOf('about', 1, 7), ['1 つの周波数だけ'], ['only 1 frequency']);
    // 時間の目安。光の速さは、国際単位系（SI）の定義の値
    const [light, hertz, giga] = [299_792_458, 10e9, 1e-9];
    const slow = 10_000_000_000;
    expect([1 / hertz / giga, hertz, Math.round((light / hertz) * 100)]).toEqual([expect.closeTo(0.1, 12), slow, 3]);
    expectWords(rowOf('about', 4, 0), ['10 GHz の電波', '1 周期は 0.1 ナノ秒（100 億分の 1 秒）、1 波長は約 3 cm'], ['waves at 10 GHz', `1 period is 0.1 nanoseconds (1/${slow.toLocaleString('en-US')} of a second), and 1 wavelength is about 3 cm`]);
    expectWords(rowOf('about', 4, 1), ['10 GHz の電波を、100 億分の 1 の速さ'], [`waves of 10 GHz at 1/${slow.toLocaleString('en-US')} of their real speed`]);
    expect([(8 / hertz / giga).toFixed(1), Math.round(((8 * light) / hertz) * 100)]).toEqual(['0.8', 24]);
    expectWords(rowOf('about', 4, 2), ['8 周期後', '0.8 ナノ秒しか', '約 24 cm'], ['8 periods after', 'Only 0.8 nanoseconds', 'about 24 cm']);
    const speed = light.toLocaleString('en-US');
    expectWords(rowOf('about', 5, 0), [`${speed} m/s`, '第 9 版'], [`${speed} m/s`, 'the 9th edition']);
    // 素子の真上での振れ幅は 1 / √(0 + 仮の値)、平均した強さは、その 2 乗の半分
    const single: State = { ...stateOf('front-1'), active: 1 };
    const softening = 1 / (2 * fieldAt(single, -1.75, 0).mean);
    expect(softening).toBeCloseTo(0.05, 12);
    expectWords(rowOf('about', 5, 1), ['距離に 0.05 波長を足します'], ['0.05 wavelengths are added to the distance']);
    expectWords(rowOf('about', 2, 4), ['前の半分だけ'], []);
    expectWords(rowOf('about', 2, 7), ['直前の 1 周期'], []);
    // 切り替えは、図のすべてに届くと終わる
    expect(endOfSwitch(stateOf('switch-1').setting)).toBeGreaterThan(Math.hypot(VIEW.width / 2, VIEW.depth) * PERIOD);
  },
  '「使われる所」の、試す実験と、この教材について書いたこと（HLP-07、TST-07、設計書 8.4）': () => {
    const [front, steer] = [stateOf('front-1'), stateOf('steer-30-1')];
    const toward = (state: State, angle: number): State => withSetting(state, { steer: { by: 'angle', angle } });
    const strengthAt = (state: State, angle: number): number => arrowsAt(emissionsOf(state).now, angle).strength;

    // 基地局。切り替えが終わると、素子の数も間隔もそのままで、向きだけが替わっている
    const player = createPlayer('front-1');
    player.open('switch-1');
    const { setting } = player.state;
    expect(readingOf(emissionsOf(player.state).before!).main).toEqual([0]);
    player.run();
    pass(player, endOfSwitch(setting) + 1);
    expect([player.state.switching, readingIn(player.state).main]).toEqual([null, [30]]);
    expect([player.state.setting.elements, player.state.setting.spacing, player.state.active]).toEqual([setting.elements, setting.spacing, setting.elements]);
    expectWords(rowOf('uses', 0, 0), ['5G の高い周波数'], ['high 5G frequencies']);

    // 衛星。曲げるほど、幅は広がる一方で、強さは変わらない。書いた範囲では、別の向きのビームは出ない（P86）
    let last = 0;
    for (const angle of range(30, 45)) {
      const { width } = readingIn(toward(steer, angle));
      expect(width!).toBeGreaterThan(last);
      last = width!;
    }
    expectWords(rowOf('uses', 0, 1), ['アンテナを動かさずに、ビームを正面から大きく曲げるほど、同じ力で送っても弱くなります', '太くなるだけで、弱くなりません', 'を +45° まで動かします', `${widthIn(steer)} から ${widthIn(toward(steer, 45))} に広がります`], ['when a real flat antenna stays still, the farther the beam is steered from straight ahead, the weaker it gets, even at the same total power', 'it only gets wider, not weaker', 'up to +45°', `from ${widthIn(steer)} to ${widthIn(toward(steer, 45))}`, 'the two methods together']);
    // 素子の数を替えても同じ。幅が決まるのは、2 素子では 30°、3 素子では 43° まで
    for (const elements of range(2, 12)) for (const side of [1, -1]) {
      const widths = range(0, 45).map((angle) => {
        const state: State = { ...withSetting(front, { elements, steer: { by: 'angle', angle: side * angle } }), active: elements };
        expect(strengthAt(state, side * angle)).toBeCloseTo(1, 12);
        return readingIn(state).width;
      });
      const known = widths.filter((width) => width !== null);
      expect([elements, known.length, widths.indexOf(null)]).toEqual([elements, { 2: 31, 3: 44 }[elements] ?? 46, { 2: 31, 3: 44 }[elements] ?? -1]);
      expect(known.every((width, i) => i === 0 || width > known[i - 1]!)).toBe(true);
    }

    // 気象レーダーと、超音波診断。ビームは、目標の角度に付いていく。+ の向きは、図の右
    for (const angle of range(-45, 45)) {
      const { main, grating } = readingIn(toward(front, angle));
      expect([main, grating]).toEqual([[angle], 'none']);
      expect(readingIn(toward(steer, angle)).grating).toBe('none');
    }
    expect(readingIn(toward(front, 60)).grating).toBe('spilling'); // +60° まで動かすと、文に無いことが起きる
    for (const angle of [-45, 45]) expect(Math.abs(strongestAt(toward(front, angle), 16) - angle)).toBeLessThan(2);
    expectWords(rowOf('uses', 0, 2), ['を 0° から +45° まで'], ['from 0° to +45°']);
    // 集める距離を、遠くから左へ動かす。集める点の強さは、いつも 0 dB で、近いほど、横に細くなる（P99）
    player.open('focus-1');
    expect([openingOf('focus-1').view.tab, player.state.setting.focus]).toEqual(['focus', undefined]);
    const spots = [...range(RANGES.focus.min, RANGES.focus.max)].reverse().map((distance) => {
      player.slide('focus', distance);
      return gatherOf(emissionsOf(player.state).now)!;
    });
    spots.forEach(({ now, before, across }, i) => expect([now, before < -1, i === 0 || across! < spots[i - 1]!.across!]).toEqual([expect.closeTo(0, 9), true, true]));
    expectWords(rowOf('uses', 0, 3), ['近くの 1 点に、波を', 'を −45° から +45° まで'], ['Both to steer and to focus', 'from −45° to +45°']);

    // ねらっていない向きにも、同じ強さで出る。間隔を狭くすると、出ない
    const wide = stateOf('wide-1');
    const { aligned } = readingIn(wide);
    expect(aligned).toHaveLength(3);
    for (const angle of aligned) expect(strengthAt(wide, angle)).toBeCloseTo(1, 9);
    expect(readingIn(withSetting(wide, { spacing: 0.5 })).aligned).toEqual([0]);
    // 弱い波がもれる。両端がいちばん弱い。サイドローブは弱まり、ビームは太く、弱くなる
    const weak = withSetting(stateOf('taper-1'), { edge: 40 });
    const weights = strengthsOf(weak.setting);
    expect([weights[0], weights.at(-1)]).toEqual([Math.min(...weights), Math.min(...weights)]);
    expect(readingIn(weak).side!.strength).toBeLessThan(readingIn(stateOf('taper-1')).side!.strength);
    expect(readingIn(weak).width!).toBeGreaterThan(readingIn(stateOf('taper-1')).width!);
    expect(strengthAt(weak, 0)).toBeLessThan(strengthAt(stateOf('taper-1'), 0));
    expectWords(rowOf('uses', 1, 1), ['両端の素子を弱くすると弱まりますが、ビームは太く、弱くなります'], ['They get weaker when you weaken the elements at both ends, but the beam gets wider and weaker']);
    // ビームが太い。足すたびに、細くなる。素子の数が同じでも、アレイの幅が狭いと太い
    player.open('steer-30-1');
    player.setUnit(openingOf('steer-30-1').unit);
    player.startAtOne();
    expect([player.state.active, readingIn(player.state).width]).toEqual([1, null]);
    const widths = range(2, 8).map((count) => {
      player.step();
      expect(player.state.active).toBe(count);
      return readingIn(player.state).width!;
    });
    expect(widths.every((width, i) => i === 0 || width < widths[i - 1]!)).toBe(true);
    expect(readingIn(withSetting(front, { spacing: 0.3 })).width!).toBeGreaterThan(readingIn(front).width!);
    expectWords(rowOf('uses', 1, 2), ['素子が少なく、アレイの幅が狭いと、ビームは太くなります', '素子が 1 つ増え、ビームが細くなります'], ['the array is narrow and the beam is wide', 'adds an element, and the beam gets narrower']);
    // 向きがずれる。位相差は同じまま。ずれるのは、斜めに向けたビームだけで、正面のビームは動かない（4A-03）
    const raised = withSetting(stateOf('squint-1'), { frequency: 20 });
    expect([readingIn(raised).phase, readingIn(stateOf('squint-1')).main, readingIn(raised).main]).toEqual([readingIn(stateOf('squint-1')).phase, [45], [expect.closeTo(36.1, 1)]]);
    for (const frequency of [-20, 20]) expect(readingIn(withSetting(front, { frequency })).main).toEqual([0]);
    expectWords(rowOf('uses', 1, 3), ['ビームを斜めに向けているからです。波長が変わると、山がそろう向きも変わります'], ['to steer the beam away from straight ahead. When the wavelength changes, the direction where the crests line up changes, too']);
    // ある向きにだけ、届かない
    expect(isAlmostZero(strengthAt(stateOf('cancel-1'), 0))).toBe(true);
    expect(strengthAt(stateOf('cancel-1'), 90)).toBeCloseTo(1, 12);

    // 出典の年と版。資料の名前は、tests/readme.test.ts で、README と要件にくらべる
    expectWords(rowOf('uses', 2, 0), ['2022 年 1 月版'], ['January 2022 version']);
    expectWords(rowOf('uses', 2, 1), ['近くの 1 点に', '6G Wireless', '2022 年 12 月の第 3 版'], ['6G Wireless', 'version 3, December 2022']);
    expectWords(rowOf('uses', 2, 2), ['3GPP NR', '2019 年'], ['3GPP NR', '(2019)']);
    expectWords(rowOf('uses', 2, 3), ['2023 年'], ['(2023)']);
    expectWords(rowOf('uses', 2, 4), ['2019 年'], ['(2019, in Japanese)']);
    expectWords(rowOf('uses', 2, 5), ['1977 年'], ['(1977)']);
  },
};
/** 計算や決まりと関わらない、数の入った言い回し */
const USUAL: Readonly<Record<Language, RegExp>> = {
  ja: /一直線|一列|一部|もう一度|一瞬|十分に|1 つずつの波|波長の何倍か/g,
  en: /from the first screen|\bfirst to go back|\bat once\b/gi,
};
const NUMBER: Readonly<Record<Language, RegExp>> = {
  ja: /[0-9]|[一二三四五六七八九十半倍]/,
  en: /[0-9]|\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|first|second|third|half|halve|once|twice|both)\b/i,
};
/** 画面の名前は、上のテストで画面の文字と比べているので、除く */
const restOf = (language: Language, text: string, words: readonly string[]): string => words.reduce((now, word) => now.replaceAll(word, ''), text).replace(/\[[^\]]+\]/g, '').replace(USUAL[language], '');

describe('案内に書いた数（HLP-04）', () => {
  /** 済んだ確かめ。1 つだけ選んで動かしても、最後の確かめが成り立つようにする */
  const done = new Set<string>();
  const run = (name: string): void => {
    if (!done.has(name)) CHECKS[name]!();
    done.add(name);
  };
  it.each(Object.keys(CHECKS))('%s は、計算と決まりから求めた値と同じ', run);

  it('確かめていない数と、数の言葉が、文に残っていない', () => {
    Object.keys(CHECKS).forEach(run);
    for (const language of BOTH) {
      const left = stringsOf(HELP_TEXTS[language]).flatMap(([path, text]) => {
        const rest = restOf(language, text, told[language].filter(([whole]) => whole.includes(text)).map(([, word]) => word));
        return NUMBER[language].test(rest) ? [`${path}: ${rest}`] : [];
      });
      expect(left).toEqual([]);
    }
  });
});
