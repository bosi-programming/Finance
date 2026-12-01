import { useEffect } from 'react';

import { startBackendSync } from './backendSync';

export function BackendSyncStarter() {
  useEffect(() => {
    const started = startBackendSync();
    return () => {
      void started.then((stop) => {
        stop();
      });
    };
  }, []);
  return null;
}
