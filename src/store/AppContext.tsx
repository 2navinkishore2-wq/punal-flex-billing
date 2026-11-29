import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AuthUser, BusinessSettings, Customer, Expense, FramePrice, Invoice, LedgerEntry, Payment, ProductRates, SyncStatus } from '../lib/types';
import type { DataService, QuerySpec } from '../services/data';
import { createService, type DataMode, type ServiceBundle } from '../services/index';
import { LocalDataService } from '../services/localService';
import { DEFAULT_RATES, DEFAULT_SETTINGS } from '../lib/constants';
import { usePlatformBridge } from '../lib/platformBridge';
import {
  THEMES,
  THEME_STORAGE_KEY,
  applyInvoicePrintCss,
  applyTheme,
  loadTheme,
  normalizeThemeId,
  saveTheme
} from '../lib/themes';
import { emitToast } from '../lib/toastBus';
import { repairOrphanedInvoiceReferences } from '../services/invoices';

interface AppStore {
  service: DataService;
  mode: DataMode;
  configured: boolean;
  user: AuthUser | null;
  authLoading: boolean;
  ready: boolean;
  syncStatus: SyncStatus;
  syncError: string | null;
  online: boolean;
  customers: Customer[];
  invoices: Invoice[];
  payments: Payment[];
  ledger: LedgerEntry[];
  /** Business expenses. Reporting only — never part of invoices or the ledger. */
  expenses: Expense[];
  frameRates: FramePrice[];
  business: BusinessSettings;
  rates: ProductRates;
  /** Active interface theme id (see lib/themes.ts). */
  theme: string;
  setTheme: (themeId: string) => void;
  signInGoogle: () => Promise<void>;
  signInDemo: (name: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AppStore | null>(null);

export function useApp(): AppStore {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside provider');
  return v;
}

/**
 * The backend chosen at build time from the environment. On a cloud build
 * (Firebase configured) the app can STILL enter Demo mode: Demo runs on the
 * device-local backend (localStorage) while Google sign-in uses the cloud
 * backend — the app swaps between them at runtime, so the Web/EXE/APK login
 * screen always offers BOTH a working Google Sign-In and a working Demo
 * option. On a build without Firebase config, cloudBundle IS the local
 * service and nothing is ever swapped.
 */
const cloudBundle: ServiceBundle = createService();

function useLiveCollection<T extends { id: string }>(svc: DataService, name: string, spec?: QuerySpec): T[] {
  const [items, setItems] = useState<T[]>([]);
  // Serialize the spec so effect deps are stable (inline object literals would
  // re-subscribe on every render and cause an infinite loop).
  const specKey = JSON.stringify(spec ?? null);
  useEffect(() => {
    // The cloud backend's basePath is '' until Firebase Auth resolves the
    // session (users/{uid}); the local backend always has a basePath. basePath
    // is read from the live service, so it MUST be a dependency: when auth
    // completes ('' -> users/{uid}) this effect re-runs and attaches the
    // Firestore listener; on sign-out or a user switch the cleanup runs first,
    // unsubscribing the previous user's listeners before new ones attach.
    if (!svc.basePath) {
      setItems([]);
      return;
    }
    const parsed: QuerySpec | undefined = specKey === 'null' ? undefined : JSON.parse(specKey);
    return svc.watch<T>(name, parsed, setItems);
  }, [svc, name, specKey, svc.basePath]);
  return items;
}

export function AppProvider({ children }: { children: ReactNode }) {
  usePlatformBridge();

  const [service, setService] = useState<DataService>(cloudBundle.service);
  const [mode, setMode] = useState<DataMode>(cloudBundle.mode);
  const [configured, setConfigured] = useState<boolean>(cloudBundle.configured);
  const [user, setUser] = useState<AuthUser | null>(cloudBundle.service.getAuthUser());
  const [authLoading, setAuthLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(service.getSyncStatus());
  const [syncError, setSyncError] = useState<string | null>(service.getLastSyncError());

  // ---- theme ---------------------------------------------------------------
  // Interface only: invoice rendering pins its own neutral print variables, so
  // changing the theme never changes a PDF/JPG/printout.
  const [theme, setThemeState] = useState<string>(() => loadTheme());

  const setTheme = useCallback((next: string) => {
    const id = THEMES.some((t) => t.id === next) ? next : normalizeThemeId(next);
    saveTheme(id);
    setThemeState(id);
  }, []);

  useEffect(() => {
    applyTheme(theme);
    applyInvoicePrintCss();
  }, [theme]);

  // ---- Windows auto update (EXE only) --------------------------------------
  const updateBootRef = useRef(false);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const api = window.punalFlexBilling?.autoUpdate;
    if (!api || updateBootRef.current) return;
    updateBootRef.current = true;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const ready = await api.init();
          if (!ready?.ok || cancelled) return;
          const checked = await api.checkForUpdates();
          if (cancelled || !checked?.ok || !checked.updateAvailable) return;
          emitToast(`Punal Flex Billing ${checked.version || ''} is available — downloading…`.replace('  ', ' '), 'info');
          const dl = await api.downloadUpdate();
          if (cancelled) return;
          if (dl?.ok) {
            emitToast('Update downloaded. Open Settings → App Updates to restart and install.', 'success');
          } else {
            emitToast(dl?.error || 'The update could not be downloaded.', 'error');
          }
        } catch {
          /* the Settings screen offers a manual retry */
        }
      })();
    }, 4000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  const [online, setOnline] = useState(service.isOnline());
  const reconciledRef = useRef(false);

  useEffect(() => {
    const off = service.onAuthChange((u) => {
      setUser(u);
      setAuthLoading(false);
    });
    // Demo/local backend resolves auth synchronously (getAuthUser reads
    // localStorage in the useState initializer). Cloud (Firestore) restores the
    // session asynchronously, so authLoading must stay true until the first
    // onAuthStateChanged callback — otherwise the login screen flashes on every
    // page reload for signed-in users.
    if (service.kind === 'local') setAuthLoading(false);
    const offSync = service.onSyncStatusChange(setSyncStatus);
    const offSyncErr = service.onSyncErrorChange(setSyncError);
    const offConn = service.onConnectivityChange(setOnline);
    return () => {
      off();
      offSync();
      offSyncErr();
      offConn();
    };
  }, [service]);

  const customers = useLiveCollection<Customer>(service, 'customers', { orderBy: { field: 'name', dir: 'asc' } });
  const invoices = useLiveCollection<Invoice>(service, 'invoices', { orderBy: { field: 'createdAt', dir: 'desc' } });
  const payments = useLiveCollection<Payment>(service, 'payments', { orderBy: { field: 'createdAt', dir: 'desc' } });
  const ledger = useLiveCollection<LedgerEntry>(service, 'ledger');
  const frameRates = useLiveCollection<FramePrice>(service, 'frameRates');
  const expenses = useLiveCollection<Expense>(service, 'expenses', { orderBy: { field: 'date', dir: 'desc' } });
  const settingsDocs = useLiveCollection<{ id: string } & Record<string, unknown>>(service, 'settings');

  // Settings docs are live collections too, so rate/business changes made on
  // any device propagate instantly (same as customers/invoices).
  const businessDoc = settingsDocs.find((d) => d.id === 'business');
  const ratesDoc = settingsDocs.find((d) => d.id === 'rates');
  const business = useMemo<BusinessSettings>(
    () => ({ ...DEFAULT_SETTINGS, ...(businessDoc ? (businessDoc as unknown as BusinessSettings) : {}) }),
    [businessDoc]
  );
  const rates = useMemo<ProductRates>(
    () => ({ ...DEFAULT_RATES, ...(ratesDoc ? (ratesDoc as unknown as ProductRates) : {}) }),
    [ratesDoc]
  );

  // Adopt the account's saved theme on a fresh device, but never overwrite a
  // theme the user already picked on this device (localStorage wins).
  const businessThemeRef = useRef<string | null>(null);
  useEffect(() => {
    const fromBusiness = typeof businessDoc?.themeId === 'string' ? businessDoc.themeId : '';
    if (!fromBusiness || businessThemeRef.current === fromBusiness) return;
    businessThemeRef.current = fromBusiness;
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(THEME_STORAGE_KEY);
    } catch {
      stored = null;
    }
    if (stored) return;
    const next = normalizeThemeId(fromBusiness);
    saveTheme(next);
    setThemeState(next);
  }, [businessDoc]);

  // Reconcile duplicate invoice numbers once per session (online safety net).
  useEffect(() => {
    if (!user || reconciledRef.current || service.kind !== 'firestore') return;
    if (!service.isOnline()) return;
    if (invoices.length === 0) return;
    reconciledRef.current = true;
    const prefix = business.invoicePrefix || 'PF';
    const timeout = setTimeout(() => {
      service
        .reconcileInvoiceNumbers?.(
          prefix,
          invoices.map((i) => ({ id: i.id, number: i.number, createdAt: i.createdAt }))
        )
        .catch(() => undefined);
    }, 4000);
    return () => clearTimeout(timeout);
  }, [user, invoices.length, service, business.invoicePrefix]);

  // One-shot safety net: remove ledger/payment rows that point at invoices
  // deleted before the delete fix shipped (they kept a deleted bill's balance
  // on the Dashboard for ever). Runs only once per session, only when the data
  // is trustworthy (online cloud snapshot, or the device-local store), and
  // only for rows whose invoice document does not exist.
  const repairedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!user || !service.basePath) return;
    if (!(service.kind === 'local' || online)) return;
    const key = `${service.kind}:${user.uid}`;
    if (repairedRef.current === key) return;
    const timer = window.setTimeout(() => {
      repairedRef.current = key;
      void repairOrphanedInvoiceReferences(service).catch(() => undefined);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [user, service, online]);

  const signInGoogle = useCallback(async () => {
    if (service.kind === 'firestore') {
      await service.signInWithGoogle();
      return;
    }
    // Coming from a Demo session: switch back to the cloud backend. If the
    // cloud session still exists (e.g. the user was signed in before going
    // demo), restore it directly; otherwise run the real Google sign-in.
    const cloud = cloudBundle.service;
    setService(cloud);
    setMode(cloudBundle.mode);
    setConfigured(cloudBundle.configured);
    const u = cloud.getAuthUser() ?? (await cloud.signInWithGoogle());
    setUser(u);
    setAuthLoading(false);
  }, [service]);

  const signInDemo = useCallback(async (name: string) => {
    if (service.kind === 'local') {
      await service.signInDemo(name);
      return;
    }
    // Cloud build + Demo option: run the demo session on the device-local
    // backend so Demo keeps working even when Firebase is configured.
    const local = new LocalDataService();
    const u = await local.signInDemo(name);
    setService(local);
    setMode('local');
    setConfigured(cloudBundle.configured);
    setUser(u);
    setAuthLoading(false);
  }, [service]);

  const signOut = useCallback(async () => {
    await service.signOut();
  }, [service]);

  const store = useMemo<AppStore>(
    () => ({
      service,
      mode,
      configured,
      user,
      authLoading,
      ready: !!user && service.basePath !== '',
      syncStatus,
      syncError,
      online,
      customers,
      invoices,
      payments,
      ledger,
      expenses,
      frameRates,
      business,
      rates,
      theme,
      setTheme,
      signInGoogle,
      signInDemo,
      signOut
    }),
    [service, mode, configured, user, authLoading, syncStatus, syncError, online, customers, invoices, payments, ledger, expenses, frameRates, business, rates, theme, setTheme, signInGoogle, signInDemo, signOut]
  );

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}
