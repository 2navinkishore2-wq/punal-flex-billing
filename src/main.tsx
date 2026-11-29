import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import './theme.css';
// Ported Siragu Flex layout layer — must load after the theme tokens.
import './layout.css';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { installDiagnostics } from './lib/diagnostics';
import { dropPackagedServiceWorker } from './lib/serviceWorker';
import { applyInvoicePrintCss, applyTheme, loadTheme } from './lib/themes';

// TEMP-DIAG: viewport snapshot + global error/lifecycle logging for the
// white-screen/landscape investigation (persists across a WebView restart).
installDiagnostics();

// EXE/APK: never let a cached PWA bundle survive an app update.
dropPackagedServiceWorker();

// Apply the saved theme BEFORE the first paint: dark/AMOLED users never see a
// white flash, and every component renders against the final variable set.
applyTheme(loadTheme());
applyInvoicePrintCss();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
