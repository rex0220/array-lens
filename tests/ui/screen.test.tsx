import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { arrowsAt, decibelsOf, emissionsOf, readingOf, type State } from '../../src/engine';
import { advance, switchTo } from '../../src/engine/state';
import { EXPERIMENTS } from '../../src/samples';
import { createPainter } from '../../src/ui/model/paint';
import { button, choose, clock, figure, hold, isOff, isPressed, leave, meters, parts, pass, press, region, release, show, slide, slider, spoken, whyOf, written } from './page';
import { frame, isBooked, pictures } from './setup';

// 画面の全体（設計書 4.4〜4.6・4.9・4.10）

const startOf = (id: string): State => EXPERIMENTS.find((each) => each.id === id)!.state;
const [FRONT, SWITCH] = [startOf('front-1'), startOf('switch-1')];
const painter = createPainter(540, 400);
const pictureOf = (state: State, how: 'wave' | 'mean' = 'wave'): Uint8ClampedArray => {
  painter.paint(state, how);
  return painter.pixels.slice();
};
const isShowing = (state: State, how?: 'wave' | 'mean'): boolean => pictures.at(-1)!.every((value, index) => value === pictureOfCached(state, how)[index]);
const cache = new Map<string, Uint8ClampedArray>();
function pictureOfCached(state: State, how?: 'wave' | 'mean'): Uint8ClampedArray {
  const key = JSON.stringify([state, how]);
  if (!cache.has(key)) cache.set(key, pictureOf(state, how));
  return cache.get(key)!;
}

describe('開いたとき（UI-06・09）', () => {
  it('正面の実験が、時刻 0 で止まっている。欄と操作がそろう', () => {
    show();
    expect(['操作', '解説', '波の図', '詳しい値', '計測'].map((name) => region(name).tagName)).toEqual(Array(5).fill('SECTION'));
    expect([clock(), isBooked(), isShowing(FRONT)]).toEqual(['時刻 0.00 周期', false, true]);
    expect(within(screen.getByRole('combobox')).getAllByRole('option').map((each) => each.textContent)).toEqual(['正面', '30° に曲げる', '間隔が広すぎる', '正面を消す', '向きを切り替えた瞬間', '周波数を変える', 'サイドローブを弱める', '近くの 1 点に集める']);
    expect(within(screen.getByRole('group', { name: '詳しい値' })).getAllByRole('button').map((each) => each.textContent)).toEqual(['値', '素子ごと', '切り替え', '周波数', '強さ', '集める']);
    expect(within(region('操作')).getAllByRole('button').map((each) => each.firstChild!.textContent)).toEqual(['▶ Run', '◀ Step Back', 'Step ▶', '素子を足す', '1/16 周期', '1 周期', 'ほかの操作', '1/4', '1/2', '1', 'Reset']);
    expect(screen.getAllByRole('slider').map((each) => each.parentElement!.firstChild!.textContent)).toEqual(['目標の角度', '位相差', '間隔', '素子の数', '出す素子', '見る向き']);
  });

  it('押せないボタンは、わけを説明に持ち、押しても何も起きない（UI-12）', () => {
    show();
    const before = document.body.innerHTML;
    for (const [name, why] of [['◀ Step Back', '記録の先頭'], ['Reset', '初めの状態'], ['1 周期', '切り替えている間だけ']] as const) {
      expect([isOff(name), whyOf(name).includes(why), button(name).disabled]).toEqual([true, true, false]); // フォーカスは移せる
      fireEvent.click(button(name));
    }
    expect(document.body.innerHTML).toBe(before);
    press('素子を足す');
    expect([isOff('Step ▶'), whyOf('Step ▶').includes('全部出している')]).toEqual([true, true]);
  });
});

