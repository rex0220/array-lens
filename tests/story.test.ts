import { describe, expect, it } from 'vitest';
import { arrowsAt, emissionsOf, nullsOf, readingOf, type Setting, type State, type Steer } from '../src/engine';
import { explain, type Look, type Scene, type Shape, shapeOf } from '../src/explain';
import { EXPERIMENTS } from '../src/samples';
import { type Language, TEXTS, tellStory } from '../src/text';
import { naiveStrength } from './naive';

// 解説（UI-08、GEN-01・04・05、PHY-05〜09、設計書 4.11）

const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const phase = (value: number): Steer => ({ by: 'phase', phase: value });
const at = (elements: number, spacing: number, steer: Steer, active = elements): State => ({ setting: { elements, spacing, steer }, active, tick: 0, switching: null });
/** steer へ切り替えて、elapsed だけたった */
const switched = (elements: number, spacing: number, from: Steer, steer: Steer, elapsed: number): State => ({ ...at(elements, spacing, steer), switching: { from, elapsed } });
const experiment = (id: string): State => EXPERIMENTS.find((each) => each.id === id)!.state;

const told = (state: State, look: Look = 'beam', language: Language = 'ja') => tellStory(explain(state, look), TEXTS[language]);
/** 題と 2 つの段落を、1 つにつなぐ */
const all = (state: State, look?: Look, language?: Language): string => {
  const { title, paragraphs } = told(state, look, language);
  return [title, ...paragraphs].join('\n');
};
const kindOf = (state: State): Scene['kind'] => explain(state, 'beam').scene.kind;
const sine = (degrees: number): number => Math.sin((degrees * Math.PI) / 180);

/** 要点の値を散らした、たくさんの状態 */
const STEERS: readonly Steer[] = [...[0, 1, -1, 18, 30, -30, -45, 60, -60].map(angle), ...[0, 1, -7, 90, -90, 135, 171, -179, 180, -180].map(phase)];
const SETTINGS: readonly Setting[] = [2, 3, 5, 8, 12].flatMap((elements) => [0.25, 0.4, 0.5, 0.52, 0.67, 0.9, 1, 1.2, 1.5].flatMap((spacing) => STEERS.map((steer) => ({ elements, spacing, steer }))));
const STATES: readonly State[] = SETTINGS.flatMap(({ elements, spacing, steer }) => [
  ...[1, 2, elements - 1, elements].filter((active, index, list) => active > 0 && list.indexOf(active) === index).map((active) => at(elements, spacing, steer, active)),
  switched(elements, spacing, angle(-12), steer, 0),
  switched(elements, spacing, phase(180), steer, 333),
]);
const LOOKS: readonly Look[] = ['beam', 'zero', 'side', 0, 37, -90];

