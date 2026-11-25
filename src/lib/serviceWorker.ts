import { isElectron, isNative } from './platform';

/**
 * Packaged apps ship their own copy of the web build, so a service worker is
 * pure risk there: it can keep serving the PREVIOUS bundle after an update
 * (the "stale assets after auto-update" failure). In Electron and the Android
 * WebView we therefore unregister the PWA worker and drop its caches.
 *
 * The web build keeps the offline PWA shell unchanged.
 */
export function dropPackagedServiceWorker(): void {
  if (typeof window === 'undefined') return;
  if (!isElectron() && !isNative()) return;
  try {
    if (navigator.serviceWorker) {
      void navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => Promise.all(registrations.map((r) => r.unregister())))
        .catch(() => undefined);
    }
  } catch {
    /* service worker API unavailable */
  }
  try {
    if (typeof caches !== 'undefined') {
      void caches
        .keys()
        .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
        .catch(() => undefined);
    }
  } catch {
    /* Cache Storage unavailable */
  }
}
