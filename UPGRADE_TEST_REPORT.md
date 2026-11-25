# Punal Flex Billing v1.3.0 — Build, Upgrade & Test Report

Date: 2026-11-25
Host: Windows 11 Home Single Language 10.0.26300 (x64)
Node: v24.19.0 · npm: 11.17.0
Electron: 32.3.3 · electron-builder: 25.1.8
Java: OpenJDK 17.0.21 (Temurin/JBR) · Gradle 8.2.1 · AGP 8.2.1
Android SDK: platform 34, build-tools 34.0.0, platform-tools

This report records only checks that were actually executed. Anything not run is
listed explicitly under “Not performed”.

---

## 1. Source recovery and static checks

- The workspace had a CR-corruption pattern (thousands of stray bare `\r`
  characters) in six files: `src/store/AppContext.tsx`, `src/pages/Billing.tsx`,
  `src/pages/Settings.tsx`, `src/clearData.test.ts`, `electron/main.cjs` and the
  Android asset `index.html`. The stray CRs were removed while preserving UTF-8
  text and normal CRLF line endings. No content was discarded.
- Broken modules were rewritten rather than patched: `electron/main.cjs`,
  `electron/preload.cjs`, `src/lib/themes.ts`, `src/pages/Settings.tsx`,
  `src/store/AppContext.tsx`, `src/lib/autoUpdate.ts`.
- Redundant, unused theme/back helpers from the interrupted run were removed
  (`webTheme.ts`, `themeVars.ts`, `themeModeStore.ts`, `themeModeOptions.ts`,
  `appInitializer.ts`, `androidBack.ts`, `customerValidation.ts`,
  `usePaymentQr.ts`). `src/lib/themes.ts` is the single theme source of truth.
- `node --check electron/main.cjs` → exit 0
- `node --check electron/preload.cjs` → exit 0

**Command:** `npx tsc --noEmit`
**Result:** exit 0, no diagnostics.

---

## 2. Automated tests

**Command:** `npm test` (`vitest run`)
**Result:** **19 test files passed, 171 tests passed, 0 failed.**

Adjustments made while repairing (all reflected in the suite):

- `src/clearData.test.ts` import corrected to `./lib/clearData`.
- “Clear Data (All)” restores stripping of app-owned `skfb:*` keys (local
  database, demo session, diagnostics) while keeping `firebase:*` auth keys and
  unrelated keys. This matches the test contract and the original behaviour.
- The customer-validation test now checks a malformed (non-empty) phone instead
  of a missing phone, because the phone is intentionally optional in v1.3.0.
- Test fixtures updated for the nullable `Customer` fields
  (`phone`/`address`/`email`/`notes`) and the item `designName`.
- A duplicate placeholder was removed from the item builder so the CUSTOM item
  name field is unambiguous.

---

## 3. Web/PWA production build

**Command:** `npm run build`
**Result:** success.
- `tsc --noEmit` clean.
- Vite build completed (`✓ built`), PWA generated `dist/sw.js` +
  `dist/workbox-9c191d2f.js`, 59 precache entries.

---

## 4. Cloud verification (Firebase emulators, real rules)

**Command:** `npm run cloud:verify`
(Firestore + Auth emulators, project `demo-skflex`, real
`firebase/firestore.rules`.)

**Result:** **8/8 checks passed** — “ALL CLOUD CHECKS PASSED”.

Checks exercised the app’s real services:

1. Authentication and `users/{uid}` base path.
2. User isolation (another user cannot read or write).
3. Two-device realtime sync.
4. Offline invoice creation (10×10 Flex = ₹750, ₹500 paid).
5. Reconnect/resume without duplicates.
6. Duplicate-number prevention and reconciliation.
7. Invoice-number allocation.
8. Persistence after sign-out/sign-in.

Note: the verification script still expected the old `SK-####` prefix. It was
corrected to use the app’s real default prefix (`PF`, from
`DEFAULT_SETTINGS.invoicePrefix`) and to parse the numeric tail robustly. This
was a test-script fix only; application behaviour was not changed.