describe('Run と Step（STP-01・02・04、UI-06）', () => {
  it('Run で動き、同じボタンの Pause で止まる。図は描き替えのたびに、文字は 1 秒に 5 回まで', () => {
    show();
    press('▶ Run');
    frame();
    const drawn = pictures.length;
    const seen = new Set<string>();
    for (let count = 0; count < 64; count += 1) {
      frame(1000 / 64);
      seen.add(clock());
    }
    expect(pictures.length - drawn).toBe(64);
    expect([seen.size >= 4, seen.size <= 6]).toEqual([true, true]);
    pass(16);
    press('⏸ Pause');
    expect(clock()).toBe('時刻 0.25 周期'); // 止めたら、すぐに書き直す
    frame();
    expect([isBooked(), isShowing({ ...FRONT, tick: 16 }), button('▶ Run').textContent]).toEqual([false, true, '▶ Run']);
    press('◀ Step Back');
    frame();
    expect([clock(), isShowing(FRONT)]).toEqual(['時刻 0.00 周期', true]);
  });

  it('動いている間は、押せば止まるので、Step Back をいつでも押せる。動き始めた直後も、始まりと同じ状態に戻ったコマでも（1D-02）', () => {
    show();
    expect(isOff('◀ Step Back')).toBe(true);
    press('▶ Run');
    const back = button('◀ Step Back');
    for (let count = 0; count < 130; count += 1) {
      expect(back.getAttribute('aria-disabled'), `${count} コマめ`).toBeNull();
      frame(1000 / 64);
    }
    press('⏸ Pause');
    press('Reset');
    frame();
    press('▶ Run');
    pass(2); // 1 目盛り。文字の書き直しより前
    press('◀ Step Back');
    expect([clock(), button('▶ Run').textContent, isOff('◀ Step Back')]).toEqual(['時刻 0.00 周期', '▶ Run', false]); // Reset の記録が残る
  });

  it('切り替えが終わったコマで、押せるボタンと 1 区間が替わる。文字の書き直しを待たない（1D-02）', () => {
    show();
    choose('switch-1');
    press('切り替え');
    let state = SWITCH;
    while (advance(state, 64).switching !== null) {
      press('Step ▶');
      state = advance(state, 64);
    }
    const [whole, small, values, time] = [button('1 周期'), button('1/16 周期'), region('詳しい値'), region('操作').querySelector('p.ml-auto')!];
    const seen = (): readonly unknown[] => [whole.getAttribute('aria-disabled') === 'true', small.getAttribute('aria-pressed') === 'true', values.textContent.includes('いまは、切り替えの途中'), time.textContent.startsWith('時刻')];
    press('▶ Run');
    frame();
    while (state.switching !== null) {
      expect(seen()).toEqual([false, false, true, false]);
      state = advance(state, 1);
      frame(1000 / 64);
    }
    expect(seen()).toEqual([true, true, false, true]);
    press('⏸ Pause');
  });

  it('描き替えをはさまずに止めて、また動かしても、止めていた時間の分は進まない（1D-04）', () => {
    show();
    press('▶ Run');
    pass(1 + 6);
    press('⏸ Pause');
    press('▶ Run');
    frame(100);
    press('⏸ Pause');
    expect(clock()).toBe('時刻 0.09 周期');
    press('▶ Run');
    pass(1 + 6);
    press('⏸ Pause');
    expect(clock()).toBe('時刻 0.19 周期');
  });

  it('Step は 1 区間。「素子を足す」では「1 個から」が出て、Step で 1 つずつ増え、全部で押せなくなる', () => {
    show();
    press('Step ▶');
    expect(clock()).toBe('時刻 0.06 周期');
    expect(screen.queryByRole('button', { name: '1 個から' })).toBeNull();
    press('素子を足す');
    press('1 個から');
    expect([written('出す素子'), isOff('1 個から'), whyOf('1 個から').includes('1 個だけ')]).toEqual(['1/8', true, true]);
    for (let active = 2; active <= 8; active += 1) {
      press('Step ▶');
      expect(written('出す素子')).toBe(`${active}/8`);
    }
    expect(isOff('Step ▶')).toBe(true);
    press('Reset');
    expect([written('出す素子'), clock()]).toEqual(['8/8', '時刻 0.00 周期']);
    press('◀ Step Back');
    expect(clock()).toBe('時刻 0.06 周期');
  });

  it('速さを替えると、同じ時間に進む長さが変わる', () => {
    show();
    press('1/4');
    press('▶ Run');
    pass(1 + 32);
    press('⏸ Pause');
    expect([clock(), isPressed('1/4'), isPressed('1')]).toEqual(['時刻 0.13 周期', true, false]);
  });

  it('実験を選ぶと、その初めの状態で止まる。切り替えの実験では、1 区間が「1 周期」で、時刻は切り替えからの長さになる', () => {
    show();
    press('▶ Run');
    pass(20);
    choose('switch-1');
    frame();
    expect([clock(), isBooked(), isPressed('1 周期'), isShowing(SWITCH)]).toEqual(['切り替えから 0.00 周期', false, true, true]);
    for (let count = 0; count < 3; count += 1) press('Step ▶');
    frame();
    expect([clock(), isShowing(advance(SWITCH, 192))]).toEqual(['切り替えから 3.00 周期', true]);
  });

  it('ページを離れると止まり、戻っても動き出さない（4.4）', () => {
    show();
    press('▶ Run');
    pass(10);
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    fireEvent(document, new Event('visibilitychange'));
    expect(button('▶ Run').textContent).toBe('▶ Run');
    hidden.mockReturnValue('visible');
    fireEvent(document, new Event('visibilitychange'));
    pass(3);
    expect([isBooked(), clock()]).toEqual([false, '時刻 0.14 周期']);
  });
});

