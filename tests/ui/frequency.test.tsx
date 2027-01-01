import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { atOriginal, type Emission, type State } from '../../src/engine';
import { EXPERIMENTS } from '../../src/samples';
import { createPainter } from '../../src/ui/model/paint';
import { patternLineOf, polarFrameOf } from '../../src/ui/model/polar';
import { naiveStrength } from '../naive';
import { button, choose, clock, hold, isOff, meters, parts, pass, press, region, release, show, slide, slider, spoken, whyOf, written } from './page';
import { frame, pictures } from './setup';

// 値の欄の「周波数」と、周波数を変えたときの図と操作（UI-03・16〜19、DEF-05、PHY-08、設計書 6.5・6.6）

const [NAME, RESTORE, START] = ['周波数', '0% に戻す', '切り替えて動かす'] as const;
const SQUINT = EXPERIMENTS.find(({ id }) => id === 'squint-1')!.state;
const shifted = (frequency: number, state: State = SQUINT): State => ({ ...state, setting: { ...state.setting, frequency } });
/** 値の欄のボタン。見どころの文などに、同じ名前が出ることがあるので、グループの中で探す */
const openTab = (name: string): void => void fireEvent.click(within(screen.getByRole('group', { name: '詳しい値' })).getByRole('button', { name }));
const panel = (): HTMLElement => region('詳しい値');
const has = (name: string): boolean => within(panel()).queryByRole('button', { name }) !== null;
/** 欄の 4 つの値 */
const rows = (): string[] => within(panel()).getAllByRole('term').map((term) => term.nextElementSibling!.textContent!);
const title = (): string => region('解説').querySelector('h2')!.textContent!;
const pathOf = (emission: Emission): string => {
  const { center, radius } = polarFrameOf(790, 640, 1, false);
  return `M${patternLineOf(emission).map(({ x, y }) => `${(center.x + x * radius).toFixed(1)} ${(center.y - y * radius).toFixed(1)}`).join('L')}`;
};
const drawn = (part: string): string | null => parts(part, '放射パターン')[0]?.getAttribute('d') ?? null;