---

## 5. Windows EXE build and smoke test

**Command:** `npm run electron:build` (`electron-builder --win --publish never`)
**Result:** exit 0.

Artifacts:

| File | Size (bytes) | Notes |
| --- | ---: | --- |
| `Punal-Flex-Billing-v1.3.0-Setup.exe` | 118,548,580 | NSIS, unsigned |
| `Punal-Flex-Billing-v1.3.0-Setup.exe.blockmap` | 123,503 | differential update |
| `latest.yml` | 367 | version 1.3.0 |

- EXE metadata: `FileVersion 1.3.0`, `ProductVersion 1.3.0`.
- `release/win-unpacked/resources/app-update.yml` contains the GitHub provider:
  `owner: 2navinkishore2-wq`, `repo: punal-flex-billing`, `provider: github`.
- `latest.yml` was independently verified: the SHA-512 computed from the EXE
  matches the `sha512` written in `latest.yml`
  (`+6lK7uENdehxXMym+1gTn93Hi7OFLG+GaMZ7keoxjNRAzklGUuS71NEDcWQElzkeAc6MGlxQEIbFVEttBBaDxw==`).

**Runtime smoke test (packaged app, `release/win-unpacked`):**

- Launched `Punal Flex Billing.exe`; the local server answered
  `GET http://localhost:38991/` with **200**.
- `Content-Type: text/html; charset=utf-8`, `Cache-Control: no-store`.
- Response contained `<div id="root">`, the app title and a hashed asset script.
- Deep link fallback: `GET /settings` returned **200** with the app shell
  (HashRouter-compatible fallback).
- The launched process was then closed cleanly; no process remained.

This verifies packaging, preload load, fixed-origin server and asset serving.
It does **not** verify interactive UI flows or Google sign-in.

---

## 6. Android APK build

The workspace had no Android SDK and no JDK 17. A local toolchain was
provisioned:

- JDK 17 (Temurin 17.0.21.1) — temporary toolchain directory.
- Android command-line tools, `platforms;android-34`,
  `build-tools;34.0.0`, `platform-tools` at
  `%LOCALAPPDATA%\Android\Sdk`.
- All SDK licenses accepted.

**Command:** `npm run android:apk`
(`npm run build && cap sync android && gradlew assembleDebug`)
**Result:** `BUILD SUCCESSFUL in 58s`, 186 tasks.

- Capacitor sync found 4 plugins including **`@capacitor/app@6.0.3`** (required
  for the hardware/gesture back handler).
- APK: `android/app/build/outputs/apk/debug/app-debug.apk` (8,994,349 bytes).
- Copied to `release/Punal-Flex-Billing-v1.3.0-test.apk`.

APK metadata (`aapt dump badging`):

```
package: name='com.skflexbilling.app' versionCode='2' versionName='1.3.0'
sdkVersion:'22'  targetSdkVersion:'34'
application-label:'Punal Flex Billing'
```

Signature (`apksigner verify --print-certs`):

```
Signer #1 certificate DN: C=US, O=Android, CN=Android Debug
```

**The APK is debug-signed.** No `android/keystore.properties` and no `.jks`
exist in the workspace, so no production-signed release APK/AAB was produced,
and no replacement production signing key was generated. The filename includes
`-test` to make this explicit.

`adb devices` reported **no connected device/emulator**, so the APK was not
installed or launched on a device.

---

## 7. Data-safety verification (code-level)

- Safe cache cleanup removes only disposable Chromium cache folders
  (`Cache`, `Code Cache`, `GPUCache`, Dawn/Graphite/Shader caches) under the
  Electron session/user data roots. It never touches Local Storage, IndexedDB,
  Session Storage, Cookies, Network state, the offline queue or app documents.
