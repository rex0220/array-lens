import { useEffect, useRef } from 'react';
import type { Range } from '../../engine';

/** 押すと、スライダーの値が変わるキー */
const KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End']);

interface SliderProps {
  readonly label: string;
  readonly range: Range;
  readonly value: number;
  /** 横に書く値 */
  readonly written: string;
  /** 読み上げる値。省くと `written` */
  readonly spoken?: string;
  /** 操作しているほうでなく、計算で決まる値か。薄く出す（DEF-02） */
  readonly isDerived?: boolean;
  readonly onSlide: (value: number) => void;
  /** 押したときと離したとき。1 回の操作としてまとめる要が無ければ、省く */
  readonly onHold?: () => void;
  readonly onRelease?: () => void;
  readonly className?: string;
}

/**
 * スライダー。押してから離すまでを知らせる（AD-25）。値を変えるかどうかは、受け取った側が決める。変えなければ、つまみは元の所に戻る。
 * 離したことは、欄の外で離しても分かるように、窓で待つ。
 */
export function Slider({ label, range, value, written, spoken = written, isDerived = false, onHold, onSlide, onRelease, className = '' }: SliderProps) {
  const keys = useRef(new Set<string>());
  /** 指やマウスを離すのを待つのをやめる。待っていなければ `null` */
  const waiting = useRef<AbortController | null>(null);
  useEffect(() => () => waiting.current?.abort(), []);
  const end = (): void => {
    waiting.current?.abort();
    waiting.current = null;
    keys.current.clear();
    onRelease?.();
  };
  const press = (pointer: number): void => {
    waiting.current?.abort();
    const { signal } = (waiting.current = new AbortController());
    const up = ({ pointerId }: PointerEvent): void => {
      if (pointerId === pointer) end();
    };
    addEventListener('pointerup', up, { signal });
    addEventListener('pointercancel', up, { signal });
    onHold?.();
  };
  return (
    <label className={`flex min-w-0 items-center gap-1.5 ${className}`}>
      <span className="shrink-0 text-xs whitespace-nowrap text-muted">{label}</span>
      <input
        type="range"
        min={range.min}
        max={range.max}
        step={range.step}
        value={value}
        aria-valuetext={spoken}
        onPointerDown={({ button, pointerId }) => {
          if (button === 0) press(pointerId); // 右のボタンでは、つまみは動かない
        }}
        onLostPointerCapture={end}
        onKeyDown={({ key, repeat }) => {
          if (!KEYS.has(key) || repeat) return;
          keys.current.add(key);
          onHold?.();
        }}
        onKeyUp={({ key }) => {
          if (keys.current.delete(key) && keys.current.size === 0) end();
        }}
        onBlur={end}
        onChange={({ target }) => onSlide(Number(target.value))}
        className="w-12 min-w-12 flex-1 accent-accent"
      />
      {/* 読み上げは、つまみの aria-valuetext に任せる */}
      <span aria-hidden="true" className={`min-w-12.5 text-right font-mono text-[0.78rem] whitespace-nowrap tabular-nums ${isDerived ? 'text-muted' : 'font-semibold text-ink'}`}>
        {written}
      </span>
    </label>
  );
}
