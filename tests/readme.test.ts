import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { arrowsAt, currentOf, decibelsOf, emissionsOf, fieldAt, openSession, RANGES, readingOf, STANDARD, type State, step, strengthsOf, TICKS_PER_PERIOD } from '../src/engine';
import { gapOf, isAlmostZero, seenOf } from '../src/explain';
import { type ExperimentId, EXPERIMENTS } from '../src/samples';
import { FIGURES } from '../src/share/view';
import { LANGUAGES, type Language, TEXTS } from '../src/text';
import * as f from '../src/text/format';
import { HELP_TEXTS } from '../src/text/help';
import { type NaiveArray, naiveSpotStrength } from './naive';

// README と LICENSE（REL-02、GEN-04、HLP-04）。docs/architecture.md 4.14。

const BOTH = Object.keys(LANGUAGES) as Language[];
const README: Readonly<Record<Language, string>> = { ja: 'README.ja.md', en: 'README.md' };
const place = (name: string): string => fileURLToPath(new URL(`../${name}`, import.meta.url));
const readme = (language: Language): string => readFileSync(place(README[language]), 'utf8');
/** 画面の名前ではない、印の中の文字 */
const COMMANDS: ReadonlySet<string> = new Set(['?', 'npm install', 'example.ts', 'package.json', 'src/', 'hooks.mjs']);
/** リンクと写真の先 */
const links = (text: string): readonly string[] => [...text.matchAll(/\]\(([^)\s]+)\)|<(https:[^>]+)>/g)].map(([, inline, plain]) => (inline ?? plain)!);
/** 文の組み立て。見出しの深さ、引用、箇条書き、表の行、写真が、同じ順に並ぶ */
const shapeOf = (text: string): readonly string[] => text.split('\n').flatMap((line) => /^(?:#+|-|>|\||!)(?= |\[|-)/.exec(line)?.[0] ?? []);
const sectionOf = (language: Language, index: number): string => readme(language).split(/^## /m)[index]!;
/** 画面の文字。関数の文は入れない */
const stringsOf = (value: unknown): readonly string[] => (typeof value === 'string' ? [value] : typeof value === 'object' && value !== null ? Object.values(value).flatMap(stringsOf) : []);

/** 近くに集めることの資料（PHY-14・15） */
const NEARBY = '6G Wireless Communications: From Far-field Beam Steering to Near-field Beam Focusing';

describe('README（GEN-04）', () => {
  it('2 つの言語で、組み立てと、リンクの先がそろう', () => {
    expect(shapeOf(readme('ja'))).toEqual(shapeOf(readme('en')));
    expect(shapeOf(readme('en')).length).toBeGreaterThan(35);
    const shared = (language: Language): readonly string[] => links(readme(language)).filter((link) => !/^README|^docs\/images\//.test(link));
    expect([...shared('ja')].sort()).toEqual([...shared('en')].sort());
    expect(shared('en')).toContain('https://rex0220.github.io/array-lens/');
    expect(BOTH.map((language) => links(readme(language)).filter((link) => link.startsWith('README')))).toEqual([['README.md'], ['README.ja.md']]);
  });

  it('リポジトリの中へのリンクと、その言語の写真 2 枚が、実際にある', () => {
    for (const language of BOTH) {
      const inside = links(readme(language)).filter((link) => !link.startsWith('https:'));
      expect(inside.filter((link) => !existsSync(place(link)))).toEqual([]);
      expect(inside.filter((link) => link.startsWith('docs/images/'))).toEqual(['switch', 'arrows'].map((name) => `docs/images/${name}-${language}.png`));
    }
  });

  it('実験と、画面の名前は、画面の文字と同じ。使わない言葉が無い', () => {
    for (const language of BOTH) {
      const text = readme(language).replaceAll(/```[\s\S]*?```/g, '').replaceAll(/`src\/[a-z]+\/`/g, '').replaceAll('src/samples/', '');
      const rows = sectionOf(language, 2).split('\n').filter((line) => /^\| (?!実験 |Experiment )/.test(line));
      expect(rows.map((line) => line.split(' | ')[0]!.slice(2))).toEqual(EXPERIMENTS.map(({ id }) => TEXTS[language].experiments[id]));
      const screen = new Set(stringsOf(TEXTS[language]));
      const names = [...text.matchAll(/`([^`]+)`/g)].map(([, name]) => name!).filter((name) => !COMMANDS.has(name));
      expect(names.length).toBeGreaterThan(10);
      expect(names.filter((name) => !screen.has(name))).toEqual([]);
      const quoted = [...text.matchAll(/「([^」]+)」|“([^”]+)”/g)].map(([, ja, en]) => (ja ?? en)!).filter((each) => !each.includes(']('));
      expect(quoted).toEqual((['front-1', 'steer-30-1'] as const).map((id) => TEXTS[language].experiments[id]));
      expect(text).not.toMatch(/モデル|見本|初めて|唯一|\bmodels?\b|\bsamples?\b|for the first time|the only\b/i);
    }
  });

  it('実物との違いと、仮の値があることを書く（GEN-04、PHY-01・05〜08・10、HLP-05・06・10）', () => {
    expect([sectionOf('ja', 1), sectionOf('en', 1)]).toEqual([expect.stringContaining('もとの周波数のときの形を、破線で'), expect.stringContaining('its shape at the original frequency')]);
    // もとの周波数の波長で数えるもの（2A-08）
    expect([sectionOf('ja', 2), sectionOf('en', 2)]).toEqual([expect.stringContaining('間隔は、もとの周波数の波長を 1 とした長さ'), expect.stringContaining('wavelengths at the original frequency')]);
    expect([sectionOf('ja', 5), sectionOf('en', 5)]).toEqual([expect.stringContaining('0.05 波長（もとの周波数の波長）'), expect.stringContaining('0.05 wavelengths (at the original frequency)')]);
    for (const word of ['距離の平方根に反比例', '弱まる分を戻して', '色で止めています', '素子どうしの影響、偏波、反射、受信は計算しません', '裏側にも', '位相を変える部品にも、少し時間', '図の全体がすぐに変わります', '位相差と素子の強さは、周波数を変えても同じとします。実物では、少し変わります', '素子は、どの向きにも同じ強さで波を出します', '素子ごとの強さも位相差も、決めた値のとおりに、ぴったり付けられるものとします。実物では、わずかにばらつくので、サイドローブは、計算ほどには弱まりません', '別の強さにすることはできません。選べるのは `端の強さ` だけで、ほかの素子の強さは、真ん中へ向かって、なだらかに強くなるように決まります', '`端の強さ` を下げると、素子に送る力の合計も減ります', 'ビームが弱くなるのは、ほとんど、このためです。送る力の合計を同じにしてくらべると、弱くなるのは約', '通信の信号には周波数の幅がある', '決まった時間だけ遅らせる方式なら、向きは周波数によりません。この方式は計算していません', 'とても遅くしています', 'アンテナを設計する道具でもありません', '同じ 1 つの計算', 'サーバーに送りません']) expect(sectionOf('ja', 4)).toContain(word);
    for (const word of ['falls with the square root of the distance', 'the loss with distance is made up for', 'the color stops', 'The effect of elements on each other, polarization, reflection and receiving are left out', 'also goes out behind', 'the parts that shift the phase also take a little time', 'changes the whole figure at once', 'stay the same when the frequency changes. In a real antenna, they change a little', 'Every element sends equally in all directions', 'taken to be set exactly as chosen. In a real antenna, there are small errors, so the side lobes do not get as weak as calculated', 'cannot set the strength of the elements one at a time. You choose only the `Edge strength`, and the other elements get smoothly stronger toward the middle', 'Lowering the `Edge strength` also lowers the total power sent to the elements', 'most of the reason why the beam gets weaker. Compared at the same total power, the beam gets only about', 'covers a range of frequencies', 'delayed by a set time, instead of being shifted by a set angle, the direction does not depend on the frequency. That method is not calculated', 'slowed down enormously', 'not a tool for designing antennas', 'one and the same calculation', 'not sent to a server']) expect(sectionOf('en', 4)).toContain(word);
    // 近くに集めること（HLP-10、P92・P99・P108）。遠いか近いか、強いか弱いかが逆になると、誤りになる
    for (const [index, ja, en] of [
      [5, '| 近くでは、向きだけでなく距離も選んで、1 点に波を集められること |', '| That nearby, you can choose the distance as well as the direction, and focus the waves on one spot |'],
      [5, 'アレイの幅が大きいほど遠くまで集められることは、上と同じ教科書の式 2.4 による |', 'That a wider array can focus farther away follows from formula 2.4 of the same textbook as above |'],
      [1, '- **近くの 1 点に集める。** ', '- **Focus on a nearby spot.** '],
      [1, '選んだ距離の 1 点で波の山がそろい、そこで強くなります。その代わり、ずっと遠くでは弱くなります', 'the crests line up at one spot at the distance you choose. The waves get stronger there. In return, they get weaker very far away'],
      [3, '心臓の超音波診断では、近くの 1 点に波を集めるところも同じです', 'In ultrasound of the heart, focusing the waves on a nearby spot is the same, too'],
      [3, '向きを変えるときも、集めるときも、波は、決まった角度でなく、決まった時間だけ遅らせる', 'Both to steer and to focus, the waves are delayed by a set time, not shifted by a set angle'],
      [4, '近くの 1 点に集めた強さも、遠いほど弱まる分を戻して、くらべています。戻さずにくらべると、いちばん強い所は、ふつう、集める点より手前になります', 'When the waves are focused nearby, too, the loss with distance is made up for before comparing strengths. Without that, the strongest place is usually nearer than the focus'],
      [4, '集められるのは、近くだけです。アレイの幅が大きいほど、遠くまで集められます。素子は一列なので、図に垂直な方向には、集まりません', 'Only nearby spots can be focused on. The wider the array, the farther away it can focus. The elements stand in a single row, so the waves do not gather in the direction perpendicular to the figure'],
      [4, '集めている間の放射パターンと矢印の足し算には、素子ごとの弱まり方の違いを入れていません。波の図には入っているので、矢印の足し算で波が消える向きにも、弱い波が残ることがあります', 'the pattern and the arrow sum leave out that each wave weakens by a slightly different amount. The wave figure includes it, so weak waves may be left even in a direction where the arrow sum shows that they cancel out'],
    ] as const) expect([sectionOf('ja', index), sectionOf('en', index)]).toEqual([expect.stringContaining(ja), expect.stringContaining(en)]);
    // 端の強さの話の出典。どれも、上の行と同じ教科書（HLP-06）
    for (const word of ['| 両端の素子を弱くするときの、素子ごとの強さの決め方と、サイドローブが弱まる代わりに、ビームが太くなること | 上と同じ教科書の 6.1.5 節。', '| 送る力の合計を同じにしたくらべ方、強さと位相がばらつくときのサイドローブ、サイドローブの強さが設計の目安になること | 上と同じ教科書の 6.1.6 節、']) expect(sectionOf('ja', 5)).toContain(word);
    for (const word of ['| How the strength of each element is set when the ones at both ends are weakened, and that the beam gets wider as the side lobes get weaker | The same textbook as above, section 6.1.5.', '| How to compare at the same total power, what small errors in strength and phase do to the side lobes, and why the strength of the side lobes guides a design | The same textbook as above, sections 6.1.6,']) expect(sectionOf('en', 5)).toContain(word);
    for (const [language, mark] of [['ja', '**仮の値**'], ['en', '**placeholder value**']] as const) {
      expect(sectionOf(language, 5)).toContain(mark);
      expect(links(sectionOf(language, 5))).toEqual(['https://www.bipm.org/en/publications/si-brochure', 'https://arxiv.org/abs/1911.08484v5', 'https://arxiv.org/abs/2203.13035v3']);
      // 要件の PHY-10・11 の出典と、同じ版の、同じ節
      const requirements = readFileSync(place('docs/requirements.md'), 'utf8');
      for (const word of ['Modern Antennas and Microwave Circuits', '6.5.2', '6.1.5', '6.1.6', '6.5.3', '2.4', '6.18']) for (const text of [sectionOf(language, 5), requirements]) expect(text).toContain(word);
      expect(requirements).toContain('arXiv:1911.08484v5');
      // 近くに集めることの出典。要件の PHY-14・15 の出典と、同じ版の、同じ節（HLP-10）
      const nearby = requirements.split('\n').find((line) => line.startsWith('PHY-14・15 の出典'))!;
      for (const word of [NEARBY, 'H. Zhang', 'III-A']) for (const text of [sectionOf(language, 5), nearby]) expect(text).toContain(word);
      expect([sectionOf(language, 5), nearby]).toEqual([expect.stringContaining(`[${NEARBY}](https://arxiv.org/abs/2203.13035v3)`), expect.stringContaining('[arXiv:2203.13035v3]')]);
      expect([sectionOf(language, 5), nearby]).toEqual([expect.stringContaining({ ja: '式 2.4', en: 'formula 2.4' }[language]), expect.stringContaining('式 2.4')]);
      // 案内の出典と、同じ文書
      const title = { ja: '国際単位系（SI）', en: 'The International System of Units (SI)' }[language];
      for (const text of [sectionOf(language, 5), stringsOf(HELP_TEXTS[language].about[5]).join()]) expect(text).toContain(title);
    }
  });

  it('どこで使われているか。案内と同じ 4 つに、違う所と、出典のリンクを付ける（HLP-08・09、TST-07）', () => {
    /** 資料と、その場所。README と、案内と、要件 8.2 の表とくらべる。要件と違う場所を書くのは、リンクに `(` と `)` があるもの（設計書 8.5） */
    const SOURCES: readonly (readonly [titles: Readonly<Record<Language, string>>, link: string, inRequirements: string])[] = [
      [{ ja: 'A Tutorial on Beam Management for 3GPP NR at mmWave Frequencies', en: 'A Tutorial on Beam Management for 3GPP NR at mmWave Frequencies' }, 'https://arxiv.org/abs/1804.01908v2', 'arXiv:1804.01908v2'],
      [{ ja: 'Low-Earth Orbit User Segment in the Ku and Ka-Band', en: 'Low-Earth Orbit User Segment in the Ku and Ka-Band' }, 'https://doi.org/10.1109/MMM.2022.3217961', 'doi:10.1109/MMM.2022.3217961'],
      [{ ja: '偏波化されたフェーズドアレイ気象レーダー（MP-PAWR）開発', en: 'Development of Multi-Parameter Phased Array Weather Radar (MP-PAWR)' }, 'https://www.nict.go.jp/publication/shuppan/kihou-journal/houkoku65-1_HTML/2019R-02-01%2803%29.pdf', 'houkoku65-1_HTML/2019R-02-01(03).pdf'],
      [{ ja: 'Sector scan', en: 'Sector scan' }, 'https://studmed.uio.no/elaring/fag/ultralyd/en/teknologi/org/sektorskan.html', 'https://studmed.uio.no/elaring/fag/ultralyd/en/teknologi/org/sektorskan.html'],
      [{ ja: 'Dynamic cardiac imaging using a focused, phased-array ultrasound system', en: 'Dynamic cardiac imaging using a focused, phased-array ultrasound system' }, 'https://pubmed.ncbi.nlm.nih.gov/879196/', '10.1016/0002-9343(77)90118-8'],
      [{ ja: 'Modern Antennas and Microwave Circuits', en: 'Modern Antennas and Microwave Circuits' }, 'https://arxiv.org/abs/1911.08484v5', 'arXiv:1911.08484v5'],
    ];
    /** 案内の出典の行。名前と、`SOURCES` の何番目から何番目までか。初めの行だけは、README では表の下の文にある */
    const PLACES: readonly (readonly [names: Readonly<Record<Language, string>>, from: number, to: number])[] = [
      [{ ja: 'しくみと、受けるとき', en: 'How it works, and receiving' }, 5, 6],
      [{ ja: '携帯電話の基地局', en: 'Base stations' }, 0, 1],
      [{ ja: '衛星通信', en: 'Satellites' }, 1, 2],
      [{ ja: '気象レーダー', en: 'Radar' }, 2, 3],
      [{ ja: '超音波診断', en: 'Ultrasound' }, 3, 5],
    ];
    const requirements = readFileSync(place('docs/requirements.md'), 'utf8').split(/^### 8\.2 /m)[1]!.split(/^## /m)[0]!;
    for (const language of BOTH) {
      const text = sectionOf(language, 3);
      const [uses, , sources] = HELP_TEXTS[language].uses;
      expect(text.split('\n')[0]).toBe({ ja: 'どこで使われているか', en: 'Where it is used' }[language]);
      const rows = text.split('\n').filter((line) => line.startsWith('| ')).map((line) => line.slice(2, -2).split(' | '));
      expect(rows.shift()).toHaveLength(4);
      // 同じ 4 つを、同じ順に。どの行にも、違う所と、リンクのある出典がある
      expect(rows.map(([name]) => name)).toEqual(uses!.rows.map(([name]) => name));
      for (const [name, purpose, different, source] of rows) expect([name, purpose!.length > 10, different!.length > 20, links(source!).length > 0]).toEqual([name, true, true, true]);
      // 実物が、このとおりだとは書かない
      for (const word of { ja: ['アンテナを動かさずに、波のずらし方でビームの向きを変えるところ', '実物は、この教材よりずっと複雑', '受けるときは、この教材では計算しません。電子回路を含まない同じアンテナなら、送るときに強い向きが、受けるときにも敏感な向きになります', 'アンテナを動かさずに、ビームを正面から大きく曲げるほど、同じ力で送っても弱くなる。この教材では、太くなるだけで、弱くならない'], en: ['shifting the waves, not moving the antenna, turns the beam', 'Real equipment is far more complex than this tool', 'Receiving is not calculated here. For the same antenna with no electronics in it, the directions where it sends strongly are also the directions where it is sensitive when receiving', 'When a real flat antenna stays still, the farther the beam is steered from straight ahead, the weaker it gets, even at the same total power. Here, it only gets wider, not weaker'] }[language]) expect(text).toContain(word);
      // 資料の名前が、README ではリンクになり、案内には名前だけがある
      const told = stringsOf(sources).join('\n');
      for (const [titles, link, source] of SOURCES) {
        expect(text).toContain(`[${titles[language]}](${link})`);
        expect(told).toContain(titles[language]);
        expect(requirements).toContain(titles.ja);
        expect(requirements).toContain(source);
      }
      expect(links(text)).toEqual(SOURCES.map(([, link]) => link));
      // 案内の出典は、1 行ずつ、どこの話の資料かを、題名と組でくらべる（4A-04）。README の表の行とも、同じ組になる
      const titled = (each: string): readonly string[] => [...each.matchAll(/「([^」]+)」|“([^”]+)”/g)].map(([, ja, en]) => (ja ?? en)!);
      const pairs = PLACES.map(([names, from, to]) => [names[language], SOURCES.slice(from, to).map(([titles]) => titles[language])]);
      // 近くに集めることの資料だけは、README では「値の出典」にある（HLP-10）
      expect(sources!.rows.map(([name, ...rest]) => [name, titled(rest.join())])).toEqual([pairs[0], [{ ja: '近くの 1 点に集めること', en: 'Focusing nearby' }[language], [NEARBY]], ...pairs.slice(1)]);
      expect(titled(sources!.note!)).toEqual([HELP_TEXTS[language].readme]);
      expect(rows.map(([, , , source]) => [...source!.matchAll(/\[([^\]]+)\]\(/g)].map(([, title]) => title))).toEqual(pairs.slice(1).map(([, titles]) => titles));
    }
  });
});

describe('README に書いた数（HLP-04）', () => {
  const stateOf = (id: ExperimentId): State => EXPERIMENTS.find((each) => each.id === id)!.state;
  const readingIn = (state: State) => readingOf(emissionsOf(state).now);
  const NUMBER: Readonly<Record<Language, RegExp>> = {
    ja: /[0-9]|[一二三四五六七八九十半倍]/,
    en: /[0-9]|\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|first|second|third|half|once|twice|both)\b/i,
  };
  /** 数と関わらない言い回しと、題名や文書の名前。画面の名前は、上のテストで比べている */
  const USUAL: Readonly<Record<Language, RegExp>> = {
    ja: /Z80|5G|1 命令ずつ|1 ビートずつ|1 つずつ|一緒|十分に|一瞬|1 本のビーム/g,
    en: /Z80|5G|one (?:instruction|beat) at a time|one at a time|first steps|at once|are both in Japanese|lines? up in one direction/g,
  };

  it('どれも、計算と決まりから求めた値と同じで、確かめていない数が無い', () => {
    const [front, steer, wide, cancel, turning, squint, taper, gathering] = (['front-1', 'steer-30-1', 'wide-1', 'cancel-1', 'switch-1', 'squint-1', 'taper-1', 'focus-1'] as const).map(stateOf) as [State, State, State, State, State, State, State, State];
    const width = (state: State): string => f.plainDegrees(readingIn(state).width!);
    const gap = (state: State): string => f.fixed(state.setting.spacing, 2);
    const count = (state: State): number => state.setting.elements;
    const side = f.decibels(decibelsOf(readingIn(front).side!.strength));
    const shift = f.sizeDegrees(readingIn(steer).phase);
    const [, middle, away] = readingIn(wide).aligned;
    expect([readingIn(front).main, readingIn(front).phase, readingIn(steer).main, middle, readingIn(cancel).main, readingIn(cancel).phase]).toEqual([[0], 0, [30], 0, [-90, 90], 180]);
    expect(isAlmostZero(arrowsAt(emissionsOf(cancel).now, 0).strength)).toBe(true);
    expect(emissionsOf(turning).before).toEqual(emissionsOf(front).now);
    // 切り替えの 8 周期後。5 波長の所は 30° のビーム、16 波長の所は正面のビームと同じ強さ
    const later: State = { ...turning, switching: { ...turning.switching!, elapsed: 8 * TICKS_PER_PERIOD } };
    for (const [radius, settled] of [[5, steer], [16, front]] as const) for (const [x, y] of [[0, 1], [0.5, Math.sqrt(0.75)]] as const) expect(fieldAt(later, radius * x, radius * y).mean).toBeCloseTo(fieldAt(settled, radius * x, radius * y).mean, 12);
    // 写真 2: 消える向き
    const { now } = emissionsOf(steer);
    const seen = seenOf(now, 'zero').angle;
    const sum = arrowsAt(now, seen);
    expect([sum.arrows.length, isAlmostZero(sum.strength)]).toEqual([8, true]);
    const turn = f.sizeDegrees(gapOf(sum)!.total);
    // `Step` の初めの 1 区間は、1/16 周期
    const moved = step(openSession(front), 'sixteenth');
    expect(moved.ok && currentOf(moved.session).tick).toBe(TICKS_PER_PERIOD / 16);
    const { elements, spacing } = RANGES;
    const most = RANGES.frequency.max;
    expect([FIGURES.length, EXPERIMENTS.length]).toEqual([3, 8]);
    // 周波数を上げると、位相差は同じまま、正面の側へずれる（7.3）
    const raised: State = { ...squint, setting: { ...squint.setting, frequency: most } };
    expect(readingIn(raised).phase).toBe(readingIn(squint).phase);
    const [from, to] = [squint, raised].map((state) => f.degrees(readingIn(state).main[0]!)) as [string, string];
    // 両端を弱くすると、サイドローブが弱まり、ビームは太く、弱くなる（7.4）
    expect(taper.setting).toEqual(front.setting);
    const weak: State = { ...taper, setting: { ...taper.setting, edge: 40 } };
    const lobes = [taper, weak].map((state) => f.decibels(decibelsOf(readingIn(state).side!.strength))) as [string, string];
    const [full, left] = [taper, weak].map((state) => decibelsOf(arrowsAt(emissionsOf(state).now, 0).strength)) as [number, number];
    // 8 波長先に集めると、その点で強くなり、ずっと遠くでは、ちょうど逆に弱まる（7.5）
    const plain: NaiveArray = { elements: count(gathering), spacing: gathering.setting.spacing, steer: { by: 'angle', angle: 0 }, active: gathering.active };
    const [far, near] = [plain, { ...plain, focus: 8 }] as const;
    const spot = [far, near].map((array) => f.decibels(decibelsOf(naiveSpotStrength(array, 0, 8)))) as [string, string];
    expect([naiveSpotStrength(near, 0, 8) / naiveSpotStrength(far, 0, 8), gathering.setting.steer, gathering.setting.focus]).toEqual([expect.closeTo(10, 0), plain.steer, undefined]);
    expect([near, far].map((array) => f.decibels(decibelsOf(naiveSpotStrength(array, 0, 1e7))))).toEqual(spot);
    // 素子に送る力の合計と、それを同じにしたときの分（HLP-06。式は tests/help.test.ts）
    const weights = strengthsOf(weak.setting);
    const power = weights.reduce((sum_, w) => sum_ + w * w, 0) / count(weak);
    const [share, rest] = [`${Math.round(power * 100)}%`, f.decibels(full - left + decibelsOf(power))];
    // 10 GHz の電波
    const light = 299_792_458;
    expect([1e9 / 10e9, Math.round((light / 10e9) * 100)]).toEqual([0.1, 3]);
    expect(1 / (2 * fieldAt({ ...front, active: 1 }, -1.75, 0).mean)).toBeCloseTo(0.05, 12);

    const words: Readonly<Record<Language, readonly string[]>> = {
      ja: [
        '8.00 周期後の画面', '新しい波が +30° へ', '（1/16 周期など）ずつ進め', `素子は ${elements.min}〜${elements.max} 個、間隔は ${f.fixed(spacing.min, 2)}〜${f.fixed(spacing.max, 2)} 波長`, '1 周期に 1 波長ずつ', '3 つの図', '8 つの実験', '波長を 1 とした', '同時に出す周波数は、1 つだけ', '（2022 年 1 月版）の 6.5.2 節', '素子を 1 つずつ、別の強さに', `${count(weak)} 素子で 40% なら、どの素子も 100% のときの ${share} です`, `約 ${rest} です（立体に広がる電波で、間隔 ${gap(weak)} のとき）`, '教科書の 6.1.5 節。式 6.18 の、コサインの 2 乗の形（m = 2）', '教科書の 6.1.6 節、6.5.3 節、2.4 節', '正面が 0° です',
        `| ${count(front)} 素子、間隔 ${gap(front)}、ずらさない。ビームは 0° を向き、幅は ${width(front)}。いちばん強いサイドローブは ${side} |`, `| 30° に曲げる | 同じアンテナで、隣どうしを ${shift} ずつずらす。ビームは +30° を向き、幅は ${width(steer)}。`, `| ${count(wide)} 素子、間隔 ${gap(wide)}。±${f.sizeDegrees(away!)} にも`, `| ${count(cancel)} 素子、間隔 ${gap(cancel)}、ずれは 180°。正面では打ち消し合って 0 になり、±90° で`, `| ${count(turning)} 素子を、0° から 30° へ切り替える。8 周期の後、アンテナから 5 波長の所のビームは曲がっているが、16 波長の所は`,
        `| ${count(squint)} 素子、間隔 ${gap(squint)}、ビームは ${from}。位相差を変えずに周波数を ${most}% 上げると、ビームは ${to} へずれる |`,
        `| 「正面」と同じ ${count(taper)} 素子。両端の素子の強さを 40% まで下げると、いちばん強いサイドローブは ${lobes[0]} から ${lobes[1]} に弱まる。その代わり、ビームの幅は ${width(taper)} から ${width(weak)} に広がり、${f.decibels(full - left)} 弱くなる |`,
        `| ${count(gathering)} 素子、間隔 ${gap(gathering)}、ビームは 0°。アンテナから 8 波長先に集めると、その点の強さは ${spot[0]} から ${spot[1]} へ、約 10 倍になる。その代わり、ずっと遠くでは、${spot[1]} から ${spot[0]} に弱まる |`,
        '3GPP NR', '（2019 年）', '（2023 年）', '（1977 年）', '（2022 年 1 月版）によります', '近くの 1 点に集める', '選んだ距離の 1 点で', '近くの 1 点に集めた強さも', '近くの 1 点に波を集める', '素子は一列なので', '距離も選んで、1 点に波を', '6G Wireless Communications', '（2022 年 12 月の第 3 版）', '同じ教科書の式 2.4 による',
        '「30° に曲げる」', `左に、${f.degrees(seen)} の向き`, `8 本の矢印が ${turn} ずつ回って`, '10 GHz の電波なら、1 周期は 0.1 ナノ秒、1 波長は約 3 cm', '同じ 1 つの計算', `光の速さ ${light.toLocaleString('en-US')} m/s`, '第 9 版。10 GHz の電波の、1 波長の長さ', '距離に足す 0.05 波長', 'Node.js 22.12 以上（23 と 25 を除く）', 'Node.js 24 で動かせます',
      ],
      en: [
        'The screen 8.00 periods after', 'head toward +30°', 'such as 1/16 of a period', `choose ${elements.min} to ${elements.max} elements, ${f.fixed(spacing.min, 2)} to ${f.fixed(spacing.max, 2)} wavelengths apart`, '1 wavelength per period', 'Compare three figures', 'Eight experiments', 'the eight experiments', 'the elements at both ends weaker', '0° is straight ahead.',
        `| ${count(front)} elements, spacing ${gap(front)}, no shift. The beam points to 0° and is ${width(front)} wide. The strongest side lobes are at ${side} |`, `| Steer to 30° | The same antenna with a shift of ${shift} between neighbors. The beam points to +30° and is ${width(steer)} wide.`, `| ${count(wide)} elements, spacing ${gap(wide)}. Beams of the same strength also appear at ±${f.sizeDegrees(away!)} |`, `| ${count(cancel)} elements, spacing ${gap(cancel)}, shift 180°. The waves cancel to 0 straight ahead and are strongest at ±90° |`, `| ${count(turning)} elements turn from 0° to 30°. After 8 periods, the beam has turned at 5 wavelengths from the antenna, but at 16 wavelengths`,
        `| ${count(squint)} elements, spacing ${gap(squint)}, beam at ${from}. Raise the frequency by ${most}% without changing the phase step, and the beam shifts to ${to} |`,
        `| The same ${count(taper)} elements as “Straight ahead”. Lower the strength of the elements at both ends to 40%, and the strongest side lobes drop from ${lobes[0]} to ${lobes[1]}. In return, the beam widens from ${width(taper)} to ${width(weak)} and gets ${f.decibels(full - left)} weaker |`,
        `| ${count(gathering)} elements, spacing ${gap(gathering)}, beam at 0°. Focus the waves 8 wavelengths from the antenna, and the strength there rises from ${spot[0]} to ${spot[1]}, about 10 times. In return, very far away, it drops from ${spot[1]} to ${spot[0]} |`,
        '3GPP NR', '(2019)', '(2023)', '(2019, in Japanese)', '(1977)', '(January 2022 version)', 'the two methods together', 'Both to steer and to focus', 'line up at one spot', 'focus the waves on one spot', '6G Wireless Communications', '(version 3, December 2022)', 'follows from formula 2.4',
        '“Steer to 30°”', `the arrow sum toward ${f.degrees(seen)}`, `8 arrows each turn by ${turn}`, 'at 10 GHz, 1 period is 0.1 nanoseconds and 1 wavelength is about 3 cm', 'one and the same calculation', `Speed of light, ${light.toLocaleString('en-US')} m/s`, '9th edition', 'the length of 1 wavelength at 10 GHz', '0.05 wavelengths (at the original frequency) added', 'Only 1 frequency is sent', 'January 2022 version, section 6.5.2', `With ${count(weak)} elements and an edge strength of 40%, it is ${share} of what it is with every element at 100%`, `only about ${rest} weaker (for radio waves that spread in all directions of space, at a spacing of ${gap(weak)})`, 'the ones at both ends are weakened', 'section 6.1.5. The cosine-squared form (m = 2) of formula 6.18', 'sections 6.1.6, 6.5.3 and 2.4', 'Node.js 22.12 or later (except 23 and 25)', 'run it with Node.js 24.',
      ],
    };
    for (const language of BOTH) {
      const text = readme(language).replaceAll(/```[\s\S]*?```/g, '').replaceAll(/\]\([^)\s]+\)|<https:[^>]+>/g, ']').replace(/\*\*/g, '');
      expect(words[language].filter((word) => !text.includes(word))).toEqual([]);
      const left = text.split('\n').map((line) => words[language].reduce((now_, word) => now_.replaceAll(word, ''), line).replace(/`[^`]+`/g, '').replace(USUAL[language], '')).filter((line) => NUMBER[language].test(line));
      expect(left).toEqual([]);
    }
  });
});

describe('README のコードと、ライセンス（GEN-04、REL-02）', () => {
  /** README に書いた動かし方。型を外して動かせる Node.js が要る */
  const RUN = 'node --import ./prototypes/phase1/hooks.mjs example.ts';
  it.skipIf(Number(process.versions.node.split('.')[0]) < 24)('コードの例は、2 つの言語で同じで、書いてある動かし方で、書いてあるとおりに動く（1H-02）', () => {
    const code = (language: Language): string => /```ts\n([\s\S]*?)```/.exec(readme(language))![1]!;
    const bare = (language: Language): string => code(language).replace(/ *\/\/.*$/gm, '');
    expect(bare('ja')).toBe(bare('en'));
    for (const language of BOTH) expect(readme(language)).toContain(`\`\`\`sh\n${RUN}\n\`\`\``);
    // リポジトリに example.ts を置く代わりに、同じ場所から、文字のまま渡す
    const { stdout, stderr } = spawnSync(process.execPath, [...RUN.split(' ').slice(1, -1), '--input-type=module-typescript', '--eval', code('en')], { cwd: place(''), encoding: 'utf8' });
    expect(stderr).toBe('');
    const out = stdout.trim().split('\n').map((line) => JSON.parse(line) as unknown);
    const [far, near] = out as readonly number[];
    const calm = (y: number): number => fieldAt(EXPERIMENTS[0]!.state, 0, y).mean;
    expect(far).toBeCloseTo(calm(16), 12); // まだ強い
    expect(near! / calm(5)).toBeLessThan(0.05); // もう曲がっている
    expect(out.slice(2)).toEqual([[0], [30], expect.closeTo(14.8, 1)]);
    // 後ろに書いた説明の数。動かした値と、コードの中の数と比べる
    const { elements, spacing } = STANDARD.setting;
    expect(spacing).toBe(0.5);
    const width = (out[4] as number).toFixed(1);
    const notes: Readonly<Record<Language, readonly string[]>> = {
      ja: [`${elements} 素子、間隔は半波長、正面を向く`, `8 周期の後（1 周期は ${TICKS_PER_PERIOD} 目盛り）`, '正面の 16 波長先の、', '正面の 5 波長先。', '', JSON.stringify(out[2]), JSON.stringify(out[3]), `およそ ${width} 度`],
      en: [`${elements} elements, half a wavelength apart, pointing straight ahead`, `8 periods later (${TICKS_PER_PERIOD} ticks each)`, '16 wavelengths straight ahead', '5 wavelengths straight ahead', '', JSON.stringify(out[2]), JSON.stringify(out[3]), `about ${width} degrees`],
    };
    expect([...bare('en').matchAll(/8 \* 64|, 0, \d+/g)].map(([each]) => each)).toEqual(['8 * 64', ', 0, 16', ', 0, 5']);
    for (const language of BOTH) {
      const written = [...code(language).matchAll(/\/\/ (.*)$/gm)].map(([, note]) => note!);
      expect(written).toHaveLength(notes[language].length);
      expect(written.filter((note, i) => !note.includes(notes[language][i]!))).toEqual([]);
      for (const [i, note] of written.entries()) expect(note.replace(notes[language][i]!, '')).not.toMatch(/\d/);
    }
  });

  it('Node.js の版と、ライセンス', () => {
    const { engines, license } = JSON.parse(readFileSync(place('package.json'), 'utf8')) as { engines: { node: string }; license: string };
    expect([engines.node, license]).toEqual(['^22.12.0 || ^24.0.0 || >=26.0.0', 'MIT']);
    expect(readFileSync(place('LICENSE'), 'utf8')).toMatch(/^MIT License\n\nCopyright \(c\) 2026 rex0220\n/);
  });
});
