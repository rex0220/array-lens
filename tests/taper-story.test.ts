import { describe, expect, it } from 'vitest';
import { atEven, type Setting, type State, type Steer } from '../src/engine';
import { explain, type Look, taperOf } from '../src/explain';
import { type Language, TEXTS, tellStory } from '../src/text';
import { type NaiveArray, naiveReading, naiveStrength, naiveTop, naiveWeight } from './naive';

// 端を弱めたときの解説と、どの素子も 100% のときとのくらべ（UI-20・22、PHY-12・13、TST-06、設計書 7.6・7.7）

const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const phase = (value: number): Steer => ({ by: 'phase', phase: value });
const at = (elements: number, spacing: number, steer: Steer, edge: number, { active = elements, frequency = 0 } = {}): State => ({
  setting: { elements, spacing, steer, ...(frequency === 0 ? {} : { frequency }), ...(edge === 100 ? {} : { edge }) },
  active,
  tick: 0,
  switching: null,
});
const told = (state: State, look: Look = 'beam', language: Language = 'ja') => tellStory(explain(state, look), TEXTS[language]);
const all = (...args: Parameters<typeof told>): string => {
  const { title, paragraphs } = told(...args);
  return [title, ...paragraphs].join('\n');
};
const sineOf = (degrees: number): number => Math.sin((degrees * Math.PI) / 180);
const degreesOf = (sine: number): number => (Math.asin(Math.max(-1, Math.min(1, sine))) * 180) / Math.PI;

// ここから下の数と言い方は、エンジンと、製品の書式を使わずに決める
const dB = (strength: number): string => `${(10 * Math.log10(strength)).toFixed(1).replace(/^-0\.0$/, '0.0').replace('-', '−')} dB`;
const plain = (degrees: number): string => `${degrees.toFixed(1)}°`;
/** その向きを、文の中でどう書くか。ちょうど整数のときだけ、小数を省く */
const place = (degrees: number): string => {
  const size = Math.abs(degrees);
  return size < 1e-6 ? '正面（0°）' : `${degrees > 0 ? '+' : '−'}${Math.abs(size - Math.round(size)) < 1e-6 ? Math.round(size) : size.toFixed(1)}°`;
};

const naiveOf = ({ setting: { elements, spacing, steer, frequency, edge }, active }: State, changes: Partial<NaiveArray> = {}): NaiveArray => ({
  elements,
  spacing,
  steer,
  active,
  ...(frequency === undefined ? {} : { frequency }),
  ...(edge === undefined ? {} : { edge }),
  ...changes,
});
interface Wanted {
  readonly main: readonly number[];
  readonly others: readonly number[];
  readonly beam: number | null;
  readonly side: number | null;
  readonly width: number | null;
}
/** 別に書いた、ビームの向き（度）と強さ、サイドローブの強さ、幅 */
function wantedOf(state: State, edge: number): Wanted {
  const array = naiveOf(state, { edge });
  const { spacing, steer } = array;
  const { aligned, side, widthFrom } = naiveReading(array);
  const start = steer.by === 'angle' ? sineOf(steer.angle) : steer.phase / 360 / spacing;
  const isMain = (sine: number): boolean => Math.abs(sine - start) < 1e-5 || (steer.by === 'phase' && Math.abs(steer.phase) === 180 && Math.abs(sine + start) < 1e-5);
  const main = aligned.filter(isMain);
  const ends = main.length === 1 ? widthFrom(start) : null;
  return {
    main: main.map(degreesOf),
    others: aligned.filter((sine) => !isMain(sine)).map(degreesOf),
    beam: main.length === 0 ? null : naiveTop(array),
    side: side?.strength ?? null,
    width: ends === null ? null : degreesOf(ends[1]) - degreesOf(ends[0]),
  };
}

