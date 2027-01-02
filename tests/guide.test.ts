import { describe, expect, it } from 'vitest';
import { arrowsAt, emissionsOf, fieldAt, readingOf, type Setting, shiftsOf, type State, type Steer } from '../src/engine';
import type { Look } from '../src/explain';
import { type ExperimentId, EXPERIMENTS } from '../src/samples';
import { openingOf } from '../src/share/experiments';
import { decodeShare, encodeShare } from '../src/share/url';
import { FIGURES, FIRST_VIEW, SHOWS, TABS, type View } from '../src/share/view';
import { type Language, TEXTS, tellGuide } from '../src/text';
import { guideOf } from '../src/ui/model/guide';
import { createPlayer, FAR, type Player, UNITS } from '../src/ui/model/player';
import { FRONT_RUNNING, guideOn, GUIDES, LACKS, OPENINGS, spaced } from './guides';
import { naiveSpotStrength } from './naive';

// 実験の初めの見え方と、見どころ（UI-14・15、TST-04〜06・08、設計書 5.3・5.4・6.8・7.8・9.8）

const LANGUAGES: readonly Language[] = ['ja', 'en'];
const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const phase = (value: number): Steer => ({ by: 'phase', phase: value });
const viewOf = (id: ExperimentId): View => OPENINGS.find(([each]) => each === id)![1];
/** 画面で実験を選んだのと同じ */
function chosen(id: ExperimentId): Player {
  const player = createPlayer('front-1');
  player.open(id, openingOf(id));
  return player;
}
type Seen = Pick<Player, 'experiment' | 'state' | 'unit' | 'isRunning'>;
/** 見どころの文。どの窓でも出る文だけ。出ないなら `null` */
function told(player: Seen, view: View = viewOf(player.experiment), language: Language = 'ja', isMoreOpen = true): string | null {
  const guide = guideOf(player, view, isMoreOpen);
  return guide === null ? null : spaced(tellGuide(guide, TEXTS[language]).body);
}
/** 狭い窓で見える、見どころの文の全部 */
function toldNarrow(player: Seen, view: View, language: Language, isMoreOpen: boolean): string {
  const { body, inNarrow } = tellGuide(guideOf(player, view, isMoreOpen)!, TEXTS[language]);
  return spaced(body + inNarrow);
}
const readingNow = (state: State) => readingOf(emissionsOf(state).now);
const strengthAt = (state: State, toward: number): number => arrowsAt(emissionsOf(state).now, toward).strength;

describe('実験を選んだときに開くもの（UI-15、7.2〜7.5）', () => {
  it.each(OPENINGS)('%s は、要件の表のとおりの見え方と 1 区間で、実験の初めの状態', (id, view, unit) => {
    const { state } = EXPERIMENTS.find((each) => each.id === id)!;
    expect(openingOf(id)).toEqual({ experiment: id, state, view, unit });
    const player = chosen(id);
    expect([player.experiment, player.state, player.unit, player.isRunning, player.isAtStart]).toEqual([id, state, unit, false, true]);
  });
  it('8 つの実験の全部を、画面に出す順に確かめている', () => {
    expect(OPENINGS.map(([id]) => id)).toEqual(EXPERIMENTS.map(({ id }) => id));
  });

  it('「正面」は、何も書いていない URL と同じ見え方（SHR-03）', () => {
    expect(openingOf('front-1').view).toEqual(FIRST_VIEW);
  });

  it.each(OPENINGS)('%s を選んでコピーした URL を開くと、同じものになる（SHR-01）', (id) => {
    expect(decodeShare(encodeShare(openingOf(id)))).toEqual({ ok: true, shared: openingOf(id) });
  });

  // v1.0.0 で作られた URL。見え方を書いていなければ、7.2 でなく、v1.0.0 の初めの値で開く（SHR-03）
  it.each([
    ['v=1&e=steer-30-1&n=8&d=0.5&a=30&on=8&t=0', 'sixteenth'],
    ['v=1&e=wide-1&n=4&d=1.2&a=0&on=4&t=0', 'sixteenth'],
    ['v=1&e=cancel-1&n=2&d=0.5&p=180&on=2&t=0', 'sixteenth'],
    ['v=1&e=switch-1&n=8&d=0.5&a=30&on=8&t=0&fa=0&k=0', 'period'],
  ])('短い URL %s の見え方は、変わらない', (text, unit) => {
    const result = decodeShare(text);
    expect(result.ok && [result.shared.view, result.shared.unit]).toEqual([{ figure: 'wave', show: 'wave', look: 'beam', tab: 'values' }, unit]);
  });
});

