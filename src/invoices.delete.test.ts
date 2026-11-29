// @vitest-environment jsdom
/**
 * REGRESSION — deleting an invoice must remove its outstanding balance.
 *
 * The bug: InvoiceView deleted only the `invoices` document, leaving the
 * bill's ledger debit (+total) and its bill-time receipts in place. Because
 * every screen derives outstanding money from the ledger, the "deleted" bill
 * stayed on the books for ever — deleting every invoice still showed e.g.
 * ₹2,625 outstanding.
 *
 * These tests exercise the real service code on the device-local backend
 * (same DataService contract as Firestore) and pin the required behaviour:
 *  - unpaid invoice deletion removes its full contribution,
 *  - partially paid removes only the remaining unpaid part (its own cash goes),
 *  - fully paid changes nothing for unrelated balances,
 *  - customer-level receipts are preserved and re-allocated, never deleted,
 *  - pre-fix stale references are repaired,
 *  - the dashboard/customers/ledger figures all agree afterwards.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { Customer, Invoice, InvoiceDraft, InvoiceItem, LedgerEntry, Payment } from './lib/types';
import { LocalDataService } from './services/localService';
import { createCustomer } from './services/customers';
import {
  createInvoice,
  deleteInvoice,
  reallocateCustomerInvoices,
  repairOrphanedInvoiceReferences
} from './services/invoices';
import { recordPayment } from './services/payments';
import { customerBalance, totalOutstandingFromLedger } from './services/ledger';

const customItem = (amount: number): InvoiceItem => ({
  key: `k-${amount}`,
  product: 'CUSTOM',
  label: `Board ${amount}`,
  qty: 1,
  rate: amount,
  amount,
  unit: 'Nos.',
  note: 'Custom'
});

function draft(customer: Customer, amount: number, over: Partial<InvoiceDraft> = {}): InvoiceDraft {
  return {
    customerId: customer.id,
    customer: { name: customer.name, phone: customer.phone ?? '', address: customer.address ?? '' },
    items: [customItem(amount)],
    discountType: 'amount',
    discountValue: 0,
    paid: 0,
    date: '2026-11-29',
    ...over
  };
}

async function bootstrap() {
  const svc = new LocalDataService();
  await svc.signInDemo('Shop Owner');
  const customer = await createCustomer(svc, { name: 'Mani', phone: '9876543210', address: '', email: '' });
  return { svc, customer };
}

const ledgerOf = async (svc: LocalDataService, customerId: string) =>
  (await svc.query<LedgerEntry>('ledger')).filter((e) => e.customerId === customerId);

const invoicesOf = async (svc: LocalDataService, customerId: string) =>
  (await svc.query<Invoice>('invoices')).filter((i) => i.customerId === customerId);

/** What the Dashboard's Outstanding card shows (ledger-derived, per customer floored at 0). */
const dashboardOutstanding = async (svc: LocalDataService) =>
  totalOutstandingFromLedger(await svc.query<LedgerEntry>('ledger'));

const invoiceBalanceSum = async (svc: LocalDataService, customerId: string) => {
  const list = await invoicesOf(svc, customerId);
  return list.reduce((a, i) => a + Math.max(0, i.balance), 0);
};

beforeEach(() => {
  localStorage.clear();
});