const EDGES = [20, 40, 73, 99];
const STEERS: readonly Steer[] = [...[0, 30, -60].map(angle), ...[0, -45, 171, 180, -180].map(phase)];
/** 全部を出した設定。別に書いた値も、一緒に持つ */
const WHOLE: readonly { readonly state: State; readonly even: Wanted; readonly now: Wanted }[] = [2, 3, 4, 8, 12].flatMap((elements) =>
  [0.25, 0.5, 0.8, 1.2, 1.5].flatMap((spacing) =>
    STEERS.flatMap((steer) => {
      const even = wantedOf(at(elements, spacing, steer, 100), 100);
      return EDGES.map((edge) => {
        const state = at(elements, spacing, steer, edge);
        return { state, even, now: wantedOf(state, edge) };
      });
    }),
  ),
);
/** 一部だけ出したものと、周波数を変えたもの */
const PARTLY: readonly State[] = [3, 8, 12].flatMap((elements) => [0.25, 0.5, 1.2].flatMap((spacing) => STEERS.flatMap((steer) => EDGES.flatMap((edge) => [1, 2, elements - 1].map((active) => at(elements, spacing, steer, edge, { active }))))));
const SHIFTED: readonly State[] = [2, 8].flatMap((elements) => [0.25, 0.5, 1.2].flatMap((spacing) => STEERS.flatMap((steer) => EDGES.flatMap((edge) => [-20, 1, 20].flatMap((frequency) => [1, elements - 1, elements].map((active) => at(elements, spacing, steer, edge, { active, frequency })))))));
const SWITCHING: readonly State[] = [2, 8].flatMap((elements) => STEERS.flatMap((steer) => EDGES.flatMap((edge) => [0, 200].map((elapsed) => ({ ...at(elements, 0.5, steer, edge), switching: { from: angle(-12), elapsed } })))));
const STATES: readonly State[] = [...WHOLE.map(({ state }) => state), ...PARTLY, ...SHIFTED, ...SWITCHING];
const LOOKS: readonly Look[] = ['beam', 'zero', 'side', 0, 21, -90];

const WHY = 'サイドローブは、回った矢印が、元の所に戻りきらずに余った分です。その山の向きでは、両端に近い矢印が、余りと同じ側を向いています。そこを短くすると、余りが小さくなります。';
const STAYS = '同じ強さで残ります。波がそろう向きは、強さを変えても、変わらないからです。';

describe('どの素子も 100% のときとのくらべ（UI-20、PHY-13、設計書 7.6）', () => {
  it('ビームの強さ・幅・サイドローブが、どちらも、別に書いた計算と合う。周波数と、出している素子は、いまのまま', () => {
    for (const { state, even, now } of WHOLE) {
      const taper = taperOf(state);
      for (const [levels, wanted] of [[taper.even, even], [taper.now, now]] as const) {
        const where = JSON.stringify(state);
        for (const [value, strength] of [[levels.beam, wanted.beam], [levels.side, wanted.side]] as const) {
          if (strength === null) expect(value, where).toBeNull();
          else expect(value, where).toBeCloseTo(10 * Math.log10(strength), 5);
        }
        if (wanted.width === null) expect(levels.width, where).toBeNull();
        else expect(levels.width, where).toBeCloseTo(wanted.width, 5);
      }
    }
    const state = at(12, 0.45, angle(45), 40, { active: 7, frequency: 20 });
    expect(taperOf(state).even).toEqual(taperOf(at(12, 0.45, angle(45), 100, { active: 7, frequency: 20 })).now);
  });
});

