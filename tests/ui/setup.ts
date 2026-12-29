import { act, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, expect, vi } from 'vitest';

// 画面を動かすテストの準備（docs/architecture.md 4.16）。時刻と描き替えは、テストが進める。
// 並び・見た目・フォーカスの動きは、ここでは分からないので、本物のブラウザーで確かめる。

/** 時刻（ミリ秒） */
let now = 0;
/** 予約された描き替え。取り消したものは消す */
const frames = new Map<number, FrameRequestCallback>();
let booked = 0;
/** 波の図に描いた絵の写し。古い順 */
export const pictures: Uint8ClampedArray[] = [];

/** 描き替えを 1 回進める */
export function frame(milliseconds = 16): void {
  now += milliseconds;
  const due = [...frames.values()];
  frames.clear();
  act(() => {
    for (const draw of due) draw(now);
  });
}
export const isBooked = (): boolean => frames.size > 0;

/** 本物のブラウザーは、`<dialog>` の close の出来事を、閉じた後の別の仕事として届ける。ためておき、`deliverClose` で届ける */
const closing: HTMLDialogElement[] = [];
export function deliverClose(): void {
  act(() => {
    for (const element of closing.splice(0)) element.dispatchEvent(new Event('close'));
  });
}

/** 図の欄の大きさ（ピクセル）。happy-dom は並べないので、決めて渡す */
const BOX = { left: 0, top: 0, width: 790, height: 640 };

// happy-dom は、`history.replaceState()` の後にも、遅れて `hashchange` を出す。本物のブラウザーは出さないので、止める。
// テストが出すのは、ふつうの `Event`
addEventListener('hashchange', (event) => {
  if (event instanceof HashChangeEvent) event.stopImmediatePropagation();
});

beforeEach(() => {
  now = 1000;
  frames.clear();
  pictures.length = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  localStorage.clear();
  vi.spyOn(navigator, 'language', 'get').mockReturnValue('ja'); // 名前は、日本語で探す
  vi.stubGlobal('requestAnimationFrame', (draw: FrameRequestCallback): number => {
    frames.set((booked += 1), draw);
    return booked;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number): void => void frames.delete(id));
  vi.stubGlobal('ImageData', class {
    constructor(readonly data: Uint8ClampedArray, readonly width: number, readonly height: number) {}
  });
  vi.stubGlobal('ResizeObserver', class {
    constructor(private readonly tell: () => void) {}
    observe(): void {
      this.tell();
    }
    disconnect(): void {}
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(BOX as DOMRect);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ putImageData: ({ data }: ImageData) => void pictures.push(data.slice()) } as unknown as null);
  vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(function (this: HTMLDialogElement) {
    if (!this.open) return;
    this.removeAttribute('open');
    closing.push(this);
  });
  vi.spyOn(console, 'error');
});

afterEach(() => {
  // 閉じた知らせが後から届いても、もう何も変わらない
  const now = (): readonly unknown[] => [document.querySelector('dialog'), document.activeElement];
  const before = now();
  deliverClose();
  expect(now()).toEqual(before);
  cleanup();
  expect(isBooked()).toBe(false); // 画面が消えたら、描き替えの予約も残らない
  // React の知らせ（鍵の重なりや、誤った入れ子など）が、1 つも無い
  expect(vi.mocked(console.error).mock.calls).toEqual([]);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