describe('場面を選ぶ（UI-08、設計書 4.11 の表）', () => {
  it.each<[string, State, Scene['kind'], RegExp]>([
    ['5 つの実験: 正面', experiment('front-1'), 'front', /^山が、正面で.*\n8 個の素子が.*8 倍/],
    ['30° に曲げる', experiment('steer-30-1'), 'steered', /^隣を 90° ずつずらすと、\+30° でそろいます\n\+30° への道のりは、右の素子ほど、1 つにつき 0\.25 波長（90°）短くなります。波を 90° ずつ遅らせて.*アンテナは動いていません/],
    ['間隔が広すぎる', experiment('wide-1'), 'grating', /^同じ強さのビームが、3 つ.*\n間隔が 1\.20 波長あるので、−56\.4° と \+56\.4° でも.*0° とくらべて、ちょうど 1 波長だけ.*グレーティングローブ.*角度のまま、間隔を 0\.99 波長まで/],
    ['正面を消す', experiment('cancel-1'), 'pair', /^.*左右に 1 つずつ.*\n隣どうしが 180°.*消し合います。−90° と \+90° では.*0\.5 波長より狭く.*片方だけを残すことはできません/],
    ['向きを切り替えた瞬間', experiment('switch-1'), 'switched', /^いま、.*\n正面（0°）に向かうビームから、\+30° に向かうビームに.*波の図は、まだどこも変わっていません.*波の速さで広がります/],
    ['負の角度では、長くなるので早める', at(8, 0.5, angle(-30)), 'steered', /−30° でそろいます\n−30° への道のりは.*0\.25 波長（90°）長くなります。波を 90° ずつ早めて/],
    ['位相差で操作しているとき', at(8, 0.5, phase(-90)), 'steered', /^隣を 90° ずつずらすと、−30° で.*\n.*早めて/],
    ['切り替えの途中', switched(8, 0.5, angle(0), angle(-20), 512), 'spreading', /^8\.00 周期の間に、新しい波が 8\.00 波長まで.*\n新しい波の先より外にあるのは、切り替える前に出た波だけです。まだ、正面（0°）へ進んでいます/],
    ['前にビームが無い、切り替えの途中', switched(4, 0.25, phase(180), angle(0), 1), 'spreading', /^0\.02 周期.*\n.*出た波だけです。すでに出た波は/],
    ['素子 1 個', at(8, 0.5, angle(30), 1), 'single', /素子 1 個だけです\n.*どの向きにも同じ強さ.*8 個の全部がそろったときとくらべて −18\.1 dB/],
    ['素子を足している', at(8, 0.5, angle(30), 5), 'adding', /^5 個の波がそろって、振れ幅は 5 倍です\n\+30° では、5 個の波が.*8 個の全部がそろったときとくらべて −4\.1 dB です。ビームの幅は 24\.2° です。1 個少ないと、30\.9° に広がります/],
    ['2 個めを足した', at(8, 0.5, angle(0), 2), 'adding', /正面（0°）では、2 個の.*幅は 60\.0° です。1 個少ないと、ビームはできません/],
    ['幅が決まらない', at(8, 0.5, angle(60), 3), 'adding', /ビームの端が ±90° の外に出るので、幅は決まりません。\n/],
    ['1 個少ないと、幅が決まらない', at(8, 0.5, angle(30), 3), 'adding', /ビームの幅は 43\.\d° です。1 個少ないと、/],
    ['足している間の、左右のビーム', at(8, 0.5, phase(180), 5), 'adding', /−90° と \+90° では、5 個の波がそろい.*−4\.1 dB です。\n/],
    ['奇数では、1 個ぶんが残る', at(5, 0.7, phase(180)), 'pair', /消し合います。素子の数が奇数なので、1 個ぶんの波は残ります。−45\.6° と \+45\.6° では/],
    ['左右に 2 つずつ', at(4, 1.5, phase(-180)), 'pair', /^.*左右に 2 つずつ.*\n.*−90° と −19\.5° と \+19\.5° と \+90° では/],
    ['そろう向きが無い', at(4, 0.25, phase(-171)), 'none', /^波がそろう向きは、ありません\n隣の素子とは、波が 171° ずれています。道のりの差で打ち消せるのは、90° まで/],
    ['一部だけ出していて、そろう向きが無い', at(4, 0.26, phase(171), 3), 'none', /171° ずれています。.*93\.6° まで/],
    ['2 波長ずれる向きもある', at(4, 1.5, angle(40)), 'grating', /^同じ強さのビームが、3 つ.*\n.*\+40° とくらべて、ちょうど 1 波長か、その整数倍だけ/],
    ['位相差のまま狭くする', at(8, 1, phase(90)), 'grating', /いまの位相差のまま、間隔を 0\.74 波長まで狭く/],
    ['端に出かかっている', at(8, 0.6, angle(35)), 'spilling', /^−90° の端に、別のビームが.*\nビームは、\+35° に出ています。−90° の強さは −3\.0 dB です。間隔を広げていくと、この端の側にも、/],
    ['両方の端に出かかっている', at(8, 0.95, angle(0)), 'spilling', /^−90° と \+90° の両方の端に.*\nビームは、正面（0°）に出ています。.*どちらの端の側にも、/],
  ])('%s', (_, state, kind, expected) => {
    expect(kindOf(state)).toBe(kind);
    expect(all(state)).toMatch(expected);
  });

  it('上から順に見て、初めに当てはまった場面になる。別に求めた条件と合う', () => {
    for (const state of STATES) {
      const { setting: { elements, spacing, steer }, active, switching } = state;
      const start = steer.by === 'angle' ? spacing * sine(steer.angle) : steer.phase / 360;
      const all = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((turn) => (start + turn) / spacing);
      const inside = all.filter((each) => Math.abs(each) <= 1 + 1e-9);
      // 頂上が ±90° の外にあって、初めて 0 になる所が内側にある
      const isEdging = all.some((each) => Math.abs(each) > 1 + 1e-9 && Math.abs(each) - 1 / (elements * spacing) < 1 - 1e-9);
      const isPair = steer.by === 'phase' && Math.abs(steer.phase) === 180;
      const expected: Scene['kind'] =
        switching !== null ? (switching.elapsed === 0 ? 'switched' : 'spreading')
        : active === 1 ? 'single'
        : inside.length === 0 ? 'none'
        : active < elements ? 'adding'
        : isPair ? 'pair'
        : inside.length > 1 ? 'grating'
        : isEdging ? 'spilling'
        : Math.abs(start) < 1e-12 ? 'front' : 'steered';
      expect(kindOf(state), JSON.stringify(state)).toBe(expected);
    }
  });
});

