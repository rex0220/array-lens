// 過ぎた時間を、進める目盛りにする（docs/architecture.md 4.4）。再生と「眺める」で使う。
import { TICKS_PER_PERIOD } from '../../engine';

/** 描き替えの間の上限（ミリ秒）。画面が長く固まった後に、大きく飛ばないようにする */
const LONGEST_FRAME = 100;

export interface Clock {
  /** 前の描き替えから過ぎた時間（ミリ秒）の分の目盛り。speed は、1 秒に動かす周期の数。1 に満たない端数は、次に回す */
  ticksFor(milliseconds: number, speed: number): number;
  /** 端数を捨てる */
  clear(): void;
}

export function createClock(): Clock {
  let rest = 0;
  return {
    ticksFor(milliseconds, speed) {
      const due = (Math.min(LONGEST_FRAME, Math.max(0, milliseconds)) / 1000) * TICKS_PER_PERIOD * speed + rest;
      const ticks = Math.floor(due);
      rest = due - ticks;
      return ticks;
    },
    clear: () => void (rest = 0),
  };
}
