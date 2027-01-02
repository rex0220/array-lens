import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { State, Steer } from '../../src/engine';
import { EXPERIMENTS } from '../../src/samples';
import { createPainter } from '../../src/ui/model/paint';
import { frameOf } from '../../src/ui/model/plot';
import { polarFrameOf } from '../../src/ui/model/polar';
import { naiveArc, type NaiveArray, naiveDepth, naiveFocusTurn, naiveSpotStrength, naiveTop } from '../naive';
import { button, choose, clock, hold, isOff, meters, parts, pass, press, region, release, show, slide, slider, spoken, whyOf, written } from './page';
import { frame, pictures } from './setup';

// 値の欄の「集める」と、近くの 1 点に集めているときの図と操作（UI-03・23〜25、DEF-07、PHY-14・15、設計書 9.5・9.6）

const [NAME, FAR, ANGLE, ZERO, START] = ['集める距離', '遠くに戻す', '目標の角度で決める', '0% に戻す', '切り替えて動かす'] as const;
const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const FOCUS = EXPERIMENTS.find(({ id }) => id === 'focus-1')!.state;
const focused = (focus: number, state: State = FOCUS): State => ({ ...state, setting: { ...state.setting, focus } });
/** 値の欄のボタン。見どころの文などに、同じ名前が出ることがあるので、グループの中で探す */
const openTab = (name: string): void => void fireEvent.click(within(screen.getByRole('group', { name: '詳しい値' })).getByRole('button', { name }));
const panel = (): HTMLElement => region('詳しい値');
const has = (name: string): boolean => within(panel()).queryByRole('button', { name }) !== null;
/** 欄の中のボタンを押す。同じ名前のボタンが、ほかの欄に無いことも見る */
const pressed = (name: string): Element | null => (press(name), document.activeElement);
const bars = (): HTMLElement[] => within(within(panel()).getByRole('list', { name: '集めるために先に出す分' })).getAllByRole('listitem');
/** くらべる表。行の名前と、値 */
const table = (): string[][] => within(panel()).getAllByRole('row').slice(1).map((row) => [...row.children].map((cell) => cell.textContent!));
const title = (): string => region('解説').querySelector('h2')!.textContent!.replaceAll('\u00a0', ' ');
const drawn = (part: string, name: string): string | null => parts(part, name)[0]?.getAttribute('d') ?? null;
const numbers = (path: string): number[] => [...path.matchAll(/-?\d+(?:\.\d+)?/g)].map(([each]) => Number(each));
const note = (name: string): string => region(name).querySelector('.figure-note')!.textContent!;
const words = (name = '波の図'): string[] => [...region(name).querySelectorAll('svg text')].map((each) => each.textContent!);

// ここから下は、エンジンと、製品の書式を使わない
const dB = (strength: number): string => `${(10 * Math.log10(strength)).toFixed(1).replace(/^-0\.0$/, '0.0').replace('-', '−')} dB`;
const spotOf = ({ steer, focus }: NaiveArray, distance = focus!): readonly [number, number] => {
  const turn = ((steer.by === 'angle' ? steer.angle : Number.NaN) * Math.PI) / 180;
  return [distance * Math.sin(turn), distance * Math.cos(turn)];
};
const plainAt = ({ focus, ...far }: NaiveArray, [x, y]: readonly [number, number] = spotOf({ focus: focus!, ...far })): number => naiveSpotStrength(far, x, y);
/** 集めるために、素子ごとに先に出す分（度） */
function leadsOf(array: NaiveArray): number[] {
  const { elements, spacing, focus } = array;
  const [x] = spotOf(array);
  // PHY-14 の式から、向きのための分（まっすぐな波の、隣との差の積み重ね）を引いた残り
  return Array.from({ length: elements }, (_, n) => 360 * ((n * spacing * x) / focus! - naiveFocusTurn(array, n)));
}