describe('書いてある数（UI-08、GEN-02）', () => {
  it('場面 7 に書いた間隔にすると、本当に 1 本になる。0.01 広げると、ならない。どの角度と位相差でも（480 通り）', () => {
    const steers = [...Array.from({ length: 121 }, (_, index) => angle(index - 60)), ...Array.from({ length: 359 }, (_, index) => phase(index - 179))];
    expect(steers).toHaveLength(480);
    for (const steer of steers) {
      const { scene } = explain(at(4, 1.5, steer), 'beam');
      if (scene.kind !== 'grating') throw new Error(JSON.stringify([steer, scene]));
      expect(all(at(4, 1.5, steer))).toContain(`${scene.held === 'angle' ? '角度' : '位相差'}のまま、間隔を ${scene.single.toFixed(2)} 波長まで`);
      const beams = (spacing: number): number => readingOf({ setting: { elements: 4, spacing, steer }, active: 4 }).aligned.length;
      expect([beams(scene.single), beams(Math.round(scene.single * 100 + 1) / 100) > 1], JSON.stringify(steer)).toEqual([1, true]);
    }
  });

  it('曲げている場面の、道のりの差とずらした分が合う。ほかの向きは、道のりの差が 1 波長の整数倍だけ違う', () => {
    for (const setting of SETTINGS) {
      const { scene } = explain({ ...at(2, 0.5, angle(0)), setting, active: setting.elements }, 'beam');
      if (scene.kind === 'steered') {
        expect(scene.path).toBeCloseTo(Math.abs(setting.spacing * sine(scene.angle)), 9);
        expect(scene.phase).toBeCloseTo(360 * setting.spacing * sine(scene.angle), 6);
      }
      if (scene.kind !== 'grating') continue;
      const turns = scene.others.map((other) => setting.spacing * Math.abs(sine(other) - sine(scene.main)));
      for (const turn of turns) expect(turn).toBeCloseTo(Math.round(turn), 6);
      expect(scene.turns).toBe(Math.round(Math.max(...turns)));
      expect(scene.others.length + 1).toBe(readingOf({ setting, active: setting.elements }).aligned.length);
    }
  });

  it('2 段落めの割合は、別に求めた強さから出る長さと合う。1% に届かなければ「1% 未満」（PHY-09）', () => {
    let count = 0;
    for (const state of STATES) {
      const { setting, active, switching } = state;
      if (switching !== null) continue;
      for (const look of LOOKS) {
        const { toward } = explain(state, look);
        if (toward?.shape !== 'bend') continue;
        const share = (Math.sqrt(naiveStrength({ ...setting, active }, sine(toward.angle))) * setting.elements) / active;
        expect(toward.share).toBeCloseTo(share, 6);
        const written = /まっすぐ並んだときの (\S+?) (?:未満)?です/.exec(told(state, look).paragraphs[1]!)![1]!;
        expect(share < 0.01 ? written === '1%' : Math.abs(Number(written.slice(0, -1)) - share * 100) <= 0.5001 || written === '99%', `${JSON.stringify(state)} ${look} ${written} ${share}`).toBe(true);
        count += 1;
      }
    }
    expect(count).toBeGreaterThan(1000);
    expect(told(at(8, 0.5, angle(0)), 87).paragraphs[1]).toMatch(/の 1% 未満です。$/); // 消える向き（+90°）のすぐそば
  });

  it('「この端の側にも出る」は、本当。間隔を広げると、出かかっていた側に、もう 1 つのビームが出る。向きは、±90° とは限らない（1C-04）', () => {
    let [count, inside] = [0, 0];
    for (const { elements, spacing, steer } of SETTINGS) {
      const { scene } = explain(at(elements, spacing, steer), 'beam');
      if (scene.kind !== 'spilling') continue;
      let wider = spacing;
      let beams: readonly number[] = [];
      while (beams.length < 2) {
        wider = Math.round(wider * 100 + 1) / 100;
        beams = readingOf({ setting: { elements, spacing: wider, steer }, active: elements }).aligned;
      }
      const [first, last] = [beams[0]!, beams.at(-1)!];
      for (const edge of scene.edges) expect(edge < 0 ? first : last, JSON.stringify([elements, spacing, steer])).toSatisfy((beam: number) => Math.sign(beam) === Math.sign(edge) && Math.abs(beam) > 45);
      count += 1;
      if (Math.abs(first) < 90 && Math.abs(last) < 90) inside += 1;
    }
    expect([count > 20, inside > 10]).toEqual([true, true]);
    expect(readingOf({ setting: { elements: 8, spacing: 0.67, steer: angle(30) }, active: 8 }).aligned[0]).toBeCloseTo(-83, 1);
  });

  it('両端に出かかっているときは、英語でも 2 つと分かる（1E-07）', () => {
    expect(told(at(8, 0.6, angle(35)), 'beam', 'en')).toMatchObject({ title: 'Another beam is edging in at −90°', paragraphs: [expect.stringMatching(/a beam of the same strength appears on that side too\.$/), expect.anything()] });
    expect(told(at(8, 0.95, angle(0)), 'beam', 'en')).toMatchObject({ title: 'Two more beams are edging in, one at each end (−90° & +90°)', paragraphs: [expect.stringMatching(/beams of the same strength appear on both sides too\.$/), expect.anything()] });
  });

  it('切り替えの途中の、丸めた距離は、題にだけ書く。境目の説明には使わない（1E-06）', () => {
    for (const elapsed of [1, 2, 63, 100]) for (const [language, ahead] of [['ja', '新しい波の先より外'], ['en', 'Beyond the front of the new waves,']] as const) for (const from of [angle(0), phase(180)]) {
      const { title, paragraphs } = told(switched(4, 0.25, from, angle(30), elapsed), 'beam', language);
      expect(title).toContain((elapsed / 64).toFixed(2));
      expect(paragraphs[0]).toMatch(new RegExp(`^${ahead}`));
      expect(paragraphs[0]).not.toMatch(/\d\.\d\d/);
    }
  });

  it('時間の目安は、光の速さから出る値と合う（GEN-04・05）', () => {
    const wavelength = 299_792_458 / 10e9;
    expect([(1e9 / 10e9).toFixed(1), Math.round(wavelength * 100)]).toEqual(['0.1', 3]);
    for (const [language, expected] of [['ja', '10 GHz なら、1 周期は 0.1 ナノ秒、1 波長は約 3 cm'], ['en', 'At 10 GHz, for example, 1 period is 0.1 nanoseconds and 1 wavelength is about 3 cm']] as const) {
      for (const elapsed of [0, 100]) expect(all(switched(8, 0.5, angle(0), angle(30), elapsed), 'beam', language)).toContain(expected);
    }
  });
});

