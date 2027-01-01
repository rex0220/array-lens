import { describe, expect, it } from 'vitest';
import { arrowsAt, atOriginal, emissionsOf, phaseOf, readingOf, type State, type Steer } from '../src/engine';
import { driftOf, explain, type Look } from '../src/explain';
import { type Language, TEXTS, tellStory } from '../src/text';
import { naiveStrength } from './naive';

// 周波数を変えたときの、もととの違いと、解説（UI-16・19、PHY-11、TST-05、設計書 6.6・6.7）

const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const phase = (value: number): Steer => ({ by: 'phase', phase: value });
const at = (elements: number, spacing: number, steer: Steer, frequency: number, active = elements): State => ({
  setting: { elements, spacing, steer, ...(frequency === 0 ? {} : { frequency }) },
  active,
  tick: 0,
  switching: null,
});
const told = (state: State, look: Look = 'beam', language: Language = 'ja') => tellStory(explain(state, look), TEXTS[language]);
const all = (...args: Parameters<typeof told>): string => {
  const { title, paragraphs } = told(...args);
  return [title, ...paragraphs].join('\n');
};
const degreesOf = (sine: number): number => (Math.asin(sine) * 180) / Math.PI;
const sineOf = (degrees: number): number => Math.sin((degrees * Math.PI) / 180);

/** 別に書いた、もとのビームの sin と、いまの sin。±1 を越えたら無い（PHY-11）。±180° は、左右に 2 つ */
function beamsOf({ setting: { spacing, steer, frequency = 0 }, active }: State): readonly [from: readonly number[], to: readonly number[]] {
  const start = steer.by === 'angle' ? sineOf(steer.angle) : steer.phase / 360 / spacing;
  const both = steer.by === 'phase' && Math.abs(steer.phase) === 180 ? [-Math.abs(start), Math.abs(start)] : [start];
  const inside = (sines: readonly number[]): readonly number[] => (active === 1 ? [] : sines.filter((sine) => Math.abs(sine) <= 1 + 1e-9).map((sine) => Math.max(-1, Math.min(1, sine))));
  return [inside(both), inside(both.map((sine) => sine / (1 + frequency / 100)))];
}

const FREQUENCIES = [-20, -14, -1, 1, 5, 20];
/** 要点の値を散らした、たくさんの状態 */
const STATES: readonly State[] = [2, 3, 8, 12].flatMap((elements) =>
  [0.25, 0.26, 0.45, 0.5, 0.8, 1, 1.5].flatMap((spacing) =>
    [...[0, 1, -2, 30, -45, 60, -60].map(angle), ...[0, 1, 88, -90, 171, 180, -180].map(phase)].flatMap((steer) =>
      FREQUENCIES.flatMap((frequency) => [1, 2, elements].filter((active, index, list) => list.indexOf(active) === index).map((active) => at(elements, spacing, steer, frequency, active))),
    ),
  ),
);

describe('もととの違い（UI-16、設計書 6.6・6.7）', () => {
  it('前と後の向き、何倍か、もとの向きの、いまの強さが、別に書いた計算と合う', () => {
    const counts = { kept: 0, gone: 0, made: 0, none: 0 };
    for (const state of STATES) {
      const where = JSON.stringify(state);
      const { ratio, from, to, strength } = driftOf(state);
      const wanted = beamsOf(state);
      for (const [index, angles] of [from, to].entries()) {
        expect(angles.length, where).toBe(wanted[index]!.length);
        for (const [i, each] of angles.entries()) expect(sineOf(each), where).toBeCloseTo(wanted[index]![i]!, 9);
      }
      expect(ratio).toBeCloseTo(1 + state.setting.frequency! / 100, 12);
      if (from.length === 0) expect(strength, where).toBeNull();
      // 左右に 2 つなら、どちらも同じ
      else for (const sine of wanted[0]) expect(strength, where).toBeCloseTo(naiveStrength({ ...state.setting, active: state.active }, sine), 9);
      counts[from.length > 0 ? (to.length > 0 ? 'kept' : 'gone') : to.length > 0 ? 'made' : 'none'] += 1;
    }
    expect(Object.values(counts).every((count) => count > 20), JSON.stringify(counts)).toBe(true);
  });

  it('0% では、前と後が同じで、強さは 0 dB の基準のまま', () => {
    expect(driftOf(at(12, 0.45, angle(45), 0))).toEqual({ ratio: 1, from: [45], to: [45], strength: expect.closeTo(1, 12) });
    expect(driftOf(at(8, 0.5, angle(30), 0, 4)).strength).toBeCloseTo(0.25, 12);
  });
});