describe('BUG 1 — deleting an invoice removes its outstanding balance', () => {
  it('owner scenario: ₹10,000 + ₹5,000 unpaid → 15,000 → delete A → 5,000 → delete B → 0', async () => {
    const { svc, customer } = await bootstrap();
    const a = await createInvoice(svc, draft(customer, 10000));
    const b = await createInvoice(svc, draft(customer, 5000));
    expect(await dashboardOutstanding(svc)).toBe(15000);

    await deleteInvoice(svc, a.id);
    expect(await dashboardOutstanding(svc)).toBe(5000);
    expect(await invoiceBalanceSum(svc, customer.id)).toBe(5000);

    await deleteInvoice(svc, b.id);
    expect(await dashboardOutstanding(svc)).toBe(0);
    expect(await invoiceBalanceSum(svc, customer.id)).toBe(0);
    expect(await invoicesOf(svc, customer.id)).toHaveLength(0);
    // No ledger or payment debris survives the deletion.
    expect(await ledgerOf(svc, customer.id)).toHaveLength(0);
    expect((await svc.query<Payment>('payments')).filter((p) => p.customerId === customer.id)).toHaveLength(0);
  });

  it('credit (unpaid) invoice: its full total leaves the books', async () => {
    const { svc, customer } = await bootstrap();
    const inv = await createInvoice(svc, draft(customer, 8000));
    expect(inv.status).toBe('credit');
    expect(await dashboardOutstanding(svc)).toBe(8000);

    const result = await deleteInvoice(svc, inv.id);
    expect(result.removedLedgerEntries).toBe(1); // the invoice debit
    expect(result.removedPayments).toBe(0);
    expect(await dashboardOutstanding(svc)).toBe(0);
    expect(customerBalance(await ledgerOf(svc, customer.id))).toBe(0);
  });

  it('partially paid invoice: only its remaining unpaid part disappears (its own cash goes with it)', async () => {
    const { svc, customer } = await bootstrap();
    const a = await createInvoice(svc, draft(customer, 1000, { paid: 400 })); // ₹600 outstanding
    await createInvoice(svc, draft(customer, 500)); // ₹500 outstanding
    expect(a.balance).toBe(600);
    expect(await dashboardOutstanding(svc)).toBe(1100);

    const result = await deleteInvoice(svc, a.id);
    expect(result.removedLedgerEntries).toBe(2); // debit + its ₹400 receipt
    expect(result.removedPayments).toBe(1); // the bill-time payment document
    expect(await dashboardOutstanding(svc)).toBe(500);

    const remaining = await invoicesOf(svc, customer.id);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].paid).toBe(0);
    expect(remaining[0].balance).toBe(500);
    expect((await svc.query<Payment>('payments')).filter((p) => p.customerId === customer.id)).toHaveLength(0);
  });

  it('fully paid invoice: deleting it never moves unrelated outstanding balances', async () => {
    const { svc, customer } = await bootstrap();
    const a = await createInvoice(svc, draft(customer, 1000, { paid: 1000 })); // fully paid
    const b = await createInvoice(svc, draft(customer, 500)); // unpaid
    expect(a.status).toBe('paid');
    expect(await dashboardOutstanding(svc)).toBe(500);

    await deleteInvoice(svc, a.id);

    expect(await dashboardOutstanding(svc)).toBe(500);
    const remaining = await invoicesOf(svc, customer.id);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe(b.id);
    expect(remaining[0].paid).toBe(0);
    expect(remaining[0].balance).toBe(500);
    expect(remaining[0].status).toBe('credit');
  });

  it('a customer-level receipt survives the deletion and is re-allocated to the remaining bill', async () => {
    const { svc, customer } = await bootstrap();
    const a = await createInvoice(svc, draft(customer, 1000)); // oldest
    const b = await createInvoice(svc, draft(customer, 1000));
    await recordPayment(svc, customer.id, { amount: 1500, date: '2026-11-29', method: 'Cash', note: '' });

    // Allocation: A ₹1,000 paid, B ₹500 paid → ₹500 still due, no credit.
    let list = await invoicesOf(svc, customer.id);
    expect(list.find((i) => i.id === a.id)!.balance).toBe(0);
    expect(list.find((i) => i.id === b.id)!.balance).toBe(500);
    expect(await dashboardOutstanding(svc)).toBe(500);

    await deleteInvoice(svc, a.id);

    // The ₹1,500 receipt is NOT deleted — it moves onto bill B, and the ₹500
    // excess becomes advance credit, exactly as the ledger says.
    list = await invoicesOf(svc, customer.id);
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(b.id);
    expect(list[0].paid).toBe(1000);
    expect(list[0].balance).toBe(0);
    expect(await dashboardOutstanding(svc)).toBe(0);
    expect(customerBalance(await ledgerOf(svc, customer.id))).toBe(-500);
    const payments = (await svc.query<Payment>('payments')).filter((p) => p.customerId === customer.id);
    expect(payments).toHaveLength(1);
    expect(payments[0].invoiceId).toBe(''); // customer-level receipt untouched
  });

  it('other customers and their records are never touched', async () => {
    const { svc, customer } = await bootstrap();
    const other = await createCustomer(svc, { name: 'Ravi', phone: '9000000000', address: '', email: '' });
    const mine = await createInvoice(svc, draft(customer, 2000));
    await createInvoice(svc, draft(other, 700));
    expect(await dashboardOutstanding(svc)).toBe(2700);

    await deleteInvoice(svc, mine.id);
    expect(await dashboardOutstanding(svc)).toBe(700);
    const otherInvoices = await invoicesOf(svc, other.id);
    expect(otherInvoices).toHaveLength(1);
    expect(otherInvoices[0].balance).toBe(700);
  });

  it('deleting twice is safe (retry after an interrupted delete)', async () => {
    const { svc, customer } = await bootstrap();
    const inv = await createInvoice(svc, draft(customer, 900));
    await deleteInvoice(svc, inv.id);
    const second = await deleteInvoice(svc, inv.id);
    expect(second.removedLedgerEntries).toBe(0);
    expect(await dashboardOutstanding(svc)).toBe(0);
  });

  it('dashboard, customers and ledger agree after a deletion', async () => {
    const { svc, customer } = await bootstrap();
    const a = await createInvoice(svc, draft(customer, 3000));
    await createInvoice(svc, draft(customer, 1250));
    await deleteInvoice(svc, a.id);

    const entries = await ledgerOf(svc, customer.id);
    const customerOutstanding = Math.max(0, customerBalance(entries));
    const invoicesOutstanding = await invoiceBalanceSum(svc, customer.id);
    expect(customerOutstanding).toBe(1250);
    expect(invoicesOutstanding).toBe(1250);
    expect(await dashboardOutstanding(svc)).toBe(customerOutstanding);
    // Ledger never shows a row for the deleted bill.
    expect(entries.some((e) => e.invoiceId === a.id)).toBe(false);
  });
});

