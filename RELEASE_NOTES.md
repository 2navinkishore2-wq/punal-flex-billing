# Punal Flex Billing v1.3.0 — Release Notes

Release date: 2026-11-25
Platforms: Windows (EXE installer), Android (APK), Web/PWA
App ID: `com.skflexbilling.app`

## Highlights

### Windows auto-update (GitHub Releases)
- Uses `electron-updater` with the GitHub Releases provider configured in
  `package.json` (`2navinkishore2-wq/punal-flex-billing`).
- Automatic check shortly after launch, plus a manual **Check for updates**
  panel in Settings → App Updates.
- Shows the installed version, the available version, live download progress
  and a clear error with **Retry**.
- Installing is possible **only after** the main process emits
  `update-downloaded`; the downloaded file is verified against the `sha512`
  published in `latest.yml`.
- A second click cannot start a second install (prevents the premature
  restart / exit-code-2 failure). Normal app quits never auto-install an
  unverified download.
- `latest.yml` and the NSIS blockmap are generated next to the installer.

### Android back navigation
- Open modals/dialogs close first.
- New Bill → Dashboard; Edit Bill → the invoice being edited.
- Customer Details → Customers; Invoice Details → previous page.
- Any other top-level page → Dashboard.
- Unsaved bills are never lost silently: back asks for confirmation and keeps
  the draft when the user cancels.
- On the Dashboard, pressing back twice within 2 seconds exits the app.

### Payment QR ("Scan & Pay")
- Upload, replace or remove a payment QR image in Settings → Payment QR.
- The image is stored with the business settings and included in the invoice
  preview, PDF, JPG and printout.
- **Show Payment QR** is OFF by default and must be switched on explicitly.
- The invoice always labels the block **Scan & Pay**. The app never generates
  a QR code, never invents an account and does not ship the Kalai Digital QR.

### 15 interface themes
Classic Blue, Modern Light, Midnight Dark, Ocean Blue, Royal Purple, Emerald
Green, Sunset Orange, Ruby Red, Teal, Rose Pink, Gold, Indigo, Slate Grey,
AMOLED Black, Mint Green.

- The choice is remembered on the device and can also be saved to the account.
- Applies to every screen.
- Invoice preview/PDF/JPG/print always use a neutral, theme-independent
  palette, so a dark UI theme can never produce a dark invoice.

### Optional per-item design name
- “Flex / Party / Design Name (optional)” in the item builder.
- Printed on the invoice under the item label.
- Purely display data: area, rate, quantity and amount calculations are
  unchanged, and legacy invoices without it render exactly as before.

### Optional customer phone
- A customer can be saved with a name only.
- Existing customers keep their stored phone numbers; no migration is needed.
- When a phone is entered, the existing 8–15 digit validation still applies.

### Data safety and reliability
- Safe cache cleanup touches only disposable Chromium cache folders — never
  Firestore data, IndexedDB, localStorage, the auth session or the offline
  queue.
- Single-instance lock and a stable local origin (`http://localhost:38991`)
  keep the Firebase session and offline cache valid across restarts.
- The packaged EXE clears service-worker storage before the window loads, and
  the EXE/APK also unregister the PWA worker and drop its caches, so a cached
  bundle cannot keep serving an older version once the new one has loaded.
- JSON backup covers customers, invoices, payments, ledger, frame rates,
  business settings, payment-QR settings, rates and the invoice-number counter.
- The invoice-number verification script now uses the app’s real `PF` prefix.

## Artifacts

| File | Purpose |
| --- | --- |
| `Punal-Flex-Billing-v1.3.0-Setup.exe` | Windows NSIS installer (unsigned) |
| `Punal-Flex-Billing-v1.3.0-Setup.exe.blockmap` | Differential-update blockmap |
| `latest.yml` | Auto-update manifest (version, sha512, size) |
| `Punal-Flex-Billing-v1.3.0-test.apk` | Android **debug/test** APK |
| `SHA256SUMS.txt` | SHA-256 checksums of the artifacts |

## Known limitations (this build)

1. **Windows installer is not code-signed.** No code-signing certificate was
   available, so SmartScreen may warn. This does not affect functionality.
2. **Android APK is a debug/test build.** No production keystore
   (`android/keystore.properties` + `.jks`) exists in the workspace, so a
   signed release APK/AAB was not produced and the debug certificate was not
   replaced. The APK is installable for testing only, not for Play Store
   distribution.
3. **Auto-update was not exercised against a real GitHub Release.** The code
   path and artifacts are in place, but no GitHub token/write access was
   available to publish v1.3.0 and run an end-to-end upgrade. Publish
   `Punal-Flex-Billing-v1.3.0-Setup.exe`, its `.blockmap` and `latest.yml`,
   then test from an installed v1.2.x/v1.0.0 build.
4. **No payment QR image is bundled.** Upload the shop’s real QR in Settings.
5. **Firebase authorized domain.** Google popup sign-in in the EXE requires
   `http://localhost:38991` to be listed under Firebase Authentication →
   Settings → Authorized domains in project `sk-flex-billing`. This could not
   be verified from this environment.
6. **Android Google Sign-In** requires the release keystore SHA-1/SHA-256 to be
   registered in the Firebase project. The debug APK therefore signs in with
   the debug certificate; Google sign-in may fail until the production
   certificate is registered.

## Upgrade notes

- No data migration is required. New settings fields (`themeId`, `payment`)
  and `InvoiceItem.designName` are additive and optional; older documents load
  with safe defaults.
- The local storage keys, demo key, Firestore path (`users/{uid}`) and invoice
  numbering are unchanged.
- After installing over an older version, customer/invoice/payment/ledger data
  is preserved (Windows user data is not deleted on uninstall:
  `deleteAppDataOnUninstall: false`).
