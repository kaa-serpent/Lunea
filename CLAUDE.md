# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Lunea: free, offline, French-language menstrual cycle journal (Expo 55 / React Native 0.83 / TypeScript, Android + iOS). No account, no server, no telemetry; all data stays on the device. The only network call is the ANSM RSS fetch in the contraception feature. All user-facing text, docs and commit messages are in French. Predictions are indicative only (never contraception or ovulation confirmation); no partner, pregnancy or post-partum modes.

## Commands

- `npm ci` — needs Node >= 22.13 (24 recommended). `postinstall` patches libsodium for Windows.
- `npm run check` — `tsc --noEmit` + `vitest run` (what CI runs, after `npm run dependencies:check`).
- `npx vitest run src/features/calendar/planning.test.ts` — single test file; add `-t "name"` for one test.
- `npm run test:core` (`scripts/check-core.mjs`) — dependency-free Node check of pure domain modules (contracts, validation, merge, backup codec, analysis, report). It strips TS types and rewrites imports itself, so a new module it loads must keep relative imports resolvable by its suffix mapping. It uses a test crypto adapter and does not validate native crypto.
- `npm run prebuild` then `npm run android` / `npm run ios` — native dev client. **Expo Go does not work** (SQLCipher and libsodium need native code). `npm start` runs Metro with `--dev-client`. Avoid re-running prebuild over unsaved local native changes.
- `npm run doctor` (expo-doctor), `npx expo export --platform all` to check bundles.
- Android test APK: GitHub Actions workflow "APK Android de test" (manual `workflow_dispatch`); prebuild with `LUNEA_ANDROID_PREVIEW=1` produces `app.lunea.mobile.preview` ("Lunea Test") via `app.config.ts`.

## Architecture

- `src/contracts` — shared types and civil-date helpers (`YYYY-MM-DD` strings, never Date/timezone-based). Schema version 1 with optional fields; "no entry" is distinct from an explicit zero/absent symptom.
- `src/storage` — SQLCipher DB (key per install in SecureStore), `validation.ts` (applied on load and import), `merge.ts` (import merge: dedupes, keeps local values on conflict, rejects stale previews), transactional writes; day and health fields saved in one transaction.
- `src/backup` — portable `.lunea` encrypted backup (Argon2id + XChaCha20-Poly1305 via react-native-libsodium); format spec in `src/backup/README.md` (parameters strictly fixed for v1). Import never enables local reminders or lock.
- `src/features/<area>` — screens plus pure logic and colocated `*.test.ts`: `journal` (incl. health, pain map, fertility chart), `calendar` (planning/projections), `insights` (analysis, cycle ring, trends), `contraception` (offline catalog + ANSM news cache separate from journal), `reminders` (`plan.ts` computes next triggers; `index.ts` syncs local notifications serially; `messages.ts` "petits mots doux" catalog, 7 groups × 11 odd-count variants so rotation covers every message), `privacy` (settings, lock, discreet mode), `report` (monthly summary + PDF HTML), `backup`, `widget`.
- `App.tsx` merges pause preference and no-periods mode into the screens; `src/ui.tsx` exposes the theme (light, plum, dark, system). Printed reports keep a light background.
- `plugins/` — Expo config plugins (`with-private-data`, `with-android-widget`, `with-ios-widget`) with Kotlin/Swift sources; `modules/lunea-widget` is the native bridge. Widgets never read the DB; they show a private shortcut by default and the cycle day only on local consent. Plugin tests in `plugins/*.test.js`.
- Prediction rules: from the first flux a rough range assuming a 28-day cycle; 12-month projections and predictive reminders need ≥ 3 complete cycles. See `docs/planning.md`.

## Conventions and docs

- Never commit journal data, backups, keys or personal screenshots; use fictional data only.
- Notification content is generic/neutral; discreet and locked modes always use a general phrase.
- Docs worth reading before touching a feature: `docs/reprise.md` (handoff guide, validation checklist), `docs/sante.md`, `docs/planning.md`, `docs/tendances.md`, `docs/widget-android.md`, `VALIDATION.md` (device test results), `PLAN-LUNEA.md` (original plan). Update the relevant doc and README when behavior changes.
