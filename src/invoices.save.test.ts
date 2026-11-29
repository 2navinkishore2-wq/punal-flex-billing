/**
 * End-to-end invoice SAVE regression tests against the app's real service code
 * (createInvoice / updateInvoice) on the LocalDataService backend.
 *
 * Regression: saving a bill used to fail with
 *   "Function setDoc() called with invalid data. Unsupported field value."
 * because the bill form left optional fields (`items[].designName`, `note`,
 * `width`, …) as `undefined`. Firestore rejects undefined ANYWHERE in a
 * document. These tests pin every save combination the owner listed, plus
 * interrupted-save retries, and assert no undefined ever reaches storage.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { DataService } from './services/data';
import type { Invoice, InvoiceDraft, InvoiceItem, LedgerEntry, Payment } from './lib/types';
import { LocalDataService } from './services/localService';
import { createCustomer } from './services/customers';
import { createInvoice, updateInvoice } from './services/invoices';
import { itemDescription } from './lib/types';
import { customerBalance } from './services/ledger';

function undefinedPaths(value: unknown, path = 'root'): string[] {
  if (value === undefined) return [path];
  if (Array.isArray(value)) return value.flatMap((v, i) => undefinedPaths(v, `${path}[${i}]`));
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => undefinedPaths(v, `${path}.${k}`));
  }
  return [];
}

const flexItem = (over: Partial<InvoiceItem> = {}): InvoiceItem => ({
  key: 'k-flex',
  product: 'FLEX',
  label: 'Flex',
  width: 10,
  height: 10,
  area: 100,
  unit: 'sq.ft',
  qty: 1,
  rate: 7.5,
  amount: 750,
  // Exactly what the form produces when the optional design name is empty:
  designName: undefined,
  ...over
});

describe('invoice saving', () => {
  let svc: DataService;
  let customerId: string;

  beforeEach(async () => {
    svc = new LocalDataService();
    const c = await createCustomer(svc, { name: 'Ramesh', phone: '9876543210', address: '', email: '' });
    customerId = c.id;
  });

  async function save(items: InvoiceItem[], extra: Partial<InvoiceDraft> = {}): Promise<Invoice> {
    return createInvoice(svc, {
      customerId,
      customer: { name: 'Ramesh', phone: '9876543210', address: '' },
      items,
      discountType: 'amount',
      discountValue: 0,
      paid: 0,
      date: '2026-11-29',
      ...extra
    });
  }

  const stored = async (id: string) =>
    (await svc.get<Record<string, unknown> & { id: string }>('invoices', id))!;

  it('saves a flex invoice WITHOUT a design name (undefined nested in items)', async () => {
    const inv = await save([flexItem()], { note: undefined });
    expect(inv.total).toBe(750);
    const doc = await stored(inv.id);
    expect(undefinedPaths(doc)).toEqual([]);
    expect(doc.note).toBe('');
    const items = doc.items as InvoiceItem[];
    expect('designName' in items[0]).toBe(false);
  });

  it('saves a flex invoice WITH a design name and shows it in preview/print', async () => {
    const inv = await save([flexItem({ designName: '  Sharma Wedding  ' })]);
    const doc = await stored(inv.id);
    const items = doc.items as InvoiceItem[];
    expect(items[0].designName).toBe('Sharma Wedding');
    expect(itemDescription(items[0])).toBe('Flex — Sharma Wedding');
    // Display-only: never affects the amount.
    expect(inv.total).toBe(750);
  });

  it('saves an invoice WITHOUT a note', async () => {
    const inv = await save([flexItem()]);
    expect((await stored(inv.id)).note).toBe('');
  });

  it('saves an unpaid (credit) invoice with the full balance outstanding', async () => {
    const inv = await save([flexItem()]);
    expect(inv.paid).toBe(0);
    expect(inv.balance).toBe(750);
    expect(inv.status).toBe('credit');
  });

  it('saves a fully paid invoice', async () => {
    const inv = await save([flexItem()], {
      paid: 750,
      payments: [{ amount: 750, date: '2026-11-29', method: 'Cash', note: '' }]
    });
    expect(inv.paid).toBe(750);
    expect(inv.balance).toBe(0);
    expect(inv.status).toBe('paid');
  });

  it('saves a partial-payment invoice and records the payment + ledger once', async () => {
    const inv = await save([flexItem()], {
      paid: 500,
      payments: [{ amount: 500, date: '2026-11-29', method: 'GPay', note: '' }]
    });
    expect(inv.paid).toBe(500);
    expect(inv.balance).toBe(250);
    expect(inv.status).toBe('partial');

    const ledger = await svc.query<LedgerEntry>('ledger');
    expect(ledger.filter((e) => e.invoiceId === inv.id)).toHaveLength(2);
    expect(customerBalance(ledger.filter((e) => e.customerId === customerId))).toBe(250);

    const payments = await svc.query<Payment>('payments');
    expect(payments.filter((p) => p.invoiceId === inv.id)).toHaveLength(1);
    expect(undefinedPaths(await stored(inv.id))).toEqual([]);
  });

  it('saves a FRAME invoice from the frame price table', async () => {
    const inv = await save([
      {
        key: 'k-frame',
        product: 'FRAME',
        label: 'Frame',
        qty: 2,
        rate: 450,
        amount: 900,
        unit: 'Nos.',
        frameSize: '12x18',
        frameThickness: 'oneInch',
        designName: undefined,
        note: '12×18 in · 1 inc'
      }
    ]);
    expect(inv.total).toBe(900);
    const items = (await stored(inv.id)).items as InvoiceItem[];
    expect(items[0].frameSize).toBe('12x18');
    expect(items[0].frameThickness).toBe('oneInch');
    expect(undefinedPaths(items)).toEqual([]);
  });

  it('saves a CUSTOM invoice', async () => {
    const inv = await save([
      {
        key: 'k-custom',
        product: 'CUSTOM',
        label: 'Banner Installation',
        qty: 1,
        rate: 1200,
        amount: 1200,
        unit: 'Nos.',
        note: 'Custom item',
        designName: undefined
      }
    ]);
    expect(inv.total).toBe(1200);
    const items = (await stored(inv.id)).items as InvoiceItem[];
    expect(items[0].label).toBe('Banner Installation');
    expect(undefinedPaths(items)).toEqual([]);
  });

  it('saves a mixed bill (flex + frame + custom) with a discount', async () => {
    const inv = await save(
      [
        flexItem(),
        { key: 'k-frame', product: 'FRAME', label: 'Frame', qty: 1, rate: 450, amount: 450, unit: 'Nos.', frameSize: '12x18', frameThickness: 'beading' },
        { key: 'k-custom', product: 'CUSTOM', label: 'Design charge', qty: 1, rate: 100, amount: 100, unit: 'Nos.', note: 'Custom item' }
      ],
      { discountType: 'percent', discountValue: 10, note: 'Delivery Friday' }
    );
    // 750 + 450 + 100 = 1300, less 10% = 1170
    expect(inv.subtotal).toBe(1300);
    expect(inv.discount).toBe(130);
    expect(inv.total).toBe(1170);
    expect((await stored(inv.id)).note).toBe('Delivery Friday');
  });

  it('clearing the design name and note on an existing invoice clears them in storage', async () => {
    const inv = await save([flexItem({ designName: 'Old Design' })], { note: 'Old note' });
    const current = (await svc.get<Invoice>('invoices', inv.id))!;
    await updateInvoice(svc, current, {
      customerId,
      customer: { name: 'Ramesh', phone: '9876543210', address: '' },
      items: [flexItem({ designName: undefined })],
      discountType: 'amount',
      discountValue: 0,
      paid: 0,
      date: '2026-11-29',
      note: ''
    });
    const doc = await stored(inv.id);
    expect(doc.note).toBe('');
    const items = doc.items as InvoiceItem[];
    expect('designName' in items[0]).toBe(false);
    expect(undefinedPaths(doc)).toEqual([]);
    expect(doc.total).toBe(750);
  });

  it('does not create a duplicate invoice when the same draft is saved twice', async () => {
    const draft: InvoiceDraft = {
      customerId,
      customer: { name: 'Ramesh', phone: '9876543210', address: '' },
      items: [flexItem()],
      discountType: 'amount',
      discountValue: 0,
      paid: 0,
      date: '2026-11-29'
    };
    await createInvoice(svc, draft, { id: 'attempt-1' });
    const retried = await createInvoice(svc, draft, { id: 'attempt-1', resume: true });
    const invoices = await svc.query<Invoice>('invoices');
    expect(invoices).toHaveLength(1);
    expect(retried.id).toBe('attempt-1');
    const ledger = await svc.query<LedgerEntry>('ledger');
    expect(ledger.filter((e) => e.invoiceId === 'attempt-1')).toHaveLength(1);
  });

  it('resumes an interrupted save without duplicating the invoice, ledger or payment', async () => {
    // First attempt: the payment write blows up after the invoice + its ledger
    // row were already written (e.g. connection drops mid-save).
    const flaky = failingOnceOnPayment(svc);
    const draft: InvoiceDraft = {
      customerId,
      customer: { name: 'Ramesh', phone: '9876543210', address: '' },
      items: [flexItem()],
      discountType: 'amount',
      discountValue: 0,
      paid: 500,
      date: '2026-11-29',
      payments: [{ amount: 500, date: '2026-11-29', method: 'Cash', note: '' }]
    };
    await expect(createInvoice(flaky, draft, { id: 'attempt-retry' })).rejects.toThrow();

    // User presses Save again (same draft) → the SAME bill is completed.
    const inv = await createInvoice(svc, draft, { id: 'attempt-retry', resume: true });
    expect(inv.id).toBe('attempt-retry');
    expect(inv.total).toBe(750);

    const invoices = await svc.query<Invoice>('invoices');
    expect(invoices).toHaveLength(1);
    const ledger = await svc.query<LedgerEntry>('ledger');
    expect(ledger.filter((e) => e.invoiceId === inv.id)).toHaveLength(2);
    expect(customerBalance(ledger.filter((e) => e.customerId === customerId))).toBe(250);
    const payments = await svc.query<Payment>('payments');
    expect(payments.filter((p) => p.invoiceId === inv.id)).toHaveLength(1);
  });

  it('an edited draft reuses the same invoice document instead of adding a second bill', async () => {
    const draft: InvoiceDraft = {
      customerId,
      customer: { name: 'Ramesh', phone: '9876543210', address: '' },
      items: [flexItem()],
      discountType: 'amount',
      discountValue: 0,
      paid: 200,
      date: '2026-11-29',
      payments: [{ amount: 200, date: '2026-11-29', method: 'Cash', note: '' }]
    };
    await expect(createInvoice(failingOnceOnPayment(svc), draft, { id: 'attempt-edit' })).rejects.toThrow();
    const changed: InvoiceDraft = { ...draft, items: [flexItem({ qty: 2, amount: 1500 })] };
    const inv = await createInvoice(svc, changed, { id: 'attempt-edit', resume: false });
    expect(inv.total).toBe(1500);
    expect(await svc.query<Invoice>('invoices')).toHaveLength(1);
  });
});

/** Wraps a service so the first payment write rejects (interrupted save). */
function failingOnceOnPayment(inner: DataService): DataService {
  let failed = false;
  return new Proxy(inner, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (prop === 'add' && typeof value === 'function') {
        return async (name: string, data: Record<string, unknown>) => {
          if (!failed && name === 'payments') {
            failed = true;
            throw new Error('Connection lost while saving.');
          }
          return (value as (n: string, d: Record<string, unknown>) => Promise<string>).call(target, name, data);
        };
      }
      return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value;
    }
  });
}
