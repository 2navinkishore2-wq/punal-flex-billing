# Punal Flex Billing v1.4.0 — Release Notes

Release date: 2026-11-29
Platforms: Windows (EXE installer), Android (APK), Web/PWA

- Windows app id: `com.punalflexbilling.app` (unchanged since v1.3.0)
- Android applicationId: `com.skflexbilling.app` (unchanged — in-place upgrade)
- Android versionCode 3 / versionName 1.4.0
- GitHub: https://github.com/2navinkishore2-wq/punal-flex-billing

## What's new in v1.4.0

### Expenditure management
- New **Expense** page in the sidebar/bottom navigation: daily expenditure with
  date, category, description, amount, paid-by and note.
- Monthly filter, per-category breakdown, Today / This Month / All Time totals.
- Income & Expenditure summary for the selected month (income is read-only —
  it is the billed value of that month's invoices).
- Dashboard card: **This Month's Expenses**.
- Expenses are **reporting data only**. They never change an invoice, a bill
  total, a payment, a ledger balance or a customer's outstanding amount.
- Stored in the `expenses` collection under `users/{uid}`; older accounts simply
  have no documents there, so nothing needs migrating.

### Google Sign-In (hardened, not replaced)
- Android now uses **only** the OS Google account (Credential Manager) → Firebase
  ID-token exchange. The Firebase browser redirect flow, which produced the old
  `localhost` / `ERR_CONNECTION_REFUSED` failure, has been removed entirely.
- The native plugin is initialized once per app session (re-initializing on
  every tap reset the credential client and made account selection flaky).
- Native plugin errors are normalized (cancelled / failed / not configured) and
  shown as actionable text; raw URLs and tokens are never displayed.
- Windows/Web Google popup sign-in, OAuth client IDs, Firebase project,
  authorized domains and the `users/{uid}` data paths are unchanged.

### UI and theme polish
- Sidebar/top bar/bottom navigation now use semantic theme tokens instead of
  hardcoded greys, so Dark and AMOLED Black are consistent on every navigation
  surface (nav items, user block, mobile bottom bar, icon buttons).
- Theme selection, payment QR and the update panel are grouped in Settings with
  clearer status text, progress bar and retry.
- Tables keep their responsive card layout on Android.

Everything shipped in v1.3.0 is retained: 16 themes, payment QR ("Scan & Pay"),
optional per-item Flex/Party/Design Name, optional customer phone/address/email,
Android back navigation, safe cache cleanup, Windows auto-update.

## Calculation compatibility

No rate, frame list, frame size, thickness, product price, square-feet rate,
quantity, discount, payment or outstanding logic was changed in this release.
The regression suites (`src/lib/billing.test.ts`, `src/accounting.test.ts`,
`src/statement.test.ts`, `src/ledger.outstanding.test.ts`,
`src/framePrices.test.ts`, `src/billing.dates.test.tsx`) pass unchanged, and the
default rates stay Flex ₹7.50 / Star ₹25 / Sunpack ₹25 / Vinyl ₹25 per sq.ft.

## Data safety

- Firestore path, invoice numbering, invoice IDs, localStorage keys and the
  Electron user-data directory are unchanged; upgrading never deletes data.
- `deleteAppDataOnUninstall: false` keeps Windows user data on uninstall.
- Auto-update only replaces program files. Customers, invoices, payments,
  ledger, expenses, settings, auth session and offline queue are untouched.
- "Clear Temporary Cache" touches only disposable Chromium cache folders.
  Destructive "Clear Data (All)" remains a separate, explicitly confirmed action.

## Artifacts (in `release/`)

| File | Size | Purpose |
| --- | --- | --- |
| `Punal-Flex-Billing-v1.4.0-Setup.exe` | 118,544,502 B | Windows NSIS installer (unsigned) |
| `Punal-Flex-Billing-v1.4.0-Setup.exe.blockmap` | 123,026 B | Differential-update blockmap |
| `latest.yml` | 367 B | Auto-update manifest (1.4.0, sha512, size) |
| `Punal-Flex-Billing-v1.4.0-test.apk` | 9,001,672 B | Android debug/test APK |
| `SHA256SUMS.txt` | — | SHA-256 of the three artifacts |

SHA-256:

```
1f228bb6239c8306c794d864c06597e596f0ebc86ec4b9b86b75bce88d506237  Punal-Flex-Billing-v1.4.0-Setup.exe
f9da77b0e367b2357cd13cf23238bda16cf344a8def13f55440c610076ee7e04  Punal-Flex-Billing-v1.4.0-Setup.exe.blockmap
be9aeb02772e905c2d9c1edc7dd71f033a882704f360a9dc8820c332ca344006  Punal-Flex-Billing-v1.4.0-test.apk
```

## Publishing the update

The updater reads the GitHub Releases feed configured in `package.json`
(`2navinkishore2-wq/punal-flex-billing`). To publish v1.4.0:

1. Create a GitHub Release tagged `v1.4.0` (not a draft when you are ready).
2. Upload `Punal-Flex-Billing-v1.4.0-Setup.exe`,
   `Punal-Flex-Billing-v1.4.0-Setup.exe.blockmap` and `latest.yml` as release
   assets. `latest.yml` must sit next to the EXE at the release root — a missing
   or misplaced `latest.yml` is what caused the old 404 / "no filepath" errors.
3. Install v1.0.0 (or any older build) and launch the new EXE once; Settings →
   App Updates → **Check for updates** should offer 1.4.0, download with
   progress, then **Restart & install** after the download is verified.

## Known limitations

1. **Windows installer is not code-signed** — no certificate in this workspace,
   so SmartScreen may warn. Functionality is unaffected.
2. **Android APK is a debug/test build.** No production keystore
   (`android/keystore.properties` + `.jks`) exists here, so the release APK/AAB
   could not be signed with the production key. The APK keeps the existing
   `com.skflexbilling.app` id and versionCode 3, so it upgrades a previous debug
   install in place, but it is not ready for Play Store distribution.
3. **Auto-update was not exercised against a live GitHub Release** — no GitHub
   write token in this environment. Local artifacts (`latest.yml`, blockmap,
   installer) are generated and consistent; follow the publish steps above.
4. **No payment QR image is bundled** — QR display stays OFF until the owner
   uploads the shop's real QR in Settings → Payment QR.
5. **Device checks not run here**: Windows installer execution and Android
   install/back-gesture must be verified on the target machines.
