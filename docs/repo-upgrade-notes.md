# Punal Flex Billing — Repository Upgrade Notes

Generated: 2026-11-25.

## What was inspected

- Full `src/` tree (pages, services, components, lib, store, tests).
- `electron/main.cjs`, `electron/preload.cjs`.
- `android/app/build.gradle`, `capacitor.config.ts`, `android/variables.gradle`, `android/keystore.properties.example`.
- `firebase/firestore.rules`, `firebase/firestore.indexes.json`.
- `.env` (real Firebase config for project `sk-flex-billing`).
- `.env.example`, `.gitignore`, `package.json`, lockfile, scripts.
- `release/latest.yml`, existing EXE and blockmap artifacts.
- Git history: only `main` with tags `v1.0.0`, plus two commits beyond the `v1.0.0` tag (import commit `bc038a3`, rebrand commit `d39dd83`).

## Verified facts against previous distributed build

- Windows appId: `com.skflexbilling.app`.
- Windows productName: `Punal Flex Billing`.
- Windows origin: `http://localhost:38991` (fixed port in `electron/main.cjs`).
- Local storage key used by demo/local backend: `skfb:local:v1`.
- Demo auth key used by local backend: `skfb:auth:demo`.
- Firestore base path: `users/{uid}`.
- Firebase project in `.env`: `sk-flex-billing`.
- Existing build artifacts in `release/` reference version `1.0.0`.

## Version decision

- Highest previously distributed production version found in this workspace is `v1.0.0` (tag `v1.0.0` + `release/latest.yml` + existing EXE filenames).
- The repository's `package.json` was `1.0.0` at inspection time and is now set to **1.3.0**; the Android `versionCode` is **2** and `versionName` is **1.3.0**.
- 1.3.0 is higher than every previously shipped build in this workspace, so the version is safe to claim.

## Data-compatibility decision

- The existing app already stores `Customer.phone` as a required field (validation in `src/services/customers.ts`).
- Making the phone optional is a schema-compatible additive change. The existing type already allows a string value; the only change is validation/weaning UI/callsites away from requiring it. No existing customer document needs to be rewritten.
- Invoice item design/party name is an additive optional field (`designName?`) on `InvoiceItem`. Legacy invoices without that field continue to render normally.
- Backup/restore already serializes the full document shape, so new optional fields round-trip naturally.

## Blockers and missing inputs

- No Kalai Digital Billing App source folder was found in this workspace. The requested Kalai Digital reference features (theme catalog, QR implementation, party/design-name implementation details) cannot be inspected, so none of those can be ported in this run.
- No Punal Flex payment QR image was found in this workspace. The QR feature cannot be implemented with the real image, and I will not generate or hardcode a fake production payment QR code.
- No Android release keystore properties file exists in this workspace (`android/keystore.properties` absent). A signed Android release build therefore cannot be produced here without the owner providing the keystore and properties.
- No `google-services.json` exists in this workspace. It is not required by the current code path, but if any Android-native Firebase SDK path is ever added, it would need to be present.
- No GitHub token / repo write access is available from this environment. GitHub Releases, `latest.yml` publishing, and real Windows Auto Update distribution cannot be completed from here.

## Current test/build status

- `npm test`: 171 tests passed across 19 test files (full suite ran cleanly).
- `npm run build`: production web/PWA build succeeded.

## What still needs to be done by the owner after this run

1. Provide the Punal Flex payment QR image, if the QR feature is required.
2. Obtain or point to the Kalai Digital source if the owner still wants those specific features ported.
3. Confirm the actual target version and update `package.json` + Android `versionCode` accordingly.
4. Provide the Android release keystore and `android/keystore.properties` for a signed APK/AAB.
5. Ensure Firebase project, authorized domains, Android SHA-1/SHA-256 registration, and Google Sign-In setup match the production `.env` already present.
6. Publish GitHub Releases with the NSIS installer, `latest.yml`, and blockmap, then wire `electron-updater` in the app if automatic updates are required.
7. Perform the real upgrade test on a separate Windows install with production-like data before any production rollout.

## Resolution status (v1.3.0)

All feature work requested for this run is implemented; only owner-supplied
inputs and external publishing remain.

Implemented and verified in the final tree:

- Windows auto-update: electron-updater + GitHub Releases provider, automatic
  startup check/download, manual check/download/install panel, progress and
  retry, install allowed only after `update-downloaded`, single-install guard.
  `latest.yml` and the NSIS blockmap are generated next to the installer.
- Android hardware/gesture back: modal-first, unsaved-bill confirmation,
  New/Edit Bill rules, Customer Details → Customers, Invoice Details →
  previous page, dashboard double-back within 2 seconds exits.
- Payment QR: owner upload/replace/remove, OFF by default, rendered as
  “Scan & Pay” in preview/PDF/JPG/print; the app never generates a QR and no
  third-party QR is bundled.
- 15 themes, persisted locally and via account settings; invoice output stays
  neutral and theme-independent.
- Optional per-item design name (display only) and optional customer phone.
- Backup includes counters; safe cache cleanup touches only disposable
  Chromium cache folders; single-instance lock; fixed local origin; stale PWA
  service-worker removal.
- Windows EXE v1.3.0, `latest.yml`, blockmap and a debug-signed test APK were
  built. `SHA256SUMS.txt` records their hashes.

Final gate (2026-11-25):

- `npx tsc --noEmit` → exit 0
- `npm test` → 19 files / 171 tests passed
- `npm run build` → success
- `npm run cloud:verify` → 8/8 checks, “ALL CLOUD CHECKS PASSED”
- packaged EXE smoke test → HTTP 200 on `http://localhost:38991/` and the SPA
  fallback route

Still requires the owner (cannot be done from this environment):

- Publish the Windows artifacts to the GitHub Release `v1.3.0` and run a real
  update from an older installed build.
- Provide the production Android keystore (`android/keystore.properties` +
  `.jks`) to build a signed APK/AAB; the current APK is a debug/test build.
- Upload the shop’s real payment QR image in Settings (the feature is OFF by
  default and no QR was supplied).
- Confirm `http://localhost:38991` is an authorized Firebase domain, and
  register the release signing certificate SHA-1/SHA-256 for Android Google
  Sign-In.

## End of notes
