import { describe, expect, it } from 'vitest';
import { arrowsAt, atFar, type Setting, type State } from '../src/engine';
import { explain, gatherOf, type Look, stepOf } from '../src/explain';
import { type Language, TEXTS, tellStory } from '../src/text';
import { reachText } from '../src/text/story';
import { type NaiveArc, naiveArc, type NaiveArray, naiveDepth, naiveFocusTurn, naiveSpotStrength, naiveTop, naiveWeight } from './naive';

// 近くの 1 点に集めているときの解説と、欄に書く値（UI-23・25、PHY-14・15、TST-08、設計書 9.6・9.7）

interface Extra {
  readonly active?: number;
  readonly edge?: number;
  readonly frequency?: number;
}
/** 目標の角度で向け、focus 波長先に集めた状態。focus が `null` なら「遠く」 */
const at = (elements: number, spacing: number, angle: number, focus: number | null, { active = elements, edge = 100, frequency = 0 }: Extra = {}): State => ({
  setting: { elements, spacing, steer: { by: 'angle', angle }, ...(frequency === 0 ? {} : { frequency }), ...(edge === 100 ? {} : { edge }), ...(focus === null ? {} : { focus }) },
  active,
  tick: 0,
  switching: null,
});
const told = (state: State, look: Look = 'beam', language: Language = 'ja') => {
  const { title, paragraphs } = tellStory(explain(state, look), TEXTS[language]);
  return { title, first: paragraphs[0]!, second: paragraphs[1] ?? '', count: paragraphs.length };
};
const all = (...args: Parameters<typeof told>): string => {
  const { title, first, second } = told(...args);
  return [title, first, second].join('\n');
};

// ここから下の数と言い方は、エンジンと、製品の書式を使わずに決める
const dB = (strength: number): string => `${(10 * Math.log10(strength)).toFixed(1).replace(/^-0\.0$/, '0.0').replace('-', '−')} dB`;
/** ちょうど整数のときだけ、小数を省く */
const sized = (size: number): string => `${Math.abs(size - Math.round(size)) < 1e-6 ? Math.round(size) : size.toFixed(1)}°`;
/** その向きを、文の中でどう書くか */
const place = (degrees: number): string => (Math.abs(degrees) < 1e-6 ? '正面（0°）' : `${degrees > 0 ? '+' : '−'}${sized(Math.abs(degrees))}`);
const arrayOf = ({ setting, active }: State): NaiveArray => ({ ...setting, active });
const angleOf = ({ steer }: Setting): number => (steer.by === 'angle' ? steer.angle : Number.NaN);
const spotOf = (state: State, degrees = angleOf(state.setting)): readonly [x: number, y: number] => {
  const turn = (degrees * Math.PI) / 180;
  return [state.setting.focus! * (Math.abs(degrees) === 90 ? Math.sign(degrees) : Math.sin(turn)), state.setting.focus! * (Math.abs(degrees) === 90 ? 0 : Math.cos(turn))];
};
const strengthAt = (state: State, degrees: number): number => naiveSpotStrength(arrayOf(state), ...spotOf(state, degrees));
/** 集めないときの、集める点の強さ */
function plainAt(state: State): number {
  const { focus: _, ...far } = arrayOf(state);
  return naiveSpotStrength(far, ...spotOf(state));
}
/** 集めているときの、ずっと遠くでの強さ。1,000 万波長先で求める */
const awayAt = (state: State): number => {
  const turn = (angleOf(state.setting) * Math.PI) / 180;
  return naiveSpotStrength(arrayOf(state), 1e7 * Math.sin(turn), 1e7 * Math.cos(turn));
};
/** 集めるために、いちばん多く先に出す分（度）。まっすぐな波より、余計に遠い道のり */
function mostOf(state: State): number {
  const { elements, spacing } = state.setting;
  const [x, y] = spotOf(state);
  return Math.max(...Array.from({ length: state.active }, (_, n) => {
    const own = (n - (elements - 1) / 2) * spacing;
    return 360 * (Math.hypot(x - own, y) - (state.setting.focus! - own * (x / state.setting.focus!)));
  }));
}
/** 隣どうしの矢印の、向きの差（度）。番号の順 */
function gapsAt(state: State, degrees: number): number[] {
  const array = arrayOf(state);
  const [x, y] = spotOf(state, degrees);
  const turns = Array.from({ length: state.active }, (_, n) => Math.hypot(x - (n - (array.elements - 1) / 2) * array.spacing, y) + naiveFocusTurn(array, n));
  return turns.slice(1).map((turn, n) => 360 * (turn - turns[n]!));
}
/** 円の上の幅（度）。決まらなければ `null`。±90° の端が、丸めの誤差の中で、ちょうど半分なら、そこまで（9.4） */
function widthOf(state: State, { ends }: NaiveArc): number | null {
  const [low, high] = ends.map((end, side) => end ?? (Math.abs(strengthAt(state, side === 0 ? -90 : 90) - naiveTop(arrayOf(state)) / 2) < 1e-9 ? [-90, 90][side]! : null));
  return low === null || high === null ? null : high! - low!;
}

