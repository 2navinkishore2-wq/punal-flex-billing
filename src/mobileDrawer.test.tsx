// @vitest-environment jsdom
/**
 * REGRESSION — the Android hamburger menu showed only a shadow.
 *
 * Root cause: src/theme.css hides `.sidebar` with `display: none` on phones
 * (≤1023px) and on touch devices in landscape. The ported layout (layout.css)
 * only ever moved that `<aside>` with `transform`, so it stayed display:none
 * while `.scrim` rendered — a dark overlay with no navigation inside it.
 *
 * These tests pin both halves of the fix:
 *  - the drawer CSS actually re-shows the sidebar above the scrim under the
 *    same media conditions that hide it, and
 *  - the drawer behaves like a modal layer in React (open/close, Escape,
 *    Android-back via the shared modal registry, scroll lock, route change).
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { Layout } from './components/Layout';
import { closeTopModal, openModalCount } from './lib/backRegistry';

const store = vi.hoisted(() => ({
  mode: 'local',
  syncStatus: 'synced',
  syncError: null as string | null,
  online: true,
  user: { uid: 'u1', name: 'Test Owner', email: 'test@example.com', photoURL: null, isDemo: true },
  signOut: () => Promise.resolve()
}));

vi.mock('./store/AppContext', () => ({ useApp: () => store }));

const layoutCss = readFileSync(resolve(process.cwd(), 'src/layout.css'), 'utf8');
const themeCss = readFileSync(resolve(process.cwd(), 'src/theme.css'), 'utf8');

function renderShell() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Layout>
        <div data-testid="page" />
      </Layout>
    </MemoryRouter>
  );
}

const sidebar = () => document.getElementById('app-sidebar') as HTMLElement;
const openButton = () => screen.getByRole('button', { name: /open menu/i });
const scrim = () => screen.queryByRole('button', { name: /close menu/i });

function openDrawer() {
  fireEvent.click(openButton());
}

describe('mobile drawer — opened by the hamburger', () => {
  beforeEach(() => {
    localStorage.clear();
    renderShell();
  });
  afterEach(() => {
    cleanup();
    document.body.style.overflow = '';
  });

  it('starts closed: no drawer class, no scrim, nothing registered as a modal', () => {
    expect(sidebar()).toBeTruthy();
    expect(sidebar().className).not.toContain('sidebar-open');
    expect(scrim()).toBeNull();
    expect(openModalCount()).toBe(0);
  });

  it('clicking the hamburger opens the real navigation drawer above a scrim', () => {
    openDrawer();
    expect(sidebar().className).toContain('sidebar-open');
    expect(scrim()).toBeTruthy();
    expect(openButton().getAttribute('aria-expanded')).toBe('true');
    // All navigation options are present and clickable inside the drawer.
    for (const label of ['Dashboard', 'New Bill', 'Bill History', 'Customers', 'Ledger', 'Expenses', 'Rates', 'Settings']) {
      expect(screen.getAllByRole('link', { name: new RegExp(label, 'i') }).length).toBeGreaterThan(0);
    }
    // Page behind cannot scroll while the overlay is up (no frozen screen).
    expect(document.body.style.overflow).toBe('hidden');
    expect(openModalCount()).toBe(1);
  });

  it('tapping the scrim closes the drawer and restores scrolling', () => {
    openDrawer();
    fireEvent.click(scrim()!);
    expect(sidebar().className).not.toContain('sidebar-open');
    expect(scrim()).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(openModalCount()).toBe(0);
  });

  it('Android back closes the drawer first (shared modal registry) instead of leaving the app', () => {
    openDrawer();
    act(() => {
      expect(closeTopModal()).toBe(true);
    });
    expect(sidebar().className).not.toContain('sidebar-open');
    expect(scrim()).toBeNull();
    expect(document.body.style.overflow).toBe('');
  });

  it('Escape closes the drawer', () => {
    openDrawer();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(sidebar().className).not.toContain('sidebar-open');
  });
});

describe('mobile drawer CSS — re-shows the sidebar theme.css hides', () => {
  const drawerBlock = layoutCss.slice(layoutCss.indexOf('mobile drawer'));

  it('theme.css still hides .sidebar on phones and on touch landscape', () => {
    // Documents WHY the drawer block must re-assert display.
    expect(themeCss).toMatch(/@media \(max-width: 1023px\) \{[^@]*\.sidebar \{ display: none; \}/s);
    expect(themeCss).toMatch(/@media \(pointer: coarse\) and \(orientation: landscape\) \{[^@]*\.sidebar \{ display: none; \}/s);
  });

  it('the drawer block applies to the same media conditions and sets display: flex', () => {
    expect(drawerBlock).toMatch(/@media \(max-width: 1023px\), \(pointer: coarse\) and \(orientation: landscape\)/);
    expect(drawerBlock).toMatch(/\.sidebar \{[^}]*display:\s*flex/);
  });

  it('the open drawer is visible, interactive and above the scrim', () => {
    const base = drawerBlock.match(/\.sidebar \{[^}]*\}/)![0];
    const open = drawerBlock.match(/\.sidebar\.sidebar-open \{[^}]*\}/)![0];
    expect(base).toMatch(/visibility:\s*hidden/);
    expect(base).toMatch(/pointer-events:\s*none/);
    expect(open).toMatch(/visibility:\s*visible/);
    expect(open).toMatch(/pointer-events:\s*auto/);
    expect(open).toMatch(/translateX\(0\)/);
    const drawerZ = Number(drawerBlock.match(/z-index:\s*(\d+)/)![1]);
    const scrimZ = Number(layoutCss.match(/\.scrim \{[^}]*z-index:\s*(\d+)/)![1]);
    const topbarZ = Number(layoutCss.match(/\.topbar \{[^}]*z-index:\s*(\d+)/)![1]);
    expect(drawerZ).toBeGreaterThan(scrimZ);
    expect(drawerZ).toBeGreaterThan(topbarZ);
  });

  it('no theme-dependent colour is used, so light / dark / AMOLED all render the drawer', () => {
    // The drawer only changes stacking/visibility — surfaces still come from
    // the theme tokens (--navy-900 / --sidebar-*), so every theme is covered.
    const base = drawerBlock.match(/\.sidebar \{[^}]*\}/)![0];
    expect(base).not.toMatch(/background|color:/);
  });
});
