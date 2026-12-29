import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { State } from '../../src/engine';
import type { Show } from '../../src/share/view';
import { gazeAt, TURN } from '../../src/ui/model/gaze';
import { createPainter } from '../../src/ui/model/paint';
import { button, clock, isOff, isPressed, meters, pass, press, show, slide, written } from './page';
import { frame, isBooked, pictures } from './setup';

// 眺める（UI-11、設計書 4.12）。奥の操作に移れないことと、消える・出る見た目は、本物のブラウザーで確かめる

const OPEN = '⛶ 眺める';
const dialog = (): HTMLDialogElement => screen.getByRole<HTMLDialogElement>('dialog', { name: '眺める' });
const back = (): HTMLElement => within(dialog()).getByRole('button', { name: '戻る（Esc）' });
const isGone = (): boolean => screen.queryByRole('dialog') === null;
const beam = (): string => dialog().querySelector('p')!.textContent;
const isFaded = (): boolean => dialog().querySelector('[data-part="notes"]')!.classList.contains('opacity-0');
const painter = createPainter(540, 400);
const isShowing = (state: State, how: Show = 'wave'): boolean => {
  painter.paint(state, how);
  return pictures.at(-1)!.every((value, index) => value === painter.pixels[index]);
};
/** ページが隠れたか、見えたことを伝える */
const turn = (visibility: DocumentVisibilityState): void => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(visibility);
  fireEvent(document, new Event('visibilitychange'));
};
/** 端末の「視差効果を減らす」。途中で替えられる */
let calm: { matches: boolean; tell: () => void };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const watchers = new Set<() => void>();
  calm = { matches: false, tell: () => act(() => watchers.forEach((each) => each())) };
  vi.stubGlobal('matchMedia', (query: string) => {
    expect(query).toBe('(prefers-reduced-motion: reduce)');
    return { get matches() { return calm.matches; }, addEventListener: (_: string, tell: () => void) => watchers.add(tell), removeEventListener: (_: string, tell: () => void) => watchers.delete(tell) };
  });
});
afterEach(() => void vi.useRealTimers());

