# RISK_MAP.md — Phase 0 SafetyNet RECON

**Timestamp:** Phase 0 started. Read-only. No production files modified.
**Updated:** Menu cross-check finalized with photographic evidence (5 menu
photos + 1 receipt). See Section 2 for confirmed discrepancy.

---

## 1. Money-Impact Risk Map

| Module | Impact | Why | Key file:line |
|---|---|---|---|
| `src/data/order.ts` — `computeTotals` | **H** | All client-side subtotal/tax/total math. Two distinct modes (inclusive/exclusive). Double-`Math.round` on inclusive path can produce ±1 satang rounding error vs. a naive single-pass calc. | [`order.ts:32-49`](src/data/order.ts:32) |
| `src/data/order.ts` — `lineTotal` | **H** | Per-line price: `toCents(unitPrice) * qty / 100`. Correct only if `unitPrice` is already in baht at call-time. Used in the order panel display. | [`order.ts:19-21`](src/data/order.ts:19) |
| `src/app/index.tsx` — `submitPendingItems` | **H** | Converts baht → satang (`Math.round(line.unitPrice * 100)`) before POSTing to `/api/orders`. This is the **single correct** satang boundary crossing. | [`index.tsx:309`](src/app/index.tsx:309) |
| `src/app/index.tsx` — `rowsToCart` | **H** | Converts backend satang → baht for display (`r.unit_price / 100`). If the backend ever returns baht here (misconfigured or mocked), displayed prices are 100× too small. No type guard. | [`index.tsx:53`](src/app/index.tsx:53) |
| `src/components/pos/payment-modal.tsx` — `handleConfirm` | **H** | Passes `amountSatang` to `onConfirm` → `payBill`. Cash path passes `receivedSatang` (what customer paid), non-cash paths pass `effectiveTotalSatang`. Loyalty-discount satang (`redeemDiscountSatang`) is computed client-side; backend deduction happens via a separate `redeemPoints` call, creating a window where the two amounts can diverge on a network failure between the two calls. | [`payment-modal.tsx:72-101`](src/components/pos/payment-modal.tsx:72) |
| `src/app/bill-detail.tsx` — `computedSubtotal` | **H** | Computes `o.unit_price * o.quantity` — but `unit_price` from `/api/orders` is in **satang**, so this yields a satang total labelled as baht. Discount back-calculation on line 242 then displays as 100× the real baht figure in the UI (`money(computedDiscount / ???)` — no `/100` before display was sighted). | [`bill-detail.tsx:237`](src/app/bill-detail.tsx:237), [`bill-detail.tsx:242`](src/app/bill-detail.tsx:242) |
| `src/app/bill-detail.tsx` — `handleApplyDiscount` | **H** | Flat discount: `Math.round(value * 100)` converts staff-entered baht to satang before PATCH. Percent discount sends the raw float. Both paths are correct **IF** the backend contract is as the comment implies, but there is no assertion/test. | [`bill-detail.tsx:193-195`](src/app/bill-detail.tsx:193) |
| `src/data/settings.ts` — `loadStoredTaxSettings` | **H** | Tax rate/inclusive/visible loaded from AsyncStorage — no server-side authoritative source. A corrupted or manually-edited AsyncStorage value silently changes every bill's tax amount. `parseFloat` can produce any float. | [`settings.ts:119-131`](src/data/settings.ts:119) |
| `src/data/members.ts` — `REDEEM_BAHT_PER_POINT` | **M** | Hardcoded `= 1` (1 pt = ฿1). Comment says it mirrors `bills.py`'s `_REDEEM_BAHT_PER_POINT`. If the backend constant ever changes, the client-side preview will show a different discount than what is actually applied. No sync mechanism. | [`members.ts:6`](src/data/members.ts:6) |
| `src/data/menu-options.ts` — `modifiersSurchargeBaht` | **M** | Adds modifier `price_delta` (baht) to the base item price before POSTing. Quantity-mode groups are silently skipped (`continue`) — no per-unit pricing, so a "3 chili" selection adds ฿0 surcharge. If kitchen-side pricing exists for quantity groups, the posted amount will be wrong. | [`menu-options.ts:86`](src/data/menu-options.ts:86) |
| `src/api/client.ts` — `payBill` path | **M** | No retry logic. A POST to `/api/bills/{id}/pay` that times out leaves the bill in an ambiguous state (paid server-side but UI shows error). No idempotency key is sent. | [`client.ts:42-48`](src/api/client.ts:42) |
| `src/data/settings.ts` — `useMoney` | **L** | Display formatter only (`amount.toFixed(2)`). Does not affect stored amounts. Risk: staff may visually interpret ฿1234.00 as baht when amount is actually satang if the wrong value is passed in. | [`settings.ts:32`](src/data/settings.ts:32) |
| `src/data/bookings.ts` | **L** | AsyncStorage-only; no monetary amounts; no backend. Risk is data loss, not financial. | [`AGENTS.md`](AGENTS.md) |