/** 別の向きの強い波。ビームのほかの山のすべてと、±90° の端から、間隔のせいで出るものだけを選び、そのうちのいちばん強いもの（P104・P110、AD-49、5B-01） */
function othersOf(state: State, { peaks, valleys }: NaiveArc): { readonly angles: readonly number[]; readonly strength: number } | null {
  const beam = angleOf(state.setting);
  const top = naiveTop(arrayOf(state));
  const [low, high] = [Math.max(-90, ...valleys.filter((valley) => valley < beam)), Math.min(90, ...valleys.filter((valley) => valley > beam))];
  const sides = peaks.filter((peak) => peak < low || peak > high);
  const isFromSpacing = (degrees: number): boolean => {
    const gaps = gapsAt(state, degrees).map((gap) => ({ laps: Math.round(gap / 360), rest: Math.abs(gap - 360 * Math.round(gap / 360)) }));
    const least = Math.min(...gaps.map(({ rest }) => rest));
    return least <= 60 && !gaps.some(({ laps, rest }) => laps === 0 && rest <= least + 1e-6);
  };
  const strong = [...sides, -90, 90].filter((degrees) => strengthAt(state, degrees) > top / 10 && isFromSpacing(degrees));
  if (strong.length === 0) return null;
  const strength = Math.max(...strong.map((degrees) => strengthAt(state, degrees)));
  return { angles: strong.filter((degrees) => strengthAt(state, degrees) > strength - 1e-7).sort((a, b) => a - b), strength };
}

interface Case {
  readonly state: State;
  readonly arc: NaiveArc;
  readonly depth: ReturnType<typeof naiveDepth>;
}
/** 調べる設定。全部を出したもの、端を弱めたもの、一部だけのもの */
const CASES: readonly Case[] = [2, 3, 5, 8, 12].flatMap((elements) =>
  [0.25, 0.5, 0.6, 1.2, 1.5].flatMap((spacing) =>
    [0, 27, -60].flatMap((angle) =>
      [4, 8, 20].flatMap((focus) =>
        [{}, { edge: 40 }, { active: Math.ceil(elements / 2) }].map((extra) => {
          const state = at(elements, spacing, angle, focus, extra);
          return { state, arc: naiveArc(arrayOf(state), 0.1), depth: naiveDepth(arrayOf(state)) };
        }),
      ),
    ),
  ),
);