describe('眺める（UI-11）', () => {
  it('窓いっぱいのダイアログで開く。−30° → 30° の始まりから動き、向きを左上に書く', () => {
    show();
    press(OPEN);
    expect([dialog().open, document.activeElement === dialog(), beam(), isShowing(gazeAt(0))]).toEqual([true, true, 'ビームの向き −30° → +30°', true]);
    pass(1 + 40);
    expect([isShowing(gazeAt(40)), within(dialog()).getByRole('img').getAttribute('aria-label')]).toEqual([true, '波の図。ビームの向き −30° → +30°']);
    pass(Math.ceil((26 * 64 - 40) / 6.4), 100);
    expect(beam()).toBe('ビームの向き +30°');
    pass(Math.ceil((TURN - 26 * 64) / 6.4), 100);
    expect(beam()).toBe('ビームの向き +30° → −20°');
    fireEvent.click(back());
  });

  it('速さと見せ方は、入る前に選んでいたもの。「視差効果を減らす」なら「平均の強さ」で、途中で替えてもすぐに従う', () => {
    show();
    press('1/4');
    press(OPEN);
    pass(1 + 64);
    expect(isShowing(gazeAt(16))).toBe(true);
    calm.matches = true;
    calm.tell();
    expect(isShowing(gazeAt(16), 'mean')).toBe(true);
    calm.matches = false;
    calm.tell();
    expect(isShowing(gazeAt(16))).toBe(true);
    fireEvent.click(back());
    press('平均の強さ');
    press(OPEN);
    expect(isShowing(gazeAt(0), 'mean')).toBe(true); // 前に眺めた続きではなく、初めから
    fireEvent.click(back());
  });

  const WAYS: readonly (readonly [string, () => void])[] = [
    ['「戻る」', () => void fireEvent.click(back())],
    ['Esc', () => void fireEvent(dialog(), new Event('cancel', { cancelable: true }))],
  ];
  it.each(WAYS)('%sで終えると、入る前の状態・記録・見え方に戻り、止まっている。フォーカスは「眺める」のボタンに戻る', (_, leave) => {
    show();
    slide('間隔', 0.7);
    slide('見る向き', 12);
    press('素子ごと');
    press('▶ Run');
    pass(1 + 16);
    press(OPEN);
    pass(100);
    leave();
    expect([isGone(), document.activeElement === button(OPEN), clock(), button('▶ Run').textContent, written('間隔'), written('見る向き'), isPressed('素子ごと'), isPressed('波')]).toEqual([true, true, '時刻 0.25 周期', '▶ Run', '0.70', '+12°', true, true]);
    pass(5);
    expect([isBooked(), clock(), meters()['位相差']]).toEqual([false, '時刻 0.25 周期', '0°']);
    press('◀ Step Back');
    press('◀ Step Back');
    expect([written('間隔'), isOff('◀ Step Back')]).toEqual(['0.50', true]);
  });

  it('ページが隠れると止まり、また見えたら続きから動く。隠れていた時間の分は進まない', () => {
    show();
    press(OPEN);
    pass(1 + 10);
    turn('hidden');
    frame(5000); // 奥の画面が、止まったことを 1 回だけ描く
    expect([isBooked(), isShowing(gazeAt(10))]).toEqual([false, true]);
    turn('visible');
    frame(90); // 見えてから、初めの描き替えまで
    expect(isShowing(gazeAt(10))).toBe(true);
    pass(5);
    expect(isShowing(gazeAt(15))).toBe(true);
    fireEvent.click(back());
  });

  it('3 秒さわらなければ、文字と「戻る」が消える。動かすか、押すか、キーを押すと出る。「戻る」にフォーカスがある間は消えない', () => {
    show();
    press(OPEN);
    const wait = (milliseconds: number): void => act(() => void vi.advanceTimersByTime(milliseconds));
    wait(2900);
    expect(isFaded()).toBe(false);
    wait(200);
    expect([isFaded(), back().classList.contains('pointer-events-auto')]).toEqual([true, false]);
    for (const touch of [() => fireEvent.pointerMove(dialog()), () => fireEvent.pointerDown(dialog()), () => fireEvent.keyDown(dialog(), { key: 'Shift' })]) {
      touch();
      expect(isFaded()).toBe(false);
      wait(2900);
      touch(); // そこから、また 3 秒
      wait(2900);
      expect(isFaded()).toBe(false);
      wait(200);
      expect(isFaded()).toBe(true);
    }
    act(() => back().focus());
    wait(60_000);
    expect(isFaded()).toBe(false);
    act(() => back().blur());
    expect(isFaded()).toBe(true);
    // 指では、押してすぐに出した「戻る」に、クリックが届く。初めの 1 回は、出すだけにする
    for (const isLeft of [false, true]) {
      fireEvent.pointerDown(back());
      fireEvent.click(back(), { detail: 1 });
      expect(isGone()).toBe(isLeft);
    }
  });

  it('消えている間に、指やマウスで背景を押した後でも、キーボードの「戻る」は 1 回で効く（1D-03）', () => {
    show();
    press(OPEN);
    act(() => void vi.advanceTimersByTime(3100));
    expect(isFaded()).toBe(true);
    fireEvent.pointerDown(dialog());
    fireEvent.click(dialog(), { detail: 1 });
    act(() => back().focus());
    fireEvent.click(back(), { detail: 0 }); // キーと読み上げソフトから押すと、detail は 0
    expect(isGone()).toBe(true);
  });

  it('ボタンは、波の図を大きく見ているときだけ出る', () => {
    show();
    press('放射パターン');
    expect(screen.queryByRole('button', { name: OPEN })).toBeNull();
    press('波の図');
    expect(button(OPEN).getAttribute('aria-haspopup')).toBe('dialog');
  });
});
