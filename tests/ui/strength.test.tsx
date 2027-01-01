import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Emission, State, Steer } from '../../src/engine';
import { EXPERIMENTS } from '../../src/samples';
import { createPainter } from '../../src/ui/model/paint';
import { patternLineOf, polarFrameOf } from '../../src/ui/model/polar';
import { type NaiveArray, naiveReading, naiveTop, naiveWeight } from '../naive';
import { button, choose, clock, hold, isOff, meters, parts, pass, press, region, release, show, slide, slider, spoken, whyOf, written } from './page';
import { frame, pictures } from './setup';

// 値の欄の「強さ」と、端の強さを変えたときの図と操作（UI-03・20〜22、DEF-06、PHY-12・13、設計書 7.5・7.6）

const [NAME, RESTORE, START] = ['端の強さ', '100% に戻す', '切り替えて動かす'] as const;
const angle = (value: number): Steer => ({ by: 'angle', angle: value });
const phase = (value: number): Steer => ({ by: 'phase', phase: value });
const TAPER = EXPERIMENTS.find(({ id }) => id === 'taper-1')!.state;
/** 値の欄のボタン。見どころの文などに、同じ名前が出ることがあるので、グループの中で探す */
const openTab = (name: string): void => void fireEvent.click(within(screen.getByRole('group', { name: '詳しい値' })).getByRole('button', { name }));
const panel = (): HTMLElement => region('詳しい値');
const bars = (): HTMLElement[] => within(within(panel()).getByRole('list', { name: '素子ごとの強さ' })).getAllByRole('listitem');
/** くらべる表。行の名前と、2 つの列 */
const table = (): string[][] => within(panel()).getAllByRole('row').slice(1).map((row) => [...row.children].map((cell) => cell.textContent!));
const title = (): string => region('解説').querySelector('h2')!.textContent!.replaceAll('\u00a0', ' ');
const pathOf = (emission: Emission): string => {
  const { center, radius } = polarFrameOf(790, 640, 1, false);
  return `M${patternLineOf(emission).map(({ x, y }) => `${(center.x + x * radius).toFixed(1)} ${(center.y - y * radius).toFixed(1)}`).join('L')}`;
};
const drawn = (part: string): string | null => parts(part, '放射パターン')[0]?.getAttribute('d') ?? null;
/** 線の書き方から、点を取り出す */
const pointsOf = (path: Element): readonly (readonly [x: number, y: number])[] => path.getAttribute('d')!.slice(1).replace('Z', '').split('L').map((point) => point.split(' ').map(Number) as [number, number]);
const between = ([x1, y1]: readonly [number, number], [x2, y2]: readonly [number, number]): number => Math.hypot(x2 - x1, y2 - y1);

/** 別に書いた計算から、表の 4 行を作る。2 つの列は、100% のときと、いま */
function tableOf(array: NaiveArray): string[][] {
  const minus = (text: string): string => text.replace(/^-0\.0$/, '0.0').replace('-', '−');
  const columns = [100, array.edge ?? 100].map((edge) => {
    const each = { ...array, edge };
    const { aligned, side, widthFrom } = naiveReading(each);
    const { steer, spacing, frequency = 0 } = each;
    const start = (steer.by === 'angle' ? Math.sin((steer.angle * Math.PI) / 180) : steer.phase / 360 / spacing) / (1 + frequency / 100);
    const main = aligned.filter((sine) => Math.abs(sine - start) < 1e-5 || (steer.by === 'phase' && Math.abs(steer.phase) === 180 && Math.abs(sine + start) < 1e-5));
    const ends = main.length === 1 ? widthFrom(main[0]!) : null;
    const [beam, lobe] = [main.length === 0 ? null : 10 * Math.log10(naiveTop(each)), side === null ? null : 10 * Math.log10(side.strength)];
    const dB = (value: number | null): string => (value === null ? '無し' : `${minus(value.toFixed(1))} dB`);
    return [dB(beam), ends === null ? '決まらない' : `${((Math.asin(ends[1]) - Math.asin(ends[0])) * 180 / Math.PI).toFixed(1)}°`, dB(lobe), beam === null || lobe === null ? '—' : `${minus((lobe - beam).toFixed(1))} dB`];
  });
  return ['ビームの強さ', 'ビームの幅', 'サイドローブ', 'ビームとの差'].map((name, i) => [name, columns[0]![i]!, columns[1]![i]!]);
}