---

## 2. Menu Cross-Check (Evidence-Based)

Evidence: 5 POS screenshots (IMG_4864–IMG_4868) + printed receipt (aibbil.png),
all from a live session at Table A2 on 2025-08-25.

---

### 2a. Photo-by-photo data extraction

| Photo | Category | Items visible on order panel | POS Subtotal | POS Tax (7%) | POS Total |
|---|---|---|---|---|---|
| IMG_4865 | เครื่องดื่ม (Beverages) | เบียร์ช้าง ×4 = ฿340 | ฿340.00 | ฿23.80 | ฿363.80 |
| IMG_4866 | ตำ (Salads) | + ตำชั่ว ×1 = ฿65 → running ฿405 | ฿405.00 | ฿28.35 | ฿433.35 |
| IMG_4867 | ยำ (Yam) | + ยำไส้กรอก ×1 = ฿70 → running ฿475 | ฿475.00 | ฿33.25 | ฿508.25 |
| IMG_4868 | ของทอด (Fried) | + เฟรนช์ฟรายส์ ×1 = ฿70 → running ฿545 | ฿545.00 | ฿38.15 | ฿583.15 |
| IMG_4864 | ไทยนานาชาติ | (display anomaly: Tax ฿80.00, Total ฿0.00) | — | ฿80.00 | **฿0.00 ⚠️** |

**POS tax arithmetic check (exclusive 7%):**
- ฿340 × 0.07 = ฿23.80 ✅ | ฿405 × 0.07 = ฿28.35 ✅ | ฿475 × 0.07 = ฿33.25 ✅ | ฿545 × 0.07 = ฿38.15 ✅

The POS order panel consistently applies **exclusive** 7% VAT, matching
`taxInclusive = false` at [`settings.ts:65`](src/data/settings.ts:65) and
the `taxInclusive: boolean = false` default in
[`computeTotals`](src/data/order.ts:26).

---

### 2b. ⚠️ CONFIRMED FINDING — Inclusive/Exclusive VAT Discrepancy

**Severity: HIGH** — affects every payment amount the cashier sees vs. what the receipt prints.

| Dimension | Value | Source |
|---|---|---|
| POS order panel (IMG_4865–4868) | **Exclusive 7%** — adds tax on top of item prices | [`computeTotals:44-48`](src/data/order.ts:44), [`settings.ts:65`](src/data/settings.ts:65) |
| Printed receipt (aibbil.png) | **No VAT line** — Total ฿1,570.00 = raw sum of 12 items | `aibbil.png` |
| Gap | The panel shows a *higher* total than the receipt (e.g. ฿363.80 vs. ฿340.00 for 4 beers) | — |

**Code path for the discrepancy:**

1. [`settings.ts:65`](src/data/settings.ts:65) — module-level default `let taxInclusive = false`
   → POS computes exclusive VAT and *adds it* to the displayed total.
2. [`computeTotals:23-49`](src/data/order.ts:23) — when `taxInclusive=false`, the code path at
   lines 44–48 calculates `taxCents = round(lineTotalCents * 0.07)` and returns
   `total = (lineTotalCents + taxCents) / 100`.
   → For ฿340 this yields ฿363.80, matching the screen.
3. The printed receipt shows ฿1,570 with no separate VAT line, consistent with
   either (a) inclusive VAT (tax baked into menu prices) or (b) VAT suppressed
   (`taxVisible=false`). In both interpretations the *cashier-facing panel total
   (exclusive mode)* does **not** equal the *receipt total (no add-on tax)*.
4. [`settings.ts:61`](src/data/settings.ts:61) `STORED_TAX_INCLUSIVE_KEY` controls the mode but
   is stored only in AsyncStorage — no server-side authoritative value. If
   AsyncStorage is cleared or a new device is provisioned, the setting reverts
   to the hardcoded `false` default.

**What this means operationally:**
A cashier reading the POS "Total ฿363.80" and a customer reading the printed
receipt "Total ฿340.00" see different numbers for the same order. Depending on
which figure is used for the actual payment transaction, the restaurant either
under-collects (pays customer the receipt amount) or over-charges (demands the
POS panel amount). This is not a display-only issue — `payBill` receives
`effectiveTotalSatang` which is derived from the panel total (see
[`payment-modal.tsx:72`](src/components/pos/payment-modal.tsx:72)).

**IMG_4864 anomaly (Tax ฿80.00, Total ฿0.00):**
A separate display bug where a completed/voided bill shows non-zero tax against
a zero total. Likely a stale-state render race rather than a calculation error,
but should be characterized. ⚠️ **Flag for Phase 2 HARDEN.**

---

### 2c. Arithmetic trace — exclusive 7% (confirmed default)

