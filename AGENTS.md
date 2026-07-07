# AGENTS.md

## ⚠️ Expo HAS CHANGED

This app runs **Expo SDK 57** — new enough that model training data is likely stale or wrong. Read the exact versioned docs at <https://docs.expo.dev/versions/v57.0.0/> before writing any Expo/React Native code. Don't rely on memorized APIs from older SDKs (old `expo-router` conventions, old `expo-splash-screen` API, etc.).

## Project overview

`aib-pos-native` is the **staff-facing tablet POS UI** for a real restaurant-management backend (`aib_v2`, a separate service, not in this repo). It is not a mock-data demo — every screen reads/writes a live HTTP API. It's landscape-only, designed for a counter tablet plus an optional second customer-facing display screen, and ships in English and Thai.

Stack: Expo SDK 57 · React Native 0.86 · React 19 · TypeScript (`strict: true`) · `expo-router` (file-based, typed routes) · i18next/react-i18next · AsyncStorage for local persistence. There is **no global state library** (Redux/Zustand/Context) — screens hold their own local state, and a handful of `data/*.ts` modules expose small reactive external-store singletons (`useSyncExternalStore`) for the few things that genuinely span screens: staff session, currency symbol, tax settings.

## Commands

- `npm start` — start the Expo dev server (press `i` for iOS simulator, `a` for Android, `w` for web)
- `npm run ios` / `npm run android` / `npm run web` — start directly on a platform
- `npm run lint` — ESLint via `expo lint` (flat config, `eslint-config-expo`)
- `npx tsc --noEmit` — typecheck (no dedicated `typecheck` script exists)
- No test runner is configured — don't invent one unless asked
- `npm run reset-project` — **destructive**: interactively moves `src/` and `scripts/` into `example/` (or deletes them outright) and scaffolds a blank starter `src/app/`. This wipes the actual POS app, not boilerplate. Never run it unless explicitly asked

## Architecture

### Entry & routing

`expo-router/entry` (see `package.json`) → `src/app/_layout.tsx` is the root layout: wraps everything in expo-router's `ThemeProvider`, renders the reanimated splash overlay (`src/components/animated-icon.tsx`), and — after mount, non-blocking — fires four async "restore persisted state" calls (`loadStoredLanguage`, `loadStoredCurrency`, `loadStoredTaxSettings`, `loadStoredStaffSession`). It renders a bare `<Slot />`, so every file directly under `src/app/` is a top-level route with no shared chrome beyond that.

Screens (`src/app/*.tsx`, one per file, navigated with `router.push`/`router.replace`/`router.back`):