const CASES: readonly (readonly [NaiveArray & { readonly focus: number }, Readonly<Record<string, number>>])[] = [
  [{ elements: 12, spacing: 0.6, steer: angle(0), active: 12, focus: 8 }, {}],
  [{ elements: 12, spacing: 0.6, steer: angle(0), active: 12, focus: 20 }, {}],
  [{ elements: 12, spacing: 0.6, steer: angle(-30), active: 5, focus: 5 }, { 目標の角度: -30, 出す素子: 5 }],
  [{ elements: 12, spacing: 0.6, steer: angle(0), active: 12, focus: 8, edge: 40 }, { 端の強さ: 40 }],
  [{ elements: 12, spacing: 1.5, steer: angle(60), active: 12, focus: 4 }, { 間隔: 1.5, 目標の角度: 60 }], // 先に出す分が、4 桁になる
  [{ elements: 8, spacing: 0.5, steer: angle(0), active: 8, focus: 8 }, { 素子の数: 8, 間隔: 0.5 }], // 奥の端が無い
  [{ elements: 3, spacing: 0.25, steer: angle(60), active: 3, focus: 8 }, { 素子の数: 3, 間隔: 0.25, 目標の角度: 60 }], // 幅が決まらない
  [{ elements: 2, spacing: 0.5, steer: angle(20), active: 2, focus: 4 }, { 素子の数: 2, 間隔: 0.5, 目標の角度: 20 }],
];

