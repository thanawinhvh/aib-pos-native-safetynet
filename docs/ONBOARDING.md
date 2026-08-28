# Onboarding — Day One with aib-pos-native

> Full architecture and convention details: [AGENTS.md](../AGENTS.md)

---

## What you're looking at

`aib-pos-native` is a landscape-only tablet POS for restaurant staff. It talks to a live backend (`aib_v2`, running separately) via HTTP. Every screen you see reads or writes real data — there is no mock mode. The app runs on iOS, Android, and web (browser), and ships in English and Thai.

---

## 1. Get it running

```bash
# Clone and install
git clone <repo-url>
cd aib-pos-native
npm install

# Set up your environment
cp .env.example .env.local
# Open .env.local and set:
#   EXPO_PUBLIC_API_KEY=<your tenant key>
# The app throws at startup without this — that is intentional.

# Start the aib_v2 backend (separate repo) on port 8765
# (the POS auto-detects its host from the Metro dev server address)

# Start the POS
npm start
# Press:  i  → iOS simulator
#         a  → Android emulator
#         w  → browser (localhost)
```

---

## 2. First run walkthrough

1. **Staff login** — if not already authenticated, you land on the staff login screen (`/staff-login`). Enter a staff username and password. On success you are redirected to the main POS screen (`/`).

2. **Shift-open overlay** — if no shift is currently open, the main screen shows a full-screen overlay asking for the opening staff name and cash amount. Fill it in and tap **Open Shift**. Until a shift is open, bill and order actions will 403 server-side.

3. **Place a test order**:
   - Tap a category in the left rail to filter the menu grid
   - Tap a menu item card to add it to the order panel on the right
   - If the item has option groups (spice, protein, etc.) a modal appears — make selections and confirm
   - Tap **Open Bill** at the bottom of the order panel to open a new bill (you'll be prompted for a table number)
   - After the bill is open, tap **Send** to submit the order items to the kitchen

4. **See it in the kitchen monitor** — navigate to `/kitchen` (via the gear icon → Kitchen). The item appears in the pending list. Tap **Served** to mark it done.

---

## 3. Find and change a menu price

Menu prices are data, not code — they live in the `aib_v2` database and are fetched at runtime. To change a price:

1. Navigate to **Menu Manage** (`/menu-manage`) via the gear icon on the main screen
2. Find the item and tap the price badge to edit it inline
3. Save — the change is written to the backend via `PATCH /api/menu/:id` (see [`src/data/menu.ts`](../src/data/menu.ts))

If you need to change how a price is **displayed** (currency symbol, formatting), that is in [`src/data/settings.ts`](../src/data/settings.ts) → `useMoney()`.

If you need to change how prices are **summed and taxed**, that is in [`src/data/order.ts`](../src/data/order.ts) → `computeTotals()`.

---

## 4. Where to add a test

Tests live in `src/**/__tests__/**/*.test.ts` — co-located alongside the module they test.

Example:
```
src/data/__tests__/order.money.test.ts    ← tests for src/data/order.ts
src/data/__tests__/menu-options.test.ts   ← tests for src/data/menu-options.ts
src/api/__tests__/client.layer.test.ts    ← tests for src/api/client.ts
```

To add a test for a new module `src/data/foo.ts`:
1. Create `src/data/__tests__/foo.test.ts`
2. Import your module with `import { ... } from '@/data/foo'` (the `@/` alias resolves to `src/`)
3. Run: `npm test`

The jest config ([`jest.config.js`](../jest.config.js)) runs in a pure Node environment with stubs for `expo-constants`, `react-native`, and `@react-native-async-storage/async-storage`. Tests must not make real network calls — characterize the layer, not the network.

```bash
npm test                  # run all tests
npm run test:coverage     # run with coverage report
```

---

## 5. The satang ↔ baht boundary rule

> **The API speaks satang (integer). The UI speaks baht (float). The ONLY place conversion happens is [`src/data/order.ts`](../src/data/order.ts) via `toCents()`. Never convert elsewhere.**

Satang = Thai cents. 100 satang = 1 baht. The `aib_v2` backend stores and returns all monetary values as integer satang. The POS UI works exclusively in float baht. The conversion is one-way at the data boundary:

```
UI (baht)  ──toCents()──▶  API (satang)
API (satang)  ──/ 100──▶  UI (baht)
```

`toCents(price)` uses `Math.round(price * 100)` to avoid float drift (e.g. `0.1 + 0.1 + 0.1 ≠ 0.3` in IEEE 754 — rounding per item at the satang boundary fixes this).

Tax is computed entirely in satang integers inside `computeTotals()`. The result (subtotal/tax/total) is then divided by 100 back to baht before returning to the UI.

**Never pass satang values to UI formatting functions.** Never multiply/divide by 100 outside of `src/data/order.ts`.

---

## 6. Three gotchas most likely to bite

### Gotcha 1 — Auto-detected backend host

The app derives the backend URL from wherever Metro served the bundle (`Constants.expoConfig.hostUri`). This means:

- On **web** (browser): backend must be at `http://localhost:8765`
- On a **real device** (Expo Go): device and dev machine must be on the **same Wi-Fi network**; Metro's LAN IP is used automatically
- On **Android emulator**: works via the Metro LAN IP (emulators can reach it), with `http://10.0.2.2:8765` as a fallback

If the app connects but all API calls fail, the backend might be on a different machine or a different network. Set `EXPO_PUBLIC_API_BASE_URL=http://<backend-ip>:8765` in `.env.local` to override.

### Gotcha 2 — Shift gate

The main POS screen (`/`) shows a **full-screen shift-open overlay** when no shift is active. This is not a bug or a loading state — it is intentional. Until a shift is opened:

- The overlay blocks the entire UI
- Any attempt to open a bill or add an order item will 403 from the server
- A 409 on `openShift` means another device already opened one; the app adopts that shift automatically

**If the app seems stuck on a blank overlay**, check that `aib_v2` is running and that the API key is valid.

### Gotcha 3 — `reset-project` destroys the app

```bash
npm run reset-project   # ← DO NOT RUN THIS
```

This script moves `src/` and `scripts/` into an `example/` directory (or deletes them) and scaffolds a blank Expo starter in their place. It is left over from the `create-expo-app` template and has **not been removed** to avoid breaking anything. It will silently wipe the entire POS codebase. There is no undo beyond `git restore`.

---

## Where to go next

- [AGENTS.md](../AGENTS.md) — full architecture, module reference, known gaps, conventions
- [README.md](../README.md) — commands, screen map, stack versions
- [`src/data/order.ts`](../src/data/order.ts) — money math (start here for any billing question)
- [`src/api/client.ts`](../src/api/client.ts) — the only network layer
- [`src/app/index.tsx`](../src/app/index.tsx) — main POS screen (largest, most complex)