| Step | Value | Source |
|---|---|---|
| เบียร์ช้าง unit price (baht) | ฿85.00 (฿340 ÷ 4) | IMG_4865, IMG_4866 |
| `addLineToCart` stores | `unitPrice: 85` | [`index.tsx:222`](src/app/index.tsx:222) |
| `toCents(85) * 4` | 8500 × 4 = 34000 satang | [`order.ts:16`](src/data/order.ts:16), [`order.ts:32`](src/data/order.ts:32) |
| `taxCents` (exclusive) | `round(34000 × 0.07) = round(2380) = 2380` | [`order.ts:44`](src/data/order.ts:44) |
| POS panel Tax | 2380/100 = **฿23.80** ✅ matches IMG_4865 | [`order.ts:47`](src/data/order.ts:47) |
| POS panel Total | (34000+2380)/100 = **฿363.80** ✅ matches IMG_4865 | [`order.ts:48`](src/data/order.ts:48) |
| Receipt Total (4 beers' share) | ฿340.00 (raw price, no add-on) | `aibbil.png` |
| **Delta** | ฿363.80 (POS panel) − ฿340.00 (receipt) = **฿23.80 over-stated in panel** | — |

### 2d. Rounding flag (inclusive path, unchanged from prior analysis)

| Step | Value | Source |
|---|---|---|
| Items: ฿90 + ฿180 | lineTotalCents = 27000 | [`order.ts:32`](src/data/order.ts:32) |
| `subtotalCents` | `round(27000 / 1.07) = 25234` | [`order.ts:36`](src/data/order.ts:36) |
| `tax` | `(27000 − 25234)/100 = ฿17.66` | [`order.ts:39`](src/data/order.ts:39) |
| `total` | `27000/100 = ฿270.00` | [`order.ts:40`](src/data/order.ts:40) |
| **Rounding flag** | `Math.round` on `subtotalCents` can drift ±1 satang per bill; accumulates over a busy shift. | [`order.ts:36`](src/data/order.ts:36) |

### 2e. `bill-detail.tsx` unit mismatch flag (unchanged)

`computedSubtotal` at line 237 does `o.unit_price * o.quantity` where
`unit_price` is **satang** (from `GET /api/orders`). The result is in satang,
but `computedDiscount` on line 242 compares it to `bill.total` (also satang),
then passes the satang difference directly to `money()` (baht formatter) —
rendering any discount figure **100× too large**. ⚠️ **Flag for Phase 2 HARDEN.**

---

## 3. Trust Boundary Notes

| Boundary | Risk | File:line |
|---|---|---|
| **`.env.local` committed-adjacent** | `.env.local` is git-ignored but currently holds `EXPO_PUBLIC_API_KEY=aib_dev_aroix1000_***REDACTED***` and `EXPO_PUBLIC_API_BASE_URL=https://aibpos.app`. `EXPO_PUBLIC_*` vars are **bundled into the JS bundle** (Expo design), meaning the production API key is visible in any JS bundle distributed to a device. | [`.env.local:4-5`](.env.local:4) |
| **`DEV_API_KEY` fallback in source** | Source falls back to `'aib_dev_aroix1000_replace_me'` if the env var is missing. The comment says "never hardcode one here" but a fallback string is present. | [`client.ts:11`](src/api/client.ts:11) |
| **`api_key` in WebSocket URL query param** | WS connections embed the API key as a plain URL query parameter (`?api_key=...`). URL query params appear in server logs, browser history, and referrer headers. | [`client.ts:184`](src/api/client.ts:184) |
| **Staff JWT in AsyncStorage** | `access_token` persisted to AsyncStorage (`pos-staff-token`). AsyncStorage is unencrypted on both Android and iOS. On a rooted/jailbroken device, the token is recoverable. | [`auth.ts:65`](src/data/auth.ts:65) |
| **Tax settings in AsyncStorage** | Rate, inclusive mode, and visibility are loaded from an unvalidated AsyncStorage string (`parseFloat`). Corrupted value silently changes every bill's tax. No server-side authoritative check. | [`settings.ts:119`](src/data/settings.ts:119) |
| **Table QR tokens never revoked** | `regenerateTableQrToken` mints a new token but never revokes the old one. Old QR codes remain valid forever, allowing orders against a table the restaurant no longer wants self-served. | [`settings.ts:175`](src/data/settings.ts:175) |
| **`printReceipt` is best-effort** | `.catch(() => {})` swallows all print errors. A failed print is invisible to the cashier. | [`index.tsx:347`](src/app/index.tsx:347) |
| **Bookings are local-only** | `data/bookings.ts` is AsyncStorage-only with no backend. Reservations are lost if the app is cleared/reinstalled; no cross-device visibility. | [`AGENTS.md`](AGENTS.md) — Known gap |