describe('「強さ」の欄（UI-20、設計書 7.6）', () => {
  it('つまみは 20% から 100% まで 1% 刻みで、初めは 100%。棒・1 文・表が並ぶ', () => {
    show();
    expect(screen.queryByRole('slider', { name: NAME })).toBeNull();
    openTab('強さ');
    expect([slider(NAME).min, slider(NAME).max, slider(NAME).step, written(NAME), spoken(NAME)]).toEqual(['20', '100', '1', '100%', '100%']);
    expect([isOff(RESTORE), whyOf(RESTORE)]).toEqual([true, 'どの素子も、同じ強さです。']); // わけは、棒の下の文
    button(RESTORE).click();
    expect(isOff('◀ Step Back')).toBe(true);
    expect(within(panel()).getAllByRole('columnheader').map((each) => each.textContent)).toEqual(['どの素子も 100%', 'いま']);
    expect(bars().map((bar) => bar.textContent)).toEqual(Array(8).fill('100'));
    expect(table()).toEqual([['ビームの強さ', '0.0 dB', '0.0 dB'], ['ビームの幅', '12.8°', '12.8°'], ['サイドローブ', '−12.8 dB', '−12.8 dB'], ['ビームとの差', '−12.8 dB', '−12.8 dB']]);
    slide(NAME, 40);
    expect([written(NAME), isOff(RESTORE), panel().textContent!.includes('両端を 40% にし、真ん中へ向かって、なだらかに強くしています。'), panel().textContent!.includes('どの素子も、同じ強さです。')]).toEqual(['40%', false, true, false]);
    expect(table()).toEqual([['ビームの強さ', '0.0 dB', '−3.6 dB'], ['ビームの幅', '12.8°', '15.3°'], ['サイドローブ', '−12.8 dB', '−25.1 dB'], ['ビームとの差', '−12.8 dB', '−21.5 dB']]);
  });

  it('棒の高さと数と読み上げは、別に書いた配り方のとおり。出していない素子は、灰色（PHY-12）', () => {
    show();
    openTab('強さ');
    for (const [elements, edge, active] of [[8, 40, 8], [12, 20, 12], [3, 73, 3], [2, 20, 2], [7, 31, 4]] as const) {
      slide('素子の数', elements);
      slide(NAME, edge);
      slide('出す素子', active);
      const weights = Array.from({ length: elements }, (_, n) => naiveWeight({ elements, edge }, n));
      expect(bars().map((bar) => Number(bar.querySelector('i')!.style.height.replace('%', '')))).toEqual(weights.map((weight) => expect.closeTo(weight * 100, 9)));
      expect(bars().map((bar) => [bar.querySelector('span')!.textContent, bar.getAttribute('aria-label'), bar.dataset['on']])).toEqual(weights.map((weight, n) => [`${Math.round(weight * 100)}`, `素子 ${n}: ${Math.round(weight * 100)}%`, `${n < active}`]));
      expect(panel().textContent).toContain(elements === 2 ? '素子が 2 個なので、どちらも端です。' : `両端を ${edge}% にし、真ん中へ向かって、なだらかに強くしています。`);
    }
    slide('素子の数', 2);
    slide(NAME, 100);
    expect(panel().textContent).toContain('どの素子も、同じ強さです。'); // 2 素子でも、100% ならこちら
  });

  it('表の 4 行が、別に書いた計算と同じ。ビームやサイドローブが無いとき、幅が決まらないとき、周波数を変えたとき、一部だけのときも', () => {
    show();
    openTab('強さ');
    const cases: readonly (readonly [NaiveArray, Readonly<Record<string, number>>])[] = [
      [{ elements: 8, spacing: 0.5, steer: angle(30), active: 8, edge: 40 }, { 目標の角度: 30 }],
      [{ elements: 4, spacing: 0.5, steer: angle(0), active: 4, edge: 25 }, { 素子の数: 4 }], // サイドローブが無くなる
      [{ elements: 3, spacing: 0.25, steer: angle(0), active: 3, edge: 20 }, { 素子の数: 3, 間隔: 0.25 }], // 幅が決まらなくなる
      [{ elements: 8, spacing: 0.25, steer: phase(180), active: 8, edge: 60 }, { 間隔: 0.25, 位相差: 180 }], // ビームが無い
      [{ elements: 8, spacing: 0.5, steer: phase(180), active: 8, edge: 60 }, { 位相差: 180 }], // 左右に 2 つ
      [{ elements: 8, spacing: 0.5, steer: angle(30), active: 5, edge: 40 }, { 目標の角度: 30, 出す素子: 5 }],
    ];
    for (const [array, values] of cases) {
      choose('front-1');
      choose('taper-1');
      for (const [name, value] of Object.entries({ ...values, [NAME]: array.edge! })) slide(name, value);
      expect(table(), JSON.stringify(array)).toEqual(tableOf(array));
      // 計測は、いまの値だけ
      expect([meters()['ビームの幅'], meters()['サイドローブ']]).toEqual([table()[1]![2], table()[2]![2]]);
    }
    expect(table().map(([name]) => name)).toEqual(['ビームの強さ', 'ビームの幅', 'サイドローブ', 'ビームとの差']);
    // 周波数は、いまのまま。端の強さだけを戻したときとくらべる
    choose('squint-1');
    slide('周波数', 20);
    openTab('強さ');
    slide(NAME, 35);
    expect(table()).toEqual(tableOf({ elements: 12, spacing: 0.45, steer: angle(45), active: 12, frequency: 20, edge: 35 }));
    // 1 個だけなら、ビームは無い
    slide('出す素子', 1);
    expect(table()).toEqual([['ビームの強さ', '無し', '無し'], ['ビームの幅', '決まらない', '決まらない'], ['サイドローブ', '無し', '無し'], ['ビームとの差', '—', '—']]);
  });

  it('1 回のドラッグが 1 件。動いている間も変えられ、図と数は、同じ描き替えで変わる（UI-03、STP-02）', () => {
    show();
    choose('taper-1');
    press('放射パターン');
    press('▶ Run');
    pass(5);
    hold(NAME);
    for (const value of [90, 60, 40]) {
      slide(NAME, value);
      frame();
      expect([drawn('pattern'), table()[2]![2]], `${value}`).toEqual([`${pathOf({ ...TAPER, setting: { ...TAPER.setting, edge: value } })}Z`, meters()['サイドローブ']]);
    }
    release();
    press('⏸ Pause');
    expect([written(NAME), written('目標の角度'), written('位相差'), meters()['ビームの向き']]).toEqual(['40%', '0°', '0°', '0°']);
    press('◀ Step Back'); // ドラッグの 1 件
    expect([written(NAME), isOff('◀ Step Back')]).toEqual(['100%', false]);
    press('◀ Step Back'); // その前の Run
    expect(isOff('◀ Step Back')).toBe(true);
  });

  it('「100% に戻す」は 1 件で、動いていれば動いたまま。見る向きと欄は変えない', () => {
    show();
    choose('taper-1');
    slide(NAME, 20);
    press('▶ Run');
    pass(10);
    press(RESTORE);
    expect([written(NAME), button('⏸ Pause').textContent, written('見る向き'), isOff(RESTORE)]).toEqual(['100%', '⏸ Pause', '+21°', true]);
    press('⏸ Pause');
    press('◀ Step Back');
    expect(written(NAME)).toBe('20%');
  });

  it('端の強さを押さえている間は、ほかの 5 本が動かない（UI-03）。押さえたまま欄を替えると、ほかのつまみが動く（6.6・7.6）', () => {
    show();
    choose('taper-1');
    hold(NAME, 1);
    slide(NAME, 70);
    for (const [name, value] of [['目標の角度', 10], ['位相差', 20], ['間隔', 1], ['素子の数', 5], ['出す素子', 3]] as const) {
      const before = written(name);
      hold(name, 2);
      slide(name, value);
      release(2);
      expect(written(name), name).toBe(before);
    }
    openTab('強さ'); // いまと同じ欄を押しただけでは、離したことにしない
    slide('間隔', 1);
    expect(written('間隔')).toBe('0.50');
    openTab('周波数'); // つまみが消え、指 1 を離したことは、もう届かない。次の欄のつまみも動く
    hold('周波数', 2);
    slide('周波数', 3);
    expect(written('周波数')).toBe('+3%');
    openTab('強さ'); // 逆に、周波数を押さえたまま移る
    hold(NAME, 3);
    slide(NAME, 55);
    release(3);
    expect(written(NAME)).toBe('55%');
    hold('間隔', 4);
    slide('間隔', 0.8);
    release(4);
    expect(written('間隔')).toBe('0.80');
  });

  it('ほかのつまみを押さえている間は、端の強さが動かない（UI-03）', () => {
    show();
    choose('taper-1');
    hold('目標の角度', 1);
    slide('目標の角度', 12);
    hold(NAME, 2);
    slide(NAME, 30);
    release(2);
    expect([written('目標の角度'), written(NAME)]).toEqual(['+12°', '100%']);
  });
});

