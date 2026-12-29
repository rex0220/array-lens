import { fireEvent, render, screen, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { vi } from 'vitest';
import type { ExperimentId } from '../../src/samples';
import { App } from '../../src/ui/App';
import { frame } from './setup';

// 画面全体を描いて、利用者と同じように動かす。名前は、読み上げの名前で探す。

export function show(): void {
  render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
export const button = (name: string): HTMLButtonElement => screen.getByRole('button', { name });
export const isOff = (name: string): boolean => button(name).getAttribute('aria-disabled') === 'true';
/** 押す。押せないボタンなら、間違いとして止める */
export function press(name: string): void {
  if (isOff(name)) throw new Error(`ボタン「${name}」を押せません`);
  fireEvent.click(button(name));
}
export const isPressed = (name: string): boolean => button(name).getAttribute('aria-pressed') === 'true';
/** 押せないわけ。読み上げでは、ボタンの説明になる */
export const whyOf = (name: string): string => document.getElementById(button(name).getAttribute('aria-describedby')!)!.textContent;

export const slider = (name: string): HTMLInputElement => screen.getByRole<HTMLInputElement>('slider', { name });
export const spoken = (name: string): string => slider(name).getAttribute('aria-valuetext')!;
/** スライダーの横に書いた値 */
export const written = (name: string): string => slider(name).nextElementSibling!.textContent;
/** 押さずに、値だけを変える */
export const slide = (name: string, value: number): void => void fireEvent.change(slider(name), { target: { value: String(value) } });
export const hold = (name: string, pointerId = 1): void => void fireEvent.pointerDown(slider(name), { button: 0, pointerId });
export const release = (pointerId = 1): void => void fireEvent.pointerUp(document.body, { pointerId });

/** ページが隠れて、また見えるようになる。その間に離した指やキーの知らせは、届かない */
export function leave(by: 'pagehide' | 'visibilitychange'): void {
  if (by === 'pagehide') return void fireEvent(window, new Event(by));
  const visibility = vi.spyOn(document, 'visibilityState', 'get');
  for (const each of ['hidden', 'visible'] as const) {
    visibility.mockReturnValue(each);
    fireEvent(document, new Event(by));
  }
}

export const choose = (experiment: ExperimentId): void => void fireEvent.change(screen.getByRole('combobox'), { target: { value: experiment } });
export const pass = (frames: number, milliseconds = 1000 / 64): void => {
  for (let count = 0; count < frames; count += 1) frame(milliseconds);
};

export const region = (name: string): HTMLElement => screen.getByRole('region', { name });
/** 計測の 6 つの値 */
export const meters = (title = '計測'): Readonly<Record<string, string>> => Object.fromEntries(within(region(title)).getAllByRole('term').map((term) => [term.textContent, term.nextElementSibling!.textContent]));
export const clock = (): string => within(region('操作')).getByText(/周期$/, { selector: 'p' }).textContent;
export const figure = (title = '波の図'): HTMLElement => within(region(title)).getByRole('img');
/** 図の中の、名前を付けた部分 */
export const parts = (name: string, title?: string): Element[] => [...figure(title).querySelectorAll(`[data-part="${name}"]`)];