describe('見どころを出すとき（UI-14、AD-27）', () => {
  it.each(LANGUAGES.flatMap((language) => OPENINGS.map(([id]) => [language, id] as const)))('%s: %s を選ぶと、設計書の文が、足す文なしで出る', (language, id) => {
    expect(told(chosen(id), viewOf(id), language)).toBe(GUIDES[id][language]);
  });

  it.each(['front-1', 'steer-30-1', 'wide-1', 'cancel-1', 'squint-1', 'taper-1', 'focus-1'] as const)('%s は、動かし続けても、1 目盛りごとに見て、一度も消えない', (id) => {
    const player = chosen(id);
    const still = told(player);
    player.run();
    const seen = new Set<string | null>();
    const ticks = new Set<number>();
    for (let count = 0; count < 150; count += 1) {
      player.advance(1000 / 64);
      seen.add(told(player));
      ticks.add(player.state.tick);
    }
    expect([[...seen], ticks.size]).toEqual([[id === 'front-1' ? FRONT_RUNNING.ja : still], 64]);
    player.pause();
    expect(told(player)).toBe(still);
  });
  it('動いている間の「正面」の文（P38）。英語も', () => {
    const player = chosen('front-1');
    player.run();
    expect(LANGUAGES.map((language) => told(player, FIRST_VIEW, language))).toEqual([FRONT_RUNNING.ja, FRONT_RUNNING.en]);
  });

  it('「向きを切り替えた瞬間」は、経過 0 でだけ出る。Reset と Step Back で戻れば出る', () => {
    const player = chosen('switch-1');
    const { ja } = GUIDES['switch-1'];
    player.run();
    expect(told(player)).toBe(ja); // まだ 1 目盛りも進んでいない
    player.advance(1000 / 64);
    expect([player.state.switching?.elapsed, told(player)]).toEqual([1, null]);
    player.reset();
    expect(told(player)).toBe(ja);
    player.step();
    expect(told(player)).toBeNull();
    player.stepBack();
    expect(told(player)).toBe(ja);
    player.run();
    for (let count = 0; count < 1000 && player.state.switching !== null; count += 1) {
      player.advance(100);
      expect(told(player)).toBeNull();
    }
    expect([player.state.switching, told(player)]).toEqual([null, null]); // 終わって、30° に曲げた波になっても、出ない
    player.pause();
    player.slide('angle', 0);
    player.switchTo(30); // 自分で、同じ切り替えを始める
    expect([player.state.switching, told(player)]).toEqual([{ from: angle(0), elapsed: 0 }, ja]);
  });

  /** 集める。位相差で決めていれば、先に、目標の角度で決める */
  function gathered(player: Player, distance: number): void {
    if (player.whyNotFocus().length > 0) player.steerByAngle();
    player.slide('focus', distance);
    expect(player.state.setting.focus).toBe(distance);
  }
  /** 実験ごとに、1 つずつ変える操作と、元に戻す操作 */
  const moves = ([id]: (typeof OPENINGS)[number]): readonly (readonly [string, (player: Player) => void, (player: Player) => void])[] => {
    const { setting } = EXPERIMENTS.find((each) => each.id === id)!.state;
    const { elements, spacing, steer } = setting;
    const back = (p: Player) => (steer.by === 'angle' ? p.slide('angle', steer.angle) : p.slide('phase', steer.phase));
    return [
      ['素子の数', (p) => p.slide('elements', elements === 12 ? 11 : elements + 1), (p) => p.slide('elements', elements)],
      ['間隔', (p) => p.slide('spacing', spacing + 0.01), (p) => p.slide('spacing', spacing)],
      ['出す素子', (p) => p.slide('active', elements - 1), (p) => p.slide('active', elements)],
      ['1 個から', (p) => p.startAtOne(), (p) => p.startAll()],
      ['目標の角度', (p) => p.slide('angle', 7), back],
      ['位相差', (p) => p.slide('phase', 45), back],
      ['周波数', (p) => p.slide('frequency', 1), (p) => p.slide('frequency', 0)],
      ['周波数（戻すのはボタン）', (p) => p.slide('frequency', -20), (p) => p.restoreFrequency()],
      ['端の強さ', (p) => p.slide('edge', 99), (p) => p.slide('edge', 100)],
      ['端の強さ（戻すのはボタン）', (p) => p.slide('edge', 20), (p) => p.restoreEdge()],
      // 「正面を消す」は、位相差で決めているので、集める前に「目標の角度で決める」を押す。「遠く」と、位相差も戻したときに出る（5A-08）
      ['集める距離', (p) => gathered(p, 8), (p) => (p.slide('focus', FAR), back(p))],
      ['集める距離（戻すのはボタン）', (p) => gathered(p, 20), (p) => (p.restoreFar(), back(p))],
      ['切り替え', (p) => p.switchTo(-20), (p) => p.stepBack()],
    ];
  };
  it.each(OPENINGS.filter(([id]) => id !== 'switch-1').flatMap((opening) => moves(opening).map(([name, change, back]) => [opening[0], name, change, back] as const)))('%s: %s を変えると消え、戻すと、また出る', (id, _, change, back) => {
    const player = chosen(id);
    const first = told(player);
    change(player);
    expect(told(player)).toBeNull();
    back(player);
    player.pause();
    expect([typeof first, told({ ...player, experiment: player.experiment, state: player.state, unit: openingOf(id).unit, isRunning: false })]).toEqual(['string', first]);
  });
  it.each(moves(OPENINGS[4]!).slice(0, -1))('switch-1: %s を変えると切り替えが終わり、同じ値に戻しても出ない。Step Back と Reset と選び直しでは出る（P55）', (_, change, back) => {
    const player = chosen('switch-1');
    change(player);
    expect(told(player)).toBeNull();
    back(player);
    expect(told(player)).toBeNull();
    player.stepBack();
    player.stepBack();
    expect(told({ experiment: 'switch-1', state: player.state, unit: 'period', isRunning: false })).toBe(GUIDES['switch-1'].ja);
    change(player);
    player.reset();
    expect(told(player)).toBe(GUIDES['switch-1'].ja);
    change(player);
    player.open('switch-1', openingOf('switch-1'));
    expect(told(player)).toBe(GUIDES['switch-1'].ja);
  });

  it('向きは、同じ波になるなら、どちらのつまみで戻しても同じとみなす（P34）', () => {
    const front = chosen('front-1');
    front.slide('phase', 45);
    front.slide('phase', 0);
    expect([front.state.setting.steer, told(front)]).toEqual([phase(0), GUIDES['front-1'].ja]);
    const steer = chosen('steer-30-1');
    steer.slide('phase', 45);
    steer.slide('phase', 90);
    expect([steer.state.setting.steer, told(steer)]).toEqual([phase(90), GUIDES['steer-30-1'].ja]);
    const cancel = chosen('cancel-1');
    for (const [value, isShown] of [[-180, true], [179, false], [-179, false], [180, true]] as const) {
      cancel.slide('phase', value);
      expect([value, told(cancel) !== null]).toEqual([value, isShown]);
    }
  });

  it.each([
    ['fa=0', true],
    ['fp=0', true],
    ['fa=-30', false],
    ['fp=-90', false],
    ['fp=1', false],
  ])('共有 URL の、切り替える前の向きが %s なら、出るか: %s（1bA-04）', (from, isShown) => {
    const result = decodeShare(`v=1&e=switch-1&n=8&d=0.5&a=30&on=8&t=0&${from}&k=0`);
    if (!result.ok) throw new Error(result.problem);
    expect(told({ ...result.shared, isRunning: false }) !== null).toBe(isShown);
  });

  it('出している素子の数が同じでも、全部の数が違えば出ない', () => {
    const player = chosen('front-1');
    player.slide('elements', 9);
    player.slide('active', 8);
    expect([player.state.active, told(player)]).toEqual([openingOf('front-1').state.active, null]);
  });

  // 設定は、どちらも同じ。見え方だけが違う（P65）
  it('「正面」と「サイドローブを弱める」は、選んだ実験の見どころだけが出る', () => {
    expect(openingOf('taper-1').state).toEqual(openingOf('front-1').state);
    for (const [id, other] of [['front-1', 'taper-1'], ['taper-1', 'front-1']] as const) expect([told(chosen(id)), told(chosen(id), viewOf(other))]).toEqual([GUIDES[id].ja, null]);
  });

  it('ほかの実験の定義と同じ設定にしても、出ない', () => {
    const player = chosen('front-1');
    player.slide('angle', 30); // 「30° に曲げる」と同じ
    expect([player.state, told(player), told(player, viewOf('steer-30-1'))]).toEqual([openingOf('steer-30-1').state, null, null]);
  });

  it.each(OPENINGS)('%s: 見る向きの決め方が違えば出ない。見せ方・値の欄・1 区間によらず出て、大きい図が「矢印の足し算」の間だけ出ない（P39）', (id, view) => {
    const player = chosen(id);
    const looks: readonly Look[] = ['beam', 'zero', 'side', 0, 21, 30, 45];
    expect(looks.filter((look) => told(player, { ...view, look }) !== null)).toEqual([view.look]);
    for (const figure of FIGURES) for (const show of SHOWS) for (const tab of TABS) for (const unit of UNITS) {
      const seen = told({ experiment: id, state: player.state, unit, isRunning: false }, { ...view, figure, show, tab });
      if (figure === 'arrows') expect(seen).toBeNull();
      else expect(seen).toContain(guideOn(id, { tab }).ja);
    }
  });
});