describe('「周波数」の欄（UI-16、設計書 6.6）', () => {
  it('つまみは −20% から +20% まで 1% 刻みで、初めは 0%。何倍か・4 つの値・断りを書く', () => {
    show();
    expect(screen.queryByRole('slider', { name: NAME })).toBeNull();
    openTab(NAME);
    expect([slider(NAME).min, slider(NAME).max, slider(NAME).step, written(NAME), spoken(NAME)]).toEqual(['-20', '20', '1', '0%', '0%']);
    expect(within(panel()).getAllByRole('term').map((term) => term.textContent)).toEqual(['もとの向き', 'いまの向き', '動いた角度', 'もとの向きの、いまの強さ']);
    expect(rows()).toEqual(['0°', '0°', '0°', '0.0 dB']);
    expect(panel().textContent).toContain('位相差と素子の強さは、周波数で変わらないものとしています。実物では、少し変わります。');
    expect([isOff(RESTORE), whyOf(RESTORE)]).toEqual([true, 'もとの周波数です。']); // わけは、すぐ下の文
    button(RESTORE).click();
    expect(isOff('◀ Step Back')).toBe(true);
    slide(NAME, 20);
    expect([written(NAME), isOff(RESTORE), panel().textContent!.includes('もとの 1.20 倍です。波長は 0.83 倍になります。')]).toEqual(['+20%', false, true]);
    slide(NAME, -20);
    expect([written(NAME), panel().textContent!.includes('もとの 0.80 倍です。波長は 1.25 倍になります。')]).toEqual(['−20%', true]);
  });

  it('4 つの値は、別に求めた値と同じ。右でも左でも（7.3、TST-05）', () => {
    show();
    choose('squint-1');
    for (const sign of [1, -1]) for (const frequency of [20, 10, 1, -20]) {
      slide('目標の角度', 45 * sign);
      slide(NAME, frequency);
      const beam = (Math.asin(Math.SQRT1_2 / (1 + frequency / 100)) * 180) / Math.PI;
      const strength = naiveStrength({ elements: 12, spacing: 0.45, steer: { by: 'angle', angle: 45 }, active: 12, frequency }, Math.SQRT1_2);
      const signed = (value: number, text = value.toFixed(1)): string => (value > 0 ? '+' : '') + text.replace('-', '−') + '°';
      const decibels = `${(10 * Math.log10(strength)).toFixed(1).replace('-0.0', '0.0').replace('-', '−')} dB`;
      expect(rows()[0]).toBe(sign > 0 ? '+45°' : '−45°');
      expect(rows().slice(1).map((each) => each.replace('.0°', '°')), `${frequency}`).toEqual([signed(sign * beam).replace('.0°', '°'), signed(sign * (beam - 45)).replace('.0°', '°'), decibels]);
      expect(meters()['ビームの向き']).toBe(rows()[1]);
    }
    slide('目標の角度', 45);
    slide(NAME, 20);
    expect(rows()).toEqual(['+45°', '+36.1°', '−8.9°', '−10.9 dB']);
  });

  it('6.6 の表の 4 つの行。左右に 2 つなら、2 つ並べる。素子 1 個では、どれも無し', () => {
    show();
    openTab(NAME);
    const set = (values: Readonly<Record<string, number>>): string[] => {
      for (const [name, value] of Object.entries(values)) slide(name, value);
      return rows();
    };
    expect(set({ 目標の角度: 60, 周波数: -14 })).toEqual(['+60°', '無し', '決まらない', expect.stringMatching(/^−\d+\.\d dB$/)]); // 真横を越えた
    expect(set({ 間隔: 0.45, 位相差: 180, 周波数: 20 })).toEqual(['無し', '−67.8° と +67.8°', '決まらない', '無し']); // できた（P51）
    expect(set({ 周波数: 5 })).toEqual(['無し', '無し', '決まらない', '無し']);
    expect(set({ 素子の数: 2, 間隔: 0.5, 周波数: 20 })).toEqual(['−90° と +90°', '−56.4° と +56.4°', '+33.6° と −33.6°', '−0.4 dB']);
    expect(set({ 素子の数: 10 })).toEqual(['−90° と +90°', '−56.4° と +56.4°', '+33.6° と −33.6°', 'ほぼ 0']); // ちょうど打ち消し合う
    expect(set({ 目標の角度: 30, 出す素子: 1 })).toEqual(['無し', '無し', '決まらない', '無し']);
    expect(set({ 出す素子: 5 }).slice(0, 2)).toEqual(['+30°', '+24.6°']);
  });

  it('0.1° より小さい動きは、数でなく、そう書く。解説の「ほとんど動きません」と、いつも一緒（UI-19、2C-03）', () => {
    show();
    choose('squint-1');
    slide(NAME, -1);
    const seen = [5, 9, 10, -5, -9, -10, 1, 0].map((angle) => {
      slide('目標の角度', angle);
      return [angle, rows()[1], rows()[2], title().replace(/^周波数 −1% (?:で、|では、|でも、)/, '')];
    });
    expect(seen).toEqual([
      [5, '+5.1°', '0.1° より小さい', 'ビームはほとんど動きません'],
      [9, '+9.1°', '0.1° より小さい', 'ビームはほとんど動きません'],
      [10, '+10.1°', '+0.1°', 'ビームが +10° から +10.1° へ動きました'],
      [-5, '−5.1°', '0.1° より小さい', 'ビームはほとんど動きません'],
      [-9, '−9.1°', '0.1° より小さい', 'ビームはほとんど動きません'],
      [-10, '−10.1°', '−0.1°', 'ビームが −10° から −10.1° へ動きました'],
      [1, '+1.0°', '0.1° より小さい', 'ビームはほとんど動きません'],
      [0, '0°', '0°', 'ビームは正面のままです'],
    ]);
  });

  it('もとのビームが無くなり、別の向きに残るときは、どこにも「もとのビームは無し」と書く（2C-01）', () => {
    show();
    openTab(NAME);
    slide('間隔', 0.8);
    slide('目標の角度', 60);
    slide(NAME, -20);
    const value = (): string => within(panel()).getByText('波の図の中で、ビームにまとまるか').nextElementSibling!.textContent!;
    const wave = (): string | null => region('波の図').querySelector('[role=img]')!.getAttribute('aria-label');
    openTab('値');
    frame();
    expect([value(), wave(), meters()['別の向きのビーム']]).toEqual(['もとのビームは無し', '波の図。もとのビームは無し', 'ある']);
    press('矢印の足し算');
    frame();
    expect(region('矢印の足し算').textContent).toContain('見る向き 0°（もとのビームは無し）: −16.4 dB');
    // 素子が 1 個なら、どの向きにもビームは無い
    slide('出す素子', 1);
    frame();
    expect([value(), region('矢印の足し算').textContent!.includes('（ビームは無し）')]).toEqual(['ビームは無し', true]);
  });

  it('1 回のドラッグが 1 件。動いている間も変えられ、図と数は、同じ描き替えで変わる（UI-03、STP-02）', () => {
    show();
    choose('squint-1');
    press('放射パターン');
    press('▶ Run');
    pass(5);
    hold(NAME);
    for (const value of [3, 11, 20]) {
      slide(NAME, value);
      frame();
      expect([drawn('pattern'), rows()[1], meters()['ビームの向き']], `${value}`).toEqual([`${pathOf(shifted(value))}Z`, meters()['ビームの向き'], rows()[1]]);
    }
    release();
    press('⏸ Pause');
    expect([written(NAME), written('目標の角度'), written('位相差')]).toEqual(['+20%', '+45°', '+114.6°']);
    press('◀ Step Back'); // ドラッグの 1 件
    expect([written(NAME), isOff('◀ Step Back')]).toEqual(['0%', false]);
    press('◀ Step Back'); // その前の Run
    expect(isOff('◀ Step Back')).toBe(true);
  });

  it('「0% に戻す」は 1 件で、動いていれば動いたまま。見る向きと欄は変えない', () => {
    show();
    choose('squint-1');
    slide(NAME, -20);
    press('▶ Run');
    pass(10);
    press(RESTORE);
    expect([written(NAME), button('⏸ Pause').textContent, written('見る向き'), rows()[1]]).toEqual(['0%', '⏸ Pause', '+45°', '+45°']);
    press('⏸ Pause');
    press('◀ Step Back');
    expect(written(NAME)).toBe('−20%');
  });

  it('周波数を押さえている間は、ほかの 5 本が動かない（UI-03）。押さえたまま欄を替えると、ほかのつまみが動く（6.6、F.8）', () => {
    show();
    choose('squint-1');
    hold(NAME, 1);
    slide(NAME, 7);
    for (const [name, value] of [['目標の角度', 10], ['位相差', 20], ['間隔', 1], ['素子の数', 5], ['出す素子', 3]] as const) {
      const before = written(name);
      hold(name, 2);
      slide(name, value);
      release(2);
      expect(written(name), name).toBe(before);
    }
    openTab('周波数'); // いまと同じ欄を押しただけでは、離したことにしない
    slide('間隔', 1);
    expect(written('間隔')).toBe('0.45');
    openTab('値'); // つまみが消え、指 1 を離したことは、もう届かない
    hold('間隔', 2);
    slide('間隔', 1);
    release(2);
    expect(written('間隔')).toBe('1.00');
    openTab(NAME);
    hold(NAME, 3);
    slide(NAME, 12);
    release(3);
    expect(written(NAME)).toBe('+12%');
    // 同じ欄のまま離しても、ほかのつまみが動く
    hold('間隔', 4);
    slide('間隔', 0.8);
    release(4);
    expect(written('間隔')).toBe('0.80');
  });
});

