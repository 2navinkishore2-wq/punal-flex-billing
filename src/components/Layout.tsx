import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  ReceiptText,
  FileText,
  Users,
  BookOpen,
  Wallet,
  SlidersHorizontal,
  Settings,
  Menu as MenuIcon,
  LogOut,
  WifiOff
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { SyncPill } from './ui';
import { getLogoDataUrl } from '../lib/logo';
import { APP_NAME, APP_TAGLINE, APP_VERSION } from '../lib/constants';
import { registerModalCloser } from '../lib/backRegistry';

const GROUPS: { title: string; items: { to: string; label: string; icon: typeof LayoutDashboard; end?: boolean }[] }[] = [
  {
    title: 'Workspace',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/billing', label: 'New Bill', icon: ReceiptText, end: true },
      { to: '/invoices', label: 'Bill History', icon: FileText, end: true },
      { to: '/customers', label: 'Customers', icon: Users, end: true }
    ]
  },
  {
    title: 'Management',
    items: [
      { to: '/ledger', label: 'Ledger', icon: BookOpen, end: true },
      { to: '/expenses', label: 'Expenses', icon: Wallet, end: true },
      { to: '/rates', label: 'Rates', icon: SlidersHorizontal, end: true }
    ]
  },
  {
    title: 'System',
    items: [{ to: '/settings', label: 'Settings', icon: Settings, end: true }]
  }
];

const TITLES: Record<string, { title: string; sub: string }> = {
  '/': { title: 'Dashboard', sub: 'Your printing counter at a glance' },
  '/billing': { title: 'New Bill', sub: 'Customer → items → payment → save' },
  '/invoices': { title: 'Bill History', sub: 'Every saved bill with its live balance' },
  '/customers': { title: 'Customers', sub: 'Saved customers, outstanding and ledger' },
  '/ledger': { title: 'Ledger', sub: 'Customer accounts and what they owe' },
  '/expenses': { title: 'Expenses', sub: 'Shop spending, kept separate from sales' },
  '/rates': { title: 'Rates', sub: 'Selling rates and the frame price list' },
  '/settings': { title: 'Settings', sub: 'Business details, theme, payment QR and updates' }
};

const SYNC_LABEL: Record<string, string> = {
  synced: 'Synced',
  syncing: 'Syncing…',
  offline: 'Offline',
  error: 'Sync error'
};

/**
 * Account avatar: shows the Google profile photo when available, falls back
 * to initials if the photo is missing OR fails to load (never a broken image).
 */
function Avatar({ photoURL, name }: { photoURL?: string | null; name?: string | null }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [photoURL]);
  if (photoURL && !failed) {
    return (
      <img className="profile-photo" src={photoURL} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
    );
  }
  return <span className="profile-avatar">{(name || 'U').slice(0, 2).toUpperCase()}</span>;
}

