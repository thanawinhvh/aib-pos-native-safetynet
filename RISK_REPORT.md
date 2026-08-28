# RISK_REPORT.md — Phase 1 AUDIT

**Timestamp:** 2026-08-28T14:49:54Z (UTC)
**Branch:** `hackathon-demo` · HEAD `24b2400`
**Phase:** 1 AUDIT — read-only. No production files modified.
**Input:** `RISK_MAP.md` (Phase 0 RECON output)

---

## Audit Category 1 — Test Safety Net

### Finding 1.1 — No test runner, no tests

**Severity: CRITICAL**

| Evidence | Result |
|---|---|
| `npx jest --version` | Returns `30.4.1` (installed globally via npx), **but** `package.json` has no `jest`, `vitest`, `@testing-library/*`, or any `test`/`spec` script in `"scripts"` |
| `find . -name "*.test.ts" -o -name "*.spec.ts"` | Zero results — codebase-wide |
| `package.json "devDependencies"` | Only `typescript`, `eslint`, `eslint-config-expo`, `@types/react` |
| `jest.config.*` / `vitest.config.*` | No config files exist |

**Effect:** Every money-path module (`src/data/order.ts`, `src/api/client.ts`, `src/components/pos/payment-modal.tsx`, `src/app/bill-detail.tsx`) runs with **zero automated regression coverage**. The Phase 0 rounding-error and unit-mismatch findings (RISK_MAP §1) cannot be guarded against regressions.

**Remediation:**
1. Install `jest`, `jest-expo`, `@testing-library/react-native`.
2. Write characterization tests for `computeTotals` (both inclusive and exclusive paths), `lineTotal`, `toCents`, and the `computedSubtotal/computedDiscount` computation in `bill-detail.tsx`.
3. Add a CI step: `npm test -- --ci`.

**Owner:** Test Surgeon subagent.

---

## Audit Category 2 — Secret Hygiene

### Finding 2.1 — Production API key bundled into EXPO_PUBLIC env var

**Severity: CRITICAL**