describe('どの場面にも足す文（PHY-05、DEF-02）', () => {
  it('折り返しの 1 文は、折り返した後の値と違うときだけ、素子 1 個・一部だけ・切り替えの間でも出る', () => {
    const wrapped = '波を 216° ずつ遅らせるのと、144° ずつ早めるのは、同じことです。';
    for (const state of [at(4, 1.2, angle(30)), at(4, 1.2, angle(30), 1), at(4, 1.2, angle(30), 3), switched(4, 1.2, angle(0), angle(30), 0), switched(4, 1.2, angle(0), angle(30), 200)]) expect(told(state).paragraphs[0]).toContain(wrapped);
    expect(all(at(4, 1.2, angle(-30)))).toContain('波を 216° ずつ早めるのと、144° ずつ遅らせるのは');
    expect(all(at(4, 1.2, angle(30)), 'beam', 'en')).toContain('Sending each wave 216° later is the same as sending it 144° earlier.');
    // 前の向きだけが折り返しているとき
    expect(all(switched(4, 1.2, angle(30), angle(0), 200))).not.toContain('同じことです');
    for (const { setting } of STATES) {
      const { elements, spacing, steer } = setting;
      const raw = steer.by === 'angle' ? 360 * spacing * sine(steer.angle) : 0;
      const isOver = Math.abs(raw) > 180 + 1e-6 || Math.abs(raw + 180) < 1e-6; // ちょうど −180° は、+180° と書く
      expect(all(at(elements, spacing, steer)).includes('同じことです'), JSON.stringify(setting)).toBe(isOver);
    }
  });

  it('ちょうど 1 周ずらすと「ずらさない」と書く。0.0° とは書かない', () => {
    const turn = at(4, 1.2, angle(56)); // 358.1°
    expect(all(turn)).toContain('358.1° ずつ遅らせるのと、1.9° ずつ早めるのは');
    const { wrapped } = explain(turn, 'beam');
    for (const [language, expected] of [['ja', 'ずらさないのは、同じことです'], ['en', 'is the same as sending it with no step.']] as const) {
      expect(tellStory({ ...explain(turn, 'beam'), wrapped: { raw: wrapped!.raw + 1.9, phase: -0.04 } }, TEXTS[language]).paragraphs[0]).toContain(expected);
    }
    for (const state of STATES) for (const look of LOOKS) expect(all(state, look), JSON.stringify(state)).not.toContain(' 0.0°');
  });

  it('図の範囲でまとまらない設定では、どの場面でも知らせる（PHY-05）', () => {
    for (const state of STATES) {
      const { gathers } = readingOf(emissionsOf(state).now);
      expect(told(state).paragraphs[0]!.includes('まだビームにまとまっていません'), JSON.stringify(state)).toBe(gathers === false);
    }
    expect(all(at(8, 1.2, angle(0)))).toContain('ただし、波の図の範囲は近すぎて');
    expect(all(experiment('wide-1'))).not.toContain('まとまっていません');
  });
});

