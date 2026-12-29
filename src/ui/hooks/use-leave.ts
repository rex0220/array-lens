import { useEffect, useEffectEvent } from 'react';

/** ページが隠れるか、ほかのページに移るときに、知らせる。その後は、指やキーを離したことが届かないかもしれない（docs/architecture.md 4.4） */
export function useLeave(tell: () => void): void {
  const leave = useEffectEvent(tell);
  useEffect(() => {
    const hide = (): void => leave();
    const follow = (): void => {
      if (document.visibilityState === 'hidden') leave();
    };
    document.addEventListener('visibilitychange', follow);
    addEventListener('pagehide', hide);
    return () => {
      document.removeEventListener('visibilitychange', follow);
      removeEventListener('pagehide', hide);
    };
  }, []);
}