describe('図（UI-21、設計書 7.5）', () => {
  const note = (name = '放射パターン'): string => region(name).querySelector('.figure-note')!.textContent!;

  it('破線は、7.5 の表の 4 つの行のとおり。何の線かを、文の初めに書く', () => {
    show();
    choose('squint-1');
    press('放射パターン');
    const { steer, ...rest } = EXPERIMENTS.find(({ id }) => id === 'squint-1')!.state.setting;
    const emission = (frequency: number, edge: number, active = 12): Emission => ({ setting: { ...rest, steer, ...(frequency === 0 ? {} : { frequency }), ...(edge === 100 ? {} : { edge }) }, active });
    const set = (frequency: number, edge: number): void => {
      openTab('周波数');
      slide('周波数', frequency);
      openTab('強さ');
      slide(NAME, edge);
      frame();
    };
    for (const [frequency, edge, sentence] of [[20, 100, '破線は、もとの周波数のときです。'], [0, 40, '破線は、どの素子も 100% のときです。'], [20, 40, '破線は、もとの周波数で、どの素子も 100% のときです。'], [-13, 99, '破線は、もとの周波数で、どの素子も 100% のときです。']] as const) {
      set(frequency, edge);
      expect([drawn('pattern'), drawn('before'), note().startsWith(sentence)], sentence).toEqual([`${pathOf(emission(frequency, edge))}Z`, pathOf(emission(0, 100)), true]);
      expect(drawn('before')).not.toBe(drawn('pattern')!.slice(0, -1));
    }
    slide('出す素子', 5); // 出している素子は、いまと同じ数でくらべる
    frame();
    expect(drawn('before')).toBe(pathOf(emission(0, 100, 5)));
    slide('出す素子', 12);
    set(0, 100);
    expect([drawn('before'), note().includes('破線')]).toEqual([null, false]);
  });

  it('切り替えの間の破線は、切り替えの前。端の強さは、いまと同じ', () => {
    show();
    openTab('強さ');
    slide(NAME, 40);
    openTab('切り替え');
    slide('切り替える先の角度', -30);
    press('放射パターン');
    press(START);
    pass(3);
    press('⏸ Pause');
    frame();
    const at = (steer: Steer): Emission => ({ setting: { elements: 8, spacing: 0.5, edge: 40, steer }, active: 8 });
    expect([drawn('before'), drawn('pattern'), note().startsWith('破線は、切り替えの前です。')]).toEqual([pathOf(at(angle(0))), `${pathOf(at(angle(-30)))}Z`, true]);
  });

  it('波の図は、端を弱めた波。針の長さは、素子の強さに比例し、向きは変わらない。針の説明は、弱めている間だけ替わる（PHY-12）', () => {
    show();
    choose('steer-30-1');
    openTab('強さ');
    frame();
    /** 針の長さと、向き（度） */
    const needles = (): readonly (readonly [length: number, turn: number])[] => parts('needle').map((each) => {
      const [from, to] = pointsOf(each) as [readonly [number, number], readonly [number, number]];
      return [between(from, to), (Math.atan2(to[0] - from[0], from[1] - to[1]) * 180) / Math.PI];
    });
    const whole = needles();
    expect([whole.length, note('波の図').includes('下の針は、素子ごとの波のずれ。真上が山です。')]).toEqual([8, true]);
    const painter = createPainter(540, 400);
    for (const edge of [20, 66]) {
      slide(NAME, edge);
      frame();
      const weights = Array.from({ length: 8 }, (_, n) => naiveWeight({ elements: 8, edge }, n));
      expect(needles()).toEqual(whole.map(([length, turn], n) => [expect.closeTo(length * weights[n]!, 6), expect.closeTo(turn, 6)]));
      expect([note('波の図').includes('下の針は、向きが波のずれ、長さが素子の強さ。真上が山です。'), note('波の図').includes('素子ごとの波のずれ')]).toEqual([true, false]);
      painter.paint({ setting: { elements: 8, spacing: 0.5, edge, steer: angle(30) }, active: 8, tick: 0, switching: null } satisfies State, 'wave');
      expect(pictures.at(-1)!.every((value, index) => value === painter.pixels[index])).toBe(true);
    }
    slide('出す素子', 3);
    frame();
    expect(needles()).toHaveLength(3); // 出していない素子は、輪だけ
  });

  it('矢印の長さは、素子の強さに比例する。長さの単位は変えない（PHY-12、UI-04）', () => {
    show();
    choose('steer-30-1');
    openTab('強さ');
    press('矢印の足し算');
    const lengths = (): number[] => parts('arrow', '矢印の足し算').map((each) => {
      const [from, tip] = [...each.querySelectorAll('path')].map((path) => pointsOf(path)[0]!); // 軸の初めと、矢じりの先
      return between(from!, tip!);
    });
    frame();
    const [whole] = lengths();
    for (const edge of [100, 50, 80]) {
      slide(NAME, edge);
      frame();
      expect(lengths()).toEqual(Array.from({ length: 8 }, (_, n) => expect.closeTo(whole! * naiveWeight({ elements: 8, edge }, n), 0)));
    }
    slide('見る向き', 5); // 曲がる向きでも
    frame();
    expect(lengths()).toEqual(Array.from({ length: 8 }, (_, n) => expect.closeTo(whole! * naiveWeight({ elements: 8, edge: 80 }, n), 0)));
  });

  it('「眺める」は、いつも、どの素子も 100%。戻ると、端の強さが残っている（P68）', () => {
    show();
    choose('taper-1');
    slide(NAME, 20);
    frame(); // 奥の図を描き終える
    press('⛶ 眺める');
    frame();
    const painter = createPainter(540, 400);
    painter.paint({ setting: { elements: 12, spacing: 0.5, steer: angle(30) }, active: 12, tick: 0, switching: { from: angle(-30), elapsed: 0 } }, 'mean');
    expect(pictures.at(-1)!.every((value, index) => value === painter.pixels[index])).toBe(true);
    press('戻る（Esc）');
    expect(written(NAME)).toBe('20%');
  });
});

