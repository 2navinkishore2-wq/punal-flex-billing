import { describe, expect, it, vi } from 'vitest';
import type { Expense } from './lib/types';
import {
  createExpense,
  deleteExpense,
  expenseTotals,
  expensesByCategory,
  expensesForMonth,
  monthOf,
  updateExpense,
  validateExpense
} from './services/expenses';
import type { DataService } from './services/data';

function expense(partial: Partial<Expense> & { id: string; date: string; amount: number }): Expense {
  return {
    category: 'Flex Material',
    description: '',
    method: 'Cash',
    note: '',
    createdAt: `${partial.date}T10:00:00.000Z`,
    updatedAt: `${partial.date}T10:00:00.000Z`,
    ...partial
  };
}

const ROWS: Expense[] = [
  expense({ id: 'a', date: '2026-11-01', amount: 100 }),
  expense({ id: 'b', date: '2026-11-01', amount: 50.555, category: 'Ink & Printing' }),
  expense({ id: 'c', date: '2026-10-31', amount: 200 }),
  expense({ id: 'd', date: '2026-11-29', amount: 25, category: 'Rent' })
];

function fakeService() {
  const calls: { op: string; collection: string; id?: string; data?: unknown }[] = [];
  const svc = {
    add: vi.fn(async (collection: string, data: Record<string, unknown>) => {
      calls.push({ op: 'add', collection, data });
      return 'new-id';
    }),
    set: vi.fn(async (collection: string, id: string, data: Record<string, unknown>) => {
      calls.push({ op: 'set', collection, id, data });
    }),
    delete: vi.fn(async (collection: string, id: string) => {
      calls.push({ op: 'delete', collection, id });
    })
  };
  return { svc: svc as unknown as DataService, calls };
}

describe('expense validation', () => {
  it('requires a category, a valid date and a positive amount', () => {
    expect(validateExpense({ date: '2026-11-29', category: '', description: '', amount: 10, method: 'Cash', note: '' })).toMatch(
      /category/i
    );
    expect(validateExpense({ date: '29-11-2026', category: 'Rent', description: '', amount: 10, method: 'Cash', note: '' })).toMatch(
      /date/i
    );
    expect(validateExpense({ date: '2026-11-29', category: 'Rent', description: '', amount: 0, method: 'Cash', note: '' })).toMatch(
      /greater than zero/i
    );
    expect(
      validateExpense({ date: '2026-11-29', category: 'Rent', description: '', amount: '250.50', method: 'Cash', note: '' })
    ).toBeNull();
  });
});

describe('expense summaries', () => {
  it('groups by month and totals today/this month/all time', () => {
    expect(monthOf('2026-11-29')).toBe('2026-11');
    const totals = expenseTotals(ROWS, '2026-11-29');
    expect(totals.today).toBe(25);
    expect(totals.month).toBe(175.56); // rounded 2dp
    expect(totals.all).toBe(375.56);
  });

  it('filters the selected month and sorts newest first', () => {
    const rows = expensesForMonth(ROWS, '2026-11');
    expect(rows.map((r) => r.id)).toEqual(['d', 'a', 'b']);
  });

  it('sums each category, largest first', () => {
    expect(expensesByCategory(ROWS.slice(0, 2))).toEqual([
      { category: 'Flex Material', amount: 100 },
      { category: 'Ink & Printing', amount: 50.56 }
    ]);
  });
});

describe('expense persistence', () => {
  it('writes only to the expenses collection', async () => {
    const { svc, calls } = fakeService();
    await createExpense(svc, {
      date: '2026-11-29',
      category: ' Flex Material ',
      description: ' Vinyl roll ',
      amount: '1250.755',
      method: 'UPI',
      note: ' bill 42 '
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].collection).toBe('expenses');
    expect(calls[0].data).toEqual({
      date: '2026-11-29',
      category: 'Flex Material',
      description: 'Vinyl roll',
      amount: 1250.76,
      method: 'UPI',
      note: 'bill 42'
    });
  });

  it('updates and deletes by id without touching other collections', async () => {
    const { svc, calls } = fakeService();
    await updateExpense(svc, 'e1', {
      date: '2026-11-28',
      category: 'Rent',
      description: '',
      amount: 5000,
      method: 'Cash',
      note: ''
    });
    await deleteExpense(svc, 'e1');
    expect(calls.map((c) => `${c.op}:${c.collection}`)).toEqual(['set:expenses', 'delete:expenses']);
  });

  it('rejects an invalid expense before writing anything', async () => {
    const { svc, calls } = fakeService();
    await expect(
      createExpense(svc, { date: '2026-11-29', category: '', description: '', amount: 100, method: 'Cash', note: '' })
    ).rejects.toThrow(/category/i);
    expect(calls).toHaveLength(0);
  });
});