describe('場面を選ぶ（UI-19、P53、設計書 6.7 の表）', () => {
  it.each<[string, State, RegExp]>([
    ['動いた', at(12, 0.45, angle(45), 20), /^周波数 \+20% で、ビームが \+45° から \+36\.1° へ動きました\n隣を 114\.6° ずつ遅らせることは、変えていません。波長が 0\.83 倍になったので、\+45° では、道のりの分が −114\.6° から −137\.5° に変わり、.*山がそろうのは、\+36\.1° です。\n\+36\.1° では、道のりの分（−114\.6°）と、ずらした分（\+114\.6°）が打ち消し合い/],
    ['動いた。負の角度では、早めるまま', at(12, 0.45, angle(-45), -20), /^周波数 −20% で、ビームが −45° から −62\.1° へ動きました\n隣を 114\.6° ずつ早める.*1\.25 倍.*−45° では、道のりの分が \+114\.6° から \+91\.6° に/],
    ['動いた。左右の 2 つ', at(2, 0.5, phase(180), 20), /^周波数 \+20% で、ビームが −90° と \+90° から −56\.4° と \+56\.4° へ動きました\n隣を 180° ずつ遅らせる.*\+90° では、道のりの分が −180° から −216° に/],
    ['動いた。素子を足している途中', at(8, 0.5, angle(30), 20, 5), /^周波数 \+20% で、ビームが \+30° から \+24\.6° へ動きました\n/],
    ['動いた。別の向きにもある', at(4, 1.2, angle(30), 10), /へ動きました\n隣を 216° ずつ遅らせる.*−216° から −237\.6° に.*です。−17\.6° でも波がそろい、同じ強さの、別の向きのビームになっています。波を 216° ずつ遅らせるのと、144° ずつ早めるのは、同じことです。\n/],
    ['ほとんど動かない', at(8, 0.5, angle(3), 1), /^周波数 \+1% では、ビームはほとんど動きません\n隣を 9\.4° ずつ遅らせることは、変えていません。波長は 0\.99 倍になりましたが、ビームは正面に近いので、\+3° から動いた角度は、0\.1° より小さいです。\n/],
    ['正面のまま', at(8, 0.5, angle(0), 20), /^周波数 \+20% でも、ビームは正面のままです\n.*1\.20 倍になります。ビームの幅は、12\.8° から 10\.7° に変わりました。\n/],
    ['正面のまま。左右にもある', at(4, 1.2, angle(0), 20), /^周波数 \+20% でも、ビームは正面のままです\n.*10\.9° から 9\.1° に変わりました。−44\.0° と \+44\.0° でも波がそろい/],
    ['正面のまま。位相差 0°', at(8, 0.5, phase(0), -20), /^周波数 −20% でも、ビームは正面のままです\n.*0\.80 倍.*12\.8° から 16\.0° に/],
    ['無くなった', at(8, 0.5, angle(60), -14), /^周波数 −14% で、\+60° のビームが無くなりました\n波長が 1\.16 倍になり、道のりの差で作れるずれは、154\.8° までになりました。ずらした分の 155\.9° に足りないので.*\nビームはありません。いま見ているのは/],
    ['無くなり、別の向きに残る', at(8, 0.8, angle(60), -20), /^周波数 −20% で、\+60° のビームが無くなりました\n.*230\.4° まで.*249\.4° に足りない.*−28\.7° でも波がそろい.*249\.4° ずつ遅らせるのと、110\.6° ずつ早めるのは、同じことです。\nもとのビームはありません。いま見ているのは、正面（0°）です。ここでは、/],
    ['左右の 2 つが、どちらも無くなった', at(2, 0.5, phase(180), -20), /^周波数 −20% で、−90° と \+90° のビームが無くなりました\n.*144° まで.*180° に足りない/],
    ['わずかに足りない', at(8, 0.26, phase(88), -6), /^周波数 −6% で、.*のビームが無くなりました\n.*87\.98° までになりました。ずらした分の 88\.00° に足りない/],
    ['できた（P51）', at(8, 0.45, phase(180), 20), /^周波数 \+20% で、−67\.8° と \+67\.8° にビームができました\nもとの周波数では、道のりの差で作れるずれが 162° までなので、ずらした分の 180° を打ち消せませんでした。波長が 0\.83 倍になり、194\.4° まで/],
    ['どちらの周波数にも無い', at(4, 0.25, phase(180), 5), /^周波数 \+5% でも、波がそろう向きはありません\n.*いまの波長では 94\.5° までです。ずらした分の 180° は、もとの周波数でも、いまの周波数でも/],
    ['素子 1 個', at(8, 0.5, angle(30), 20, 1), /^波を出しているのは、素子 1 個だけです\n.*−18\.1 dB です。周波数を \+20% に変えても、これは同じです。\nビームはありません。いま見ているのは、\+24\.6° です。/],
  ])('%s', (_, state, expected) => {
    expect(all(state)).toMatch(expected);
  });

  it.each<[string, State, RegExp]>([
    ['動いた', at(12, 0.45, angle(45), 20), /^Frequency \+20% moves the beam from \+45° to \+36\.1°\nEach wave is still sent 114\.6° later than the one to its left\. .*0\.83 times.*toward \+45° the phase shift caused by the difference in path changed from −114\.6° to −137\.5° and no longer.*toward \+36\.1°\.\n/],
    ['左右の 2 つ', at(2, 0.5, phase(180), 20), /^Frequency \+20% moves the beams from −90° and \+90° to −56\.4° and \+56\.4°\n/],
    ['ほとんど動かない', at(8, 0.5, angle(3), 1), /^Frequency \+1% hardly moves the beam\n.*0\.99 times.*by less than 0\.1° from \+3°\./],
    ['正面のまま', at(4, 1.2, angle(0), 20), /^Frequency \+20% leaves the beam straight ahead\n[^\n]*In other directions, the phase shift caused by the difference in path becomes 1\.20 times as large\. .*from 10\.9° to 9\.1°\. The waves also line up toward −44\.0° and \+44\.0°/],
    ['無くなった', at(8, 0.5, angle(60), -14), /^At −14% frequency, the beam toward \+60° is gone\n.*1\.16 times.*at most 154\.8°\. The phase step is 155\.9°/],
    ['無くなり、別の向きに残る', at(8, 0.8, angle(60), -20), /^At −20% frequency, the beam toward \+60° is gone\n.*The waves also line up toward −28\.7°.*\nThe original beam is gone\. You are looking straight ahead \(0°\)\. Here, /],
    ['2 つとも無くなった', at(2, 0.5, phase(180), -20), /^At −20% frequency, the beams toward −90° and \+90° are gone\n/],
    ['できた', at(8, 0.45, phase(180), 20), /^At \+20% frequency, the waves now line up toward −67\.8° and \+67\.8°\n.*at most 162°, not the phase step of 180°.*up to 194\.4°/],
    ['無い', at(4, 0.25, phase(180), 5), /^At \+5% frequency, the waves still do not line up\n.*at most 94\.5°\. The phase step of 180°/],
    ['素子 1 個', at(8, 0.5, angle(30), 20, 1), /^Only 1 element is sending\n.*This stays the same when the frequency changes to \+20%\./],
  ])('英語: %s', (_, state, expected) => {
    expect(all(state, 'beam', 'en')).toMatch(expected);
  });

  it('「ビームはありません」は、どの向きにもそろわないときと、素子 1 個のときだけ。別の向きにそろうなら「もとの」と付ける（2C-01）', () => {
    const counts = { beam: 0, original: 0, none: 0 };
    for (const state of STATES) {
      const { spacing, steer, frequency = 0 } = state.setting;
      const pitch = spacing * (1 + frequency / 100);
      const center = (steer.by === 'angle' ? spacing * sineOf(steer.angle) : steer.phase / 360) / pitch;
      const hasAny = Array.from({ length: 9 }, (_, i) => center + (i - 4) / pitch).some((sine) => Math.abs(sine) <= 1 + 1e-9);
      const lack = beamsOf(state)[1].length > 0 ? 'none' : state.active > 1 && hasAny ? 'original' : 'beam';
      counts[lack] += 1;
      for (const look of ['beam', 'side', 20] as const) {
        const [ja, en] = (['ja', 'en'] as const).map((language) => told(state, look, language).paragraphs[1]!);
        const where = `${JSON.stringify(state)} ${look}`;
        expect(ja!.match(/^(?:もとの)?ビームはありません。/)?.[0], where).toBe({ none: undefined, beam: 'ビームはありません。', original: 'もとのビームはありません。' }[lack]);
        expect(en!.match(/^There is no beam\.|^The original beam is gone\./)?.[0], where).toBe({ none: undefined, beam: 'There is no beam.', original: 'The original beam is gone.' }[lack]);
      }
    }
    expect(Object.values(counts).every((count) => count > 5), JSON.stringify(counts)).toBe(true);
  });

  it('周波数がもとと違えば、素子 1 個のほかは、いつも周波数の場面。どの見る向きでも、題（1 個のときは文）に、いまの増減が出る', () => {
    for (const state of STATES) {
      const { kind } = explain(state, 'beam').scene;
      const [ja, en] = [(state.setting.frequency! > 0 ? '+' : '−') + Math.abs(state.setting.frequency!) + '%'].flatMap((sign) => [`周波数 ${sign}`, sign]);
      expect(kind, JSON.stringify(state)).toBe(state.active === 1 ? 'single' : 'drifted');
      for (const look of ['side', 45] as const) {
        const [one, other] = [told(state, look), told(state, look, 'en')];
        if (state.active === 1) expect([one.paragraphs[0]!.includes(ja!.replace(' ', 'を ')), other.paragraphs[0]!.includes(en!)]).toEqual([true, true]);
        else expect([one.title.includes(ja!), other.title.includes(en!)], one.title).toEqual([true, true]);
      }
      // もとの周波数なら、周波数のことは、何も書かない
      const original = { ...state, setting: atOriginal(state.setting) };
      if (state.setting.frequency === 20) expect([all(original), all(original, 'beam', 'en')].join(), JSON.stringify(original)).not.toMatch(/周波数|[Ff]requency|drifted/);
    }
  });
});

