# Punal Flex Billing v1.4.0 — Release Notes

Release date: 2026-11-29
Platforms: Windows (EXE installer), Android (APK), Web/PWA

- Windows app id: `com.punalflexbilling.app` (unchanged since v1.3.0)
- Android applicationId: `com.skflexbilling.app` (unchanged — in-place upgrade)
- Android versionCode 3 / versionName 1.4.0
- GitHub: https://github.com/2navinkishore2-wq/punal-flex-billing

## v1.4.0 correction build 2 — invoice deletion balance + Android drawer

### Bug 1 — Outstanding balance did not update after deleting an invoice

Root cause: deletion removed **only the invoice document**. Its ledger debit
(`+total`) and its bill-time payment rows stayed in Firestore, and every
screen derives outstanding money from the ledger — so a deleted bill kept
inflating Outstanding for ever (₹2,625 with an empty bill list).

- New `deleteInvoice()` (services/invoices.ts) removes the invoice **and** the
  records that belong to it: its ledger debit and the receipts entered on the
  bill form (ledger row **and** payment document). The invoice document is
  deleted last, so an interrupted delete is still repairable.
- Customer-level receipts (`invoiceId: ''`) are never deleted. New
  `reallocateCustomerInvoices()` re-applies the money the account still holds
  to the customer's remaining bills, oldest first — the same rule
  `recordPayment` uses — so per-invoice `paid`/`balance` always add up to the
  ledger.
- Net effect: unpaid → the full total leaves; partially paid → only the
  remaining unpaid part leaves (its own cash goes with it); fully paid → net
  zero, so unrelated balances never move.
