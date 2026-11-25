import { useCallback, useState } from 'react';

export type ClearDataState = 'idle' | 'clearing' | 'cleared' | 'error';

export interface ClearDisposableCacheResult {
  ok: boolean;
  error?: string;
  clearedBytes?: number | null;
}

export interface UseClearDataReturn {
  state: ClearDataState;
  error: string | null;
  clearedBytes: number | null;
  clearDisposableCache: () => Promise<void>;
  reset: () => void;
}

export function useClearData(): UseClearDataReturn {
  const [state, setState] = useState<ClearDataState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [clearedBytes, setClearedBytes] = useState<number | null>(null);

  const clearDisposableCache = useCallback(async () => {
    setState('clearing');
    setError(null);
    setClearedBytes(null);
    try {
      let result: ClearDisposableCacheResult;
      if (typeof window !== 'undefined' && window.punalFlexBilling?.platform === 'electron') {
        result = await window.punalFlexBilling.clearDisposableCache();
      } else if (typeof window !== 'undefined' && window.punalFlexBilling?.platform === 'android') {
        result = { ok: true, clearedBytes: 0 };
      } else {
        result = { ok: false, error: 'Safe cache cleanup is only available in the Windows app.' };
      }
      if (result.ok) {
        setState('cleared');
        if (typeof result.clearedBytes === 'number') setClearedBytes(result.clearedBytes);
        else setClearedBytes(0);
      } else {
        setState('error');
        setError(result.error ?? 'Could not clear disposable cache.');
      }
    } catch (e) {
      setState('error');
      setError((e as Error).message);
    }
  }, []);

  const reset = useCallback(() => {
    setState('idle');
    setError(null);
    setClearedBytes(null);
  }, []);

  return { state, error, clearedBytes, clearDisposableCache, reset };
}

const APP_KEY_PREFIX = 'skfb:';

/** "Clear Data (All)" — permanently removes this account's app-owned data.
 * Cloud (Firebase) wipe lives in the backend; online this calls service.clearLocalData(),
 * which for Firestore is a full account wipe via batchDelete. Local-only accounts are
 * wiped entirely on device. The Firebase sign-in session (`firebase:*` keys) and
 * unrelated localStorage keys are never touched; the UI theme preference is kept.
 */
export async function clearAllLocalData(svc: { clearLocalData(): Promise<void> }): Promise<void> {
  // 1. Backend wipe (cloud: delete this account's documents + cache).
  await svc.clearLocalData();

  // 2. Strip this app's own localStorage keys (local database, demo session,
  //    diagnostics). Everything else — including firebase:authUser:* — stays.
  if (typeof localStorage === 'undefined') return;
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith(APP_KEY_PREFIX)) keys.push(key);
  }
  for (const key of keys) localStorage.removeItem(key);
}