describe('ほかの欄との合い方（UI-20・22、PHY-08、DEF-06）', () => {
  it('端を弱めたまま、切り替えを始められる。途中で端の強さを変えると、切り替えが終わる。「100% に戻す」でも', () => {
    show();
    openTab('強さ');
    slide(NAME, 40);
    for (const change of [() => slide(NAME, 41), () => press(RESTORE)]) {
      openTab('切り替え');
      expect(isOff(START)).toBe(false);
      press(START);
      pass(65);
      press('⏸ Pause');
      expect(clock()).toMatch(/^切り替えから 1\.0\d 周期$/);
      openTab('強さ');
      expect([written(NAME), panel().textContent!.includes('切り替えた後の値です')]).toEqual([expect.stringMatching(/^4[01]%$/), true]);
      expect(region('解説').textContent!.replaceAll('\u00a0', ' ')).toMatch(/端の強さは、切り替えの前も後も 4[01]% です。/);
      change();
      expect([clock(), panel().textContent!.includes('切り替えた後の値です')]).toEqual([expect.stringMatching(/^時刻/), false]);
      slide('目標の角度', 0);
    }
    expect(written(NAME)).toBe('100%');
  });

  it('どの欄を開いていても、どの図でも、端を弱めていることが、解説で分かる（UI-22）', () => {
    show();
    choose('taper-1');
    slide(NAME, 40);
    for (const name of ['値', '素子ごと', '切り替え', '周波数', '強さ']) for (const figure of ['放射パターン', '矢印の足し算', '波の図']) {
      openTab(name);
      press(figure);
      expect(title()).toBe('端の強さ 40% で、サイドローブが −12.8 dB から −25.1 dB に弱まりました');
    }
  });

  it('英語でも、欄と図の文が出る', () => {
    show();
    choose('taper-1');
    slide(NAME, 40);
    press('波');
    press('English');
    frame();
    const values = region('Details');
    expect([slider('Edge strength').value, isOff('Back to 100%'), within(values).getByRole('list', { name: 'Strength of each element' }).children[0]!.getAttribute('aria-label')]).toEqual(['40', false, 'Element 0: 40%']);
    expect(within(values).getAllByRole('row').map((row) => [...row.children].map((cell) => cell.textContent))).toEqual([['', 'All at 100%', 'Now'], ['Beam strength', '0.0 dB', '−3.6 dB'], ['Beam width', '12.8°', '15.3°'], ['Side lobe', '−12.8 dB', '−25.1 dB'], ['Below the beam', '−12.8 dB', '−21.5 dB']]);
    expect(values.textContent).toContain('Both ends are at 40%, rising smoothly toward the middle.');
    expect(region('Wave figure').querySelector('.figure-note')!.textContent).toContain('and its length the strength');
    press('Pattern');
    expect(region('Pattern').querySelector('.figure-note')!.textContent).toMatch(/^The dashed line is with every element at 100%\./);
  });
});