describe('欄と解説に書く値（UI-23、設計書 9.6・9.7）', () => {
  it('集める点の強さ、横の幅、奥行き、いちばん多い先に出す分、別の向きの強い波が、別に書いた計算と同じ', () => {
    const counts = { narrow: 0, endless: 0, beyond: 0, others: 0, usual: 0, single: 0, unsure: 0 };
    for (const { state, arc, depth } of CASES) {
      const where = JSON.stringify(state);
      const gather = gatherOf(state)!;
      const { focus } = state.setting;
      expect(gather.distance, where).toBe(focus);
      expect(gather.now, where).toBeCloseTo(10 * Math.log10(naiveTop(arrayOf(state))), 6);
      // 集めないときの、その点での強さ。集めたときの、ずっと遠くでの強さと同じ（PHY-15）
      for (const strength of [plainAt(state), awayAt(state)]) expect(10 ** (gather.before / 10), where).toBeCloseTo(strength, 4);
      expect(gather.most, where).toBeCloseTo(mostOf(state), 6);
      if (state.active === 1) {
        expect([gather.across, gather.depth, gather.others], where).toEqual([null, null, null]);
        counts.single += 1;
        continue;
      }
      const width = widthOf(state, arc);
      if (width === null) expect(gather.across, where).toBeNull();
      else expect(gather.across, where).toBeCloseTo((focus! * width * Math.PI) / 180, 4);
      counts[width === null ? 'unsure' : 'narrow'] += 1;
      expect(gather.depth!.near, where).toBeCloseTo(depth.near, 4);
      expect([gather.depth!.far === null, gather.depth!.isBeyond], where).toEqual([depth.far === null, depth.far !== null && depth.far >= 100]);
      if (depth.far !== null) expect(gather.depth!.far!, where).toBeCloseTo(Math.min(100, depth.far), 3);
      counts.endless += Number(depth.far === null);
      counts.beyond += Number(gather.depth!.isBeyond);
      const others = othersOf(state, arc);
      if (others === null) expect(gather.others, where).toBeNull();
      else {
        expect(gather.others!.angles, where).toEqual(others.angles.map((angle) => expect.closeTo(angle, 3)));
        expect(gather.others!.decibels, where).toBeCloseTo(10 * Math.log10(others.strength), 5);
      }
      counts[others === null ? 'usual' : 'others'] += 1;
    }
    expect(Object.entries(counts).filter(([, count]) => count < 8), JSON.stringify(counts)).toEqual([]);
  });

  // いちばん強い山だけを見ると、書き漏らす（5B-01・5C-01）。向きと強さは、別に書いた計算で確かめる
  it.each<[string, State, usual: readonly [degrees: number, decibels: number], spacing: readonly [degrees: number, decibels: number], said: string]>([
    ['正面。左右に 2 つ', at(12, 0.7, 0, 4), [12.9, -8.5], [83.7, -8.9], '間隔が 0.70 波長あるので、−83.7° と +83.7° にも、−8.9 dB の強い波が出ています。'],
    ['斜め。間隔のせいの波も、いくつもある', at(12, 1.5, 5, 4), [14.3, -4.8], [77.4, -5.8], '間隔が 1.50 波長あるので、+77.4° にも、−5.8 dB の強い波が出ています。'],
  ])('ふつうのサイドローブのほうが強くても、間隔のせいの波を書く: %s', (_, state, [usual, loud], [far, weaker], said) => {
    const { peaks } = naiveArc(arrayOf(state), 0.05);
    const nearest = (degrees: number): number => peaks.reduce((best, peak) => (Math.abs(peak - degrees) < Math.abs(best - degrees) ? peak : best));
    for (const [degrees, decibels] of [[usual, loud], [far, weaker]] as const) expect([nearest(degrees), 10 * Math.log10(strengthAt(state, nearest(degrees)))]).toEqual([expect.closeTo(degrees, 1), expect.closeTo(decibels, 1)]);
    // ふつうのサイドローブは、ビームから続く波で、いちばんよく合う隣どうしのずれは 0 周期
    const lapsAt = (degrees: number): number => gapsAt(state, nearest(degrees)).map((gap) => [Math.round(gap / 360), Math.abs(gap - 360 * Math.round(gap / 360))] as const).reduce((best, each) => (each[1] < best[1] - 1e-6 ? each : best))[0];
    expect([Math.abs(lapsAt(usual)), Math.abs(lapsAt(far))]).toEqual([0, 1]);
    expect(told(state).first.replaceAll('\u00a0', ' ')).toContain(said);
  });

  it('隣どうしのずれが、1 周期の整数倍に 60° 以内なら「近い」（P110）', () => {
    const closestAt = (state: State, degrees: number): number => Math.min(...gapsAt(state, degrees).map((gap) => Math.abs(gap - 360 * Math.round(gap / 360))));
    const [inside, outside] = [at(3, 0.72, 8, 19), at(3, 0.62, 16, 4)]; // −90° の端だけが強い
    expect([closestAt(inside, -90), closestAt(outside, -90)]).toEqual([expect.closeTo(59.94, 2), expect.closeTo(60.03, 2)]);
    for (const state of [inside, outside]) expect(strengthAt(state, -90)).toBeGreaterThan(0.2);
    expect([gatherOf(inside)!.others, gatherOf(outside)!.others]).toEqual([{ angles: [-90], decibels: expect.closeTo(10 * Math.log10(strengthAt(inside, -90)), 6) }, null]);
    // 30° までだと、ビームとほとんど同じ強さの波にも、何も書けなかった
    const loud = at(3, 1.39, 0, 4);
    expect(closestAt(loud, 47.18)).toBeCloseTo(38.9, 1);
    expect(told(loud).first.replaceAll('\u00a0', ' ')).toContain('−47.2° と +47.2° にも、−0.5 dB の強い波が出ています。');
  });

  it('遠くなら、無い。位相差でも、周波数を変えていても', () => {
    for (const state of [at(12, 0.6, 0, null), at(12, 0.6, 0, null, { frequency: 5 }), { ...at(12, 0.6, 0, null), setting: { elements: 12, spacing: 0.6, steer: { by: 'phase', phase: 30 } } } as State]) expect(gatherOf(state)).toBeNull();
  });

  it('奥の端の 3 つの書き方。100 波長の境目は、丸める前の値で決める（P102）', () => {
    const said = (state: State) => {
      const reach = gatherOf(state)!.depth!;
      return [reachText(reach), TEXTS.ja.focus.range(...reachText(reach)), TEXTS.en.focus.range(...reachText(reach))];
    };
    expect(said(at(12, 0.6, 0, 8))).toEqual([['4.8', '18.9', false], '4.8〜18.9 波長', '4.8 to 18.9']);
    expect(said(at(8, 0.5, 0, 8))).toEqual([['2.6', null, false], '2.6 波長〜ずっと', '2.6 to endless']);
    const edge = at(5, 1.47, 42, 8); // 99.962。丸めると 100.0 でも、100 波長では、もう半分を下回っている
    expect(naiveDepth(arrayOf(edge)).far).toBeCloseTo(99.962, 3);
    expect(said(edge)).toEqual([[expect.any(String), '100.0', false], expect.stringMatching(/〜100\.0 波長$/), expect.stringMatching(/ to 100\.0$/)]);
    const justBeyond = at(4, 1.31, 45, 4); // 100.154。100 をわずかに越えても、細かい数は書かない
    expect(naiveDepth(arrayOf(justBeyond)).far).toBeCloseTo(100.154, 3);
    const beyond = CASES.find(({ depth: { far } }) => far !== null && far >= 100)!.state;
    for (const state of [justBeyond, beyond]) expect(said(state)).toEqual([[expect.any(String), '100', true], expect.stringMatching(/〜100 波長以上$/), expect.stringMatching(/ to 100\+$/)]);
  });

  it('隣との位相差として示す 1 つの値。3 個以上を集めている間は無く、2 個なら、その 1 組の差（PHY-14、P107）', () => {
    const counts = { none: 0, pair: 0 };
    for (const { state } of CASES) {
      const { setting } = state;
      const step = stepOf(setting);
      if (setting.elements > 2) {
        expect(step).toBeNull();
        counts.none += 1;
        continue;
      }
      const array = arrayOf(state);
      const gap = 360 * (naiveFocusTurn(array, 1) - naiveFocusTurn(array, 0));
      expect(step! - gap - 360 * Math.round((step! - gap) / 360), JSON.stringify(state)).toBeCloseTo(0, 6);
      expect(step! > -180 - 1e-9 && step! <= 180).toBe(true);
      counts.pair += 1;
    }
    expect([counts.none > 100, counts.pair > 100]).toEqual([true, true]);
    expect(stepOf(atFar(at(12, 0.6, 30, 8).setting))).toBeCloseTo(108, 9);
  });
});