describe('場面を選ぶ（UI-22、AD-40、設計書 7.7 の表）', () => {
  it.each<[string, State, Look, RegExp]>([
    ['1. 波がそろう向きが無い', at(8, 0.25, phase(180), 40), 'beam', /^端の強さを 40% にしても、波がそろう向きはありません\n隣の素子とは、波が 180° ずれています。.*90° まで.*波がそろうかは、波のずれだけで決まります。強さを変えても、そろう向きはできません。\nビームはありません。/],
    ['1. 素子が 2 個でも（3A-04）', at(2, 0.25, phase(180), 40), 'beam', /^端の強さを 40% にしても、波がそろう向きはありません\n/],
    ['1. 一部だけでも（3A-04）', at(8, 0.25, phase(180), 40, { active: 3 }), 'beam', /^端の強さを 40% にしても、波がそろう向きはありません\n/],
    ['2. 一部だけ出している', at(8, 0.5, angle(30), 40, { active: 3 }), 'beam', /^端の強さ 40% で、8 個のうち 3 個を出しています\n素子ごとの強さは、全部を出すときと同じです。\+30° では、3 個の波がそろい、振れ幅は、100% の素子 1 個の 1\.68 倍です。強さは、どの素子も 100% で、8 個の全部がそろったときとくらべて −13\.6 dB です。\n/],
    ['3. 素子が 2 個（3A-04）', at(2, 0.5, angle(0), 40), 'beam', /^2 個では、強さを下げても、形は変わりません\nどちらも端の素子なので、2 つとも 40% の強さになります。.*同じ形のまま、8\.0 dB 弱くなります。\n/],
    ['4. サイドローブが無くなった', at(4, 0.5, angle(0), 25), 'beam', /^端の強さ 25% で、サイドローブが無くなりました\nサイドローブは、.*ビームは 5\.5 dB 弱くなりました。.*幅は 26\.3° から 35\.7° に広がりました。\n/],
    ['5. サイドローブが弱まった', at(8, 0.5, angle(0), 40), 21, /^端の強さ 40% で、サイドローブが −12\.8 dB から −25\.1 dB に弱まりました\nサイドローブは、回った矢印が、元の所に戻りきらずに余った分です。.*両端に近い矢印が、余りと同じ側を向いています。.*ビームは 3\.6 dB 弱くなりました。.*幅は 12\.8° から 15\.3° に広がりました。\n\+21° では、.*強さは −41\.3 dB です。どの素子も 100% のときは、−12\.8 dB でした。$/],
    ['5. 左右に 2 つなら、幅は書かない', at(8, 0.5, phase(180), 40), 'beam', /^端の強さ 40% で、サイドローブが .* に弱まりました\n.*ビームは 3\.6 dB 弱くなりました。\n/],
    ['5. 別の向きのビームも、同じ強さ（P75）', at(4, 1.2, angle(0), 40), 'beam', /^端の強さ 40% で、.* に弱まりました\n.*−56\.4° と \+56\.4° のビームも、正面（0°）のビームと同じ強さで残ります。波がそろう向きは、強さを変えても、変わらないからです。\n/],
    ['6. 初めからサイドローブが無い。幅が決まらなくなる', at(3, 0.25, angle(0), 20), 'beam', /^両端の素子を、20% の強さに下げています\n矢印の長さの合計が減るので、ビームは 6\.6 dB 弱くなりました。.*ビームは広がり、端が ±90° の外に出ました。幅は決まりません。\n/],
    ['わずかに弱い', at(8, 0.5, angle(0), 99), 'beam', /^端の強さ 99% で、サイドローブが −12\.8 dB から −12\.9 dB に弱まりました\n.*ビームは、わずかに弱くなりました。\n/],
  ])('%s', (_, state, look, expected) => {
    expect(all(state, look)).toMatch(expected);
  });

  it.each<[string, State, Look, RegExp]>([
    ['1', at(8, 0.25, phase(180), 40), 'beam', /^At 40% edge strength, the waves still do not line up\nNeighboring waves are 180° apart\..*depends only on how they are shifted\..*\nThere is no beam\./],
    ['2', at(8, 0.5, angle(30), 40, { active: 3 }), 'beam', /^3 of 8 elements are sending, at 40% edge strength\n.*Toward \+30°, the waves of 3 elements line up, and the amplitude is 1\.68 times that of 1 element at 100%\. The strength is −13\.6 dB compared with all 8 elements in line at 100%\.\n/],
    ['3', at(2, 0.5, angle(0), 40), 'beam', /^With 2 elements, weakening them does not change the shape\n.*both are at 40% strength\..*gets 8\.0 dB weaker\.\n/],
    ['4', at(4, 0.5, angle(0), 25), 'beam', /^Edge strength 25% removes the side lobe\n.*5\.5 dB weaker\..*widened from 26\.3° to 35\.7°\.\n/],
    ['5', at(8, 0.5, angle(0), 40), 21, /^Edge strength 40% weakens the side lobe from −12\.8 dB to −25\.1 dB\nA side lobe is .*3\.6 dB weaker\..*widened from 12\.8° to 15\.3°\.\nToward \+21°, .*The strength is −41\.3 dB\. With every element at 100%, it was −12\.8 dB\.$/],
    ['5. 別の向き', at(4, 1.2, angle(0), 40), 'beam', /The waves still line up toward −56\.4° and \+56\.4° too, just as strongly as straight ahead \(0°\)\. Changing the strength does not change where they line up\.\n/],
    ['6', at(3, 0.25, angle(0), 20), 'beam', /^The elements at both ends are set to 20% strength\n.*6\.6 dB weaker\..*its edge went past ±90°, and its width is undefined\.\n/],
  ])('英語: %s', (_, state, look, expected) => {
    expect(all(state, look, 'en')).toMatch(expected);
  });

  it('全部を出しているとき、場面と、書く数と、書かないことが、別に書いた計算のとおり。「弱まりました」「広がりました」は、本当にそうなったときだけ', () => {
    const counts = { none: 0, pair: 0, gone: 0, lower: 0, plain: 0, wider: 0, unsure: 0, same: 0, tiny: 0, others: 0 };
    for (const { state, even, now } of WHOLE) {
      const { elements, edge } = state.setting;
      const { title, paragraphs: [first = ''] } = told(state);
      const where = `${JSON.stringify(state)} ${title}\n${first}`;
      if (now.beam === null) {
        expect(title, where).toBe(`端の強さを ${edge}% にしても、波がそろう向きはありません`);
        expect(first, where).not.toMatch(/弱く|弱ま|広が|残ります/);
        counts.none += 1;
        continue;
      }
      const loss = (10 * Math.log10(even.beam! / now.beam)).toFixed(1);
      const isTiny = loss === '0.0';
      const others = now.others.length === 0 ? '' : `${now.others.map(place).join(' と ')}のビームも、${now.main.map(place).join(' と ')}のビームと${STAYS}`;
      expect(first.includes('残ります'), where).toBe(others !== '');
      if (others !== '') expect(first.replaceAll(' ', ''), where).toContain(others.replaceAll(' ', ''));
      counts.others += Number(others !== '');
      counts.tiny += Number(isTiny);
      if (elements === 2) {
        expect(title, where).toBe('2 個では、強さを下げても、形は変わりません');
        expect(first, where).toContain(`2 つとも ${edge}% の強さになります。矢印は 2 本とも同じだけ短くなるので、放射パターンは、同じ形のまま、${isTiny ? 'わずかに' : `${loss} dB `}弱くなります。`);
        expect(first, where).not.toMatch(/サイドローブ|広が/);
        counts.pair += 1;
        continue;
      }
      const [before, after] = [even.side, now.side].map((side) => (side === null ? null : dB(side)));
      const kind = before !== null && after === null ? 'gone' : before !== null && before !== after ? 'lower' : 'plain';
      counts[kind] += 1;
      expect(title, where).toBe({ gone: `端の強さ ${edge}% で、サイドローブが無くなりました`, lower: `端の強さ ${edge}% で、サイドローブが ${before} から ${after} に弱まりました`, plain: `両端の素子を、${edge}% の強さに下げています` }[kind]);
      if (kind === 'lower') expect(now.side!, where).toBeLessThan(even.side!);
      expect(first.startsWith(WHY), where).toBe(kind !== 'plain');
      expect(first, where).toContain(isTiny ? 'ビームは、わずかに弱くなりました。' : `ビームは ${loss} dB 弱くなりました。`);
      const width = even.width === null ? 'none' : now.width === null ? 'unsure' : plain(even.width) === plain(now.width) ? 'same' : 'wider';
      if (width !== 'none') counts[width] += 1;
      expect(first.includes('広が'), where).toBe(width === 'wider' || width === 'unsure');
      if (width === 'wider') {
        expect(first, where).toContain(`幅は ${plain(even.width!)} から ${plain(now.width!)} に広がりました。`);
        expect(now.width!, where).toBeGreaterThan(even.width!);
      }
      if (width === 'unsure') expect(first, where).toContain('ビームは広がり、端が ±90° の外に出ました。幅は決まりません。');
    }
    expect(Object.entries(counts).filter(([, count]) => count < 8), JSON.stringify(counts)).toEqual([]);
  });

  it('一部だけ出しているときは、いまの値だけを書く。「弱まった」「太くなった」とは書かない（P70）', () => {
    let count = 0;
    for (const state of PARTLY) {
      const { setting, active } = state;
      const { title, paragraphs: [first = ''] } = told(state);
      const where = `${JSON.stringify(state)} ${title}\n${first}`;
      expect([title, first].join(), where).not.toMatch(/弱く|弱まり|太く|広がりました|より/);
      if (active === 1 || title.endsWith('ありません')) continue;
      const total = Array.from({ length: active }, (_, n) => naiveWeight(setting, n)).reduce((sum, weight) => sum + weight, 0);
      expect(title, where).toBe(`端の強さ ${setting.edge}% で、${setting.elements} 個のうち ${active} 個を出しています`);
      expect(first, where).toContain(`${active} 個の波がそろい、振れ幅は、100% の素子 1 個の ${total.toFixed(2)} 倍です。強さは、どの素子も 100% で、${setting.elements} 個の全部がそろったときとくらべて ${dB(naiveTop(naiveOf(state)))} です。`);
      count += 1;
    }
    expect(count).toBeGreaterThan(300);
  });

  it('サイドローブの山では、両端の矢印が、余りと同じ側を向いていて、両端を短くすると、余りが小さくなる（P74、付録 G.10）', () => {
    let count = 0;
    for (const { state, even, now } of WHOLE) {
      if (!told(state).paragraphs[0]!.startsWith(WHY) || even.side === null) continue;
      const { setting: { elements, spacing, steer, edge } } = state;
      const array = naiveOf(state, { edge: 100 });
      for (const sine of naiveReading(array).side!.sines) {
        const offset = steer.by === 'angle' ? spacing * sineOf(steer.angle) : steer.phase / 360;
        const arrows = Array.from({ length: elements }, (_, n) => 2 * Math.PI * n * (spacing * sine - offset)).map((turn) => [Math.cos(turn), Math.sin(turn)] as const);
        const sum = arrows.reduce(([x, y], [dx, dy]) => [x + dx, y + dy] as const, [0, 0] as const);
        for (const [x, y] of [arrows[0]!, arrows.at(-1)!]) expect(x * sum[0] + y * sum[1], JSON.stringify(state)).toBeGreaterThan(0);
        expect(naiveStrength({ ...array, edge: edge! }, sine), JSON.stringify(state)).toBeLessThan(even.side);
        count += 1;
      }
      if (now.side !== null) expect(now.side).toBeLessThan(even.side + 1e-12);
    }
    expect(count).toBeGreaterThan(300);
  });
});