export function Layout({ children }: { children: ReactNode }) {
  const app = useApp();
  const location = useLocation();
  const [drawer, setDrawer] = useState(false);
  const [logo, setLogo] = useState<string>('');

  useEffect(() => {
    void getLogoDataUrl(96).then(setLogo);
  }, []);

  // The drawer is mobile-only navigation: always close it after a route change.
  useEffect(() => setDrawer(false), [location.pathname]);

  // While the drawer is open it behaves like a modal layer:
  //  - Android hardware/gesture back closes the DRAWER first (the global back
  //    handler closes the top-most registered modal before touching routes),
  //  - Escape closes it on desktop-class devices,
  //  - the page behind cannot scroll (no half-frozen overlay on Android).
  useEffect(() => {
    if (!drawer) return;
    const unregister = registerModalCloser(() => {
      setDrawer(false);
      return true;
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawer(false);
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      unregister();
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [drawer]);

  const demo = app.mode === 'local';
  const meta =
    TITLES[location.pathname] ||
    (location.pathname.startsWith('/billing/')
      ? { title: 'Edit Bill', sub: 'Saved bills keep their original rates' }
      : location.pathname.startsWith('/invoices/')
        ? { title: 'Saved Invoice', sub: 'Print, export or record a payment' }
        : location.pathname.startsWith('/customers/')
          ? { title: 'Customer Ledger', sub: 'Statement and payment history' }
          : { title: APP_NAME, sub: '' });

  const syncLabel = demo ? 'Demo mode' : SYNC_LABEL[app.syncStatus] || 'Cloud';
  const syncDot = demo ? 'is-off' : app.syncStatus === 'synced' ? 'is-ok' : app.syncStatus === 'error' ? 'is-error' : 'is-busy';

  return (
    <div className="app-shell">
      <aside
        id="app-sidebar"
        className={`sidebar${drawer ? ' sidebar-open' : ''}`}
        aria-label="Main navigation"
      >
        <div className="sidebar-brand">
          {logo ? <img className="brand-logo" src={logo} alt={APP_NAME} /> : <span className="brand-logo" />}
          <div className="brand-text">
            <strong>Punal</strong>
            <span>Flex Billing</span>
          </div>
        </div>

        <nav className="sidebar-nav">
          {GROUPS.map((group) => (
            <div key={group.title}>
              <p className="nav-title">{group.title}</p>
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
                >
                  <item.icon size={18} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="sidebar-status">
            <div className="status-row">
              <span className={`status-dot ${syncDot}`} />
              <span className="status-name">Cloud sync</span>
              <span className="status-value">{syncLabel}</span>
            </div>
            <div className="status-row">
              <span className={`status-dot ${app.online || demo ? 'is-ok' : 'is-off'}`} />
              <span className="status-name">Mode</span>
              <span className="status-value">{demo ? 'This device' : 'Online'}</span>
            </div>
          </div>

          <div className="profile-card">
            <Avatar photoURL={app.user?.photoURL} name={app.user?.name} />
            <div className="profile-info">
              <strong>{app.user?.name || 'Signed in'}</strong>
              <span>{demo ? 'Demo mode' : app.user?.email || ''}</span>
            </div>
            <button
              type="button"
              className="profile-logout"
              onClick={() => void app.signOut()}
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut size={15} />
            </button>
          </div>
          <p className="sidebar-version">
            v{APP_VERSION} · {APP_TAGLINE}
          </p>
        </div>
      </aside>

      {drawer && <button type="button" className="scrim" aria-label="Close menu" onClick={() => setDrawer(false)} />}

      <div className="main-area">
        <header className="topbar">
          <button
            type="button"
            className="menu-btn"
            aria-label="Open menu"
            aria-expanded={drawer}
            aria-controls="app-sidebar"
            onClick={() => setDrawer(true)}
          >
            <MenuIcon size={19} />
          </button>
          <div className="topbar-title">
            <h2>{meta.title}</h2>
            {meta.sub && <p>{meta.sub}</p>}
          </div>
          <div className="topbar-actions">
            <SyncPill status={app.syncStatus} demo={demo} errorMsg={app.syncError} />
            <span className="topbar-user">
              <Avatar photoURL={app.user?.photoURL} name={app.user?.name} />
            </span>
          </div>
        </header>

        {!app.online && !demo && (
          <div className="offline-banner">
            <WifiOff size={15} />
            You're offline — bills still work and will sync automatically when you're back online.
          </div>
        )}

        <main className="content">{children}</main>
      </div>

      <nav className="bottom-nav" aria-label="Quick navigation">
        <div className="bottom-nav-inner">
          <NavLink to="/" end className={({ isActive }) => `bn-item${isActive ? ' active' : ''}`}>
            <LayoutDashboard size={21} />
            <span>Dashboard</span>
          </NavLink>
          <NavLink to="/billing" className={({ isActive }) => `bn-item${isActive ? ' active' : ''}`}>
            <ReceiptText size={21} />
            <span>New Bill</span>
          </NavLink>
          <NavLink to="/invoices" className={({ isActive }) => `bn-item${isActive ? ' active' : ''}`}>
            <FileText size={21} />
            <span>Bills</span>
          </NavLink>
          <NavLink to="/customers" className={({ isActive }) => `bn-item${isActive ? ' active' : ''}`}>
            <Users size={21} />
            <span>Customers</span>
          </NavLink>
          <button type="button" className="bn-item" onClick={() => setDrawer(true)}>
            <MenuIcon size={21} />
            <span>More</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
