/**
 * A tiny app-wide toast bus.
 *
 * ToastProvider subscribes to it, so non-React code (the Android back handler,
 * the update watcher) can surface messages without threading a hook through
 * every call site. It carries UI text only — never business data.
 */

export type ToastKind = 'success' | 'error' | 'info' | 'warn';

type Listener = (message: string, kind: ToastKind) => void;

const listeners = new Set<Listener>();

export function emitToast(message: string, kind: ToastKind = 'info'): void {
  for (const listener of listeners) {
    try {
      listener(message, kind);
    } catch {
      /* a broken toast listener must never break the caller */
    }
  }
}

export function subscribeToast(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