describe('BUG 1 — repairing stale references from invoices deleted before the fix', () => {
  it('removes orphaned ledger rows and payment docs, leaving legitimate data alone', async () => {
    const { svc, customer } = await bootstrap();
    const live = await createInvoice(svc, draft(customer, 500));
    // What the old delete left behind: rows pointing at a bill that is gone.
    const goneId = 'deleted-bill-doc';
    await svc.add('ledger', {
      customerId: customer.id,
      type: 'invoice',
      date: '2026-11-20T10:00:00.000Z',
      paymentDate: '',
      description: 'Invoice PF-0001',
      invoiceId: goneId,
      invoiceNumber: 'PF-0001',
      amount: 2625,
      balanceAfter: 3125
    });
    await svc.add('payments', {
      customerId: customer.id,
      invoiceId: goneId,
      invoiceNumber: 'PF-0001',
      amount: 100,
      date: '2026-11-20',
      method: 'Cash',
      note: '',
      createdAt: '2026-11-20T10:00:00.000Z'
    });
    // A legitimate customer-level receipt must survive.
    const keptReceipt = await svc.add('ledger', {
      customerId: customer.id,
      type: 'payment',
      date: '2026-11-21T10:00:00.000Z',
      paymentDate: '2026-11-21',
      description: 'Payment received',
      invoiceId: '',
      invoiceNumber: '',
      amount: -50,
      balanceAfter: 500
    });

    // ₹500 live bill − ₹50 genuine receipt + ₹2,625 left by the deleted bill.
    expect(await dashboardOutstanding(svc)).toBe(3075); // the bug

    const repair = await repairOrphanedInvoiceReferences(svc);
    expect(repair.removedLedgerEntries).toBe(1);
    expect(repair.removedPayments).toBe(1);
    expect(repair.customers).toEqual([customer.id]);

    expect(await dashboardOutstanding(svc)).toBe(450); // ₹500 bill − ₹50 real receipt
    const entries = await ledgerOf(svc, customer.id);
    expect(entries.some((e) => e.id === keptReceipt)).toBe(true);
    expect(entries.some((e) => e.invoiceId === goneId)).toBe(false);
    expect((await svc.query<Payment>('payments')).filter((p) => p.invoiceId === goneId)).toHaveLength(0);

    // The live bill's allocation now reflects the money actually held.
    const liveAfter = (await invoicesOf(svc, customer.id)).find((i) => i.id === live.id)!;
    expect(liveAfter.balance).toBe(450);
  });

  it('a dry run reports what would be removed without writing anything', async () => {
    const { svc, customer } = await bootstrap();
    await svc.add('ledger', {
      customerId: customer.id,
      type: 'invoice',
      date: '2026-11-20T10:00:00.000Z',
      paymentDate: '',
      description: 'Invoice PF-0009',
      invoiceId: 'missing-9',
      invoiceNumber: 'PF-0009',
      amount: 2625,
      balanceAfter: 2625
    });
    const dry = await repairOrphanedInvoiceReferences(svc, { dryRun: true });
    expect(dry.removedLedgerEntries).toBe(1);
    expect(await dashboardOutstanding(svc)).toBe(2625);

    await repairOrphanedInvoiceReferences(svc);
    expect(await dashboardOutstanding(svc)).toBe(0);
  });

  it('is a no-op when nothing is stale (never touches valid invoices)', async () => {
    const { svc, customer } = await bootstrap();
    await createInvoice(svc, draft(customer, 750));
    const repair = await repairOrphanedInvoiceReferences(svc);
    expect(repair.removedLedgerEntries).toBe(0);
    expect(repair.removedPayments).toBe(0);
    expect(await dashboardOutstanding(svc)).toBe(750);
  });
});

describe('BUG 1 — reallocation helper keeps per-invoice figures matching the ledger', () => {
  it('leaves an already consistent account untouched and reports 0 changes', async () => {
    const { svc, customer } = await bootstrap();
    await createInvoice(svc, draft(customer, 1000, { paid: 250 }));
    await createInvoice(svc, draft(customer, 500));
    expect(await reallocateCustomerInvoices(svc, customer.id)).toBe(0);
    expect(await dashboardOutstanding(svc)).toBe(1250);
  });

  it('repairs a stale paid figure (e.g. from an old buggy deletion)', async () => {
    const { svc, customer } = await bootstrap();
    const inv = await createInvoice(svc, draft(customer, 1000));
    // Pretend a receipt was deleted elsewhere: the bill still says ₹0 paid but
    // no money is left on the account.
    await svc.set('invoices', inv.id, { paid: 1000, balance: 0, status: 'paid' });
    expect(await reallocateCustomerInvoices(svc, customer.id)).toBe(1);
    const fixed = (await invoicesOf(svc, customer.id))[0];
    expect(fixed.paid).toBe(0);
    expect(fixed.balance).toBe(1000);
    expect(fixed.status).toBe('credit');
  });
});
