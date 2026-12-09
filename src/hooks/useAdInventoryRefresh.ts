import { useEffect, useState } from 'react';

/** Keep prerendered figures until a complete live snapshot is ready; failed reads never publish zero. */
export function useAdInventoryRefresh<T>(seed: T, read: (signal: AbortSignal) => Promise<T>, enabled = true): T {
  const [snapshot, setSnapshot] = useState({ seed, value: seed });
  useEffect(() => {
    if (!enabled) return;
    let controller: AbortController;
    const refresh = () => {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      read(signal).then(value => {
        if (!signal.aborted) setSnapshot({ seed, value });
      }).catch(error => {
        if (!signal.aborted) console.warn('Unable to refresh ad inventory; retaining the last complete snapshot.', error);
      });
    };
    refresh();
    window.addEventListener('focus', refresh);
    return () => { controller?.abort(); window.removeEventListener('focus', refresh); };
  }, [seed, read, enabled]);
  return snapshot.seed === seed ? snapshot.value : seed;
}