describe('ほかの場面に足す 1 文（UI-22、P70、3A-03）', () => {
  it.each<[string, State, string]>([
    ['切り替えた瞬間', { ...at(8, 0.5, angle(30), 40), switching: { from: angle(0), elapsed: 0 } }, '端の強さは、切り替えの前も後も 40% です。'],
    ['切り替えの途中', { ...at(8, 0.5, angle(30), 40), switching: { from: angle(0), elapsed: 333 } }, '端の強さは、切り替えの前も後も 40% です。'],
    ['素子 1 個', at(8, 0.5, angle(30), 40, { active: 1 }), '強さは、8 個の全部がそろったときとくらべて −26.0 dB です。この素子は端にあるので、強さは 40% です。くらべているのは、どの素子も 100% のときです。'],
    ['周波数', at(12, 0.45, angle(45), 40, { frequency: 20 }), '端の強さが 40% なので、どの素子も 100% のときより、ビームは 3.4 dB 弱くなっています。'],
    ['周波数。一部だけ（3A-03）', at(12, 0.45, angle(45), 40, { active: 5, frequency: 20 }), 'です。端の強さは 40% です。'],
    ['周波数。ビームが無い', at(8, 0.5, angle(60), 40, { frequency: -14 }), '真横を越えて無くなりました。端の強さは 40% です。'],
    ['周波数。0.0 dB', at(12, 0.45, angle(45), 99, { frequency: 20 }), 'です。端の強さは 99% です。'],
  ])('%s', (_, state, expected) => {
    expect(told(state).paragraphs[0]).toContain(expected);
  });

  it('周波数の場面で「弱くなっています」と書くのは、全部を出し、ビームがあり、0.0 dB でないときだけ。数は、別に求めた強さから', () => {
    const counts = { says: 0, plain: 0 };
    for (const state of SHIFTED) {
      if (state.active === 1) continue;
      const { scene } = explain(state, 'beam');
      if (scene.kind !== 'drifted') throw new Error(JSON.stringify(state));
      const { elements, edge } = state.setting;
      const loss = (10 * Math.log10(naiveTop(naiveOf(state, { edge: 100 })) / naiveTop(naiveOf(state)))).toFixed(1);
      const says = state.active === elements && scene.to.length > 0 && loss !== '0.0';
      const [ja, en] = (['ja', 'en'] as const).map((language) => told(state, 'beam', language).paragraphs[0]!);
      const where = `${JSON.stringify(state)}\n${ja}`;
      expect([ja!.includes('弱くなって'), en!.includes('weaker')], where).toEqual([says, says]);
      expect(ja, where).toContain(says ? `端の強さが ${edge}% なので、どの素子も 100% のときより、ビームは ${loss} dB 弱くなっています。` : `端の強さは ${edge}% です。`);
      expect(en, where).toContain(says ? `With ${edge}% edge strength, the beam is ${loss} dB weaker than with every element at 100%.` : `The edge strength is ${edge}%.`);
      counts[says ? 'says' : 'plain'] += 1;
    }
    expect([counts.says > 100, counts.plain > 100], JSON.stringify(counts)).toEqual([true, true]);
  });
});