describe('場面を選ぶ（UI-25、設計書 9.7 の表）', () => {
  it.each<[string, State, Look, RegExp]>([
    ['1. 一部だけ', at(12, 0.6, 0, 8, { active: 5 }), 'beam', /^8 波長先に集めて、12 個のうち 5 個を出しています\n素子ごとのずらし方は、全部を出すときと同じです。集める点では、5 個の波がそろい、強さは −7\.6 dB です。集めないときは −\d+\.\d dB です。\n正面（0°）では、/],
    ['1. 一部だけなら、差が小さくても', at(8, 0.5, 0, 20, { active: 7 }), 'beam', /^20 波長先に集めて、8 個のうち 7 個を出しています\n/],
    ['1. 一部だけで、端も弱めている', at(12, 0.6, 0, 8, { active: 5, edge: 40 }), 'beam', /^8 波長先に集めて、12 個のうち 5 個を出しています\n.*集めないときは −\d+\.\d dB です。端の強さは 40% です。\n/],
    ['2. ほとんど変わらない', at(8, 0.5, 0, 8), 'beam', /^8 波長先に集めても、ほとんど変わりません\nその点の強さは 0\.0 dB で、集めないときも −0\.9 dB です。集めるために先に出す分は、いちばん多い素子でも 68° だけです。集めなくても、波は、その点でほとんどそろっています。\n正面（0°）では、道のりの分と、ずらした分が、どの素子でも打ち消し合い、矢印がまっすぐ並びます。$/],
    ['2. 端を弱めていて、集めないときの強さだけでは分からない', at(8, 0.5, 0, 8, { edge: 40 }), 'beam', /^8 波長先に集めても、ほとんど変わりません\nその点の強さは −3\.6 dB で、.*端の強さが 40% なので、どの素子も 100% のときより、ビームは 3\.6 dB 弱くなっています。\n/],
    ['3. 集まっている', at(12, 0.6, 0, 8), 'beam', /^8 波長先の 1 点で、波の山がそろっています\nそこまでの道のりは、素子によって違います。遠い素子ほど、その分だけ先に波を出しているので、山が同時に着きます。強さは 0\.0 dB です。集めないと、遠い素子の波が遅れて着き、−10\.0 dB です。その先では、波はまた広がります。ずっと遠くでは −10\.0 dB で、集めないとき（0\.0 dB）より弱くなります。集まる所は、横に 1\.0 波長、奥は 4\.8〜18\.9 波長先までです。近くに集めるほど、横に細くなります。\n正面（0°）では、道のりの分と、ずらした分が、どの素子でも打ち消し合い、矢印がまっすぐ並びます。集めないと、ここでは矢印が曲がり、足した長さは、まっすぐ並んだときの 31% です。$/],
    ['3. 端も弱めている', at(12, 0.6, 0, 8, { edge: 40 }), 'beam', /^8 波長先の 1 点で、波の山がそろっています\n.*近くに集めるほど、横に細くなります。端の強さが 40% なので、どの素子も 100% のときより、ビームは 3\.4 dB 弱くなっています。\n/],
    ['別の向きの強い波', at(4, 1.2, 0, 8), 'beam', /^8 波長先の 1 点で、波の山がそろっています\n.*間隔が 1\.20 波長あるので、−56\.5° と \+56\.5° にも、−0\.7 dB の強い波が出ています。隣どうしのずれが、ちょうど 1 周期か、その整数倍に近くなり、山がまた近くそろうからです。\n/],
    ['±90° の端の、強い波（P107）', at(2, 1, 0, 4), 'beam', /間隔が 1\.00 波長あるので、−90° と \+90° にも、0\.0 dB の強い波が出ています。/],
    ['素子 1 個', at(12, 0.6, 0, 8, { active: 1 }), 'beam', /8 波長先に集めるようにずらしていますが、1 個だけでは、集められません。\n/],
  ])('%s', (_, state, look, expected) => {
    expect(all(state, look).replaceAll('\u00a0', ' ')).toMatch(expected);
  });

  it.each<[string, State, Look, RegExp]>([
    ['1', at(12, 0.6, 0, 8, { active: 5, edge: 40 }), 'beam', /^5 of 12 elements are sending, focused 8 wavelengths away\nEach element is shifted as much as when all are sending\. At the focus, the waves of 5 elements line up, and the strength is −\d+\.\d dB\. Without focusing, it is −\d+\.\d dB\. The edge strength is 40%\.\n/],
    ['2', at(8, 0.5, 0, 8), 'beam', /^Focusing 8 wavelengths away changes very little\nThe strength there is 0\.0 dB, and it is −0\.9 dB even without focusing\. No element needs to send more than 68° earlier, because the waves nearly line up there anyway\.\n/],
    ['3', at(12, 0.6, 0, 8), 'beam', /^The crests line up at one spot 8 wavelengths away\nThe path to that spot .*The strength there is 0\.0 dB\. .*it is −10\.0 dB\. Beyond it, the waves spread again\. Very far away, it is −10\.0 dB, weaker than without focusing \(0\.0 dB\)\. The spot is 1\.0 wavelengths across, and reaches from 4\.8 wavelengths away to 18\.9\. The nearer the focus, the narrower the spot\.\nStraight ahead \(0°\), the path and the phase cancel out for every element, so the arrows line up straight\. Without focusing, the arrows here would bend, and the sum would be 31% of the length of a straight chain\.$/],
    ['別の向き', at(4, 1.2, 0, 8), 'beam', /With a spacing of 1\.20 wavelengths, strong waves of −0\.7 dB also go out toward −56\.5° and \+56\.5°\. There, neighboring waves are shifted by nearly 1 period, or a whole number of periods, so the crests nearly line up again\.\n/],
    ['素子 1 個', at(12, 0.6, 0, 8, { active: 1 }), 'beam', /The shifts are set to focus 8 wavelengths away, but one element alone cannot focus\.\n/],
  ])('英語: %s', (_, state, look, expected) => {
    expect(all(state, look, 'en').replaceAll('\u00a0', ' ')).toMatch(expected);
  });

  it('どの設定でも、場面と、書く数と、書かないことが、別に書いた計算のとおり。「弱くなります」は、本当にそうなるときだけ', () => {
    const counts = { part: 0, tiny: 0, spot: 0, sized: 0, endless: 0, beyond: 0, others: 0, single: 0 };
    for (const { state, arc, depth } of CASES) {
      const { setting: { elements, spacing, focus, edge }, active } = state;
      const [{ title, first: raw }, english] = [told(state), told(state, 'beam', 'en')];
      const first = raw.replaceAll('\u00a0', ' ');
      const where = `${JSON.stringify(state)} ${title}\n${first}`;
      if (active === 1) {
        expect(first, where).toContain(`${focus} 波長先に集めるようにずらしていますが、1 個だけでは、集められません。`);
        expect(first, where).not.toMatch(/強い波が出ています|弱くなり|集まる所/);
        counts.single += 1;
        continue;
      }
      const [now, before] = [naiveTop(arrayOf(state)), plainAt(state)];
      const kind = active < elements ? 'part' : 10 * Math.log10(now / before) < 1 ? 'tiny' : 'spot';
      counts[kind] += 1;
      expect(title.replaceAll('\u00a0', ' '), where).toBe({ part: `${focus} 波長先に集めて、${elements} 個のうち ${active} 個を出しています`, tiny: `${focus} 波長先に集めても、ほとんど変わりません`, spot: `${focus} 波長先の 1 点で、波の山がそろっています` }[kind]);
      if (kind === 'part') expect(first, where).toContain(`集める点では、${active} 個の波がそろい、強さは ${dB(now)} です。集めないときは ${dB(before)} です。`);
      if (kind === 'tiny') expect(first, where).toContain(`その点の強さは ${dB(now)} で、集めないときも ${dB(before)} です。集めるために先に出す分は、いちばん多い素子でも ${Math.round(mostOf(state))}° だけです。`);
      expect(first.includes('弱くなります'), where).toBe(kind === 'spot');
      if (kind === 'spot') {
        expect(awayAt(state), where).toBeLessThan(0.8 * now); // 「弱くなります」が、本当にそうなる
        expect(first, where).toContain(`強さは ${dB(now)} です。集めないと、遠い素子の波が遅れて着き、${dB(before)} です。`);
        expect(first, where).toContain(`ずっと遠くでは ${dB(before)} で、集めないとき（${dB(now)}）より弱くなります。`);
      }
      const width = widthOf(state, arc);
      const isSized = kind === 'spot' && width !== null;
      expect(first.includes('集まる所は'), where).toBe(isSized);
      if (isSized) {
        const across = (focus! * width * Math.PI) / 180;
        const far = depth.far === null ? `${depth.near.toFixed(1)} 波長先から、ずっと先まで` : depth.far >= 100 ? `${depth.near.toFixed(1)} 波長先から、100 波長以上先まで` : `${depth.near.toFixed(1)}〜${depth.far.toFixed(1)} 波長先まで`;
        expect(first, where).toContain(`集まる所は、横に ${across.toFixed(1)} 波長、奥は ${far}です。近くに集めるほど、横に細くなります。`);
        expect(english.first.replaceAll('\u00a0', ' '), where).toContain(`from ${depth.near.toFixed(1)} wavelengths away ${depth.far === null ? 'on without end' : depth.far >= 100 ? 'to 100 or more' : `to ${depth.far.toFixed(1)}`}.`);
        counts.sized += 1;
        counts.endless += Number(depth.far === null);
        counts.beyond += Number(depth.far !== null && depth.far >= 100);
      }
      const others = othersOf(state, arc);
      expect(first.includes('強い波が出ています'), where).toBe(others !== null);
      if (others !== null) expect(first.replaceAll(' ', ''), where).toContain(`間隔が ${spacing.toFixed(2)} 波長あるので、${others.angles.map(place).join(' と ')}にも、${dB(others.strength)} の強い波が出ています。`.replaceAll(' ', ''));
      counts.others += Number(others !== null);
      // 端を弱めているときの 1 文
      const loss = dB(naiveTop({ ...arrayOf(state), edge: 100 }) / now).replace('−', '');
      expect(first.includes('端の強さ'), where).toBe(edge !== undefined);
      if (edge !== undefined) expect(first, where).toContain(active < elements ? `端の強さは ${edge}% です。` : `どの素子も 100% のときより、ビームは ${loss} 弱くなっています。`);
      // 遠くに向けたときだけの文は、出ない
      expect(first, where).not.toMatch(/まだビームにまとまっていません|同じことです/);
    }
    expect(Object.entries(counts).filter(([, count]) => count < 5), JSON.stringify(counts)).toEqual([]);
  });

  it('「近くに集めるほど、横に細くなります」が、書くときは、いつも正しい（P101）', () => {
    let count = 0;
    const seen = new Set<string>();
    for (const { state } of CASES) {
      if (!told(state).first.includes('横に細くなります')) continue;
      const { elements, spacing } = state.setting;
      const angle = angleOf(state.setting);
      const key = [elements, spacing, angle, state.setting.edge].join(); // 距離だけが違うものは、1 度だけ
      if (seen.has(key)) continue;
      seen.add(key);
      const widths = Array.from({ length: 17 }, (_, index) => gatherOf(at(elements, spacing, angle, index + 4, state.setting.edge === undefined ? {} : { edge: state.setting.edge }))!.across);
      for (const [index, width] of widths.entries()) {
        const [next] = widths.slice(index + 1);
        if (width === null || next === undefined || next === null) continue;
        expect(width, `${JSON.stringify(state)} ${index + 4}`).toBeLessThan(next);
      }
      count += 1;
    }
    expect(count).toBeGreaterThan(40);
  });

  it('間隔 0.5・0.6 のふつうのサイドローブや、ビームのすぐ隣の山には、「間隔が…あるので」と書かない（AD-49）', () => {
    for (const spacing of [0.25, 0.4, 0.5, 0.6]) for (const focus of [4, 8, 20]) for (const elements of [3, 8, 12]) {
      const state = at(elements, spacing, 0, focus);
      expect(told(state).first, JSON.stringify(state)).not.toContain('間隔が');
    }
    // 長いアレイで 2 個だけ出すと、ビームのすぐ隣に、同じ強さの山が出ることがある。隣とのずれは 0 周期なので、間隔のせいではない
    let count = 0;
    for (const spacing of [1, 1.2, 1.5]) for (const active of [2, 3]) for (const focus of [4, 5, 8]) for (const angle of [0, 30, 60]) {
      const state = at(12, spacing, angle, focus, { active });
      const near = naiveArc(arrayOf(state), 0.05).peaks.filter((peak) => Math.abs(peak - angle) > 0.5 && gapsAt(state, peak).every((gap) => Math.abs(gap) < 30));
      if (near.length === 0) continue;
      const { others } = gatherOf(state)!;
      for (const peak of near) expect(others?.angles.some((each) => Math.abs(each - peak) < 0.1) ?? false, JSON.stringify(state)).toBe(false);
      const { second } = told(state, Math.round(near[0]!));
      expect(second, JSON.stringify(state)).toMatch(/ほぼまっすぐ並びます|矢印の差が|向きがそろわないので/);
      count += 1;
    }
    expect(count).toBeGreaterThan(3);
  });

  it('切り替えの間と、周波数を変えた場面は、集めた場面より先。端を弱めた場面は、後', () => {
    const { scene } = explain(at(12, 0.6, 0, 8, { edge: 40 }), 'beam');
    expect(scene.kind).toBe('focused');
    expect(explain(at(12, 0.6, 0, null, { edge: 40 }), 'beam').scene.kind).toBe('tapered');
    expect(explain(at(12, 0.6, 0, null, { frequency: 5 }), 'beam').scene.kind).toBe('drifted');
    expect(explain(at(12, 0.6, 0, null), 'beam').scene.kind).toBe('front');
  });
});

