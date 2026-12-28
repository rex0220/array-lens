import { useSyncExternalStore } from 'react';

const listOf = (): MediaQueryList => matchMedia('(prefers-reduced-motion: reduce)');
const watch = (tell: () => void): (() => void) => {
  const list = listOf();
  list.addEventListener('change', tell);
  return () => list.removeEventListener('change', tell);
};

/** 端末の「視差効果を減らす」を選んでいるか。途中で替えても、すぐに従う */
export const useIsCalm = (): boolean => useSyncExternalStore(watch, () => listOf().matches);