describe('2 段落め。矢印の形（UI-04、PHY-09、設計書 4.9）', () => {
  it.each<[string, State, Look, Shape, RegExp]>([
    ['1 本だけ', at(8, 0.5, angle(30), 1), 'beam', 'single', /^ビームはありません。いま見ているのは、\+30° です。矢印は 1 本/],
    ['道のりの差も、ずらした分も無い', at(8, 0.5, angle(0)), 'beam', 'straight', /^正面（0°）では、道のりの差も、ずらした分も無いので、矢印がまっすぐ/],
    ['打ち消し合う', at(8, 0.5, angle(-30)), 'beam', 'straight', /^−30° では、道のりの分（\+90°）と、ずらした分（−90°）が打ち消し合い、矢印がまっすぐ/],
    ['1 周ずれて、同じ向き', at(4, 1.2, angle(0)), (Math.asin(1 / 1.2) * 180) / Math.PI, 'straight', /^\+56\.4° では、道のりの分（−360°）と、ずらした分（0°）を足すと、−360° です。360° 回ると同じ向き/],
    ['ぴったりではない', at(2, 0.5, angle(0)), 1, 'straight', /^\+1° では、隣の矢印との差が 3\.1° だけなので、ほぼまっすぐ/],
    ['輪', at(8, 0.5, angle(0)), 'zero', 'loop', /^\+14\.5° では、矢印が 45° ずつ回って、元の所に戻ります。波が打ち消し合って/],
    ['曲がる', at(8, 0.5, angle(0)), 'side', 'bend', /^\+21\.1° では、矢印が 64\.\d° ずつ曲がるので、.* 2\d% です/],
    ['行って戻る', at(2, 0.5, angle(0)), 90, 'zigzag', /^\+90° では、矢印が、右と左に交互に進んで、元の所に戻ります/],
    ['行って戻る。わずかにずれている', at(12, 0.25, phase(171), 2), -6, 'zigzag', /^ビームはありません。いま見ているのは、−6° です。ここでは、矢印が、右と左に/],
    ['無いサイドローブを選んだ', at(2, 0.5, angle(20)), 'side', 'straight', /^サイドローブはありません。いま見ているのは、\+20° です。ここでは、道のりの分/],
    ['ビームも、消える向きも無い', at(8, 0.5, angle(0), 1), 'zero', 'single', /^ビームはありません。強さが 0 になる向きはありません。いま見ているのは、正面（0°）です。矢印は/],
  ])('%s', (_, state, look, shape, expected) => {
    expect(explain(state, look).toward?.shape).toBe(shape);
    expect(told(state, look).paragraphs[1]).toMatch(expected);
  });

  it('ビームが無いとき、自分で選んだ向きの角度を、そのまま書く。「ビーム」とも「まっすぐ」とも書かない（K5・P15）', () => {
    const none = at(4, 0.25, phase(180));
    expect(told(none, 37).paragraphs[1]).toMatch(/^ビームはありません。いま見ているのは、\+37° です。ここでは、/);
    for (const look of LOOKS) {
      const text = all(none, look).replace('ビームはありません。', '');
      expect(text).not.toMatch(/ビーム(?!にまとまって)/);
      expect(text).not.toMatch(/まっすぐ(?!並んだときの)/);
    }
  });

  it('消える・まっすぐは、別に求めた強さでそうなっている', () => {
    for (const state of STATES) {
      const { setting, active, switching } = state;
      if (switching !== null) continue;
      for (const look of LOOKS) {
        const { angle: seen, shape } = explain(state, look).toward!;
        const share = naiveStrength({ ...setting, active }, sine(seen)) * (setting.elements / active) ** 2;
        const isGone = naiveStrength({ ...setting, active }, sine(seen)) < 1e-6;
        const expected = active === 1 ? ['single'] : share >= 0.999 ? ['straight'] : isGone ? ['loop', 'zigzag'] : ['bend'];
        expect(expected, `${JSON.stringify(state)} ${look}`).toContain(shape);
        expect(shapeOf(arrowsAt({ setting, active }, seen), (active / setting.elements) ** 2)).toBe(shape);
      }
    }
  });

  it.each<[string, State, Look]>([
    ['12 素子のうち 2 個', at(12, 0.27, angle(58), 2), -90],
    ['2 素子', at(2, 0.33, angle(31)), -90],
  ])('0 になる向きが無い設定では、とても弱くても「消えます」と言い切らない: %s（1C-02・1E-01）', (_, state, look) => {
    expect(nullsOf(state)).toEqual([]);
    expect(explain(state, look).toward).toMatchObject({ shape: 'zigzag', isGone: false });
    expect(told(state, look).paragraphs[1]).toMatch(/ほぼ元の所に戻ります。波がほとんど打ち消し合って、ごくわずかしか残りません。$/);
    expect(told(state, look, 'en').paragraphs[1]).toMatch(/comes almost back to where it started\. The waves nearly cancel out, and very little is left\.$/);
  });

  it('消える向きに、いちばん近い角度でも、取り違えない（設計書 4.9）', () => {
    // 1° ごとの角度の中で、消える向きでないのに、いちばん 0 に近い所。強さは 5.5 × 10⁻¹⁶
    const state = at(11, 0.77, phase(153));
    const off = Math.min(...nullsOf(state).map((each) => Math.abs(each + 9)));
    expect([off > 1e-7, off < 1e-6]).toEqual([true, true]);
    expect(explain(state, -9).toward).toMatchObject({ shape: 'loop', isGone: false });
  });

  it('「消えます」と言い切るのは、消える向きの上だけ。どの設定でも（UI-04、設計書 4.9）', () => {
    const counts = { gone: 0, almost: 0 };
    for (const state of STATES) {
      if (state.switching !== null) continue;
      const nulls = nullsOf(state);
      // 消える向きの近くの、1° ごとの角度も見る
      for (const look of [...LOOKS, ...nulls.map(Math.round)]) {
        const toward = explain(state, look).toward!;
        const isOn = nulls.some((each) => Math.abs(each - toward.angle) < 1e-9);
        expect(toward.isGone, `${JSON.stringify(state)} ${look}`).toBe(isOn);
        if (toward.shape !== 'loop' && toward.shape !== 'zigzag') continue;
        counts[isOn ? 'gone' : 'almost'] += 1;
        const text = told(state, look).paragraphs[1]!;
        expect([text.includes('、元の所に戻ります。波が打ち消し合って、消えます。'), text.includes('ほぼ元の所')]).toEqual([isOn, !isOn]);
      }
    }
    expect([counts.gone > 1000, counts.almost > 20], JSON.stringify(counts)).toEqual([true, true]);
  });

  it('切り替えの間は、2 段落めも切り替えのことを書く。動かす物が無い（GEN-05）', () => {
    for (const elapsed of [0, 64]) for (const look of LOOKS) expect(told(switched(8, 0.5, angle(0), angle(30), elapsed), look).paragraphs[1]).toMatch(/^新しい波が、アンテナの側から、\+30° に向かうビームを作っていきます。変えたのは、波を出すずらし方だけです。動かす物が無い/);
    expect(told(switched(8, 0.5, angle(0), phase(180), 64)).paragraphs[1]).toMatch(/−90° と \+90° に向かうビームを/);
    expect(told(switched(8, 0.5, angle(0), phase(180), 64), 'beam', 'en').paragraphs[1]).toMatch(/^The new waves build beams toward −90° and \+90°, /);
    expect(told(switched(8, 0.5, phase(180), angle(30), 0), 'beam', 'en').paragraphs[0]).toContain('from beams toward −90° and +90° to a beam toward +30°.');
    expect(told(switched(8, 0.25, angle(0), phase(180), 64)).paragraphs[1]).toMatch(/^新しい波は、ビームになりません。変えたのは/);
  });
});