describe('「集める」の欄（UI-23、設計書 9.6）', () => {
  it('つまみは 4 から 20 波長まで 1 波長刻みで、右の端が「遠く」。初めは「遠く」で、棒と値は無い', () => {
    show();
    expect(screen.queryByRole('slider', { name: NAME })).toBeNull();
    openTab('集める');
    expect([slider(NAME).min, slider(NAME).max, slider(NAME).step, slider(NAME).value, written(NAME), spoken(NAME)]).toEqual(['4', '21', '1', '21', '遠く', '遠く']);
    const far = 'いまは、遠くに向けています。集めるために先に出す分は、ありません。';
    expect([isOff(FAR), whyOf(FAR), has(ZERO), has(ANGLE)]).toEqual([true, far, false, false]); // わけは、棒の下の文
    button(FAR).click();
    expect(isOff('◀ Step Back')).toBe(true);
    expect(within(panel()).getAllByRole('columnheader').map((each) => each.textContent)).toEqual(['集めない', 'いま']);
    expect(bars().map((bar) => [bar.textContent, bar.querySelector('i')!.style.height])).toEqual(Array(8).fill(['0', '0%']));
    expect(table()).toEqual([['集める点の強さ', '—', '—'], ['ずっと遠くでの強さ', '—', '—'], ['横の幅', '—'], ['奥行き', '—']]);
    choose('focus-1');
    slide(NAME, 8);
    expect([written(NAME), spoken(NAME), isOff(FAR), panel().textContent!.includes('棒は、集めるために、素子ごとに先に出す分（度）です。'), panel().textContent!.includes(far)]).toEqual(['8 波長', '8 波長', false, true, false]);
    expect(table()).toEqual([['集める点の強さ', '−10.0 dB', '0.0 dB'], ['ずっと遠くでの強さ', '0.0 dB', '−10.0 dB'], ['横の幅', '1.0 波長'], ['奥行き', '4.8〜18.9 波長']]); // 要件 7.5
    slide(NAME, 21);
    expect([written(NAME), isOff(FAR)]).toEqual(['遠く', true]);
  });

  it('棒の高さと数と、表の 4 行が、別に書いた計算と同じ（PHY-14・15）', () => {
    show();
    const seen = { long: 0, endless: 0, unsure: 0 };
    for (const [array, values] of CASES) {
      const where = JSON.stringify(array);
      choose('focus-1');
      if (array.edge !== undefined) openTab('強さ');
      for (const [name, value] of Object.entries(values)) slide(name, value);
      openTab('集める');
      slide(NAME, array.focus);
      const leads = leadsOf(array);
      const most = Math.max(...leads);
      expect(bars().map((bar) => Number(bar.querySelector('i')!.style.height.replace('%', ''))), where).toEqual(leads.map((lead) => expect.closeTo((lead / most) * 100, 6)));
      expect(bars().map((bar) => [bar.querySelector('span')!.textContent, bar.getAttribute('aria-label')!.replaceAll(',', ''), bar.dataset['on']]), where).toEqual(leads.map((lead, n) => [`${Math.round(lead) + 0}`, `素子 ${n}: ${Math.round(lead) + 0}°`, `${n < array.active}`]));
      expect(bars()[0]!.parentElement!.dataset['long'], where).toBe(`${Math.round(most) >= 1000}`);
      const { ends: [low, high] } = naiveArc(array);
      const { near, far } = naiveDepth(array);
      const spot = spotOf(array);
      const [before, now] = [dB(plainAt(array)), dB(naiveTop(array))];
      // ずっと遠くでは、ちょうど逆になる。1,000 万波長先で確かめる
      const away = spotOf(array, 1e7);
      expect([dB(plainAt({ ...array, focus: 1e7 }, away)), dB(naiveSpotStrength(array, ...away)), dB(naiveSpotStrength(array, ...spot))], where).toEqual([now, before, now]);
      expect(table(), where).toEqual([
        ['集める点の強さ', before, now],
        ['ずっと遠くでの強さ', now, before],
        ['横の幅', low === null || high === null ? '決まらない' : `${((array.focus * (high - low) * Math.PI) / 180).toFixed(1)} 波長`],
        ['奥行き', far === null ? `${near.toFixed(1)} 波長〜ずっと` : `${near.toFixed(1)}〜${far.toFixed(1)} 波長`],
      ]);
      seen.long += Number(most >= 1000);
      seen.endless += Number(far === null);
      seen.unsure += Number(low === null || high === null);
    }
    expect(Object.values(seen).every((count) => count > 0), JSON.stringify(seen)).toBe(true);
    // 1 個だけなら、幅も奥行きも無い
    slide('出す素子', 1);
    expect(table().slice(2)).toEqual([['横の幅', '—'], ['奥行き', '—']]);
  });

  it('集める点が波の図の外なら、そう書く。図の中の字と、いつも一緒（UI-24）', () => {
    show();
    choose('focus-1');
    for (const [degrees, distance, isOutside] of [[0, 20, false], [42, 20, false], [43, 20, true], [-50, 20, true], [-50, 17, false], [60, 15, false], [60, 16, true]] as const) {
      slide('目標の角度', degrees);
      slide(NAME, distance);
      frame();
      const where = `${degrees}° ${distance}`;
      expect(Math.abs(distance * Math.sin((degrees * Math.PI) / 180)) > 13.5, where).toBe(isOutside);
      expect([panel().textContent!.includes('集める点は、波の図の外です。'), words().includes('集める点は、この先'), words().includes('集める点'), parts('spot').length], where).toEqual([isOutside, isOutside, !isOutside, isOutside ? 0 : 1]);
      // 字は、図の中へ向けて書く。輪の横では、右に寄った点（横に 5 波長を越える）だけ、左に書く
      const across = distance * Math.sin((degrees * Math.PI) / 180);
      const label = [...region('波の図').querySelectorAll('svg text')].find(({ textContent }) => textContent!.startsWith('集める点'))!;
      const ring = parts('spot')[0]?.querySelector('circle');
      const isLeft = isOutside ? across > 0 : across > 5;
      expect(label.getAttribute('text-anchor'), where).toBe(isLeft ? 'end' : 'start');
      if (ring) expect(Math.sign(Number(label.getAttribute('x')) - Number(ring.getAttribute('cx'))), where).toBe(isLeft ? -1 : 1);
    }
  });

  it('1 回のドラッグが 1 件。動いている間も変えられ、図と題と数は、同じ描き替えで変わる（UI-03、STP-02）', () => {
    show();
    choose('focus-1');
    press('放射パターン');
    press('▶ Run');
    pass(5);
    hold(NAME);
    for (const value of [20, 12, 8]) {
      slide(NAME, value);
      frame();
      const name = `${value} 波長先での強さ`;
      const line = drawn('pattern', name)!;
      expect([written(NAME), table()[0]![1], numbers(line).length > 1000], `${value}`).toEqual([`${value} 波長`, dB(plainAt({ ...FOCUS.setting, active: 12, focus: value } as NaiveArray)), true]);
    }
    release();
    press('⏸ Pause');
    expect([written(NAME), written('目標の角度'), written('位相差'), meters()['ビームの向き'], meters()['位相差']]).toEqual(['8 波長', '0°', '素子ごと', '0°', '素子ごとに違う']);
    press('◀ Step Back'); // ドラッグの 1 件
    expect([written(NAME), isOff('◀ Step Back')]).toEqual(['遠く', false]);
    press('◀ Step Back'); // その前の Run
    expect(isOff('◀ Step Back')).toBe(true);
  });

  it('切り替えの途中は「遠く」で、値が無いので、「切り替えた後の値です。」とは書かない。つまみを動かすと、切り替えが終わって集まる（9.6、P109）', () => {
    show();
    choose('switch-1');
    press('Step ▶');
    const isNoted = (): boolean => panel().textContent!.includes('切り替えた後の値です');
    openTab('強さ');
    expect(isNoted()).toBe(true);
    openTab('集める');
    expect([isNoted(), written(NAME), slider(NAME).disabled, ...table().map((row) => row.slice(1).join())]).toEqual([false, '遠く', false, '—,—', '—,—', '—', '—']);
    slide(NAME, 8);
    expect([isNoted(), written(NAME), meters()['ビームの向き'], table()[0]![2]]).toEqual([false, '8 波長', '+30°', '0.0 dB']);
  });

  it('「遠くに戻す」は 1 件で、動いていれば動いたまま。見る向きと欄は変えない', () => {
    show();
    choose('focus-1');
    slide(NAME, 6);
    slide('見る向き', 14);
    press('▶ Run');
    pass(10);
    press(FAR);
    expect([written(NAME), button('⏸ Pause').textContent, written('見る向き'), isOff(FAR)]).toEqual(['遠く', '⏸ Pause', '+14°', true]);
    press('⏸ Pause');
    press('◀ Step Back');
    expect(written(NAME)).toBe('6 波長');
  });

  it('集める距離を押さえている間は、ほかのつまみが動かない（UI-03）。押さえたまま欄を替えると、ほかのつまみが動く（9.6）', () => {
    show();
    choose('focus-1');
    hold(NAME, 1);
    slide(NAME, 9);
    for (const [name, value] of [['目標の角度', 10], ['間隔', 1], ['素子の数', 5], ['出す素子', 3]] as const) {
      const before = written(name);
      hold(name, 2);
      slide(name, value);
      release(2);
      expect(written(name), name).toBe(before);
    }
    openTab('集める'); // いまと同じ欄を押しただけでは、離したことにしない
    slide('間隔', 1);
    expect(written('間隔')).toBe('0.60');
    openTab('強さ'); // つまみが消え、指 1 を離したことは、もう届かない。次の欄のつまみも動く
    hold('端の強さ', 2);
    slide('端の強さ', 55);
    expect(written('端の強さ')).toBe('55%');
    openTab('集める'); // 逆に、端の強さを押さえたまま移る
    hold(NAME, 3);
    slide(NAME, 5);
    release(3);
    expect(written(NAME)).toBe('5 波長');
    hold('間隔', 4);
    slide('間隔', 0.8);
    hold(NAME, 5); // ほかのつまみを押さえている間は、動かない
    slide(NAME, 12);
    release(5);
    release(4);
    expect([written('間隔'), written(NAME)]).toEqual(['0.80', '5 波長']);
  });
});

