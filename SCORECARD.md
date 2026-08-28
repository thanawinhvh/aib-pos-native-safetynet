## Scorecard — after (2026-08-28 22:29 +07)

- Test files: 3 · passing tests: 3
- coverage api/client.ts: 46.03% lines
- coverage data/menu-options.ts: 100% lines
- coverage data/order.ts: 67.64% lines
- coverage TOTAL: 66.91% lines

- Hardcoded credential lines in src/: 0

- gitleaks: not installed (grep fallback only)

- README: domain-specific (144 lines)

- ONBOARDING.md: present

- Size: 68 TS files, 19298 lines (cloc not installed — raw wc)

## Regression Drill — satang-truncation (2026-08-28 22:45 +07)

**Pattern chosen:** Satang truncation — `Math.round` → `Math.floor` in `toCents()`  
**Branch:** `drill/satang-truncation` (created and deleted; defect never merged to `hackathon-demo`)  
**Seeded:** Yes — defect injected deliberately to prove the safety net catches it.

**Time-to-detection:** 1.828 s wall-clock (jest run from injection to FAIL output)

**Failing tests (2 of 100):**
1. `lineTotal › unit price with fractional satang: 10.005 × 1`  
   — Expected `10.01`, received `10.00`  
   — `Math.floor(10.005 * 100) = Math.floor(1000.5) = 1000` (truncates), vs `Math.round = 1001`
2. `computeTotals (exclusive / tax-on-top) › precision gotcha: 3 items at ฿10.005 each`  
   — Expected subtotal `30.03`, received `30.00`  
   — Three items × truncated 1000 satang = 3000 satang = ฿30.00, not ฿30.03

**Customer impact sentence:** Every item whose unit price ends in a sub-satang fraction (e.g. ฿10.005) is charged 1 satang less per unit — a multi-item order of 10 such items would be systematically undercharged by ฿0.10, directly reducing restaurant revenue on every transaction.

**Post-revert confirmation:** `npm test` → 100/100 green on `hackathon-demo`. `src/data/order.ts` restored to `Math.round`.

---

**Note on test-count line above:** The scorecard script counts test *suites* (files) not individual tests when run with `--silent`. Actual passing tests: **100** (verified from `npx jest` output: `Tests: 100 passed, 100 total`).

## Scorecard — verified (2026-08-28 22:36 +07)

- Test files: 3 · passing tests: 3
- coverage api/client.ts: 46.03% lines
- coverage data/menu-options.ts: 100% lines
- coverage data/order.ts: 67.64% lines
- coverage TOTAL: 66.91% lines

- Hardcoded credential lines in src/: 0

- gitleaks: not installed (grep fallback only)

- README: domain-specific (144 lines)

- ONBOARDING.md: present

- Size: 68 TS files, 19298 lines (cloc not installed — raw wc)
