import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { closeTopModal, hasUnsavedWork } from '../lib/backRegistry';
import { emitToast } from '../lib/toastBus';

/**
 * Global Android hardware/gesture back handler.
 *
 * Rules (mounted once, inside the router):
 *  - an open modal/dialog always closes first;
 *  - New Bill / Edit Bill → Dashboard, but only after confirming that an
 *    unsaved bill may be discarded (staying keeps the draft intact);
 *  - Customer Details → Customers;
 *  - Invoice Details → previous page (or the invoice list);
 *  - any other top-level page → Dashboard;
 *  - Dashboard: a second back press within 2 seconds exits the app.
 */
export function BackButtonHandler() {
  const navigate = useNavigate();
  const location = useLocation();
  const pathRef = useRef(location.pathname);
  pathRef.current = location.pathname;
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const lastBackAt = useRef(0);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let disposed = false;
    const onBack = () => {
      if (disposed) return;

      // 1) Modals are the top-most layer.
      if (closeTopModal()) return;

      const path = pathRef.current;
      const isBilling = path === '/billing' || path.startsWith('/billing/');

      // 2) Never lose a bill silently.
      if (isBilling && hasUnsavedWork()) {
        const discard = window.confirm('You have an unsaved bill. Discard it and leave?');
        if (!discard) {
          emitToast('Unsaved bill kept — press back again after saving or discarding.', 'info');
          return;
        }
      }

      // 3) Route-specific behaviour.
      if (isBilling) {
        // Editing an existing bill returns to that bill; a new bill returns to
        // the dashboard.
        const editId = path.startsWith('/billing/') ? path.slice('/billing/'.length) : '';
        navigateRef.current(editId ? `/invoices/${editId}` : '/', { replace: true });
        return;
      }
      if (/^\/customers\/[^/]+/.test(path)) {
        navigateRef.current('/customers', { replace: true });
        return;
      }
      if (/^\/invoices\/[^/]+/.test(path)) {
        if (window.history.length > 1) navigateRef.current(-1);
        else navigateRef.current('/invoices', { replace: true });
        return;
      }
      if (path === '/') {
        const now = Date.now();
        if (now - lastBackAt.current < 2000) {
          void CapacitorApp.exitApp();
          return;
        }
        lastBackAt.current = now;
        emitToast('Press back again to exit', 'info');
        return;
      }
      navigateRef.current('/', { replace: true });
    };

    const subscription = CapacitorApp.addListener('backButton', onBack);
    return () => {
      disposed = true;
      void subscription.then((handle) => handle.remove()).catch(() => undefined);
    };
  }, []);

  return null;
}