describe('2 段落め。見ている向きの強さの、くらべ（UI-22、P69、設計書 7.7）', () => {
  it.each<[string, State, Look, RegExp]>([
    ['1. どちらもほぼ 0 なら、足さない', at(8, 0.5, angle(0), 40), 90, /^\+90° では、矢印が、右と左に交互に進んで、元の所に戻ります。波が打ち消し合って、消えます。$/],
    ['2. 書くと同じ数', at(8, 0.5, angle(0), 99), 10, /です。強さは −8\.4 dB で、どの素子も 100% のときと、ほぼ同じです。$/],
    ['3. 弱くなった', at(8, 0.5, angle(0), 40), 21, /の 1% です。強さは −41\.3 dB です。どの素子も 100% のときは、−12\.8 dB でした。$/],
    ['3. 一部だけで、強くなった向きでも、わけは書かない', at(8, 0.5, angle(0), 40, { active: 7 }), 17, /です。強さは .* でした。$/],
    ['3. ビームが無くて、強くなった向き', at(8, 0.25, phase(180), 40), 75, /です。強さは .* でした。$/],
    ['3. いまは消える向き', at(12, 0.5, angle(0), 40), 'zero', /^\+13\.2° では、矢印が 41\.1° ずつ回って、元の所に戻ります。波が打ち消し合って、消えます。どの素子も 100% のときの強さは、−13\.2 dB でした。$/],
    ['4. 強くなった。別の向きのビームの、すその中', at(8, 1, angle(60), 40), 0, /です。強さは −18\.7 dB です。どの素子も 100% のときは、−23\.3 dB でした。強くなったのは、ここがビームのすその中で、ビームが太くなったからです。$/],
    ['4. 強くなった。初めから、すその中（3C-02）', at(8, 0.5, angle(0), 40), 12, /です。強さは −11\.6 dB です。どの素子も 100% のときは、−14\.1 dB でした。強くなったのは、ここがビームのすその中で、ビームが太くなったからです。$/],
    ['5. 強くなった。すその外（P69）', at(5, 0.4, angle(-30), 20), 88, /です。強さは −30\.3 dB です。どの素子も 100% のときは、ほぼ 0 でした。強くなったのは、矢印の長さが変わって、打ち消し合う分が減ったからです。$/],
    ['5. 強くなった。消える向きも、サイドローブも無い（3C-01）', at(5, 0.5, angle(0), 20), 53, /です。強さは −30\.3 dB です。どの素子も 100% のときは、−52\.9 dB でした。強くなったのは、矢印の長さが変わって、打ち消し合う分が減ったからです。$/],
    ['5. 強くなった。近いビームは、±90° の外（P76）', at(8, 0.58, angle(30), 40), -90, /です。強さは −17\.5 dB です。どの素子も 100% のときは、−28\.1 dB でした。強くなったのは、矢印の長さが変わって、打ち消し合う分が減ったからです。$/],
  ])('%s', (_, state, look, expected) => {
    expect(told(state, look).paragraphs[1]).toMatch(expected);
  });

  /** 図に出ているビームの頂上から、見ている向きまで、強さが下がり続けるか。頂上は、ずれがいちばん近いもの */
  function isInSkirt(state: State, sine: number): boolean {
    const { spacing, steer } = state.setting;
    const offset = steer.by === 'angle' ? sineOf(steer.angle) : steer.phase / 360 / spacing;
    const top = offset + Math.round((sine - offset) * spacing) / spacing;
    if (Math.abs(top) > 1 + 1e-9) return false;
    const along = Array.from({ length: 401 }, (_, i) => naiveStrength(naiveOf(state), top + ((sine - top) * i) / 400));
    return along.every((strength, i) => i === 0 || strength <= along[i - 1]! + 1e-12);
  }
  /** 強くなったわけの文（P76）。弱くなったか、言い切れなければ書かない */
  const WHY = {
    weaker: ['', ''],
    silent: ['', ''],
    skirt: ['強くなったのは、ここがビームのすその中で、ビームが太くなったからです。', ' It is stronger because this direction is on the slope of a beam, and the beam got wider.'],
    other: ['強くなったのは、矢印の長さが変わって、打ち消し合う分が減ったからです。', ' It is stronger because the lengths of the arrows changed, and less of the total cancels out.'],
  } as const;
  it('5 つの行の、どれになるかと、書く数と、わけが、別に求めた強さのとおり', () => {
    const counts = { zero: 0, same: 0, gone: 0, weaker: 0, skirt: 0, other: 0, silent: 0, straight: 0 };
    for (const state of [...WHOLE.map(({ state: each }) => each), ...PARTLY]) {
      if (state.active === 1) continue;
      const hasBeam = !told(state).title.endsWith('ありません');
      for (const look of [0, 7, 21, -33, 48, -66, 88] as const) {
        const second = told(state, look).paragraphs[1]!;
        const [even, now] = [naiveStrength(naiveOf(state, { edge: 100 }), sineOf(look)), naiveStrength(naiveOf(state), sineOf(look))];
        const where = `${JSON.stringify(state)} ${look}\n${second} ${even} ${now}`;
        const level = (strength: number): string => (strength < 1e-6 ? 'ほぼ 0' : dB(strength));
        if (now >= 0.999 * naiveTop(naiveOf(state))) {
          expect(second, where).not.toContain('100% のとき');
          counts.straight += 1;
        } else if (even < 1e-6 && now < 1e-6) {
          expect(second, where).not.toContain('100% のとき');
          counts.zero += 1;
        } else if (level(even) === level(now)) {
          expect(second.endsWith(`強さは ${level(now)} で、どの素子も 100% のときと、ほぼ同じです。`), where).toBe(true);
          counts.same += 1;
        } else if (now < 1e-6) {
          expect(second.endsWith(`どの素子も 100% のときの強さは、${level(even)} でした。`), where).toBe(true);
          counts.gone += 1;
        } else {
          const kind = now < even ? 'weaker' : state.active < state.setting.elements || !hasBeam ? 'silent' : isInSkirt(state, sineOf(look)) ? 'skirt' : 'other';
          const [ja, en] = WHY[kind];
          expect(second.endsWith(`強さは ${level(now)} です。どの素子も 100% のときは、${level(even)} でした。${ja}`), where).toBe(true);
          expect(told(state, look, 'en').paragraphs[1]!.endsWith(`, it was ${level(even).replace('ほぼ 0', 'about 0')}.${en}`), where).toBe(true);
          counts[kind] += 1;
        }
      }
    }
    expect(Object.entries(counts).filter(([, count]) => count < 20), JSON.stringify(counts)).toEqual([]);
  });

  it('割合は、いまの強さで、全部がまっすぐ並んだ長さとくらべる（PHY-09・13）', () => {
    for (const state of STATES) {
      if (state.switching !== null) continue;
      const { toward } = explain(state, 21);
      expect(toward!.share, JSON.stringify(state)).toBeCloseTo(Math.sqrt(naiveStrength(naiveOf(state), sineOf(21)) / naiveTop(naiveOf(state))), 6);
      if (toward!.shape === 'straight') expect(toward!.share).toBeGreaterThan(0.999);
    }
    // 端を弱めて、ビームを見ているときも「まっすぐ」
    expect(told(at(8, 0.5, angle(30), 20), 'beam').paragraphs[1]).toContain('矢印がまっすぐ並びます');
  });

  it('くらべるのは、端を弱めた場面だけ。100%、周波数を変えた場面、切り替えの間、素子 1 個では、足さない', () => {
    for (const state of [at(8, 0.5, angle(0), 100), at(8, 0.5, angle(0), 40, { frequency: 20 }), at(8, 0.5, angle(0), 40, { active: 1 })]) expect(told(state, 25).paragraphs[1]).not.toMatch(/dB|100% のとき/);
    for (const state of SWITCHING) expect(told(state, 25).paragraphs[1]).not.toContain('100% のとき');
  });
});