describe('集められないときと、集めている間に止めるもの（UI-23、DEF-07、設計書 9.6）', () => {
  const WHYS = {
    frequency: '周波数がもとと違うので、集められません。まず、「0% に戻す」を押してください。',
    phase: '位相差で向きを決めているので、集められません。まず、「目標の角度で決める」を押してください。',
    both: '周波数がもとと違い、位相差で向きを決めているので、集められません。まず、「0% に戻す」と「目標の角度で決める」を押してください。',
  };
  /** 欄の、いまのありさま */
  const now = () => ({ isStopped: slider(NAME).disabled, why: whyOf(FAR), restore: has(ZERO), byAngle: has(ANGLE), hasBars: within(panel()).queryByRole('table') !== null });
  const STOPPED = { isStopped: true, hasBars: false };

  it.each([['frequency', 5, null], ['phase', null, 30], ['both', -9, 180]] as const)('集められない（%s）: つまみは止まり、値の代わりに、わけと、直すボタンを出す。直すと集められ、フォーカスは「遠くに戻す」へ移る', (why, frequency, phase) => {
    show();
    if (frequency !== null) {
      openTab('周波数');
      slide('周波数', frequency);
    }
    if (phase !== null) slide('位相差', phase);
    openTab('集める');
    expect(now()).toEqual({ ...STOPPED, why: WHYS[why], restore: frequency !== null, byAngle: phase !== null });
    slide(NAME, 8);
    expect(written(NAME)).toBe('遠く');
    press('▶ Run');
    if (frequency !== null) {
      expect(pressed(ZERO)).toBe(button(FAR));
      expect(now()).toMatchObject(phase === null ? { isStopped: false, restore: false, byAngle: false, hasBars: true } : { ...STOPPED, why: WHYS.phase, restore: false, byAngle: true });
    }
    if (phase !== null) {
      expect(pressed(ANGLE)).toBe(button(FAR));
      expect([written('目標の角度'), now()]).toMatchObject([phase === 30 ? '+10°' : '0°', { isStopped: false, restore: false, byAngle: false, hasBars: true }]); // 180° は、左右に 2 つなので 0°
    }
    expect(button('⏸ Pause').textContent).toBe('⏸ Pause'); // 動いたまま
    slide(NAME, 8);
    expect([written(NAME), title()]).toEqual(['8 波長', expect.stringContaining('8 波長先')]);
  });

  it('先に「目標の角度で決める」を押しても、残りのわけになる', () => {
    show();
    openTab('周波数');
    slide('周波数', 20);
    slide('位相差', -50);
    openTab('集める');
    expect(pressed(ANGLE)).toBe(button(FAR));
    expect([now(), written('目標の角度')]).toEqual([{ ...STOPPED, why: WHYS.frequency, restore: true, byAngle: false }, '−16°']); // もとの周波数での、ビームの向き
  });

  it('集めている間、「位相差」と「周波数」のつまみは止まり、「切り替えて動かす」は押せない。わけと「遠くに戻す」を、それぞれの欄に出す', () => {
    show();
    choose('focus-1');
    slide('目標の角度', 20);
    expect([slider('位相差').disabled, written('位相差')]).toEqual([false, '+73.9°']);
    slide(NAME, 8);
    expect([slider('位相差').disabled, written('位相差'), spoken('位相差')]).toEqual([true, '素子ごと', '素子ごとに違う']);
    slide('位相差', 30);
    expect([written('目標の角度'), written(NAME)]).toEqual(['+20°', '8 波長']);

    openTab('周波数');
    expect([slider('周波数').disabled, whyOf(ZERO), isOff(ZERO), within(panel()).queryAllByRole('term')]).toEqual([true, '近くに集めているので、変えられません。まず、「遠くに戻す」を押してください。', true, []]);
    slide('周波数', 5);
    expect(written('周波数')).toBe('0%');
    expect(pressed(FAR)).toBe(button(ZERO));
    expect([slider('周波数').disabled, slider('位相差').disabled, has(FAR), within(panel()).getAllByRole('term').length]).toEqual([false, false, false, 4]);

    press('◀ Step Back');
    openTab('切り替え');
    expect([isOff(START), whyOf(START)]).toEqual([true, '近くに集めているので、始められません。まず、「遠くに戻す」を押してください。']);
    fireEvent.click(button(START));
    expect(clock()).toMatch(/^時刻/);
    expect(pressed(FAR)).toBe(button(START));
    expect([isOff(START), has(FAR)]).toEqual([false, false]);
    press(START);
    pass(65);
    press('⏸ Pause');

    // 切り替えの途中で集めると、切り替えが終わる。Step Back で、途中に戻る（P109）
    openTab('集める');
    const before = clock();
    expect([before, now().isStopped]).toEqual([expect.stringMatching(/^切り替えから 1\.0\d 周期$/), false]);
    slide(NAME, 8);
    expect([clock(), written(NAME)]).toEqual([expect.stringMatching(/^時刻/), '8 波長']);
    press('◀ Step Back');
    expect([clock(), written(NAME)]).toEqual([before, '遠く']);
  });

  it('素子が 2 個なら、隣との差は 1 つの値なので、数で書く（PHY-14、P107）', () => {
    show();
    openTab('集める');
    slide('素子の数', 2);
    slide('間隔', 1);
    slide('目標の角度', 30);
    slide(NAME, 4);
    const array: NaiveArray = { elements: 2, spacing: 1, steer: angle(30), active: 2, focus: 4 };
    const gap = 360 * (naiveFocusTurn(array, 1) - naiveFocusTurn(array, 0));
    const wrapped = gap - 360 * Math.round(gap / 360);
    const text = `${wrapped > 0 ? '+' : '−'}${Math.abs(wrapped).toFixed(1)}°`;
    expect([slider('位相差').disabled, written('位相差'), meters()['位相差']]).toEqual([true, text, text]);
  });
});

