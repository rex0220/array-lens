import type { ReactNode } from 'react';
import { usePick } from '../hooks/use-pick';
import { type Size, useSize } from '../hooks/use-size';
import type { Point } from '../model/plot';

interface StageProps {
  /** 読み上げの名前 */
  readonly name: string;
  /** 押して向きを選ぶときの、元になる点（ピクセル） */
  readonly originIn: (size: Size) => Point;
  /** 押した向きを受け取る。省くと、押せない（小さい図） */
  readonly onLook?: ((angle: number) => void) | undefined;
  /** 大きさが分かってから描く。隠れている間（狭い窓の、小さい図）は、何も描かず、計算もしない */
  readonly children: (size: Size) => ReactNode;
}

/** 図 1 つの置き場所。大きさを測り、押した向きを知らせる */
export function Stage({ name, originIn, onLook, children }: StageProps) {
  const [measured, measure] = useSize();
  const size = measured !== null && measured.width > 0 && measured.height > 0 ? measured : null;
  const pick = usePick(size === null ? { x: 0, y: 0 } : originIn(size), onLook ?? (() => {}));
  return (
    <div ref={measure} role="img" aria-label={name} className={`relative h-full min-h-0 overflow-hidden ${onLook === undefined ? '' : 'cursor-crosshair touch-pan-y select-none'}`} {...(onLook === undefined ? {} : pick)}>
      {size === null ? null : children(size)}
    </div>
  );
}
