'use client';

import { useEffect, useState } from 'react';

/** Whether a demo can be played. `offline` means the demo runner itself is not there. */
export interface Readiness {
  readonly id: string;
  readonly state: 'preparing' | 'ready' | 'unavailable' | 'offline';
  readonly reason?: string;
}

const INTERVAL = 2000;

/** Asks which demos are ready, until all of them have settled. */
export function useReadiness(): (id: string) => Readiness {
  const [known, setKnown] = useState<readonly Readiness[]>();
  const isSettled = known?.length !== 0 && known?.every(({ state }) => state !== 'preparing') === true;
  useEffect(() => {
    if (isSettled) return undefined;
    const ask = (): void => {
      void fetch('/api/demos')
        .then(async (answer) => (await answer.json()) as readonly Readiness[])
        .then(setKnown, () => undefined);
    };
    ask();
    const timer = setInterval(ask, INTERVAL);
    return (): void => {
      clearInterval(timer);
    };
  }, [isSettled]);
  return (id) =>
    known?.find((one) => one.id === id) ?? { id, state: known?.length === 0 ? 'offline' : 'preparing' };
}