describe('図（UI-24、設計書 9.5）', () => {
  /** 放射パターンの線から、ある向きでの強さ（dB）を読む。中心は −40 dB、外の円は 0 dB */
  function levelsOf(path: string): (degrees: number) => number {
    const list = numbers(path);
    const { center, radius } = polarFrameOf(790, 640, 1, false);
    const points = Array.from({ length: list.length / 2 }, (_, index) => [list[2 * index]! - center.x, center.y - list[2 * index + 1]!] as const);
    return (degrees) => {
      const turned = points.map(([x, y]) => ({ away: Math.abs((Math.atan2(x, y) * 180) / Math.PI - degrees), reach: Math.hypot(x, y) })).filter(({ reach }) => reach > 1);
      const { reach } = turned.reduce((best, each) => (each.away < best.away ? each : best));
      return 40 * (reach / radius - 1);
    };
  }

  it('放射パターンは、集めた距離の円の上での強さ。破線は、集めないときの、同じ距離での強さで、端の強さは、いまのまま。題を替え、ボタンの名前は替えない', () => {
    show();
    choose('focus-1');
    expect(screen.getByRole('region', { name: '放射パターン' })).toBeTruthy(); // 小さい図
    press('放射パターン');
    expect(parts('before', '放射パターン')).toHaveLength(0);
    for (const [distance, edge, active] of [[8, 100, 12], [5, 40, 12], [4, 100, 7]] as const) {
      slide('出す素子', active);
      openTab('強さ');
      slide('端の強さ', edge);
      openTab('集める');
      slide(NAME, distance);
      frame();
      const name = `${distance} 波長先での強さ`;
      expect([region(name).querySelector('h2')!.textContent, button('放射パターン').getAttribute('aria-pressed')]).toEqual([name, 'true']);
      expect(note(name)).toBe('破線は、集めないときの、同じ距離での強さです。その向きの、円の上の点での強さ（dB）。素子ごとの弱まり方の違いは、入れていません。裏側にも同じ形で出ますが、描いていません。押した向きが「見る向き」になります。');
      const array: NaiveArray = { elements: 12, spacing: 0.6, steer: angle(0), active, focus: distance, edge };
      const { focus: _, ...far } = array;
      const [solid, dashed] = [levelsOf(drawn('pattern', name)!), levelsOf(drawn('before', name)!)];
      let count = 0;
      for (const degrees of [0, 5, -12, 20, 33, -48, 70]) {
        const at = [distance * Math.sin((degrees * Math.PI) / 180), distance * Math.cos((degrees * Math.PI) / 180)] as const;
        for (const [drawnLevel, strength] of [[solid(degrees), naiveSpotStrength(array, ...at)], [dashed(degrees), naiveSpotStrength(far, ...at)]] as const) {
          const wanted = 10 * Math.log10(strength);
          if (wanted < -30) continue; // 中心に近い点は、角度を読み取れない
          expect(Math.abs(drawnLevel - wanted), `${distance} ${edge} ${active} ${degrees}°`).toBeLessThan(0.3);
          count += 1;
        }
      }
      expect(count).toBeGreaterThan(8);
    }
    slide(NAME, 21);
    frame();
    openTab('強さ');
    slide('端の強さ', 100);
    frame();
    expect([note('放射パターン').includes('破線'), parts('before', '放射パターン').length]).toEqual([false, 0]);
  });

  it('波の図に、集めた距離の半円と、集める点の輪を出す。小さい図にも。字は、大きい図だけ。波は、集めた波', () => {
    show();
    choose('focus-1');
    expect([parts('circle').length, parts('spot').length]).toEqual([0, 0]);
    const painter = createPainter(540, 400);
    for (const [degrees, distance] of [[0, 8], [30, 12], [-40, 20]] as const) {
      slide('目標の角度', degrees);
      slide(NAME, distance);
      frame();
      const { scale, left, top, width, height } = frameOf(790, 640, 1, 12);
      const [center, base] = [left + width / 2, top + height];
      expect(numbers(drawn('circle', '波の図')!).filter((_, index) => [0, 1, 2, 3, 7, 8].includes(index))).toEqual([center - distance * scale, base, distance * scale, distance * scale, center + distance * scale, base].map((each) => expect.closeTo(each, 1)));
      const ring = parts('spot')[0]!.querySelector('circle')!;
      expect([Number(ring.getAttribute('cx')), Number(ring.getAttribute('cy'))]).toEqual([expect.closeTo(center + distance * scale * Math.sin((degrees * Math.PI) / 180), 1), expect.closeTo(base - distance * scale * Math.cos((degrees * Math.PI) / 180), 1)]);
      expect(words()).toContain('集める点');
      painter.paint(focused(distance, { ...FOCUS, setting: { ...FOCUS.setting, steer: angle(degrees) } }), 'mean');
      expect(pictures.at(-1)!.every((value, index) => value === painter.pixels[index])).toBe(true);
    }
    press('放射パターン');
    frame();
    expect([parts('circle').length, parts('spot').length, words().length]).toEqual([1, 1, 0]);
  });

  it('矢印の図の、隣との差の行は、「素子ごと」の欄を案内する。2 個だけなら、いままでの行（P107・P111、5A-11、5C-02）', () => {
    show();
    choose('focus-1');
    slide(NAME, 8);
    press('矢印の足し算');
    frame();
    const text = (): string => region('矢印の足し算').textContent!;
    // 初めの見る向きは、集める点。隣との差は、どれも 0° なので、「素子ごとに違います」とは書かない
    expect([text().includes('道のりの分と、ずらした分は、「素子ごと」の欄にあります'), text().includes('素子ごとに違'), text().includes('道のり ')]).toEqual([true, false, false]);
    slide('出す素子', 2);
    frame();
    expect([text().includes('「素子ごと」の欄'), /隣との差: 道のり [+−]?[\d.]+° ＋ ずらした分 [+−]?[\d.]+° ＝ [+−]?[\d.]+°/.test(text())]).toEqual([false, true]);
  });

  it('「素子ごと」の欄は、円の上の点までの道のりを、素子 0 とくらべた分と、ずらした分。集める点では、合計がどれも 0°（9.5）', () => {
    show();
    choose('focus-1');
    slide(NAME, 8);
    openTab('素子ごと');
    const rows = (): number[][] => [...panel().querySelectorAll('tbody tr')].map((row) => [...row.children].slice(1).map((cell) => Number(cell.textContent!.replace('−', '-').replace(/[°+]/g, ''))));
    expect(rows().map(([, , total]) => total)).toEqual(Array(12).fill(0));
    slide('見る向き', 20);
    const array: NaiveArray = { elements: 12, spacing: 0.6, steer: angle(0), active: 12, focus: 8 };
    const at = (n: number): number => Math.hypot(8 * Math.sin(Math.PI / 9) - (n - 5.5) * 0.6, 8 * Math.cos(Math.PI / 9));
    for (const [n, [path, shift, total]] of rows().entries()) {
      expect(path).toBeCloseTo(360 * (at(n) - at(0)), 0);
      expect(shift).toBeCloseTo(360 * (naiveFocusTurn(array, n) - naiveFocusTurn(array, 0)), 0);
      expect(total).toBeCloseTo(path! + shift!, 0);
    }
  });

  it('「眺める」は、いつも「遠く」。戻ると、集める距離が残っている（P68 と同じ）', () => {
    show();
    choose('focus-1');
    slide(NAME, 5);
    frame(); // 奥の図を描き終える
    press('⛶ 眺める');
    frame();
    const painter = createPainter(540, 400);
    painter.paint({ setting: { elements: 12, spacing: 0.5, steer: angle(30) }, active: 12, tick: 0, switching: { from: angle(-30), elapsed: 0 } }, 'mean');
    expect(pictures.at(-1)!.every((value, index) => value === painter.pixels[index])).toBe(true);
    press('戻る（Esc）');
    expect(written(NAME)).toBe('5 波長');
  });
});

