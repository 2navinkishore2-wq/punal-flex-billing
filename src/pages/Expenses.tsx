import { useMemo, useState } from 'react';
import { Wallet, Plus, Pencil, Trash2, TrendingDown, TrendingUp, Scale } from 'lucide-react';
import { useApp } from '../store/AppContext';
import type { Expense } from '../lib/types';
import {
  EXPENSE_CATEGORIES,
  createExpense,
  deleteExpense,
  expenseTotals,
  expensesByCategory,
  expensesForMonth,
  monthOf,
  updateExpense,
  validateExpense,
  type ExpenseInput
} from '../services/expenses';
import { Button, Card, ConfirmDialog, EmptyState, Field, Modal, StatCard, useToast } from '../components/ui';
import { formatDate, formatINR, todayISO } from '../lib/format';
import { round2 } from '../lib/money';
import { PAYMENT_METHODS } from '../lib/constants';

function inputFrom(expense: Expense): ExpenseInput {
  return {
    date: expense.date,
    category: expense.category,
    description: expense.description ?? '',
    amount: String(expense.amount ?? ''),
    method: expense.method || 'Cash',
    note: expense.note ?? ''
  };
}

export function ExpensesPage() {
  const { expenses, invoices, service } = useApp();
  const toast = useToast();
  const today = todayISO();

  const [month, setMonth] = useState(monthOf(today));
  const [draft, setDraft] = useState<ExpenseInput | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const [busy, setBusy] = useState(false);

  const rows = useMemo(() => expensesForMonth(expenses, month), [expenses, month]);
  const totals = useMemo(() => expenseTotals(expenses, today), [expenses, today]);
  const byCategory = useMemo(() => expensesByCategory(rows), [rows]);

  // Income side is read-only: billed value of this month's invoices. It never
  // changes an invoice, a payment or a ledger balance.
  const monthIncome = useMemo(
    () => round2(invoices.filter((i) => monthOf(i.date) === month).reduce((sum, i) => sum + i.total, 0)),
    [invoices, month]
  );
  const monthExpenses = useMemo(
    () => round2(expenses.filter((e) => monthOf(e.date) === month).reduce((sum, e) => sum + e.amount, 0)),
    [expenses, month]
  );

  const openAdd = () => {
    setEditingId(null);
    setDraft({ date: today, category: '', description: '', amount: '', method: 'Cash', note: '' });
    setError('');
  };

  const openEdit = (expense: Expense) => {
    setEditingId(expense.id);
    setDraft(inputFrom(expense));
    setError('');
  };

  const save = async () => {
    if (!draft) return;
    const invalid = validateExpense(draft);
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (editingId) {
        await updateExpense(service, editingId, draft);
        toast('Expense updated', 'success');
      } else {
        await createExpense(service, draft);
        toast('Expense added', 'success');
      }
      setDraft(null);
      setEditingId(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await deleteExpense(service, deleting.id);
      toast('Expense deleted', 'info');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
    setDeleting(null);
  };

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-head-titles">
          <div className="page-eyebrow">Management</div>
          <h1 className="page-title">Expenses</h1>
          <p className="page-sub">Material, ink, rent and other business costs — kept separate from sales</p>
        </div>
        <div className="page-head-actions">
          <Button onClick={openAdd}>
            <Plus size={17} /> Add Expense
          </Button>
        </div>
      </div>

      <div className="grid grid-4" style={{ marginBottom: 16 }}>
        <StatCard label="This Month" value={formatINR(totals.month)} icon={<Wallet size={17} />} tone="amber" />
        <StatCard label="Today" value={formatINR(totals.today)} icon={<TrendingDown size={17} />} tone="red" />
        <StatCard label="All Time" value={formatINR(totals.all)} icon={<Scale size={17} />} tone="navy" />
        <StatCard label="This Month's Bills" value={formatINR(monthIncome)} icon={<TrendingUp size={17} />} tone="green" />
      </div>

      <div className="grid grid-2" style={{ marginBottom: 16 }}>
        <Card title="Income & Expenditure" right={<span style={{ fontSize: 12.5, color: 'var(--text-3)' }}>{month}</span>}>
          <div className="table-wrap">
            <table className="tbl">
              <tbody>
                <tr>
                  <td>Billed (income)</td>
                  <td className="num" style={{ fontWeight: 700 }}>{formatINR(monthIncome)}</td>
                </tr>
                <tr>
                  <td>Expenses</td>
                  <td className="num" style={{ fontWeight: 700, color: 'var(--red)' }}>− {formatINR(monthExpenses)}</td>
                </tr>
                <tr>
                  <td style={{ fontWeight: 800 }}>Net</td>
                  <td className="num" style={{ fontWeight: 800 }}>{formatINR(round2(monthIncome - monthExpenses))}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 8, marginBottom: 0 }}>
            Billed value for the month, not collected cash or profit.
          </p>
        </Card>

        <Card title="By Category" right={<span style={{ fontSize: 12.5, color: 'var(--text-3)' }}>{rows.length} entries</span>}>
          {byCategory.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-3)', margin: 0 }}>No expenses recorded for this month.</p>
          ) : (
            <div className="table-wrap">
              <table className="tbl">
                <tbody>
                  {byCategory.slice(0, 6).map((c) => (
                    <tr key={c.category}>
                      <td>{c.category}</td>
                      <td className="num" style={{ fontWeight: 700 }}>{formatINR(c.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <Card
        title="Expense History"
        right={
          <input
            className="input"
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            style={{ width: 160, padding: '6px 10px' }}
            aria-label="Filter expenses by month"
          />
        }
      >
        {rows.length === 0 ? (
          <EmptyState
            icon={<Wallet size={24} />}
            title={month ? 'No expenses for this month' : 'No expenses yet'}
            text="Record what you spend so the monthly summary shows real costs."
            action={<Button onClick={openAdd}><Plus size={16} /> Add Expense</Button>}
          />
        ) : (
          <div className="table-wrap">
            <table className="tbl stack-cards">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Category</th>
                  <th>Description</th>
                  <th>Paid By</th>
                  <th className="num">Amount</th>
                  <th className="actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((expense) => (
                  <tr key={expense.id}>
                    <td data-label="Date">{formatDate(expense.date)}</td>
                    <td data-label="Category"><b>{expense.category}</b></td>
                    <td data-label="Description" style={{ color: 'var(--text-2)' }}>{expense.description || expense.note || '—'}</td>
                    <td data-label="Paid By">{expense.method}</td>
                    <td className="num" data-label="Amount" style={{ fontWeight: 700 }}>{formatINR(expense.amount)}</td>
                    <td className="actions">
                      <button className="icon-btn" style={{ marginRight: 6 }} onClick={() => openEdit(expense)} title="Edit">
                        <Pencil size={15} />
                      </button>
                      <button className="icon-btn danger" onClick={() => setDeleting(expense)} title="Delete">
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={!!draft} title={editingId ? 'Edit Expense' : 'Add Expense'} onClose={() => setDraft(null)} width={460}>
        {draft && (
          <>
            <Field label="Date">
              <input className="input" type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
            </Field>
            <Field label="Category *">
              <input
                className="input"
                list="expense-categories"
                value={draft.category}
                onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                placeholder="e.g. Flex Material"
              />
              <datalist id="expense-categories">
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </Field>
            <Field label="Description (optional)">
              <input
                className="input"
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                placeholder="What was bought"
              />
            </Field>
            <Field label="Amount *">
              <input
                className="input"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={draft.amount}
                onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
                placeholder="0.00"
              />
            </Field>
            <Field label="Paid By">
              <select className="select" value={draft.method} onChange={(e) => setDraft({ ...draft, method: e.target.value })}>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </Field>
            <Field label="Note (optional)">
              <input className="input" value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
            </Field>
            {error && <div className="form-error" style={{ marginBottom: 10 }}>{error}</div>}
            <Button block size="lg" disabled={busy} onClick={() => void save()}>
              {busy ? 'Saving…' : editingId ? 'Save Changes' : 'Add Expense'}
            </Button>
          </>
        )}
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        title="Delete this expense?"
        message={deleting ? `${deleting.category} — ${formatINR(deleting.amount)} on ${formatDate(deleting.date)} will be removed.` : ''}
        confirmLabel="Delete"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
