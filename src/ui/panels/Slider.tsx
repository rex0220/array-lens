import { useEffect, useRef } from 'react';
import type { Range } from '../../engine';
import { useLeave } from '../hooks/use-leave';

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
  /** いまの設定では動かせないか。キーでも動かない。わけは、近くの文に書く（9.6） */
  readonly isBlocked?: boolean;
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
export function Slider({ label, range, value, written, spoken = written, isDerived = false, isBlocked = false, onHold, onSlide, onRelease, className = '' }: SliderProps) {
  /** 押さえているもの。指かマウスの番号と、キーの名前。マウスで動かしながら、キーを押すこともある */
  const held = useRef(new Set<number | string>());
  /** 押さえた後に、ページが隠れたか。離したことが、もう届かないかもしれない */
  const isDoubtful = useRef(false);
  useLeave(() => void (isDoubtful.current = true));
  /** 指やマウスを離すのを待つのをやめる。待っていなければ `null` */
  const waiting = useRef<AbortController | null>(null);
  useEffect(() => () => waiting.current?.abort(), []);
  const end = (): void => {
    waiting.current?.abort();
    waiting.current = null;
    held.current.clear();
    onRelease?.();
  };
  /** 1 つを離した。全部を離したら終わり */
  const lift = (one: number | string): void => {
    if (held.current.delete(one) && held.current.size === 0) end();
  };
  const press = (one: number | string): void => {
    if (isDoubtful.current) held.current.clear();
    isDoubtful.current = false;
    lift(one); // 離したことが届かないまま、もう一度押された
    held.current.add(one);
    onHold?.();
  };
  /** macOS では、Cmd を押している間に離したキーの知らせが届かないので、Cmd を離したときに、キーは全部離したとみなす */
  const liftKeys = (): void => [...held.current].filter((one) => typeof one === 'string').forEach(lift);
  const watch = (): void => {
    if (waiting.current !== null) return;
    const { signal } = (waiting.current = new AbortController());
    const up = ({ pointerId }: PointerEvent): void => lift(pointerId);
    addEventListener('pointerup', up, { signal });
    addEventListener('pointercancel', up, { signal });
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
        disabled={isBlocked}
        onPointerDown={({ button, pointerId }) => {
          if (button !== 0) return; // 右のボタンでは、つまみは動かない
          press(pointerId);
          watch();
        }}
        onLostPointerCapture={({ pointerId }) => lift(pointerId)}
        onKeyDown={({ key, repeat }) => {
          if (KEYS.has(key) && !(repeat && held.current.has(key))) press(key);
        }}
        onKeyUp={({ key }) => (key === 'Meta' ? liftKeys() : lift(key))}
        onBlur={end}
        onChange={({ target }) => onSlide(Number(target.value))}
        className="w-12 min-w-12 flex-1 accent-accent disabled:cursor-not-allowed"
      />
      {/* 読み上げは、つまみの aria-valuetext に任せる */}
      <span aria-hidden="true" className={`min-w-12.5 text-right font-mono text-[0.78rem] whitespace-nowrap tabular-nums ${isDerived ? 'text-muted' : 'font-semibold text-ink'}`}>
        {written}
      </span>
    </label>
  );
}
