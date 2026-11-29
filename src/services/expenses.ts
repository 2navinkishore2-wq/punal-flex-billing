import type { Expense } from '../lib/types';
import { round2 } from '../lib/money';
import type { DataService } from './data';

/**
 * Expense management for Punal Flex Billing.
 *
 * Expenses are recorded in their own `expenses` collection. They are reporting
 * data only: no invoice, payment, ledger entry, outstanding balance or bill
 * total is ever read from or written to this collection.
 */

export const EXPENSE_CATEGORIES = [
  'Flex Material',
  'Vinyl',
  'Star Flex',
  'Sunpack',
  'Frame Material',
  'Ink & Printing',
  'Rent',
  'Salary',
  'Electricity',
  'Transport',
  'Maintenance',
  'Other'
];

export interface ExpenseInput {
  date: string;
  category: string;
  description: string;
  amount: number | string;
  method: string;
  note: string;
}

export function emptyExpenseInput(date: string): ExpenseInput {
  return { date, category: '', description: '', amount: '', method: 'Cash', note: '' };
}

export function expenseAmount(input: ExpenseInput): number {
  const raw = typeof input.amount === 'string' ? input.amount.trim() : input.amount;
  const value = typeof raw === 'string' ? Number(raw) : raw;
  return Number.isFinite(value) ? round2(value) : NaN;
}

export function validateExpense(input: ExpenseInput): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date.trim())) return 'Choose a valid expense date.';
  if (!input.category.trim()) return 'Choose or type an expense category.';
  const amount = expenseAmount(input);
  if (!Number.isFinite(amount) || amount <= 0) return 'Enter an amount greater than zero.';
  return null;
}

function toRecord(input: ExpenseInput) {
  return {
    date: input.date.trim(),
    category: input.category.trim(),
    description: input.description.trim(),
    amount: expenseAmount(input),
    method: input.method || 'Cash',
    note: input.note.trim()
  };
}

export async function createExpense(svc: DataService, input: ExpenseInput): Promise<void> {
  const error = validateExpense(input);
  if (error) throw new Error(error);
  await svc.add('expenses', toRecord(input));
}

export async function updateExpense(svc: DataService, id: string, input: ExpenseInput): Promise<void> {
  const error = validateExpense(input);
  if (error) throw new Error(error);
  await svc.set('expenses', id, toRecord(input));
}

export async function deleteExpense(svc: DataService, id: string): Promise<void> {
  await svc.delete('expenses', id);
}

/** `YYYY-MM` key for grouping, matching the `month` input value. */
export function monthOf(date: string): string {
  return (date || '').slice(0, 7);
}

export function expensesForMonth(expenses: Expense[], month: string): Expense[] {
  return expenses
    .filter((e) => !month || monthOf(e.date) === month)
    .slice()
    .sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      if (a.createdAt === b.createdAt) return 0; // stable: keep the loaded order
      return a.createdAt < b.createdAt ? 1 : -1;
    });
}

export function sumExpenses(expenses: Expense[]): number {
  return round2(expenses.reduce((sum, e) => sum + (Number.isFinite(e.amount) ? e.amount : 0), 0));
}

export function expenseTotals(expenses: Expense[], today: string): { today: number; month: number; all: number } {
  const month = monthOf(today);
  return {
    today: sumExpenses(expenses.filter((e) => e.date === today)),
    month: sumExpenses(expenses.filter((e) => monthOf(e.date) === month)),
    all: sumExpenses(expenses)
  };
}

/** Category breakdown for the selected month, largest first. */
export function expensesByCategory(expenses: Expense[]): { category: string; amount: number }[] {
  const map = new Map<string, number>();
  for (const e of expenses) {
    const key = (e.category || 'Other').trim() || 'Other';
    map.set(key, round2((map.get(key) || 0) + (Number.isFinite(e.amount) ? e.amount : 0)));
  }
  return [...map.entries()]
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);
}
