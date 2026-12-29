import { type PointerEvent, useRef } from 'react';
import { angleFrom, type Point } from '../model/plot';
import { useLeave } from './use-leave';

interface PickHandlers {
  readonly onPointerDown: (event: PointerEvent) => void;
  readonly onPointerMove: (event: PointerEvent) => void;
  readonly onPointerUp: (event: PointerEvent) => void;
  readonly onPointerCancel: (event: PointerEvent) => void;
  readonly onLostPointerCapture: (event: PointerEvent) => void;
}

/**
 * 図の中を押して、origin から見た向きを選ぶ（UI-04、docs/architecture.md 4.6・4.7）。押したまま動かしてもよい。
 * 指で触れたときは、ページを送るつもりかもしれないので、離すか、横に動かすまで選ばない（縦に動かすと、ブラウザーが取り消す）。
 */
export function usePick(origin: Point, onPick: (angle: number) => void): PickHandlers {
  /** 押している指かマウスの番号 */
  const held = useRef<number | null>(null);
  useLeave(() => void (held.current = null));
  const placeIn = ({ currentTarget, clientX, clientY }: PointerEvent): Point => {
    const { left, top } = currentTarget.getBoundingClientRect();
    return { x: clientX - left, y: clientY - top };
  };
  const pick = (event: PointerEvent): void => onPick(angleFrom(origin, placeIn(event)));
  const end = ({ pointerId }: PointerEvent): void => {
    if (held.current === pointerId) held.current = null;
  };
  return {
    onPointerDown(event) {
      if (held.current !== null || event.button !== 0 || placeIn(event).y > origin.y) return; // 素子の並びより下は、図の外
      held.current = event.pointerId;
      event.currentTarget.setPointerCapture(event.pointerId); // 図の外まで動かしても、続ける
      if (event.pointerType !== 'touch') pick(event);
    },
    onPointerMove(event) {
      if (held.current === event.pointerId) pick(event);
    },
    onPointerUp(event) {
      if (held.current === event.pointerId && event.pointerType === 'touch') pick(event);
      end(event);
    },
    onPointerCancel: end,
    onLostPointerCapture: end,
  };
}