describe('スライダー（DEF-02、UI-03、AD-25）', () => {
  it('目標の角度と位相差は、操作していないほうを、計算した値で薄く出す', () => {
    show();
    slide('目標の角度', 30);
    expect([written('目標の角度'), written('位相差'), slider('位相差').value]).toEqual(['+30°', '+90°', '90']);
    const isFaint = (name: string): boolean => slider(name).nextElementSibling!.classList.contains('text-muted');
    expect([isFaint('目標の角度'), isFaint('位相差')]).toEqual([false, true]);
    slide('位相差', -45);
    expect([written('目標の角度'), slider('目標の角度').value, written('位相差'), isFaint('目標の角度'), isFaint('位相差')]).toEqual(['−14.5°', '-14', '−45°', true, false]);
    slide('間隔', 0.25);
    slide('位相差', 180);
    expect([written('目標の角度'), spoken('間隔'), meters()['ビームの向き']]).toEqual(['無し', '0.25 波長', '無し']); // そろう向きが無い
  });

  it('範囲と刻みは、DEF-01 のとおり。出す素子の上限は、素子の数に合わせて変わる', () => {
    show();
    const rangeOf = (name: string): string[] => [slider(name).min, slider(name).max, slider(name).step];
    expect(['目標の角度', '位相差', '間隔', '素子の数', '出す素子'].map(rangeOf)).toEqual([['-60', '60', '1'], ['-180', '180', '1'], ['0.25', '1.5', '0.01'], ['2', '12', '1'], ['1', '8', '1']]);
    slide('素子の数', 5);
    expect([slider('出す素子').max, written('出す素子')]).toEqual(['5', '5/5']);
  });

  it('動きながらドラッグしても、絵と計測とスライダーが、同じ状態から描かれる（UI-03）', () => {
    show();
    press('▶ Run');
    pass(1 + 8);
    hold('位相差');
    for (const [index, phase] of [10, 40, 90].entries()) {
      const drawn = pictures.length;
      slide('位相差', phase - 1);
      slide('位相差', phase); // 1 回の描き替えの間に 2 回動いても、描くのは最後だけ
      frame(1000 / 64);
      const state: State = { ...FRONT, setting: { ...FRONT.setting, steer: { by: 'phase', phase } }, tick: 9 + index };
      expect([pictures.length - drawn, isShowing(state)]).toEqual([1, true]);
      expect([meters()['位相差'], written('位相差')]).toEqual([`+${phase}°`, `+${phase}°`]);
    }
    release();
    pass(5);
    press('⏸ Pause');
    for (const [phase, time] of [['+90°', '0.17'], ['0°', '0.13']] as const) {
      press('◀ Step Back');
      expect([written('位相差'), clock()]).toEqual([phase, `時刻 ${time} 周期`]);
    }
  });

  it('2 本めの指で動かしても、つまみは元の所に戻る。先の指を離しても、押し直すまで効かない', () => {
    show();
    hold('素子の数', 1);
    slide('素子の数', 4);
    hold('間隔', 2);
    slide('間隔', 0.9);
    expect([slider('間隔').value, written('間隔')]).toEqual(['0.5', '0.50']);
    release(1);
    slide('間隔', 0.9);
    expect(slider('間隔').value).toBe('0.5');
    release(2);
    hold('間隔', 3);
    slide('間隔', 0.9);
    expect(slider('間隔').value).toBe('0.9');
  });

  /** ドラッグが終わるきっかけ（4.4）と、その後で値を変えたときの、値と、Step Back で戻る値の並び */
  const ENDS: readonly (readonly [string, () => void, value: string, back: readonly string[]])[] = [
    ['離したとき', () => release(), '0.80', ['0.70', '0.50']],
    ['pointercancel', () => void fireEvent.pointerCancel(document.body, { pointerId: 1 }), '0.80', ['0.70', '0.50']],
    ['つかみを失ったとき', () => void fireEvent.lostPointerCapture(slider('間隔'), { pointerId: 1 }), '0.80', ['0.70', '0.50']],
    ['フォーカスが外れたとき', () => void fireEvent.blur(slider('間隔')), '0.80', ['0.70', '0.50']],
    ['ページが隠れたとき', () => void fireEvent(window, new Event('pagehide')), '0.70', ['0.50']], // 押し直すまで効かない
    ['ほかの操作をしたとき', () => press('Step ▶'), '0.70', ['0.70', '0.50']],
  ];
  it.each(ENDS)('%s、ドラッグは終わる', (_, end, value, back) => {
    show();
    hold('間隔');
    slide('間隔', 0.6);
    slide('間隔', 0.7);
    end();
    slide('間隔', 0.8);
    expect(written('間隔')).toBe(value);
    const seen: string[] = [];
    while (!isOff('◀ Step Back')) {
      press('◀ Step Back');
      seen.push(written('間隔'));
    }
    expect(seen).toEqual(back);
  });

  it('別の指を離しても、右のボタンで押しても、ドラッグは変わらない', () => {
    show();
    hold('間隔', 1);
    slide('間隔', 0.6);
    release(9);
    slide('間隔', 0.7);
    press('◀ Step Back');
    expect(written('間隔')).toBe('0.50');
    release(1);
    fireEvent.pointerDown(slider('間隔'), { button: 2, pointerId: 4 });
    for (const value of [0.6, 0.7]) slide('間隔', value); // 押していないので、1 回ずつが 1 件
    press('◀ Step Back');
    expect(written('間隔')).toBe('0.60');
  });

  /** 同じスライダーを、2 つで同時に押さえる（1D-01）。[押さえる, 離す] の組 */
  const arrow = (type: 'keyDown' | 'keyUp', key = 'ArrowRight'): void => void fireEvent[type](slider('目標の角度'), { key });
  const HOLDS: Readonly<Record<string, readonly [take: () => void, leave: () => void]>> = {
    マウス: [() => hold('目標の角度', 1), () => release(1)],
    別の指: [() => hold('目標の角度', 2), () => release(2)],
    キー: [() => arrow('keyDown'), () => arrow('keyUp')],
    別のキー: [() => arrow('keyDown', 'ArrowUp'), () => arrow('keyUp', 'ArrowUp')],
  };
  const names = Object.keys(HOLDS);
  it.each(names.flatMap((first) => names.filter((second) => second !== first).map((second) => [first, second] as const)))('%sで押さえている間に、%sで押して離しても、全部で 1 件', (first, second) => {
    for (const isFirstLast of [true, false]) {
      show();
      HOLDS[first]![0]();
      slide('目標の角度', 10);
      HOLDS[second]![0]();
      slide('目標の角度', 11);
      HOLDS[isFirstLast ? second : first]![1]();
      for (const value of [20, 30]) slide('目標の角度', value);
      HOLDS[isFirstLast ? first : second]![1]();
      slide('目標の角度', 40); // 全部離したので、別の 1 件
      const back = [0, 1].map(() => {
        press('◀ Step Back');
        return written('目標の角度');
      });
      expect([back, isOff('◀ Step Back')]).toEqual([['+30°', '0°'], true]);
      cleanup();
    }
  });

  it('ほかの指がつかみを失っても、終わらない。離したことが届かないまま押し直したら、別の 1 件になる（1D-01）', () => {
    show();
    hold('間隔', 1);
    slide('間隔', 0.6);
    fireEvent.lostPointerCapture(slider('間隔'), { pointerId: 9 });
    slide('間隔', 0.7);
    hold('間隔', 1); // 窓の外で離して、もう一度押した
    slide('間隔', 0.8);
    release(1);
    const back = [0, 1].map(() => {
      press('◀ Step Back');
      return written('間隔');
    });
    expect([back, isOff('◀ Step Back')]).toEqual([['0.70', '0.50'], true]);
  });

  it('キーを押したままフォーカスが外れたら、そのキーは忘れる。次のドラッグは、離したら終わる（1D-01）', () => {
    show();
    arrow('keyDown');
    slide('目標の角度', 1);
    fireEvent.blur(slider('目標の角度')); // キーを離した知らせは、ほかの所に届く
    for (const value of [10, 20]) {
      hold('目標の角度');
      slide('目標の角度', value);
      release();
    }
    slide('目標の角度', 30); // 押しもキーも無いので、これだけで 1 件
    const back = [0, 1, 2, 3].map(() => {
      press('◀ Step Back');
      return written('目標の角度');
    });
    expect([back, isOff('◀ Step Back')]).toEqual([['+20°', '+10°', '+1°', '0°'], true]);
  });

  it.each(['pagehide', 'visibilitychange'] as const)('押したままページが隠れたら、押し直すまで効かない。その後のドラッグは、別々の 1 件になる（1F-01、%s）', (by) => {
    show();
    hold('目標の角度', 2);
    arrow('keyDown');
    slide('目標の角度', 10);
    leave(by); // 指もキーも、離したことが届かない
    slide('目標の角度', 15);
    expect(written('目標の角度')).toBe('+10°');
    for (const [pointerId, value] of [[3, 20], [4, 30]] as const) {
      hold('目標の角度', pointerId);
      slide('目標の角度', value);
      release(pointerId);
    }
    slide('目標の角度', 40); // 押しもキーも無いので、これだけで 1 件
    const back = [0, 1, 2, 3].map(() => {
      press('◀ Step Back');
      return written('目標の角度');
    });
    expect([back, isOff('◀ Step Back')]).toEqual([['+30°', '+20°', '+10°', '0°'], true]);
  });

  it('隠れている間も押さえていて、後から離したことが届いても、次のドラッグは変わらない（1F-01）', () => {
    show();
    hold('目標の角度', 2);
    slide('目標の角度', 10);
    leave('visibilitychange');
    hold('目標の角度', 3);
    slide('目標の角度', 20);
    release(2);
    slide('目標の角度', 25);
    arrow('keyDown'); // 隠れた後に押したものは、また別々に覚える
    arrow('keyUp');
    slide('目標の角度', 30);
    release(3);
    press('◀ Step Back');
    expect(written('目標の角度')).toBe('+10°');
    // 押し直さずに離しただけなら、キーでも読み上げソフトでも、また動かせる
    hold('間隔', 5);
    slide('間隔', 0.6);
    leave('visibilitychange');
    release(5);
    slide('間隔', 0.7);
    expect(written('間隔')).toBe('0.70');
  });

  it('Cmd を押している間に離したキーの知らせは、届かない。Cmd を離したら、キーも離したとみなす（1D-01）', () => {
    show();
    arrow('keyDown', 'Meta');
    arrow('keyDown');
    slide('目標の角度', 1);
    arrow('keyUp', 'Meta');
    for (const value of [10, 20]) {
      hold('目標の角度');
      slide('目標の角度', value);
      release();
    }
    fireEvent.keyDown(slider('目標の角度'), { key: 'ArrowRight', repeat: true }); // まだ押し続けていれば、そこから別の 1 件
    for (const value of [21, 22]) slide('目標の角度', value);
    arrow('keyUp');
    const back = [0, 1, 2, 3].map(() => {
      press('◀ Step Back');
      return written('目標の角度');
    });
    expect([back, isOff('◀ Step Back')]).toEqual([['+20°', '+10°', '+1°', '0°'], true]);
    // マウスで動かしている途中なら、そのドラッグは続く
    hold('目標の角度');
    slide('目標の角度', 5);
    arrow('keyDown');
    arrow('keyUp', 'Meta');
    slide('目標の角度', 6);
    release();
    press('◀ Step Back');
    expect(written('目標の角度')).toBe('0°');
  });

  it('キーを押し続けた分は 1 件。離して押し直すと、別の 1 件（UI-12）', () => {
    show();
    const input = slider('目標の角度');
    const key = (repeat: boolean): void => void fireEvent.keyDown(input, { key: 'ArrowRight', repeat });
    key(false);
    slide('目標の角度', 1);
    for (const value of [2, 3, 4]) {
      key(true);
      slide('目標の角度', value);
    }
    fireEvent.keyUp(input, { key: 'ArrowRight' });
    key(false);
    slide('目標の角度', 5);
    fireEvent.keyUp(input, { key: 'ArrowRight' });
    fireEvent.keyDown(input, { key: 'Tab' }); // 値を変えないキーは、何もしない
    const back = [0, 1].map(() => {
      press('◀ Step Back');
      return written('目標の角度');
    });
    expect([back, isOff('◀ Step Back')]).toEqual([['+4°', '0°'], true]);
  });
});

