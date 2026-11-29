/** Shared domain types for Punal Flex Billing. */
import type { PaymentQrSettings } from './payment';

export type ProductKey = 'FLEX' | 'VINYL' | 'STAR' | 'SUNPACK' | 'FRAME' | 'CUSTOM';

export interface AuthUser {
  uid: string;
  name: string;
  email: string | null;
  photoURL: string | null;
  isDemo: boolean;
}

export interface Customer {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  email: string | null;
  notes: string | null;
  createdAt: string; // ISO
  updatedAt: string; // ISO
}

export interface InvoiceItem {
  key: string; // unique within the invoice
  product: ProductKey;
  label: string; // display name, e.g. "Flex"
  width?: number;
  height?: number;
  area?: number; // sq.ft
  unit?: string; // e.g. "sq.ft", "Nos.", "m"
  qty: number;
  rate: number;
  amount: number;
  note?: string; // e.g. matched frame size + thickness, custom item description
  /** For FRAME items: the photo size from the frame price table, e.g. "12x18". */
  frameSize?: string;
  /** For FRAME items: the thickness option key, e.g. "oneInch". */
  frameThickness?: string;
  /** Optional Flex / Party / Design Name for display and export only. Never changes calculations. */
  designName?: string;
}

/** Legacy invoice items are loaded as-is and never lose a present field. */
export function cloneInvoiceItem(item: InvoiceItem): InvoiceItem {
  return {
    key: item.key,
    product: item.product,
    label: item.label,
    width: item.width,
    height: item.height,
    area: item.area,
    unit: item.unit,
    qty: item.qty,
    rate: item.rate,
    amount: item.amount,
    note: item.note,
    frameSize: item.frameSize,
    frameThickness: item.frameThickness,
    designName: item.designName
  };
}

/** Pick the best display description for an item, including the new design name when present. */
export function itemDescription(item: InvoiceItem): string {
  if (item.designName && item.designName.trim()) {
    const base = item.label || '';
    return base ? `${base} — ${item.designName.trim()}` : item.designName.trim();
  }
  return item.label;
}

export type InvoiceStatus = 'paid' | 'partial' | 'credit';

export interface InvoiceCustomerSnapshot {
  name: string;
  phone: string;
  address: string;
}

export interface Invoice {
  id: string;
  number: string;
  /** Bill Date — YYYY-MM-DD (local). The date the bill BELONGS to; never overwritten by payment dates. */
  date: string;
  customerId: string;
  customer: InvoiceCustomerSnapshot;
  items: InvoiceItem[];
  subtotal: number;
  discountType: 'amount' | 'percent';
  discountValue: number;
  discount: number;
  total: number;
  paid: number;
  balance: number;
  status: InvoiceStatus;
  note?: string;
  /** Portion of this invoice settled from the customer's advance/credit balance
   * (e.g. an earlier overpayment). Real money movement lives in the ledger;
   * this is a display record of how much of the credit was applied here. */
  creditApplied?: number;
  version: number;
  renumbered?: boolean; // true if sync reconciliation changed the number
  createdAt: string; // ISO
  updatedAt: string; // ISO
}

export type LedgerType = 'invoice' | 'payment' | 'adjustment';

export interface LedgerEntry {
  id: string;
  customerId: string;
  type: LedgerType;
  date: string; // ISO datetime (when the entry was recorded)
  /** Payment Date (YYYY-MM-DD) for payment entries — when the cash was actually received. */
  paymentDate?: string;
  description: string;
  invoiceId?: string;
  invoiceNumber?: string;
  /** Positive = added to customer balance (invoice / debit), negative = reduced (payment / credit). */
  amount: number;
  balanceAfter: number;
  createdAt: string; // ISO
}

export interface Payment {
  id: string;
  customerId: string;
  invoiceId: string;
  invoiceNumber: string;
  amount: number;
  date: string; // YYYY-MM-DD
  method: string; // Cash / UPI / Card / Other
  note: string;
  createdAt: string; // ISO
}

/**
 * One row of the Punal Photo Frame price table. `size` is the photo size in
 * inches (e.g. "12x18"); each thickness column is the FIXED price per frame
 * for that width option. `null` means that thickness is NOT offered for the
 * size (never 0 — 0 is not a valid price).
 */
export interface FramePrice {
  id: string;
  size: string; // e.g. "12x18"
  beading: number | null;
  oneInch: number | null;
  onePointFiveInch: number | null;
  twoInch: number | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductRates {
  flex: number;
  vinyl: number;
  star: number;
  sunpack: number;
}

export interface BusinessSettings {
  address: string | null;
  phone: string | null;
  email: string | null;
  gst: string | null;
  invoicePrefix: string | null;
  footer: string | null;
  paymentNote: string | null;
  /** Show the per-item Rate column on the customer invoice (display only —
   * never affects the stored rate or the amount calculation). Default OFF. */
  showRateOnInvoice: boolean | null;
  /** Interface theme id (see lib/themes.ts). Invoice output never uses it. */
  themeId: string | null;
  /**
   * Optional payment QR shown on invoices ("Scan & Pay"). Absent on legacy
   * settings documents; a missing value means "off".
   */
  payment?: PaymentQrSettings | null;
}

/**
 * A business expense (flex material, ink, rent, salary…).
 *
 * Purely additive: it lives in its own `expenses` collection and never touches
 * invoices, payments, ledger balances or any existing financial record.
 */
export interface Expense {
  id: string;
  /** Expense date — YYYY-MM-DD (local). */
  date: string;
  category: string;
  description: string;
  amount: number;
  method: string; // Cash / UPI / Card / Bank Transfer / Other
  note: string;
  createdAt: string; // ISO
  updatedAt: string; // ISO
}

export type SyncStatus = 'synced' | 'syncing' | 'offline' | 'error';

export interface DashboardStats {
  todaySales: number;
  todayBills: number;
  totalCustomers: number;
  totalOutstanding: number;
  recentInvoices: Invoice[];
  recentCustomers: Customer[];
}

/** One cash payment entered at billing time (or via Record Payment). */
export interface PaymentDraft {
  amount: number;
  /** Payment Date — YYYY-MM-DD. When the money was actually received (may differ from the Bill Date). */
  date: string;
  method: string;
  note?: string;
}

export interface InvoiceDraft {
  customerId: string;
  customer: InvoiceCustomerSnapshot;
  items: InvoiceItem[];
  discountType: 'amount' | 'percent';
  discountValue: number;
  /** Total paid — normally the sum of `payments`. Kept for backward compatibility. */
  paid: number;
  /** Bill Date — YYYY-MM-DD. */
  date: string;
  /** Optional per-payment records (each with its own Payment Date). When absent, `paid` is recorded as a single cash payment on the Bill Date. */
  payments?: PaymentDraft[];
  note?: string;
}

export interface AppContextData {
  service: import('../services/data').DataService;
  uid: string;
}