| Evidence | File:line |
|---|---|
| `.env.local` contains `EXPO_PUBLIC_API_KEY=aib_dev_aroix1000_***REDACTED***` | `.env.local:4` |
| `.env.local` contains `EXPO_PUBLIC_API_BASE_URL=https://aibpos.app` | `.env.local:5` |
| `EXPO_PUBLIC_*` vars are inlined into the Metro JS bundle at build time (Expo design) | [Expo docs](https://docs.expo.dev/guides/environment-variables/) |

**What this means:** Any distributed APK/IPA or Expo Go bundle built while `.env.local` is present ships `aib_dev_aroix1000_***REDACTED***` as a plaintext string inside the bundle. Anyone with binary access (customer, security researcher, disgruntled staff member) can extract it in under 30 seconds with `strings` or a JS decompressor.

**Mitigating factor:** `.gitignore` line 34 (`.env*.local`) correctly excludes the file from source control — the key has never been committed to git history (verified: `git log --all -S "aib_dev_aroix1000" --oneline` returns no commits). `.claude/code-bank/bank.md` contains the key but is also git-ignored (`.gitignore:45`).

**Remaining risk:** The key is live in the local working copy and will be bundled into any production build run from this machine.

**Remediation:**
1. Rotate `aib_dev_aroix1000_***REDACTED***` immediately — even if never committed, it has been in an active production `.env.local` pointing at `https://aibpos.app`.
2. Comment out or delete the `EXPO_PUBLIC_API_BASE_URL` override after the production UI review is complete (the `.env.local` comment already says to do this).
3. Long-term: move the key to a server-side session bootstrap, not a bundled constant.

**Owner:** Secret Sweeper subagent.

---

### Finding 2.2 — Hardcoded fallback credential in two source files

**Severity: HIGH**

| Evidence | File:line |
|---|---|
| `const DEV_API_KEY = process.env.EXPO_PUBLIC_API_KEY ?? 'aib_dev_aroix1000_replace_me'` | [`src/api/client.ts:11`](src/api/client.ts:11) |
| `const DEV_API_KEY = process.env.EXPO_PUBLIC_API_KEY ?? 'aib_dev_aroix1000_replace_me'` | [`src/data/music.ts:88`](src/data/music.ts:88) |

The fallback string `aib_dev_aroix1000_replace_me` is not a real credential, but (a) it is structurally identical to the real key format, (b) the pattern in the codebase trains future engineers to think inline API key fallbacks are normal, and (c) having `DEV_API_KEY` defined independently in two files means a future refactor could diverge silently (music.ts could end up with a different key than client.ts).

**Remediation:**
1. Replace both fallback strings with an explicit `throw new Error('EXPO_PUBLIC_API_KEY not set')` in development, or `undefined` with a guard check at runtime.
2. Consolidate: `music.ts` should import `resolveApiKey()` or the already-resolved `DEV_API_KEY` from `client.ts` rather than defining its own.

**Owner:** Secret Sweeper subagent.

---

### Finding 2.3 — API key exposed in WebSocket URL query parameter

**Severity: HIGH**

| Evidence | File:line |
|---|---|
| `return \`${wsBase}${path}${separator}api_key=${encodeURIComponent(DEV_API_KEY)}\`` | [`src/api/client.ts:184`](src/api/client.ts:184) |
| Comment: "(_resolve_websocket_tenant) explicitly supports api_key as a query param" | [`src/api/client.ts:178`](src/api/client.ts:178) |

URL query params are visible in: server access logs, browser history, TLS-terminating proxy logs, Referrer headers on subsequent navigations, and any network debugging tool. This is a well-known anti-pattern for bearer credentials.

**Remediation:**
- If the backend supports it: move the key to a `Sec-WebSocket-Protocol` subprotocol header or an initial authenticated handshake message, not the URL.
- If it doesn't: document this as a known backend limitation and add a warning comment; this is not a client-side fix alone.

**Owner:** Secret Sweeper subagent.

---

### Finding 2.4 — Staff JWT stored in unencrypted AsyncStorage

**Severity: MEDIUM**

| Evidence | File:line |
|---|---|
| `await AsyncStorage.setItem(STORED_TOKEN_KEY, res.access_token)` | [`src/data/auth.ts:65`](src/data/auth.ts:65) |
| `STORED_TOKEN_KEY = 'pos-staff-token'` | [`src/data/auth.ts:19`](src/data/auth.ts:19) |

AsyncStorage is unencrypted on both Android and iOS. On a rooted/jailbroken device (or via USB ADB on Android), the staff JWT is recoverable in plaintext. For a counter tablet in a public-facing venue, physical access risk is real.

**Remediation:** Use `expo-secure-store` (uses iOS Keychain / Android Keystore) for the JWT. AsyncStorage is acceptable for display preferences but not credentials.

**Owner:** Secret Sweeper subagent.

---

## Audit Category 3 — Documentation Debt

### Finding 3.1 — README is the default Expo template (wrong app)

**Severity: HIGH**

| Evidence | Detail |
|---|---|
| `README.md` content | Verbatim `create-expo-app` boilerplate; describes a generic Expo starter, not this POS app |
| No mention of: backend (`aib_v2`), API port `:8765`, tenant `X-API-Key`, satang/baht boundary, shift gating, dual-display mode, `loadStoredLanguage`, `.env.local` setup | Entirely absent |
| `AGENTS.md` contains accurate architecture docs | But this is not developer-visible as a README |
| `docs/` directory | Does not exist |
| `CONTRIBUTING.md` / `ARCHITECTURE.md` | Do not exist |
| `scripts/scorecard.sh` / `docs/METHODOLOGY.md` | Do not exist (required by SafetyNet phase rules) |

**Effect:** A new engineer following the README would start the dev server and see "Unable to connect to API" with no hint that a backend port, API key, or `.env.local` file is needed. The money math architecture (satang ↔ baht boundary, `computeTotals` modes, shift gating) is invisible unless they find `AGENTS.md`.

**Remediation:**
1. Replace `README.md` with project-specific content: setup steps (clone, `.env.local` setup, `npm install`, `npm start`), backend dependency, money-math boundary summary, architecture pointer to `AGENTS.md`.
2. Create `docs/METHODOLOGY.md` with metric definitions required by SafetyNet (coverage %, secret count, duplication index).
3. Create `scripts/scorecard.sh` stub for Phase 3 verification.

**Owner:** Doc Warden subagent.

---

### Finding 3.2 — No onboarding path for the money-math layer

**Severity: MEDIUM**

| Evidence | Detail |
|---|---|
| `src/data/order.ts` has accurate inline comments | `// prices below are satang (integer), not baht` at line 52 |
| `src/app/index.tsx` has a correct `rowsToCart` comment | But only visible if the engineer opens the file |
| No cross-file doc linking the satang ↔ baht boundary, `computeTotals`, and payment-modal in one place | A change to any of these can break the others undetected |

**Remediation:** Add a `## Money & Tax` section to a top-level `ARCHITECTURE.md` (or inline in the updated `README.md`) summarizing the satang/baht boundary, which modules own it, and the two `computeTotals` modes.

**Owner:** Doc Warden subagent.

---

## Audit Category 4 — Data Durability

### Finding 4.1 — Tax configuration is device-local with no validation floor

**Severity: HIGH**

| Evidence | File:line |
|---|---|
| Tax rate/inclusive/visible read from `AsyncStorage` with `parseFloat` | [`src/data/settings.ts:119`](src/data/settings.ts:119) |
| No range validation: any float is accepted (e.g., `999`, `-5`, `NaN`) | [`src/data/settings.ts:119-121`](src/data/settings.ts:119) |
| `NaN` check exists but only guards against `NaN`, not out-of-range values | [`src/data/settings.ts:120`](src/data/settings.ts:120) |
| On AsyncStorage clear or new device: reverts to hardcoded `false` (exclusive) default | [`src/data/settings.ts:64-65`](src/data/settings.ts:64) |
| The VAT mode mismatch (`exclusive` panel vs. `no-add-on` receipt) confirmed live | `RISK_MAP.md §2b` |

**Effect:** Any storage corruption, device wipe, or cross-device provisioning silently changes every bill's tax calculation and the displayed total vs. paid amount.

**Remediation:**
1. Add a range guard: `rate >= 0 && rate <= 100`.
2. Fetch authoritative tax settings from the backend on login/shift-open rather than relying solely on AsyncStorage.
3. Document which value wins if AsyncStorage and backend disagree.

**Owner:** Test Surgeon (characterization test), Doc Warden (document the setting authority).

---

### Finding 4.2 — Confirmed VAT mode mismatch (panel ≠ receipt)

**Severity: HIGH** *(elevates from Phase 0 flag — now confirmed with arithmetic evidence)*

| Evidence | Detail |
|---|---|
| POS order panel shows exclusive 7% add-on: ฿340 → ฿363.80 | `RISK_MAP.md §2c` arithmetic trace |
| Printed receipt shows ฿340.00 (no tax line) | `aibbil.png`, `RISK_MAP.md §2b` |
| `settings.ts` default `taxInclusive = false` | [`src/data/settings.ts:65`](src/data/settings.ts:65) |
| `payBill` uses `effectiveTotalSatang` derived from the panel total (exclusive) | [`payment-modal.tsx:78`](src/components/pos/payment-modal.tsx:78) |

**Effect:** Cashier demands the panel total (exclusive, higher); receipt shows the price-inclusive total (lower). Depending on which figure drives the actual transaction, the restaurant either over-charges customers by the tax amount or under-records revenue.

**Remediation:** This requires a **business decision** (are menu prices inclusive or exclusive of VAT?) before any code change. The setting already exists in [`settings.ts`](src/data/settings.ts). The fix is to set `taxInclusive` to the correct value for this venue and freeze it server-side so it cannot drift. **Do not fix in Phase 2 without explicit approval of the business rule.**

**Owner:** Test Surgeon (characterization test to lock the current behavior); Doc Warden (document the open business question).

---

### Finding 4.3 — Bookings are AsyncStorage-only

**Severity: LOW** *(known gap, confirmed)*

| Evidence | File:line |
|---|---|
| `src/data/bookings.ts` — entirely AsyncStorage, zero API calls | [`bookings.ts:1-51`](src/data/bookings.ts:1) |
| No monetary amounts involved | — |
| `AGENTS.md` documents this as a known gap | `AGENTS.md §Known gaps` |

Reservations are lost on app reinstall and invisible on a second device. No financial impact; data durability risk only.

**Remediation:** Out-of-scope for this SafetyNet run (no backend API exists). Document the risk in the updated README.

**Owner:** Doc Warden (document).

---

### Finding 4.4 — `computedDiscount` back-calculation: Phase 0 flag partially incorrect

**Severity: LOW** *(Phase 0 RISK_MAP §2e flag was partially overclaiming — corrected here)*

| Phase 0 claim | Actual code |
|---|---|
| "`computedSubtotal` in satang labelled as baht" | Both `computedSubtotal` and `bill.total` are in satang. Their difference (`computedDiscount`) is also satang. All three are divided by 100 before being passed to `money()` at lines 353, 358, 363 |
| "renders any discount figure 100× too large" | Display is **correct** — the `/100` is applied before formatting |

**The real (narrower) risk:** `computedDiscount = computedSubtotal - bill.total` is a client-side reverse-engineering of the discount (the API never returns a `discount` field). If the backend's total is affected by rounding or any fee not captured in line items, this subtraction can be inaccurate. But it is not a 100× bug.

**Remediation:** Add a characterization test asserting `computedDiscount` is satang-satang correct. Clarify the RISK_MAP note.

**Owner:** Test Surgeon.

---

## Audit Category 5 — Duplication

### Finding 5.1 — Inline SVG icon components defined in 14+ files rather than shared

**Severity: MEDIUM**

| Evidence | Count |
|---|---|
| Files defining inline `<Svg>` components **without** importing from `icons.tsx` | 14 screen/component files |
| `<Svg>` usages in those files | 32 total SVG usages |
| Icons already in `icons.tsx` | 30 named exports |
| Files correctly importing from `icons.tsx` | 9 (bills, bookings, index, kiosk, menu-manage, music, reports, menu-card, settings-modal) |

The 14 files that define their own SVGs (bar-monitor, bill-detail, buffet-manage, category-manage, customer-display, delivery, kitchen, member-manage, music-login, qr-menu, staff-login, staff-manage, stock, table-manage) each contain 1–6 local icon functions. Many are conceptually identical (back chevron, printer, trash can) but implemented independently.

**Effect:** The same change (e.g., stroke width, color) must be made in N places. When `PosColors` or `Fonts` changes, icons drift visually. No test catches a broken icon path.

**Remediation:** This is the lowest-priority finding. The project's own `AGENTS.md` explicitly documents "match whichever pattern the file you're editing already uses rather than drive-by-refactoring icons" — meaning the pattern is intentional. **Do not migrate icons in Phase 2 unless a screen is being touched for another reason.** Track as a backlog item.

**Owner:** No Phase 2 agent — backlog only.

---

### Finding 5.2 — `DEV_API_KEY` declared independently in `client.ts` and `music.ts`

**Severity: MEDIUM** *(duplication + secret hygiene overlap)*

Already catalogued in Finding 2.2. Consolidating `DEV_API_KEY` to a single declaration removes one source of drift and one secret location.

---

## Phase 0 Risk Map — Audit Reconciliation

| Phase 0 item | Phase 1 status |
|---|---|
| `computeTotals` double-round (RISK_MAP §1) | Confirmed. Characterization test required before any change. |
| `lineTotal` unit assumption (RISK_MAP §1) | Confirmed. Tested by same characterization suite. |
| `submitPendingItems` satang boundary (RISK_MAP §1) | Confirmed correct. Characterization test to lock it. |
| `rowsToCart` unit guard missing (RISK_MAP §1) | Confirmed. Test to pin the behavior. |
| `payment-modal` loyalty non-atomic (RISK_MAP §1) | Confirmed (redeem → pay are two sequential awaits). Mitigated by error path returning before `onConfirm`. Characterize. |
| `bill-detail computedSubtotal` 100× bug (RISK_MAP §2e) | **Phase 0 overclaim corrected.** Display divides by 100 correctly. Narrower back-calculation risk remains. |
| `settings.ts` unvalidated `parseFloat` (RISK_MAP §1) | Confirmed. Range guard remediation in Phase 2. |
| `members.ts REDEEM_BAHT_PER_POINT` constant drift (RISK_MAP §1) | Confirmed. Characterization test + doc note. |
| `menu-options.ts` quantity-group zero surcharge (RISK_MAP §1) | Confirmed. Characterize only (backend behavior unknown). |
| `client.ts` no retry / idempotency on payBill (RISK_MAP §1) | Confirmed. Out-of-scope for Phase 2 (backend contract unclear). Doc note. |
| `.env.local` production key bundled (RISK_MAP §3) | Confirmed CRITICAL. Rotate key. |
| `api_key` in WebSocket URL (RISK_MAP §3) | Confirmed HIGH. Doc + backend-gate. |
| Staff JWT in AsyncStorage (RISK_MAP §3) | Confirmed MEDIUM. Migrate to expo-secure-store. |
| VAT exclusive/inclusive mismatch (RISK_MAP §2b) | Confirmed HIGH. Requires business decision before code change. |
| IMG_4864 Tax ฿80 / Total ฿0 anomaly (RISK_MAP §2b) | Unresolved — stale-state race hypothesis. Requires characterization. |

---

## Remediation Plan (for human approval in Plan mode)

### Phase 2 Agent → Finding → Expected Metric Change

| Priority | Finding | Phase 2 Agent | Work | Metric Change |
|---|---|---|---|---|
| P0-BLOCK | **2.1** Production API key in `.env.local` | Secret Sweeper | Rotate the key; update `.env.local` template with placeholder; update `.gitignore` comment | Secret count: 1 → 0 live-credential files |
| P0-BLOCK | **2.2** Hardcoded fallback in `client.ts` + `music.ts` | Secret Sweeper | Replace `?? 'aib_dev_...'` with runtime guard; consolidate to single declaration | Hardcoded credential strings: 2 → 0 |
| P0-BLOCK | **1.1** No test runner | Test Surgeon | Add `jest-expo` + `@testing-library/react-native`; write characterization tests for `computeTotals`, `lineTotal`, `toCents`, `computedDiscount`, loyalty redeem path | Test coverage money-path: 0% → ≥80% (characterization, not unit) |
| P1 | **2.3** API key in WebSocket URL | Secret Sweeper (doc gate only) | Add explicit comment documenting backend constraint; file backend issue | No source change until backend supports header auth |
| P1 | **2.4** JWT in AsyncStorage | Secret Sweeper | Migrate `pos-staff-token` read/write to `expo-secure-store` | AsyncStorage credential keys: 1 → 0 |
| P1 | **4.1** Tax settings unvalidated | Test Surgeon | Add range guard (0–100); add characterization test | Unguarded `parseFloat` calls on money-adjacent storage: 1 → 0 |
| P1 | **4.2** VAT mode mismatch | **Human decision required first** | Confirm whether venue uses inclusive or exclusive VAT; set correct default; add a smoke test asserting the setting | After decision: panel total = receipt total |
| P2 | **3.1** README wrong app | Doc Warden | Replace with project README + setup steps | Onboarding time (subjective) |
| P2 | **3.2** No money-math doc | Doc Warden | Add `ARCHITECTURE.md` money section; create `docs/METHODOLOGY.md` and `scripts/scorecard.sh` stub | SafetyNet Phase 3 gate unblocked |
| P3 | **5.1** SVG icon duplication | Backlog only | No Phase 2 action | — |

### Dependency Gate

Per SafetyNet standing rules: **Secret Sweeper's `src/api/client.ts` lock releases only on Test Surgeon's green client-layer report.** Specifically: Test Surgeon must produce passing characterization tests for `client.ts` money-path functions before Secret Sweeper merges the `DEV_API_KEY` consolidation into `client.ts` (to avoid breaking the money path while hardening secrets). This release must be announced explicitly.

### Human Decision Required Before Phase 2 Proceeds

> **VAT Mode (Finding 4.2):** Is `taxInclusive` supposed to be `true` or `false` for this venue? The current mismatch between the POS panel (exclusive, adds 7%) and the printed receipt (no add-on VAT) means either the panel is wrong or the receipt is wrong. This is a business rule, not a code bug. **No code change to `settings.ts` defaults or `computeTotals` should occur until this is answered.**

---

*Phase 1 AUDIT complete. No production files were modified. Output: this file only.*
*Next: Phase 1.5 CONFIG STAGING (shared config) → Phase 2 HARDEN (subagents).*