describe('「切り替え」の欄（PHY-08、設計書 6.6）', () => {
  it('周波数がもとと違う間は、始められない。わけは、周波数 → 素子 → 同じ位相差の順に替わる。戻すとフォーカスは「切り替えて動かす」に移る', () => {
    show();
    openTab(NAME);
    slide(NAME, 5);
    slide('出す素子', 3);
    openTab('切り替え');
    slide('切り替える先の角度', 0);
    expect([isOff(START), whyOf(START), has(RESTORE), has('全部出す')]).toEqual([true, '周波数がもとと違うので、始められません。まず、「0% に戻す」を押してください。', true, false]);
    press('▶ Run');
    press(RESTORE);
    expect([isOff(START), whyOf(START).includes('一部だけ'), has(RESTORE), has('全部出す'), button('⏸ Pause').textContent]).toEqual([true, true, false, true, '⏸ Pause']);
    expect(document.activeElement).toBe(button(START));
    press('⏸ Pause');
    press('全部出す');
    expect([isOff(START), whyOf(START).includes('同じ位相差'), has(RESTORE), has('全部出す')]).toEqual([true, true, false, false]);
    slide('切り替える先の角度', 30);
    expect(isOff(START)).toBe(false);
  });

  it('切り替えの間に周波数を変えると、切り替えが終わる。欄には、後の向きの値を出し、そう断る', () => {
    show();
    choose('switch-1');
    openTab(NAME);
    expect([rows(), panel().textContent!.includes('切り替えた後の値です')]).toEqual([['+30°', '+30°', '0°', '0.0 dB'], true]);
    press('Step ▶');
    expect(clock()).toBe('切り替えから 1.00 周期');
    slide(NAME, 1);
    expect([clock(), panel().textContent!.includes('切り替えた後の値です'), meters()['ビームの向き']]).toEqual(['時刻 0.00 周期', false, '+29.7°']);
  });
});