- Single-instance lock (`app.requestSingleInstanceLock`) and fixed origin
  `http://localhost:38991` (fallback to an ephemeral port only if the port is
  already held).
- Packaged EXE/APK unregister any PWA service worker; Electron additionally
  clears service-worker storage at startup, so an update cannot be served from
  a stale precache.
- Backup collection set now includes:
  `customers`, `invoices`, `payments`, `ledger`, `frameRates`, `settings`,
  `counters`. Settings include `themeId` and the payment-QR block.
- Auto-update install guard: `quitAndInstall` refuses unless state is
  `downloaded`; a second install request is rejected; `autoInstallOnAppQuit` is
  false; `update-downloaded` is the only event that sets the installable state;
  electron-updater verifies the `sha512` from `latest.yml`.

---

## 8. Not performed (and why)

1. **End-to-end Windows auto-update against a real GitHub Release.**
   No GitHub token/write access was available, and v1.3.0 was not published.
   The updater, IPC, progress events, `latest.yml`, blockmap and provider
   configuration were built and inspected, but a real download-and-install
   cycle was not executed. Do not claim the update path is production-verified
   until it is run.
2. **Installing v1.3.0 over an installed v1.0.0 build and checking data.**
   The installer was not run (to avoid altering the host installation). The
   packaged app was launched from `win-unpacked` for the smoke test only.
3. **Interactive Windows UI walkthrough** (back-navigation, theme switching,
   QR upload, PDF/JPG/print) — requires a human at the GUI; not automated here.
4. **Google sign-in inside the packaged EXE.** This also depends on
   `http://localhost:38991` being an authorized Firebase domain for project
   `sk-flex-billing`; that console setting could not be verified from here.
5. **Android on-device test.** No device or emulator was connected. Google
   Sign-In on Android also needs the signing certificate SHA-1/SHA-256
   registered in Firebase; the debug certificate is not the production one.
6. **Payment-QR rendering with a real shop QR.** No QR image was provided. The
   feature is OFF by default and never invents an account or QR.

---

## 9. Owner acceptance checklist

Windows (after publishing the release):

1. Upload `Punal-Flex-Billing-v1.3.0-Setup.exe`,
   `Punal-Flex-Billing-v1.3.0-Setup.exe.blockmap` and `latest.yml` to the
   GitHub Release `v1.3.0` (all three are required).
2. Install v1.3.0 on a test machine with production-like data, then:
   - open Settings → App Updates → **Check for updates** (expect “latest”),
   - publish a higher version, relaunch and confirm the automatic check,
   - confirm progress, verification, then **Restart & install** only after the
     download completes,
   - confirm customers/invoices/payments/ledger/settings survive the update,
   - confirm a second click cannot start a second install and the app does not
     restart prematurely.
3. Add `http://localhost:38991` to Firebase Authentication → Authorized domains.
4. Test Google sign-in and Demo mode.

Android:

1. Provide `android/keystore.properties` + the production `.jks` (never commit
   them), register the certificate SHA-1/SHA-256 in Firebase, then build a
   signed release APK/AAB.
2. Install the test APK on a device and verify: hardware back (modal first,
   unsaved-bill confirmation, double-back exit), themes, optional phone,
   design name, payment QR on preview/PDF/JPG/print.

---

## 10. Artifact checksums

See `SHA256SUMS.txt`:

```
c2039234738739ab27ececf14b404f84739dc809601a4b875972a14d335c5958  Punal-Flex-Billing-v1.3.0-Setup.exe
259816d6109e4523cf41c332451719365be7c2098a56981c420ecbcdf7c472e6  Punal-Flex-Billing-v1.3.0-Setup.exe.blockmap
b0fb847bce74f8d31c6458ab5bc83ff454ba02e8f81346b6f7340a6fbf52cdb8  latest.yml
c8427ea940c80fe3b886f8e925106de2e766b19cd526d2641903fdd3f82370f4  Punal-Flex-Billing-v1.3.0-test.apk
```
