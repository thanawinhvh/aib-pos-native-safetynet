# aib-pos-native

Staff-facing tablet POS for the `aib_v2` restaurant management backend. Runs in landscape on a counter tablet with an optional second customer-facing display. Ships in English and Thai. This is not a demo — every screen reads and writes a live HTTP API.

> Full architecture and convention details: [AGENTS.md](AGENTS.md)

---

## Stack

| Layer | Version |
|---|---|
| Expo SDK | 57.0.x |
| React Native | 0.86.0 |
| React | 19.2.3 |
| TypeScript | ~6.0.3 (strict) |
| Router | expo-router (file-based, typed routes) |
| i18n | i18next + react-i18next (en / th) |
| State | local `useState` + `useSyncExternalStore` singletons (no Redux/Zustand/Context) |
| Persistence | AsyncStorage |
| Tests | Jest 30 + ts-jest |

---

## Prerequisites

1. **Node.js** ≥ 18 and npm
2. **`aib_v2` backend** running and reachable on port `:8765` (separate repo — this app auto-detects its address from the Metro dev server host)
3. **`.env.local`** with a valid tenant key (see [Environment setup](#environment-setup) below)

---

## Environment setup

```bash
cp .env.example .env.local
# edit .env.local — set EXPO_PUBLIC_API_KEY to your tenant key
```

`.env.local` is git-ignored. Never commit a real key. See [`.env.example`](.env.example) for all variables and their descriptions.

**The app throws at startup if `EXPO_PUBLIC_API_KEY` is unset** — this is intentional.

---

## Setup & run

```bash
npm install
cp .env.example .env.local    # fill in EXPO_PUBLIC_API_KEY
npm start                     # starts Metro; press i / a / w for platform
```

For a specific platform without the interactive menu:

```bash
npm run ios       # iOS simulator
npm run android   # Android emulator
npm run web       # browser (localhost)
```

---

## Commands

| Command | Description |
|---|---|
| `npm start` | Start the Expo Metro dev server (interactive platform chooser) |
| `npm run ios` | Launch directly on iOS simulator |
| `npm run android` | Launch directly on Android emulator |
| `npm run web` | Launch in browser |
| `npm run lint` | ESLint via `expo lint` (flat config) |
| `npm test` | Run the Jest test suite |
| `npm run test:coverage` | Run Jest with coverage report |
| `npm run reset-project` | ⚠️ **DESTRUCTIVE** — see warning below |

---

## Screen map

All screens live in [`src/app/`](src/app/). Navigation is via `router.push`/`router.replace`/`router.back`.

| Screen file | Route | What it does |
|---|---|---|
| [`index.tsx`](src/app/index.tsx) | `/` | **Main POS** — category rail + searchable menu grid + order panel. Shift-gated (shows shift-open overlay when no shift is active) |
| [`bills.tsx`](src/app/bills.tsx) | `/bills` | List all bills with status filter + search; pay or reprint |
| [`bill-detail.tsx`](src/app/bill-detail.tsx) | `/bill-detail` | Single bill: void a line, apply discount, merge bills, move table, reprint, buffet round entry |
| [`kitchen.tsx`](src/app/kitchen.tsx) | `/kitchen` | KDS-style polling screen (10 s) for kitchen-routed items; mark as served |
| [`bar-monitor.tsx`](src/app/bar-monitor.tsx) | `/bar-monitor` | KDS-style polling screen for bar-routed items; mark as served |
| [`customer-display.tsx`](src/app/customer-display.tsx) | `/customer-display` | Second-screen kiosk view of the current order (3 s poll, self-healing) |
| [`menu-manage.tsx`](src/app/menu-manage.tsx) | `/menu-manage` | CRUD for menu items + option groups/templates |
| [`category-manage.tsx`](src/app/category-manage.tsx) | `/category-manage` | CRUD for menu categories + kitchen/bar routing config |
| [`buffet-manage.tsx`](src/app/buffet-manage.tsx) | `/buffet-manage` | Buffet package CRUD + start a buffet session on a bill |
| [`stock.tsx`](src/app/stock.tsx) | `/stock` | Per-item stock count adjustments |
| [`bookings.tsx`](src/app/bookings.tsx) | `/bookings` | Reservations list/create/edit (AsyncStorage-only — no backend endpoint) |
| [`reports.tsx`](src/app/reports.tsx) | `/reports` | Daily summary, hourly chart, top items, shift history, share/export |
| [`staff-login.tsx`](src/app/staff-login.tsx) | `/staff-login` | Staff username/password authentication |
| [`staff-manage.tsx`](src/app/staff-manage.tsx) | `/staff-manage` | Staff user CRUD (requires auth) |
| [`table-manage.tsx`](src/app/table-manage.tsx) | `/table-manage` | Table configuration |
| [`member-manage.tsx`](src/app/member-manage.tsx) | `/member-manage` | Member/loyalty account management |
| [`delivery.tsx`](src/app/delivery.tsx) | `/delivery` | Delivery order management |
| [`qr-menu.tsx`](src/app/qr-menu.tsx) | `/qr-menu` | QR code display for the customer self-order menu |
| [`kiosk.tsx`](src/app/kiosk.tsx) | `/kiosk` | Kiosk/self-service ordering mode (in development) |
| [`music.tsx`](src/app/music.tsx) | `/music` | MuseGen AI background music player |
| [`music-login.tsx`](src/app/music-login.tsx) | `/music-login` | MuseGen authentication |
| [`musegen-callback.tsx`](src/app/musegen-callback.tsx) | `/musegen-callback` | OAuth callback handler for MuseGen |

---

## Architecture highlights

- **Routing** — `expo-router` file-based routing; `src/app/_layout.tsx` is the root (bare `<Slot />`); all persistent state is loaded async post-mount, never blocking first paint.
- **State** — no global state library; screens hold local `useState`; cross-screen singletons (`staff session`, `currency`, `tax settings`) use `useSyncExternalStore` in `src/data/`.
- **Money** — the API speaks **integer satang**; the UI speaks **float baht**. The only conversion point is [`src/data/order.ts`](src/data/order.ts) via `toCents()` and `computeTotals()`. Never convert anywhere else.
- **API** — all network calls go through [`src/api/client.ts`](src/api/client.ts). Backend host is auto-detected from the Metro dev server `hostUri`; no hardcoded IP needed.
- **i18n** — `i18next` with `en`/`th` locale JSON in `src/i18n/locales/`. Menu item bilingual text (`name_th`, `description_th`) is separate: plain API data fields, not i18next keys.

See [AGENTS.md](AGENTS.md) for the full architecture, conventions, and known gaps.

---

## Testing

Tests live in `src/**/__tests__/**/*.test.ts`. The jest config is at [`jest.config.js`](jest.config.js).

```bash
npm test                  # run all tests
npm run test:coverage     # run with coverage report
```

Money-path characterization tests:
- [`src/data/__tests__/order.money.test.ts`](src/data/__tests__/order.money.test.ts) — `computeTotals`, `lineTotal`, satang/baht conversion
- [`src/data/__tests__/menu-options.test.ts`](src/data/__tests__/menu-options.test.ts) — option group normalization
- [`src/api/__tests__/client.layer.test.ts`](src/api/__tests__/client.layer.test.ts) — URL resolution, auth token, WS URL

---

## ⚠️ `reset-project` warning

```
npm run reset-project
```

**This command destroys the real POS application.** It moves `src/` and `scripts/` into `example/` (or deletes them) and scaffolds a blank Expo starter in their place. It is **not** a safe "clean slate" command — it wipes the actual codebase. Never run it unless you have been explicitly instructed to and understand the consequences.

---

## IBM Bob usage evidence

This repo is the target of the **SafetyNet** pipeline, a Bob 2.0 custom-mode
orchestration that audited, hardened, and self-verified this codebase — see
`RISK_MAP.md`, `RISK_REPORT.md`, and `SCORECARD.md` at the repo root, and the
`safetynet-baseline` through `safetynet-verified` git tags for the full
phase-by-phase timeline.

See [`bob-sessions/`](bob-sessions/) for IBM Bob task session summary
screenshots documenting usage throughout development (recon, orchestration,
and regression drill phases).
