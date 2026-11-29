import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  IndianRupee,
  FileText,
  Users,
  AlertCircle,
  Plus,
  ReceiptText,
  ChevronRight,
  Wallet,
  Banknote,
  Smartphone,
  SlidersHorizontal,
  BookOpen
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { formatINR, formatDate, todayISO } from '../lib/format';
import { round2 } from '../lib/money';
import { totalOutstandingFromLedger } from '../services/ledger';
import { APP_NAME, APP_TAGLINE } from '../lib/constants';
import { getLogoDataUrl } from '../lib/logo';
import { Button, Card, EmptyState, StatCard, StatusBadge } from '../components/ui';

function greetingFor(date: Date): string {
  const h = date.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

/** YYYY-MM-DD for `daysAgo` days before `from` (local, not UTC). */
function dayKey(from: Date, daysAgo: number): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function DashboardPage() {
  const { invoices, customers, payments, ledger, expenses, user } = useApp();
  const navigate = useNavigate();
  const [now, setNow] = useState(() => new Date());
  const [logo, setLogo] = useState('');

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    void getLogoDataUrl(96).then(setLogo);
  }, []);

  const today = todayISO();
  const month = today.slice(0, 7);

  const stats = useMemo(() => {
    const todayInvoices = invoices.filter((i) => i.date === today);
    const todaySales = round2(todayInvoices.reduce((a, i) => a + i.total, 0));
    const todayCredit = round2(todayInvoices.reduce((a, i) => a + Math.max(0, i.balance), 0));

    const collectedToday = payments.filter((p) => p.date === today);
    const cashToday = round2(
      collectedToday.filter((p) => /cash/i.test(p.method || '')).reduce((a, p) => a + p.amount, 0)
    );
    const upiToday = round2(
      collectedToday.filter((p) => /upi|gpay|phonepe|paytm/i.test(p.method || '')).reduce((a, p) => a + p.amount, 0)
    );

    const monthSales = round2(invoices.filter((i) => (i.date || '').slice(0, 7) === month).reduce((a, i) => a + i.total, 0));
    // Expenses are additive reporting data: they never touch bill totals.
    const monthExpenses = round2(expenses.filter((e) => (e.date || '').slice(0, 7) === month).reduce((a, e) => a + e.amount, 0));

    return {
      todaySales,
      todayBills: todayInvoices.length,
      todayCredit,
      cashToday,
      upiToday,
      monthSales,
      monthExpenses,
      outstanding: totalOutstandingFromLedger(ledger)
    };
  }, [invoices, payments, ledger, expenses, today, month]);

  // Sales trend — the last 14 days, oldest first.
  const trend = useMemo(() => {
    const base = new Date();
    const days: { key: string; label: string; value: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const key = dayKey(base, i);
      const value = round2(
        invoices.filter((inv) => (inv.date || inv.createdAt.slice(0, 10)) === key).reduce((a, inv) => a + inv.total, 0)
      );
      days.push({ key, label: key.slice(8), value });
    }
    return days;
  }, [invoices]);

  const trendMax = Math.max(1, ...trend.map((d) => d.value));
  const trendTotal = round2(trend.reduce((a, d) => a + d.value, 0));

  const recentInvoices = useMemo(
    () => [...invoices].sort((a, b) => (a.createdAt > b.createdAt ? -1 : 1)).slice(0, 5),
    [invoices]
  );
  const recentCustomers = useMemo(
    () => [...customers].sort((a, b) => (a.createdAt > b.createdAt ? -1 : 1)).slice(0, 4),
    [customers]
  );

  const firstName = (user?.name || '').split(' ')[0] || 'there';
  const timeText = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  const dateText = now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="page">
      <section className="welcome-banner">
        <div className="welcome-main">
          {logo ? <img className="welcome-logo" src={logo} alt="" /> : <span className="welcome-logo" />}
          <div className="welcome-text">
            <h1 className="welcome-greet">
              {greetingFor(now)}, {firstName}
            </h1>
            <p className="welcome-business">{APP_NAME}</p>
            <p className="welcome-tag">{APP_TAGLINE}</p>
          </div>
        </div>
        <div className="welcome-clock">
          <strong>{timeText}</strong>
          <span>{dateText}</span>
          <span className="welcome-date-iso">{today}</span>
        </div>
      </section>

      <div className="stat-grid stat-grid-4">
        <StatCard
          label="Today's Sales"
          value={formatINR(stats.todaySales)}
          sub={`${stats.todayBills} bill${stats.todayBills === 1 ? '' : 's'} today`}
          tone="primary"
          icon={<IndianRupee size={14} />}
        />
        <StatCard
          label="Bills Today"
          value={String(stats.todayBills)}
          sub="Saved invoices"
          tone="neutral"
          icon={<FileText size={14} />}
        />
        <StatCard
          label="Cash Received"
          value={formatINR(stats.cashToday)}
          sub="Cash collections today"
          tone="success"
          icon={<Banknote size={14} />}
        />
        <StatCard
          label="UPI Received"
          value={formatINR(stats.upiToday)}
          sub="UPI collections today"
          tone="primary"
          icon={<Smartphone size={14} />}
        />
        <StatCard
          label="Credit / Pending"
          value={formatINR(stats.todayCredit)}
          sub="Today's unpaid balance"
          tone="warning"
          icon={<AlertCircle size={14} />}
        />
        <StatCard
          label="Total Customers"
          value={String(customers.length)}
          sub="All customers"
          tone="neutral"
          icon={<Users size={14} />}
        />
        <StatCard
          label="This Month's Sales"
          value={formatINR(stats.monthSales)}
          sub={`Expenses ${formatINR(stats.monthExpenses)}`}
          tone="success"
          icon={<ReceiptText size={14} />}
        />
        <StatCard
          label="Outstanding"
          value={formatINR(stats.outstanding)}
          sub="All unpaid balances"
          tone="danger"
          icon={<BookOpen size={14} />}
        />
      </div>

      <div className="dash-grid">
        <div className="dash-col">
          <Card
            title="Sales trend"
            right={<span style={{ fontSize: 11.5, color: 'var(--text-3)', fontWeight: 600 }}>Last 14 days</span>}
          >
            <div className="chart-wrap">
              <div className="chart-bars">
                {trend.map((d) => (
                  <div className="chart-col" key={d.key} title={`${formatDate(d.key)} — ${formatINR(d.value)}`}>
                    {d.value > 0 && <span className="chart-value">{Math.round(d.value)}</span>}
                    <div
                      className={`chart-bar${d.value > 0 ? ' has-value' : ''}`}
                      style={{ height: `${Math.max(2, (d.value / trendMax) * 100)}%` }}
                    />
                    <span className="chart-col-label">{d.label}</span>
                  </div>
                ))}
              </div>
              <div className="chart-foot">
                <span style={{ fontSize: 11.5, color: 'var(--text-3)' }}>Billed in the last 14 days</span>
                <strong>{formatINR(trendTotal)}</strong>
              </div>
            </div>
          </Card>

          <Card
            title="Recent bills"
            right={
              <Link to="/invoices" style={{ fontSize: 12.5, fontWeight: 600 }}>
                View all
              </Link>
            }
          >
            {recentInvoices.length === 0 ? (
              <EmptyState
                icon={<ReceiptText size={22} />}
                title="No bills yet"
                text="Create your first bill — it takes seconds."
                action={
                  <Button size="sm" onClick={() => navigate('/billing')}>
                    <Plus size={15} /> New Bill
                  </Button>
                }
              />
            ) : (
              <div>
                {recentInvoices.map((inv) => (
                  <Link className="list-row" key={inv.id} to={`/invoices/${inv.id}`}>
                    <div className="list-row-main">
                      <strong>
                        {inv.number} · {inv.customer.name}
                      </strong>
                      <span>{formatDate(inv.date)}</span>
                    </div>
                    <StatusBadge status={inv.status} />
                    <span className="list-row-amount">{formatINR(inv.total)}</span>
                    <ChevronRight size={15} color="var(--text-3)" />
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="dash-col">
          <Card title="Quick actions">
            <div className="quick-actions">
              <button type="button" className="quick-action" onClick={() => navigate('/billing')}>
                <Plus size={17} />
                <span>
                  New Bill
                  <small>Customer → items → payment</small>
                </span>
                <ChevronRight size={15} color="var(--text-3)" />
              </button>
              <button type="button" className="quick-action" onClick={() => navigate('/customers')}>
                <Users size={17} />
                <span>
                  Customers
                  <small>Add, edit and open a ledger</small>
                </span>
                <ChevronRight size={15} color="var(--text-3)" />
              </button>
              <button type="button" className="quick-action" onClick={() => navigate('/expenses')}>
                <Wallet size={17} />
                <span>
                  Expenses
                  <small>Shop spending for the month</small>
                </span>
                <ChevronRight size={15} color="var(--text-3)" />
              </button>
              <button type="button" className="quick-action" onClick={() => navigate('/rates')}>
                <SlidersHorizontal size={17} />
                <span>
                  Rates
                  <small>Flex, Star, Sunpack, Vinyl &amp; frames</small>
                </span>
                <ChevronRight size={15} color="var(--text-3)" />
              </button>
            </div>
          </Card>

          <Card
            title="Recent customers"
            right={
              <Link to="/customers" style={{ fontSize: 12.5, fontWeight: 600 }}>
                View all
              </Link>
            }
          >
            {recentCustomers.length === 0 ? (
              <EmptyState
                icon={<Users size={22} />}
                title="No customers yet"
                text="Add a customer to start billing."
              />
            ) : (
              <div>
                {recentCustomers.map((c) => (
                  <Link className="list-row" key={c.id} to={`/customers/${c.id}`}>
                    <div className="list-row-main">
                      <strong>{c.name}</strong>
                      <span>{c.phone || 'No phone'}</span>
                    </div>
                    <ChevronRight size={15} color="var(--text-3)" />
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