describe('ほかの欄との合い方（UI-25、PHY-15）', () => {
  const values = (): Readonly<Record<string, string>> => Object.fromEntries(within(panel()).getAllByRole('term').map((term) => [term.textContent, term.nextElementSibling!.textContent]));

  it('「値」の欄と計測は、円の上の値。別の向きのビームと、端に出かかっている強さは、遠くに向けたときの値だと断る', () => {
    show();
    choose('focus-1');
    slide(NAME, 8);
    openTab('値');
    expect(values()).toMatchObject({ 'そろう向き': '0°', 'いちばん強いサイドローブ': '−12.2° と +12.2°　−11.7 dB', '波の図の中で、ビームにまとまるか': '集める点でまとまる', 'アレイの幅': '6.60 波長', '目標の角度': '0°' });
    expect([values()['端に出かかっている強さ'], meters()['別の向きのビーム']]).toEqual([expect.stringMatching(/^遠くに向けると、/), expect.stringMatching(/^遠くに向けると、/)]);
    expect([meters()['ビームの幅'], meters()['サイドローブ']]).toEqual(['7.5°', '−11.7 dB']); // 要件 7.5
    expect(values()['折り返す前の位相差']).toBeUndefined();
    slide('出す素子', 6);
    expect([values()['端に出かかっている強さ'], meters()['別の向きのビーム']]).toEqual([expect.stringMatching(/^全部を遠くに向けると、/), expect.stringMatching(/^全部を遠くに向けると、/)]);
    slide('目標の角度', 60); // 遠くなら、折り返した位相差の行が出る
    expect(values()['折り返す前の位相差']).toBeUndefined();
  });

  it('どの欄を開いていても、どの図でも、集めていることが、解説の題で分かる（UI-25）', () => {
    show();
    choose('focus-1');
    slide(NAME, 8);
    for (const name of ['値', '素子ごと', '切り替え', '周波数', '強さ', '集める']) for (const figure of ['放射パターン', '矢印の足し算', '波の図']) {
      openTab(name);
      press(figure);
      expect(title()).toBe('8 波長先の 1 点で、波の山がそろっています');
    }
  });

  it('英語でも、欄と図の文が出る', () => {
    show();
    choose('focus-1');
    slide(NAME, 8);
    press('English');
    frame();
    const details = region('Details');
    expect([slider('Focus distance').getAttribute('aria-valuetext'), isOff('Back to far'), within(details).getByRole('list', { name: 'Sent earlier to focus' }).children[0]!.getAttribute('aria-label')]).toEqual(['8 wavelengths', false, 'Element 0: 235°']);
    expect(within(details).getAllByRole('row').map((row) => [...row.children].map((cell) => cell.textContent))).toEqual([['', 'Unfocused', 'Now'], ['At the focus', '−10.0 dB', '0.0 dB'], ['Very far away', '0.0 dB', '−10.0 dB'], ['Width across', '1.0 wavelengths'], ['Depth', '4.8 to 18.9']]);
    expect([slider('Phase step').disabled, written('Phase step'), words('Wave figure').includes('focus')]).toEqual([true, 'varies', true]);
    press('Pattern');
    expect(note('Strength 8 wavelengths away')).toMatch(/^The dashed line is without focusing, at the same distance\. Strength at the point on the circle/);
    press('Arrow sum');
    frame();
    expect(region('Arrow sum').textContent).toContain('See “Elements” for the path and phase of each element');
  });
});