describe('どの状態でも（UI-08）', () => {
  it('2 つの言語で、題と 2 つの段落が、文として終わる。壊れた値や、余分な空白が無い', () => {
    for (const state of STATES) for (const look of LOOKS) {
      const where = `${JSON.stringify(state)} ${look}`;
      for (const [language, end] of [['ja', /。$/], ['en', /\.$/]] as const) {
        const { title, paragraphs } = told(state, look, language);
        expect(paragraphs, where).toHaveLength(2);
        for (const each of paragraphs) expect(each, where).toMatch(end);
        for (const each of [title, ...paragraphs]) {
          expect(each, where).not.toMatch(/NaN|undefined(?!\.)|null|Infinity|\[object|-\d|  |^\s|\s$|[、。（]\s|\s[、。）]/);
          if (language === 'ja') expect(each, where).not.toMatch(/undefined|[^ -~ぁ-んァ-ヶ一-龠ー、。（）「」±−°]/u);
          else {
            expect(each, where).toMatch(/^[A-Z\d][^ぁ-んァ-ヶ一-龠、。（）]*$/);
            expect(each, where).not.toMatch(/[a-z)°%]\.[A-Z]/); // 文と文の間が空いている
          }
        }
        if (language === 'en') for (const sentence of paragraphs.flatMap((each) => each.split(/(?<=\.) /))) expect(sentence, where).toMatch(/^[A-Z−\d]/);
      }
    }
  });

  it('同じ状態と、同じ見る向きなら、時刻が違っても、同じ文', () => {
    for (const state of STATES.slice(0, 200)) expect(all({ ...state, tick: 17 })).toBe(all(state));
  });

  it('文は、状態と見る向きを変えない（ENG-05）', () => {
    const frozen = experiment('switch-1');
    const before = JSON.stringify(frozen);
    told(frozen, 'side');
    expect(JSON.stringify(frozen)).toBe(before);
  });
});
