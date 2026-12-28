import { useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import type { State } from '../../engine';
import { createClock } from '../model/clock';
import { gazeAt } from '../model/gaze';

/** 「眺める」の、いまの状態（docs/architecture.md 4.12）。使っている間だけ動く。speed は、1 秒に動かす周期の数 */
export function useGaze(speed: number): State {
  const [ticks, setTicks] = useState(0);
  useEffect(() => {
    const clock = createClock();
    /** 予約した描き替え。無ければ `null` */
    let booked: number | null = null;
    let before: number | null = null;
    const draw = (now: number): void => {
      booked = requestAnimationFrame(draw);
      const passed = before === null ? 0 : clock.ticksFor(now - before, speed);
      before = now;
      if (passed > 0) flushSync(() => setTicks((count) => count + passed)); // この描き替えに間に合わせる
    };
    const stop = (): void => {
      if (booked !== null) cancelAnimationFrame(booked);
      booked = null;
      before = null; // 隠れていた時間の分は、進めない
    };
    const follow = (): void => {
      stop();
      if (document.visibilityState !== 'hidden') booked = requestAnimationFrame(draw);
    };
    follow();
    document.addEventListener('visibilitychange', follow);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', follow);
    };
  }, [speed]);
  return useMemo(() => gazeAt(ticks), [ticks]);
}
