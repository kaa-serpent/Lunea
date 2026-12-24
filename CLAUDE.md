# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Lunea: free, offline, French-language menstrual cycle journal, delivered as an installable PWA (Expo 55 / React Native Web / TypeScript) at `https://lunea.accesdiscret.fr`. No account, no telemetry; the journal stays in the browser storage of the device. All user-facing text, docs and commit messages are in French. Predictions are indicative only (never contraception or ovulation confirmation); no partner, pregnancy or post-partum modes.

The migration from the native apps follows `PLAN-PWA.md` (branch `pwa`). The last native version is tagged `native-final`. `TODO(lot X)` marks temporary stubs.

## Commands

- `npm ci` — needs Node >= 22.13 (24 recommended).
- `npm run check` — `tsc --noEmit` + `vitest run`.
- `npx vitest run src/features/calendar/planning.test.ts` — single test file; add `-t "name"` for one test.
- `npm run test:core` — dependency-free Node check of pure domain modules. A new module it loads must keep relative imports resolvable by its suffix mapping.
- `npm run build` then `npm run test:e2e` — Playwright on the exported `dist/` (Chromium Pixel 7, WebKit iPhone 14). Set `LUNEA_E2E_PORT` when several worktrees run at once.
- `npm start` — Metro dev server for the web.

## Architecture

- `src/contracts` — shared types, civil-date helpers (`YYYY-MM-DD` strings, never Date/timezone-based) and `platform.ts` (Vault, Files, dialogs; frozen). Schema version 1 with optional fields; "no entry" is distinct from an explicit zero/absent symptom.
- `src/platform` — browser services: `dialog.tsx`, `files.ts`, `back.ts`/`backStack.ts` (one history entry per open screen: use `useBackStep`), `viewport.ts` (virtual keyboard).
- `src/storage` — `repository.ts` (journal rules over a `StateStore` with revision check), `validation.ts` (applied on load and import), `merge.ts` (import merge: dedupes, keeps local values on conflict, rejects stale previews), `vault.ts` (states, lock, recovery), `sealing.ts` (AES-GCM records; any new stored value must raise `FORMAT`), `database.ts` (IndexedDB only: never await crypto inside a transaction), `index.ts` (the `vault`).
- `src/backup` — portable `.lunea` encrypted backup (Argon2id + XChaCha20-Poly1305 via libsodium-wrappers-sumo); format spec in `src/backup/README.md` (parameters strictly fixed for v1). Import never enables reminders or lock. Argon2id runs in one worker (`client.ts`, `jobs.ts`), also used by the vault: add jobs there, a second worker sharing its modules breaks silently.
- `src/pwa` + `public/` + `scripts/build-pwa.mjs` — landing page at `/`, app at `/app/`, install gate on iOS Safari, service worker (precache with integrity hashes; an update applies only on request).
- `deploy/`, `Dockerfile`, `.github/workflows/image.yml` — nginx image with the ANSM relay (`/api/ansm/<feed>`), built and tested in CI.
- Unsaved drafts are kept sealed in the vault (`features/journal/keptDraft.ts`); the current day comes from `useToday`, never from the opening.
- `src/features/<area>` — screens plus pure logic and colocated `*.test.ts`: `journal`, `calendar`, `insights`, `contraception`, `reminders` (`plan.ts`, `messages.ts`: 7 groups × 11 odd-count variants so rotation covers every message), `privacy` (`useJournal.ts`: vault state, relock, re-read; `erased.ts`: only place that clears data kept outside the journal), `report`, `backup`.
- `App.tsx` merges pause preference and no-periods mode into the screens; `src/ui.tsx` exposes the theme (light, plum, dark, system). Printed reports keep a light background.
- Prediction rules: from the first flux a rough range assuming a 28-day cycle; 12-month projections and predictive reminders need ≥ 3 complete cycles. See `docs/planning.md`.

## React Native Web traps

- `Alert.alert()` and `BackHandler` do nothing: use `showDialog` and the History API.
- `accessibilityState` is ignored: use `aria-*` props, and `pressedState()` for toggle buttons.
- Never set `keyboardDismissMode="on-drag"`: any scroll, even the browser revealing the focused field, closes the keyboard.
- Metro emits classic scripts: a dependency using `import.meta` breaks the whole app at load time although the export succeeds. Always run the e2e tests.

## E2E traps

- Use `test` from `e2e/profile.ts` when the journal matters: Playwright contexts are private browsing, where WebKit loses IndexedDB mid-session.
- Open `/app/`, and call `simulateStandalone` first, otherwise the iPhone project gets the install guide.
- Linux WebKit (CI) differs from macOS: run the suite on a Mac too.

## Conventions and docs

- Never commit journal data, backups, keys or personal screenshots; use fictional data only.
- Notification content is generic/neutral; discreet and locked modes always use a general phrase.
- Docs worth reading before touching a feature: `PLAN-PWA.md`, `docs/sante.md`, `docs/planning.md`, `docs/tendances.md`, `VALIDATION.md` (device test results). `docs/reprise.md` (state and traps), `deploy/README.md` (hosting; nothing deploys automatically). Update the relevant doc and README when behavior changes.
