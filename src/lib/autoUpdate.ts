import { useCallback, useEffect, useRef, useState } from 'react';
import type { PunalBridge, UpdateStatusPayload } from './platform';

export type UpdateState =
  | 'idle'
  | 'checking'
  | 'update-available'
  | 'downloading'
  | 'downloaded'
  | 'up-to-date'
  | 'error'
  | 'unavailable';

export interface UpdateInfo {
  version?: string | null;
  hash?: string | null;
  size?: number | null;
  /** 0–100 while downloading. */
  percent?: number | null;
  bytesPerSecond?: number | null;
  state: UpdateState;
  message?: string;
}

function bridge(): PunalBridge | undefined {
  return typeof window === 'undefined' ? undefined : window.punalFlexBilling;
}

function normalizeState(state: string | undefined | null): UpdateState {
  switch (state) {
    case 'checking':
    case 'update-available':
    case 'downloading':
    case 'downloaded':
    case 'up-to-date':
    case 'error':
    case 'unavailable':
      return state;
    default:
      return 'idle';
  }
}

/**
 * Windows auto-update state machine.
 *
 * The updater NEVER installs on its own: it checks, downloads, and only exposes
 * "Restart & install" after the main process reports `downloaded`. Progress is
 * pushed from the main process, so the UI stays in sync without polling.
 */
export function useAutoUpdate() {
  const [state, setState] = useState<UpdateState>('idle');
  const [info, setInfo] = useState<UpdateInfo>({ state: 'idle' });
  const mounted = useRef(true);
  const initialized = useRef(false);

  const applyStatus = useCallback((status: UpdateStatusPayload | null | undefined) => {
    if (!mounted.current || !status) return;
    const next = normalizeState(status.state);
    setState(next);
    setInfo((prev) => ({
      ...prev,
      state: next,
      version: status.version ?? prev.version ?? null,
      hash: status.hash ?? prev.hash ?? null,
      size: status.size ?? prev.size ?? null,
      percent: typeof status.percent === 'number' ? status.percent : prev.percent ?? null,
      bytesPerSecond: status.bytesPerSecond ?? prev.bytesPerSecond ?? null,
      message: status.message ?? undefined
    }));
  }, []);

  useEffect(() => {
    mounted.current = true;
    const api = bridge()?.autoUpdate;
    if (!api) {
      setState('unavailable');
      setInfo({ state: 'unavailable', message: 'Auto update is only available in the Windows app.' });
      return () => {
        mounted.current = false;
      };
    }
    const off = api.onStatus(applyStatus);
    void api
      .updateStatus()
      .then(applyStatus)
      .catch(() => undefined);
    return () => {
      mounted.current = false;
      off?.();
    };
  }, [applyStatus]);

  const init = useCallback(async (): Promise<boolean> => {
    const api = bridge()?.autoUpdate;
    if (!api) return false;
    try {
      const result = await api.init();
      if (!result?.ok) {
        setState('unavailable');
        setInfo((prev) => ({
          ...prev,
          state: 'unavailable',
          message: result?.reason || 'Auto update is not available in this build.'
        }));
        return false;
      }
      initialized.current = true;
      return true;
    } catch (e) {
      setState('error');
      setInfo((prev) => ({ ...prev, state: 'error', message: (e as Error).message || 'Could not start the updater.' }));
      return false;
    }
  }, []);

  const check = useCallback(async (): Promise<boolean> => {
    const api = bridge()?.autoUpdate;
    if (!api) {
      setState('unavailable');
      setInfo({ state: 'unavailable', message: 'Auto update is only available in the Windows app.' });
      return false;
    }
    if (!initialized.current) await init();
    setState('checking');
    setInfo((prev) => ({ ...prev, state: 'checking', message: undefined }));
    try {
      const result = await api.checkForUpdates();
      if (!result?.ok) {
        setState('error');
        setInfo((prev) => ({ ...prev, state: 'error', message: result?.error || 'Could not check for updates.' }));
        return false;
      }
      if (result.updateAvailable) {
        setState('update-available');
        setInfo((prev) => ({ ...prev, state: 'update-available', version: result.version ?? prev.version ?? null }));
        return true;
      }
      setState('up-to-date');
      setInfo((prev) => ({ ...prev, state: 'up-to-date', message: 'You are on the latest version.' }));
      return false;
    } catch (e) {
      setState('error');
      setInfo((prev) => ({ ...prev, state: 'error', message: (e as Error).message || 'Could not check for updates.' }));
      return false;
    }
  }, [init]);

  const download = useCallback(async (): Promise<boolean> => {
    const api = bridge()?.autoUpdate;
    if (!api) {
      setState('unavailable');
      return false;
    }
    setState('downloading');
    setInfo((prev) => ({ ...prev, state: 'downloading', percent: 0, message: undefined }));
    try {
      const result = await api.downloadUpdate();
      if (!result?.ok) {
        setState('error');
        setInfo((prev) => ({ ...prev, state: 'error', message: result?.error || 'The update could not be downloaded.' }));
        return false;
      }
      // Only the main process can confirm a verified download; never assume.
      const status = await api.updateStatus().catch(() => null);
      if (status && normalizeState(status.state) === 'downloaded') {
        applyStatus(status);
        return true;
      }
      setState('update-available');
      setInfo((prev) => ({
        ...prev,
        state: 'update-available',
        message: 'The download did not complete. Please try again.'
      }));
      return false;
    } catch (e) {
      setState('error');
      setInfo((prev) => ({ ...prev, state: 'error', message: (e as Error).message || 'The update could not be downloaded.' }));
      return false;
    }
  }, [applyStatus]);

  const install = useCallback(async (): Promise<boolean> => {
    const api = bridge()?.autoUpdate;
    if (!api) return false;
    // Hard guard: installing before `downloaded` is what causes the
    // "premature restart / exit code 2" failures.
    if (state !== 'downloaded') return false;
    try {
      const result = await api.quitAndInstall();
      if (!result?.ok) {
        setState('error');
        setInfo((prev) => ({ ...prev, state: 'error', message: result?.error || 'Could not start the installer.' }));
        return false;
      }
      return true;
    } catch (e) {
      setState('error');
      setInfo((prev) => ({ ...prev, state: 'error', message: (e as Error).message || 'Could not start the installer.' }));
      return false;
    }
  }, [state]);

  return {
    state,
    info,
    init,
    check,
    download,
    install,
    canInstall: state === 'downloaded'
  };
}