describe('波の図（UI-05・07）', () => {
  it('「平均の強さ」に替えると、絵と、図の下の説明が替わる。状態と記録は変わらない', () => {
    show();
    const note = (): string => region('波の図').querySelector('.figure-note')!.textContent;
    expect(['山の頂上', '戻しています', 'いちばん濃い色で止めます', '裏側にも同じ波'].every((each) => note().includes(each))).toBe(true);
    press('平均の強さ');
    expect([isShowing(FRONT, 'mean'), isPressed('平均の強さ'), isOff('◀ Step Back')]).toEqual([true, true, true]);
    expect(['振れ幅', '続くとしたときの平均', '戻しています', 'いちばん明るい色で止めます', '裏側にも同じ波'].every((each) => note().includes(each))).toBe(true);
  });

  it('切り替えの点線は、止まっている間だけ出る（AD-19）', () => {
    show();
    expect(parts('front')).toEqual([]);
    choose('switch-1');
    press('Step ▶');
    frame();
    expect([parts('front').length, figure().textContent.includes('新しい波の先')]).toEqual([1, true]);
    press('▶ Run');
    pass(20);
    expect([parts('front').length, figure().textContent.includes('新しい波の先')]).toEqual([0, false]);
    press('⏸ Pause');
    frame();
    expect(parts('front')).toHaveLength(1);
  });

  it('素子の数だけダイヤルが並び、出している分だけ針がある。見る向きの線は、ビームの向きに付いていく', () => {
    show();
    const lineTo = (): number[] => parts('look')[0]!.getAttribute('d')!.match(/[\d.]+/g)!.map(Number);
    expect([parts('dial').length, parts('needle').length]).toEqual([8, 8]);
    const [x0, y0, x1, y1] = lineTo() as [number, number, number, number];
    expect([x0 === x1, y1 < y0]).toEqual([true, true]);
    slide('目標の角度', 30);
    slide('出す素子', 3);
    frame();
    expect(parts('needle')).toHaveLength(3);
    const [x2, y2, x3, y3] = lineTo() as [number, number, number, number];
    expect((x3 - x2) / (y2 - y3)).toBeCloseTo(Math.tan(Math.PI / 6), 2);
  });

  it('図の読み上げの名前に、いまのビームの向きが入る（UI-12）', () => {
    show();
    expect(figure().getAttribute('aria-label')).toBe('波の図。ビームの向き 0°');
    choose('cancel-1');
    frame(); // 名前も、図と同じ描き替えのときに替わる
    expect(figure().getAttribute('aria-label')).toBe('波の図。ビームの向き −90° と +90°');
    slide('出す素子', 1);
    frame();
    expect(figure().getAttribute('aria-label')).toBe('波の図。ビームは無し');
  });
});

