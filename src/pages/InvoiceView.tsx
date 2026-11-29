import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Printer, FileDown, Image as ImageIcon, Pencil, HandCoins, Trash2 } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { InvoiceDocument } from '../components/InvoiceDocument';
import { downloadInvoiceJpg, downloadInvoicePdf, invoiceFileName, printInvoice } from '../services/export';
import { recordPayment } from '../services/payments';
import { deleteInvoice } from '../services/invoices';
import { Button, ConfirmDialog, Field, Modal, Spinner, useToast } from '../components/ui';
import { formatINR, formatDate } from '../lib/format';

export function InvoiceViewPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const app = useApp();

  const invoice = useMemo(() => app.invoices.find((i) => i.id === id), [app.invoices, id]);
  // Payment records for this invoice, oldest first (each keeps its own Payment Date).
  const invoicePayments = useMemo(
    () => app.payments.filter((p) => p.invoiceId === id).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)),
    [app.payments, id]
  );
  const [exporting, setExporting] = useState<'pdf' | 'jpg' | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payMethod, setPayMethod] = useState('Cash');
  const [payNote, setPayNote] = useState('');
  const [payBusy, setPayBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const printRootRef = useRef<HTMLDivElement>(null);
  const scaleWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (params.get('new') === '1') {
      toast('Invoice saved successfully', 'success');
      params.delete('new');
      setParams(params, { replace: true });
    }
  }, [params, setParams, toast]);

  if (!invoice) {
    return (
      <div className="page">
        <Spinner label="Loading invoice…" />
      </div>
    );
  }

  const el = () => printRootRef.current?.querySelector('#invoice-paper') as HTMLElement | null;

  /** Temporarily un-zoom the scale wrapper so export captures the full 794px paper. */
  const captureNode = async <T,>(fn: () => Promise<T>): Promise<T> => {
    const wrap = scaleWrapRef.current;
    const prev = wrap?.style.zoom;
    if (wrap) wrap.style.zoom = '1';
    try {
      return await fn();
    } finally {
      if (wrap) wrap.style.zoom = prev || '';
    }
  };

  const doPdf = async () => {
    const node = el();
    if (!node) return;
    setExporting('pdf');
    try {
      await captureNode(() => downloadInvoicePdf(node, invoiceFileName(invoice.date, invoice.customer.name, invoice.number, 'pdf')));
      toast('PDF downloaded', 'success');
    } catch (e) {
      toast('PDF generation failed: ' + (e as Error).message, 'error');
    } finally {
      setExporting(null);
    }
  };

  const doJpg = async () => {
    const node = el();
    if (!node) return;
    setExporting('jpg');
    try {
      await captureNode(() => downloadInvoiceJpg(node, invoiceFileName(invoice.date, invoice.customer.name, invoice.number, 'jpg')));
      toast('JPG downloaded', 'success');
    } catch (e) {
      toast('JPG generation failed: ' + (e as Error).message, 'error');
    } finally {
      setExporting(null);
    }
  };

  const doPayment = async () => {
    setPayBusy(true);
    try {
      // Payments are customer-level: recorded against the whole account (no
      // invoice selection, no balance cap) and allocated oldest-first. Any
      // amount above the balance due becomes advance credit.
      await recordPayment(app.service, invoice.customerId, {
        amount: parseFloat(payAmount) || 0,
        date: payDate,
        method: payMethod,
        note: payNote
      });
      toast('Payment recorded', 'success');
      setPayOpen(false);
      setPayAmount('');
      setPayNote('');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setPayBusy(false);
    }
  };

  const doDelete = async () => {
    try {
      // Deletes the bill TOGETHER with its ledger debit and its bill-time
      // receipts, so the outstanding balance drops immediately instead of
      // keeping a deleted bill on the books.
      await deleteInvoice(app.service, invoice.id);
      toast('Invoice deleted', 'info');
      navigate('/invoices');
    } catch (e) {
      toast('Could not delete the invoice: ' + (e as Error).message, 'error');
    }
  };

  const statusLabel = invoice.status === 'paid' ? 'Paid' : invoice.status === 'partial' ? 'Partial' : 'Credit';

  return (
    <div className="page invoice-detail-page">
      <div className="invoice-detail-bar">
        <div className="invoice-detail-heading">
          <button type="button" className="link-back" onClick={() => navigate(-1)}>
            <ArrowLeft size={14} /> Back
          </button>
          <div>
            <div className="page-eyebrow">Saved bill</div>
            <h1 className="page-title">{invoice.number}</h1>
            <p className="page-sub">
              {invoice.customer.name} · {formatDate(invoice.date)}
            </p>
          </div>
        </div>
        <div className="invoice-detail-actions">
          {invoice.balance > 0 && (
            <Button variant="success" size="sm" onClick={() => setPayOpen(true)}>
              <HandCoins size={15} /> Payment
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={() => navigate(`/billing/${invoice.id}`)}>
            <Pencil size={15} /> Edit
          </Button>
          <Button variant="ghost" size="sm" style={{ color: 'var(--red)' }} onClick={() => setDeleteOpen(true)}>
            <Trash2 size={15} /> Delete
          </Button>
        </div>
      </div>

      <div className="invoice-detail">
        <div className="invoice-detail-main">
          <div className="invoice-paper-scroll">
            <div id="invoice-print-root" ref={printRootRef}>
              <ScaledPaper wrapRef={scaleWrapRef}>
                <InvoiceDocument invoice={invoice} business={app.business} payments={invoicePayments} />
              </ScaledPaper>
            </div>
          </div>
          <p className="page-sub" style={{ fontSize: 11.5 }}>
            PDF, JPG and Print all use this exact A4 layout — what you see is what your customer gets.
          </p>
        </div>

        <aside className="invoice-detail-side">
          <div className="card totals-panel">
            <h3>Bill summary</h3>
            <div className="invoice-side-rows">
              <div>
                <span>Invoice no</span>
                <strong>{invoice.number}</strong>
              </div>
              <div>
                <span>Bill date</span>
                <strong>{formatDate(invoice.date)}</strong>
              </div>
              <div>
                <span>Items</span>
                <strong>{invoice.items.length}</strong>
              </div>
              <div>
                <span>Subtotal</span>
                <strong>{formatINR(invoice.subtotal)}</strong>
              </div>
              <div>
                <span>Discount</span>
                <strong>− {formatINR(invoice.discount)}</strong>
              </div>
              <div>
                <span>Total</span>
                <strong>{formatINR(invoice.total)}</strong>
              </div>
              <div>
                <span>Paid</span>
                <strong style={{ color: 'var(--green)' }}>{formatINR(invoice.paid)}</strong>
              </div>
              <div className="invoice-side-balance">
                <span>Balance</span>
                <strong>{formatINR(invoice.balance)}</strong>
              </div>
            </div>
            <div className="status-row-wrap">
              <span className="stat-label" style={{ fontSize: 10.5 }}>Status</span>
              <span className={`pay-status pay-${invoice.status}`}>{statusLabel}</span>
            </div>
            <div className="invoice-quick">
              <Button onClick={() => void doPdf()} disabled={exporting !== null}>
                {exporting === 'pdf' ? <Spinner /> : <FileDown size={16} />} Download PDF
              </Button>
              <Button variant="dark" onClick={() => void doJpg()} disabled={exporting !== null}>
                {exporting === 'jpg' ? <Spinner /> : <ImageIcon size={16} />} Download JPG
              </Button>
              <Button variant="ghost" onClick={() => printInvoice()}>
                <Printer size={16} /> Print
              </Button>
            </div>
          </div>

          {invoicePayments.length > 0 && (
            <div className="card">
              <div className="card-head">
                <div className="card-title">Payments</div>
              </div>
              <div className="card-body">
                {invoicePayments.map((p) => (
                  <div className="list-row" key={p.id}>
                    <div className="list-row-main">
                      <strong>{formatINR(p.amount)}</strong>
                      <span>
                        {formatDate(p.date)} · {p.method}
                        {p.note ? ` · ${p.note}` : ''}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* payment modal — customer-level, no invoice required, no cap */}
      <Modal open={payOpen} title={`Record payment — ${invoice.customer.name}`} onClose={() => setPayOpen(false)} width={440}>
        <div style={{ fontSize: 12.5, color: 'var(--text-3)', marginBottom: 12 }}>
          Enter the full amount received (this bill's balance due is {formatINR(invoice.balance)}).
          Any amount above the balance due becomes advance credit for this customer's future bills.
        </div>
        <Field label="Amount (₹)">
          <input className="input" type="number" inputMode="decimal" placeholder="0" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} autoFocus />
        </Field>
        <div className="input-row">
          <Field label="Payment Date">
            <input className="input" type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
          </Field>
          <Field label="Method">
            <select className="select" value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
              <option>Cash</option>
              <option>UPI</option>
              <option>Card</option>
              <option>Bank Transfer</option>
              <option>Other</option>
            </select>
          </Field>
        </div>
        <Field label="Note (optional)">
          <input className="input" value={payNote} onChange={(e) => setPayNote(e.target.value)} placeholder="e.g. Paid via GPay" />
        </Field>
        <Button block size="lg" disabled={payBusy} onClick={() => void doPayment()}>
          {payBusy ? 'Saving…' : 'Save Payment'}
        </Button>
      </Modal>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete invoice?"
        message={`Invoice ${invoice.number} (${formatINR(invoice.total)}) will be permanently removed, together with its ledger entry and the cash recorded on it. The customer's outstanding balance is updated automatically.`}
        confirmLabel="Delete"
        onConfirm={() => void doDelete()}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}

/**
 * Scales the 794px A4 paper to fit small screens using CSS `zoom`
 * (supported by Chromium on Web, Windows and Android). Export functions
 * temporarily reset zoom to 1 so PDF/JPG always capture full resolution.
 */
function ScaledPaper({ children, wrapRef }: { children: ReactNode; wrapRef: React.RefObject<HTMLDivElement> }) {
  const outerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const measure = () => {
      const w = outerRef.current?.clientWidth || 794;
      setScale(Math.min(1, w / 794));
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (outerRef.current) ro.observe(outerRef.current);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  return (
    <div ref={outerRef} style={{ width: '100%', maxWidth: 794, margin: '0 auto' }}>
      <div className="invoice-scale-wrap" ref={wrapRef} style={{ zoom: scale }}>
        {children}
      </div>
    </div>
  );
}
