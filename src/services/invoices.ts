import type { Invoice, InvoiceDraft, InvoiceItem, InvoiceStatus, LedgerEntry, Payment, PaymentDraft } from '../lib/types';
import { calcBalance, invoiceStatus, invoiceTotals } from '../lib/billing';
import { nowISO, todayISO } from '../lib/format';
import { add, round2, sub, sum } from '../lib/money';
import type { DataService } from './data';
import { addLedgerEntry } from './ledger';

/**
 * Normalize draft payments: an explicit list wins; otherwise the legacy
 * single `paid` amount becomes one cash payment on the Bill Date.
 */
function normalizePayments(draft: InvoiceDraft): PaymentDraft[] {
  if (draft.payments && draft.payments.length > 0) {
    return draft.payments.map((p) => ({
      amount: round2(Math.max(0, p.amount)),
      date: p.date || draft.date,
      method: p.method || 'Cash',
      note: p.note || ''
    }));
  }
  if (draft.paid > 0) {
    return [{ amount: round2(draft.paid), date: draft.date, method: 'Cash', note: 'Payment at billing time' }];
  }
  return [];
}

/**
 * Rebuild invoice items with ONLY the fields that actually have a value.
 *
 * The bill form leaves optional fields (`designName`, `frameSize`, `width`,
 * `note`…) undefined when they are not used. Firestore rejects a document
 * containing `undefined` anywhere — including nested inside this array — so
 * every optional field is dropped when empty and kept, unchanged, when set.
 * Numbers are copied as-is (never rounded here) so totals cannot drift.
 */
export function cleanItems(items: InvoiceItem[]): InvoiceItem[] {
  return items.map((item) => {
    const out: InvoiceItem = {
      key: item.key,
      product: item.product,
      label: item.label,
      qty: item.qty,
      rate: item.rate,
      amount: item.amount
    };
    if (item.width != null && Number.isFinite(item.width)) out.width = item.width;
    if (item.height != null && Number.isFinite(item.height)) out.height = item.height;
    if (item.area != null && Number.isFinite(item.area)) out.area = item.area;
    if (item.unit != null && item.unit !== '') out.unit = item.unit;
    if (item.note != null && item.note.trim() !== '') out.note = item.note;
    if (item.frameSize != null && item.frameSize !== '') out.frameSize = item.frameSize;
    if (item.frameThickness != null && item.frameThickness !== '') out.frameThickness = item.frameThickness;
    const designName = item.designName?.trim();
    if (designName) out.designName = designName;
    return out;
  });
}

/** Validate a draft before saving. Returns a friendly message or null. */
export function validateInvoiceDraft(draft: InvoiceDraft): string | null {
  if (!draft.customerId || !draft.customer.name) return 'Select a customer.';
  if (draft.items.length === 0) return 'Add at least one item.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date || '')) return 'Enter a valid Bill Date.';
  for (const item of draft.items) {
    if (!item.label) return 'Every item needs a name.';
    if (!Number.isFinite(item.rate) || item.rate < 0) return `Invalid rate for "${item.label}".`;
    if (!Number.isFinite(item.qty) || item.qty <= 0) return `Invalid quantity for "${item.label}".`;
    if (item.product === 'CUSTOM' && !item.note?.trim() && !item.label.trim()) return 'Enter the custom item name.';
    if (item.amount < 0) return `Invalid amount for "${item.label}".`;
  }
  for (const p of draft.payments || []) {
    if (!Number.isFinite(p.amount) || p.amount <= 0) return 'Every payment needs a valid amount.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date || '')) return 'Every payment needs a valid Payment Date.';
  }
  return null;
}

/**
 * The customer's current advance/credit balance (₹): how much of the money
 * they have paid is not yet covered by invoices. Derived from the ledger
 * (sum of all entries) — when the running balance is negative the customer is
 * ahead, and that credit automatically covers the next invoice.
 */
async function availableCredit(svc: DataService, customerId: string): Promise<number> {
  const all = await svc.query<LedgerEntry>('ledger');
  const balance = round2(
    sum(all.filter((e) => e.customerId === customerId).map((e) => Number(e.amount) || 0))
  );
  return round2(Math.max(0, -balance));
}

/** Payment records attached to one invoice (full list fetch = offline-safe). */
async function invoicePaymentRecords(svc: DataService, invoiceId: string): Promise<Payment[]> {
  const all = await svc.query<Payment>('payments', { orderBy: { field: 'createdAt', dir: 'desc' } });
  return all.filter((p) => p.invoiceId === invoiceId);
}