describe('足りないものを足す文（UI-14、P29・P37・P52、7.4・7.5）', () => {
  /** 設計書 5.4・6.8・7.8・9.8 の表を、条件ごとに書いたもの */
  function lacking(id: ExperimentId, unit: Player['unit'], { figure, show, tab }: View, isMoreOpen: boolean): readonly (keyof typeof LACKS)[] {
    const sees = figure === 'wave' || id === 'wide-1' || id === 'squint-1' || id === 'taper-1' || id === 'focus-1';
    const needsWaves = id === 'front-1' || id === 'steer-30-1';
    return [
      ...(id === 'steer-30-1' && unit !== 'element' ? (['element'] as const) : []),
      ...(id === 'switch-1' && unit !== 'period' ? (['period'] as const) : []),
      ...(needsWaves && show === 'mean' ? [sees ? ('waves' as const) : ('both' as const)] : sees ? [] : (['figure'] as const)),
      ...(id === 'squint-1' && tab !== 'freq' ? (['tab'] as const) : []),
      ...(id === 'taper-1' && tab !== 'edge' ? (['strength'] as const) : []),
      ...(id === 'focus-1' && tab !== 'focus' ? (['gather'] as const) : []),
      ...(id === 'wide-1' && !isMoreOpen ? (['folded'] as const) : []),
      ...(id === 'squint-1' || id === 'taper-1' || id === 'focus-1' ? (['below'] as const) : []),
    ];
  }
  it.each(LANGUAGES)('%s: すべての組み合わせで、足りないものだけが、決まった順に出る', (language) => {
    const { gap } = TEXTS[language];
    const kinds = new Set<string>();
    for (const [id, view] of OPENINGS) for (const figure of ['wave', 'pattern'] as const) for (const show of SHOWS) for (const tab of TABS) for (const unit of UNITS) for (const isMoreOpen of [false, true]) {
      const seen = { ...view, figure, show, tab };
      const lacks = lacking(id, unit, seen, isMoreOpen);
      kinds.add(lacks.join());
      const now = { experiment: id, state: openingOf(id).state, unit, isRunning: false };
      const wanted = (each: typeof lacks): string => [guideOn(id, seen)[language], ...each.map((lack) => LACKS[lack][language])].join(gap);
      expect(toldNarrow(now, seen, language, isMoreOpen)).toBe(wanted(lacks));
      expect(told(now, seen, language, isMoreOpen)).toBe(wanted(lacks.filter((lack) => lack !== 'folded' && lack !== 'below'))); // 広い窓
    }
    expect([...kinds].sort()).toEqual(['', 'below', 'both', 'element', 'element,both', 'element,figure', 'element,waves', 'figure', 'folded', 'gather,below', 'period', 'period,figure', 'strength,below', 'tab,below', 'waves']);
  });

  it.each([['wide-1', 'folded'], ['squint-1', 'below'], ['taper-1', 'below'], ['focus-1', 'below']] as const)('%s: つまみの場所の文だけを、分けて返す。狭い窓でだけ出すため（AD-28）', (id, lack) => {
    const { body, inNarrow } = tellGuide(guideOf(chosen(id), viewOf(id), false)!, TEXTS.en);
    expect([spaced(body), spaced(inNarrow)]).toEqual([GUIDES[id].en, ` ${LACKS[lack].en}`]);
  });

  it('画面の名前の中では、行を折らせない', () => {
    for (const language of LANGUAGES) {
      for (const [id] of OPENINGS) {
        const { body } = tellGuide(guideOf(chosen(id), { ...viewOf(id), figure: 'pattern', show: 'mean', tab: 'values' }, true)!, TEXTS[language]);
        const names = body.match(/「[^」]*」|“[^”]*”/g)!;
        expect(names.filter((name) => name.includes(' '))).toEqual([]);
        // 名前の中に空白がある実験では、それも出ている
        const isPlain = id === 'cancel-1' || id === 'wide-1' || id === 'squint-1' || ((id === 'taper-1' || id === 'focus-1') && language === 'ja');
        expect([id, names.map(spaced).some((name) => name.includes(' ')) || isPlain]).toEqual([id, true]);
      }
    }
  });
});