- `index.tsx` — the main POS screen (`PosScreen`): category rail + searchable menu grid + order panel, shift-gated (see below). Default/home route.
- `bills.tsx` — list all bills with status filter + search, reprint, pay
- `bill-detail.tsx` — single bill: void a line, discount, merge bills, move table, reprint, buffet round entry
- `kitchen.tsx` / `bar-monitor.tsx` — KDS-style polling screens (10s interval) for `kitchen`/`bar`-routed order items, mark-as-served
- `customer-display.tsx` — second-screen kiosk view of the "current" order, 3s poll, no retry UI (self-heals on the next tick)
- `menu-manage.tsx` + `category-manage.tsx` — CRUD for menu items/categories, category kitchen/bar routing, option groups/templates
- `buffet-manage.tsx` — buffet package CRUD + start a buffet session on a bill
- `stock.tsx` — per-item stock count adjustments
- `bookings.tsx` — reservations list/create/edit; **local-only** (AsyncStorage), no backend endpoint exists for this (mirrors a gap in aib_v2's own web admin)
- `reports.tsx` — daily summary, hourly chart, top items, shift history, share/export
- `staff-login.tsx` → `staff-manage.tsx` — staff auth + user CRUD (see Auth below)

Most of these are reachable from the gear icon on `index.tsx` via `src/components/pos/settings-modal.tsx`'s `PAGES` array — check/update that list when adding a new manage/report screen so it's actually reachable in the UI.

### API layer

`src/api/client.ts` is the only fetch wrapper; **all** network calls should go through it.

- **Host resolution**: derives the backend origin from wherever Metro served the bundle (`Constants.expoConfig?.hostUri`), not a hardcoded IP — one rule that covers web (localhost), Android emulator, and real devices on the same Wi-Fi as the dev machine. Falls back to `10.0.2.2` (Android emulator loopback) only if `hostUri` is unavailable. Port is always `:8765`.
- **Tenant auth**: every request sends a static `X-API-Key` header (`DEV_API_KEY`, a placeholder dev credential — expected to become configurable when real multi-tenant auth is built; don't "fix" it by removing it).
- **Staff auth**: layered on top of, not instead of, the tenant key. `apiGetAuth`/`apiPostAuth`/`apiPatchAuth`/`apiDeleteAuth` add a `Bearer` JWT (in-memory via `setAuthToken`/`getAuthToken`, persisted by `src/data/auth.ts`) alongside `X-API-Key`. Currently only `/api/staff/*` routes require it.
- `apiPostRoot` hits `/auth/login` at the API root (no `/api` prefix, no tenant requirement — the backend resolves the tenant from the staff account itself).
- `resolveApiUrl(path)` turns the API's relative `image_url` values into absolute URLs for `<Image>`; already-absolute (CDN) URLs pass through untouched.

### Data modules (`src/data/*.ts`)

Thin, typed wrappers around specific API resources. **Prefer calling these from screens rather than `src/api/client.ts` directly** — a few older screens still inline `apiGet`/`apiPost` calls for endpoints with no dedicated module yet; add a `data/` module for new resources rather than extending that pattern.

- `menu.ts` — menu items, categories, category kitchen/bar routing, option groups & templates CRUD
- `menu-options.ts` — client-side port of the backend's option-group normalization (single/multi/synthetic "quantity" selection modes). Needed because the staff order endpoint has no structured-options field, so picked modifiers get flattened into a comma-joined `notes` string instead
- `order.ts` — bill open, order-item add/void/set-quantity, pay, receipt print, PromptPay QR, tax/total math (`computeTotals`) — satang↔baht conversion happens at this boundary (see Money below)
- `shift.ts` — open/close/get-current shift
- `auth.ts` — staff login/logout, reactive `useCurrentStaff()` session (via `useSyncExternalStore`)
- `staff.ts` — staff member CRUD (uses the `*Auth` client functions)
- `settings.ts` — currency symbol and tax rate/inclusive/visible, each reactive via `useSyncExternalStore` + persisted to AsyncStorage; `useMoney()` is the hook to format any baht amount
- `buffet.ts` — buffet package CRUD, session start/lookup, round submission
- `bookings.ts` — **AsyncStorage-only**, no backend (see Bookings screen note above)
- `display.ts` — polling fetch for the customer-facing display

### Money & tax

The bill/order backend works in **integer satang (cents)**; the UI works in **float baht**. Conversion happens only at the `data/order.ts` boundary (`toCents` / `Math.round(amount * 100)`) — screens and components should stay in baht throughout. Tax rate/inclusive-mode/visibility are staff-configurable (`data/settings.ts`, defaults: 7%, exclusive, visible) — always read them via the `useTax*` hooks rather than assuming a fixed rate. The currency symbol (฿/$) is a **display-only** preference; amounts are always baht underneath.

### Shift gating

There's no dedicated "open shift" screen — `index.tsx` shows a blocking full-screen overlay (staff name + opening cash) whenever `getCurrentShift()` returns null, and opening a bill/order 403s server-side without one. A 409 from `openShift` (another device opened one first) is handled by adopting the shift `getCurrentShift()` now returns, rather than surfacing an error.

### i18n

`src/i18n/index.ts` initializes i18next + react-i18next with `en`/`th` resources (`src/i18n/locales/`). Language is detected **synchronously** from device locale at import time (so first paint is never in the wrong language), then `loadStoredLanguage()` (called from `_layout.tsx` post-mount) overrides it from AsyncStorage asynchronously if a prior choice was persisted. Always change language via `setLanguage()` (updates i18next *and* persists) — never call `i18n.changeLanguage` directly. Locale JSON is namespaced by feature (`menu`, `order`, `shift`, `settings`, `staffLogin`, `tables`, `alerts`, …) — add new keys to **both** `en.json` and `th.json` at the same path, and use `t('namespace.key', { interpolation })` rather than string concatenation.

Menu item bilingual text is a separate mechanism from UI i18n: `MenuItem.name`/`.name_th` and `.description`/`.description_th` are plain data fields from the API (not i18next keys) — pick with `currentLanguage === 'th' ? item.name_th || item.name : item.name`, falling back to English when a Thai value is missing.

### Theming

`src/constants/theme.ts` defines two unrelated palettes: `Colors` (light/dark) is a leftover from the Expo starter template and effectively unused by the POS UI; **`PosColors`** is the fixed dark palette every real POS screen uses (the app never responds to system color scheme). Also exports `Fonts`, `Spacing`, `BottomTabInset`, `MaxContentWidth`. Use `PosColors` for any new screen/component, not `Colors`. `src/components/ui/` and `src/hooks/` are currently empty (template leftovers) — don't assume shared components/hooks live there.

### Components (`src/components/pos/`)

Modals (`*-modal.tsx`) are controlled components (`visible`/`onClose`/`onConfirm` props). Notable patterns:

- No icon library — every icon is a hand-rolled inline `react-native-svg` component. `src/components/pos/icons.tsx` has a shared set, but many screens (bar-monitor, bill-detail, bills, bookings, buffet-manage, category-manage, customer-display, kitchen, reports, staff-login, staff-manage, stock) also define their own local `BackIcon`/`PlusIcon`/etc. instead of importing from it. Match whichever pattern the file you're editing already uses rather than drive-by-refactoring icons into a shared import.
- `menu-card.tsx` renders a full-bleed photo (`expo-image`, via `resolveApiUrl`) with a CSS gradient scrim using RN Web's `experimental_backgroundImage` (no gradient library), and stacks the full-card "add" `Pressable` and the smaller price/edit-price buttons as **siblings**, not nested `Pressable`s, to avoid React Native Web's nested-`<button>` bug.
- `option-groups-editor.tsx` is a shared, fetch-free controlled component reused by both the inline menu-item editor and the standalone option-templates modal.

### Platform splits

Use the `.web.tsx` suffix convention for platform-specific behavior — currently only `animated-icon.tsx`/`animated-icon.web.tsx` (the splash overlay; the web version is driven by `animated-icon.module.css` and skips the native reanimated overlay entirely).

### Path aliases

`@/*` → `src/*`, `@/assets/*` → `assets/*` (see `tsconfig.json`).

## Conventions

- TypeScript strict mode — avoid `any`; the codebase consistently types API responses even for endpoints with only one caller.
- ESLint (`eslint-config-expo` flat config) plus editor-enforced `organizeImports` / `sortMembers` / `fixAll` on save (`.vscode/settings.json`) — keep imports sorted and don't fight the auto-fixer.
- Comments in this codebase frequently explain **why**, especially backend quirks (e.g. "category is a name, not an id", "response_model silently drops fields", "422 means no promptpay_id configured") — preserve and update these when the underlying behavior changes; they're load-bearing context, not filler.
- Reactive cross-screen state (`useCurrentStaff`, `useCurrency`, `useTax*`) is implemented with `useSyncExternalStore` + a module-level singleton + AsyncStorage, not Context — follow this pattern for any new small piece of global client state instead of introducing a state library or Context provider.
- Typical screen shape: local `useState` for fetched data + a `loading`/`error`/`reloadToken` trio for fetch-on-mount-with-retry, a `useCallback`-wrapped `load()`, and hand-rolled SVG icons declared at the top of the file.

## Known gaps (don't silently "fix" these without being asked)

- `DEV_API_KEY` in `src/api/client.ts` is a hardcoded placeholder tenant credential; real multi-tenant auth is unbuilt.
- `src/data/bookings.ts` is AsyncStorage-only — there is no backend reservations API.
- `printReceipt` is best-effort (`.catch(() => {})`) — it depends on a local print bridge that may not be running; a rejected print must never block payment completion.
- `fetchPromptPayQr` 422s if the tenant has no `promptpay_id` configured — callers should fall back to the plain payment-method selector, not treat it as a hard error.
- The customer display's "current order" is restaurant-wide (most-recently-opened bill), not per-table — a backend limitation shared with aib_v2's own web customer-display page.
