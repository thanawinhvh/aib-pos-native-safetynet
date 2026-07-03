# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands

- `npm start` — start the Expo dev server (press `i` for iOS simulator, `a` for Android, `w` for web)
- `npm run ios` / `npm run android` / `npm run web` — start directly on a platform
- `npm run lint` — ESLint via `expo lint`
- No test runner is configured.
- `npm run reset-project` — moves `src/` and `scripts/` to `example/` and scaffolds a blank starter `src/app/`. This wipes the actual POS app (not just boilerplate) — never run it unless explicitly asked.

## Architecture

Expo SDK 57 / React Native 0.86 / React 19 app using **expo-router** file-based routing (entry point is `expo-router/entry` in package.json). The app is a single landscape-only screen (`orientation: "landscape"` in app.json), not the multi-tab starter template — routing is just `src/app/_layout.tsx` (root layout: theme provider + splash overlay + `loadStoredLanguage()`) rendering `src/app/index.tsx` (`PosScreen`, the entire POS UI) via `Slot`.

**This is a restaurant POS UI backed by a real external API**, not mock data. `src/api/client.ts` is the fetch wrapper: base URL is `localhost:8765` (`10.0.2.2:8765` on Android emulator, since it can't reach the host via `localhost`), auth is a static `X-API-Key` dev header (`DEV_API_KEY` — placeholder credential, real auth/tenant switching is unbuilt). `src/data/menu.ts` and `src/data/order.ts` wrap it:
- Menu: `GET /api/menu`, `GET /api/menu/categories`. An item's `category` field is the category *name*, not the category `id` — filtering by selected category requires resolving id → name first (see the `filteredItems` memo in `index.tsx`).
- Order/bill lifecycle: `POST /api/bills` (open) → `POST /api/orders` (send items to kitchen) → `POST /api/bills/:id/pay` → `POST /api/printer/receipt/:id` (best-effort, needs a local print bridge). **The bill/order API takes integer satang (cents), the UI works in float dollars/baht** — conversion happens at the `data/order.ts` boundary (`toCents`/`Math.round(... * 100)`), not in components.
- There's no "open a shift" UI; opening a bill 403s server-side if no shift is open, surfaced via the existing error `Alert` rather than auto-handled.

**i18n:** `src/i18n/index.ts` initializes i18next + react-i18next with `en`/`th` resources (`src/i18n/locales/`). Language is detected synchronously from device locale at import time, then `loadStoredLanguage()` (called from `_layout.tsx` after mount, intentionally not blocking startup) overrides it from AsyncStorage if a prior choice was persisted. Use `setLanguage()` to change it — it updates i18next and persists the choice.

**Theming:** `src/constants/theme.ts` has two unrelated palettes — `Colors` (light/dark) is a leftover from the Expo starter template and mostly unused now; the POS screen itself uses the fixed dark `PosColors` palette (`PosScreen` never responds to system color scheme). Also defines `Fonts`, `Spacing`, and layout constants (`BottomTabInset`, `MaxContentWidth`).

**POS components** live in `src/components/pos/`: `CategoryRail`, `MenuCard`, `OrderPanel`, and a hand-rolled `icons.tsx` (inline SVGs — no icon library). `MenuCard` renders full-bleed item photos with a CSS gradient scrim (`experimental_backgroundImage`, not a gradient library) and stacks a full-card `Pressable` beneath smaller footer buttons as siblings rather than nesting `Pressable`s, to avoid RN Web's nested-button bug.

**Platform splits** use the `.web.tsx` suffix convention (currently only `animated-icon.tsx`/`.web.tsx`, the reanimated-based splash overlay shown from `_layout.tsx`). Follow this pattern for any new platform-specific behavior.

**Path aliases** (tsconfig.json): `@/*` → `src/*`, `@/assets/*` → `assets/*`.
