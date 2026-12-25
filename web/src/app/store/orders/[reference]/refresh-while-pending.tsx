'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

const INTERVAL = 2000;

/** Asks the server for the order again until it is no longer pending. */
export function RefreshWhilePending(): null {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      router.refresh();
    }, INTERVAL);
    return (): void => {
      clearInterval(timer);
    };
  }, [router]);
  return null;
}
