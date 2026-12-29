import { useCallback, useEffect, useMemo, useReducer, useState, useSyncExternalStore } from 'react';
import { type Emissions, emissionsOf, type State } from '../../engine';
import type { ExperimentId } from '../../samples';
import { createPlayer, type Player } from '../model/player';

// ブラウザーの描き替えと、再生をつなぐ（docs/architecture.md 4.4）。
// 図は、描き替えのたびに、最後の状態だけを 1 回描く。文字と数字は、動いている間は 1 秒に 5 回まで、操作したときと、切り替えが終わったときは、すぐに書き直す。

/** 動いている間に、文字と数字を書き直す間隔（ミリ秒） */
const REFRESH_INTERVAL = 200;

/** 図に描くもの。描き替えのときにだけ替わるので、1 回の描き替えの間に、どの図も同じものを読む（UI-03） */
export interface Shown {
  readonly state: State;
  readonly isRunning: boolean;
}

export interface PlayerHandle {
  readonly player: Player;
  /** 操作する。文字とスライダーはすぐに、図は次の描き替えで書き直す */
  readonly act: (change: (player: Player) => void) => void;
  readonly watch: (tell: () => void) => () => void;
  readonly shownOf: () => Shown;
}

/** 描き替えの予約と、図に描くもの */
function createStage(experiment: ExperimentId, refresh: () => void) {
  const player = createPlayer(experiment);
  const watchers = new Set<() => void>();
  let shown: Shown = { state: player.state, isRunning: false };
  /** 予約した描き替え。無ければ `null` */
  let booked: number | null = null;
  /** 前の描き替えと、文字を最後に書いた時刻。動き始めは、次の描き替えから数える */
  let before: number | null = null;
  let written = 0;

  const book = (): void => void (booked ??= requestAnimationFrame(draw));
  function draw(now: number): void {
    booked = null;
    const wasSwitching = player.state.switching !== null;
    if (player.isRunning && before !== null) player.advance(now - before);
    before = player.isRunning ? now : null;
    if (shown.state !== player.state || shown.isRunning !== player.isRunning) {
      shown = { state: player.state, isRunning: player.isRunning };
      for (const tell of watchers) tell();
    }
    if (!player.isRunning) return;
    // 切り替えが終わると、押せるボタンと 1 区間が替わる
    if (now - written >= REFRESH_INTERVAL || wasSwitching !== (player.state.switching !== null)) {
      written = now;
      refresh();
    }
    book();
  }
  return {
    player,
    /** 操作の後。止まったら、次に動かすときは、初めの描き替えから数える */
    follow(): void {
      if (!player.isRunning) before = null;
      book();
    },
    cancel(): void {
      if (booked !== null) cancelAnimationFrame(booked);
      booked = null;
    },
    shownOf: () => shown,
    watch(tell: () => void) {
      watchers.add(tell);
      return () => void watchers.delete(tell);
    },
  };
}

export function usePlayer(first: ExperimentId): PlayerHandle {
  const [, refresh] = useReducer((count: number) => count + 1, 0);
  const [stage] = useState(() => createStage(first, refresh));
  const act = useCallback<PlayerHandle['act']>(
    (change) => {
      change(stage.player);
      refresh();
      stage.follow();
    },
    [stage],
  );

  // 画面が消えたときは、描き替えの予約を捨てる
  useEffect(() => stage.cancel, [stage]);

  // ページを離れたら止める。ドラッグも終える。戻っても、自動では動かさない
  useEffect(() => {
    const hide = (): void => act((player) => player.pause());
    const leave = (): void => {
      if (document.visibilityState === 'hidden') hide();
    };
    document.addEventListener('visibilitychange', leave);
    addEventListener('pagehide', hide);
    return () => {
      document.removeEventListener('visibilitychange', leave);
      removeEventListener('pagehide', hide);
    };
  }, [act]);

  return { player: stage.player, act, watch: stage.watch, shownOf: stage.shownOf };
}

/** 図に描くもの。替わったときに、呼んだ部品だけを描き直す */
export const useShown = ({ watch, shownOf }: Pick<PlayerHandle, 'watch' | 'shownOf'>): Shown => useSyncExternalStore(watch, shownOf);

/** 図に描く、波の出し方。時刻だけが進む間は同じものを返すので、放射パターンと矢印を描き直さずに済む */
export function useEmissions(handle: Pick<PlayerHandle, 'watch' | 'shownOf'>): Emissions {
  const { state } = useShown(handle);
  return useMemo(() => emissionsOf(state), [state.setting, state.active, state.switching?.from]);
}