describe('書いてある数（UI-19、GEN-02）', () => {
  it('道のりの分・ずらした分・幅・作れるずれの上限が、別に求めた値と合う', () => {
    for (const state of STATES) {
      const { scene } = explain(state, 'beam');
      if (scene.kind !== 'drifted') continue;
      const where = JSON.stringify(state);
      const { spacing, steer } = state.setting;
      const ratio = 1 + state.setting.frequency! / 100;
      const shift = steer.by === 'angle' ? 360 * spacing * sineOf(steer.angle) : phaseOf(spacing, steer);
      expect(scene.phase, where).toBeCloseTo(shift, 6);
      expect([scene.most.before, scene.most.now]).toEqual([expect.closeTo(360 * spacing, 9), expect.closeTo(360 * spacing * ratio, 9)]);
      const [from, to] = beamsOf(state);
      const last = from.at(-1);
      if (last === undefined) expect(scene.path, where).toBeNull();
      else expect(scene.path, where).toEqual({ before: expect.closeTo(-360 * spacing * last, 6), now: expect.closeTo(-360 * spacing * ratio * last, 6) });
      // ずらした分を打ち消せるかどうかと、ビームの有る無しが合う
      expect([from.length > 0, to.length > 0], where).toEqual([Math.abs(shift) <= scene.most.before + 1e-6, Math.abs(shift) <= scene.most.now + 1e-6]);
      expect(scene.width, where).toEqual({ before: readingOf({ setting: atOriginal(state.setting), active: state.active }).width, now: readingOf(state).width });
      // 別の向きは、どれも、もとのビームの先ではなく、同じ強さ
      for (const other of scene.others) {
        expect(to.every((sine) => Math.abs(sine - sineOf(other)) > 1e-6), where).toBe(true);
        expect(naiveStrength({ ...state.setting, active: state.active }, sineOf(other))).toBeCloseTo((state.active / state.setting.elements) ** 2, 6);
      }
      expect(scene.others.length + to.length, where).toBe(readingOf(state).aligned.length);
      expect(all(state).includes('別の向きのビームになっています'), where).toBe(scene.others.length > 0);
    }
  });

  it('幅の文は、前と後の幅が決まり、書く数が違うときだけ出る', () => {
    const says = (state: State): boolean => all(state).includes('ビームの幅は');
    // 2 素子・間隔 0.25 の正面は、もとの幅が 180° で、下げると決まらなくなる
    expect([says(at(2, 0.25, angle(0), -20)), says(at(2, 0.25, angle(0), 20)), readingOf(at(2, 0.25, angle(0), 0)).width]).toEqual([false, true, 180]);
    const narrow = at(12, 1.5, angle(0), 1); // 2.8° のまま
    expect([says(narrow), says(at(12, 1.5, angle(0), 20))]).toEqual([false, true]);
    for (const state of STATES) expect(all(state).match(/幅は、(\S+) から \1 に/), JSON.stringify(state)).toBeNull();
  });

  it('同じ数を並べて「動いた」「変わった」「足りない」とは書かない。動いた角度が 0.1° より小さいときだけ「ほとんど動きません」', () => {
    let small = 0;
    for (let degrees = -60; degrees <= 60; degrees += 1) {
      for (const frequency of [...FREQUENCIES, 2]) {
        const state = at(8, 0.5, angle(degrees), frequency);
        const text = all(state);
        const [[from], [to]] = beamsOf(state);
        if (degrees === 0 || to === undefined) continue;
        const isTiny = Math.abs(degreesOf(to) - degreesOf(from!)) < 0.1;
        expect(text.includes('ほとんど動きません'), JSON.stringify(state)).toBe(isTiny);
        expect(text.match(/([+−][\d.]+)°? から \1(?:\.0)?°/), text).toBeNull();
        small += Number(isTiny);
      }
    }
    expect(small).toBeGreaterThan(20);
    for (const state of STATES) {
      const [, reach, size] = /作れるずれは、(\S+?)°? までになりました。ずらした分の (\S+?)° に足りない/.exec(all(state)) ?? [];
      if (reach !== undefined) expect(Number(reach), all(state)).toBeLessThan(Number(size));
    }
  });

  it('2 段落めは、いまの周波数の矢印のこと（PHY-09）', () => {
    for (const state of STATES) for (const look of ['beam', 45] as const) {
      const { toward } = explain(state, look);
      const sum = arrowsAt(emissionsOf(state).now, toward!.angle);
      expect(toward!.share, JSON.stringify(state)).toBeCloseTo((Math.sqrt(sum.strength) * state.setting.elements) / state.active, 9);
      expect(toward!.angle).toBe(look === 45 ? 45 : toward!.angle);
    }
  });
});

describe('どの状態でも（UI-19）', () => {
  it('2 つの言語で、題と 2 つの段落が、文として終わる。壊れた値や、余分な空白が無い', () => {
    for (const state of STATES) for (const [language, end] of [['ja', /。$/], ['en', /\.$/]] as const) {
      const where = JSON.stringify(state);
      const { title, paragraphs } = told(state, 'zero', language);
      expect(paragraphs, where).toHaveLength(2);
      for (const each of paragraphs) expect(each, where).toMatch(end);
      for (const each of [title, ...paragraphs]) {
        expect(each, where).not.toMatch(/NaN|undefined(?!\.)|null|Infinity|\[object|-\d|  |^\s|\s$|[、。（]\s|\s[、。）]/);
        if (language === 'ja') expect(each, where).not.toMatch(/undefined|[^ -~ぁ-んァ-ヶ一-龠ー、。（）「」±−°]/u);
        else {
          expect(each, where).toMatch(/^[A-Z\d][^ぁ-んァ-ヶ一-龠、。（）]*$/);
          expect(each, where).not.toMatch(/[a-z)°%]\.[A-Z]/);
        }
      }
    }
  });
});
