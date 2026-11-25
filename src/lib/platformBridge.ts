import { useEffect } from 'react';
import type { PunalBridge } from './platform';

/**
 * Warms up the desktop bridge on mount. Kept intentionally tiny: it must never
 * touch business data, auth or storage — only a read-only cache size probe.
 */
export function usePlatformBridge() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const bridge: PunalBridge | undefined = window.punalFlexBilling;
    if (!bridge || bridge.platform !== 'electron') return;
    void Promise.resolve(bridge.cacheInfo?.()).catch(() => undefined);
  }, []);
}
