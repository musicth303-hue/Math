import { useCallback, useEffect, useRef, useState } from 'react';

interface SwUpdateController {
  hasUpdate: boolean;
  applyUpdate: (beforeReload?: () => void) => void;
}

/**
 * Registers ./sw.js with updateViaCache: 'none' and surfaces a safe manual
 * update flow: flush save -> postMessage SKIP_WAITING -> reload once on controllerchange.
 */
export function useServiceWorkerUpdate(): SwUpdateController {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const refreshingRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }
    // Avoid caching stale bundles during Vite dev server
    if (!import.meta.env.PROD) {
      return;
    }

    let cancelled = false;
    let hadController = Boolean(navigator.serviceWorker.controller);
    let registrationRef: ServiceWorkerRegistration | null = null;

    const handleControllerChange = () => {
      if (!hadController) {
        hadController = true;
        return;
      }
      if (refreshingRef.current) return;
      refreshingRef.current = true;
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);

    const watchRegistration = (reg: ServiceWorkerRegistration) => {
      if (cancelled) return;
      if (reg.waiting && navigator.serviceWorker.controller) {
        setWaitingWorker(reg.waiting);
      }
      reg.addEventListener('updatefound', () => {
        const nextWorker = reg.installing;
        if (!nextWorker) return;
        nextWorker.addEventListener('statechange', () => {
          if (
            nextWorker.state === 'installed' &&
            navigator.serviceWorker.controller &&
            !cancelled
          ) {
            setWaitingWorker(reg.waiting ?? nextWorker);
          }
        });
      });
    };

    navigator.serviceWorker
      .register('./sw.js', { scope: './', updateViaCache: 'none' })
      .then((reg) => {
        registrationRef = reg;
        watchRegistration(reg);
      })
      .catch(() => {
        // Offline / unsupported environment — app continues working normally
      });

    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      void registrationRef;
    };
  }, []);

  const applyUpdate = useCallback(
    (beforeReload?: () => void) => {
      if (beforeReload) {
        beforeReload();
      }
      if (waitingWorker) {
        waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      }
    },
    [waitingWorker]
  );

  return {
    hasUpdate: waitingWorker !== null,
    applyUpdate,
  };
}