/**
 * Invoice settlement state: paid = billing-time cash + credit applied, capped
 * at the total (anything beyond becomes customer credit in the ledger).
 */
function settleInvoice(total: number, cashPaid: number, creditApplied: number): { paid: number; balance: number; status: InvoiceStatus } {
  const paid = round2(Math.min(Math.max(0, total), add(Math.max(0, cashPaid), Math.max(0, creditApplied))));
  const balance = calcBalance(total, paid);
  const status = invoiceStatus(total, paid);
  return { paid, balance, status };
}

/**
 * Make sure an invoice has its ledger + payment records, WITHOUT ever
 * duplicating or recomputing money that is already stored.
 *
 * Used both when a bill is first created and when an interrupted save is
 * resumed (see createInvoice): rows that already exist are left untouched, so
 * retrying a failed save can never double-count a payment or add a second
 * invoice debit. Payments are matched as a multiset (amount + date + method),
 * so an invoice with two identical cash payments still writes both.
 */
async function ensureInvoiceLedger(svc: DataService, invoice: Invoice, payments: PaymentDraft[]): Promise<void> {
  const ledger = await svc.query<LedgerEntry>('ledger');
  const hasInvoiceEntry = ledger.some((e) => e.invoiceId === invoice.id && e.type === 'invoice');
  if (!hasInvoiceEntry) {
    await addLedgerEntry(svc, {
      customerId: invoice.customerId,
      type: 'invoice',
      date: invoice.createdAt || nowISO(),
      description: `Invoice ${invoice.number}`,
      invoiceId: invoice.id,
      invoiceNumber: invoice.number,
      amount: invoice.total
    });
  }

  // The payment LEDGER row and the payment DOCUMENT are written separately, so
  // an interruption can leave either one behind. Each is matched on its own
  // (as a multiset, so two identical ₹500 payments still write twice) and only
  // the missing half is created — a retry can never duplicate a payment.
  const unmatchedLedger = ledger.filter((e) => e.invoiceId === invoice.id && e.type === 'payment');
  const unmatchedDocs = (await svc.query<Payment>('payments')).filter((r) => r.invoiceId === invoice.id);
  for (const p of payments) {
    const li = unmatchedLedger.findIndex((e) => round2(Math.abs(Number(e.amount) || 0)) === p.amount);
    if (li >= 0) unmatchedLedger.splice(li, 1);
    else {
      await addLedgerEntry(svc, {
        customerId: invoice.customerId,
        type: 'payment',
        date: invoice.createdAt || nowISO(),
        paymentDate: p.date,
        description: `Payment received — Invoice ${invoice.number}${p.method && p.method !== 'Cash' ? ` (${p.method})` : ''}`,
        invoiceId: invoice.id,
        invoiceNumber: invoice.number,
        amount: -p.amount
      });
    }

    const di = unmatchedDocs.findIndex(
      (r) => round2(Number(r.amount) || 0) === p.amount && r.date === p.date && (r.method || 'Cash') === p.method
    );
    if (di >= 0) {
      unmatchedDocs.splice(di, 1);
      continue;
    }
    await svc.add('payments', {
      customerId: invoice.customerId,
      invoiceId: invoice.id,
      invoiceNumber: invoice.number,
      amount: p.amount,
      date: p.date,
      method: p.method,
      note: p.note || '',
      createdAt: invoice.createdAt || nowISO()
    });
  }
}

export interface CreateInvoiceOptions {
  /**
   * Client-generated invoice document id. The bill screen keeps one id for the
   * draft it is editing, so if a save fails half-way (e.g. the invoice document
   * was written but a ledger write failed) pressing Save again completes THAT
   * bill instead of creating a duplicate.
   */
  id?: string;
  /** True when retrying the identical draft: finish the interrupted save
   * instead of rebuilding it (money already stored is never recomputed). */
  resume?: boolean;
}

/** Create a new invoice + ledger entries (invoice debit, optional payments).
 *
 * If the customer already has advance/credit (an earlier overpayment), that
 * credit is automatically applied to this invoice first: the invoice's `paid`
 * includes the applied credit, so the remaining balance is total − credit −
 * cash received at billing. The ledger only records the invoice's full total
 * and the actual cash payments — the credit itself is the customer's existing
 * (negative) running balance, so it carries forward naturally and is never
 * double-counted.
 */