describe('どの状態でも（UI-22）', () => {
  it('端を弱めている間は、どの見る向きでも、2 つの言語とも、端の強さが出る。100% では、出ない', () => {
    for (const state of STATES) for (const look of ['beam', 21] as const) {
      const where = `${JSON.stringify(state)} ${look}`;
      const even: Setting = atEven(state.setting);
      for (const language of ['ja', 'en'] as const) {
        const { title, paragraphs } = told(state, look, language);
        expect([title, paragraphs[0]].join('\n'), where).toMatch(new RegExp(`(?<![\\d.+−])${state.setting.edge}%`));
        expect(all({ ...state, setting: even }, look, language), where).not.toMatch(/端の強さ|両端の素子|100%|edge strength|Edge strength/);
      }
    }
  });

  it('2 つの言語で、題と 2 つの段落が、文として終わる。壊れた値や、余分な空白が無い', () => {
    for (const state of STATES) for (const look of LOOKS) {
      const where = `${JSON.stringify(state)} ${look}`;
      for (const [language, end] of [['ja', /。$/], ['en', /\.$/]] as const) {
        const { title, paragraphs } = told(state, look, language);
        expect(paragraphs, where).toHaveLength(2);
        for (const each of paragraphs) expect(each, where).toMatch(end);
        for (const each of [title, ...paragraphs]) {
          expect(each, where).not.toMatch(/NaN|undefined(?!,|\.)|null|Infinity|\[object|-\d|  |^\s|\s$|[、。（]\s|\s[、。）]/);
          if (language === 'ja') expect(each, where).not.toMatch(/undefined|[^ -~ぁ-んァ-ヶ一-龠ー、。（）「」±−°]/u);
          else {
            expect(each, where).toMatch(/^[A-Z\d][^ぁ-んァ-ヶ一-龠、。（）]*$/);
            expect(each, where).not.toMatch(/[a-z)°%]\.[A-Z]/);
          }
        }
      }
    }
  });
});
