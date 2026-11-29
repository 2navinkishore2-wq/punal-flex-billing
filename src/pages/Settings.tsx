import { useEffect, useRef, useState } from 'react';
import {
  Download,
  Upload,
  FileSpreadsheet,
  ShieldCheck,
  Database,
  LogOut,
  Trash2,
  Palette,
  QrCode,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import type { BusinessSettings } from '../lib/types';
import { saveBusinessSettings } from '../services/settings';
import { customersToCSV, exportBackup, importBackup, invoicesToCSV, triggerTextDownload, type BackupFile } from '../services/backup';
import { useClearData, clearAllLocalData } from '../lib/clearData';
import { APP_NAME, APP_VERSION } from '../lib/constants';
import { THEMES } from '../lib/themes';
import { paymentQrSrc, readPaymentQrFile, type PaymentQrSettings } from '../lib/payment';
import { useAutoUpdate, type UpdateState } from '../lib/autoUpdate';
import { Button, Card, ConfirmDialog, Field, Row, useToast } from '../components/ui';

const DEFAULT_PAYMENT: PaymentQrSettings = {
  enabled: false,
  imageDataUrl: '',
  footerMessage: 'Scan & pay with your payment app'
};

function updateHeadline(state: UpdateState, message?: string): string {
  switch (state) {
    case 'checking':
      return 'Checking for updates…';
    case 'update-available':
      return 'An update is available.';
    case 'downloading':
      return 'Downloading the update…';
    case 'downloaded':
      return 'Update downloaded and verified.';
    case 'up-to-date':
      return 'You are on the latest version.';
    case 'error':
      return message || 'The update could not be completed.';
    case 'unavailable':
      return message || 'Auto update is only available in the Windows app.';
    default:
      return 'Automatic updates keep the app current.';
  }
}

export function SettingsPage() {
  const app = useApp();
  const toast = useToast();
  const [form, setForm] = useState<BusinessSettings>(app.business);
  const [saving, setSaving] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [qrBusy, setQrBusy] = useState(false);
  const [runtimeVersion, setRuntimeVersion] = useState(APP_VERSION);
  const cache = useClearData();
  const update = useAutoUpdate();
  const fileRef = useRef<HTMLInputElement>(null);
  const qrFileRef = useRef<HTMLInputElement>(null);

  const payment: PaymentQrSettings = form.payment ?? DEFAULT_PAYMENT;
  const hasQrImage = payment.imageDataUrl.trim().length > 0;

  // Pick up settings that arrive after the screen opens (live settings doc).
  useEffect(() => {
    setForm(app.business);
  }, [app.business]);

  // Real packaged version (Windows EXE); falls back to the build constant.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const version = window.punalFlexBilling?.appVersion;
    if (!version) return;
    let active = true;
    version()
      .then((v) => {
        if (active && v) setRuntimeVersion(v);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const persist = async (next: BusinessSettings, message?: string) => {
    setForm(next);
    await saveBusinessSettings(app.service, next);
    if (message) toast(message, 'success');
  };

  const save = async () => {
    setSaving(true);
    try {
      await persist({ ...form, themeId: app.theme, payment });
      toast('Settings saved', 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const chooseTheme = (id: string) => {
    app.setTheme(id); // applies instantly and is remembered on this device
    setForm((f) => ({ ...f, themeId: id }));
  };

  const onQrFile = async (file: File | undefined) => {
    if (!file) return;
    setQrBusy(true);
    try {
      const dataUrl = await readPaymentQrFile(file);
      const nextPayment: PaymentQrSettings = {
        // Uploading never switches the feature on by itself — default is OFF.
        enabled: payment.enabled && hasQrImage,
        imageDataUrl: dataUrl,
        footerMessage: payment.footerMessage || DEFAULT_PAYMENT.footerMessage
      };
      await persist({ ...form, themeId: app.theme, payment: nextPayment }, 'Payment QR saved');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setQrBusy(false);
      if (qrFileRef.current) qrFileRef.current.value = '';
    }
  };

  const removeQr = async () => {
    setQrBusy(true);
    try {
      await persist(
        {
          ...form,
          themeId: app.theme,
          payment: { enabled: false, imageDataUrl: '', footerMessage: payment.footerMessage || DEFAULT_PAYMENT.footerMessage }
        },
        'Payment QR removed'
      );
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setQrBusy(false);
    }
  };

  const setQrEnabled = async (enabled: boolean) => {
    if (enabled && !hasQrImage) {
      toast('Upload your payment QR image first.', 'warn');
      return;
    }
    setQrBusy(true);
    try {
      await persist(
        { ...form, themeId: app.theme, payment: { ...payment, enabled } },
        enabled ? 'Payment QR will now appear on invoices' : 'Payment QR hidden from invoices'
      );
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setQrBusy(false);
    }
  };

  const doBackup = async () => {
    setBackingUp(true);
    try {
      const file = await exportBackup(app.service);
      const stamp = new Date().toISOString().slice(0, 10);
      triggerTextDownload(JSON.stringify(file, null, 2), `punal-flex-billing-backup-${stamp}.json`);
      toast('Backup exported', 'success');
    } catch (e) {
      toast('Backup failed: ' + (e as Error).message, 'error');
    } finally {
      setBackingUp(false);
    }
  };

  const doClearAll = async () => {
    setClearing(true);
    try {
      await clearAllLocalData(app.service);
      try {
        // Survives the reload below so a clear success message is shown after
        // the data layer restarts with the now-empty account.
        sessionStorage.setItem('skfb:cleared:msg', 'All account data cleared.');
      } catch {
        /* sessionStorage unavailable — the toast before reload is enough */
      }
      toast('Account data cleared', 'success');
      // Give the toast a moment to render, then restart the data layer so the
      // UI shows the freshly emptied account (empty lists, Outstanding ₹0).
      setTimeout(() => window.location.reload(), 900);
    } catch (e) {
      toast('Clear failed: ' + (e as Error).message, 'error');
      setClearing(false);
    }
  };

  const onRestoreFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const parsed = JSON.parse(await f.text()) as BackupFile;
      const summary = await importBackup(app.service, parsed);
      toast(`Restored ${summary.documents} records from ${summary.collections} collections`, 'success');
      setRestoreOpen(false);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const runUpdateAction = async () => {
    if (update.state === 'downloaded') {
      await update.install();
      return;
    }
    if (update.state === 'update-available') {
      await update.download();
      return;
    }
    const available = await update.check();
    if (available) await update.download();
  };

  const updateBusy = update.state === 'checking' || update.state === 'downloading';
  const updateLabel =
    update.state === 'downloaded'
      ? 'Restart & install'
      : update.state === 'update-available'
        ? 'Download update'
        : update.state === 'downloading'
          ? `Downloading ${typeof update.info.percent === 'number' ? `${update.info.percent}%` : '…'}`
          : update.state === 'checking'
            ? 'Checking…'
            : 'Check for updates';

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-head-titles">
          <div className="page-eyebrow">System</div>
          <h1 className="page-title">Settings</h1>
          <p className="page-sub">Business details shown on invoices, theme, payment QR, backup and updates</p>
        </div>
      </div>

      <Card title="Invoice / Business details" right={<ShieldCheck size={18} color="var(--text-3)" />}>
        <div style={{ fontSize: 12.5, color: 'var(--text-3)', marginBottom: 14 }}>
          These appear on every new invoice. The application name <b>{APP_NAME}</b> and logo are fixed.
        </div>
        <div className="grid grid-2">
          <Field label="Business address">
            <textarea className="textarea" value={form.address ?? ''} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Shop address shown on the invoice" />
          </Field>
          <div>
            <Field label="Phone number">
              <input className="input" value={form.phone ?? ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Shop phone" />
            </Field>
            <Field label="Email ID">
              <input className="input" type="email" value={form.email ?? ''} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Shop email" />
            </Field>
          </div>
        </div>
        <div className="grid grid-2">
          <Field label="GST number (optional)">
            <input className="input" value={form.gst ?? ''} onChange={(e) => setForm({ ...form, gst: e.target.value })} placeholder="e.g. 33ABCDE1234F1Z5" />
          </Field>
          <Field label="Invoice number prefix">
            <input className="input" value={form.invoicePrefix ?? ''} onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value })} maxLength={6} placeholder="PF" />
            <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 4 }}>Next numbers look like {form.invoicePrefix || 'PF'}-0001, {form.invoicePrefix || 'PF'}-0002…</div>
          </Field>
        </div>
        <Field label="Invoice footer / thank-you note">
          <input className="input" value={form.footer ?? ''} onChange={(e) => setForm({ ...form, footer: e.target.value })} placeholder="Thank you for your business!" />
        </Field>
        <Field label="Payment note">
          <input className="input" value={form.paymentNote ?? ''} onChange={(e) => setForm({ ...form, paymentNote: e.target.value })} placeholder="e.g. Balance payment is expected within 30 days." />
        </Field>
        <Field label="Show Rate on Invoice">
          <div className="chips">
            <button type="button" className={`chip${form.showRateOnInvoice ? '' : ' active'}`} onClick={() => setForm({ ...form, showRateOnInvoice: false })}>OFF</button>
            <button type="button" className={`chip${form.showRateOnInvoice ? ' active' : ''}`} onClick={() => setForm({ ...form, showRateOnInvoice: true })}>ON</button>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 6 }}>
            When OFF, the per-item rate (e.g. ₹7.50/sq.ft) is hidden on the invoice, PDF and JPG — the amount and total are never affected. Applies to every invoice (old and new) when opened.
          </div>
        </Field>
        <Field label="Theme">
          <div className="chips wrap">
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`chip${app.theme === t.id ? ' active' : ''}`}
                onClick={() => chooseTheme(t.id)}
                title={t.label}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 6 }}>
            Interface theme only — it applies to every screen. Invoices are always rendered in a neutral style for printing/PDF.
          </div>
        </Field>
        <Button onClick={() => void save()} disabled={saving}><Palette size={16} /> {saving ? 'Saving…' : 'Save Settings'}</Button>
      </Card>

      <Card title="Payment QR (Scan & Pay)" right={<QrCode size={18} color="var(--text-3)" />}>
        <div style={{ fontSize: 12.5, color: 'var(--text-3)', marginBottom: 14 }}>
          Upload the payment QR image from your own UPI / payment app. The app only stores and displays it —
          it never generates a QR or fills in an account. When switched ON it appears on the invoice preview,
          PDF, JPG and printout as <b>Scan &amp; Pay</b>.
        </div>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div>
            {hasQrImage ? (
              <img className="qr-preview" src={paymentQrSrc(payment.imageDataUrl)} alt="Payment QR preview" />
            ) : (
              <div
                className="qr-preview"
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-3)', fontSize: 12, textAlign: 'center' }}
              >
                No QR uploaded
              </div>
            )}
          </div>
          <div style={{ flex: 1, minWidth: 240 }}>
            <Row style={{ flexWrap: 'wrap' }}>
              <Button variant="dark" onClick={() => qrFileRef.current?.click()} disabled={qrBusy}>
                <Upload size={16} /> {hasQrImage ? 'Replace QR image' : 'Upload QR image'}
              </Button>
              {hasQrImage && (
                <Button variant="ghost" onClick={() => void removeQr()} disabled={qrBusy}>
                  <Trash2 size={16} /> Remove
                </Button>
              )}
            </Row>
            <div style={{ marginTop: 14 }}>
              <Field label="Show Payment QR on invoices">
                <div className="chips">
                  <button type="button" className={`chip${payment.enabled ? '' : ' active'}`} onClick={() => void setQrEnabled(false)} disabled={qrBusy}>OFF</button>
                  <button type="button" className={`chip${payment.enabled ? ' active' : ''}`} onClick={() => void setQrEnabled(true)} disabled={qrBusy || !hasQrImage}>ON</button>
                </div>
              </Field>
              <Field label="Line printed under the QR">
                <input
                  className="input"
                  value={payment.footerMessage}
                  maxLength={90}
                  onChange={(e) => setForm({ ...form, payment: { ...payment, footerMessage: e.target.value } })}
                  placeholder="Scan & pay with your payment app"
                />
              </Field>
            </div>
            {qrBusy && <div style={{ fontSize: 12.5, color: 'var(--text-3)' }}>Saving the QR image…</div>}
          </div>
        </div>
        <input
          ref={qrFileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          style={{ display: 'none' }}
          onChange={(e) => void onQrFile(e.target.files?.[0])}
        />
      </Card>

      <Card title="App Updates" right={<RefreshCw size={18} color="var(--text-3)" />}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
          <b style={{ fontSize: 14 }}>{updateHeadline(update.state, update.info.message)}</b>
          {update.state === 'downloaded' && <CheckCircle2 size={17} color="var(--green)" />}
          {update.state === 'error' && <AlertTriangle size={17} color="var(--red)" />}
        </div>
        <div style={{ fontSize: 12.5, color: 'var(--text-3)', marginBottom: 12 }}>
          Installed version <b>{runtimeVersion}</b>
          {update.info.version ? <> · Available version <b>{update.info.version}</b></> : null}
        </div>
        {update.state === 'downloading' && (
          <div style={{ maxWidth: 420, marginBottom: 12 }}>
            <div style={{ height: 8, borderRadius: 999, background: 'var(--border)', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${typeof update.info.percent === 'number' ? Math.max(0, Math.min(100, update.info.percent)) : 5}%`,
                  background: 'var(--brand-600)',
                  transition: 'width 0.25s ease'
                }}
              />
            </div>
          </div>
        )}
        <Row style={{ flexWrap: 'wrap' }}>
          <Button onClick={() => void runUpdateAction()} disabled={updateBusy || !window.punalFlexBilling?.autoUpdate}>
            {updateBusy ? <Loader2 size={16} className="spin" /> : <RefreshCw size={16} />} {updateLabel}
          </Button>
          {(update.state === 'error' || update.state === 'unavailable') && window.punalFlexBilling?.autoUpdate && (
            <Button variant="ghost" onClick={() => void update.check()} disabled={updateBusy}>Retry</Button>
          )}
        </Row>
        <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 10 }}>
          The app checks GitHub Releases automatically. It only restarts after the download has finished and
          been verified; your customers, invoices, ledger and settings are never touched by an update.
        </div>
      </Card>

      <Card title="Backup & Export" right={<Database size={18} color="var(--text-3)" />}>
        <div style={{ fontSize: 12.5, color: 'var(--text-3)', marginBottom: 14 }}>
          A backup includes customers, invoices, payments, ledger history, frame rates, business settings,
          payment QR settings and invoice counters. The cloud database is your primary backup (all devices stay in sync).
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Button variant="dark" onClick={() => void doBackup()} disabled={backingUp}>
            <Download size={16} /> {backingUp ? 'Exporting…' : 'Export Backup (JSON)'}
          </Button>
          <Button variant="ghost" onClick={() => setRestoreOpen(true)}>
            <Upload size={16} /> Restore Backup
          </Button>
          <Button variant="ghost" onClick={() => triggerTextDownload(invoicesToCSV(app.invoices), 'invoices.csv', 'text/csv')}>
            <FileSpreadsheet size={16} /> Invoices CSV
          </Button>
          <Button variant="ghost" onClick={() => triggerTextDownload(customersToCSV(app.customers), 'customers.csv', 'text/csv')}>
            <FileSpreadsheet size={16} /> Customers CSV
          </Button>
        </div>
      </Card>

      <Card title="Safe Cache" right={<Database size={18} color="var(--text-3)" />}>
        <div style={{ fontSize: 12.5, color: 'var(--text-3)', marginBottom: 14 }}>
          Clears only the app's disposable rendering cache (image thumbnails, temporary Chromium cache files).
          It never deletes customers, invoices, payments, ledger history, rates, business settings, sign-in
          sessions, localStorage, IndexedDB or the offline queue.
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <Button variant="dark" onClick={() => void cache.clearDisposableCache()} disabled={cache.state === 'clearing'}>
            <Upload size={16} /> {cache.state === 'clearing' ? 'Clearing…' : 'Clear Temporary Cache'}
          </Button>
          {(cache.state === 'cleared' || cache.state === 'error') && (
            <button type="button" className="link" onClick={() => cache.reset()}>
              {cache.state === 'cleared' ? `Cleared ${cache.clearedBytes ?? 0} bytes` : cache.error}
            </button>
          )}
        </div>
      </Card>

      <Card title="Account & App">
        <Row>
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ fontWeight: 700 }}>{app.user?.name}</div>
            <div style={{ color: 'var(--text-2)', fontSize: 13 }}>
              {app.user?.email || 'Demo account'} · {app.mode === 'cloud' ? 'Cloud sync enabled' : 'Demo mode — data on this device'}
            </div>
          </div>
          <Button variant="ghost" onClick={() => void app.signOut()}>
            <LogOut size={16} /> Sign out
          </Button>
        </Row>
        <div style={{ marginTop: 14, fontSize: 12.5, color: 'var(--text-3)' }}>
          {APP_NAME} v{runtimeVersion} · One account works on Web, Windows and Android.
        </div>
        <Row style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
          <Button variant="danger" onClick={() => setClearOpen(true)} disabled={clearing}>
            <Trash2 size={16} /> {clearing ? 'Clearing…' : 'Clear Data (All)'}
          </Button>
          <div style={{ fontSize: 12.5, color: 'var(--text-3)', maxWidth: 340 }}>
            Permanently deletes this account's customers, invoices, payments, ledger history and rates from the cloud database and this device's cache. Your sign-in stays active.
          </div>
        </Row>
      </Card>

      <ConfirmDialog
        open={clearOpen}
        title="Clear Data (All)?"
        danger
        confirmLabel="Clear everything"
        message={
          <div>
            This <b>permanently deletes ALL of this account's business data</b> — customers,
            invoices, payments, ledger/history and rates — from the <b>cloud database</b> and this
            device's cache. It cannot be undone. Your sign-in and Firebase account stay active.
            Continue?
          </div>
        }
        onConfirm={() => {
          setClearOpen(false);
          void doClearAll();
        }}
        onCancel={() => setClearOpen(false)}
      />
      <ConfirmDialog
        open={restoreOpen}
        title="Restore backup?"
        danger={false}
        confirmLabel="Choose file"
        message="Restoring merges the backup records into this account, overwriting documents with the same ID. Continue?"
        onConfirm={() => fileRef.current?.click()}
        onCancel={() => setRestoreOpen(false)}
      />
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        style={{ display: 'none' }}
        onChange={(e) => {
          void onRestoreFile(e.target.files?.[0]);
          setRestoreOpen(false);
        }}
      />
    </div>
  );
}