export async function createInvoice(
  svc: DataService,
  draft: InvoiceDraft,
  opts: CreateInvoiceOptions = {}
): Promise<Invoice> {
  const err = validateInvoiceDraft(draft);
  if (err) throw new Error(err);
  const items = cleanItems(draft.items);
  const cleanDraft: InvoiceDraft = { ...draft, items, note: draft.note?.trim() || '' };

  // Retry path: this draft already has a document id. If that bill exists the
  // earlier attempt got at least as far as writing it — never create another.
  if (opts.id) {
    const existing = await svc.get<Invoice>('invoices', opts.id);
    if (existing) {
      if (!opts.resume) return updateInvoice(svc, existing, cleanDraft);
      await ensureInvoiceLedger(svc, existing, normalizePayments(cleanDraft));
      return existing;
    }
  }

  const billDate = cleanDraft.date || todayISO();
  const payments = normalizePayments(cleanDraft);
  const cashPaid = round2(sum(payments.map((p) => p.amount)));
  const t = invoiceTotals(items, cleanDraft.discountType, cleanDraft.discountValue);
  const credit = await availableCredit(svc, cleanDraft.customerId);
  const creditApplied = round2(Math.min(credit, Math.max(0, sub(t.total, cashPaid))));
  const { paid, balance, status } = settleInvoice(t.total, cashPaid, creditApplied);
  const prefix = await getInvoicePrefix(svc);
  const number = await svc.nextInvoiceNumber(prefix);
  const createdAt = nowISO();
  const payload = {
    number,
    date: billDate,
    customerId: cleanDraft.customerId,
    customer: cleanDraft.customer,
    items,
    subtotal: t.subtotal,
    discountType: cleanDraft.discountType,
    discountValue: cleanDraft.discountValue,
    discount: t.discount,
    total: t.total,
    paid,
    balance,
    status,
    creditApplied: creditApplied > 0 ? creditApplied : 0,
    note: cleanDraft.note || '',
    version: 1,
    createdAt,
    updatedAt: createdAt
  };
  const id = opts.id ? (await svc.set('invoices', opts.id, payload), opts.id) : await svc.add('invoices', payload);

  const invoice: Invoice = {
    id,
    ...payload
  };

  // Ledger: invoice debit (+total) and one payment record per payment, each
  // keeping its own Payment Date (may differ from the Bill Date).
  await ensureInvoiceLedger(svc, invoice, payments);

  return invoice;
}

/**
 * Update an existing invoice. Keeps the original number and behaves as if the
 * original invoice value was corrected:
 *
 *  - The invoice's ledger entry is UPDATED IN PLACE to the new total (no
 *    separate "Invoice X edited…" adjustment entry), so the customer statement
 *    shows only the FINAL invoice value and never internal edit rows.
 *  - Billing-time cash payment records (and their ledger entries) are
 *    reconciled to the draft: removed rows are deleted, new rows added, with
 *    each keeping its own Payment Date.
 *  - Payments previously allocated to this invoice from a customer-level
 *    "Receive Payment" are preserved, as is the credit applied at creation.
 *
 * Optional fields that the user cleared (design name, note, address…) are
 * written as '' / omitted, never as undefined, so clearing them actually
 * clears them in Firestore.
 *
 * The running balance shown to users is always recomputed from the ledger, so
 * the in-place rewrite never leaves a stale balance visible.
 */