describe('図（UI-17・18、設計書 6.5）', () => {
  const note = (): string => region('放射パターン').querySelector('.figure-note')!.textContent!;
  it('放射パターンに、もとの周波数の形を破線で重ねる。0% では無い（UI-17）', () => {
    show();
    choose('squint-1');
    press('放射パターン');
    expect([drawn('before'), note().includes('破線')]).toEqual([null, false]);
    for (const frequency of [20, -13]) {
      slide(NAME, frequency);
      frame();
      const now = shifted(frequency);
      expect([drawn('before'), drawn('pattern'), note().startsWith('破線は、もとの周波数のときです。')]).toEqual([pathOf({ ...now, setting: atOriginal(now.setting) }), `${pathOf(now)}Z`, true]);
      expect(drawn('before')).not.toBe(drawn('pattern')!.slice(0, -1));
    }
    // 出している素子は、いまと同じ数でくらべる
    slide('出す素子', 5);
    frame();
    expect(drawn('before')).toBe(pathOf({ setting: SQUINT.setting, active: 5 }));
    press(RESTORE);
    frame();
    expect([drawn('before'), note().includes('破線')]).toEqual([null, false]);
  });

  it('波の図は、いまの周波数の波。長さの目盛りは、周波数がもとと違う間だけ「もとの 5 波長」（UI-18）', () => {
    show();
    choose('squint-1');
    const painter = createPainter(540, 400);
    const scale = (): string[] => [...region('波の図').querySelectorAll('svg text')].map((each) => each.textContent!).filter((text) => text.includes('5 波長'));
    expect(scale()).toEqual(['5 波長']);
    slide(NAME, 20);
    frame();
    painter.paint(shifted(20), 'wave');
    expect([scale(), pictures.at(-1)!.every((value, index) => value === painter.pixels[index])]).toEqual([['もとの 5 波長'], true]);
    press('English');
    frame();
    expect([...region('Wave figure').querySelectorAll('svg text')].map((each) => each.textContent)).toContain('5 wavelengths at 0%');
    press('日本語');
    press(RESTORE);
    frame();
    expect(scale()).toEqual(['5 波長']);
  });

  it('「眺める」は、もとの周波数で動く。戻ると、周波数が残っている（P47）', () => {
    show();
    choose('squint-1');
    slide(NAME, 20);
    press('⛶ 眺める');
    frame();
    expect(screen.getByRole('dialog').textContent).not.toContain('周波数');
    press('戻る（Esc）');
    expect([written(NAME), rows()[1]]).toEqual(['+20%', '+36.1°']);
  });
});

describe('ほかの欄との合い方（DEF-05、UI-19）', () => {
  it('「目標の角度」のつまみは、いつも、もとの周波数での向き。無いかどうかも（2A-04）', () => {
    show();
    openTab(NAME);
    for (const [spacing, phase, frequency, target, beam] of [[0.45, 180, 20, '無し', '−67.8° と +67.8°'], [0.5, 180, -20, '+90°', '無し'], [0.5, 90, 20, '+30°', '+24.6°']] as const) {
      slide('間隔', spacing);
      slide('位相差', phase);
      slide(NAME, frequency);
      expect([written('目標の角度'), meters()['ビームの向き'], written('位相差')]).toEqual([target, beam, `+${phase}°`]);
    }
    slide('目標の角度', -50);
    slide(NAME, -20);
    expect([written('目標の角度'), slider('目標の角度').value, meters()['ビームの向き']]).toEqual(['−50°', '-50', '−73.2°']);
  });

  it('どの欄を開いていても、どの図でも、周波数を変えていることが、解説の題で分かる（UI-19）', () => {
    show();
    choose('squint-1');
    slide(NAME, 20);
    for (const name of ['値', '素子ごと', '切り替え', '周波数']) for (const figure of ['放射パターン', '矢印の足し算', '波の図']) {
      openTab(name);
      press(figure);
      expect(title()).toBe('周波数 +20% で、ビームが +45° から +36.1° へ動きました');
    }
    slide('出す素子', 1);
    expect(region('解説').textContent!.replaceAll('\u00a0', ' ')).toContain('周波数を +20% に変えても、これは同じです。');
  });

  it('「素子ごと」の道のりの分は、いまの波長で数え、ずらした分は変わらない（PHY-10）', () => {
    show();
    choose('squint-1');
    slide(NAME, 20);
    openTab('素子ごと');
    const second = [...panel().querySelectorAll('tbody tr')[1]!.children].map((cell) => cell.textContent);
    expect(second).toEqual(['1', '−137.5°', '+114.6°', '−22.9°']);
  });
});