- `repairOrphanedInvoiceReferences()` repairs bills deleted **before** this
  fix: only rows with a non-empty `invoiceId` whose invoice no longer exists
  are removed (never customer-level receipts, never another bill's rows), then
  affected customers are re-allocated. Runs once per session, 3 s after load,
  only when the data source is trustworthy (online cloud snapshot or the
  device-local store).
- InvoiceView now calls `deleteInvoice()` and its confirmation dialog says the
  balance is updated (it previously warned that the ledger was *not* adjusted).

### Bug 2 — Android hamburger showed a shadow but no menu

Root cause: `theme.css` hides `.sidebar` with `display: none` under
`max-width: 1023px` and under `(pointer: coarse) and (orientation: landscape)`.
The ported layout only moved that `<aside>` with `transform`, so it stayed
`display:none` while the scrim rendered — a dark overlay with nothing in it.

- `layout.css` now re-asserts the drawer under exactly the media conditions
  that hide it (`@media (max-width: 1023px), (pointer: coarse) and
  (orientation: landscape)`), with `display:flex`, `z-index: 45` (above the
  scrim 39 and top bar 30), `visibility`/`pointer-events` toggled by
  `.sidebar-open`.
- The drawer is now a proper modal layer: Android back closes it first through
  the existing back registry (instead of exiting the app), Escape closes it,
  the scrim closes it, body scroll is locked while open, and any navigation
  closes it. Desktop sidebar is untouched (the rules only apply where the
  sidebar was hidden anyway).
- Colours still come entirely from the theme tokens (`--navy-900`,
  `--sidebar-*`), so light, dark and AMOLED themes all render it.

### Verification of this build

- `tsc --noEmit` clean; `vitest run` **224 tests / 24 files passed**, including
  two new suites: `src/invoices.delete.test.ts` (13 tests — the owner's
  ₹10,000 + ₹5,000 → ₹15,000 → delete → ₹5,000 → delete → ₹0 scenario, credit,
  partial, fully paid, customer-level receipt re-allocation, other customers,
  double delete, stale-reference repair and dry run) and
  `src/mobileDrawer.test.tsx` (9 tests — drawer open/close, Escape, Android back
  via the modal registry, scroll lock, nav links, plus CSS assertions that the
  drawer re-shows the sidebar theme.css hides, above the scrim).
- Ran the app at a **390×844 mobile viewport** against the existing demo data:
  Outstanding ₹900 (PF-0001 ₹750 + PF-0002 ₹150) → deleted PF-0002 → ₹750 →
  deleted PF-0001 → **₹0**, Bill History empty, Today's Sales ₹0, and the
  device store ended with 0 invoices / 0 ledger rows / 0 payment docs. Ledger
  and Customers showed ₹0 as well.
- Seeded the pre-fix corruption (ledger rows and a payment doc pointing at a
  deleted invoice, ₹2,625) and reloaded: the Dashboard reproduced ₹2,625 with
  an empty bill list, and the startup repair cleared the rows back to **₹0**.
- Mobile drawer at 390×844: computed style is `display:flex`, `visibility:
  visible`, `transform: translateX(0)`, `z-index: 45` (scrim 39, top bar 30);
  the navigation links sit above the scrim, the scrim and Escape close it, and
  choosing a nav item closes it and changes the page. Screenshot:
  `docs/screenshots/fixed-mobile-drawer.png`.

## v1.4.0 correction build — Save Invoice fix + Siragu Flex UI migration

This build replaces the first v1.4.0 assets. Two blocking problems from the
first build are fixed.

### 1. Save Invoice failed with "Unsupported field value: undefined"

Root cause: the bill form left unused optional fields as `undefined`
(`items[].designName`, `note`, `width`, `frameSize`…) and the Firestore SDK
rejects a document containing `undefined` **anywhere**, including nested inside
the items array, so the entire save was refused.

- New `src/lib/sanitize.ts` deep-cleans every write at the one boundary both
  backends share (`set`/`add` in `firestoreService.ts` and `localService.ts`):
  `undefined`, `NaN`, `Infinity`, functions and symbols are dropped; strings
  (including `''`), `0`, negatives, `null`, `Date` and Firestore
  `Timestamp`/`FieldValue` instances pass through untouched.
- `cleanItems()` in `services/invoices.ts` writes only fields that have a
  value, so items are clean at the source too.
- Clearing an optional field on an existing invoice now actually clears it
  (`note` → `''`, item fields omitted) instead of writing `undefined`.
- Retries can no longer duplicate a bill: the bill screen keeps one document id
  per draft, and an interrupted save is resumed (`ensureInvoiceLedger` only
  creates the ledger row / payment document that is still missing, matched as a
  multiset so two identical payments still write twice). An edited draft reuses
  the same document instead of adding a second invoice.

### 2. The Siragu Flex interface was not actually migrated

`src/layout.css` is the ported Siragu Flex layout layer, rebuilt on Punal's own
brand tokens (teal palette, logo, app name, default theme); all 16 themes keep
working. Screens ported: **Dashboard** (welcome banner, 8 stat cards, 14-day
sales-trend chart, quick actions, recent bills/customers), **Sidebar** (grouped
Workspace / Management / System navigation, cloud-sync + mode status rows,
profile card, version), **top bar** (page title + subtitle + sync pill),
**New Bill** (sectioned editor: customer pick, product pills, calc note, item
list, totals panel, sticky mobile save bar), **Invoice preview** (paper + bill
summary/export side panel), **Bill History**, **Customers**, **Ledger**,
**Expenses**, **Rates** and **Settings** (page heads + segmented sub-nav), with
the mobile drawer + bottom navigation.

### Verification performed on this build

- `tsc --noEmit` clean; `vitest run` **202 tests / 22 files passed** (new:
  `lib/sanitize.test.ts`, `invoices.save.test.ts` covering flex/frame/custom,
  paid/partial/credit, with/without design name, no-note, cleared optional
  fields and interrupted-save retries, plus Firestore write-path assertions
  that no `undefined` reaches `setDoc`).
- `npm run build` (tsc + Vite + PWA) passed; Windows NSIS installer and Android
  APK rebuilt from this source.
- Ran the app and created two real bills in an isolated demo account:
  **PF-0001** Mani, 10×10 Flex ₹750 with design name "Deepavali Banner" (prints
  on the invoice) and **PF-0002** 5×4 Flex ₹150 with **no** design name and no
  note — the exact payload that used to fail. Both appear in Bill History, the
  dashboard shows Today's Sales ₹750 → ₹900 and Outstanding ₹900, and the
  ledger shows 2 invoices / ₹900 billed. PDF export produced no console errors.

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
| `Punal-Flex-Billing-v1.4.0-Setup.exe` | 118,549,738 B | Windows NSIS installer (unsigned) |
| `Punal-Flex-Billing-v1.4.0-Setup.exe.blockmap` | 122,911 B | Differential-update blockmap |
| `latest.yml` | 367 B | Auto-update manifest (1.4.0, sha512, size) |
| `Punal-Flex-Billing-v1.4.0-test.apk` | 9,057,833 B | Android debug/test APK |
| `SHA256SUMS.txt` | — | SHA-256 of the three artifacts |

`latest.yml` sha512 matches the installer exactly:
`1QlOyQqOWbufENgFXxOo0F2O7DuYOdm6vLTg0D822mRqyePUCMNJtbwWXwIPLVkBf9tK7hisfUgBxGN7Vkhgnw==`

SHA-256:

```
bfc0fdb909c95a93820f0a86a3de1d4ff1bbb3e2d30e8483b9ad597a4fcc0406  Punal-Flex-Billing-v1.4.0-Setup.exe
bc07da838657f0097e5a5da592011f6af5aa22461f55e4631718a5086adb2820  Punal-Flex-Billing-v1.4.0-Setup.exe.blockmap
0cc5aa08d56b5a7d738c6b8b06b1c536d755b7c1e4c315e7bdd7a0973a694ff5  Punal-Flex-Billing-v1.4.0-test.apk
42ce6e2730495221479738df2b911b1ca002ac8d23da9f54c77d6a0f1c5a66a1  latest.yml
```

UI screenshots captured from this build are in `docs/screenshots/`
(`after-dashboard.png`, `after-new-bill.png`, `after-new-bill-mobile.png`,
`after-invoice-preview.png`, `after-bill-history.png`, `after-customers.png`,
and `reference-siragu-dashboard.png` from the Siragu Flex source for comparison).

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
