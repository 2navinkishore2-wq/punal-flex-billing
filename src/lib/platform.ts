/** Detect the current runtime platform from one shared codebase. */

declare global {
  interface Window {
    punalFlexBilling?: PunalBridge;
  }
}

export interface UpdateStatusPayload {
  state: string;
  version?: string | null;
  hash?: string | null;
  size?: number | null;
  percent?: number | null;
  bytesPerSecond?: number | null;
  message?: string | null;
}

export interface AutoUpdateApi {
  /** Configure the updater. Safe to call repeatedly. */
  init(): Promise<{ ok: boolean; reason?: string }>;
  checkForUpdates(): Promise<{ ok: boolean; updateAvailable?: boolean; version?: string | null; error?: string }>;
  /** Downloads only. Installing requires a separate quitAndInstall(). */
  downloadUpdate(): Promise<{ ok: boolean; readyToInstall?: boolean; version?: string | null; error?: string }>;
  quitAndInstall(): Promise<{ ok: boolean; error?: string }>;
  updateStatus(): Promise<UpdateStatusPayload>;
  /** Subscribe to live progress events pushed by the main process. */
  onStatus(cb: (status: UpdateStatusPayload) => void): () => void;
}

export interface PunalBridge {
  platform: 'web' | 'electron' | 'android' | 'ios';
  isElectron: boolean;
  appVersion?: () => Promise<string>;
  autoUpdate?: AutoUpdateApi;
  cacheInfo(): Promise<{ cachedBytes?: number | null }>;
  clearDisposableCache(): Promise<{ ok: boolean; error?: string; clearedBytes?: number | null }>;
}

export function isElectron(): boolean {
  return typeof window !== 'undefined' && !!window.punalFlexBilling?.isElectron;
}

export function isNative(): boolean {
  return typeof window !== 'undefined' && !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
}

export type RuntimePlatform = 'web' | 'electron' | 'android' | 'ios';

export function runtimePlatform(): RuntimePlatform {
  if (isNative()) return 'android';
  if (isElectron()) return 'electron';
  return 'web';
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [meta, b64] = dataUrl.split(',');
  const mime = /data:(.*?);base64/.exec(meta)?.[1] || 'application/octet-stream';
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

export function fileNameSafe(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}