describe('計測（UI-09、PHY-03・04・08）', () => {
  /** 画面の文を使わずに、エンジンの読み出しから書く */
  const minus = (text: string): string => text.replace('-', '−');
  const tilt = (value: number): string => minus(`${value > 0 ? '+' : ''}${Number.isInteger(value) ? value : value.toFixed(1)}°`);

  it.each(EXPERIMENTS)('$id: 6 つの値が、エンジンの読み出しと同じ', ({ id, state }) => {
    show();
    choose(id);
    const { before, now } = emissionsOf(state);
    const all = [before, now].flatMap((each) => (each === null ? [] : [readingOf(each)]));
    const last = all.at(-1)!;
    // 「正面を消す」は 0° を見て始まる（UI-15）。消えるので「ほぼ 0」。「サイドローブを弱める」は 21°
    const isCancel = id === 'cancel-1';
    const strengthAt = (angle: number): string => `${decibelsOf(arrowsAt(now, angle).strength).toFixed(1)} dB`;
    expect(meters()).toEqual({
      ビームの向き: all.map(({ main }) => main.map(tilt).join(' と ')).join(' → '),
      位相差: all.map(({ phase }) => tilt(phase)).join(' → '),
      ビームの幅: all.map(({ width }) => (width === null ? '決まらない' : `${width.toFixed(1)}°`)).join(' → '),
      サイドローブ: last.side === null ? '無し' : minus(`${decibelsOf(last.side.strength).toFixed(1)} dB`),
      別の向きのビーム: { none: '無し', spilling: '端に出かかっている', appears: 'ある' }[last.grating],
      見る向きの強さ: isCancel ? 'ほぼ 0' : minus(strengthAt(id === 'taper-1' ? 21 : state.setting.steer.by === 'angle' ? state.setting.steer.angle : NaN)),
    });
    if (isCancel) {
      expect(arrowsAt(now, 0).strength).toBeLessThan(1e-20);
      slide('見る向き', 90);
      expect(meters()['見る向きの強さ']).toBe(strengthAt(90));
    }
  });

  it('値の例が、要件 7.1 の結末と合う', () => {
    show();
    choose('switch-1');
    expect(Object.values(meters())).toEqual(['0° → +30°', '0° → +90°', '12.8° → 14.8°', '−12.8 dB', '無し', '0.0 dB']);
    choose('wide-1');
    expect(Object.values(meters()).slice(0, 5)).toEqual(['0°', '0°', '10.9°', '−11.3 dB', 'ある']);
    choose('cancel-1');
    expect(Object.values(meters())).toEqual(['−90° と +90°', '+180°', '決まらない', '無し', 'ある', 'ほぼ 0']);
  });

  it('ビームが無いとき、0 の向きを見ていれば「ほぼ 0」。出している素子が 1 個でも書ける', () => {
    show();
    for (const [name, value] of [['素子の数', 4], ['間隔', 0.25], ['位相差', 180]] as const) slide(name, value);
    expect(meters()).toMatchObject({ ビームの向き: '無し', ビームの幅: '決まらない', 見る向きの強さ: 'ほぼ 0' });
    slide('出す素子', 1);
    expect(meters()).toMatchObject({ ビームの向き: '無し', ビームの幅: '決まらない', サイドローブ: '無し', 見る向きの強さ: '−12.0 dB' });
    slide('間隔', 0.6);
    slide('素子の数', 8);
    slide('出す素子', 8);
    slide('目標の角度', 40);
    expect(readingOf(emissionsOf({ ...FRONT, setting: { elements: 8, spacing: 0.6, steer: { by: 'angle', angle: 40 } } }).now).grating).toBe('spilling');
    expect(meters()['別の向きのビーム']).toBe('端に出かかっている');
  });

  it('素子を一部だけ出している間は、別の向きのビームが「全部出したとき」の値だと断る（PHY-04、1C-01）', () => {
    show();
    const grating = (): string | undefined => meters()['別の向きのビーム'];
    slide('間隔', 1.2);
    expect(grating()).toBe('ある');
    slide('出す素子', 1);
    expect(meters()).toMatchObject({ ビームの向き: '無し', 別の向きのビーム: '全部出すと、ある' });
    slide('間隔', 0.66);
    slide('目標の角度', 30);
    for (const active of [1, 3]) {
      slide('出す素子', active);
      expect([grating(), region('詳しい値').textContent.includes('端に出かかっている強さ全部出すと、−90°　−0.1 dB')]).toEqual(['全部出すと、端に出かかっている', true]);
    }
    slide('出す素子', 8);
    expect([grating(), region('詳しい値').textContent.includes('端に出かかっている強さ−90°　−0.1 dB')]).toEqual(['端に出かかっている', true]);
    slide('間隔', 0.5);
    slide('出す素子', 7);
    expect(grating()).toBe('全部出すと、無し');
    press('English');
    expect([meters('Meters')['Beams elsewhere'], region('Details').textContent.includes('Strength edging innone, if all send')]).toEqual(['none, if all send', true]);
  });

  it('そろう向きが無いのに端に出かかっているのは、ビームそのもの。別のビームとは呼ばない（1C-01）', () => {
    show();
    slide('間隔', 0.49);
    slide('位相差', 180);
    expect([meters()['ビームの向き'], meters()['端のビーム'], meters()['別の向きのビーム']]).toEqual(['無し', '出かかっている', undefined]);
    slide('出す素子', 1);
    expect(meters()['端のビーム']).toBe('全部出すと、出かかっている');
    slide('間隔', 0.25);
    expect([meters()['端のビーム'], meters()['別の向きのビーム']]).toEqual([undefined, '全部出すと、無し']);
  });

  it('切り替えの前後と、2 つの向きの間で折り返せる。数は、途中で折れない（1E-04）', () => {
    show();
    slide('間隔', 1.5);
    slide('位相差', 180);
    press('切り替え');
    slide('切り替える先の角度', 30);
    press('切り替えて動かす');
    press('⏸ Pause');
    const cell = within(region('計測')).getByText('ビームの向き').nextElementSibling!;
    expect(cell.textContent).toBe('−19.5° と +19.5° → +30°');
    expect([...cell.childNodes].map((node) => [node.textContent, (node as Element).className ?? null])).toEqual([['−19.5° と', 'whitespace-nowrap'], [' ', null], ['+19.5° →', 'whitespace-nowrap'], [' ', null], ['+30°', 'whitespace-nowrap']]);
  });

  it('切り替えが終わると、後の値だけになる', () => {
    show();
    choose('switch-1');
    press('▶ Run');
    pass(400, 100);
    press('⏸ Pause');
    expect(Object.values(meters()).slice(0, 3)).toEqual(['+30°', '+90°', '14.8°']);
    expect([clock().startsWith('時刻'), isPressed('1/16 周期'), isOff('1 周期')]).toEqual([true, true, true]);
    expect(switchTo(FRONT, SWITCH.setting.steer)).toEqual(SWITCH);
  });
});