export async function updateInvoice(svc: DataService, invoice: Invoice, draft: InvoiceDraft): Promise<Invoice> {
  const err = validateInvoiceDraft(draft);
  if (err) throw new Error(err);
  const items = cleanItems(draft.items);
  const note = draft.note?.trim() || '';
  const billDate = draft.date || todayISO();
  const payments = normalizePayments(draft);
  const cashPaidNew = round2(sum(payments.map((p) => p.amount)));
  const t = invoiceTotals(items, draft.discountType, draft.discountValue);
  const updatedAt = nowISO();

  // Use the freshest invoice doc: the passed snapshot may be stale (e.g. a
  // payment was recorded after the page loaded), so the paid/credit
  // decomposition below must never be built on old values.
  const current = (await svc.get<Invoice>('invoices', invoice.id)) || invoice;

  // Decompose the invoice's current paid: billing-time cash records + credit
  // applied at creation + cash allocated from customer-level payments.
  const oldRecords = await invoicePaymentRecords(svc, invoice.id);
  const billingCashOld = round2(sum(oldRecords.map((p) => p.amount)));
  const creditOld = Math.max(0, current.creditApplied || 0);
  const allocatedCashOld = round2(Math.max(0, sub(current.paid, add(billingCashOld, creditOld))));
  // Keep the previously applied credit (clamped to what the new total can use).
  const creditApplied = round2(Math.min(creditOld, Math.max(0, sub(t.total, add(allocatedCashOld, cashPaidNew)))));
  const { paid, balance, status } = settleInvoice(t.total, add(allocatedCashOld, cashPaidNew), creditOld);

  await svc.set('invoices', invoice.id, {
    date: billDate,
    customerId: draft.customerId,
    customer: draft.customer,
    items,
    subtotal: t.subtotal,
    discountType: draft.discountType,
    discountValue: draft.discountValue,
    discount: t.discount,
    total: t.total,
    paid,
    balance,
    status,
    creditApplied,
    note,
    version: (invoice.version || 1) + 1,
    updatedAt
  });

  // Rewrite the invoice's ledger entry to the corrected total — never an
  // "edited" adjustment row.
  const allLedger = await svc.query<LedgerEntry>('ledger');
  const invEntry = allLedger.find((e) => e.invoiceId === invoice.id && e.type === 'invoice');
  if (invEntry) {
    await svc.set('ledger', invEntry.id, {
      amount: t.total,
      description: `Invoice ${invoice.number}`,
      updatedAt
    });
  } else {
    // Safety net for legacy invoices without a ledger entry.
    await addLedgerEntry(svc, {
      customerId: draft.customerId,
      type: 'invoice',
      date: updatedAt,
      description: `Invoice ${invoice.number}`,
      invoiceId: invoice.id,
      invoiceNumber: invoice.number,
      amount: t.total
    });
  }

  // Reconcile billing-time payment records + their ledger entries to the draft.
  const oldLedgerPayments = allLedger.filter((e) => e.invoiceId === invoice.id && e.type === 'payment');
  for (const e of oldLedgerPayments) await svc.delete('ledger', e.id);
  for (const p of oldRecords) await svc.delete('payments', p.id);
  for (const p of payments) {
    await addLedgerEntry(svc, {
      customerId: draft.customerId,
      type: 'payment',
      date: updatedAt,
      paymentDate: p.date,
      description: `Payment received — Invoice ${invoice.number}${p.method && p.method !== 'Cash' ? ` (${p.method})` : ''}`,
      invoiceId: invoice.id,
      invoiceNumber: invoice.number,
      amount: -p.amount
    });
    await svc.add('payments', {
      customerId: draft.customerId,
      invoiceId: invoice.id,
      invoiceNumber: invoice.number,
      amount: p.amount,
      date: p.date,
      method: p.method,
      note: p.note || '',
      createdAt: updatedAt
    });
  }

  return {
    ...invoice,
    ...draft,
    items,
    note,
    subtotal: t.subtotal,
    discount: t.discount,
    discountValue: draft.discountValue,
    discountType: draft.discountType,
    total: t.total,
    paid,
    balance,
    status,
    creditApplied,
    version: (invoice.version || 1) + 1,
    updatedAt
  };
}

async function getInvoicePrefix(svc: DataService): Promise<string> {
  // Use a query (not getDoc): the app watches the settings collection on
  // load, so this query target is cached even when the business doc was never
  // created — getDoc of a missing doc would fail while offline.
  const settings = await svc.query<{ id: string; invoicePrefix?: string }>('settings');
  return settings.find((s) => s.id === 'business')?.invoicePrefix || 'PF';
}

/** Aggregate outstanding across all invoices (fallback if ledger unavailable). */
export function totalOutstanding(invoices: Invoice[]): number {
  return round2(invoices.reduce((acc, inv) => acc + Math.max(0, inv.balance), 0));
}

export function searchInvoices(
  invoices: Invoice[],
  term: string,
  statusFilter: 'all' | InvoiceStatus
): Invoice[] {
  let list = invoices;
  if (statusFilter !== 'all') list = list.filter((i) => i.status === statusFilter);
  const t = term.trim().toLowerCase();
  if (!t) return list;
  return list.filter(
    (i) =>
      i.number.toLowerCase().includes(t) ||
      i.customer.name.toLowerCase().includes(t) ||
      i.customer.phone.replace(/\s/g, '').includes(t.replace(/\s/g, '')) ||
      (i.date || '').includes(t)
  );
}