describe('見どころのとおりになる（UI-14、TST-04）', () => {
  /** 中心から半径 r の所で、平均の強さがいちばん大きい向き（度）。0.5° ごとに見る */
  function strongest(state: State, radius: number): number {
    let [best, most] = [NaN, -1];
    for (let each = -80; each <= 80; each += 0.5) {
      const radian = (each * Math.PI) / 180;
      const { mean } = fieldAt(state, radius * Math.sin(radian), radius * Math.cos(radian));
      if (mean > most) [best, most] = [each, mean];
    }
    return best;
  }
  /** 文の中の数。「1 個から」「1/16」など、画面の名前の中のものは除く */
  const numbersIn = (id: ExperimentId): string[] => GUIDES[id].ja.replace(/「[^」]*」/g, '').match(/\d+(?:\.\d+)?/g) ?? [];

  it('正面: 動かすと山が正面へ進み、目標の角度を変えると、素子はそのままで、ビームの向きが付いていく', () => {
    const player = chosen('front-1');
    // 正面の線の上の、山の場所。1 目盛りで 1/64 波長ずつ遠くなる
    const crest = (): number => {
      let [best, most] = [NaN, -Infinity];
      for (let depth = 10; depth < 11; depth += 1 / 256) {
        const { value } = fieldAt(player.state, 0, depth);
        if (value > most) [best, most] = [depth, value];
      }
      return best;
    };
    player.run();
    player.advance(1000 / 64); // 初めの 1 目盛り
    const from = crest();
    for (let count = 0; count < 16; count += 1) player.advance(1000 / 64);
    expect((crest() - from + 1) % 1).toBeCloseTo(0.25, 1);
    for (const value of [10, -25, 60]) {
      player.slide('angle', value);
      expect(readingNow(player.state).main[0]).toBeCloseTo(value, 9);
      expect([player.state.setting.elements, player.state.setting.spacing]).toEqual([8, 0.5]);
    }
    expect(numbersIn('front-1')).toEqual([]);
  });

  it('30° に曲げる: 1 個では丸く広がり、7 回で 8 個になる。2 個からは、足すたびに細くなる', () => {
    const player = chosen('steer-30-1');
    player.startAtOne();
    // 1 個だけなら、その素子から同じ距離の所は、どの向きも同じ
    const [x] = [-((8 - 1) * 0.5) / 2];
    const around = [-60, -20, 0, 45, 80].map((each) => fieldAt(player.state, x + 6 * Math.sin((each * Math.PI) / 180), 6 * Math.cos((each * Math.PI) / 180)).value);
    expect(Math.max(...around) - Math.min(...around)).toBeLessThan(1e-9);
    expect(readingNow(player.state).width).toBeNull();
    const [presses, toward] = numbersIn('steer-30-1').map(Number);
    const widths: number[] = [];
    for (let count = 0; count < presses!; count += 1) {
      player.step();
      widths.push(readingNow(player.state).width!);
    }
    expect([player.state.active, readingNow(player.state).main]).toEqual([8, [toward]]);
    expect(widths.every((width, i) => i === 0 || width < widths[i - 1]!)).toBe(true);
    player.step(); // 9 回めは、足すものが無い
    expect(player.state.active).toBe(8);
    expect(told(player)).toBe(GUIDES['steer-30-1'].ja); // 8 個に戻ったので、また出る
  });
  it('30° に曲げる: 1 個のとき、平均の強さは時刻で変わらないが、波は変わる（P37 の理由）', () => {
    const { state } = openingOf('steer-30-1');
    const at = (tick: number) => fieldAt({ ...state, active: 1, tick }, -1.75, 5);
    expect(new Set([0, 16, 32, 48].map((tick) => at(tick).mean.toFixed(12))).size).toBe(1);
    expect([at(0).value > 0.4, at(32).value < -0.4]).toEqual([true, true]);
  });

  it('間隔が広すぎる: ±56.4° にも正面と同じ強さ。間隔 0.50 で、正面の 1 本だけになり、端にも出ない', () => {
    const player = chosen('wide-1');
    const [side, narrow] = numbersIn('wide-1');
    const { aligned } = readingNow(player.state);
    expect(aligned.map((each) => each.toFixed(1))).toEqual([`-${side}`, '0.0', side]);
    for (const each of aligned) expect(strengthAt(player.state, each)).toBeCloseTo(strengthAt(player.state, 0), 9);
    player.slide('spacing', Number(narrow));
    const { aligned: left, grating, spill } = readingNow(player.state);
    expect([left, grating, spill]).toEqual([[0], 'none', null]);
  });

  it('正面を消す: 正面では消え、位相差を 0° に戻すと、正面がいちばん強い', () => {
    const player = chosen('cancel-1');
    expect([player.state.active, numbersIn('cancel-1')]).toEqual([2, ['2', '0']]);
    expect(strengthAt(player.state, 0)).toBeLessThan(1e-20);
    player.slide('phase', 0);
    expect(strengthAt(player.state, 0)).toBeCloseTo(1, 12);
    for (let each = -90; each <= 90; each += 1) if (each !== 0) expect(strengthAt(player.state, each)).toBeLessThan(strengthAt(player.state, 0));
  });

  it('向きを切り替えた瞬間: 8 回押すと、5 波長の所は 30° の側、16 波長の所は正面のまま', () => {
    const player = chosen('switch-1');
    const [presses, toward] = numbersIn('switch-1').map(Number);
    for (let count = 0; count < presses!; count += 1) player.step();
    expect(player.state.switching?.elapsed).toBe(8 * 64);
    expect([Math.abs(strongest(player.state, 5) - toward!) < 3, strongest(player.state, 16)]).toEqual([true, 0]);
  });

  it('周波数を変える: +20% まで上げると、位相差はそのままで、ビームが 45° から 36.1° へ寄る。波長は短く、同じ向きの道のりの分は大きくなる（TST-05）', () => {
    const player = chosen('squint-1');
    const [raised, from, to] = numbersIn('squint-1').map(Number);
    const pathAt = (state: State, toward: number): number => arrowsAt(emissionsOf(state).now, toward).arrows[1]!.path;
    const before = player.state;
    expect([raised, readingNow(before).main]).toEqual([20, [from]]);
    player.slide('frequency', raised!);
    const { main, phase: step } = readingNow(player.state);
    expect([main.length, main[0]!.toFixed(1), step]).toEqual([1, String(to), readingNow(before).phase]);
    expect(main[0]).toBeCloseTo((Math.asin(Math.sin(Math.PI / 4) / 1.2) * 180) / Math.PI, 9); // 波長が 1/1.2 倍
    expect(Math.abs(pathAt(player.state, from!)) / Math.abs(pathAt(before, from!))).toBeCloseTo(1.2, 9);
    expect([told(player), strengthAt(player.state, from!) < 0.5]).toEqual([null, true]);
    player.restoreFrequency();
    expect([player.state, told(player)]).toEqual([before, GUIDES['squint-1'].ja]);
  });

  it('サイドローブを弱める: 40% まで下げると、いちばん大きいサイドローブが弱まり、ビームは太く、弱くなる。向きは変わらない（TST-06、7.4）', () => {
    const player = chosen('taper-1');
    const [edge, ...numbers] = numbersIn('taper-1');
    expect([edge, numbers]).toEqual(['40', ['12.8', '25.1', '12.8', '15.3', '3.6']]);
    const before = player.state;
    /** −90〜90° を 0.01° ごとに見て、いちばん強い山のほかの、いちばん強い山。2 つめの値は、半分の強さより強い範囲の広さ */
    const seen = (state: State): readonly [side: string, width: string, beam: number] => {
      const strengths = Array.from({ length: 18_001 }, (_, i) => strengthAt(state, i / 100 - 90));
      const beam = strengths[9000]!;
      const sides = strengths.filter((each, i) => i > 0 && i < 18_000 && i !== 9000 && each >= strengths[i - 1]! && each > strengths[i + 1]!);
      const dB = (value: number): string => (-10 * Math.log10(value)).toFixed(1);
      return [dB(Math.max(...sides)), (strengths.filter((each) => each > beam / 2).length / 100).toFixed(1), beam];
    };
    player.slide('edge', Number(edge));
    expect(told(player)).toBeNull();
    const [wide, narrow] = [seen(before), seen(player.state)];
    expect([wide[0], narrow[0], wide[1], narrow[1], (-10 * Math.log10(narrow[2] / wide[2])).toFixed(1)]).toEqual(numbers);
    expect([readingNow(before).main, readingNow(player.state).main, readingNow(player.state).phase]).toEqual([[0], [0], readingNow(before).phase]);
    // 見ている 21° は、もとの山のすぐそば。ここも弱まる
    expect(strengthAt(player.state, 21)).toBeLessThan(strengthAt(before, 21) / 100);
    player.restoreEdge();
    expect([player.state, told(player)]).toEqual([before, GUIDES['taper-1'].ja]);
  });

  it('近くの 1 点に集める: 8 波長にすると、8 波長先の 1 点で山がそろい、約 10 倍になる。その先では弱くなる。「遠く」に戻すと、また出る（TST-08、7.5）', () => {
    const player = chosen('focus-1');
    const [distance, there, , from, to, times] = numbersIn('focus-1');
    expect([distance, there, from, to, times]).toEqual(['8', '8', '10.0', '0.0', '10']);
    const before = player.state;
    /** 正面の線の上の、r 波長先での、そろい方（弱まり方を戻した、平均の強さ） */
    const straight = (state: State, r: number): number => naiveSpotStrength({ elements: 12, active: 12, spacing: 0.6, steer: { by: 'angle', angle: 0 }, ...(state.setting.focus === undefined ? {} : { focus: state.setting.focus }) }, 0, r);
    const dB = (strength: number): string => Math.abs(10 * Math.log10(strength)).toFixed(1);
    player.hold('focus');
    for (const value of [20, 14, 9, Number(distance)]) player.slide('focus', value);
    player.release('focus');
    expect([player.state.setting, told(player), player.session.position]).toEqual([{ ...before.setting, focus: 8 }, null, 1]);
    expect([dB(straight(before, 8)), dB(straight(player.state, 8)), (straight(player.state, 8) / straight(before, 8)).toFixed(0)]).toEqual([from, to, times]);
    // その点に届く波の山が、どの素子からも、同じ時に着く。集める前は、ばらばら
    const peakAt = (state: State, n: number): number => {
      const reach = Math.hypot((n - 5.5) * 0.6, 8);
      return (((reach * 360 + shiftsOf(state.setting)[n]!) % 360) + 360) % 360;
    };
    const spread = (state: State): number => {
      const turns = Array.from({ length: 12 }, (_, n) => peakAt(state, n));
      return Math.max(...turns.map((turn) => Math.abs(((turn - turns[0]! + 540) % 360) - 180)));
    };
    expect([spread(player.state) < 1e-9, spread(before) > 90]).toEqual([true, true]);
    // 波の図でも、その点は明るくなる。ずっと先では、集めないときより弱い
    const mean = (state: State, r: number): number => fieldAt(state, 0, r).mean;
    expect([mean(player.state, 8) > 2.5 * mean(before, 8), mean(player.state, 200) < 0.5 * mean(before, 200)]).toEqual([true, true]);
    player.restoreFar();
    expect([player.state, told(player)]).toEqual([before, GUIDES['focus-1'].ja]);
  });

  it('見どころに書く角度と回数は、状態から作る。違う設定を渡せば、違う数になる', () => {
    const setting: Setting = { elements: 5, spacing: 0.5, steer: angle(30) };
    const { t, gap } = { t: TEXTS.ja.guide, gap: TEXTS.ja.gap };
    expect(gap).toBe('');
    const guide = { ...guideOf(chosen('steer-30-1'), viewOf('steer-30-1'), true)!, active: setting.elements, angle: 12.34 };
    expect(spaced(tellGuide(guide, TEXTS.ja).body)).toBe(t.head + t.steer(4, '12.3°'));
  });
});