describe('2 段落め。見る向きの、矢印の並び方（UI-25、P107、設計書 9.7）', () => {
  it.each<[string, State, Look, string, string]>([
    ['1. 集める点', at(12, 0.6, 30, 8), 'beam', '+30° では、道のりの分と、ずらした分が、どの素子でも打ち消し合い、矢印がまっすぐ並びます。集めないと、ここでは矢印が曲がり、足した長さは、まっすぐ並んだときの 51% です。', 'the path and the phase cancel out for every element, so the arrows line up straight. Without focusing, the arrows here would bend, and the sum would be 51% of the length of a straight chain.'],
    ['2. 離れた向きでも、ほぼまっすぐ', at(3, 1.34, 22, 14), 'side', '−22.0° では、隣の矢印との差が、どれも 0° か、360° の整数倍に近いので、ほぼまっすぐ並びます。', 'every difference between neighboring arrows is close to 0° or a whole number of turns, so they line up almost straight.'],
    ['2. 2 個でも（±90°）', at(2, 1, 0, 4), 90, '+90° では、隣の矢印との差が、どれも 0° か、360° の整数倍に近いので、ほぼまっすぐ並びます。', 'every difference between neighboring arrows is close to 0° or a whole number of turns, so they line up almost straight.'],
    ['3. 消える向き', at(2, 0.5, 0, 4), 90, '+90° では、波が打ち消し合って、消えます。', 'the waves cancel out.'],
    ['4. 2 個', at(2, 1, 0, 4), 10, '+10° では、2 つの矢印の差が 62° なので、足した長さは、まっすぐ並んだときの 86% です。', 'the 2 arrows differ by 62°, so the sum is 86% of the length of a straight chain.'],
    ['5. ほか', at(12, 0.6, 0, 8), 20, '+20° では、矢印の向きがそろわないので、足した長さは、まっすぐ並んだときの 14% です。', 'the arrows do not all point the same way, so the sum is 14% of the length of a straight chain.'],
    ['5. 3 個で、左右対称の向き。隣との差は、どれも同じ（5C-02、P111）', at(3, 0.6, 30, 8), -30, '−30° では、矢印の向きがそろわないので、足した長さは、まっすぐ並んだときの 21% です。', 'the arrows do not all point the same way, so the sum is 21% of the length of a straight chain.'],
  ])('%s', (_, state, look, ja, en) => {
    expect(told(state, look).second.replaceAll('\u00a0', ' ').replace(/(差が )[\d.]+°/, (all, head: string) => (ja.includes('2 つの矢印') ? all.replace(/[\d.]+°/, (size) => `${Math.round(Number.parseFloat(size))}°`) : head))).toBe(ja);
    expect(told(state, look, 'en').second.replaceAll('\u00a0', ' ').replace(/(differ by )([\d.]+)°/, (_all, head: string, size: string) => `${head}${Math.round(Number(size))}°`)).toContain(en);
  });

  it('5 通りの、どれになるかと、割合が、別に書いた計算のとおり', () => {
    const counts = { spot: 0, close: 0, straight: 0, gone: 0, pair: 0, varies: 0 };
    for (const { state, arc } of CASES) {
      const { setting, active } = state;
      if (active === 1) continue;
      const others = arc.peaks.filter((peak) => Math.abs(peak - angleOf(setting)) > 0.5).slice(0, 1); // 別の向きの山
      const total = Array.from({ length: active }, (_, n) => naiveWeight(setting, n)).reduce((sum, weight) => sum + weight, 0);
      const shareOf = (strength: number): number => (Math.sqrt(strength) * setting.elements) / total;
      const sayOf = (share: number): string => (share < 0.01 ? '1% 未満' : `${Math.min(99, Math.round(share * 100))}% `);
      for (const look of ['beam', 90, -90, 20, -33, ...others] as const) {
        const second = told(state, look).second.replaceAll('\u00a0', ' ');
        const degrees = look === 'beam' ? angleOf(setting) : look;
        const strength = strengthAt(state, degrees);
        const share = shareOf(strength);
        const where = `${JSON.stringify(state)} ${look} ${share}\n${second}`;
        if (degrees === angleOf(setting)) {
          const before = shareOf(plainAt(state));
          const isClose = 20 * Math.log10(before) >= -1;
          expect(second.endsWith(`どの素子でも打ち消し合い、矢印がまっすぐ並びます。${isClose ? '' : `集めないと、ここでは矢印が曲がり、足した長さは、まっすぐ並んだときの ${sayOf(before)}です。`}`), where).toBe(true);
          counts[isClose ? 'close' : 'spot'] += 1;
        } else if (strength >= 0.999 * naiveTop(arrayOf(state))) {
          expect(second, where).toContain('隣の矢印との差が、どれも 0° か、360° の整数倍に近いので、ほぼまっすぐ並びます。');
          for (const gap of gapsAt(state, degrees)) expect(Math.abs(gap - 360 * Math.round(gap / 360)), where).toBeLessThan(12);
          counts.straight += 1;
        } else if (share < 1e-7) {
          expect(second, where).toContain('波が打ち消し合って、消えます。');
          counts.gone += 1;
        } else if (active === 2) {
          const [gap] = gapsAt(state, degrees) as [number];
          expect(second, where).toContain(`2 つの矢印の差が ${sized(Math.abs(gap - 360 * Math.round(gap / 360)))} なので、足した長さは、まっすぐ並んだときの ${sayOf(share)}です。`);
          counts.pair += 1;
        } else {
          expect(second, where).toContain(`矢印の向きがそろわないので、足した長さは、まっすぐ並んだときの ${sayOf(share)}です。`);
          // 本当に、そろっていない。素子 0 から見た向きが、どこかで、はっきり違う
          const turns = gapsAt(state, degrees).reduce<number[]>((sum, gap) => [...sum, sum.at(-1)! + gap], [0]);
          expect(Math.max(...turns.map((turn) => Math.abs(turn - 360 * Math.round(turn / 360)))), where).toBeGreaterThan(3);
          counts.varies += 1;
        }
        expect(second, where).not.toContain('素子ごとに違'); // 3 個の左右対称の向きなどで、うそになる（P111）
        expect(second, where).not.toContain('100% のとき'); // 端の強さの、くらべの文は足さない
      }
    }
    expect(Object.entries(counts).filter(([, count]) => count < 5), JSON.stringify(counts)).toEqual([]);
  });

  it('割合は、矢印の図の長さと同じ。集めていなければ、いままでの文のまま', () => {
    const state = at(12, 0.6, 0, 8);
    const { toward } = explain(state, 20);
    expect(toward!.share).toBeCloseTo(Math.sqrt(arrowsAt(state, 20).strength), 12);
    expect(explain({ ...state, setting: atFar(state.setting) }, 20).toward!.focused).toBeNull();
  });
});
