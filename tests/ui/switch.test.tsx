import { within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { button, choose, clock, hold, isOff, isPressed, meters, parts, pass, press, region, release, show, slide, slider, whyOf, written } from './page';
import { frame } from './setup';

// 値の欄の「切り替え」（UI-10、PHY-07・08、設計書 4.10）

const START = '切り替えて動かす';
const TARGET = '切り替える先の角度';
const panel = (): string => region('詳しい値').textContent;
const has = (name: string): boolean => within(region('詳しい値')).queryByRole('button', { name }) !== null;

describe('向きの切り替え（UI-10）', () => {
  it('先の角度を選んで押すと、いまの設定から切り替わり、動き出す。1 区間は「1 周期」になる', () => {
    show();
    press('切り替え');
    expect([slider(TARGET).min, slider(TARGET).max, slider(TARGET).step, written(TARGET)]).toEqual(['-60', '60', '1', '−30°']);
    for (const each of ['波の速さで広がる', 'ふだんは、設定を変えると、図の全体がすぐに', '実物では']) expect(panel()).toContain(each); // PHY-07
    slide('素子の数', 5);
    slide('間隔', 0.6);
    slide(TARGET, 25);
    expect([clock(), isOff('◀ Step Back')]).toEqual(['時刻 0.00 周期', false]);
    press(START);
    expect([button('⏸ Pause').textContent, isPressed('1 周期'), clock(), meters()['ビームの向き'], written('目標の角度')]).toEqual(['⏸ Pause', true, '切り替えから 0.00 周期', '0° → +25°', '+25°']);
    pass(1 + 64 * 3);
    press('⏸ Pause');
    frame();
    expect([clock(), parts('front').length]).toEqual(['切り替えから 3.00 周期', 1]);
    for (let count = 0; count < 4; count += 1) press('◀ Step Back'); // 1 周期ごとに 3 件と、始まりの 1 件
    expect([clock(), meters()['ビームの向き']]).toEqual(['時刻 0.00 周期', '0°']);
  });

  it.each([false, true])('切り替えた後は、初めの描き替えから数える。前の時間は入らない（1F-02、動いている間に押す: %s）', (isMoving) => {
    show();
    press('切り替え');
    if (isMoving) press('▶ Run');
    pass(3);
    press(START);
    frame(100); // 切り替えてから、初めの描き替え。ここまでの時間は、切り替える前の描き替えからのもの
    press('⏸ Pause');
    expect(clock()).toBe('切り替えから 0.00 周期');
    press('▶ Run');
    for (const milliseconds of [100, 100]) frame(milliseconds);
    press('⏸ Pause');
    expect(clock()).toBe('切り替えから 0.09 周期');
  });

  it('途中では、始められないわけと、点線と白い線の無い帯の意味を書く。終わると、また始められる', () => {
    show();
    press('切り替え');
    press(START);
    pass(20);
    press('⏸ Pause');
    expect([isOff(START), whyOf(START).includes('切り替えの途中'), panel().includes('まだ前の波だけ'), panel().includes('混ざっています'), panel().includes('切り替えた後の値')]).toEqual([true, true, true, true, false]);
    button(START).click();
    frame();
    expect(clock()).toBe('切り替えから 0.30 周期');
    press('▶ Run');
    pass(400, 100);
    press('⏸ Pause');
    expect([meters()['ビームの向き'], isOff(START), whyOf(START).includes('同じ位相差'), panel().includes('混ざっています')]).toEqual(['−30°', true, true, false]); // いまが −30°
    slide(TARGET, 10);
    expect([isOff(START), panel().includes('波の速さで広がる')]).toEqual([false, true]);
  });

  it('一部だけ出しているときは、わけと「全部出す」を並べる。押すと全部になり、フォーカスは「切り替えて動かす」に移る', () => {
    show();
    press('切り替え');
    expect(has('全部出す')).toBe(false);
    slide('出す素子', 3);
    expect([isOff(START), whyOf(START).includes('一部だけ'), has('全部出す')]).toEqual([true, true, true]);
    press('▶ Run');
    pass(10);
    press('全部出す');
    expect([written('出す素子'), has('全部出す'), isOff(START), button('⏸ Pause').textContent]).toEqual(['8/8', false, false, '⏸ Pause']); // 動いたまま
    expect(document.activeElement).toBe(button(START));
    press(START);
    expect([clock(), meters()['ビームの向き']]).toEqual(['切り替えから 0.00 周期', '0° → −30°']);
    press('⏸ Pause');
  });

  it('一部だけ出していて、位相差も同じときは、「まず」全部出すように書く。全部出しても、わけが替わるだけで、始められない（1E-02）', () => {
    show();
    press('切り替え');
    slide('出す素子', 3);
    slide(TARGET, 0);
    expect([whyOf(START), panel().includes('始められます')]).toEqual(['素子を一部だけ出しているので、始められません。まず、「全部出す」を押してください。', false]);
    press('全部出す');
    expect([isOff(START), whyOf(START).includes('同じ位相差'), has('全部出す')]).toEqual([true, true, false]);
    slide(TARGET, 1);
    expect(isOff(START)).toBe(false);
  });

  it('先の角度は、記録に残らず、欄・実験・Reset・切り替えの終わりで変わらない（4.4・4.10）', () => {
    show();
    press('切り替え');
    slide(TARGET, 42);
    expect(isOff('◀ Step Back')).toBe(true);
    press('値');
    choose('steer-30-1');
    press('切り替え');
    expect(written(TARGET)).toBe('+42°');
    press(START);
    pass(400, 100);
    press('Reset');
    expect([written(TARGET), meters()['ビームの向き']]).toEqual(['+42°', '+30°']);
  });

  it('ほかのスライダーを押さえている間に始めると、そのドラッグは終わる（AD-25）', () => {
    show();
    press('切り替え');
    hold('間隔');
    slide('間隔', 0.7);
    press(START);
    slide('間隔', 0.9);
    expect([written('間隔'), clock()]).toEqual(['0.70', '切り替えから 0.00 周期']);
    release();
    press('⏸ Pause');
  });
});
